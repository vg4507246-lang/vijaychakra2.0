import { useState, useMemo } from 'react';
import { Copy, Download, Check, RefreshCw, AlertCircle, ShieldAlert } from 'lucide-react';
import {
  formatJsonInput,
  encodeBase64Utf8,
  decodeBase64Utf8,
  computeLineDiff,
  decodeJwtToken,
  formatBytes,
} from '../../utils/toolLogic';
import { copyToClipboard, downloadTextFile } from '../../utils/browser';

function ActionBtn({
  onClick,
  children,
  variant = 'secondary',
}: {
  onClick: () => void;
  children: React.ReactNode;
  variant?: 'primary' | 'secondary';
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
        variant === 'primary'
          ? 'bg-sky-300 hover:bg-sky-200 text-zinc-950 font-semibold'
          : 'border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0B0D12] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800/80'
      }`}
    >
      {children}
    </button>
  );
}

const JSON_DRAFT_KEY = 'vc_draft_json_v1';
const JSON_DEFAULT =
  '{"platform":"VijayChakra","tagline":"One Platform. Every Tool.","tiers":["free","pro","business"],"native":true}';

export function JsonFormatterTool({ onSaveProject }: { onSaveProject?: (content: string) => void }) {
  const [input, setInput] = useState(() => {
    try {
      return sessionStorage.getItem(JSON_DRAFT_KEY) ?? JSON_DEFAULT;
    } catch {
      return JSON_DEFAULT;
    }
  });
  const [prevInput, setPrevInput] = useState<string | null>(null);
  const [indent, setIndent] = useState<number | 'minify'>(2);
  const [mobilePane, setMobilePane] = useState<'input' | 'output'>('input');
  const [copied, setCopied] = useState(false);

  const updateInput = (val: string) => {
    setInput(val);
    try {
      sessionStorage.setItem(JSON_DRAFT_KEY, val);
    } catch {
      // ignore storage quota errors
    }
  };

  const result = useMemo(() => formatJsonInput(input, indent), [input, indent]);

  const handleCopy = async () => {
    if (!result.output) return;
    if (await copyToClipboard(result.output)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setPrevInput(input);
        updateInput(text);
      }
    } catch {
      // clipboard permission denied — user can paste manually
    }
  };

  const handleClear = () => {
    setPrevInput(input);
    updateInput('');
  };

  const handleUndo = () => {
    if (prevInput !== null) {
      updateInput(prevInput);
      setPrevInput(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-200/70 dark:bg-zinc-900 border border-zinc-300/60 dark:border-zinc-800">
          {[
            { label: '2 Spaces', val: 2 as const },
            { label: '4 Spaces', val: 4 as const },
            { label: 'Minify', val: 'minify' as const },
          ].map((opt) => (
            <button
              key={String(opt.val)}
              type="button"
              onClick={() => setIndent(opt.val)}
              className={`min-h-[38px] px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                indent === opt.val
                  ? 'bg-white dark:bg-[#182236] text-zinc-900 dark:text-white shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ActionBtn onClick={handlePaste}>Paste</ActionBtn>
          <ActionBtn onClick={() => { setPrevInput(input); updateInput('{"status":"ok","items":[{"id":1,"name":"Alpha"},{"id":2,"name":"Beta"}]}'); }}>
            Sample
          </ActionBtn>
          {prevInput !== null && <ActionBtn onClick={handleUndo}>Undo</ActionBtn>}
          <ActionBtn onClick={handleClear}>Clear</ActionBtn>
          {onSaveProject && result.valid && (
            <ActionBtn onClick={() => onSaveProject(result.output)}>Save</ActionBtn>
          )}
          <ActionBtn onClick={() => result.output && downloadTextFile('formatted.json', result.output, 'application/json')}>
            <Download className="w-3.5 h-3.5" /> Export
          </ActionBtn>
          <ActionBtn variant="primary" onClick={handleCopy}>
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy Output'}
          </ActionBtn>
        </div>
      </div>

      {/* Mobile pane switcher (Input | Output) */}
      <div role="tablist" aria-label="Editor view" className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[var(--vc-bg-subtle)] lg:hidden">
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === 'input'}
          onClick={() => setMobilePane('input')}
          className={`min-h-[40px] text-xs font-semibold rounded-md cursor-pointer ${
            mobilePane === 'input' ? 'bg-[var(--vc-bg-elevated)] text-[var(--vc-text)] shadow-sm' : 'text-[var(--vc-text-muted)]'
          }`}
        >
          Input JSON
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === 'output'}
          onClick={() => setMobilePane('output')}
          className={`min-h-[40px] text-xs font-semibold rounded-md cursor-pointer ${
            mobilePane === 'output' ? 'bg-[var(--vc-bg-elevated)] text-[var(--vc-text)] shadow-sm' : 'text-[var(--vc-text-muted)]'
          }`}
        >
          Output {result.valid ? '✓' : '!'}
        </button>
      </div>

      <div className="grid lg:grid-cols-2 gap-4 items-stretch">
        <div className={`${mobilePane === 'input' ? 'flex' : 'hidden'} lg:flex flex-col gap-2`}>
          <label htmlFor="json-input" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
            Input JSON
          </label>
          <textarea
            id="json-input"
            value={input}
            onChange={(e) => updateInput(e.target.value)}
            spellCheck={false}
            placeholder="Paste raw or minified JSON..."
            className="w-full h-80 sm:h-96 p-4 font-mono text-sm sm:text-xs leading-relaxed rounded-xl border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#080A0E] text-zinc-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-400/45 resize-y"
          />
        </div>
        <div className={`${mobilePane === 'output' ? 'flex' : 'hidden'} lg:flex flex-col gap-2`}>
          <div className="flex items-center justify-between text-xs" aria-live="polite">
            <span className="font-medium text-zinc-600 dark:text-zinc-400">Formatted Output</span>
            {result.valid ? (
              <span className="text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                Valid · {result.keyCount} keys · {formatBytes(result.byteSize)}
              </span>
            ) : (
              <span className="text-rose-700 dark:text-rose-400 font-medium">Syntax Error</span>
            )}
          </div>
          {result.valid ? (
            <pre className="w-full h-80 sm:h-96 p-4 font-mono text-xs leading-relaxed rounded-xl border border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D12] text-zinc-900 dark:text-slate-100 overflow-auto">
              {result.output}
            </pre>
          ) : (
            <div role="alert" className="w-full h-80 sm:h-96 p-4 rounded-xl border border-rose-500/40 bg-rose-50 dark:bg-rose-950/20 text-rose-700 dark:text-rose-300 text-sm flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="font-mono text-xs break-words">{result.error}</div>
            </div>
          )}
        </div>
      </div>

      {/* Sticky mobile primary action bar in thumb zone */}
      <div className="lg:hidden sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-20 flex gap-2 p-2 rounded-xl border border-[var(--vc-border-strong)] bg-[var(--vc-bg-elevated)]/95 backdrop-blur-md shadow-[var(--vc-shadow-md)]">
        <button
          type="button"
          onClick={() => setMobilePane(mobilePane === 'input' ? 'output' : 'input')}
          className="flex-1 min-h-[44px] text-xs font-semibold rounded-lg border border-[var(--vc-border-strong)] text-[var(--vc-text)] cursor-pointer"
        >
          {mobilePane === 'input' ? 'View Output' : 'Edit Input'}
        </button>
        <button
          type="button"
          onClick={handleCopy}
          className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 text-xs font-semibold rounded-lg bg-[var(--vc-accent)] text-[var(--vc-accent-contrast)] cursor-pointer"
        >
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          {copied ? 'Copied' : 'Copy Output'}
        </button>
      </div>
    </div>
  );
}

