import { useState } from 'react';
import { Send, Loader2, AlertCircle, ArrowRight } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import type { AppRoute } from '../components/Navbar';

interface Message {
  role: 'user' | 'assistant';
  text: string;
}

const STARTERS = [
  'Which tool should I use to validate an API payload and compare two versions?',
  'Help me outline a concise 1-page resume summary for a frontend engineer.',
  'Suggest a 2-hour focused study session workflow using VijayChakra tools.',
  'Explain what JSON Web Token decoding does versus signature verification.',
];

export function AssistantPage({ navigate }: { navigate: (next: AppRoute) => void }) {
  const { incrementAiUsage } = useWorkspace();
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'assistant',
      text: 'Welcome to the VijayChakra Assistant. Tell me what you are trying to build, write, or analyze, and I will guide you to the right native tool or help draft it right here. Prompts are processed server-side with store: false.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const sendMessage = async (textToSend?: string) => {
    const prompt = (textToSend ?? input).trim();
    if (!prompt || loading) return;
    setError('');
    setInput('');
    const nextHistory = [...messages, { role: 'user' as const, text: prompt }];
    setMessages(nextHistory);
    setLoading(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          mode: 'assistant',
          history: messages.slice(-6),
        }),
      });
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok) {
        setError(data.error || 'Unable to reach AI assistant right now.');
      } else {
        setMessages((prev) => [...prev, { role: 'assistant', text: data.text || '' }]);
        await incrementAiUsage();
      }
    } catch {
      setError('Network error while contacting server AI endpoint.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-6 py-12 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1.5">
          <h1 className="text-3xl font-bold font-display tracking-tight text-zinc-900 dark:text-white">
            AI Workflow Assistant
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Powered by server-side Gemini. 1 AI credit per message. Do not paste passwords or secret keys.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate({ page: 'tools' })}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 dark:text-sky-300 hover:underline underline-offset-4 whitespace-nowrap cursor-pointer"
        >
          Browse tool catalog <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Starter Prompts */}
      {messages.length <= 1 && (
        <div className="grid sm:grid-cols-2 gap-3">
          {STARTERS.map((starter) => (
            <button
              key={starter}
              type="button"
              onClick={() => sendMessage(starter)}
              className="text-left p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12] hover:border-sky-400/60 text-xs leading-relaxed text-zinc-700 dark:text-zinc-300 transition-colors cursor-pointer"
            >
              {starter}
            </button>
          ))}
        </div>
      )}

      {/* Conversation Thread */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0B0D12] overflow-hidden flex flex-col min-h-[420px]">
        <div className="flex-1 p-6 space-y-5 overflow-y-auto max-h-[540px]">
          {messages.map((msg, idx) => (
            <div
              key={idx}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-sky-300 text-zinc-950'
                    : 'bg-zinc-100 dark:bg-[#131C2F] text-zinc-900 dark:text-slate-100 border border-zinc-200 dark:border-zinc-800'
                }`}
              >
                {msg.text}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex items-center gap-2 text-xs text-zinc-500">
              <Loader2 className="w-4 h-4 animate-spin text-sky-700 dark:text-sky-300" />
              Thinking…
            </div>
          )}
        </div>

        {error && (
          <div className="mx-6 mb-3 flex items-start gap-2 p-3 rounded-lg border border-rose-500/40 bg-rose-50 dark:bg-rose-950/20 text-xs text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="p-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center gap-2 bg-zinc-50/70 dark:bg-[#080A0E]"
        >
          <input
            type="text"
            aria-label="Ask the assistant"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask which tool fits your task, or request a draft..."
            className="flex-1 px-4 py-2.5 text-sm rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0B0D12] text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-400/45"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-xl bg-sky-300 hover:bg-sky-200 disabled:opacity-40 text-zinc-950 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" /> Send
          </button>
        </form>
      </div>
    </div>
  );
}
