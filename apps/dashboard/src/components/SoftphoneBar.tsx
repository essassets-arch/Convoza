'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  PhoneCall,
  PhoneIncoming,
  PhoneOff,
  Mic,
  MicOff,
  Volume2,
  Loader2,
  AlertCircle,
  X,
} from 'lucide-react';
import io, { Socket } from 'socket.io-client';
import { apiFetch, getApiOrigin } from '../lib/api';

export interface IncomingCallEvent {
  callId: string;
  metaCallId?: string;
  conversationId?: string;
  phoneNumberId?: string;
  contact?: {
    id?: string;
    name?: string;
    phone?: string;
  };
  sdpOffer?: string;
  startedAt?: string;
}

export interface OutboundCallTrigger {
  conversationId: string;
  contactName: string;
  contactPhone: string;
  nonce: number;
}

interface ActiveCallSession {
  callId: string;
  conversationId?: string;
  direction: 'INBOUND' | 'OUTBOUND';
  status: 'RINGING' | 'CONNECTING' | 'IN_PROGRESS' | 'ENDED';
  contactName: string;
  contactPhone: string;
  sdpOffer?: string;
  startedAtMs: number;
}

interface SoftphoneBarProps {
  socket?: Socket | null;
  outboundTrigger?: OutboundCallTrigger | null;
  onSelectConversation?: (conversationId: string) => void;
  onCallEnded?: () => void;
  onFallbackAiCall?: () => void;
}

function waitForIceGatheringComplete(pc: RTCPeerConnection, timeoutMs = 2000): Promise<void> {
  if (pc.iceGatheringState === 'complete') {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      pc.removeEventListener('icegatheringstatechange', onStateChange);
      clearTimeout(timer);
      resolve();
    };
    const onStateChange = () => {
      if (pc.iceGatheringState === 'complete') {
        finish();
      }
    };
    const timer = setTimeout(finish, timeoutMs);
    pc.addEventListener('icegatheringstatechange', onStateChange);
  });
}

