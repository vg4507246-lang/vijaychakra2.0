import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDirectRoomId,
  formatCallDuration,
  mapMediaErrorToMessage,
  MAX_CHAT_MESSAGE_LENGTH,
  sendMessageSchema,
  SlidingWindowRateLimiter,
} from './chatValidation';
import {
  buildIceServerConfig,
  signChatAccessToken,
  verifyChatAccessToken,
} from '../../server/chat/tokens';

test('buildDirectRoomId is deterministic and order-independent', () => {
  const r1 = buildDirectRoomId('user_b', 'user_a');
  const r2 = buildDirectRoomId('user_a', 'user_b');
  assert.equal(r1, r2);
  assert.equal(r1, 'dm_user_a__user_b');
});

test('buildDirectRoomId rejects empty or identical user IDs', () => {
  assert.throws(() => buildDirectRoomId('same_id', 'same_id'));
  assert.throws(() => buildDirectRoomId('', 'user_b'));
  assert.throws(() => buildDirectRoomId('user_a', '   '));
});

test('sendMessageSchema normalizes text, strips null bytes, and enforces max length', () => {
  const valid = sendMessageSchema.safeParse({
    roomId: 'dm_a__b',
    text: '  Hello\u0000 world!  ',
    clientMsgId: 'msg_01',
  });
  assert.equal(valid.success, true);
  if (valid.success) {
    assert.equal(valid.data.text, 'Hello world!');
  }

  const empty = sendMessageSchema.safeParse({
    roomId: 'dm_a__b',
    text: '   \u0000  ',
    clientMsgId: 'msg_02',
  });
  assert.equal(empty.success, false);

  const tooLong = sendMessageSchema.safeParse({
    roomId: 'dm_a__b',
    text: 'a'.repeat(MAX_CHAT_MESSAGE_LENGTH + 1),
    clientMsgId: 'msg_03',
  });
  assert.equal(tooLong.success, false);

  const badRoom = sendMessageSchema.safeParse({
    roomId: '../etc/passwd',
    text: 'Hi',
    clientMsgId: 'msg_04',
  });
  assert.equal(badRoom.success, false);
});

test('SlidingWindowRateLimiter throttles above maxCount and recovers after window', () => {
  const limiter = new SlidingWindowRateLimiter();
  const base = 1_000_000;
  assert.equal(limiter.check('u1', 3, 10_000, base).allowed, true);
  assert.equal(limiter.check('u1', 3, 10_000, base + 100).allowed, true);
  assert.equal(limiter.check('u1', 3, 10_000, base + 200).allowed, true);

  const blocked = limiter.check('u1', 3, 10_000, base + 300);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterMs > 0);

  // Separate user is unaffected
  assert.equal(limiter.check('u2', 3, 10_000, base + 300).allowed, true);

  // Original user recovers once window slides past first event
  assert.equal(limiter.check('u1', 3, 10_000, base + 10_001).allowed, true);
});

test('formatCallDuration pads minutes and seconds cleanly', () => {
  assert.equal(formatCallDuration(0), '00:00');
  assert.equal(formatCallDuration(9), '00:09');
  assert.equal(formatCallDuration(65), '01:05');
  assert.equal(formatCallDuration(3661), '61:01');
  assert.equal(formatCallDuration(-5), '00:00');
  assert.equal(formatCallDuration(Number.NaN), '00:00');
});

test('mapMediaErrorToMessage handles all major camera/mic error classes', () => {
  assert.equal(mapMediaErrorToMessage({ name: 'NotAllowedError' }).code, 'permission_denied');
  assert.equal(mapMediaErrorToMessage({ name: 'PermissionDeniedError' }).code, 'permission_denied');
  assert.equal(mapMediaErrorToMessage({ name: 'NotFoundError' }).code, 'device_missing');
  assert.equal(mapMediaErrorToMessage({ name: 'NotReadableError' }).code, 'device_busy');
  assert.equal(mapMediaErrorToMessage({ name: 'OverconstrainedError' }).code, 'unsupported');
  assert.equal(mapMediaErrorToMessage(new Error('weird')).code, 'unknown');
});

