import React, { useEffect } from 'react';
import { ChevronRight, X } from 'lucide-react';
import type { ToolStatus } from '../../data/toolRegistry';

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}) {
  const base =
    'inline-flex items-center justify-center gap-2 font-semibold rounded-lg transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0';
  const variants = {
    primary: 'bg-[var(--vc-accent)] hover:bg-[var(--vc-accent-hover)] text-[var(--vc-accent-contrast)]',
    secondary:
      'border border-[var(--vc-border-strong)] bg-[var(--vc-bg-elevated)] text-[var(--vc-text)] hover:bg-[var(--vc-bg-subtle)]',
    ghost: 'text-[var(--vc-text-muted)] hover:text-[var(--vc-text)] hover:bg-[var(--vc-bg-subtle)]',
    danger: 'border border-rose-500/45 text-rose-700 dark:text-rose-300 hover:bg-rose-500/10',
  };
  const sizes = {
    sm: 'min-h-[38px] px-3 py-1.5 text-xs',
    md: 'min-h-[44px] px-4 py-2.5 text-sm',
    lg: 'min-h-[48px] px-5 py-3 text-sm',
  };
  return (
    <button type={props.type ?? 'button'} className={`${base} ${variants[variant]} ${sizes[size]} ${className}`} {...props}>
      {children}
    </button>
  );
}

const BADGE_MAP: Record<ToolStatus, { label: string; cls: string }> = {
  native: {
    label: 'Native · In Browser',
    cls: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300',
  },
  connected: {
    label: 'Connected AI',
    cls: 'border-sky-500/35 bg-sky-500/10 text-sky-800 dark:text-sky-300',
  },
  beta: {
    label: 'Beta',
    cls: 'border-violet-500/35 bg-violet-500/10 text-violet-800 dark:text-violet-300',
  },
  coming_soon: {
    label: 'Coming Soon',
    cls: 'border-zinc-400/35 bg-zinc-500/10 text-zinc-700 dark:text-zinc-300',
  },
  external: {
    label: 'External Link',
    cls: 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300',
  },
};

export function StatusBadge({ status, label }: { status: ToolStatus; label?: string }) {
  const cfg = BADGE_MAP[status];
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-medium leading-4 ${cfg.cls}`}>
      {label ?? cfg.label}
    </span>
  );
}

export function SkeletonCard() {
  return (
    <div
      aria-hidden="true"
      className="rounded-2xl border border-[var(--vc-border)] bg-[var(--vc-bg-elevated)] p-6 space-y-4 vc-skeleton"
    >
      <div className="h-3 w-28 rounded bg-[var(--vc-bg-subtle)]" />
      <div className="h-5 w-3/4 rounded bg-[var(--vc-bg-subtle)]" />
      <div className="space-y-2">
        <div className="h-3 w-full rounded bg-[var(--vc-bg-subtle)]" />
        <div className="h-3 w-5/6 rounded bg-[var(--vc-bg-subtle)]" />
      </div>
      <div className="pt-3 border-t border-[var(--vc-border)] flex justify-between">
        <div className="h-3 w-20 rounded bg-[var(--vc-bg-subtle)]" />
        <div className="h-3 w-16 rounded bg-[var(--vc-bg-subtle)]" />
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="rounded-2xl border border-[var(--vc-border)] bg-[var(--vc-bg-elevated)] p-10 text-center space-y-3">
      <h2 className="text-lg font-semibold font-display text-[var(--vc-text)]">{title}</h2>
      <p className="text-sm text-[var(--vc-text-muted)] max-w-md mx-auto">{description}</p>
      {actionLabel && onAction && (
        <div className="pt-2">
          <Button variant="primary" size="md" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  );
}

export function Breadcrumbs({
  items,
}: {
  items: Array<{ label: string; onClick?: () => void }>;
}) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--vc-text-muted)]">
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <React.Fragment key={`${item.label}-${idx}`}>
            {idx > 0 && <ChevronRight className="w-3.5 h-3.5 opacity-60 shrink-0" aria-hidden="true" />}
            {item.onClick && !isLast ? (
              <button
                type="button"
                onClick={item.onClick}
                className="hover:text-[var(--vc-text)] hover:underline underline-offset-4 cursor-pointer min-h-[32px] inline-flex items-center"
              >
                {item.label}
              </button>
            ) : (
              <span aria-current={isLast ? 'page' : undefined} className={isLast ? 'text-[var(--vc-text)] font-medium' : ''}>
                {item.label}
              </span>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}

/**
 * Responsive modal on desktop, bottom sheet on phones.
 */
export function SheetModal({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[var(--vc-z-modal)] flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl border border-[var(--vc-border-strong)] bg-[var(--vc-bg-elevated)] shadow-[var(--vc-shadow-lg)] max-h-[88dvh] flex flex-col overflow-hidden safe-pb">
        <div className="px-5 py-4 border-b border-[var(--vc-border)] flex items-center justify-between gap-3 shrink-0">
          <h2 className="text-base font-semibold font-display text-[var(--vc-text)]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="min-w-[44px] min-h-[44px] -mr-2 inline-flex items-center justify-center rounded-lg text-[var(--vc-text-muted)] hover:text-[var(--vc-text)] hover:bg-[var(--vc-bg-subtle)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
