/**
 * Pure, decoupled logic for VijayChakra Universal Tools.
 * Zero DOM dependencies so all functions are unit-tested with node:test.
 */

export interface TextStats {
  words: number;
  characters: number;
  charactersNoSpaces: number;
  sentences: number;
  paragraphs: number;
  readingTimeMinutes: number;
  speakingTimeMinutes: number;
  topKeywords: Array<{ word: string; count: number }>;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'are', 'from', 'your', 'have',
  'not', 'but', 'you', 'all', 'can', 'was', 'will', 'more', 'has', 'our',
  'into', 'their', 'about', 'which', 'when', 'them', 'then', 'than', 'also',
  'just', 'been', 'they', 'were', 'what', 'there', 'would', 'could', 'should',
]);

export function analyzeText(input: string): TextStats {
  const trimmed = input.trim();
  if (!trimmed) {
    return {
      words: 0,
      characters: 0,
      charactersNoSpaces: 0,
      sentences: 0,
      paragraphs: 0,
      readingTimeMinutes: 0,
      speakingTimeMinutes: 0,
      topKeywords: [],
    };
  }

  const wordsArr = trimmed.split(/\s+/).filter(Boolean);
  const words = wordsArr.length;
  const characters = input.length;
  const charactersNoSpaces = input.replace(/\s+/g, '').length;
  const sentences = trimmed
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter(Boolean).length;
  const paragraphs = trimmed
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter(Boolean).length;

  const freq = new Map<string, number>();
  for (const raw of wordsArr) {
    const clean = raw.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (clean.length < 3 || STOP_WORDS.has(clean)) continue;
    freq.set(clean, (freq.get(clean) || 0) + 1);
  }
  const topKeywords = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 6)
    .map(([word, count]) => ({ word, count }));

  return {
    words,
    characters,
    charactersNoSpaces,
    sentences: Math.max(sentences, 1),
    paragraphs: Math.max(paragraphs, 1),
    readingTimeMinutes: Math.max(1, Math.ceil(words / 225)),
    speakingTimeMinutes: Math.max(1, Math.ceil(words / 140)),
    topKeywords,
  };
}

export type CaseMode =
  | 'upper'
  | 'lower'
  | 'title'
  | 'sentence'
  | 'camel'
  | 'pascal'
  | 'snake'
  | 'kebab'
  | 'slug'
  | 'dedupe'
  | 'sort_asc'
  | 'sort_desc';

function tokenizeWords(input: string): string[] {
  return input
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_\-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.toLowerCase());
}

export function transformTextCase(input: string, mode: CaseMode): string {
  switch (mode) {
    case 'upper':
      return input.toUpperCase();
    case 'lower':
      return input.toLowerCase();
    case 'title':
      return input
        .toLowerCase()
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
    case 'sentence':
      return input
        .toLowerCase()
        .replace(/(^\s*[a-z]|[.!?]\s+[a-z])/g, (ch) => ch.toUpperCase());
    case 'camel': {
      const words = tokenizeWords(input);
      return words
        .map((w, i) => (i === 0 ? w : w.charAt(0).toUpperCase() + w.slice(1)))
        .join('');
    }
    case 'pascal':
      return tokenizeWords(input)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join('');
    case 'snake':
      return tokenizeWords(input).join('_');
    case 'kebab':
      return tokenizeWords(input).join('-');
    case 'slug':
      return input
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '')
        .trim()
        .replace(/[\s_-]+/g, '-');
    case 'dedupe': {
      const seen = new Set<string>();
      const out: string[] = [];
      for (const line of input.split(/\r?\n/)) {
        if (!seen.has(line)) {
          seen.add(line);
          out.push(line);
        }
      }
      return out.join('\n');
    }
    case 'sort_asc':
      return input
        .split(/\r?\n/)
        .sort((a, b) => a.localeCompare(b))
        .join('\n');
    case 'sort_desc':
      return input
        .split(/\r?\n/)
        .sort((a, b) => b.localeCompare(a))
        .join('\n');
    default:
      return input;
  }
}

export interface JsonResult {
  valid: boolean;
  output: string;
  error?: string;
  keyCount: number;
  byteSize: number;
}

