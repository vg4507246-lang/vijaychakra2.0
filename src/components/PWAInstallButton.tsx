import { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { SheetModal } from './ui/Primitives';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center gap-1.5 rounded-lg border border-[var(--vc-border-strong)] bg-[var(--vc-bg-elevated)] hover:bg-[var(--vc-bg-subtle)] text-[var(--vc-text)] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          compact ? 'min-h-[40px] px-3 text-xs' : 'min-h-[44px] px-4 text-sm'
        }`}
      >
        <Download className="w-4 h-4 text-[var(--vc-accent)]" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center gap-1.5 rounded-lg border border-[var(--vc-border-strong)] bg-[var(--vc-bg-elevated)] text-[var(--vc-text)] font-medium cursor-pointer whitespace-nowrap shrink-0 ${
            compact ? 'min-h-[40px] px-3 text-xs' : 'min-h-[44px] px-4 text-sm'
          }`}
        >
          <Download className="w-4 h-4 text-[var(--vc-accent)]" />
          <span>Install</span>
        </button>

        <SheetModal open={showIOSGuide} title="Install on iPhone or iPad" onClose={() => setShowIOSGuide(false)}>
          <ol className="space-y-2.5 text-sm text-[var(--vc-text-muted)] list-decimal list-inside">
            <li>Tap the <strong className="text-[var(--vc-text)]">Share</strong> icon in Safari’s toolbar.</li>
            <li>Scroll down and tap <strong className="text-[var(--vc-text)]">Add to Home Screen</strong>.</li>
            <li>Tap <strong className="text-[var(--vc-text)]">Add</strong> to launch VijayChakra like a native app.</li>
          </ol>
        </SheetModal>
      </>
    );
  }

  return null;
}
