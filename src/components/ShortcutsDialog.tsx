import { SheetModal } from './ui/Primitives';

const SHORTCUTS = [
  { keys: '⌘K / Ctrl+K', desc: 'Open universal search & command palette' },
  { keys: '/', desc: 'Focus tool search on Home or Explore' },
  { keys: '?', desc: 'Open this keyboard shortcuts guide' },
  { keys: '↑ / ↓ / Enter', desc: 'Navigate and launch search results' },
  { keys: 'Esc', desc: 'Close modal, drawer, or search palette' },
  { keys: 'Tab / Shift+Tab', desc: 'Move focus through interactive controls' },
];

export function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <SheetModal open={open} title="Keyboard Shortcuts" onClose={onClose}>
      <ul className="divide-y divide-[var(--vc-border)]">
        {SHORTCUTS.map((s) => (
          <li key={s.keys} className="py-3 flex items-center justify-between gap-4 text-sm">
            <span className="text-[var(--vc-text-muted)]">{s.desc}</span>
            <kbd className="px-2 py-1 rounded-md border border-[var(--vc-border-strong)] bg-[var(--vc-bg-subtle)] font-mono text-xs text-[var(--vc-text)] whitespace-nowrap shrink-0">
              {s.keys}
            </kbd>
          </li>
        ))}
      </ul>
    </SheetModal>
  );
}
