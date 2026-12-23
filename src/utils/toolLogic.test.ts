import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeText,
  transformTextCase,
  formatJsonInput,
  encodeBase64Utf8,
  decodeBase64Utf8,
  evaluatePasswordStrength,
  computeLineDiff,
  evaluateMathExpression,
  calculateGst,
  calculateEmi,
  convertUnit,
  decodeJwtToken,
} from './toolLogic';
import {
  TOOL_CATALOG_COUNTS,
  TOOL_CATEGORIES,
  TOOL_REGISTRY,
  getToolBySlug,
  normalizeCategoryId,
  searchAndFilterTools,
} from '../data/toolRegistry';
import { fuzzySearchAndFilterTools } from './fuzzySearch';
import { formatINR, formatIndianCompact } from './i18n';

test('analyzeText calculates words, chars, sentences, paragraphs, and keywords', () => {
  const sample = 'VijayChakra builds universal tools.\n\nUniversal tools help developers work faster.';
  const res = analyzeText(sample);
  assert.equal(res.words, 10);
  assert.equal(res.sentences, 2);
  assert.equal(res.paragraphs, 2);
  assert.equal(res.readingTimeMinutes, 1);
  assert.equal(res.topKeywords[0].word, 'tools');
  assert.equal(res.topKeywords[0].count, 2);
});

test('transformTextCase supports casing, slug, dedupe, and sorting', () => {
  assert.equal(transformTextCase('hello world', 'title'), 'Hello World');
  assert.equal(transformTextCase('hello_world test', 'camel'), 'helloWorldTest');
  assert.equal(transformTextCase('hello world', 'snake'), 'hello_world');
  assert.equal(transformTextCase('VijayChakra Tools!', 'slug'), 'vijaychakra-tools');
  assert.equal(transformTextCase('b\na\nb', 'dedupe'), 'b\na');
  assert.equal(transformTextCase('c\na\nb', 'sort_asc'), 'a\nb\nc');
});

test('formatJsonInput formats valid JSON and reports syntax errors cleanly', () => {
  const ok = formatJsonInput('{"a":1,"b":{"c":true}}', 2);
  assert.equal(ok.valid, true);
  assert.equal(ok.keyCount, 3);
  assert.ok(ok.output.includes('\n  "a": 1'));

  const minified = formatJsonInput('{\n  "x": 1\n}', 'minify');
  assert.equal(minified.output, '{"x":1}');

  const bad = formatJsonInput('{invalid}', 2);
  assert.equal(bad.valid, false);
  assert.ok(bad.error && bad.error.length > 0);
});

test('Base64 UTF-8 encode/decode roundtrips unicode text safely', () => {
  const text = 'VijayChakra — नमस्ते 🚀';
  const encoded = encodeBase64Utf8(text);
  assert.equal(decodeBase64Utf8(encoded), text);
});

test('evaluatePasswordStrength detects weak vs strong passwords locally', () => {
  const weak = evaluatePasswordStrength('password123');
  assert.equal(weak.checks.noCommonPattern, false);
  assert.ok(weak.score <= 2);

  const strong = evaluatePasswordStrength('K9#vQ!2mZp$8xR4nL@7');
  assert.equal(strong.checks.length12, true);
  assert.equal(strong.checks.hasSymbol, true);
  assert.equal(strong.score, 4);
});

test('computeLineDiff accurately detects added, removed, and unchanged lines', () => {
  const diff = computeLineDiff('alpha\nbeta\ngamma', 'alpha\nbeta-2\ngamma\ndelta');
  assert.equal(diff.unchanged, 2);
  assert.equal(diff.removed, 1);
  assert.equal(diff.added, 2);
});

test('evaluateMathExpression respects precedence and blocks unsafe input', () => {
  const r1 = evaluateMathExpression('2 + 3 * (4 ^ 2)');
  assert.deepEqual(r1, { ok: true, value: 50 });

  const r2 = evaluateMathExpression('10 / 0');
  assert.equal(r2.ok, false);

  const r3 = evaluateMathExpression('alert(1)');
  assert.equal(r3.ok, false);
});

test('calculateGst, calculateEmi, and convertUnit return accurate numeric outputs', () => {
  const gstAdd = calculateGst(1000, 18, 'add');
  assert.equal(gstAdd.gstAmount, 180);
  assert.equal(gstAdd.totalAmount, 1180);

  const gstRem = calculateGst(1180, 18, 'remove');
  assert.equal(Math.round(gstRem.baseAmount), 1000);

  const emi = calculateEmi(100000, 0, 10);
  assert.equal(emi.monthlyEmi, 10000);

  assert.equal(convertUnit(1, 'length', 'km', 'm'), 1000);
  assert.equal(convertUnit(0, 'temperature', 'C', 'F'), 32);
  assert.equal(convertUnit(1, 'data', 'KB', 'B'), 1024);
});

