import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { t } from '../../shared/i18n';
import type { VoiceLiveEvent, VoiceLiveStartResult } from '../../shared/voice-live';
import { errorMessage, post } from '../lib/api';
import {
  callActive,
  initialLiveCall,
  insecureContextMessage,
  liveCallReducer,
  type LiveCallState,
  lostConnectionMessage,
  nativeCallActions,
  voiceLiveEventName,
} from '../lib/live-call';
import { haptic, postNative } from '../lib/native-app';
import { savedMicrophone } from './use-voice-recorder';

const silentWav =
  'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
const gatherTimeoutMs = 2500;
const disconnectGraceMs = 4000;
const constraints = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };

export interface CallMedia {
  context?: AudioContext;
  mic?: MediaStream;
  remote?: MediaStream;
  startedAt?: number;
}

interface Live {
  context?: AudioContext;
  pc?: RTCPeerConnection;
  stream?: MediaStream;
  audio?: HTMLAudioElement;
  wake?: WakeLockSentinel;
  graceTimer?: number;
  sessionId: string;
  pending: VoiceLiveEvent[];
}

function nativeCall() {
  return Boolean((window as unknown as { linkooNativeCall?: unknown }).linkooNativeCall);
}

function iceComplete(pc: RTCPeerConnection) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      pc.removeEventListener('icegatheringstatechange', check);
      resolve();
    };
    const check = () => {
      if (pc.iceGatheringState === 'complete') done();
    };
    const timer = setTimeout(done, gatherTimeoutMs);
    pc.addEventListener('icegatheringstatechange', check);
  });
}

async function microphone() {
  const deviceId = savedMicrophone();
  if (deviceId) {
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: { ...constraints, deviceId: { exact: deviceId } },
      });
    } catch (cause) {
      if (
        !(cause instanceof DOMException) ||
        !['NotFoundError', 'OverconstrainedError'].includes(cause.name)
      )
        throw cause;
    }
  }
  return navigator.mediaDevices.getUserMedia({ audio: constraints });
}

