import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateLocalPasswordStrength,
  isCommonPassword,
  loginSchema,
  maskEmail,
  normalizeEmail,
  sanitizeCallbackUrl,
  signupSchema,
} from './authValidation';
import { InMemoryRateLimitStore } from '../../server/auth/rateLimit';
import {
  generateOpaqueToken,
  hashToken,
  verifyTokenHash,
} from '../../server/auth/security';

test('normalizeEmail trims and lowercases email addresses', () => {
  assert.equal(normalizeEmail('  Alice.Smith+Test@Example.COM  '), 'alice.smith+test@example.com');
});

test('maskEmail hides full email local-part', () => {
  assert.equal(maskEmail('vg4507246@gmail.com'), 'vg***@gmail.com');
  assert.equal(maskEmail('a@example.com'), 'a***@example.com');
});

test('isCommonPassword rejects known weak and repeated passwords', () => {
  assert.equal(isCommonPassword('password123'), true);
  assert.equal(isCommonPassword('PASSWORD123'), true);
  assert.equal(isCommonPassword('aaaaaaaaaa'), true);
  assert.equal(isCommonPassword('Correct-Horse-Battery-99!'), false);
});

test('evaluateLocalPasswordStrength rates weak vs strong passwords accurately', () => {
  const weak = evaluateLocalPasswordStrength('password123');
  assert.equal(weak.score, 1);
  assert.equal(weak.checks.notCommon, false);

  const strong = evaluateLocalPasswordStrength('Obsidian#Copper2026');
  assert.equal(strong.score, 4);
  assert.equal(strong.label, 'Very strong');
  assert.equal(strong.checks.minLength, true);
});

test('signupSchema requires consent, 10+ non-common password, and matching optional confirmPassword', () => {
  const bad = signupSchema.safeParse({
    name: 'Test User',
    email: 'user@example.com',
    password: 'password123',
    acceptTerms: false,
  });
  assert.equal(bad.success, false);

  const mismatch = signupSchema.safeParse({
    name: 'Test User',
    email: 'user@example.com',
    password: 'Copper#Vault2026',
    confirmPassword: 'Different#Vault2026',
    acceptTerms: true,
  });
  assert.equal(mismatch.success, false);

  const valid = signupSchema.safeParse({
    name: 'Test User',
    email: '  USER@Example.COM ',
    password: 'Copper#Vault2026',
    confirmPassword: '',
    acceptTerms: true,
  });
  assert.equal(valid.success, true);
  if (valid.success) assert.equal(valid.data.email, 'user@example.com');
});

test('loginSchema handles SQLi/XSS strings as plain data without throwing', () => {
  const sqli = loginSchema.safeParse({
    email: "admin' OR 1=1 --",
    password: "' OR '1'='1",
  });
  assert.equal(sqli.success, false);

  const apostropheEmail = loginSchema.safeParse({
    email: "o'brien@example.com",
    password: "' OR '1'='1",
  });
  assert.equal(apostropheEmail.success, true);
  if (apostropheEmail.success) {
    assert.equal(apostropheEmail.data.email, "o'brien@example.com");
  }

  const xss = loginSchema.safeParse({
    email: '<script>alert(1)</script>',
    password: 'x',
  });
  assert.equal(xss.success, false);
});

test('sanitizeCallbackUrl allows safe same-site routes and blocks open redirects', () => {
  assert.equal(sanitizeCallbackUrl('/dashboard'), '/dashboard');
  assert.equal(sanitizeCallbackUrl('/dashboard?tab=billing'), '/dashboard?tab=billing');
  assert.equal(sanitizeCallbackUrl('/tool/json-formatter'), '/tool/json-formatter');
  assert.equal(sanitizeCallbackUrl('/account/security'), '/account/security');

  // Open-redirect attack vectors
  assert.equal(sanitizeCallbackUrl('https://evil.com/phish'), '/dashboard');
  assert.equal(sanitizeCallbackUrl('//evil.com/phish'), '/dashboard');
  assert.equal(sanitizeCallbackUrl('/\\evil.com'), '/dashboard');
  assert.equal(sanitizeCallbackUrl('/%2f/evil.com'), '/dashboard');
  assert.equal(sanitizeCallbackUrl('javascript:alert(1)'), '/dashboard');
  assert.equal(sanitizeCallbackUrl('data:text/html,<h1>hi</h1>'), '/dashboard');
  assert.equal(sanitizeCallbackUrl('/login'), '/dashboard');
  assert.equal(sanitizeCallbackUrl('/signup'), '/dashboard');
  assert.equal(sanitizeCallbackUrl('/unknown-external-path'), '/dashboard');
});

test('opaque token hashing uses constant-time comparison and detects tampering', () => {
  const token = generateOpaqueToken();
  const hash = hashToken(token);
  assert.equal(verifyTokenHash(token, hash), true);
  assert.equal(verifyTokenHash(`${token}x`, hash), false);
  assert.equal(verifyTokenHash('wrong-token', hash), false);
});

test('InMemoryRateLimitStore enforces window limits and progressive lockout', () => {
  const store = new InMemoryRateLimitStore();
  assert.equal(store.hit('ip:1', 2, 60_000).allowed, true);
  assert.equal(store.hit('ip:1', 2, 60_000).allowed, true);
  const blocked = store.hit('ip:1', 2, 60_000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds > 0);

  for (let i = 0; i < 4; i++) {
    assert.equal(store.recordFailure('acct:1').lockedUntil, 0);
  }
  const locked5 = store.recordFailure('acct:1');
  assert.ok(locked5.lockedUntil > Date.now());
  assert.ok(locked5.retryAfterSeconds >= 55);

  const locked6 = store.recordFailure('acct:1');
  assert.ok(locked6.retryAfterSeconds > locked5.retryAfterSeconds);

  store.reset('acct:1');
  assert.equal(store.getState('acct:1').attempts, 0);
});