test('decodeJwtToken parses header and payload locally without claiming verification', () => {
  const sampleHeader = btoa('{"alg":"HS256","typ":"JWT"}').replace(/=+$/, '');
  const samplePayload = btoa('{"sub":"user_42","name":"Vijay"}').replace(/=+$/, '');
  const decoded = decodeJwtToken(`${sampleHeader}.${samplePayload}.sig123456`);
  assert.equal(decoded.valid, true);
  assert.equal(decoded.header?.alg, 'HS256');
  assert.equal(decoded.payload?.name, 'Vijay');
});

test('searchAndFilterTools filters by query, category, status, plannedStatus, buildPhase, and favorites', () => {
  const jsonMatches = searchAndFilterTools(TOOL_REGISTRY, { query: 'json' });
  assert.ok(jsonMatches.some((t) => t.slug === 'json-formatter'));

  const nativeOnly = searchAndFilterTools(TOOL_REGISTRY, { status: 'native' });
  assert.equal(nativeOnly.length, 14);

  const aiOnly = searchAndFilterTools(TOOL_REGISTRY, { status: 'connected' });
  assert.equal(aiOnly.length, 3);

  const comingSoonOnly = searchAndFilterTools(TOOL_REGISTRY, { status: 'coming_soon' });
  assert.equal(comingSoonOnly.length, 983);

  const phase6 = searchAndFilterTools(TOOL_REGISTRY, { buildPhase: 6 });
  assert.equal(phase6.length, 3);

  const plannedExternal = searchAndFilterTools(TOOL_REGISTRY, { plannedStatus: 'external' });
  assert.equal(plannedExternal.length, 3);

  const legacyCat = searchAndFilterTools(TOOL_REGISTRY, { category: 'developer' });
  assert.equal(legacyCat.length, TOOL_CATALOG_COUNTS.byCategory['developer-and-web']);
  assert.equal(normalizeCategoryId('finance'), 'finance-india');

  const favs = searchAndFilterTools(TOOL_REGISTRY, {
    favoritesOnly: true,
    favoriteSlugs: ['qr-code-generator'],
  });
  assert.equal(favs.length, 1);
  assert.equal(favs[0].slug, 'qr-code-generator');
});

test('TOOL_REGISTRY contains all 1,000 seed entries across 19 categories with honest statuses and disclaimers', () => {
  assert.equal(TOOL_REGISTRY.length, 1000);
  assert.equal(TOOL_CATEGORIES.length, 19);
  assert.equal(TOOL_CATALOG_COUNTS.liveTotal, 17);
  assert.equal(TOOL_CATALOG_COUNTS.comingSoon, 983);

  // Unique IDs and primary slugs
  assert.equal(new Set(TOOL_REGISTRY.map((t) => t.id)).size, 1000);
  assert.equal(new Set(TOOL_REGISTRY.map((t) => t.slug)).size, 1000);

  // Every unbuilt tool stays strictly coming_soon and disabled
  for (const t of TOOL_REGISTRY) {
    if (!t.enabled) {
      assert.equal(t.status, 'coming_soon', `Expected unbuilt tool ${t.slug} to stay coming_soon`);
    }
  }

  // Both legacy live slugs and seed alias slugs resolve to the working tool
  assert.equal(getToolBySlug('password-strength')?.enabled, true);
  assert.equal(getToolBySlug('password-strength-checker')?.slug, 'password-strength');
  assert.equal(getToolBySlug('jwt-decoder')?.slug, 'jwt-hash-timestamp');
  assert.equal(getToolBySlug('ai-chat-assistant')?.slug, 'ai-assistant');

  // Compliance disclaimers attached appropriately
  assert.match(getToolBySlug('gst-calculator')?.disclaimer || '', /22 September 2025/i);
  assert.match(getToolBySlug('bmi-calculator')?.disclaimer || '', /not medical advice/i);
  assert.match(getToolBySlug('nda-template-builder')?.disclaimer || '', /do not constitute legal advice/i);
  assert.match(getToolBySlug('dns-lookup')?.disclaimer || '', /SSRF/i);
});

test('fuzzySearchAndFilterTools ranks exact/live tools first and filters browserOnly and access tiers', () => {
  const jsonRes = fuzzySearchAndFilterTools(TOOL_REGISTRY, { query: 'json format' });
  assert.equal(jsonRes[0]?.slug, 'json-formatter');

  const browserOnly = fuzzySearchAndFilterTools(TOOL_REGISTRY, { browserOnly: true });
  assert.equal(browserOnly.length, 14);
  assert.ok(browserOnly.every((t) => t.status === 'native' && !t.requiresProvider));

  const paidOnly = fuzzySearchAndFilterTools(TOOL_REGISTRY, { access: 'paid' });
  assert.ok(paidOnly.length > 100);
  assert.ok(paidOnly.every((t) => t.accessTier !== 'free'));

  const fuzzySub = fuzzySearchAndFilterTools(TOOL_REGISTRY, { query: 'jsnfrm' });
  assert.ok(fuzzySub.some((t) => t.slug === 'json-formatter'));
});

test('formatINR and formatIndianCompact format Indian lakh and crore amounts accurately', () => {
  assert.equal(formatINR(125000, 0), '₹1,25,000');
  assert.equal(formatIndianCompact(500000), '₹5.00 L');
  assert.equal(formatIndianCompact(25000000), '₹2.50 Cr');
});


