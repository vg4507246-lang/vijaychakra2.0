import express, { type Request, type Response, type NextFunction } from 'express';
import { getApps, getApp, initializeApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { SESSION_COOKIE_NAME } from '../auth/routes';
import { authStore } from '../auth/store';
import {
  buildDirectRoomId,
  CHAT_RATE_LIMIT_MAX_MESSAGES,
  CHAT_RATE_LIMIT_WINDOW_MS,
  createRoomSchema,
  safeIdSchema,
  sendMessageSchema,
  SlidingWindowRateLimiter,
} from '../../src/utils/chatValidation';
import { chatStore } from './store';
import { buildIceServerConfig, signChatAccessToken } from './tokens';

export interface VerifiedChatIdentity {
  uid: string;
  name: string;
  photoURL?: string;
  authSource: 'session' | 'firebase';
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      chatUser?: VerifiedChatIdentity;
    }
  }
}

const restMessageLimiter = new SlidingWindowRateLimiter();

function getFirebaseAdminAuth() {
  const projectId = firebaseConfig.projectId;
  if (!projectId || projectId === 'remixed-project-id') return null;
  const app = getApps().length > 0 ? getApp() : initializeApp({ projectId });
  return getAdminAuth(app);
}

/**
 * Verifies caller identity via either:
 *  1) Existing `vc_session` HttpOnly cookie from /api/auth/*
 *  2) Firebase ID token in `Authorization: Bearer <token>` (verifyIdToken needs zero IAM!)
 */
export async function resolveChatIdentity(req: Request): Promise<VerifiedChatIdentity | null> {
  // 1) Check server cookie session first
  const rawSession = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  if (rawSession) {
    const session = authStore.getSessionByRawToken(rawSession);
    if (session) {
      const user = authStore.getUserById(session.userId);
      if (user) {
        return {
          uid: user.id,
          name: user.name || 'User',
          authSource: 'session',
        };
      }
    }
  }

  // 2) Check Firebase Bearer ID token (no IAM required for cryptographic signature verification)
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const idToken = authHeader.slice('Bearer '.length).trim();
    if (idToken.length > 20) {
      try {
        const adminAuth = getFirebaseAdminAuth();
        if (adminAuth) {
          const decoded = await adminAuth.verifyIdToken(idToken);
          const displayName =
            (typeof decoded.name === 'string' && decoded.name.trim()) ||
            (typeof decoded.email === 'string' ? decoded.email.split('@')[0] : '') ||
            'Workspace User';
          return {
            uid: decoded.uid,
            name: displayName.slice(0, 120),
            ...(typeof decoded.picture === 'string' ? { photoURL: decoded.picture.slice(0, 512) } : {}),
            authSource: 'firebase',
          };
        }
      } catch {
        return null;
      }
    }
  }

  return null;
}

async function requireChatAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const identity = await resolveChatIdentity(req);
  if (!identity) {
    res.status(401).json({
      error: 'Sign in to access live chat and video calling.',
      code: 'CHAT_UNAUTHORIZED',
    });
    return;
  }
  req.chatUser = identity;
  chatStore.upsertDirectoryUser({
    uid: identity.uid,
    displayName: identity.name,
    photoURL: identity.photoURL,
    authSource: identity.authSource,
  });
  next();
}

export const chatRouter = express.Router();

chatRouter.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('Cache-Control', 'no-store, private');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});

// Mint short-lived signed Socket.IO access token (5 min TTL)
chatRouter.post('/token', requireChatAuth, (req: Request, res: Response) => {
  const user = req.chatUser!;
  const issued = signChatAccessToken({
    uid: user.uid,
    name: user.name,
    authSource: user.authSource,
  });
  res.json({
    token: issued.token,
    expiresAt: issued.expiresAt,
    ttlSeconds: issued.ttlSeconds,
    user: {
      uid: user.uid,
      name: user.name,
      photoURL: user.photoURL || null,
      authSource: user.authSource,
    },
  });
});

// Server-generated ICE / STUN / TURN credentials (secrets never leave server)
chatRouter.get('/ice-servers', requireChatAuth, (req: Request, res: Response) => {
  const user = req.chatUser!;
  const ice = buildIceServerConfig(user.uid);
  res.json(ice);
});

// List signed-in users available for 1-to-1 chat (non-PII only)
chatRouter.get('/directory', requireChatAuth, (req: Request, res: Response) => {
  const user = req.chatUser!;
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  // Include any server-auth users so email/password users can discover each other too
  for (const rec of authStore.users.values()) {
    if (!chatStore.directory.has(rec.id)) {
      chatStore.upsertDirectoryUser({
        uid: rec.id,
        displayName: rec.name,
        authSource: 'session',
      });
    }
  }
  res.json({
    users: chatStore.listDirectoryUsers(user.uid, q),
    onlineUids: chatStore.listOnlineUids(),
  });
});