function formatMicrophoneError(err: any): string {
  const name = String(err?.name || '');
  const msg = String(err?.message || '');
  if (name === 'NotFoundError' || /requested device not found/i.test(msg)) {
    return 'No microphone detected on this computer. Plug in a headset/mic (or open CONVOZA on a laptop or phone) for human WhatsApp calls — or use "Call on WhatsApp with TalkNex AI", which runs in the cloud without needing a PC microphone.';
  }
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Microphone permission was blocked in your browser. Click the lock icon beside the address bar, allow Microphone access, and try again.';
  }
  if (name === 'NotReadableError' || name === 'AbortError') {
    return 'Your microphone is busy in another app (like Zoom, Meet, or WhatsApp Desktop). Close the other app and try again.';
  }
  return msg || 'Unable to start WhatsApp voice call right now.';
}

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const SoftphoneBar: React.FC<SoftphoneBarProps> = ({
  socket: externalSocket,
  outboundTrigger,
  onSelectConversation,
  onCallEnded,
  onFallbackAiCall,
}) => {
  const [session, setSession] = useState<ActiveCallSession | null>(null);
  const [durationSeconds, setDurationSeconds] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [busyAction, setBusyAction] = useState<'answer' | 'reject' | 'hangup' | 'initiate' | null>(null);
  const [callError, setCallError] = useState<string | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const handledNonceRef = useRef<number>(0);

  const cleanupMediaAndPeer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (pcRef.current) {
      try {
        pcRef.current.close();
      } catch {}
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {}
      });
      localStreamRef.current = null;
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }
    setIsMuted(false);
  }, []);

  useEffect(() => {
    return () => {
      cleanupMediaAndPeer();
    };
  }, [cleanupMediaAndPeer]);

  // Live call duration timer when IN_PROGRESS
  useEffect(() => {
    if (session?.status === 'IN_PROGRESS') {
      if (timerRef.current) clearInterval(timerRef.current);
      const startBase = Date.now() - durationSeconds * 1000;
      timerRef.current = setInterval(() => {
        setDurationSeconds(Math.floor((Date.now() - startBase) / 1000));
      }, 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.status]);

  // Attach Socket.IO listeners (`call:incoming` & `call:status`)
  useEffect(() => {
    let ownedSocket: Socket | null = null;
    let activeSocket: Socket | null = externalSocket || null;

    if (!activeSocket && typeof window !== 'undefined') {
      const hasSession = localStorage.getItem('convoza_session_active') === '1';
      if (hasSession) {
        ownedSocket = io(`${getApiOrigin()}/inbox`, {
          withCredentials: true,
          transports: ['websocket', 'polling'],
        });
        activeSocket = ownedSocket;
      }
    }

    if (!activeSocket) return;

    const handleIncoming = (evt: IncomingCallEvent) => {
      if (!evt?.callId) return;
      setCallError(null);
      setDurationSeconds(0);
      setSession({
        callId: evt.callId,
        conversationId: evt.conversationId,
        direction: 'INBOUND',
        status: 'RINGING',
        contactName: evt.contact?.name || evt.contact?.phone || 'WhatsApp Caller',
        contactPhone: evt.contact?.phone || '',
        sdpOffer: evt.sdpOffer,
        startedAtMs: evt.startedAt ? new Date(evt.startedAt).getTime() : Date.now(),
      });
    };

    const handleStatus = (evt: {
      callId: string;
      status: string;
      durationSeconds?: number;
      sdpAnswer?: string;
    }) => {
      if (!evt?.callId) return;
      const upper = String(evt.status || '').toUpperCase();

      if (evt.sdpAnswer && pcRef.current && pcRef.current.signalingState === 'have-local-offer') {
        pcRef.current
          .setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp: evt.sdpAnswer }))
          .catch(() => {});
      }

      setSession((prev) => {
        if (!prev || prev.callId !== evt.callId) return prev;
        if (upper === 'IN_PROGRESS' || upper === 'ANSWERED') {
          if (typeof evt.durationSeconds === 'number') {
            setDurationSeconds(evt.durationSeconds);
          }
          return { ...prev, status: 'IN_PROGRESS' };
        }
        if (['COMPLETED', 'MISSED', 'REJECTED', 'FAILED', 'ENDED'].includes(upper)) {
          cleanupMediaAndPeer();
          onCallEnded?.();
          return null;
        }
        return prev;
      });
    };

    activeSocket.on('call:incoming', handleIncoming);
    activeSocket.on('call:status', handleStatus);

    return () => {
      activeSocket?.off('call:incoming', handleIncoming);
      activeSocket?.off('call:status', handleStatus);
      if (ownedSocket) {
        ownedSocket.disconnect();
      }
    };
  }, [externalSocket, cleanupMediaAndPeer, onCallEnded]);

  const createPeerWithMic = async (): Promise<{
    pc: RTCPeerConnection;
    stream: MediaStream;
  }> => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone access requires a secure browser connection (HTTPS) with audio permissions enabled.');
    }
    if (navigator.mediaDevices.enumerateDevices) {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const hasAudioInput = devices.some((d) => d.kind === 'audioinput');
        if (!hasAudioInput) {
          const notFound = new Error('Requested device not found');
          notFound.name = 'NotFoundError';
          throw notFound;
        }
      } catch (devErr: any) {
        if (devErr?.name === 'NotFoundError') throw devErr;
      }
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (firstErr: any) {
      if (firstErr?.name === 'NotFoundError' || firstErr?.name === 'NotAllowedError') {
        throw firstErr;
      }
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    }
    localStreamRef.current = stream;

    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
      ],
    });
    pcRef.current = pc;

    stream.getTracks().forEach((track) => pc.addTrack(track, stream));

    pc.ontrack = (event) => {
      if (remoteAudioRef.current && event.streams[0]) {
        remoteAudioRef.current.srcObject = event.streams[0];
        remoteAudioRef.current.play().catch(() => {});
      }
    };

    return { pc, stream };
  };

  // Outbound call initiation when triggered by Shared Inbox header
  useEffect(() => {
    if (!outboundTrigger || outboundTrigger.nonce === handledNonceRef.current) return;
    handledNonceRef.current = outboundTrigger.nonce;

    let cancelled = false;
    (async () => {
      cleanupMediaAndPeer();
      setCallError(null);
      setDurationSeconds(0);
      setBusyAction('initiate');
      setSession({
        callId: `temp_${Date.now()}`,
        conversationId: outboundTrigger.conversationId,
        direction: 'OUTBOUND',
        status: 'CONNECTING',
        contactName: outboundTrigger.contactName,
        contactPhone: outboundTrigger.contactPhone,
        startedAtMs: Date.now(),
      });

      try {
        const { pc } = await createPeerWithMic();
        const offer = await pc.createOffer({ offerToReceiveAudio: true });
        await pc.setLocalDescription(offer);
        await waitForIceGatheringComplete(pc, 2000);
        const fullOfferSdp = pc.localDescription?.sdp || offer.sdp || '';

        const res = await apiFetch<any>('/calls/initiate', {
          method: 'POST',
          body: JSON.stringify({
            conversationId: outboundTrigger.conversationId,
            sdpOffer: fullOfferSdp,
          }),
        });

        if (cancelled) return;
        const realCallId = res?.id || res?.callId || `call_${Date.now()}`;
        if (res?.sdpAnswer && pc.signalingState === 'have-local-offer') {
          await pc
            .setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp: res.sdpAnswer }))
            .catch(() => {});
        }

        const nextStatus =
          String(res?.status || '').toUpperCase() === 'IN_PROGRESS' ? 'IN_PROGRESS' : 'RINGING';

        setSession((prev) =>
          prev
            ? {
                ...prev,
                callId: realCallId,
                status: nextStatus,
              }
            : null
        );
      } catch (err: any) {
        cleanupMediaAndPeer();
        setSession(null);
        setCallError(formatMicrophoneError(err));
      } finally {
        if (!cancelled) setBusyAction(null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [outboundTrigger, cleanupMediaAndPeer]);

  const handleAnswer = async () => {
    if (!session) return;
    setBusyAction('answer');
    setCallError(null);

    try {
      const { pc } = await createPeerWithMic();
      let sdpAnswerStr = '';

      if (session.sdpOffer && session.sdpOffer.includes('v=0')) {
        await pc.setRemoteDescription(
          new RTCSessionDescription({ type: 'offer', sdp: session.sdpOffer })
        );
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await waitForIceGatheringComplete(pc, 2000);
        sdpAnswerStr = pc.localDescription?.sdp || answer.sdp || '';
      } else {
        const fallbackOffer = await pc.createOffer({ offerToReceiveAudio: true });
        await pc.setLocalDescription(fallbackOffer);
        await waitForIceGatheringComplete(pc, 1500);
        sdpAnswerStr = pc.localDescription?.sdp || fallbackOffer.sdp || '';
      }

      await apiFetch(`/calls/${encodeURIComponent(session.callId)}/answer`, {
        method: 'POST',
        body: JSON.stringify({ sdpAnswer: sdpAnswerStr }),
      });

      setDurationSeconds(0);
      setSession((prev) => (prev ? { ...prev, status: 'IN_PROGRESS' } : null));
      if (session.conversationId && onSelectConversation) {
        onSelectConversation(session.conversationId);
      }
    } catch (err: any) {
      setCallError(formatMicrophoneError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleReject = async () => {
    if (!session) return;
    setBusyAction('reject');
    setCallError(null);
    try {
      await apiFetch(`/calls/${encodeURIComponent(session.callId)}/reject`, {
        method: 'POST',
        body: '{}',
      });
    } catch (err: any) {
      setCallError(err?.message || 'Failed to decline call');
    } finally {
      cleanupMediaAndPeer();
      setSession(null);
      setBusyAction(null);
      onCallEnded?.();
    }
  };

  const handleHangup = async () => {
    if (!session) return;
    setBusyAction('hangup');
    setCallError(null);
    try {
      if (!session.callId.startsWith('temp_')) {
        await apiFetch(`/calls/${encodeURIComponent(session.callId)}/hangup`, {
          method: 'POST',
          body: '{}',
        });
      }
    } catch (err: any) {
      setCallError(err?.message || 'Call disconnected locally');
    } finally {
      cleanupMediaAndPeer();
      setSession(null);
      setBusyAction(null);
      onCallEnded?.();
    }
  };

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !nextMuted;
      });
    }
    setIsMuted(nextMuted);
  };

  if (!session && !callError) {
    return <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />;
  }

  return (
    <div className="mb-3 space-y-2">
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {callError && (
        <div
          role="alert"
          className="px-4 py-3 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-semibold flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
        >
          <div className="flex items-start gap-2.5 leading-relaxed">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
            <span>{callError}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onFallbackAiCall && /microphone/i.test(callError) && (
              <button
                type="button"
                onClick={() => {
                  setCallError(null);
                  onFallbackAiCall();
                }}
                className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer"
              >
                Call on WhatsApp with TalkNex AI
              </button>
            )}
            <button
              type="button"
              onClick={() => setCallError(null)}
              className="p-1 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-900/50 cursor-pointer"
              aria-label="Dismiss call alert"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {session && (
        <div className="px-4 py-3 rounded-2xl bg-slate-900 dark:bg-slate-900 text-white border border-emerald-500/40 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                session.status === 'IN_PROGRESS'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'bg-amber-500/20 text-amber-300 border border-amber-500/40 animate-pulse'
              }`}
            >
              {session.direction === 'INBOUND' && session.status === 'RINGING' ? (
                <PhoneIncoming className="w-5 h-5" />
              ) : (
                <PhoneCall className="w-5 h-5" />
              )}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs sm:text-sm font-black tracking-tight text-white truncate">
                  {session.contactName}
                </span>
                {session.contactPhone && (
                  <span className="text-[11px] font-mono text-slate-300">
                    {session.contactPhone}
                  </span>
                )}
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                    session.status === 'IN_PROGRESS'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                      : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                  }`}
                >
                  {session.status === 'RINGING'
                    ? session.direction === 'INBOUND'
                      ? 'Incoming WhatsApp Call'
                      : 'Ringing Customer...'
                    : session.status === 'CONNECTING'
                    ? 'Connecting voice call...'
                    : `Live Audio • ${formatDuration(durationSeconds)}`}
                </span>
              </div>
              <div className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>Official WhatsApp Voice Calling • Private Audio</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {session.direction === 'INBOUND' && session.status === 'RINGING' ? (
              <>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleAnswer}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {busyAction === 'answer' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <PhoneCall className="w-3.5 h-3.5" />
                  )}
                  <span>Answer</span>
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleReject}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {busyAction === 'reject' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <PhoneOff className="w-3.5 h-3.5" />
                  )}
                  <span>Decline</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-pressed={isMuted}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    isMuted
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                  }`}
                >
                  {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  <span>{isMuted ? 'Unmute Mic' : 'Mute Mic'}</span>
                </button>

                <button
                  type="button"
                  disabled={busyAction === 'hangup'}
                  onClick={handleHangup}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {busyAction === 'hangup' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <PhoneOff className="w-3.5 h-3.5" />
                  )}
                  <span>Hangup</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
