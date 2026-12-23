import { useEffect, useRef } from 'react';
import {
  AlertTriangle,
  Mic,
  MicOff,
  PhoneOff,
  RefreshCw,
  ShieldAlert,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { useRealtime } from '../../context/RealtimeContext';
import { formatCallDuration } from '../../utils/chatValidation';

export function VideoCallOverlay() {
  const {
    activeCall,
    localStream,
    remoteStream,
    turnInfo,
    startCall,
    acceptCall,
    endCall,
    dismissCallOverlay,
    toggleMute,
    toggleCamera,
  } = useRealtime();

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream, activeCall.phase]);

  useEffect(() => {
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream, activeCall.phase]);

  if (activeCall.phase === 'idle' || activeCall.phase === 'incoming_ringing') {
    return null;
  }

  const isError = activeCall.phase === 'error';
  const isEnded = activeCall.phase === 'ended';
  const isConnecting =
    activeCall.phase === 'requesting_media' ||
    activeCall.phase === 'outgoing_ringing' ||
    activeCall.phase === 'connecting' ||
    activeCall.phase === 'reconnecting';

  const statusLabel = (() => {
    switch (activeCall.phase) {
      case 'requesting_media':
        return 'Requesting camera & mic…';
      case 'outgoing_ringing':
        return 'Ringing…';
      case 'connecting':
        return 'Connecting video…';
      case 'reconnecting':
        return 'Reconnecting…';
      case 'connected':
        return formatCallDuration(activeCall.elapsedSeconds);
      case 'error':
        return activeCall.errorTitle || 'Call interrupted';
      case 'ended':
        return 'Call ended';
      default:
        return '';
    }
  })();

  const handleRetry = (audioOnly = false) => {
    if (!activeCall.roomId || !activeCall.peerUid) return;
    if (activeCall.direction === 'incoming') {
      void acceptCall({ audioOnly });
    } else {
      void startCall(activeCall.roomId, activeCall.peerUid, activeCall.peerName, { audioOnly });
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Video call with ${activeCall.peerName}`}
      className="fixed inset-0 z-[115] bg-[#04070E]/96 backdrop-blur-md flex flex-col text-white safe-pt safe-pb"
    >
      {/* Top Bar */}
      <div className="px-4 sm:px-6 h-16 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <div className="text-sm sm:text-base font-semibold font-display truncate">
            {activeCall.peerName || 'Video Call'}
          </div>
          <div className="text-xs text-zinc-300 tabular-nums flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full ${
                activeCall.phase === 'connected'
                  ? 'bg-emerald-400'
                  : isError
                    ? 'bg-rose-400'
                    : isEnded
                      ? 'bg-zinc-400'
                      : 'bg-sky-400 animate-pulse'
              }`}
              aria-hidden="true"
            />
            <span>{statusLabel}</span>
          </div>
        </div>

        {(isError || isEnded) && (
          <button
            type="button"
            onClick={dismissCallOverlay}
            aria-label="Close call window"
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-zinc-300 hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Main Stage */}
      <div className="flex-1 relative flex items-center justify-center overflow-hidden p-4">
        {isError ? (
          <div className="w-full max-w-md rounded-2xl border border-rose-500/35 bg-[#0C1220] p-6 text-center space-y-4">
            <div className="mx-auto w-12 h-12 rounded-xl bg-rose-500/15 text-rose-300 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold font-display text-white">
                {activeCall.errorTitle || 'Could not complete call'}
              </h2>
              <p className="text-sm text-zinc-300 leading-relaxed">
                {activeCall.errorMessage}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-2">
              {activeCall.roomId && activeCall.peerUid && (
                <button
                  type="button"
                  onClick={() => handleRetry(false)}
                  className="min-h-[44px] px-4 rounded-xl bg-[var(--vc-accent)] hover:bg-[var(--vc-accent-hover)] text-[var(--vc-accent-contrast)] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  <span>Retry call</span>
                </button>
              )}
              {activeCall.canRetryAudioOnly && (
                <button
                  type="button"
                  onClick={() => handleRetry(true)}
                  className="min-h-[44px] px-4 rounded-xl border border-white/20 hover:bg-white/10 text-white text-sm font-semibold cursor-pointer"
                >
                  Try audio only
                </button>
              )}
              <button
                type="button"
                onClick={dismissCallOverlay}
                className="min-h-[44px] px-4 rounded-xl border border-white/15 hover:bg-white/10 text-zinc-200 text-sm font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        ) : isEnded ? (
          <div className="w-full max-w-sm rounded-2xl border border-white/12 bg-[#0C1220] p-6 text-center space-y-4">
            <h2 className="text-lg font-bold font-display text-white">Call ended</h2>
            <p className="text-sm text-zinc-300">
              {activeCall.endedSummary || 'The video call has ended.'}
            </p>
            <button
              type="button"
              onClick={dismissCallOverlay}
              className="min-h-[44px] w-full rounded-xl bg-[var(--vc-accent)] hover:bg-[var(--vc-accent-hover)] text-[var(--vc-accent-contrast)] text-sm font-semibold cursor-pointer"
            >
              Back to messages
            </button>
          </div>
        ) : (
          <>
            {/* Remote Video */}
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className="w-full h-full max-w-5xl rounded-2xl object-cover bg-[#0A101D] border border-white/10"
            />

            {isConnecting && (
              <div className="absolute inset-4 max-w-5xl mx-auto rounded-2xl bg-[#070C17]/75 flex flex-col items-center justify-center gap-3 text-center p-6">
                <div className="w-16 h-16 rounded-full bg-white/10 border border-white/20 flex items-center justify-center animate-pulse">
                  <Video className="w-7 h-7 text-sky-300" aria-hidden="true" />
                </div>
                <p className="text-base font-semibold">{statusLabel}</p>
                {activeCall.phase === 'reconnecting' && activeCall.errorMessage && (
                  <p className="text-xs text-amber-200 max-w-sm">{activeCall.errorMessage}</p>
                )}
              </div>
            )}

            {/* Local Self Preview (PiP) */}
            <div className="absolute bottom-6 right-6 w-28 sm:w-44 aspect-[3/4] sm:aspect-video rounded-xl overflow-hidden border border-white/25 bg-[#0C1220] shadow-2xl">
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${activeCall.cameraOff || activeCall.audioOnly ? 'hidden' : ''}`}
              />
              {(activeCall.cameraOff || activeCall.audioOnly) && (
                <div className="w-full h-full flex flex-col items-center justify-center gap-1 text-zinc-400 text-[11px]">
                  <VideoOff className="w-5 h-5" aria-hidden="true" />
                  <span>{activeCall.audioOnly ? 'Audio only' : 'Camera off'}</span>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Honest STUN-only notice (no fake TURN claims) */}
      {!isError && !isEnded && !turnInfo.turnConfigured && (
        <div className="px-4 py-1.5 bg-amber-500/12 border-t border-amber-400/20 text-center text-[11px] text-amber-200 flex items-center justify-center gap-1.5">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Direct STUN mode active. Set TURN_URLS and TURN_SECRET on the server for strict firewall/mobile relay fallback.</span>
        </div>
      )}

      {/* Call Controls Bar */}
      {!isError && !isEnded && (
        <div className="px-4 py-4 border-t border-white/10 flex items-center justify-center gap-4 shrink-0">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={activeCall.micMuted ? 'Unmute microphone' : 'Mute microphone'}
            aria-pressed={activeCall.micMuted}
            className={`min-w-[52px] min-h-[52px] rounded-full inline-flex items-center justify-center transition-colors cursor-pointer ${
              activeCall.micMuted
                ? 'bg-rose-500/25 border border-rose-400/50 text-rose-200'
                : 'bg-white/12 hover:bg-white/20 text-white'
            }`}
          >
            {activeCall.micMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={toggleCamera}
            disabled={activeCall.audioOnly}
            aria-label={activeCall.cameraOff ? 'Turn camera on' : 'Turn camera off'}
            aria-pressed={activeCall.cameraOff}
            className={`min-w-[52px] min-h-[52px] rounded-full inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              activeCall.cameraOff
                ? 'bg-rose-500/25 border border-rose-400/50 text-rose-200'
                : 'bg-white/12 hover:bg-white/20 text-white'
            }`}
          >
            {activeCall.cameraOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={() => endCall('Ended')}
            aria-label="End call"
            className="min-w-[60px] min-h-[52px] px-5 rounded-full bg-rose-600 hover:bg-rose-500 text-white inline-flex items-center justify-center gap-2 font-semibold text-sm cursor-pointer transition-colors"
          >
            <PhoneOff className="w-5 h-5" />
            <span className="hidden sm:inline">End</span>
          </button>
        </div>
      )}
    </div>
  );
}