// List rooms belonging strictly to the authenticated caller
chatRouter.get('/rooms', requireChatAuth, (req: Request, res: Response) => {
  const user = req.chatUser!;
  const rooms = chatStore.listRoomsForUser(user.uid).map((room) => {
    const peerUid = room.memberA === user.uid ? room.memberB : room.memberA;
    const peerName = room.memberA === user.uid ? room.memberBName : room.memberAName;
    return {
      ...room,
      peerUid,
      peerName,
      peerOnline: chatStore.isUserOnline(peerUid),
    };
  });
  res.json({ rooms });
});

// Create or get a deterministic 1-to-1 room
chatRouter.post('/rooms', requireChatAuth, (req: Request, res: Response) => {
  const user = req.chatUser!;
  const parsed = createRoomSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Select a valid user to start a chat.', code: 'INVALID_PEER' });
    return;
  }
  const { peerUid, peerName } = parsed.data;
  if (peerUid === user.uid) {
    res.status(400).json({ error: 'You cannot start a direct chat with yourself.', code: 'SELF_CHAT_NOT_ALLOWED' });
    return;
  }

  const room = chatStore.getOrCreateDirectRoom({
    actorUid: user.uid,
    actorName: user.name,
    peerUid,
    peerName,
  });

  res.status(201).json({
    room: {
      ...room,
      peerUid,
      peerName: room.memberA === user.uid ? room.memberBName : room.memberAName,
      peerOnline: chatStore.isUserOnline(peerUid),
    },
  });
});

// Load saved message history for a room (strict membership check)
chatRouter.get('/rooms/:roomId/messages', requireChatAuth, (req: Request, res: Response) => {
  const user = req.chatUser!;
  const parsedId = safeIdSchema.safeParse(req.params.roomId);
  if (!parsedId.success) {
    res.status(400).json({ error: 'Invalid room ID.', code: 'INVALID_ROOM_ID' });
    return;
  }
  const roomId = parsedId.data;
  const room = chatStore.getRoom(roomId);
  if (!room) {
    res.status(404).json({ error: 'Chat room not found.', code: 'ROOM_NOT_FOUND' });
    return;
  }
  if (!chatStore.isRoomMember(roomId, user.uid)) {
    res.status(403).json({ error: 'You are not a member of this chat room.', code: 'ROOM_FORBIDDEN' });
    return;
  }
  const limitRaw = Number(req.query.limit || 80);
  const messages = chatStore.listMessages(roomId, Number.isFinite(limitRaw) ? limitRaw : 80);
  res.json({ roomId, messages });
});

// REST message send fallback (also rate limited and member-checked)
chatRouter.post('/rooms/:roomId/messages', requireChatAuth, (req: Request, res: Response) => {
  const user = req.chatUser!;
  const parsed = sendMessageSchema.safeParse({
    roomId: req.params.roomId,
    text: req.body?.text,
    clientMsgId: req.body?.clientMsgId,
  });
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid message payload.',
      code: 'INVALID_MESSAGE',
    });
    return;
  }

  const { roomId, text, clientMsgId } = parsed.data;
  if (!chatStore.isRoomMember(roomId, user.uid)) {
    res.status(403).json({ error: 'You are not a member of this chat room.', code: 'ROOM_FORBIDDEN' });
    return;
  }

  const rate = restMessageLimiter.check(
    `msg:${user.uid}`,
    CHAT_RATE_LIMIT_MAX_MESSAGES,
    CHAT_RATE_LIMIT_WINDOW_MS,
  );
  if (!rate.allowed) {
    res.status(429).json({
      error: `You are sending messages too fast. Please wait ${Math.ceil(rate.retryAfterMs / 1000)}s.`,
      code: 'RATE_LIMITED',
      retryAfterMs: rate.retryAfterMs,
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

  res.status(duplicate ? 200 : 201).json({ message, duplicate });
});

// Call history for the signed-in user only
chatRouter.get('/calls', requireChatAuth, (req: Request, res: Response) => {
  const user = req.chatUser!;
  res.json({ calls: chatStore.listCallsForUser(user.uid, 50) });
});

// Helper check exposed for tests/debug health
chatRouter.get('/status', requireChatAuth, (req: Request, res: Response) => {
  const user = req.chatUser!;
  const ice = buildIceServerConfig(user.uid);
  res.json({
    ok: true,
    uid: user.uid,
    authSource: user.authSource,
    turnConfigured: ice.turnConfigured,
    turnMode: ice.turnMode,
    onlineCount: chatStore.listOnlineUids().length,
  });
});

// Re-export buildDirectRoomId helper if needed
export { buildDirectRoomId };
