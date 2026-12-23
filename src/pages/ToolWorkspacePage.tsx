import { Suspense, lazy, useEffect, useState } from 'react';
import { Star, Lock, Info, Share2, Check, ChevronDown } from 'lucide-react';
import { PHASE_LABELS, getToolBySlug, getCategoryName, STATUS_LABELS } from '../data/toolRegistry';
import { useWorkspace } from '../context/WorkspaceContext';
import { copyToClipboard } from '../utils/browser';
import { Breadcrumbs, StatusBadge } from '../components/ui/Primitives';
import type { AppRoute } from '../components/Navbar';

// Code-split every tool bundle so heavy dependencies load only when that tool opens.
const JsonFormatterTool = lazy(() =>
  import('../components/tools/DevTools').then((m) => ({ default: m.JsonFormatterTool })),
);
const Base64UrlTool = lazy(() =>
  import('../components/tools/DevTools').then((m) => ({ default: m.Base64UrlTool })),
);
const UuidGeneratorTool = lazy(() =>
  import('../components/tools/DevTools').then((m) => ({ default: m.UuidGeneratorTool })),
);
const TextDiffTool = lazy(() =>
  import('../components/tools/DevTools').then((m) => ({ default: m.TextDiffTool })),
);
const JwtHashTimestampTool = lazy(() =>
  import('../components/tools/DevTools').then((m) => ({ default: m.JwtHashTimestampTool })),
);
const WordCounterTool = lazy(() =>
  import('../components/tools/WritingTools').then((m) => ({ default: m.WordCounterTool })),
);
const CaseConverterTool = lazy(() =>
  import('../components/tools/WritingTools').then((m) => ({ default: m.CaseConverterTool })),
);
const MarkdownEditorTool = lazy(() =>
  import('../components/tools/WritingTools').then((m) => ({ default: m.MarkdownEditorTool })),
);
const QrCodeGeneratorTool = lazy(() =>
  import('../components/tools/MediaSecurityTools').then((m) => ({ default: m.QrCodeGeneratorTool })),
);
const PasswordStrengthTool = lazy(() =>
  import('../components/tools/MediaSecurityTools').then((m) => ({ default: m.PasswordStrengthTool })),
);
const ImageCompressorTool = lazy(() =>
  import('../components/tools/MediaSecurityTools').then((m) => ({ default: m.ImageCompressorTool })),
);
const FocusTimerTool = lazy(() =>
  import('../components/tools/UtilityTools').then((m) => ({ default: m.FocusTimerTool })),
);
const CalculatorSuiteTool = lazy(() =>
  import('../components/tools/UtilityTools').then((m) => ({ default: m.CalculatorSuiteTool })),
);
const ResumeBuilderTool = lazy(() =>
  import('../components/tools/UtilityTools').then((m) => ({ default: m.ResumeBuilderTool })),
);
const AiToolWorkspace = lazy(() =>
  import('../components/tools/AiToolWorkspace').then((m) => ({ default: m.AiToolWorkspace })),
);

function WorkspaceSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading tool workspace" className="space-y-4 vc-skeleton">
      <div className="h-10 w-64 rounded-lg bg-[var(--vc-bg-subtle)]" />
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="h-72 rounded-xl bg-[var(--vc-bg-subtle)]" />
        <div className="h-72 rounded-xl bg-[var(--vc-bg-subtle)]" />
      </div>
    </div>
  );
}

