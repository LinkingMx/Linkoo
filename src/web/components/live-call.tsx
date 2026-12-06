import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { CallMedia, LiveCall } from '../hooks/use-live-call';
import {
  CALL_BARS,
  audioLevel,
  barHeights,
  callBarMode,
  callStatusText,
  formatCallTimer,
  pushLevel,
  type CallBarMode,
} from '../lib/live-call';
import { Mic, MicOff, PhoneOff, RotateCcw, X } from './icons';
import { Button } from './ui';
import { t } from '../../shared/i18n';

const maxBarPx = 28;
const fftSize = 512;
const bars = Array.from({ length: CALL_BARS }, (_, index) => index);

function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function Timer({ startedAt }: { startedAt?: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!startedAt) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [startedAt]);
  return (
    <span className="live-call-timer" aria-hidden="true">
      {formatCallTimer(startedAt ? now - startedAt : 0)}
    </span>
  );
}

function analyserFor(context: AudioContext, stream: MediaStream | undefined) {
  if (!stream?.getAudioTracks().length) return null;
  const analyser = context.createAnalyser();
  analyser.fftSize = fftSize;
  const source = context.createMediaStreamSource(stream);
  source.connect(analyser);
  return { analyser, source };
}

function Waveform({
  media,
  mode,
  speaking,
}: {
  media: CallMedia;
  mode: CallBarMode;
  speaking: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  const speakingRef = useRef(speaking);
  speakingRef.current = speaking;
  const { context, mic, remote } = media;
  const live = mode === 'live' || mode === 'working';

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const cells = Array.from(element.children) as HTMLElement[];
    const reset = () => {
      for (const cell of cells) cell.style.removeProperty('--h');
    };
    if (mode !== 'live' || !context || reducedMotion()) {
      reset();
      return;
    }
    const nodes = [analyserFor(context, mic), analyserFor(context, remote)];
    const buffer = new Uint8Array(fftSize);
    let levels: number[] = [];
    let frame = 0;
    const draw = () => {
      const node = nodes[speakingRef.current ? 1 : 0];
      let level = 0;
      if (node) {
        node.analyser.getByteTimeDomainData(buffer);
        level = audioLevel(buffer);
      }
      levels = pushLevel(levels, level);
      const heights = barHeights(levels);
      cells.forEach((cell, index) => {
        const height = heights[index]!;
        if (height) cell.style.setProperty('--h', `${Math.max(4, height * maxBarPx)}px`);
        else cell.style.removeProperty('--h');
      });
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      for (const node of nodes) {
        node?.source.disconnect();
        node?.analyser.disconnect();
      }
      reset();
    };
  }, [context, mic, remote, mode]);

  return (
    <div className="live-call-wave" data-mode={mode} data-live={live} ref={root} aria-hidden="true">
      {bars.map((index) => (
        <i key={index} style={{ '--i': index } as CSSProperties} />
      ))}
    </div>
  );
}

export function LiveCallBar({ call }: { call: LiveCall }) {
  const { state, media } = call;
  const mode = callBarMode(state);
  if (state.phase === 'error')
    return (
      <section className="live-call-bar" aria-label={t('Call with Linkoo')} data-mode="error">
        <p className="live-call-message" role="alert">
          {callStatusText(state)}
        </p>
        <Button type="button" variant="outline" className="live-call-retry" onClick={call.start}>
          <RotateCcw size={16} />
          {t('Retry')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t('Close')}
          title={t('Close')}
          onClick={call.dismiss}
        >
          <X size={16} />
        </Button>
      </section>
    );
  return (
    <section className="live-call-bar" aria-label={t('Call with Linkoo')} data-mode={mode}>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={state.muted ? t('Unmute microphone') : t('Mute microphone')}
        title={state.muted ? t('Unmute microphone') : t('Mute microphone')}
        aria-pressed={state.muted}
        onClick={() => call.setMuted(!state.muted)}
      >
        {state.muted ? <MicOff size={18} /> : <Mic size={18} />}
      </Button>
      <Timer startedAt={media.startedAt} />
      {mode === 'approval' ? (
        <p className="live-call-message">{t('Tap Approve in the chat')}</p>
      ) : (
        <Waveform media={media} mode={mode} speaking={state.phase === 'speaking'} />
      )}
      <span className="sr-only" role="status" aria-live="polite">
        {callStatusText(state)}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="live-call-end"
        aria-label={t('Hang up')}
        title={t('Hang up')}
        onClick={call.hangUp}
      >
        <PhoneOff size={18} />
      </Button>
    </section>
  );
}
