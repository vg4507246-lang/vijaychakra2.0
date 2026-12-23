import { useEffect, useState } from 'react';
import type { AppRoute } from '../Navbar';

const COOKIE_PREF_KEY = 'vc_cookie_consent_v1';

export function CookieConsentBanner({ navigate }: { navigate: (next: AppRoute) => void }) {
  const [choice, setChoice] = useState<'accepted' | 'declined' | 'pending'>('accepted');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(COOKIE_PREF_KEY);
      if (saved === 'accepted' || saved === 'declined') {
        setChoice(saved);
      } else {
        setChoice('pending');
      }
    } catch {
      setChoice('pending');
    }
  }, []);

  const decide = (next: 'accepted' | 'declined') => {
    try {
      localStorage.setItem(COOKIE_PREF_KEY, next);
    } catch {
      // ignore storage errors
    }
    setChoice(next);
  };

  if (choice !== 'pending') return null;

  return (
    <div
      role="region"
      aria-label="Cookie preferences"
      className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-5 left-3 right-3 sm:left-auto sm:right-5 sm:max-w-sm z-[var(--vc-z-sticky)] rounded-xl border border-[var(--vc-border-strong)] bg-[var(--vc-bg-elevated)]/95 backdrop-blur-md p-3.5 shadow-[var(--vc-shadow-lg)] flex flex-col gap-2.5"
    >
      <p className="text-xs leading-relaxed text-[var(--vc-text-muted)]">
        Essential cookies keep sign-in working. Choose whether to allow optional preference cookies.{' '}
        <button
          type="button"
          onClick={() => navigate({ page: 'legal', doc: 'cookies' })}
          className="text-[var(--vc-accent)] underline underline-offset-2 cursor-pointer"
        >
          Policy
        </button>
      </p>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => decide('declined')}
          className="min-h-[40px] px-3 text-xs font-medium rounded-lg border border-[var(--vc-border-strong)] text-[var(--vc-text)] hover:bg-[var(--vc-bg-subtle)] cursor-pointer whitespace-nowrap"
        >
          Essential only
        </button>
        <button
          type="button"
          onClick={() => decide('accepted')}
          className="min-h-[40px] px-3 text-xs font-semibold rounded-lg bg-[var(--vc-accent)] hover:bg-[var(--vc-accent-hover)] text-[var(--vc-accent-contrast)] cursor-pointer whitespace-nowrap"
        >
          Accept all
        </button>
      </div>
    </div>
  );
}
