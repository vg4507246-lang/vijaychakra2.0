import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import { t } from '../utils/i18n';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-[calc(4rem+0.5rem)] left-4 right-4 sm:left-auto sm:right-5 sm:max-w-sm z-[var(--vc-z-toast)] flex items-start gap-2.5 rounded-xl border border-amber-500/45 bg-amber-950/95 text-amber-100 px-3.5 py-2.5 text-xs shadow-lg backdrop-blur-md"
    >
      <WifiOff className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" aria-hidden="true" />
      <span>{t('offlineNotice')}</span>
    </div>
  );
}
