import crypto from 'node:crypto';
import {
  buildDirectRoomId,
  TERMINAL_CALL_STATUSES,
  type CallStatus,
} from '../../src/utils/chatValidation';

export interface DirectoryUser {
  uid: string;
  displayName: string;
  photoURL?: string;
  authSource: 'session' | 'firebase';
  updatedAt: string;
}

export interface ChatRoomRecord {
  roomId: string;
  memberA: string;
  memberB: string;
  memberAName: string;
  memberBName: string;
  memberUids: [string, string];
  lastMessageText?: string;
  lastMessageSenderId?: string;
  lastMessageAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessageRecord {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  text: string;
  clientMsgId: string;
  createdAt: string;
}

export interface CallRecordItem {
  callId: string;
  roomId: string;
  callerId: string;
  callerName: string;
  calleeId: string;
  calleeName: string;
  participantUids: [string, string];
  status: CallStatus;
  endReason?: string;
  durationSec: number;
  startedAt: string;
  answeredAt?: string;
  endedAt?: string;
}

/**
 * Authoritative server-side store for real-time coordination, presence,
 * active calls, and history for server-session users (and mirroring for Firebase users).
 * All room membership checks run strictly here before relaying any message or signal.
 */
class InMemoryChatStore {
  directory = new Map<string, DirectoryUser>();
  rooms = new Map<string, ChatRoomRecord>();
  messagesByRoom = new Map<string, ChatMessageRecord[]>();
  messageIdsByClientId = new Map<string, string>(); // `${roomId}:${clientMsgId}` -> msgId
  calls = new Map<string, CallRecordItem>();
  activeSocketsByUid = new Map<string, Set<string>>();
  activeCallByUid = new Map<string, string>(); // uid -> callId

  upsertDirectoryUser(input: {
    uid: string;
    displayName: string;
    photoURL?: string;
    authSource: 'session' | 'firebase';
  }): DirectoryUser {
    const existing = this.directory.get(input.uid);
    const entry: DirectoryUser = {
      uid: input.uid,
      displayName: (input.displayName || existing?.displayName || 'User').slice(0, 120),
      ...(input.photoURL ? { photoURL: input.photoURL.slice(0, 512) } : existing?.photoURL ? { photoURL: existing.photoURL } : {}),
      authSource: input.authSource,
      updatedAt: new Date().toISOString(),
    };
    this.directory.set(input.uid, entry);
    return entry;
  }

  listDirectoryUsers(excludeUid: string, searchQuery = ''): Array<DirectoryUser & { online: boolean }> {
    const q = searchQuery.trim().toLowerCase();
    const list: Array<DirectoryUser & { online: boolean }> = [];
    for (const user of this.directory.values()) {
      if (user.uid === excludeUid) continue;
      if (q && !user.displayName.toLowerCase().includes(q) && !user.uid.toLowerCase().includes(q)) {
        continue;
      }
      list.push({ ...user, online: this.isUserOnline(user.uid) });
    }
    list.sort((a, b) => {
      if (a.online !== b.online) return a.online ? -1 : 1;
      return a.displayName.localeCompare(b.displayName);
    });
    return list.slice(0, 100);
  }

  registerSocket(uid: string, socketId: string): boolean {
    let set = this.activeSocketsByUid.get(uid);
    const wasOnline = Boolean(set && set.size > 0);
    if (!set) {
      set = new Set<string>();
      this.activeSocketsByUid.set(uid, set);
    }
    set.add(socketId);
    return !wasOnline;
  }

  unregisterSocket(uid: string, socketId: string): boolean {
    const set = this.activeSocketsByUid.get(uid);
    if (!set) return false;
    set.delete(socketId);
    if (set.size === 0) {
      this.activeSocketsByUid.delete(uid);
      return true; // went offline
    }
    return false;
  }

  isUserOnline(uid: string): boolean {
    const set = this.activeSocketsByUid.get(uid);
    return Boolean(set && set.size > 0);
  }

  listOnlineUids(): string[] {
    return Array.from(this.activeSocketsByUid.keys());
  }

  getOrCreateDirectRoom(input: {
    actorUid: string;
    actorName: string;
    peerUid: string;
    peerName?: string;
  }): ChatRoomRecord {
    const roomId = buildDirectRoomId(input.actorUid, input.peerUid);
    const existing = this.rooms.get(roomId);
    if (existing) {
      if (existing.memberA === input.actorUid && input.actorName) existing.memberAName = input.actorName.slice(0, 120);
      if (existing.memberB === input.actorUid && input.actorName) existing.memberBName = input.actorName.slice(0, 120);
      if (existing.memberA === input.peerUid && input.peerName) existing.memberAName = input.peerName.slice(0, 120);
      if (existing.memberB === input.peerUid && input.peerName) existing.memberBName = input.peerName.slice(0, 120);
      return existing;
    }

    const [memberA, memberB] = [input.actorUid, input.peerUid].sort();
    const peerDir = this.directory.get(input.peerUid);
    const resolvedActorName = (input.actorName || 'User').slice(0, 120);
    const resolvedPeerName = (input.peerName || peerDir?.displayName || 'Workspace User').slice(0, 120);
    const memberAName = memberA === input.actorUid ? resolvedActorName : resolvedPeerName;
    const memberBName = memberB === input.actorUid ? resolvedActorName : resolvedPeerName;
    const now = new Date().toISOString();

    const room: ChatRoomRecord = {
      roomId,
      memberA,
      memberB,
      memberAName,
      memberBName,
      memberUids: [memberA, memberB],
      createdAt: now,
      updatedAt: now,
    };
    this.rooms.set(roomId, room);
    if (!this.messagesByRoom.has(roomId)) this.messagesByRoom.set(roomId, []);
    return room;
  }