function countKeys(value: unknown): number {
  if (Array.isArray(value)) {
    return value.reduce<number>((sum, item) => sum + countKeys(item), 0);
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    return entries.length + entries.reduce<number>((sum, [, v]) => sum + countKeys(v), 0);
  }
  return 0;
}

export function formatJsonInput(raw: string, indent: number | 'minify'): JsonResult {
  if (!raw.trim()) {
    return { valid: false, output: '', error: 'Enter JSON input to validate or format.', keyCount: 0, byteSize: 0 };
  }
  try {
    const parsed = JSON.parse(raw);
    const output = indent === 'minify' ? JSON.stringify(parsed) : JSON.stringify(parsed, null, indent);
    return {
      valid: true,
      output,
      keyCount: countKeys(parsed),
      byteSize: new TextEncoder().encode(output).length,
    };
  } catch (err) {
    return {
      valid: false,
      output: '',
      error: err instanceof Error ? err.message : 'Invalid JSON syntax.',
      keyCount: 0,
      byteSize: 0,
    };
  }
}

export function encodeBase64Utf8(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function decodeBase64Utf8(input: string): string {
  const clean = input.trim();
  if (!clean) return '';
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

export interface PasswordAnalysis {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Empty' | 'Very Weak' | 'Weak' | 'Fair' | 'Strong' | 'Very Strong';
  entropyBits: number;
  estimatedCrackTime: string;
  checks: {
    length12: boolean;
    hasLower: boolean;
    hasUpper: boolean;
    hasDigit: boolean;
    hasSymbol: boolean;
    noCommonPattern: boolean;
  };
}

const COMMON_PATTERNS = ['password', '123456', 'qwerty', 'admin', 'letmein', 'welcome', 'abc123'];

export function evaluatePasswordStrength(password: string): PasswordAnalysis {
  if (!password) {
    return {
      score: 0,
      label: 'Empty',
      entropyBits: 0,
      estimatedCrackTime: '—',
      checks: {
        length12: false,
        hasLower: false,
        hasUpper: false,
        hasDigit: false,
        hasSymbol: false,
        noCommonPattern: true,
      },
    };
  }

  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasDigit = /\d/.test(password);
  const hasSymbol = /[^a-zA-Z0-9]/.test(password);
  const length12 = password.length >= 12;
  const lowerPwd = password.toLowerCase();
  const noCommonPattern = !COMMON_PATTERNS.some((pat) => lowerPwd.includes(pat));

  let charset = 0;
  if (hasLower) charset += 26;
  if (hasUpper) charset += 26;
  if (hasDigit) charset += 10;
  if (hasSymbol) charset += 32;

  let entropyBits = charset > 0 ? Math.round(password.length * Math.log2(charset)) : 0;
  if (!noCommonPattern) entropyBits = Math.max(8, Math.round(entropyBits * 0.45));

  // Estimate guesses at 10B guesses/sec offline GPU attack
  const seconds = Math.pow(2, Math.max(0, entropyBits - 1)) / 1e10;
  let estimatedCrackTime = 'Instant';
  if (seconds >= 3.15e9) estimatedCrackTime = '100+ years';
  else if (seconds >= 3.15e7) estimatedCrackTime = `${Math.round(seconds / 3.15e7)} years`;
  else if (seconds >= 86400) estimatedCrackTime = `${Math.round(seconds / 86400)} days`;
  else if (seconds >= 3600) estimatedCrackTime = `${Math.round(seconds / 3600)} hours`;
  else if (seconds >= 60) estimatedCrackTime = `${Math.round(seconds / 60)} minutes`;
  else if (seconds >= 1) estimatedCrackTime = `${Math.round(seconds)} seconds`;

  let score: 0 | 1 | 2 | 3 | 4 = 0;
  if (entropyBits >= 80) score = 4;
  else if (entropyBits >= 60) score = 3;
  else if (entropyBits >= 42) score = 2;
  else if (entropyBits >= 28) score = 1;
  else score = 0;

  const labels: Record<number, PasswordAnalysis['label']> = {
    0: 'Very Weak',
    1: 'Weak',
    2: 'Fair',
    3: 'Strong',
    4: 'Very Strong',
  };

  return {
    score,
    label: labels[score],
    entropyBits,
    estimatedCrackTime,
    checks: { length12, hasLower, hasUpper, hasDigit, hasSymbol, noCommonPattern },
  };
}

export interface DiffLine {
  type: 'same' | 'added' | 'removed';
  text: string;
  leftLine?: number;
  rightLine?: number;
}

export function computeLineDiff(leftText: string, rightText: string): {
  lines: DiffLine[];
  added: number;
  removed: number;
  unchanged: number;
} {
  const a = leftText === '' ? [] : leftText.split(/\r?\n/);
  const b = rightText === '' ? [] : rightText.split(/\r?\n/);
  const m = a.length;
  const n = b.length;

  // Bounded DP table for LCS diff (up to 400x400 lines)
  if (m * n > 160_000) {
    const lines: DiffLine[] = [];
    const maxLen = Math.max(m, n);
    let added = 0;
    let removed = 0;
    let unchanged = 0;
    for (let i = 0; i < maxLen; i++) {
      if (a[i] === b[i]) {
        lines.push({ type: 'same', text: a[i], leftLine: i + 1, rightLine: i + 1 });
        unchanged++;
      } else {
        if (i < m) {
          lines.push({ type: 'removed', text: a[i], leftLine: i + 1 });
          removed++;
        }
        if (i < n) {
          lines.push({ type: 'added', text: b[i], rightLine: i + 1 });
          added++;
        }
      }
    }
    return { lines, added, removed, unchanged };
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) dp[i][j] = 1 + dp[i + 1][j + 1];
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;
  let added = 0;
  let removed = 0;
  let unchanged = 0;

  while (i < m && j < n) {
    if (a[i] === b[j]) {
      lines.push({ type: 'same', text: a[i], leftLine: i + 1, rightLine: j + 1 });
      unchanged++;
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      lines.push({ type: 'removed', text: a[i], leftLine: i + 1 });
      removed++;
      i++;
    } else {
      lines.push({ type: 'added', text: b[j], rightLine: j + 1 });
      added++;
      j++;
    }
  }
  while (i < m) {
    lines.push({ type: 'removed', text: a[i], leftLine: i + 1 });
    removed++;
    i++;
  }
  while (j < n) {
    lines.push({ type: 'added', text: b[j], rightLine: j + 1 });
    added++;
    j++;
  }

  return { lines, added, removed, unchanged };
}

/**
 * Deterministic recursive-descent arithmetic evaluator (NO eval / Function).
 * Supports +, -, *, /, %, ^, parentheses, and unary minus.
 */
export function evaluateMathExpression(expr: string): { ok: true; value: number } | { ok: false; error: string } {
  const cleaned = expr.replace(/\s+/g, '');
  if (!cleaned) return { ok: false, error: 'Enter an expression.' };
  if (!/^[0-9+\-*/%^().]+$/.test(cleaned)) {
    return { ok: false, error: 'Only numbers and operators (+ - * / % ^ ( )) are supported.' };
  }

  let pos = 0;
  const peek = () => cleaned[pos];
  const consume = () => cleaned[pos++];

  function parseNumber(): number {
    const start = pos;
    let dots = 0;
    while (pos < cleaned.length && /[0-9.]/.test(cleaned[pos])) {
      if (cleaned[pos] === '.') dots++;
      if (dots > 1) throw new Error('Invalid decimal number.');
      pos++;
    }
    if (start === pos) throw new Error(`Unexpected character '${peek() || 'end'}'.`);
    return Number(cleaned.slice(start, pos));
  }

  function parsePrimary(): number {
    const ch = peek();
    if (ch === '+') {
      consume();
      return parsePrimary();
    }
    if (ch === '-') {
      consume();
      return -parsePrimary();
    }
    if (ch === '(') {
      consume();
      const val = parseAddSub();
      if (consume() !== ')') throw new Error('Missing closing parenthesis.');
      return val;
    }
    return parseNumber();
  }

  function parsePower(): number {
    const base = parsePrimary();
    if (peek() === '^') {
      consume();
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  }

  function parseMulDiv(): number {
    let val = parsePower();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = consume();
      const rhs = parsePower();
      if (op === '*') val *= rhs;
      else if (op === '/') {
        if (rhs === 0) throw new Error('Division by zero.');
        val /= rhs;
      } else {
        if (rhs === 0) throw new Error('Modulo by zero.');
        val %= rhs;
      }
    }
    return val;
  }

  function parseAddSub(): number {
    let val = parseMulDiv();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const rhs = parseMulDiv();
      val = op === '+' ? val + rhs : val - rhs;
    }
    return val;
  }

  try {
    const result = parseAddSub();
    if (pos !== cleaned.length) throw new Error(`Unexpected token at position ${pos + 1}.`);
    if (!Number.isFinite(result)) throw new Error('Result is not finite.');
    return { ok: true, value: Math.round(result * 1e10) / 1e10 };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid expression.' };
  }
}

export function calculateGst(amount: number, ratePercent: number, mode: 'add' | 'remove') {
  const safeAmount = Math.max(0, amount);
  const safeRate = Math.max(0, ratePercent);
  if (mode === 'add') {
    const gstAmount = (safeAmount * safeRate) / 100;
    return { baseAmount: safeAmount, gstAmount, totalAmount: safeAmount + gstAmount };
  }
  const baseAmount = safeAmount / (1 + safeRate / 100);
  const gstAmount = safeAmount - baseAmount;
  return { baseAmount, gstAmount, totalAmount: safeAmount };
}

export function calculateEmi(principal: number, annualRatePercent: number, tenureMonths: number) {
  const p = Math.max(0, principal);
  const n = Math.max(1, Math.round(tenureMonths));
  const r = Math.max(0, annualRatePercent) / 12 / 100;
  if (r === 0) {
    const monthlyEmi = p / n;
    return { monthlyEmi, totalPayment: p, totalInterest: 0 };
  }
  const factor = Math.pow(1 + r, n);
  const monthlyEmi = (p * r * factor) / (factor - 1);
  const totalPayment = monthlyEmi * n;
  return { monthlyEmi, totalPayment, totalInterest: totalPayment - p };
}

export type UnitCategory = 'length' | 'weight' | 'temperature' | 'data';

const LINEAR_UNITS: Record<Exclude<UnitCategory, 'temperature'>, Record<string, number>> = {
  length: { m: 1, km: 1000, cm: 0.01, mm: 0.001, mi: 1609.344, yd: 0.9144, ft: 0.3048, in: 0.0254 },
  weight: { kg: 1, g: 0.001, mg: 1e-6, lb: 0.45359237, oz: 0.028349523125 },
  data: { B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4 },
};

export function convertUnit(value: number, category: UnitCategory, fromUnit: string, toUnit: string): number {
  if (category === 'temperature') {
    let celsius = value;
    if (fromUnit === 'F') celsius = (value - 32) * (5 / 9);
    else if (fromUnit === 'K') celsius = value - 273.15;

    if (toUnit === 'F') return Math.round((celsius * (9 / 5) + 32) * 1e4) / 1e4;
    if (toUnit === 'K') return Math.round((celsius + 273.15) * 1e4) / 1e4;
    return Math.round(celsius * 1e4) / 1e4;
  }

  const table = LINEAR_UNITS[category];
  const fromFactor = table[fromUnit] ?? 1;
  const toFactor = table[toUnit] ?? 1;
  return Math.round(((value * fromFactor) / toFactor) * 1e6) / 1e6;
}

export interface DecodedJwt {
  valid: boolean;
  header?: Record<string, unknown>;
  payload?: Record<string, unknown>;
  signaturePreview?: string;
  error?: string;
}

function decodeBase64UrlSegment(segment: string): string {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(segment.length / 4) * 4, '=');
  return decodeBase64Utf8(padded);
}

export function decodeJwtToken(token: string): DecodedJwt {
  const parts = token.trim().split('.');
  if (parts.length !== 3) {
    return { valid: false, error: 'A JWT must contain exactly 3 dot-separated segments (header.payload.signature).' };
  }
  try {
    const header = JSON.parse(decodeBase64UrlSegment(parts[0])) as Record<string, unknown>;
    const payload = JSON.parse(decodeBase64UrlSegment(parts[1])) as Record<string, unknown>;
    return {
      valid: true,
      header,
      payload,
      signaturePreview: parts[2].slice(0, 28) + (parts[2].length > 28 ? '…' : ''),
    };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? `Unable to decode JWT segments: ${err.message}` : 'Invalid JWT format.',
    };
  }
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