export function Base64UrlTool() {
  const [mode, setMode] = useState<'base64' | 'url'>('base64');
  const [direction, setDirection] = useState<'encode' | 'decode'>('encode');
  const [input, setInput] = useState('VijayChakra Universal Tools — One Platform. Every Tool.');
  const [copied, setCopied] = useState(false);

  const output = useMemo(() => {
    if (!input) return { ok: true, value: '' };
    try {
      if (mode === 'base64') {
        return { ok: true, value: direction === 'encode' ? encodeBase64Utf8(input) : decodeBase64Utf8(input) };
      }
      return { ok: true, value: direction === 'encode' ? encodeURIComponent(input) : decodeURIComponent(input) };
    } catch (err) {
      return { ok: false, value: err instanceof Error ? err.message : 'Unable to transform input.' };
    }
  }, [input, mode, direction]);

  const handleCopy = async () => {
    if (output.ok && output.value && (await copyToClipboard(output.value))) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-200/70 dark:bg-zinc-900 border border-zinc-300/60 dark:border-zinc-800">
            {(['base64', 'url'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  mode === m
                    ? 'bg-white dark:bg-[#182236] text-zinc-900 dark:text-white shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                {m === 'base64' ? 'Base64 (UTF-8)' : 'URL Component'}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-200/70 dark:bg-zinc-900 border border-zinc-300/60 dark:border-zinc-800">
            {(['encode', 'decode'] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDirection(d)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer ${
                  direction === d
                    ? 'bg-white dark:bg-[#182236] text-zinc-900 dark:text-white shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <ActionBtn onClick={() => { if (output.ok) { setInput(output.value); setDirection(direction === 'encode' ? 'decode' : 'encode'); } }}>
            Swap &amp; Flip
          </ActionBtn>
          <ActionBtn variant="primary" onClick={handleCopy}>
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy Output'}
          </ActionBtn>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="space-y-2">
          <label htmlFor="enc-in" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
            Source Text
          </label>
          <textarea
            id="enc-in"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            className="w-full h-64 p-4 font-mono text-xs rounded-xl border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#080A0E] text-zinc-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-400/45 resize-none"
          />
        </div>
        <div className="space-y-2">
          <label htmlFor="enc-out" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
            Result
          </label>
          <textarea
            id="enc-out"
            readOnly
            value={output.value}
            className={`w-full h-64 p-4 font-mono text-xs rounded-xl border resize-none focus:outline-none ${
              output.ok
                ? 'border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D12] text-zinc-900 dark:text-slate-100'
                : 'border-rose-500/50 bg-rose-50 dark:bg-rose-950/20 text-rose-700 dark:text-rose-300'
            }`}
          />
        </div>
      </div>
    </div>
  );
}

const PASSPHRASE_WORDS = [
  'amber', 'anchor', 'atlas', 'breeze', 'canyon', 'cedar', 'cobalt', 'comet', 'coral', 'delta',
  'ember', 'falcon', 'fjord', 'forest', 'glacier', 'harbor', 'horizon', 'island', 'jasper', 'lantern',
  'marble', 'meadow', 'monarch', 'nebula', 'oasis', 'orchid', 'pebble', 'prism', 'quartz', 'river',
  'saffron', 'silver', 'spruce', 'summit', 'timber', 'valley', 'vector', 'velvet', 'willow', 'zenith',
];

function generateBatch(kind: 'uuid' | 'hex' | 'passphrase', count: number): string[] {
  const results: string[] = [];
  for (let i = 0; i < count; i++) {
    if (kind === 'uuid') {
      results.push(crypto.randomUUID());
    } else if (kind === 'hex') {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      results.push(Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(''));
    } else {
      const idx = new Uint32Array(4);
      crypto.getRandomValues(idx);
      const words = Array.from(idx, (n) => PASSPHRASE_WORDS[n % PASSPHRASE_WORDS.length]);
      results.push(`${words.join('-')}-${(idx[0] % 90) + 10}`);
    }
  }
  return results;
}

export function UuidGeneratorTool() {
  const [kind, setKind] = useState<'uuid' | 'hex' | 'passphrase'>('uuid');
  const [count, setCount] = useState(5);
  const [items, setItems] = useState<string[]>(() => generateBatch('uuid', 5));
  const [copied, setCopied] = useState(false);

  const regenerate = (nextKind = kind, nextCount = count) => {
    setItems(generateBatch(nextKind, nextCount));
  };

  const handleCopyAll = async () => {
    if (await copyToClipboard(items.join('\n'))) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-200/70 dark:bg-zinc-900 border border-zinc-300/60 dark:border-zinc-800">
            {[
              { id: 'uuid' as const, label: 'UUID v4' },
              { id: 'hex' as const, label: '128-bit Hex' },
              { id: 'passphrase' as const, label: 'Passphrase' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => { setKind(t.id); regenerate(t.id, count); }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  kind === t.id
                    ? 'bg-white dark:bg-[#182236] text-zinc-900 dark:text-white shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
            Count
            <select
              value={count}
              onChange={(e) => { const v = Number(e.target.value); setCount(v); regenerate(kind, v); }}
              className="px-2.5 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0B0D12] text-zinc-900 dark:text-slate-100 text-xs tabular-nums"
            >
              {[1, 5, 10, 20].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex items-center gap-2">
          <ActionBtn onClick={() => regenerate()}>
            <RefreshCw className="w-3.5 h-3.5" /> Regenerate
          </ActionBtn>
          <ActionBtn variant="primary" onClick={handleCopyAll}>
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied All' : 'Copy All'}
          </ActionBtn>
        </div>
      </div>

      <div className="rounded-xl border border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-[#080A0E] divide-y divide-zinc-200 dark:divide-zinc-800/80">
        {items.map((val, i) => (
          <div key={`${val}-${i}`} className="flex items-center justify-between gap-4 px-4 py-3 font-mono text-sm">
            <span className="truncate text-zinc-900 dark:text-slate-100 select-all">{val}</span>
            <button
              type="button"
              onClick={() => copyToClipboard(val)}
              aria-label={`Copy value ${i + 1}`}
              className="text-xs text-zinc-500 hover:text-sky-700 dark:text-sky-300 cursor-pointer shrink-0"
            >
              Copy
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function TextDiffTool() {
  const [left, setLeft] = useState('VijayChakra Universal Tools\n14 native tools ready\nDark mode enabled\nLocal password checker');
  const [right, setRight] = useState('VijayChakra Universal Tools\n14 native + 3 AI tools ready\nDark & light mode enabled\nLocal password checker\nStripe billing ready');

  const diff = useMemo(() => computeLineDiff(left, right), [left, right]);

  return (
    <div className="space-y-4">
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="space-y-2">
          <label htmlFor="diff-left" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Original Text</label>
          <textarea
            id="diff-left"
            value={left}
            onChange={(e) => setLeft(e.target.value)}
            className="w-full h-48 p-3.5 font-mono text-xs rounded-xl border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#080A0E] text-zinc-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-400/45 resize-none"
          />
        </div>
        <div className="space-y-2">
          <label htmlFor="diff-right" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Revised Text</label>
          <textarea
            id="diff-right"
            value={right}
            onChange={(e) => setRight(e.target.value)}
            className="w-full h-48 p-3.5 font-mono text-xs rounded-xl border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#080A0E] text-zinc-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-400/45 resize-none"
          />
        </div>
      </div>

      <div className="flex items-center gap-4 text-xs tabular-nums text-zinc-600 dark:text-zinc-400">
        <span className="text-emerald-600 dark:text-emerald-400 font-medium">+{diff.added} added</span>
        <span aria-hidden="true">·</span>
        <span className="text-rose-600 dark:text-rose-400 font-medium">-{diff.removed} removed</span>
        <span aria-hidden="true">·</span>
        <span>{diff.unchanged} unchanged</span>
      </div>

      <div className="rounded-xl border border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-[#080A0E] overflow-x-auto">
        <div className="font-mono text-xs divide-y divide-zinc-200/70 dark:divide-zinc-800/60 min-w-[420px]">
          {diff.lines.length === 0 ? (
            <div className="p-6 text-center text-zinc-500">Enter text above to compare lines.</div>
          ) : (
            diff.lines.map((line, idx) => (
              <div
                key={idx}
                className={`flex items-start gap-3 px-4 py-1.5 ${
                  line.type === 'added'
                    ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                    : line.type === 'removed'
                      ? 'bg-rose-500/10 text-rose-800 dark:text-rose-300'
                      : 'text-zinc-700 dark:text-zinc-300'
                }`}
              >
                <span className="w-8 shrink-0 text-right opacity-50 tabular-nums select-none">
                  {line.leftLine ?? ''}
                </span>
                <span className="w-8 shrink-0 text-right opacity-50 tabular-nums select-none">
                  {line.rightLine ?? ''}
                </span>
                <span className="w-4 shrink-0 select-none font-semibold">
                  {line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' '}
                </span>
                <span className="whitespace-pre-wrap break-all">{line.text || ' '}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function JwtHashTimestampTool() {
  const [tab, setTab] = useState<'jwt' | 'hash' | 'timestamp'>('jwt');
  const [jwt, setJwt] = useState(
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ2aWpheS0xMDI0IiwicGxhbiI6InBybyIsImlhdCI6MTczNDY4MTYwMH0.sample-signature-not-verified',
  );
  const [hashInput, setHashInput] = useState('VijayChakra Universal Tools');
  const [sha256, setSha256] = useState('');
  const [sha512, setSha512] = useState('');
  const [unixInput, setUnixInput] = useState(String(Math.floor(Date.now() / 1000)));

  const jwtDecoded = useMemo(() => decodeJwtToken(jwt), [jwt]);

  const computeHashes = async () => {
    const data = new TextEncoder().encode(hashInput);
    const buf256 = await crypto.subtle.digest('SHA-256', data);
    const buf512 = await crypto.subtle.digest('SHA-512', data);
    setSha256(Array.from(new Uint8Array(buf256), (b) => b.toString(16).padStart(2, '0')).join(''));
    setSha512(Array.from(new Uint8Array(buf512), (b) => b.toString(16).padStart(2, '0')).join(''));
  };

  const parsedDate = useMemo(() => {
    const num = Number(unixInput.trim());
    if (!Number.isFinite(num)) return null;
    const ms = Math.abs(num) > 1e12 ? num : num * 1000;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d;
  }, [unixInput]);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1 p-1 w-fit rounded-lg bg-zinc-200/70 dark:bg-zinc-900 border border-zinc-300/60 dark:border-zinc-800">
        {[
          { id: 'jwt' as const, label: 'JWT Decoder' },
          { id: 'hash' as const, label: 'SHA Hash' },
          { id: 'timestamp' as const, label: 'Unix Timestamp' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              tab === t.id
                ? 'bg-white dark:bg-[#182236] text-zinc-900 dark:text-white shadow-sm'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'jwt' && (
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>Decode only: this utility parses header and payload JSON locally and does not verify cryptographic signatures or secret keys.</span>
          </div>
          <textarea
            aria-label="JWT token input"
            value={jwt}
            onChange={(e) => setJwt(e.target.value)}
            className="w-full h-24 p-3.5 font-mono text-xs rounded-xl border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#080A0E] text-zinc-900 dark:text-slate-100 resize-none"
          />
          {jwtDecoded.valid ? (
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-zinc-500">Header</div>
                <pre className="p-4 rounded-xl border border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D12] font-mono text-xs overflow-auto">
                  {JSON.stringify(jwtDecoded.header, null, 2)}
                </pre>
              </div>
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-zinc-500">Payload</div>
                <pre className="p-4 rounded-xl border border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D12] font-mono text-xs overflow-auto">
                  {JSON.stringify(jwtDecoded.payload, null, 2)}
                </pre>
              </div>
            </div>
          ) : (
            <div className="text-xs text-rose-500">{jwtDecoded.error}</div>
          )}
        </div>
      )}

      {tab === 'hash' && (
        <div className="space-y-4">
          <textarea
            aria-label="Text to hash"
            value={hashInput}
            onChange={(e) => setHashInput(e.target.value)}
            className="w-full h-28 p-3.5 font-mono text-xs rounded-xl border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#080A0E] text-zinc-900 dark:text-slate-100 resize-none"
          />
          <ActionBtn variant="primary" onClick={computeHashes}>Generate Hashes</ActionBtn>
          {(sha256 || sha512) && (
            <div className="space-y-3">
              <div>
                <div className="text-xs text-zinc-500 mb-1">SHA-256</div>
                <div className="p-3 rounded-lg border border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D12] font-mono text-xs break-all select-all">{sha256}</div>
              </div>
              <div>
                <div className="text-xs text-zinc-500 mb-1">SHA-512</div>
                <div className="p-3 rounded-lg border border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D12] font-mono text-xs break-all select-all">{sha512}</div>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'timestamp' && (
        <div className="space-y-4 max-w-xl">
          <div className="flex gap-2">
            <input
              type="text"
              aria-label="Unix timestamp"
              value={unixInput}
              onChange={(e) => setUnixInput(e.target.value)}
              className="flex-1 px-3.5 py-2 font-mono text-sm rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#080A0E] text-zinc-900 dark:text-slate-100 tabular-nums"
            />
            <ActionBtn onClick={() => setUnixInput(String(Math.floor(Date.now() / 1000)))}>Now (s)</ActionBtn>
          </div>
          {parsedDate ? (
            <div className="rounded-xl border border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D12] divide-y divide-zinc-200 dark:divide-zinc-800 text-sm">
              <div className="flex justify-between px-4 py-3"><span className="text-zinc-500">ISO 8601 (UTC)</span><span className="font-mono tabular-nums">{parsedDate.toISOString()}</span></div>
              <div className="flex justify-between px-4 py-3"><span className="text-zinc-500">Local Time</span><span className="font-mono tabular-nums">{parsedDate.toLocaleString()}</span></div>
              <div className="flex justify-between px-4 py-3"><span className="text-zinc-500">Milliseconds</span><span className="font-mono tabular-nums">{parsedDate.getTime()}</span></div>
            </div>
          ) : (
            <div className="text-xs text-rose-500">Enter a valid Unix timestamp in seconds or milliseconds.</div>
          )}
        </div>
      )}
    </div>
  );
}