  getRoom(roomId: string): ChatRoomRecord | null {
    return this.rooms.get(roomId) || null;
  }

  isRoomMember(roomId: string, uid: string): boolean {
    const room = this.rooms.get(roomId);
    if (!room) return false;
    return room.memberA === uid || room.memberB === uid;
  }

  listRoomsForUser(uid: string): ChatRoomRecord[] {
    const list: ChatRoomRecord[] = [];
    for (const room of this.rooms.values()) {
      if (room.memberA === uid || room.memberB === uid) list.push(room);
    }
    list.sort((a, b) => (b.lastMessageAt || b.updatedAt).localeCompare(a.lastMessageAt || a.updatedAt));
    return list;
  }

  addMessage(input: {
    roomId: string;
    senderId: string;
    senderName: string;
    text: string;
    clientMsgId: string;
  }): { message: ChatMessageRecord; duplicate: boolean } {
    const dedupeKey = `${input.roomId}:${input.clientMsgId}`;
    const existingMsgId = this.messageIdsByClientId.get(dedupeKey);
    const roomMessages = this.messagesByRoom.get(input.roomId) || [];
    if (existingMsgId) {
      const found = roomMessages.find((m) => m.id === existingMsgId);
      if (found) return { message: found, duplicate: true };
    }

    const now = new Date().toISOString();
    const message: ChatMessageRecord = {
      id: `msg_${crypto.randomBytes(10).toString('hex')}`,
      roomId: input.roomId,
      senderId: input.senderId,
      senderName: input.senderName.slice(0, 120),
      text: input.text,
      clientMsgId: input.clientMsgId,
      createdAt: now,
    };

    roomMessages.push(message);
    if (roomMessages.length > 500) {
      roomMessages.splice(0, roomMessages.length - 500);
    }
    this.messagesByRoom.set(input.roomId, roomMessages);
    this.messageIdsByClientId.set(dedupeKey, message.id);

    const room = this.rooms.get(input.roomId);
    if (room) {
      room.lastMessageText = message.text.slice(0, 240);
      room.lastMessageSenderId = message.senderId;
      room.lastMessageAt = now;
      room.updatedAt = now;
    }

    return { message, duplicate: false };
  }

  listMessages(roomId: string, limitCount = 80): ChatMessageRecord[] {
    const all = this.messagesByRoom.get(roomId) || [];
    const safeLimit = Math.max(1, Math.min(200, Math.floor(limitCount)));
    return all.slice(-safeLimit);
  }

  createCallRecord(input: {
    callId?: string;
    roomId: string;
    callerId: string;
    callerName: string;
    calleeId: string;
    calleeName: string;
  }): CallRecordItem {
    const callId = input.callId || `call_${crypto.randomBytes(10).toString('hex')}`;
    const existing = this.calls.get(callId);
    if (existing) return existing;

    const now = new Date().toISOString();
    const rec: CallRecordItem = {
      callId,
      roomId: input.roomId,
      callerId: input.callerId,
      callerName: input.callerName.slice(0, 120),
      calleeId: input.calleeId,
      calleeName: input.calleeName.slice(0, 120),
      participantUids: [input.callerId, input.calleeId].sort() as [string, string],
      status: 'ringing',
      durationSec: 0,
      startedAt: now,
    };
    this.calls.set(callId, rec);
    this.activeCallByUid.set(input.callerId, callId);
    this.activeCallByUid.set(input.calleeId, callId);
    return rec;
  }

  getCallRecord(callId: string): CallRecordItem | null {
    return this.calls.get(callId) || null;
  }

  updateCallStatus(
    callId: string,
    status: CallStatus,
    endReason?: string,
  ): CallRecordItem | null {
    const rec = this.calls.get(callId);
    if (!rec) return null;
    if (TERMINAL_CALL_STATUSES.has(rec.status)) return rec;

    const now = new Date();
    rec.status = status;
    if (status === 'accepted' && !rec.answeredAt) {
      rec.answeredAt = now.toISOString();
    }
    if (TERMINAL_CALL_STATUSES.has(status)) {
      rec.endedAt = now.toISOString();
      if (endReason) rec.endReason = endReason.slice(0, 200);
      if (rec.answeredAt) {
        rec.durationSec = Math.max(0, Math.min(86400, Math.round((now.getTime() - Date.parse(rec.answeredAt)) / 1000)));
      }
      if (this.activeCallByUid.get(rec.callerId) === callId) this.activeCallByUid.delete(rec.callerId);
      if (this.activeCallByUid.get(rec.calleeId) === callId) this.activeCallByUid.delete(rec.calleeId);
    }
    return rec;
  }

  getActiveCallForUser(uid: string): CallRecordItem | null {
    const callId = this.activeCallByUid.get(uid);
    if (!callId) return null;
    const rec = this.calls.get(callId);
    if (!rec || TERMINAL_CALL_STATUSES.has(rec.status)) {
      this.activeCallByUid.delete(uid);
      return null;
    }
    return rec;
  }

  listCallsForUser(uid: string, limitCount = 50): CallRecordItem[] {
    const list: CallRecordItem[] = [];
    for (const rec of this.calls.values()) {
      if (rec.callerId === uid || rec.calleeId === uid) list.push(rec);
    }
    list.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    return list.slice(0, Math.max(1, Math.min(100, limitCount)));
  }
}

export const chatStore = new InMemoryChatStore();
