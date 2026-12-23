import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  doc,
  setDoc,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useWorkspace } from './WorkspaceContext';
import { useAuth } from './AuthContext';
import {
  buildDirectRoomId,
  mapMediaErrorToMessage,
  type CallStatus,
} from '../utils/chatValidation';

export interface ChatDirectoryEntry {
  uid: string;
  displayName: string;
  photoURL?: string;
  authSource: 'session' | 'firebase';
  lastSeenAt: string;
  online?: boolean;
}

export interface ChatRoomItem {
  roomId: string;
  memberA: string;
  memberB: string;
  memberAName: string;
  memberBName: string;
  memberUids: [string, string];
  lastMessageText: string;
  lastMessageSenderId: string | null;
  lastMessageAt: string | null;
  createdAt: string;
  updatedAt: string;
  peerUid: string;
  peerName: string;
  peerOnline: boolean;
}

export interface ChatMessageItem {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  text: string;
  clientMsgId: string;
  createdAt: string;
}

export interface CallHistoryItem {
  callId: string;
  roomId: string;
  callerId: string;
  callerName: string;
  calleeId: string;
  calleeName: string;
  status: CallStatus;
  reason?: string;
  startedAt: string;
  answeredAt?: string | null;
  endedAt?: string | null;
  durationSeconds?: number;
}

export type ActiveCallPhase =
  | 'idle'
  | 'requesting_media'
  | 'outgoing_ringing'
  | 'incoming_ringing'
  | 'connecting'
  | 'reconnecting'
  | 'connected'
  | 'error'
  | 'ended';

export interface ActiveCallState {
  phase: ActiveCallPhase;
  callId: string | null;
  roomId: string | null;
  peerUid: string;
  peerName: string;
  direction: 'outgoing' | 'incoming';
  audioOnly: boolean;
  micMuted: boolean;
  cameraOff: boolean;
  startedAtMs: number | null;
  elapsedSeconds: number;
  errorTitle: string | null;
  errorMessage: string | null;
  errorCode: string | null;
  canRetryAudioOnly: boolean;
  endedSummary: string | null;
}

export interface TurnStatusInfo {
  turnConfigured: boolean;
  turnMode: 'ephemeral_hmac' | 'static' | 'stun_only';
}

interface RealtimeContextValue {
  identity: { uid: string; name: string; authSource: 'session' | 'firebase' } | null;
  isSignedIn: boolean;
  socketStatus: 'disconnected' | 'connecting' | 'connected' | 'error';
  socketError: string | null;
  onlineUids: Set<string>;
  directory: ChatDirectoryEntry[];
  rooms: ChatRoomItem[];
  activeRoomId: string | null;
  setActiveRoomId: (roomId: string | null) => void;
  messagesByRoom: Record<string, ChatMessageItem[]>;
  typingByRoom: Record<string, boolean>;
  calls: CallHistoryItem[];
  turnInfo: TurnStatusInfo;
  unreadCount: number;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  activeCall: ActiveCallState;
  refreshDirectory: (query?: string) => Promise<void>;
  refreshRooms: () => Promise<void>;
  refreshCalls: () => Promise<void>;
  openDirectRoom: (peerUid: string, peerName?: string) => Promise<ChatRoomItem | null>;
  loadRoomMessages: (roomId: string) => Promise<void>;
  sendMessage: (roomId: string, text: string) => Promise<{ ok: boolean; error?: string }>;
  setTyping: (roomId: string, typing: boolean) => void;
  startCall: (roomId: string, peerUid: string, peerName: string, options?: { audioOnly?: boolean }) => Promise<void>;
  acceptCall: (options?: { audioOnly?: boolean }) => Promise<void>;
  rejectCall: () => void;
  endCall: (reason?: string) => void;
  dismissCallOverlay: () => void;
  toggleMute: () => void;
  toggleCamera: () => void;
}

const IDLE_CALL_STATE: ActiveCallState = {
  phase: 'idle',
  callId: null,
  roomId: null,
  peerUid: '',
  peerName: '',
  direction: 'outgoing',
  audioOnly: false,
  micMuted: false,
  cameraOff: false,
  startedAtMs: null,
  elapsedSeconds: 0,
  errorTitle: null,
  errorMessage: null,
  errorCode: null,
  canRetryAudioOnly: false,
  endedSummary: null,
};

const RealtimeContext = createContext<RealtimeContextValue | null>(null);

