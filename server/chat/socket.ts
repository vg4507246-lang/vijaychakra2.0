import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import {
  CALL_RATE_LIMIT_MAX_INVITES,
  CALL_RATE_LIMIT_WINDOW_MS,
  callActionSchema,
  callInviteSchema,
  callSignalSchema,
  CHAT_RATE_LIMIT_MAX_MESSAGES,
  CHAT_RATE_LIMIT_WINDOW_MS,
  createRoomSchema,
  safeIdSchema,
  sendMessageSchema,
  SlidingWindowRateLimiter,
} from '../../src/utils/chatValidation';
import { chatStore } from './store';
import { verifyChatAccessToken } from './tokens';

interface SocketUserData {
  uid: string;
  name: string;
  authSource: 'session' | 'firebase';
}

const socketMessageLimiter = new SlidingWindowRateLimiter();
const socketCallLimiter = new SlidingWindowRateLimiter();

function userRoom(uid: string): string {
  return `user:${uid}`;
}

function chatRoomChannel(roomId: string): string {
  return `room:${roomId}`;
}

export function attachChatSocketServer(httpServer: HttpServer): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    path: '/socket.io',
    cors: {
      origin: (origin, cb) => {
        // Same-origin requests send matching host or no origin (mobile/CLI)
        if (!origin) return cb(null, true);
        try {
          const parsed = new URL(origin);
          if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
            return cb(null, true);
          }
        } catch {
          // block malformed origin
        }
        return cb(new Error('Origin not allowed'));
      },
      credentials: true,
    },
    maxHttpBufferSize: 128 * 1024, // 128 KB max per signaling/chat frame
  });

  // Strict handshake authentication: require a valid short-lived signed chat token
  io.use((socket, next) => {
    const authToken =
      (typeof socket.handshake.auth?.token === 'string' && socket.handshake.auth.token) ||
      (typeof socket.handshake.headers.authorization === 'string' &&
      socket.handshake.headers.authorization.startsWith('Bearer ')
        ? socket.handshake.headers.authorization.slice('Bearer '.length).trim()
        : '');

    const verified = verifyChatAccessToken(authToken);
    if (!verified.ok) {
      return next(
        new Error(
          verified.reason === 'expired'
            ? 'TOKEN_EXPIRED'
            : 'UNAUTHORIZED',
        ),
      );
    }

    const userData: SocketUserData = {
      uid: verified.payload.sub,
      name: verified.payload.name,
      authSource: verified.payload.authSource,
    };
    socket.data.user = userData;
    next();
  });

  io.on('connection', (socket: Socket) => {
    const user = socket.data.user as SocketUserData;
    chatStore.upsertDirectoryUser({
      uid: user.uid,
      displayName: user.name,
      authSource: user.authSource,
    });

    // Personal notification room (for incoming calls & presence updates)
    void socket.join(userRoom(user.uid));

    const becameOnline = chatStore.registerSocket(user.uid, socket.id);
    if (becameOnline) {
      socket.broadcast.emit('presence:update', { uid: user.uid, online: true });
    }

    // Send initial online user list and re-join existing rooms for this user
    socket.emit('presence:init', { onlineUids: chatStore.listOnlineUids() });
    for (const room of chatStore.listRoomsForUser(user.uid)) {
      void socket.join(chatRoomChannel(room.roomId));
    }

    // Join/create a direct room safely
    socket.on('room:join', (payload: unknown, ack?: (resp: unknown) => void) => {
      const parsedCreate = createRoomSchema.safeParse(payload);
      if (parsedCreate.success) {
        if (parsedCreate.data.peerUid === user.uid) {
          ack?.({ ok: false, error: 'Cannot join a room with yourself.', code: 'SELF_CHAT' });
          return;
        }
        const room = chatStore.getOrCreateDirectRoom({
          actorUid: user.uid,
          actorName: user.name,
          peerUid: parsedCreate.data.peerUid,
          peerName: parsedCreate.data.peerName,
        });
        void socket.join(chatRoomChannel(room.roomId));
        ack?.({ ok: true, room, messages: chatStore.listMessages(room.roomId, 80) });
        return;
      }

      const roomId =
        payload && typeof payload === 'object' && 'roomId' in payload
          ? (payload as { roomId?: unknown }).roomId
          : undefined;
      const parsedRoomId = safeIdSchema.safeParse(roomId);
      if (!parsedRoomId.success) {
        ack?.({ ok: false, error: 'Invalid room ID.', code: 'INVALID_ROOM_ID' });
        return;
      }
      if (!chatStore.isRoomMember(parsedRoomId.data, user.uid)) {
        ack?.({ ok: false, error: 'Access denied: you are not a member of this room.', code: 'ROOM_FORBIDDEN' });
        return;
      }
      void socket.join(chatRoomChannel(parsedRoomId.data));
      ack?.({
        ok: true,
        room: chatStore.getRoom(parsedRoomId.data),
        messages: chatStore.listMessages(parsedRoomId.data, 80),
      });
    });

    // Send a 1-to-1 text message (validated, member-checked, idempotent, rate-limited)
    socket.on('message:send', (payload: unknown, ack?: (resp: unknown) => void) => {
      const parsed = sendMessageSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({
          ok: false,
          error: parsed.error.issues[0]?.message || 'Invalid message.',
          code: 'INVALID_MESSAGE',
        });
        return;
      }

      const { roomId, text, clientMsgId } = parsed.data;
      const room = chatStore.getRoom(roomId);
      if (!room || !chatStore.isRoomMember(roomId, user.uid)) {
        ack?.({
          ok: false,
          error: 'You are not allowed to post in this room.',
          code: 'ROOM_FORBIDDEN',
        });
        return;
      }

      const limit = socketMessageLimiter.check(
        `msg:${user.uid}`,
        CHAT_RATE_LIMIT_MAX_MESSAGES,
        CHAT_RATE_LIMIT_WINDOW_MS,
      );
      if (!limit.allowed) {
        ack?.({
          ok: false,
          error: `Slow down — you can send another message in ${Math.ceil(limit.retryAfterMs / 1000)}s.`,
          code: 'RATE_LIMITED',
          retryAfterMs: limit.retryAfterMs,
        });
        return;
      }

      const { message, duplicate } = chatStore.addMessage({
        roomId,
        senderId: user.uid,
        senderName: user.name,
        text,
        clientMsgId,
      });

      if (!duplicate) {
        const peerUid = room.memberA === user.uid ? room.memberB : room.memberA;
        io.to(chatRoomChannel(roomId)).to(userRoom(peerUid)).emit('message:new', { message, room });
      }

      ack?.({ ok: true, message, duplicate });
    });

    // Typing indicator (best-effort, room-scoped)
    socket.on('typing:update', (payload: unknown) => {
      if (!payload || typeof payload !== 'object') return;
      const rec = payload as { roomId?: unknown; typing?: unknown };
      const parsedId = safeIdSchema.safeParse(rec.roomId);
      if (!parsedId.success || !chatStore.isRoomMember(parsedId.data, user.uid)) return;
      const room = chatStore.getRoom(parsedId.data);
      if (!room) return;
      const peerUid = room.memberA === user.uid ? room.memberB : room.memberA;
      io.to(userRoom(peerUid)).emit('typing:update', {
        roomId: room.roomId,
        uid: user.uid,
        typing: Boolean(rec.typing),
      });
    });

    // --- WebRTC One-to-One Video Call Signaling ---

    socket.on('call:invite', (payload: unknown, ack?: (resp: unknown) => void) => {
      const parsed = callInviteSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'Invalid call request.', code: 'INVALID_CALL' });
        return;
      }

      const rate = socketCallLimiter.check(
        `call:${user.uid}`,
        CALL_RATE_LIMIT_MAX_INVITES,
        CALL_RATE_LIMIT_WINDOW_MS,
      );
      if (!rate.allowed) {
        ack?.({
          ok: false,
          error: 'Too many call attempts. Please wait a few seconds before calling again.',
          code: 'RATE_LIMITED',
        });
        return;
      }

      const { roomId, calleeId, callId } = parsed.data;
      if (calleeId === user.uid) {
        ack?.({ ok: false, error: 'You cannot call yourself.', code: 'SELF_CALL' });
        return;
      }

      const room = chatStore.getRoom(roomId);
      if (!room || !chatStore.isRoomMember(roomId, user.uid) || !chatStore.isRoomMember(roomId, calleeId)) {
        ack?.({ ok: false, error: 'You can only call someone in your direct chat room.', code: 'ROOM_FORBIDDEN' });
        return;
      }

      if (!chatStore.isUserOnline(calleeId)) {
        const peerName = room.memberA === calleeId ? room.memberAName : room.memberBName;
        const missedRec = chatStore.createCallRecord({
          callId,
          roomId,
          callerId: user.uid,
          callerName: user.name,
          calleeId,
          calleeName: peerName,
        });
        const finalized = chatStore.updateCallStatus(missedRec.callId, 'missed', 'User is offline');
        ack?.({
          ok: false,
          error: `${peerName} is currently offline and cannot receive video calls right now.`,
          code: 'USER_OFFLINE',
          call: finalized,
        });
        return;
      }

      if (chatStore.getActiveCallForUser(calleeId)) {
        ack?.({
          ok: false,
          error: 'That user is currently on another call. Try again shortly.',
          code: 'USER_BUSY',
        });
        return;
      }

      const peerName = room.memberA === calleeId ? room.memberAName : room.memberBName;
      const call = chatStore.createCallRecord({
        callId,
        roomId,
        callerId: user.uid,
        callerName: user.name,
        calleeId,
        calleeName: peerName,
      });

      io.to(userRoom(calleeId)).emit('call:incoming', { call });
      ack?.({ ok: true, call });
    });

    socket.on('call:accept', (payload: unknown, ack?: (resp: unknown) => void) => {
      const parsed = callActionSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'Invalid call accept payload.', code: 'INVALID_CALL' });
        return;
      }
      const call = chatStore.getCallRecord(parsed.data.callId);
      if (!call || call.calleeId !== user.uid || call.roomId !== parsed.data.roomId) {
        ack?.({ ok: false, error: 'Call not found or not authorized.', code: 'CALL_FORBIDDEN' });
        return;
      }
      const updated = chatStore.updateCallStatus(call.callId, 'accepted');
      io.to(userRoom(call.callerId)).emit('call:accepted', { call: updated });
      io.to(userRoom(call.calleeId)).emit('call:accepted', { call: updated });
      ack?.({ ok: true, call: updated });
    });

    socket.on('call:reject', (payload: unknown, ack?: (resp: unknown) => void) => {
      const parsed = callActionSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'Invalid call reject payload.', code: 'INVALID_CALL' });
        return;
      }
      const call = chatStore.getCallRecord(parsed.data.callId);
      if (!call || (call.calleeId !== user.uid && call.callerId !== user.uid)) {
        ack?.({ ok: false, error: 'Call not found or not authorized.', code: 'CALL_FORBIDDEN' });
        return;
      }
      const status = call.callerId === user.uid ? 'missed' : 'rejected';
      const updated = chatStore.updateCallStatus(call.callId, status, parsed.data.reason || (status === 'rejected' ? 'Declined' : 'Canceled'));
      io.to(userRoom(call.callerId)).emit('call:ended', { call: updated });
      io.to(userRoom(call.calleeId)).emit('call:ended', { call: updated });
      ack?.({ ok: true, call: updated });
    });

    socket.on('call:end', (payload: unknown, ack?: (resp: unknown) => void) => {
      const parsed = callActionSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'Invalid call end payload.', code: 'INVALID_CALL' });
        return;
      }
      const call = chatStore.getCallRecord(parsed.data.callId);
      if (!call || (call.calleeId !== user.uid && call.callerId !== user.uid)) {
        ack?.({ ok: false, error: 'Call not found or not authorized.', code: 'CALL_FORBIDDEN' });
        return;
      }
      const updated = chatStore.updateCallStatus(
        call.callId,
        parsed.data.reason === 'dropped' ? 'failed' : call.answeredAt ? 'ended' : 'missed',
        parsed.data.reason || 'Ended',
      );
      io.to(userRoom(call.callerId)).emit('call:ended', { call: updated });
      io.to(userRoom(call.calleeId)).emit('call:ended', { call: updated });
      ack?.({ ok: true, call: updated });
    });

    // Relay WebRTC SDP offers, answers, and ICE candidates strictly between call participants
    socket.on('call:signal', (payload: unknown) => {
      const parsed = callSignalSchema.safeParse(payload);
      if (!parsed.success) return;
      const { callId, roomId, toUid, kind, payload: signalPayload } = parsed.data;
      const call = chatStore.getCallRecord(callId);
      if (!call || call.roomId !== roomId) return;
      const isParticipant = call.callerId === user.uid || call.calleeId === user.uid;
      const validTarget = (call.callerId === toUid || call.calleeId === toUid) && toUid !== user.uid;
      if (!isParticipant || !validTarget) return;

      io.to(userRoom(toUid)).emit('call:signal', {
        callId,
        roomId,
        fromUid: user.uid,
        kind,
        payload: signalPayload,
      });
    });

    socket.on('disconnect', () => {
      const wentOffline = chatStore.unregisterSocket(user.uid, socket.id);
      if (wentOffline) {
        socket.broadcast.emit('presence:update', { uid: user.uid, online: false });
        // If user had an active call and has no other connected tabs, notify the peer clearly
        const activeCall = chatStore.getActiveCallForUser(user.uid);
        if (activeCall) {
          const peerUid = activeCall.callerId === user.uid ? activeCall.calleeId : activeCall.callerId;
          const updated = chatStore.updateCallStatus(
            activeCall.callId,
            activeCall.answeredAt ? 'failed' : 'missed',
            'Connection lost',
          );
          io.to(userRoom(peerUid)).emit('call:ended', { call: updated });
        }
      }
    });
  });

  return io;
}
