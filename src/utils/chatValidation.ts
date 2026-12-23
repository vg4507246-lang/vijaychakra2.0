import { z } from 'zod';

/**
 * Shared validation, room ID generation, rate-limit constants,
 * and friendly WebRTC/call error mapping used by both browser and server.
 */

export const MAX_CHAT_MESSAGE_LENGTH = 2000;
export const MAX_DISPLAY_NAME_LENGTH = 120;
export const MAX_ROOM_ID_LENGTH = 128;
export const CHAT_RATE_LIMIT_MAX_MESSAGES = 20;
export const CHAT_RATE_LIMIT_WINDOW_MS = 10_000;
export const CALL_RATE_LIMIT_MAX_INVITES = 6;
export const CALL_RATE_LIMIT_WINDOW_MS = 30_000;

export const safeIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .regex(/^[a-zA-Z0-9_\-]+$/, 'Identifier contains invalid characters.');

/**
 * Generates a deterministic, order-independent ID for a 1-to-1 chat room.
 * Guaranteed identical regardless of which participant initiates the room.
 */
export function buildDirectRoomId(uidA: string, uidB: string): string {
  const a = uidA.trim();
  const b = uidB.trim();
  if (!a || !b || a === b) {
    throw new Error('Two distinct user IDs are required to create a direct chat room.');
  }
  const [first, second] = [a, b].sort();
  return `dm_${first}__${second}`.slice(0, MAX_ROOM_ID_LENGTH);
}

/**
 * Sanitizes message text without stripping normal characters or punctuation.
 * React text bindings escape HTML automatically; we only trim and block null bytes.
 */
export function normalizeChatText(raw: string): string {
  return raw.replace(/\u0000/g, '').trim();
}

export const createRoomSchema = z.object({
  peerUid: safeIdSchema,
  peerName: z.string().trim().min(1).max(MAX_DISPLAY_NAME_LENGTH).optional(),
});

export const sendMessageSchema = z.object({
  roomId: safeIdSchema,
  text: z
    .string()
    .transform(normalizeChatText)
    .pipe(
      z
        .string()
        .min(1, 'Type a message before sending.')
        .max(MAX_CHAT_MESSAGE_LENGTH, `Messages must be ${MAX_CHAT_MESSAGE_LENGTH} characters or fewer.`),
    ),
  clientMsgId: safeIdSchema,
});

export const callInviteSchema = z.object({
  roomId: safeIdSchema,
  calleeId: safeIdSchema,
  callId: safeIdSchema.optional(),
});

export const callActionSchema = z.object({
  callId: safeIdSchema,
  roomId: safeIdSchema,
  reason: z.string().trim().max(200).optional(),
});

export const callSignalSchema = z.object({
  callId: safeIdSchema,
  roomId: safeIdSchema,
  toUid: safeIdSchema,
  kind: z.enum(['offer', 'answer', 'ice-candidate']),
  payload: z.record(z.string(), z.unknown()),
});

export const callStatusEnum = z.enum([
  'ringing',
  'accepted',
  'rejected',
  'missed',
  'ended',
  'failed',
]);

export type CallStatus = z.infer<typeof callStatusEnum>;

export const TERMINAL_CALL_STATUSES: ReadonlySet<CallStatus> = new Set([
  'rejected',
  'missed',
  'ended',
  'failed',
]);

export function formatCallDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/** Maps browser getUserMedia / WebRTC errors into plain, actionable user messages. */
export function mapMediaErrorToMessage(err: unknown): {
  title: string;
  message: string;
  code: 'permission_denied' | 'device_missing' | 'device_busy' | 'unsupported' | 'unknown';
} {
  const name =
    err && typeof err === 'object' && 'name' in err ? String((err as { name?: unknown }).name) : '';

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return {
      code: 'permission_denied',
      title: 'Camera or microphone blocked',
      message:
        'Browser permission was denied. Allow camera and microphone access in your address bar settings, then retry the call.',
    };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      code: 'device_missing',
      title: 'No camera or microphone found',
      message: 'Connect a camera and microphone (or check your device audio settings) and try again.',
    };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return {
      code: 'device_busy',
      title: 'Camera or microphone is in use',
      message: 'Another app or browser tab may be using your camera or mic. Close it and retry.',
    };
  }
  if (name === 'TypeError' || name === 'OverconstrainedError') {
    return {
      code: 'unsupported',
      title: 'Media device not supported',
      message: 'Your browser could not start video with the requested settings. Try audio-only or a modern browser.',
    };
  }
  return {
    code: 'unknown',
    title: 'Could not start video call',
    message: 'Something interrupted camera or microphone setup. Please check permissions and try again.',
  };
}

/** Sliding-window rate limiter helper reusable in server & unit tests. */
export class SlidingWindowRateLimiter {
  private buckets = new Map<string, number[]>();

  check(key: string, maxCount: number, windowMs: number, nowMs = Date.now()): {
    allowed: boolean;
    retryAfterMs: number;
    remaining: number;
  } {
    const cutoff = nowMs - windowMs;
    const prev = this.buckets.get(key) || [];
    const active = prev.filter((ts) => ts > cutoff);

    if (active.length >= maxCount) {
      const oldest = active[0] ?? nowMs;
      this.buckets.set(key, active);
      return {
        allowed: false,
        retryAfterMs: Math.max(250, oldest + windowMs - nowMs),
        remaining: 0,
      };
    }

    active.push(nowMs);
    if (this.buckets.size > 5000) {
      for (const [k, list] of this.buckets.entries()) {
        if (!list.some((ts) => ts > cutoff)) this.buckets.delete(k);
      }
    }
    this.buckets.set(key, active);
    return {
      allowed: true,
      retryAfterMs: 0,
      remaining: Math.max(0, maxCount - active.length),
    };
  }

  reset(key: string): void {
    this.buckets.delete(key);
  }
}
