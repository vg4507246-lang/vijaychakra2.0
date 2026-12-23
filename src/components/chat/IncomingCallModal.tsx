import { Phone, PhoneOff, Video } from 'lucide-react';
import { useRealtime } from '../../context/RealtimeContext';

export function IncomingCallModal() {
  const { activeCall, acceptCall, rejectCall } = useRealtime();

  if (activeCall.phase !== 'incoming_ringing') return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="incoming-call-title"
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-md p-4"
    >
      <div className="w-full max-w-sm rounded-2xl border border-[var(--vc-border-strong)] bg-[var(--vc-bg-elevated)] shadow-[var(--vc-shadow-lg)] p-6 text-center space-y-5">
        <div className="mx-auto w-16 h-16 rounded-full bg-[var(--vc-accent)]/15 border border-[var(--vc-accent)]/40 flex items-center justify-center animate-pulse">
          <Video className="w-7 h-7 text-[var(--vc-accent)]" aria-hidden="true" />
        </div>

        <div className="space-y-1">
          <p className="text-xs font-medium text-[var(--vc-accent)]">Incoming video call</p>
          <h2
            id="incoming-call-title"
            className="text-xl font-bold font-display text-[var(--vc-text)] break-words"
          >
            {activeCall.peerName || 'Unknown caller'}
          </h2>
          <p className="text-xs text-[var(--vc-text-muted)]">
            Accept with camera &amp; microphone, or decline below.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            onClick={rejectCall}
            className="min-h-[48px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <PhoneOff className="w-4 h-4" aria-hidden="true" />
            <span>Decline</span>
          </button>
          <button
            type="button"
            onClick={() => void acceptCall()}
            className="min-h-[48px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Phone className="w-4 h-4" aria-hidden="true" />
            <span>Accept</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => void acceptCall({ audioOnly: true })}
          className="text-xs font-medium text-[var(--vc-text-muted)] hover:text-[var(--vc-text)] underline underline-offset-4 cursor-pointer min-h-[36px]"
        >
          Answer audio only (no camera)
        </button>
      </div>
    </div>
  );
}