function randomId(prefix: string): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${hex}`;
}

export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const { user: firebaseUser } = useWorkspace();
  const { authUser } = useAuth();

  const identity = useMemo<{ uid: string; name: string; authSource: 'session' | 'firebase' } | null>(() => {
    if (authUser) {
      return { uid: authUser.id, name: authUser.name || 'User', authSource: 'session' };
    }
    if (firebaseUser) {
      const displayName =
        firebaseUser.displayName?.trim() ||
        firebaseUser.email?.split('@')[0] ||
        'Workspace User';
      return { uid: firebaseUser.uid, name: displayName.slice(0, 120), authSource: 'firebase' };
    }
    return null;
  }, [authUser, firebaseUser]);

  const identityRef = useRef(identity);
  identityRef.current = identity;

  const [socketStatus, setSocketStatus] = useState<'disconnected' | 'connecting' | 'connected' | 'error'>('disconnected');
  const [socketError, setSocketError] = useState<string | null>(null);
  const [onlineUids, setOnlineUids] = useState<Set<string>>(new Set());
  const onlineUidsRef = useRef<Set<string>>(onlineUids);
  onlineUidsRef.current = onlineUids;
  const [directory, setDirectory] = useState<ChatDirectoryEntry[]>([]);
  const [rooms, setRooms] = useState<ChatRoomItem[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const activeRoomIdRef = useRef<string | null>(null);
  activeRoomIdRef.current = activeRoomId;

  const [messagesByRoom, setMessagesByRoom] = useState<Record<string, ChatMessageItem[]>>({});
  const [typingByRoom, setTypingByRoom] = useState<Record<string, boolean>>({});
  const [calls, setCalls] = useState<CallHistoryItem[]>([]);
  const [unreadByRoom, setUnreadByRoom] = useState<Record<string, number>>({});
  const [turnInfo, setTurnInfo] = useState<TurnStatusInfo>({
    turnConfigured: false,
    turnMode: 'stun_only',
  });
  const turnInfoRef = useRef<TurnStatusInfo>(turnInfo);
  turnInfoRef.current = turnInfo;

  const [activeCall, setActiveCall] = useState<ActiveCallState>(IDLE_CALL_STATE);
  const activeCallRef = useRef<ActiveCallState>(activeCall);
  activeCallRef.current = activeCall;

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const pendingIceCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const pendingOfferRef = useRef<RTCSessionDescriptionInit | null>(null);
  const callTimerRef = useRef<number | null>(null);
  const iceRestartTriedRef = useRef<boolean>(false);

  const chatApiFetch = useCallback(
    async <T,>(path: string, init: RequestInit = {}): Promise<{ ok: boolean; status: number; data: T }> => {
      const headers = new Headers(init.headers || {});
      if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      if (!authUser && firebaseUser) {
        try {
          const idToken = await firebaseUser.getIdToken();
          headers.set('Authorization', `Bearer ${idToken}`);
        } catch {
          // let server reject cleanly if token refresh fails
        }
      }
      const res = await fetch(path, {
        ...init,
        headers,
        credentials: 'include',
      });
      const data = (await res.json().catch(() => ({}))) as T;
      return { ok: res.ok, status: res.status, data };
    },
    [authUser, firebaseUser],
  );

  // Best-effort Firestore mirror when signed in with Firebase Auth (no IAM needed)
  const syncDirectoryToFirestore = useCallback(async () => {
    if (!firebaseUser) return;
    try {
      await setDoc(
        doc(db, 'chatDirectory', firebaseUser.uid),
        {
          uid: firebaseUser.uid,
          displayName: (firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Workspace User').slice(0, 120),
          ...(firebaseUser.photoURL ? { photoURL: firebaseUser.photoURL.slice(0, 512) } : {}),
          online: true,
          lastSeenAt: serverTimestamp(),
        },
        { merge: true },
      );
    } catch {
      // Firestore may be offline or email unverified; real-time Socket.IO still works cleanly
    }
  }, [firebaseUser]);

  const mirrorCallToFirestore = useCallback(
    async (record: CallHistoryItem, isCreate: boolean) => {
      if (!firebaseUser) return;
      try {
        const ref = doc(db, 'callHistory', record.callId);
        if (isCreate) {
          await setDoc(ref, {
            callId: record.callId,
            roomId: record.roomId,
            callerId: record.callerId,
            callerName: record.callerName,
            calleeId: record.calleeId,
            calleeName: record.calleeName,
            status: record.status,
            startedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(ref, {
            status: record.status,
            ...(record.reason ? { reason: record.reason } : {}),
            ...(record.endedAt ? { endedAt: serverTimestamp() } : {}),
            ...(typeof record.durationSeconds === 'number' ? { durationSeconds: record.durationSeconds } : {}),
          });
        }
      } catch {
        // non-fatal best-effort persistence
      }
    },
    [firebaseUser],
  );

  const stopCallTimer = useCallback(() => {
    if (callTimerRef.current !== null) {
      window.clearInterval(callTimerRef.current);
      callTimerRef.current = null;
    }
  }, []);

  const cleanupMediaAndPeer = useCallback(() => {
    stopCallTimer();
    if (pcRef.current) {
      try {
        pcRef.current.onicecandidate = null;
        pcRef.current.ontrack = null;
        pcRef.current.oniceconnectionstatechange = null;
        pcRef.current.onconnectionstatechange = null;
        pcRef.current.close();
      } catch {
        // ignore close errors
      }
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        track.stop();
      }
      localStreamRef.current = null;
    }
    pendingIceCandidatesRef.current = [];
    pendingOfferRef.current = null;
    iceRestartTriedRef.current = false;
    setLocalStream(null);
    setRemoteStream(null);
  }, [stopCallTimer]);

  const startCallTimer = useCallback(() => {
    stopCallTimer();
    const startMs = Date.now();
    setActiveCall((prev) => ({ ...prev, startedAtMs: startMs, elapsedSeconds: 0 }));
    callTimerRef.current = window.setInterval(() => {
      setActiveCall((prev) => {
        if (!prev.startedAtMs) return prev;
        return { ...prev, elapsedSeconds: Math.floor((Date.now() - prev.startedAtMs) / 1000) };
      });
    }, 1000);
  }, [stopCallTimer]);

  const upsertRoom = useCallback((incoming: Omit<ChatRoomItem, 'peerUid' | 'peerName' | 'peerOnline'> & Partial<Pick<ChatRoomItem, 'peerUid' | 'peerName' | 'peerOnline'>>) => {
    const me = identityRef.current;
    if (!me) return;
    const peerUid = incoming.peerUid || (incoming.memberA === me.uid ? incoming.memberB : incoming.memberA);
    const peerName = incoming.peerName || (incoming.memberA === me.uid ? incoming.memberBName : incoming.memberAName);
    setRooms((prev) => {
      const existing = prev.find((r) => r.roomId === incoming.roomId);
      const nextRoom: ChatRoomItem = {
        ...incoming,
        peerUid,
        peerName,
        peerOnline: incoming.peerOnline ?? existing?.peerOnline ?? onlineUidsRef.current.has(peerUid),
      };
      const filtered = prev.filter((r) => r.roomId !== incoming.roomId);
      return [nextRoom, ...filtered].sort((a, b) =>
        (b.lastMessageAt || b.updatedAt).localeCompare(a.lastMessageAt || a.updatedAt),
      );
    });
  }, []);

  const appendMessage = useCallback((msg: ChatMessageItem) => {
    setMessagesByRoom((prev) => {
      const list = prev[msg.roomId] || [];
      if (list.some((m) => m.id === msg.id || m.clientMsgId === msg.clientMsgId)) {
        return prev;
      }
      return { ...prev, [msg.roomId]: [...list, msg] };
    });
  }, []);

  const refreshDirectory = useCallback(async (query = '') => {
    if (!identityRef.current) return;
    const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
    const res = await chatApiFetch<{ users?: ChatDirectoryEntry[]; onlineUids?: string[] }>(`/api/chat/directory${qs}`);
    if (res.ok && Array.isArray(res.data.users)) {
      setDirectory(res.data.users);
      if (Array.isArray(res.data.onlineUids)) {
        setOnlineUids(new Set(res.data.onlineUids));
      }
    }
  }, [chatApiFetch]);

  const refreshRooms = useCallback(async () => {
    if (!identityRef.current) return;
    const res = await chatApiFetch<{ rooms?: ChatRoomItem[] }>('/api/chat/rooms');
    if (res.ok && Array.isArray(res.data.rooms)) {
      setRooms(res.data.rooms);
    }
  }, [chatApiFetch]);

  const refreshCalls = useCallback(async () => {
    if (!identityRef.current) return;
    const res = await chatApiFetch<{ calls?: CallHistoryItem[] }>('/api/chat/calls');
    if (res.ok && Array.isArray(res.data.calls)) {
      setCalls(res.data.calls);
    }
  }, [chatApiFetch]);

  const refreshIceStatus = useCallback(async () => {
    if (!identityRef.current) return null;
    const res = await chatApiFetch<{
      iceServers: RTCIceServer[];
      turnConfigured: boolean;
      turnMode: 'ephemeral_hmac' | 'static' | 'stun_only';
    }>('/api/chat/ice-servers');
    if (res.ok && Array.isArray(res.data.iceServers)) {
      setTurnInfo({
        turnConfigured: Boolean(res.data.turnConfigured),
        turnMode: res.data.turnMode || 'stun_only',
      });
      return res.data;
    }
    return null;
  }, [chatApiFetch]);

  const createPeerConnection = useCallback(
    async (callId: string, roomId: string, peerUid: string, stream: MediaStream) => {
      const iceData = await refreshIceStatus();
      const iceServers: RTCIceServer[] =
        iceData?.iceServers?.length
          ? iceData.iceServers
          : [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];

      const pc = new RTCPeerConnection({ iceServers });
      pcRef.current = pc;

      for (const track of stream.getTracks()) {
        pc.addTrack(track, stream);
      }

      const incomingStream = new MediaStream();
      setRemoteStream(incomingStream);

      pc.ontrack = (event) => {
        for (const track of event.streams[0]?.getTracks() || [event.track]) {
          if (!incomingStream.getTracks().some((t) => t.id === track.id)) {
            incomingStream.addTrack(track);
          }
        }
        setRemoteStream(new MediaStream(incomingStream.getTracks()));
      };

      pc.onicecandidate = (event) => {
        if (event.candidate && socketRef.current) {
          socketRef.current.emit('call:signal', {
            callId,
            roomId,
            toUid: peerUid,
            kind: 'ice-candidate',
            payload: event.candidate.toJSON(),
          });
        }
      };

      pc.oniceconnectionstatechange = () => {
        const state = pc.iceConnectionState;
        if (state === 'connected' || state === 'completed') {
          iceRestartTriedRef.current = false;
          setActiveCall((prev) => {
            if (prev.callId !== callId) return prev;
            if (!prev.startedAtMs) startCallTimer();
            return { ...prev, phase: 'connected', errorTitle: null, errorMessage: null };
          });
        } else if (state === 'disconnected') {
          setActiveCall((prev) =>
            prev.callId === callId
              ? {
                  ...prev,
                  phase: 'reconnecting',
                  errorTitle: 'Connection unstable',
                  errorMessage: 'Network dropped briefly. Trying to reconnect the call…',
                }
              : prev,
          );
          if (!iceRestartTriedRef.current) {
            iceRestartTriedRef.current = true;
            try {
              pc.restartIce();
            } catch {
              // handled by failed transition
            }
          }
        } else if (state === 'failed') {
          const turnNote = turnInfoRef.current.turnConfigured
            ? 'Direct and TURN relay connections both failed. Check your network and try again.'
            : 'Direct peer-to-peer connection failed, and no TURN relay server is configured yet for strict firewalls/mobile networks.';
          socketRef.current?.emit('call:end', { callId, roomId, reason: 'dropped' });
          cleanupMediaAndPeer();
          setActiveCall((prev) =>
            prev.callId === callId
              ? {
                  ...prev,
                  phase: 'error',
                  errorTitle: 'Call dropped',
                  errorMessage: turnNote,
                  errorCode: 'connection_failed',
                  canRetryAudioOnly: false,
                }
              : prev,
          );
        }
      };

      return pc;
    },
    [cleanupMediaAndPeer, refreshIceStatus, startCallTimer],
  );

  const flushPendingIceCandidates = useCallback(async (pc: RTCPeerConnection) => {
    const queue = pendingIceCandidatesRef.current.splice(0);
    for (const candidate of queue) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // ignore stale candidate
      }
    }
  }, []);

  const acquireMediaStream = useCallback(async (audioOnly: boolean) => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      const err = new Error('MediaDevices unavailable');
      err.name = 'TypeError';
      throw err;
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: audioOnly ? false : { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
    });
    localStreamRef.current = stream;
    setLocalStream(stream);
    return stream;
  }, []);

  // Connect Socket.IO whenever signed-in identity changes
  useEffect(() => {
    if (!identity) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      cleanupMediaAndPeer();
      setActiveCall((prev) => (prev.phase === 'idle' ? prev : IDLE_CALL_STATE));
      setSocketStatus((prev) => (prev === 'disconnected' ? prev : 'disconnected'));
      setSocketError((prev) => (prev === null ? prev : null));
      setRooms((prev) => (prev.length === 0 ? prev : []));
      setDirectory((prev) => (prev.length === 0 ? prev : []));
      setCalls((prev) => (prev.length === 0 ? prev : []));
      setOnlineUids((prev) => (prev.size === 0 ? prev : new Set()));
      setMessagesByRoom((prev) => (Object.keys(prev).length === 0 ? prev : {}));
      setUnreadByRoom((prev) => (Object.keys(prev).length === 0 ? prev : {}));
      return;
    }

    let cancelled = false;
    let socketInstance: Socket | null = null;

    const connect = async () => {
      setSocketStatus('connecting');
      setSocketError(null);
      const tokenRes = await chatApiFetch<{
        token?: string;
        error?: string;
      }>('/api/chat/token', { method: 'POST' });

      if (cancelled) return;
      if (!tokenRes.ok || !tokenRes.data.token) {
        setSocketStatus('error');
        setSocketError(tokenRes.data.error || 'Could not authenticate live chat.');
        return;
      }

      socketInstance = io({
        path: '/socket.io',
        auth: { token: tokenRes.data.token },
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionAttempts: 8,
        reconnectionDelay: 1200,
      });
      socketRef.current = socketInstance;

      socketInstance.on('connect', () => {
        if (cancelled) return;
        setSocketStatus('connected');
        setSocketError(null);
        void syncDirectoryToFirestore();
        void refreshRooms();
        void refreshDirectory();
        void refreshCalls();
        void refreshIceStatus();
      });

      socketInstance.on('connect_error', async (err) => {
        if (cancelled) return;
        if (err.message === 'TOKEN_EXPIRED') {
          const renewed = await chatApiFetch<{ token?: string }>('/api/chat/token', { method: 'POST' });
          if (renewed.ok && renewed.data.token && socketInstance) {
            socketInstance.auth = { token: renewed.data.token };
            socketInstance.connect();
            return;
          }
        }
        setSocketStatus('error');
        setSocketError('Live connection interrupted. Trying to reconnect…');
      });

      socketInstance.on('disconnect', (reason) => {
        if (cancelled) return;
        if (reason !== 'io client disconnect') {
          setSocketStatus('connecting');
        }
      });

      socketInstance.on('presence:init', (payload: { onlineUids?: string[] }) => {
        if (Array.isArray(payload.onlineUids)) {
          const next = new Set(payload.onlineUids);
          setOnlineUids(next);
          setRooms((prev) => prev.map((r) => ({ ...r, peerOnline: next.has(r.peerUid) })));
        }
      });

      socketInstance.on('presence:update', (payload: { uid: string; online: boolean }) => {
        setOnlineUids((prev) => {
          const next = new Set(prev);
          if (payload.online) next.add(payload.uid);
          else next.delete(payload.uid);
          return next;
        });
        setRooms((prev) =>
          prev.map((r) => (r.peerUid === payload.uid ? { ...r, peerOnline: payload.online } : r)),
        );
      });

      socketInstance.on('message:new', (payload: { message: ChatMessageItem; room: ChatRoomItem }) => {
        appendMessage(payload.message);
        upsertRoom(payload.room);
        const me = identityRef.current;
        if (me && payload.message.senderId !== me.uid && activeRoomIdRef.current !== payload.message.roomId) {
          setUnreadByRoom((prev) => ({
            ...prev,
            [payload.message.roomId]: (prev[payload.message.roomId] || 0) + 1,
          }));
        }
      });

      socketInstance.on('typing:update', (payload: { roomId: string; uid: string; typing: boolean }) => {
        if (payload.uid === identityRef.current?.uid) return;
        setTypingByRoom((prev) => ({ ...prev, [payload.roomId]: payload.typing }));
      });

      // Incoming WebRTC call invite
      socketInstance.on('call:incoming', (payload: { call: CallHistoryItem }) => {
        const call = payload.call;
        if (activeCallRef.current.phase !== 'idle' && activeCallRef.current.phase !== 'ended') {
          socketInstance?.emit('call:reject', { callId: call.callId, roomId: call.roomId, reason: 'Busy' });
          return;
        }
        pendingIceCandidatesRef.current = [];
        pendingOfferRef.current = null;
        setActiveCall({
          ...IDLE_CALL_STATE,
          phase: 'incoming_ringing',
          callId: call.callId,
          roomId: call.roomId,
          peerUid: call.callerId,
          peerName: call.callerName,
          direction: 'incoming',
        });
        setCalls((prev) => [call, ...prev.filter((c) => c.callId !== call.callId)]);
      });

      // Callee accepted — caller creates & sends WebRTC SDP offer
      socketInstance.on('call:accepted', async (payload: { call: CallHistoryItem }) => {
        const call = payload.call;
        setCalls((prev) => [call, ...prev.filter((c) => c.callId !== call.callId)]);
        const current = activeCallRef.current;
        if (current.callId !== call.callId || current.direction !== 'outgoing') return;
        const stream = localStreamRef.current;
        if (!stream) return;

        setActiveCall((prev) => ({ ...prev, phase: 'connecting' }));
        try {
          const pc = await createPeerConnection(call.callId, call.roomId, call.calleeId, stream);
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socketInstance?.emit('call:signal', {
            callId: call.callId,
            roomId: call.roomId,
            toUid: call.calleeId,
            kind: 'offer',
            payload: offer as unknown as Record<string, unknown>,
          });
          await flushPendingIceCandidates(pc);
        } catch {
          socketInstance?.emit('call:end', { callId: call.callId, roomId: call.roomId, reason: 'dropped' });
          cleanupMediaAndPeer();
          setActiveCall((prev) => ({
            ...prev,
            phase: 'error',
            errorTitle: 'Could not connect call',
            errorMessage: 'WebRTC negotiation failed. Check your connection and retry.',
            errorCode: 'negotiation_failed',
          }));
        }
      });

      socketInstance.on('call:ended', (payload: { call: CallHistoryItem }) => {
        const call = payload.call;
        setCalls((prev) => [call, ...prev.filter((c) => c.callId !== call.callId)]);
        void mirrorCallToFirestore(call, false);
        if (activeCallRef.current.callId === call.callId) {
          cleanupMediaAndPeer();
          const summary =
            call.status === 'rejected'
              ? `${activeCallRef.current.peerName || 'User'} declined the call.`
              : call.reason === 'Connection lost'
                ? 'Call dropped — the other user disconnected.'
                : call.reason === 'dropped'
                  ? 'Call dropped due to a connection issue.'
                  : call.status === 'missed'
                    ? call.reason || 'No answer.'
                    : 'Call ended.';
          setActiveCall((prev) => ({
            ...prev,
            phase: 'ended',
            endedSummary: summary,
          }));
        }
      });

      socketInstance.on(
        'call:signal',
        async (payload: {
          callId: string;
          roomId: string;
          fromUid: string;
          kind: 'offer' | 'answer' | 'ice-candidate';
          payload: Record<string, unknown>;
        }) => {
          const current = activeCallRef.current;
          if (current.callId !== payload.callId) return;

          if (payload.kind === 'offer') {
            const sdp = payload.payload as unknown as RTCSessionDescriptionInit;
            const pc = pcRef.current;
            if (!pc) {
              pendingOfferRef.current = sdp;
              return;
            }
            try {
              await pc.setRemoteDescription(new RTCSessionDescription(sdp));
              await flushPendingIceCandidates(pc);
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              socketInstance?.emit('call:signal', {
                callId: payload.callId,
                roomId: payload.roomId,
                toUid: payload.fromUid,
                kind: 'answer',
                payload: answer as unknown as Record<string, unknown>,
              });
            } catch {
              setActiveCall((prev) => ({
                ...prev,
                phase: 'error',
                errorTitle: 'Call setup failed',
                errorMessage: 'Unable to complete the video connection. Please try calling again.',
              }));
            }
          } else if (payload.kind === 'answer') {
            const pc = pcRef.current;
            if (!pc) return;
            try {
              await pc.setRemoteDescription(
                new RTCSessionDescription(payload.payload as unknown as RTCSessionDescriptionInit),
              );
              await flushPendingIceCandidates(pc);
            } catch {
              // ignore stale answer
            }
          } else if (payload.kind === 'ice-candidate') {
            const candidate = payload.payload as unknown as RTCIceCandidateInit;
            const pc = pcRef.current;
            if (!pc || !pc.remoteDescription) {
              pendingIceCandidatesRef.current.push(candidate);
              return;
            }
            try {
              await pc.addIceCandidate(new RTCIceCandidate(candidate));
            } catch {
              // ignore invalid/stale candidate
            }
          }
        },
      );
    };

    void connect();

    return () => {
      cancelled = true;
      socketInstance?.disconnect();
      socketRef.current = null;
    };
  }, [
    identity?.uid,
    chatApiFetch,
    syncDirectoryToFirestore,
    refreshRooms,
    refreshDirectory,
    refreshCalls,
    refreshIceStatus,
    appendMessage,
    upsertRoom,
    createPeerConnection,
    flushPendingIceCandidates,
    cleanupMediaAndPeer,
    mirrorCallToFirestore,
  ]);

  // Clear unread count when opening a room
  useEffect(() => {
    if (!activeRoomId) return;
    setUnreadByRoom((prev) => {
      if (!prev[activeRoomId]) return prev;
      const next = { ...prev };
      delete next[activeRoomId];
      return next;
    });
  }, [activeRoomId]);

  const loadRoomMessages = useCallback(async (roomId: string) => {
    const res = await chatApiFetch<{ messages?: ChatMessageItem[] }>(
      `/api/chat/rooms/${encodeURIComponent(roomId)}/messages?limit=100`,
    );
    if (res.ok && Array.isArray(res.data.messages)) {
      setMessagesByRoom((prev) => ({ ...prev, [roomId]: res.data.messages || [] }));
    }
    socketRef.current?.emit('room:join', { roomId });
  }, [chatApiFetch]);

  const openDirectRoom = useCallback(
    async (peerUid: string, peerName?: string): Promise<ChatRoomItem | null> => {
      const me = identityRef.current;
      if (!me || peerUid === me.uid) return null;
      const res = await chatApiFetch<{ room?: ChatRoomItem }>('/api/chat/rooms', {
        method: 'POST',
        body: JSON.stringify({ peerUid, peerName }),
      });
      if (!res.ok || !res.data.room) return null;
      const room = res.data.room;
      upsertRoom(room);
      setActiveRoomId(room.roomId);
      await loadRoomMessages(room.roomId);

      // Best-effort Firestore room mirror for Firebase users
      if (firebaseUser) {
        try {
          const [memberA, memberB] = [me.uid, peerUid].sort();
          await setDoc(
            doc(db, 'chatRooms', buildDirectRoomId(me.uid, peerUid)),
            {
              roomId: room.roomId,
              memberA,
              memberB,
              memberUids: [memberA, memberB],
              createdBy: me.uid,
              lastMessageText: room.lastMessageText || '',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          );
        } catch {
          // non-fatal
        }
      }
      return room;
    },
    [chatApiFetch, firebaseUser, loadRoomMessages, upsertRoom],
  );

  const sendMessage = useCallback(
    async (roomId: string, text: string): Promise<{ ok: boolean; error?: string }> => {
      const trimmed = text.trim();
      if (!trimmed) return { ok: false, error: 'Type a message before sending.' };
      const clientMsgId = randomId('msg');

      const socket = socketRef.current;
      if (socket && socket.connected) {
        return new Promise<{ ok: boolean; error?: string }>((resolve) => {
          socket.timeout(6000).emit(
            'message:send',
            { roomId, text: trimmed, clientMsgId },
            (err: Error | null, resp?: { ok?: boolean; error?: string; message?: ChatMessageItem; room?: ChatRoomItem }) => {
              if (err) {
                resolve({ ok: false, error: 'Message timed out. Check your connection and retry.' });
                return;
              }
              if (!resp?.ok) {
                resolve({ ok: false, error: resp?.error || 'Could not send message.' });
                return;
              }
              if (resp.message) appendMessage(resp.message);
              if (resp.room) upsertRoom(resp.room);
              if (firebaseUser && resp.message) {
                void setDoc(doc(db, 'chatRooms', roomId, 'messages', clientMsgId), {
                  roomId,
                  senderId: firebaseUser.uid,
                  senderName: resp.message.senderName,
                  text: resp.message.text,
                  clientMsgId,
                  createdAt: serverTimestamp(),
                }).catch(() => {});
              }
              resolve({ ok: true });
            },
          );
        });
      }

      // REST fallback when WebSocket is temporarily reconnecting
      const res = await chatApiFetch<{ message?: ChatMessageItem; error?: string }>(
        `/api/chat/rooms/${encodeURIComponent(roomId)}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({ text: trimmed, clientMsgId }),
        },
      );
      if (!res.ok || !res.data.message) {
        return { ok: false, error: res.data.error || 'Could not send message.' };
      }
      appendMessage(res.data.message);
      return { ok: true };
    },
    [appendMessage, chatApiFetch, firebaseUser, upsertRoom],
  );

  const setTyping = useCallback((roomId: string, typing: boolean) => {
    socketRef.current?.emit('typing:update', { roomId, typing });
  }, []);

  const startCall = useCallback(
    async (roomId: string, peerUid: string, peerName: string, options?: { audioOnly?: boolean }) => {
      const audioOnly = Boolean(options?.audioOnly);
      const callId = randomId('call');

      if (!onlineUids.has(peerUid)) {
        setActiveCall({
          ...IDLE_CALL_STATE,
          phase: 'error',
          callId,
          roomId,
          peerUid,
          peerName,
          direction: 'outgoing',
          errorTitle: `${peerName} is offline`,
          errorMessage: 'They are not connected right now. Send a text message instead and call when they come online.',
          errorCode: 'offline',
        });
        return;
      }

      setActiveCall({
        ...IDLE_CALL_STATE,
        phase: 'requesting_media',
        callId,
        roomId,
        peerUid,
        peerName,
        direction: 'outgoing',
        audioOnly,
      });

      try {
        await acquireMediaStream(audioOnly);
      } catch (err) {
        const mapped = mapMediaErrorToMessage(err);
        setActiveCall((prev) => ({
          ...prev,
          phase: 'error',
          errorTitle: mapped.title,
          errorMessage: mapped.message,
          errorCode: mapped.code,
          canRetryAudioOnly: !audioOnly && (mapped.code === 'device_missing' || mapped.code === 'unsupported' || mapped.code === 'device_busy'),
        }));
        return;
      }

      const socket = socketRef.current;
      if (!socket || !socket.connected) {
        cleanupMediaAndPeer();
        setActiveCall((prev) => ({
          ...prev,
          phase: 'error',
          errorTitle: 'Not connected',
          errorMessage: 'Live chat is reconnecting. Wait a second and try calling again.',
          errorCode: 'socket_offline',
        }));
        return;
      }

      socket.emit(
        'call:invite',
        { roomId, calleeId: peerUid, callId },
        (resp: { ok?: boolean; error?: string; code?: string; call?: CallHistoryItem }) => {
          if (!resp?.ok) {
            cleanupMediaAndPeer();
            setActiveCall((prev) => ({
              ...prev,
              phase: 'error',
              errorTitle:
                resp?.code === 'USER_OFFLINE'
                  ? `${peerName} is offline`
                  : resp?.code === 'USER_BUSY'
                    ? `${peerName} is busy`
                    : 'Call could not start',
              errorMessage: resp?.error || 'Could not reach the other user.',
              errorCode: resp?.code || 'invite_failed',
            }));
            if (resp?.call) {
              setCalls((prev) => [resp.call!, ...prev.filter((c) => c.callId !== resp.call!.callId)]);
            }
            return;
          }
          if (resp.call) {
            setCalls((prev) => [resp.call!, ...prev.filter((c) => c.callId !== resp.call!.callId)]);
            void mirrorCallToFirestore(resp.call, true);
          }
          setActiveCall((prev) => ({
            ...prev,
            phase: 'outgoing_ringing',
            callId: resp.call?.callId || callId,
          }));
        },
      );
    },
    [acquireMediaStream, cleanupMediaAndPeer, mirrorCallToFirestore, onlineUids],
  );

  const acceptCall = useCallback(async (options?: { audioOnly?: boolean }) => {
    const current = activeCallRef.current;
    if (!current.callId || !current.roomId) return;
    const audioOnly = Boolean(options?.audioOnly);

    setActiveCall((prev) => ({ ...prev, phase: 'requesting_media', audioOnly }));
    let stream: MediaStream;
    try {
      stream = await acquireMediaStream(audioOnly);
    } catch (err) {
      const mapped = mapMediaErrorToMessage(err);
      setActiveCall((prev) => ({
        ...prev,
        phase: 'error',
        errorTitle: mapped.title,
        errorMessage: mapped.message,
        errorCode: mapped.code,
        canRetryAudioOnly: !audioOnly && mapped.code !== 'permission_denied',
      }));
      return;
    }

    const pc = await createPeerConnection(current.callId, current.roomId, current.peerUid, stream);
    setActiveCall((prev) => ({ ...prev, phase: 'connecting' }));

    socketRef.current?.emit(
      'call:accept',
      { callId: current.callId, roomId: current.roomId },
      async (resp?: { ok?: boolean; error?: string }) => {
        if (!resp?.ok) {
          cleanupMediaAndPeer();
          setActiveCall((prev) => ({
            ...prev,
            phase: 'error',
            errorTitle: 'Call unavailable',
            errorMessage: resp?.error || 'The caller already hung up.',
          }));
          return;
        }
        // Handle offer if it arrived slightly before pc was initialized
        if (pendingOfferRef.current) {
          const sdp = pendingOfferRef.current;
          pendingOfferRef.current = null;
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(sdp));
            await flushPendingIceCandidates(pc);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            socketRef.current?.emit('call:signal', {
              callId: current.callId,
              roomId: current.roomId,
              toUid: current.peerUid,
              kind: 'answer',
              payload: answer as unknown as Record<string, unknown>,
            });
          } catch {
            // handled by failed state
          }
        }
      },
    );
  }, [acquireMediaStream, cleanupMediaAndPeer, createPeerConnection, flushPendingIceCandidates]);

  const rejectCall = useCallback(() => {
    const current = activeCallRef.current;
    if (current.callId && current.roomId) {
      socketRef.current?.emit('call:reject', {
        callId: current.callId,
        roomId: current.roomId,
        reason: 'Declined',
      });
    }
    cleanupMediaAndPeer();
    setActiveCall(IDLE_CALL_STATE);
  }, [cleanupMediaAndPeer]);

  const endCall = useCallback((reason = 'Ended') => {
    const current = activeCallRef.current;
    if (current.callId && current.roomId) {
      socketRef.current?.emit('call:end', {
        callId: current.callId,
        roomId: current.roomId,
        reason,
      });
    }
    cleanupMediaAndPeer();
    setActiveCall((prev) => ({ ...prev, phase: 'ended', endedSummary: 'You ended the call.' }));
  }, [cleanupMediaAndPeer]);

  const dismissCallOverlay = useCallback(() => {
    cleanupMediaAndPeer();
    setActiveCall(IDLE_CALL_STATE);
  }, [cleanupMediaAndPeer]);

  const toggleMute = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextMuted = !activeCallRef.current.micMuted;
    for (const track of stream.getAudioTracks()) {
      track.enabled = !nextMuted;
    }
    setActiveCall((prev) => ({ ...prev, micMuted: nextMuted }));
  }, []);

  const toggleCamera = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const videoTracks = stream.getVideoTracks();
    if (videoTracks.length === 0) return;
    const nextOff = !activeCallRef.current.cameraOff;
    for (const track of videoTracks) {
      track.enabled = !nextOff;
    }
    setActiveCall((prev) => ({ ...prev, cameraOff: nextOff }));
  }, []);

  const unreadCount = useMemo(
    () => Object.values(unreadByRoom).reduce((sum, n) => sum + n, 0),
    [unreadByRoom],
  );

  return (
    <RealtimeContext.Provider
      value={{
        identity,
        isSignedIn: Boolean(identity),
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
        unreadCount,
        localStream,
        remoteStream,
        activeCall,
        refreshDirectory,
        refreshRooms,
        refreshCalls,
        openDirectRoom,
        loadRoomMessages,
        sendMessage,
        setTyping,
        startCall,
        acceptCall,
        rejectCall,
        endCall,
        dismissCallOverlay,
        toggleMute,
        toggleCamera,
      }}
    >
      {children}
    </RealtimeContext.Provider>
  );
}

export function useRealtime() {
  const ctx = useContext(RealtimeContext);
  if (!ctx) throw new Error('useRealtime must be used inside RealtimeProvider');
  return ctx;
}
