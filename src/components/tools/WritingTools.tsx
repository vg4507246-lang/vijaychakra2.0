import React, { useMemo, useState } from 'react';
import { Copy, Check, Download } from 'lucide-react';
import { analyzeText, transformTextCase, type CaseMode } from '../../utils/toolLogic';
import { copyToClipboard, downloadTextFile } from '../../utils/browser';

export function WordCounterTool() {
  const [text, setText] = useState(
    'VijayChakra Universal Tools brings writing, developer, design, and productivity utilities into one calm workspace.\n\nEvery native tool runs directly in your browser without uploading private drafts.',
  );

  const stats = useMemo(() => analyzeText(text), [text]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-px bg-zinc-200 dark:bg-zinc-800 rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800">
        {[
          { label: 'Words', value: stats.words },
          { label: 'Characters', value: stats.characters },
          { label: 'No Spaces', value: stats.charactersNoSpaces },
          { label: 'Sentences', value: stats.sentences },
          { label: 'Paragraphs', value: stats.paragraphs },
          { label: 'Read Time', value: stats.readingTimeMinutes ? `${stats.readingTimeMinutes} min` : '0 min' },
        ].map((metric) => (
          <div key={metric.label} className="bg-white dark:bg-[#0B0D12] p-4">
            <div className="text-xs text-zinc-500 dark:text-zinc-400">{metric.label}</div>
            <div className="mt-1 text-2xl font-semibold font-display tabular-nums text-zinc-900 dark:text-white">
              {metric.value}
            </div>
          </div>
        ))}
      </div>

      <textarea
        aria-label="Text to analyze"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Paste or type text to count words, characters, and reading time..."
        className="w-full h-72 p-4 rounded-xl border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#080A0E] text-zinc-900 dark:text-slate-100 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-sky-400/45 resize-none"
      />

      {stats.topKeywords.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-zinc-600 dark:text-zinc-400">
          <span className="font-medium text-zinc-900 dark:text-zinc-200">Top keywords:</span>
          {stats.topKeywords.map((kw, idx) => (
            <span key={kw.word} className="inline-flex items-center gap-1.5 tabular-nums">
              {idx > 0 && <span aria-hidden="true" className="text-zinc-400">·</span>}
              <span>{kw.word}</span>
              <span className="font-mono text-zinc-500">({kw.count})</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function CaseConverterTool() {
  const [text, setText] = useState('VijayChakra Universal Tools\nJSON Formatter\nQR Code Generator\nJSON Formatter');
  const [copied, setCopied] = useState(false);

  const actions: Array<{ mode: CaseMode; label: string }> = [
    { mode: 'upper', label: 'UPPERCASE' },
    { mode: 'lower', label: 'lowercase' },
    { mode: 'title', label: 'Title Case' },
    { mode: 'sentence', label: 'Sentence case' },
    { mode: 'camel', label: 'camelCase' },
    { mode: 'pascal', label: 'PascalCase' },
    { mode: 'snake', label: 'snake_case' },
    { mode: 'kebab', label: 'kebab-case' },
    { mode: 'slug', label: 'URL Slug' },
    { mode: 'dedupe', label: 'Remove Duplicates' },
    { mode: 'sort_asc', label: 'Sort A-Z' },
    { mode: 'sort_desc', label: 'Sort Z-A' },
  ];

  const handleCopy = async () => {
    if (await copyToClipboard(text)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {actions.map((act) => (
          <button
            key={act.mode}
            type="button"
            onClick={() => setText(transformTextCase(text, act.mode))}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0B0D12] text-zinc-700 dark:text-zinc-200 hover:border-sky-400 hover:text-orange-700 dark:hover:text-sky-300 transition-colors cursor-pointer whitespace-nowrap"
          >
            {act.label}
          </button>
        ))}
      </div>

      <textarea
        aria-label="Text to transform"
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="w-full h-72 p-4 font-mono text-sm rounded-xl border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#080A0E] text-zinc-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-400/45 resize-none"
      />

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => setText('')}
          className="px-3.5 py-2 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
        >
          Clear
        </button>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-sky-300 hover:bg-sky-200 text-zinc-950 cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Copied' : 'Copy Text'}
        </button>
      </div>
    </div>
  );
}

// Safe inline Markdown renderer (returns React nodes, never uses dangerouslySetInnerHTML)
function renderInlineMarkdown(line: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let i = 0;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(<strong key={`${keyPrefix}-b-${i}`} className="font-semibold text-zinc-900 dark:text-white">{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(<code key={`${keyPrefix}-c-${i}`} className="px-1.5 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 font-mono text-[12px]">{token.slice(1, -1)}</code>);
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(<em key={`${keyPrefix}-i-${i}`} className="italic">{token.slice(1, -1)}</em>);
    } else if (match[2] && match[3]) {
      nodes.push(
        <a
          key={`${keyPrefix}-a-${i}`}
          href={match[3]}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sky-700 dark:text-sky-300 underline underline-offset-2"
        >
          {match[2]}
        </a>,
      );
    }
    lastIndex = regex.lastIndex;
    i++;
  }
  if (lastIndex < line.length) nodes.push(line.slice(lastIndex));
  return nodes;
}

function SafeMarkdownPreview({ source }: { source: string }) {
  const blocks = useMemo(() => {
    const lines = source.split(/\r?\n/);
    const elements: React.ReactNode[] = [];
    let listItems: string[] = [];
    let codeBuffer: string[] | null = null;

    const flushList = (key: number) => {
      if (listItems.length > 0) {
        elements.push(
          <ul key={`ul-${key}`} className="list-disc pl-5 space-y-1 text-sm text-zinc-700 dark:text-zinc-300">
            {listItems.map((item, idx) => (
              <li key={idx}>{renderInlineMarkdown(item, `li-${key}-${idx}`)}</li>
            ))}
          </ul>,
        );
        listItems = [];
      }
    };

    lines.forEach((line, idx) => {
      if (line.trim().startsWith('```')) {
        if (codeBuffer === null) {
          flushList(idx);
          codeBuffer = [];
        } else {
          elements.push(
            <pre key={`code-${idx}`} className="p-3.5 rounded-lg bg-zinc-900 text-slate-100 font-mono text-xs overflow-x-auto">
              <code>{codeBuffer.join('\n')}</code>
            </pre>,
          );
          codeBuffer = null;
        }
        return;
      }
      if (codeBuffer !== null) {
        codeBuffer.push(line);
        return;
      }
      if (/^[-*]\s+/.test(line)) {
        listItems.push(line.replace(/^[-*]\s+/, ''));
        return;
      }
      flushList(idx);

      if (!line.trim()) {
        elements.push(<div key={`sp-${idx}`} className="h-2" />);
      } else if (line.startsWith('### ')) {
        elements.push(<h3 key={`h3-${idx}`} className="text-base font-semibold font-display text-zinc-900 dark:text-white pt-2">{renderInlineMarkdown(line.slice(4), `h3-${idx}`)}</h3>);
      } else if (line.startsWith('## ')) {
        elements.push(<h2 key={`h2-${idx}`} className="text-xl font-semibold font-display text-zinc-900 dark:text-white pt-3">{renderInlineMarkdown(line.slice(3), `h2-${idx}`)}</h2>);
      } else if (line.startsWith('# ')) {
        elements.push(<h1 key={`h1-${idx}`} className="text-2xl font-bold font-display text-zinc-900 dark:text-white pb-1 border-b border-zinc-200 dark:border-zinc-800">{renderInlineMarkdown(line.slice(2), `h1-${idx}`)}</h1>);
      } else if (line.startsWith('> ')) {
        elements.push(
          <blockquote key={`bq-${idx}`} className="pl-4 py-1 text-sm italic text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-zinc-100/60 dark:bg-zinc-900/50">
            {renderInlineMarkdown(line.slice(2), `bq-${idx}`)}
          </blockquote>,
        );
      } else {
        elements.push(<p key={`p-${idx}`} className="text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">{renderInlineMarkdown(line, `p-${idx}`)}</p>);
      }
    });
    flushList(lines.length);
    return elements;
  }, [source]);

  return <div className="space-y-2">{blocks}</div>;
}

export function MarkdownEditorTool({ onSaveProject }: { onSaveProject?: (content: string) => void }) {
  const [markdown, setMarkdown] = useState(
    '# VijayChakra Launch Notes\n\nWrite crisp documentation with **safe live preview** and instant `.md` export.\n\n## Included Native Tools\n- JSON Formatter & Validator\n- QR Code Generator (PNG / SVG)\n- Password Strength Checker *(local-only)*\n- Image Resize & Compressor\n\n```ts\nconst tagline = "One Platform. Every Tool.";\n```',
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {onSaveProject && (
          <button
            type="button"
            onClick={() => onSaveProject(markdown)}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0B0D12] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            Save Project
          </button>
        )}
        <button
          type="button"
          onClick={() => downloadTextFile('document.md', markdown, 'text/markdown;charset=utf-8')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-sky-300 hover:bg-sky-200 text-zinc-950 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" /> Download .md
        </button>
      </div>

      <div className="grid lg:grid-cols-2 gap-4 items-stretch">
        <div className="flex flex-col gap-2">
          <label htmlFor="md-src" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Markdown Source</label>
          <textarea
            id="md-src"
            value={markdown}
            onChange={(e) => setMarkdown(e.target.value)}
            className="w-full h-[26rem] p-4 font-mono text-xs leading-relaxed rounded-xl border border-zinc-300 dark:border-zinc-800 bg-white dark:bg-[#080A0E] text-zinc-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-400/45 resize-none"
          />
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Live Preview</span>
          <div className="w-full h-[26rem] p-5 rounded-xl border border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D12] overflow-y-auto">
            <SafeMarkdownPreview source={markdown} />
          </div>
        </div>
      </div>
    </div>
  );
}