export function ToolWorkspacePage({
  slug,
  navigate,
}: {
  slug: string;
  navigate: (next: AppRoute) => void;
}) {
  const { favorites, toggleFavorite, recordRecentTool, saveProject, showToast } = useWorkspace();
  const tool = getToolBySlug(slug);
  const [saveModalContent, setSaveModalContent] = useState<string | null>(null);
  const [projectTitle, setProjectTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [shared, setShared] = useState(false);

  useEffect(() => {
    if (tool) {
      void recordRecentTool(tool.slug);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  if (!tool) {
    return (
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-20 text-center space-y-4">
        <h1 className="text-2xl font-bold font-display text-[var(--vc-text)]">Tool not found</h1>
        <p className="text-sm text-[var(--vc-text-muted)]">This tool slug is not listed in the VijayChakra registry.</p>
        <button
          type="button"
          onClick={() => navigate({ page: 'tools' })}
          className="min-h-[44px] px-5 text-sm font-semibold rounded-lg bg-[var(--vc-accent)] text-[var(--vc-accent-contrast)] cursor-pointer"
        >
          Back to Explore Tools
        </button>
      </div>
    );
  }

  const isFav =
    favorites.includes(tool.slug) ||
    Boolean(tool.aliases && tool.aliases.some((a) => favorites.includes(a)));

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/tool/${encodeURIComponent(tool.slug)}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: tool.name, text: tool.shortDescription, url: shareUrl });
        return;
      } catch {
        // User cancelled or share unsupported — fall through to copy link
      }
    }
    if (await copyToClipboard(shareUrl)) {
      setShared(true);
      showToast('Tool link copied to clipboard.', 'success');
      window.setTimeout(() => setShared(false), 1800);
    }
  };

  const openSaveDialog = (content: string) => {
    setSaveModalContent(content);
    setProjectTitle(`${tool.name} Draft`);
  };

  const handleConfirmSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!saveModalContent || !projectTitle.trim()) return;
    setSaving(true);
    try {
      await saveProject({
        title: projectTitle.trim(),
        toolSlug: tool.slug,
        summary: `Saved from ${tool.name}`,
        content: saveModalContent,
      });
      setSaveModalContent(null);
      setProjectTitle('');
    } finally {
      setSaving(false);
    }
  };

  const renderWorkspace = () => {
    switch (tool.workspaceKey ?? tool.slug) {
      case 'json-formatter':
        return <JsonFormatterTool onSaveProject={openSaveDialog} />;
      case 'base64-url-encoder':
        return <Base64UrlTool />;
      case 'uuid-random-generator':
        return <UuidGeneratorTool />;
      case 'text-diff-checker':
        return <TextDiffTool />;
      case 'jwt-hash-timestamp':
        return <JwtHashTimestampTool />;
      case 'word-counter':
        return <WordCounterTool />;
      case 'text-case-converter':
        return <CaseConverterTool />;
      case 'markdown-editor':
        return <MarkdownEditorTool onSaveProject={openSaveDialog} />;
      case 'qr-code-generator':
        return <QrCodeGeneratorTool />;
      case 'password-strength':
        return <PasswordStrengthTool />;
      case 'image-resize-compress':
        return <ImageCompressorTool />;
      case 'pomodoro-timer':
        return <FocusTimerTool />;
      case 'calculator-unit-converter':
        return <CalculatorSuiteTool />;
      case 'resume-builder':
        return <ResumeBuilderTool onSaveProject={openSaveDialog} />;
      case 'ai-assistant':
        return (
          <div className="space-y-4">
            <p className="text-sm text-[var(--vc-text-muted)]">
              For multi-turn tool discovery and workflow planning, open the full conversational assistant workspace. Cost: 1 AI credit per message.
            </p>
            <button
              type="button"
              onClick={() => navigate({ page: 'assistant' })}
              className="min-h-[44px] px-5 text-sm font-semibold rounded-lg bg-[var(--vc-accent)] hover:bg-[var(--vc-accent-hover)] text-[var(--vc-accent-contrast)] cursor-pointer"
            >
              Open Full AI Assistant
            </button>
          </div>
        );
      case 'ai-summarizer':
        return <AiToolWorkspace defaultMode="summarize" />;
      case 'ai-code-explainer':
        return <AiToolWorkspace defaultMode="code_explain" />;
      default:
        return (
          <div className="rounded-2xl border border-[var(--vc-border)] bg-[var(--vc-bg-elevated)] p-6 sm:p-8 space-y-5 max-w-2xl">
            <div className="flex items-start gap-3">
              <Info className="w-5 h-5 text-[var(--vc-accent)] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-3">
                <h2 className="text-base font-semibold font-display text-[var(--vc-text)]">
                  Status: {STATUS_LABELS[tool.status]}
                </h2>
                <p className="text-sm text-[var(--vc-text-muted)] leading-relaxed">
                  {tool.shortDescription} This tool stays honestly labeled as Coming Soon until it is built and tested end-to-end.
                </p>

                <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-3 pt-3 text-xs border-t border-[var(--vc-border)]">
                  <div>
                    <dt className="text-[var(--vc-text-subtle)]">Planned Release Type</dt>
                    <dd className="font-medium text-[var(--vc-text)] mt-0.5">
                      {tool.plannedStatus ? STATUS_LABELS[tool.plannedStatus] : 'TBD'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--vc-text-subtle)]">Build Phase</dt>
                    <dd className="font-medium text-[var(--vc-text)] mt-0.5">
                      {tool.buildPhase ? PHASE_LABELS[tool.buildPhase] : 'Backlog'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--vc-text-subtle)]">Account Required</dt>
                    <dd className="font-medium text-[var(--vc-text)] mt-0.5">
                      {tool.requiresAccount ? 'Yes (workspace database)' : 'No'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--vc-text-subtle)]">External Provider / Compute</dt>
                    <dd className="font-medium text-[var(--vc-text)] mt-0.5">
                      {tool.requiresProvider ? tool.providerRequirement || 'Required' : 'None planned'}
                    </dd>
                  </div>
                </dl>

                {tool.disclaimer && (
                  <p className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-amber-800 dark:text-amber-200">
                    {tool.disclaimer}
                  </p>
                )}
              </div>
            </div>
            <div className="pt-2 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void toggleFavorite(tool.slug)}
                className="min-h-[44px] px-4 text-xs font-medium rounded-lg border border-[var(--vc-border-strong)] text-[var(--vc-text)] hover:bg-[var(--vc-bg-subtle)] cursor-pointer"
              >
                {isFav ? 'Pinned in Favorites' : 'Bookmark for Updates'}
              </button>
              <button
                type="button"
                onClick={() => navigate({ page: 'tools', category: 'all' })}
                className="min-h-[44px] px-4 text-xs font-semibold rounded-lg bg-[var(--vc-accent)] hover:bg-[var(--vc-accent-hover)] text-[var(--vc-accent-contrast)] cursor-pointer"
              >
                Explore Active Tools
              </button>
            </div>
          </div>
        );
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      <div className="space-y-4 pb-6 border-b border-[var(--vc-border)]">
        <Breadcrumbs
          items={[
            { label: 'Home', onClick: () => navigate({ page: 'landing' }) },
            { label: 'Explore Tools', onClick: () => navigate({ page: 'tools' }) },
            { label: getCategoryName(tool.category), onClick: () => navigate({ page: 'tools', category: tool.category }) },
            { label: tool.name },
          ]}
        />

        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--vc-text-muted)]">
              <StatusBadge status={tool.status} />
              <span>{tool.usageCost}</span>
              <span>· v{tool.version}</span>
            </div>
            <h1 className="text-[length:var(--vc-text-2xl)] font-bold font-display tracking-tight text-[var(--vc-text)]">
              {tool.name}
            </h1>
            <p className="text-sm text-[var(--vc-text-muted)] leading-relaxed">{tool.shortDescription}</p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 text-xs font-medium rounded-lg border border-[var(--vc-border-strong)] bg-[var(--vc-bg-elevated)] text-[var(--vc-text)] hover:bg-[var(--vc-bg-subtle)] cursor-pointer"
            >
              {shared ? <Check className="w-4 h-4 text-emerald-500" /> : <Share2 className="w-4 h-4" />}
              <span>{shared ? 'Copied' : 'Share'}</span>
            </button>
            <button
              type="button"
              onClick={() => void toggleFavorite(tool.slug)}
              className={`inline-flex items-center gap-1.5 min-h-[44px] px-3.5 text-xs font-medium rounded-lg border cursor-pointer ${
                isFav
                  ? 'border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                  : 'border-[var(--vc-border-strong)] bg-[var(--vc-bg-elevated)] text-[var(--vc-text)] hover:bg-[var(--vc-bg-subtle)]'
              }`}
            >
              <Star className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
              <span>{isFav ? 'Favorited' : 'Favorite'}</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-[var(--vc-text-muted)]">
          <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{tool.privacyNote}</span>
        </div>

        {tool.enabled && (
          <details className="group rounded-xl border border-[var(--vc-border)] bg-[var(--vc-bg-elevated)] px-4 py-2.5 max-w-3xl">
            <summary className="list-none flex items-center justify-between gap-2 text-xs font-medium text-[var(--vc-text)] cursor-pointer min-h-[28px]">
              <span>How to use this tool</span>
              <ChevronDown className="w-4 h-4 text-[var(--vc-text-subtle)] transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <p className="pt-2 pb-1 text-xs leading-relaxed text-[var(--vc-text-muted)]">
              Enter or paste your input below — output updates live as you type where supported. Use Copy or Export to save results. Sign in only if you want to sync saved projects across devices. Press <kbd className="px-1 py-0.5 rounded bg-[var(--vc-bg-subtle)] font-mono">⌘K</kbd> anytime to switch tools.
            </p>
          </details>
        )}

        {tool.enabled && tool.disclaimer && (
          <p className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-amber-800 dark:text-amber-200 max-w-3xl">
            {tool.disclaimer}
          </p>
        )}
      </div>

      {/* Lazy-loaded Tool Workspace */}
      <div>
        <Suspense fallback={<WorkspaceSkeleton />}>{renderWorkspace()}</Suspense>
      </div>

      {/* Save Project Modal */}
      {saveModalContent !== null && (
        <div className="fixed inset-0 z-[var(--vc-z-modal)] flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-4 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmSave}
            className="max-w-md w-full rounded-t-2xl sm:rounded-2xl border border-[var(--vc-border-strong)] bg-[var(--vc-bg-elevated)] p-6 space-y-4 shadow-[var(--vc-shadow-lg)] safe-pb"
          >
            <h2 className="text-lg font-semibold font-display text-[var(--vc-text)]">Save to Workspace Projects</h2>
            <label className="block space-y-1.5 text-xs text-[var(--vc-text-muted)]">
              Project Title
              <input
                type="text"
                required
                maxLength={160}
                value={projectTitle}
                onChange={(e) => setProjectTitle(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-[var(--vc-border-strong)] bg-[var(--vc-bg)] text-[var(--vc-text)]"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSaveModalContent(null)}
                className="min-h-[44px] px-4 text-xs font-medium rounded-lg border border-[var(--vc-border-strong)] text-[var(--vc-text)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-4 text-xs font-semibold rounded-lg bg-[var(--vc-accent)] text-[var(--vc-accent-contrast)] disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Saving…' : 'Save Project'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