export function useLiveCall() {
  const [state, dispatch] = useReducer(liveCallReducer, initialLiveCall);
  const live = useRef<Live>({ sessionId: '', pending: [] });
  const [media, setMedia] = useState<CallMedia>({});
  const attempt = useRef(0);
  const nativeSession = useRef('');
  const phase = useRef(state.phase);
  phase.current = state.phase;
  const nativeState = useRef<LiveCallState>(state);
  nativeState.current = state;

  const release = useCallback(() => {
    const current = live.current;
    window.clearTimeout(current.graceTimer);
    if (current.pc) {
      current.pc.onconnectionstatechange = null;
      current.pc.ontrack = null;
      current.pc.close();
    }
    for (const track of current.stream?.getTracks() ?? []) track.stop();
    if (current.audio) {
      current.audio.pause();
      current.audio.srcObject = null;
      current.audio.remove();
    }
    void current.wake?.release().catch(() => {});
    void current.context?.close().catch(() => {});
    live.current = { sessionId: '', pending: [] };
    setMedia({});
  }, []);

  const stopSession = useCallback((sessionId: string) => {
    if (sessionId) void post('/api/voice/live/stop', { sessionId }).catch(() => {});
  }, []);

  const fail = useCallback(
    (message: string) => {
      attempt.current++;
      stopSession(live.current.sessionId);
      release();
      dispatch({ type: 'fail', message });
    },
    [release, stopSession],
  );

  const start = useCallback(() => {
    if (callActive(phase.current)) return;
    if (nativeCall()) {
      release();
      attempt.current++;
      dispatch({ type: 'start' });
      postNative({ type: 'call', action: 'start' });
      return;
    }
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      dispatch({ type: 'start' });
      dispatch({ type: 'fail', message: insecureContextMessage() });
      return;
    }
    release();
    const audio = new Audio();
    audio.autoplay = true;
    audio.setAttribute('playsinline', '');
    audio.hidden = true;
    audio.src = silentWav;
    document.body.append(audio);
    void audio.play().catch(() => {});
    const AudioContextClass =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    let context: AudioContext | undefined;
    try {
      context = AudioContextClass ? new AudioContextClass() : undefined;
      void context?.resume().catch(() => {});
    } catch {
      context = undefined;
    }
    const current: Live = { audio, context, sessionId: '', pending: [] };
    live.current = current;
    setMedia({ context });
    const id = ++attempt.current;
    const stale = () => id !== attempt.current;
    dispatch({ type: 'start' });
    void (async () => {
      try {
        const stream = await microphone();
        current.stream = stream;
        if (stale()) return;
        setMedia((previous) => ({ ...previous, mic: stream }));
        const pc = new RTCPeerConnection();
        current.pc = pc;
        pc.ontrack = (event) => {
          const remote = event.streams[0] ?? new MediaStream([event.track]);
          audio.srcObject = remote;
          setMedia((previous) => ({ ...previous, remote }));
          void audio.play().catch(() => {});
        };
        for (const track of stream.getTracks()) pc.addTrack(track, stream);
        pc.createDataChannel('oai-events');
        pc.onconnectionstatechange = () => {
          window.clearTimeout(current.graceTimer);
          if (pc.connectionState === 'connected') {
            setMedia((previous) => ({ ...previous, startedAt: previous.startedAt ?? Date.now() }));
            dispatch({ type: 'connected' });
          } else if (pc.connectionState === 'failed') fail(lostConnectionMessage());
          else if (pc.connectionState === 'disconnected')
            current.graceTimer = window.setTimeout(() => {
              if (!stale() && pc.connectionState === 'disconnected') fail(lostConnectionMessage());
            }, disconnectGraceMs);
        };
        await pc.setLocalDescription(await pc.createOffer());
        await iceComplete(pc);
        if (stale()) return;
        const result = await post<VoiceLiveStartResult>('/api/voice/live/start', {
          sdp: pc.localDescription?.sdp ?? '',
        });
        current.sessionId = result.sessionId;
        if (stale()) {
          stopSession(result.sessionId);
          return;
        }
        dispatch({ type: 'session', sessionId: result.sessionId });
        for (const event of current.pending.splice(0))
          if (event.sessionId === result.sessionId) dispatch({ type: 'event', event });
        await pc.setRemoteDescription({ type: 'answer', sdp: result.sdp });
        if (stale()) return;
        if (pc.connectionState === 'connected') {
          setMedia((previous) => ({ ...previous, startedAt: previous.startedAt ?? Date.now() }));
          dispatch({ type: 'connected' });
        }
        try {
          current.wake = await navigator.wakeLock?.request('screen');
        } catch {
          current.wake = undefined;
        }
      } catch (cause) {
        if (stale()) {
          release();
          return;
        }
        const denied = cause instanceof DOMException && cause.name === 'NotAllowedError';
        fail(denied ? t('Allow microphone access to use live voice.') : errorMessage(cause));
      }
    })();
  }, [fail, release, stopSession]);

  const hangUp = useCallback(() => {
    attempt.current++;
    if (nativeCall()) postNative({ type: 'call', action: 'stop' });
    stopSession(live.current.sessionId);
    release();
    dispatch({ type: 'hangup' });
  }, [release, stopSession]);

  const dismiss = useCallback(() => {
    attempt.current++;
    release();
    dispatch({ type: 'dismiss' });
  }, [release]);

  const setMuted = useCallback((muted: boolean) => {
    if (nativeCall()) postNative({ type: 'call', action: 'mute', muted });
    for (const track of live.current.stream?.getAudioTracks() ?? []) track.enabled = !muted;
    dispatch({ type: 'mute', muted });
  }, []);

  useEffect(() => {
    const onEvent = (event: Event) => {
      const detail = (event as CustomEvent<VoiceLiveEvent>).detail;
      const current = live.current;
      if (nativeCall()) {
        if (nativeSession.current === detail.sessionId) dispatch({ type: 'event', event: detail });
        else if (!nativeSession.current) current.pending.push(detail);
        return;
      }
      if (!current.sessionId) {
        if (current.pc) current.pending.push(detail);
        return;
      }
      dispatch({ type: 'event', event: detail });
    };
    window.addEventListener(voiceLiveEventName, onEvent);
    return () => window.removeEventListener(voiceLiveEventName, onEvent);
  }, []);

  useEffect(() => {
    if (!nativeCall()) return;
    const w = window as unknown as { linkooCall?: (payload: unknown) => void };
    const handler = (payload: unknown) => {
      let local = nativeState.current;
      for (const action of nativeCallActions(payload, local)) {
        if (action.type === 'start') nativeSession.current = '';
        local = liveCallReducer(local, action);
        dispatch(action);
        if (action.type === 'session') {
          nativeSession.current = action.sessionId;
          for (const event of live.current.pending.splice(0))
            if (event.sessionId === action.sessionId) dispatch({ type: 'event', event });
        }
        if (action.type === 'connected') {
          const startedAt = (payload as { startedAt?: unknown }).startedAt;
          setMedia((previous) => ({
            ...previous,
            startedAt:
              previous.startedAt ?? (typeof startedAt === 'number' ? startedAt : Date.now()),
          }));
        }
      }
      nativeState.current = local;
    };
    w.linkooCall = handler;
    return () => {
      if (w.linkooCall === handler) delete w.linkooCall;
    };
  }, []);

  const hapticPhase = useRef(state.phase);
  useEffect(() => {
    const before = hapticPhase.current;
    hapticPhase.current = state.phase;
    if (state.phase === 'error') haptic('error');
    else if (state.phase === 'closed' && callActive(before)) haptic('light');
    else if (before === 'connecting' && state.phase !== 'connecting') haptic('medium');
  }, [state.phase]);

  useEffect(() => {
    if (state.phase !== 'closed' && state.phase !== 'error') return;
    nativeSession.current = '';
    stopSession(live.current.sessionId);
    release();
  }, [state.phase, release, stopSession]);

  useEffect(
    () => () => {
      attempt.current++;
      if (nativeCall() && callActive(phase.current)) postNative({ type: 'call', action: 'stop' });
      stopSession(live.current.sessionId);
      release();
    },
    [release, stopSession],
  );

  return { state, media, start, hangUp, dismiss, setMuted };
}

export type LiveCall = ReturnType<typeof useLiveCall>;
