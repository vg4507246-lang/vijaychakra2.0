import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  MessageSquare,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Search,
  Send,
  ShieldAlert,
  Users,
  Video,
  WifiOff,
} from 'lucide-react';
import type { AppRoute } from '../components/Navbar';
import { Breadcrumbs, Button, EmptyState } from '../components/ui/Primitives';
import { useRealtime } from '../context/RealtimeContext';
import { formatCallDuration, MAX_CHAT_MESSAGE_LENGTH } from '../utils/chatValidation';

type SidebarTab = 'chats' | 'contacts' | 'calls';

function formatShortTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function MessagesPage({ navigate }: { navigate: (next: AppRoute) => void }) {
  const {
    identity,
    isSignedIn,
    socketStatus,
    socketError,
    onlineUids,
    directory,
    rooms,
    activeRoomId,
    setActiveRoomId,
    messagesByRoom,
    typingByRoom,
    calls,
    turnInfo,
    refreshDirectory,
    openDirectRoom,
    loadRoomMessages,
    sendMessage,
    setTyping,
    startCall,
  } = useRealtime();

  const [tab, setTab] = useState<SidebarTab>('chats');
  const [contactSearch, setContactSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [mobileShowThread, setMobileShowThread] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);

  const activeRoom = useMemo(
    () => rooms.find((r) => r.roomId === activeRoomId) || null,
    [rooms, activeRoomId],
  );
  const activeMessages = activeRoomId ? messagesByRoom[activeRoomId] || [] : [];
  const peerIsTyping = activeRoomId ? Boolean(typingByRoom[activeRoomId]) : false;

  useEffect(() => {
    if (!isSignedIn) return;
    const t = window.setTimeout(() => {
      void refreshDirectory(contactSearch);
    }, 220);
    return () => window.clearTimeout(t);
  }, [contactSearch, isSignedIn, refreshDirectory]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeMessages.length, peerIsTyping]);

  useEffect(() => {
    return () => {
      if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
    };
  }, []);

  if (!isSignedIn) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-6">
        <Breadcrumbs
          items={[
            { label: 'Home', onClick: () => navigate({ page: 'landing' }) },
            { label: 'Messages' },
          ]}
        />
        <div className="rounded-2xl border border-[var(--vc-border-strong)] bg-[var(--vc-bg-elevated)] p-8 text-center space-y-4">
          <div className="mx-auto w-12 h-12 rounded-xl bg-[var(--vc-accent)]/12 text-[var(--vc-accent)] flex items-center justify-center">
            <MessageSquare className="w-6 h-6" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold font-display text-[var(--vc-text)]">
            Sign in for live chat &amp; video calling
          </h1>
          <p className="text-sm text-[var(--vc-text-muted)] max-w-md mx-auto leading-relaxed">
            One-to-one messages and peer-to-peer video calls are protected so only signed-in room members can read messages or join calls.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Button
              variant="primary"
              size="md"
              onClick={() => navigate({ page: 'login', callbackUrl: '/messages' })}
            >
              Sign in to continue
            </Button>
            <Button
              variant="secondary"
              size="md"
              onClick={() => navigate({ page: 'tools' })}
            >
              Explore free tools
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const handleSelectRoom = async (roomId: string) => {
    setActiveRoomId(roomId);
    setMobileShowThread(true);
    setSendError(null);
    await loadRoomMessages(roomId);
  };

  const handleStartChat = async (peerUid: string, peerName: string) => {
    const room = await openDirectRoom(peerUid, peerName);
    if (room) {
      setTab('chats');
      setMobileShowThread(true);
      setSendError(null);
    }
  };

  const handleSend = async () => {
    if (!activeRoomId || sending) return;
    const text = draft.trim();
    if (!text) return;
    setSending(true);
    setSendError(null);
    const res = await sendMessage(activeRoomId, text);
    setSending(false);
    if (!res.ok) {
      setSendError(res.error || 'Could not send message.');
      return;
    }
    setDraft('');
    setTyping(activeRoomId, false);
  };

  const handleDraftChange = (val: string) => {
    setDraft(val);
    if (!activeRoomId) return;
    setTyping(activeRoomId, val.trim().length > 0);
    if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      if (activeRoomId) setTyping(activeRoomId, false);
    }, 1800);
  };

  const handleVideoCall = () => {
    if (!activeRoom) return;
    void startCall(activeRoom.roomId, activeRoom.peerUid, activeRoom.peerName);
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Breadcrumbs
            items={[
              { label: 'Home', onClick: () => navigate({ page: 'landing' }) },
              { label: 'Messages' },
            ]}
          />
          <h1 className="text-xl sm:text-2xl font-bold font-display text-[var(--vc-text)]">
            Messages &amp; Video Calls
          </h1>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-medium ${
              socketStatus === 'connected'
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : socketStatus === 'error'
                  ? 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                  : 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                socketStatus === 'connected'
                  ? 'bg-emerald-500'
                  : socketStatus === 'error'
                    ? 'bg-rose-500'
                    : 'bg-amber-500 animate-pulse'
              }`}
              aria-hidden="true"
            />
            {socketStatus === 'connected'
              ? 'Live'
              : socketStatus === 'connecting'
                ? 'Connecting…'
                : 'Reconnecting'}
          </span>
        </div>
      </div>

      {socketError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-200 flex items-center gap-2"
        >
          <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{socketError}</span>
        </div>
      )}

      {!turnInfo.turnConfigured && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/8 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            Text chat and direct browser-to-browser video calling are active (STUN mode). Configure server-side <code className="font-mono">TURN_URLS</code> and <code className="font-mono">TURN_SECRET</code> for strict firewall or cellular relay fallback.
          </span>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] rounded-2xl border border-[var(--vc-border-strong)] bg-[var(--vc-bg-elevated)] overflow-hidden min-h-[560px] lg:h-[calc(100dvh-230px)] lg:max-h-[760px]">
        {/* Left Sidebar */}
        <aside
          aria-label="Chats, contacts, and call history"
          className={`flex flex-col border-r border-[var(--vc-border)] min-h-0 ${
            mobileShowThread ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Tabs */}
          <div className="grid grid-cols-3 border-b border-[var(--vc-border)] shrink-0">
            {(
              [
                { id: 'chats', label: 'Chats', icon: MessageSquare },
                { id: 'contacts', label: 'Contacts', icon: Users },
                { id: 'calls', label: 'Calls', icon: Video },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`min-h-[48px] flex items-center justify-center gap-1.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--vc-accent)] text-[var(--vc-accent)]'
                      : 'border-transparent text-[var(--vc-text-muted)] hover:text-[var(--vc-text)]'
                  }`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto min-h-0">
            {tab === 'chats' && (
              rooms.length === 0 ? (
                <div className="p-6 text-center space-y-3">
                  <p className="text-sm font-medium text-[var(--vc-text)]">No conversations yet</p>
                  <p className="text-xs text-[var(--vc-text-muted)]">
                    Switch to Contacts to pick another signed-in user and start a 1-to-1 chat or video call.
                  </p>
                  <Button variant="secondary" size="sm" onClick={() => setTab('contacts')}>
                    Browse contacts
                  </Button>
                </div>
              ) : (
                <ul className="divide-y divide-[var(--vc-border)]">
                  {rooms.map((room) => {
                    const active = room.roomId === activeRoomId;
                    const online = room.peerOnline || onlineUids.has(room.peerUid);
                    return (
                      <li key={room.roomId}>
                        <button
                          type="button"
                          onClick={() => void handleSelectRoom(room.roomId)}
                          className={`w-full px-4 py-3.5 text-left flex items-start gap-3 transition-colors cursor-pointer ${
                            active
                              ? 'bg-[var(--vc-accent)]/10'
                              : 'hover:bg-[var(--vc-bg-subtle)]'
                          }`}
                        >
                          <div className="relative shrink-0">
                            <div className="w-10 h-10 rounded-full bg-[var(--vc-bg-subtle)] border border-[var(--vc-border)] flex items-center justify-center text-sm font-bold text-[var(--vc-text)]">
                              {(room.peerName || 'U').slice(0, 1).toUpperCase()}
                            </div>
                            <span
                              aria-label={online ? 'Online' : 'Offline'}
                              className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-[var(--vc-bg-elevated)] ${
                                online ? 'bg-emerald-500' : 'bg-zinc-400'
                              }`}
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-semibold text-[var(--vc-text)] truncate">
                                {room.peerName}
                              </span>
                              <span className="text-[11px] text-[var(--vc-text-subtle)] shrink-0 tabular-nums">
                                {formatShortTime(room.lastMessageAt || room.updatedAt)}
                              </span>
                            </div>
                            <p className="text-xs text-[var(--vc-text-muted)] truncate mt-0.5">
                              {room.lastMessageText || 'No messages yet'}
                            </p>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )
            )}

            {tab === 'contacts' && (
              <div className="p-3 space-y-3">
                <div className="relative">
                  <Search
                    className="w-4 h-4 text-[var(--vc-text-subtle)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <label htmlFor="contact-search" className="sr-only">
                    Search signed-in users
                  </label>
                  <input
                    id="contact-search"
                    type="search"
                    value={contactSearch}
                    onChange={(e) => setContactSearch(e.target.value)}
                    placeholder="Search people by name…"
                    className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-[var(--vc-border)] bg-[var(--vc-bg)] text-base sm:text-sm text-[var(--vc-text)] placeholder:text-[var(--vc-text-subtle)] focus:outline-none focus:border-[var(--vc-accent)]"
                  />
                </div>

                {directory.length === 0 ? (
                  <p className="text-xs text-[var(--vc-text-muted)] px-2 py-6 text-center">
                    No other signed-in users found yet. Sign in from a second account or browser window to test 1-to-1 messaging and calls.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {directory.map((person) => {
                      const online = person.online || onlineUids.has(person.uid);
                      return (
                        <li
                          key={person.uid}
                          className="rounded-xl border border-[var(--vc-border)] bg-[var(--vc-bg)]/50 p-3 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="relative shrink-0">
                              <div className="w-9 h-9 rounded-full bg-[var(--vc-bg-subtle)] flex items-center justify-center text-xs font-bold text-[var(--vc-text)]">
                                {person.displayName.slice(0, 1).toUpperCase()}
                              </div>
                              <span
                                className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-[var(--vc-bg-elevated)] ${
                                  online ? 'bg-emerald-500' : 'bg-zinc-400'
                                }`}
                                aria-hidden="true"
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-[var(--vc-text)] truncate">
                                {person.displayName}
                              </div>
                              <div className="text-[11px] text-[var(--vc-text-muted)]">
                                {online ? 'Online' : 'Offline'}
                              </div>
                            </div>
                          </div>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => void handleStartChat(person.uid, person.displayName)}
                          >
                            Message
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}

            {tab === 'calls' && (
              calls.length === 0 ? (
                <div className="p-6 text-center space-y-2">
                  <p className="text-sm font-medium text-[var(--vc-text)]">No calls yet</p>
                  <p className="text-xs text-[var(--vc-text-muted)]">
                    Open a chat and tap the Video Call button to start a browser-to-browser call.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[var(--vc-border)]">
                  {calls.map((call) => {
                    const outgoing = call.callerId === identity?.uid;
                    const peerName = outgoing ? call.calleeName : call.callerName;
                    const peerUid = outgoing ? call.calleeId : call.callerId;
                    const missedOrFailed =
                      call.status === 'missed' || call.status === 'rejected' || call.status === 'failed';
                    return (
                      <li key={call.callId} className="px-4 py-3 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                              missedOrFailed
                                ? 'bg-rose-500/12 text-rose-600 dark:text-rose-300'
                                : 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-300'
                            }`}
                          >
                            {missedOrFailed ? (
                              <PhoneMissed className="w-4 h-4" aria-hidden="true" />
                            ) : outgoing ? (
                              <PhoneOutgoing className="w-4 h-4" aria-hidden="true" />
                            ) : (
                              <PhoneIncoming className="w-4 h-4" aria-hidden="true" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-[var(--vc-text)] truncate">
                              {peerName}
                            </div>
                            <div className="text-[11px] text-[var(--vc-text-muted)] capitalize tabular-nums">
                              {call.status}
                              {call.durationSeconds ? ` · ${formatCallDuration(call.durationSeconds)}` : ''}
                              {call.reason ? ` · ${call.reason}` : ''}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void startCall(call.roomId, peerUid, peerName)}
                          aria-label={`Call ${peerName}`}
                          className="min-w-[44px] min-h-[44px] rounded-lg inline-flex items-center justify-center text-[var(--vc-accent)] hover:bg-[var(--vc-bg-subtle)] cursor-pointer"
                        >
                          <Video className="w-4 h-4" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )
            )}
          </div>
        </aside>

        {/* Right Conversation Pane */}
        <section
          aria-label="Active conversation"
          className={`flex flex-col min-h-0 ${
            mobileShowThread ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {!activeRoom ? (
            <div className="flex-1 flex items-center justify-center p-6">
              <EmptyState
                title="Select a conversation"
                description="Choose an existing chat or pick a contact to send messages and start a one-to-one video call."
                actionLabel="Browse contacts"
                onAction={() => {
                  setTab('contacts');
                  setMobileShowThread(false);
                }}
              />
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="px-4 h-16 border-b border-[var(--vc-border)] flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobileShowThread(false)}
                    aria-label="Back to conversations"
                    className="lg:hidden min-w-[44px] min-h-[44px] -ml-2 inline-flex items-center justify-center rounded-lg text-[var(--vc-text)] hover:bg-[var(--vc-bg-subtle)] cursor-pointer"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--vc-text)] truncate">
                      {activeRoom.peerName}
                    </div>
                    <div className="text-xs text-[var(--vc-text-muted)] flex items-center gap-1.5">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          activeRoom.peerOnline || onlineUids.has(activeRoom.peerUid)
                            ? 'bg-emerald-500'
                            : 'bg-zinc-400'
                        }`}
                        aria-hidden="true"
                      />
                      <span>
                        {peerIsTyping
                          ? 'Typing…'
                          : activeRoom.peerOnline || onlineUids.has(activeRoom.peerUid)
                            ? 'Online'
                            : 'Offline'}
                      </span>
                    </div>
                  </div>
                </div>

                <Button
                  variant={activeRoom.peerOnline || onlineUids.has(activeRoom.peerUid) ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={handleVideoCall}
                  aria-label={`Start video call with ${activeRoom.peerName}`}
                >
                  <Video className="w-4 h-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Video Call</span>
                </Button>
              </div>

              {/* Message History */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[320px]">
                {activeMessages.length === 0 ? (
                  <p className="text-xs text-[var(--vc-text-muted)] text-center py-10">
                    Start of your conversation with {activeRoom.peerName}. Messages are saved privately for room members only.
                  </p>
                ) : (
                  activeMessages.map((msg) => {
                    const isMine = msg.senderId === identity?.uid;
                    return (
                      <div
                        key={msg.id || msg.clientMsgId}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[82%] sm:max-w-[68%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                            isMine
                              ? 'bg-[var(--vc-accent)] text-[var(--vc-accent-contrast)] rounded-br-md'
                              : 'bg-[var(--vc-bg-subtle)] text-[var(--vc-text)] border border-[var(--vc-border)] rounded-bl-md'
                          }`}
                        >
                          {msg.text}
                        </div>
                        <span className="text-[10px] text-[var(--vc-text-subtle)] mt-1 px-1 tabular-nums">
                          {formatShortTime(msg.createdAt)}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Message Composer */}
              <div className="p-3 border-t border-[var(--vc-border)] space-y-2 shrink-0">
                {sendError && (
                  <p role="alert" className="text-xs text-rose-600 dark:text-rose-300 px-1">
                    {sendError}
                  </p>
                )}
                <div className="flex items-end gap-2">
                  <label htmlFor="chat-message-input" className="sr-only">
                    Message text
                  </label>
                  <textarea
                    id="chat-message-input"
                    rows={1}
                    maxLength={MAX_CHAT_MESSAGE_LENGTH}
                    value={draft}
                    onChange={(e) => handleDraftChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleSend();
                      }
                    }}
                    placeholder={`Message ${activeRoom.peerName}…`}
                    className="flex-1 min-h-[44px] max-h-28 px-3.5 py-2.5 rounded-xl border border-[var(--vc-border)] bg-[var(--vc-bg)] text-base sm:text-sm text-[var(--vc-text)] placeholder:text-[var(--vc-text-subtle)] focus:outline-none focus:border-[var(--vc-accent)] resize-none"
                  />
                  <Button
                    variant="primary"
                    size="md"
                    onClick={() => void handleSend()}
                    disabled={!draft.trim() || sending}
                    aria-label="Send message"
                  >
                    <Send className="w-4 h-4" aria-hidden="true" />
                    <span className="hidden sm:inline">Send</span>
                  </Button>
                </div>
                <div className="flex justify-between text-[10px] text-[var(--vc-text-subtle)] px-1">
                  <span>Enter to send · Shift+Enter for new line</span>
                  <span className="tabular-nums">
                    {draft.length}/{MAX_CHAT_MESSAGE_LENGTH}
                  </span>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
