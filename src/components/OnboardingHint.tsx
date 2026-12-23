import { useState } from 'react';
import { X } from 'lucide-react';

const ONBOARD_KEY = 'vc_onboarding_dismissed_v1';

export function OnboardingHint() {
  const [visible, setVisible] = useState(() => {
    try {
      return localStorage.getItem(ONBOARD_KEY) !== '1';
    } catch {
      return false;
    }
  });

  if (!visible) return null;

  const dismiss = () => {
    setVisible(false);
    try {
      localStorage.setItem(ONBOARD_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  return (
    <section
      aria-label="Quick start guide"
      className="rounded-2xl border border-[var(--vc-border)] bg-[var(--vc-bg-elevated)] p-4 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <ol className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6 text-xs text-[var(--vc-text-muted)]">
        <li>
          <span className="font-semibold text-[var(--vc-text)]">1. Search</span> any tool with <kbd className="px-1.5 py-0.5 rounded bg-[var(--vc-bg-subtle)] font-mono text-[11px]">⌘K</kbd> or <kbd className="px-1.5 py-0.5 rounded bg-[var(--vc-bg-subtle)] font-mono text-[11px]">/</kbd>
        </li>
        <li>
          <span className="font-semibold text-[var(--vc-text)]">2. Run free</span> native tools with no account required
        </li>
        <li>
          <span className="font-semibold text-[var(--vc-text)]">3. Pin favorites</span> to jump back in one tap
        </li>
      </ol>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss quick start guide"
        className="inline-flex items-center gap-1 self-end sm:self-auto min-h-[36px] px-2.5 text-xs font-medium text-[var(--vc-text-muted)] hover:text-[var(--vc-text)] cursor-pointer shrink-0"
      >
        <span>Got it</span>
        <X className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
    </section>
  );
}
