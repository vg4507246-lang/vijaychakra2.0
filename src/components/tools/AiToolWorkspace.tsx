import { useState } from 'react';
import { Send, Loader2, AlertCircle, Copy, Check } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { copyToClipboard } from '../../utils/browser';

type AiMode = 'summarize' | 'rewrite' | 'code_explain' | 'prompt_builder';

export function AiToolWorkspace({ defaultMode }: { defaultMode: AiMode }) {
  const { incrementAiUsage } = useWorkspace();
  const [mode, setMode] = useState<AiMode>(defaultMode);
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const runAi = async () => {
    const trimmed = input.trim();
    if (!trimmed) {
      setError('Enter text or code to process.');
      return;
    }
    setLoading(true);
    setError('');
    setOutput('');
    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: trimmed, mode }),
      });
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok) {
        setError(data.error || 'AI service returned an error.');
      } else {
        setOutput(data.text || '');
        await incrementAiUsage();
      }
    } catch {
      setError('Unable to reach server AI endpoint. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-zinc-200/70 dark:bg-zinc-900 border border-zinc-300/60 dark:border-zinc-800">
          {[
            { id: 'summarize' as const, label: 'Summarize' },
            { id: 'rewrite' as const, label: 'Rewrite' },
            { id: 'code_explain' as const, label: 'Explain Code' },
            { id: 'prompt_builder' as const, label: 'Prompt Builder' },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                mode === m.id
                  ? 'bg-white dark:bg-[#182236] text-zinc-900 dark:text-white shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
        <span className="text-xs text-zinc-500">Server-side Gemini · 1 AI credit per run · Not retained on server</span>
      </div>

      <textarea
        aria-label="AI tool input"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        rows={6}
        placeholder={
          mode === 'code_explain'
            ? 'Paste a code snippet (remove secrets/API keys first)...'
            : mode === 'prompt_builder'
              ? 'Describe the task you want a structured prompt for...'
              : 'Paste text to summarize or rewrite...'
        }
        className="w-full p-4 rounded-xl border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#080A0E] text-zinc-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400/45 resize-none"
      />

      <div className="flex items-center justify-between">
        <span className="text-xs text-zinc-500">Review AI output before publishing; accuracy is not guaranteed.</span>
        <button
          type="button"
          onClick={runAi}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-sky-300 hover:bg-sky-200 disabled:opacity-50 text-zinc-950 cursor-pointer"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          {loading ? 'Processing…' : 'Run AI Tool'}
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl border border-rose-500/40 bg-rose-50 dark:bg-rose-950/20 text-xs text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {output && (
        <div className="rounded-xl border border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D12] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500">Output</span>
            <button
              type="button"
              onClick={async () => {
                if (await copyToClipboard(output)) {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                }
              }}
              className="inline-flex items-center gap-1 text-xs text-sky-700 dark:text-sky-300 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <div className="text-sm leading-relaxed text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap">{output}</div>
        </div>
      )}
    </div>
  );
}