test('signChatAccessToken and verifyChatAccessToken validate, reject tampering, and expire', () => {
  const secret = 'unit-test-chat-secret-1234567890';
  const issued = signChatAccessToken({
    uid: 'user_42',
    name: 'Asha',
    authSource: 'session',
    ttlSeconds: 60,
    secretOverride: secret,
  });

  const ok = verifyChatAccessToken(issued.token, secret);
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.payload.sub, 'user_42');
    assert.equal(ok.payload.name, 'Asha');
    assert.equal(ok.payload.authSource, 'session');
  }

  // Wrong secret rejected
  const wrongSecret = verifyChatAccessToken(issued.token, 'different-secret-9999999999999');
  assert.equal(wrongSecret.ok, false);
  if (!wrongSecret.ok) assert.equal(wrongSecret.reason, 'signature');

  // Tampered payload rejected
  const parts = issued.token.split('.');
  const tampered = `${parts[0]}.${Buffer.from('{"sub":"admin","name":"Fake","authSource":"session","iat":1,"exp":9999999999}').toString('base64url')}.${parts[2]}`;
  const tamperedRes = verifyChatAccessToken(tampered, secret);
  assert.equal(tamperedRes.ok, false);

  // Expired token rejected
  const futureSec = Math.floor(Date.now() / 1000) + 120;
  const expiredRes = verifyChatAccessToken(issued.token, secret, futureSec);
  assert.equal(expiredRes.ok, false);
  if (!expiredRes.ok) assert.equal(expiredRes.reason, 'expired');

  // Malformed / missing rejected
  assert.equal(verifyChatAccessToken('', secret).ok, false);
  assert.equal(verifyChatAccessToken('not-a-token', secret).ok, false);
});

test('buildIceServerConfig falls back to STUN-only honestly and builds ephemeral HMAC TURN creds', () => {
  const prevUrls = process.env.TURN_URLS;
  const prevSecret = process.env.TURN_SECRET;
  const prevUser = process.env.TURN_USERNAME;
  const prevCred = process.env.TURN_CREDENTIAL;

  try {
    delete process.env.TURN_URLS;
    delete process.env.TURN_SECRET;
    delete process.env.TURN_USERNAME;
    delete process.env.TURN_CREDENTIAL;

    const stunOnly = buildIceServerConfig('user_1');
    assert.equal(stunOnly.turnConfigured, false);
    assert.equal(stunOnly.turnMode, 'stun_only');
    assert.ok(stunOnly.iceServers.length >= 1);

    process.env.TURN_URLS = 'turn:turn.example.com:3478?transport=udp,turns:turn.example.com:5349';
    process.env.TURN_SECRET = 'shared-turn-secret-example';

    const hmac = buildIceServerConfig('user_1');
    assert.equal(hmac.turnConfigured, true);
    assert.equal(hmac.turnMode, 'ephemeral_hmac');
    assert.equal(hmac.iceServers.length, 2);
    const turnEntry = hmac.iceServers[1];
    assert.ok(turnEntry.username && turnEntry.username.endsWith(':user_1'));
    assert.ok(turnEntry.credential && turnEntry.credential.length > 10);
  } finally {
    if (prevUrls === undefined) delete process.env.TURN_URLS;
    else process.env.TURN_URLS = prevUrls;
    if (prevSecret === undefined) delete process.env.TURN_SECRET;
    else process.env.TURN_SECRET = prevSecret;
    if (prevUser === undefined) delete process.env.TURN_USERNAME;
    else process.env.TURN_USERNAME = prevUser;
    if (prevCred === undefined) delete process.env.TURN_CREDENTIAL;
    else process.env.TURN_CREDENTIAL = prevCred;
  }
});
