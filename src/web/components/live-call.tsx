import type { LiveCall } from '../hooks/use-live-call';
import { callActive, callAvatar, callStatusText } from '../lib/live-call';
import type { AvatarInput } from '../lib/avatar-state';
import { Mic, MicOff, PhoneOff, RotateCcw } from './icons';
import { MascotHeader } from './mascot-header';
import { Button } from './ui';

const idleInput: AvatarInput = {
  connected: true,
  activity: [],
  turns: [],
  tasks: [],
  streaming: false,
  pendingApproval: false,
};

export function LiveCallPanel({ call }: { call: LiveCall }) {
  const { state } = call;
  if (state.phase === 'idle') return null;
  const active = callActive(state.phase);
  return (
    <section className="live-call" aria-label="Llamada con Linkoo" data-phase={state.phase}>
      <MascotHeader variant="bar" input={idleInput} override={callAvatar(state)} />
      <p
        className="live-call-status"
        role={state.phase === 'error' ? 'alert' : 'status'}
        aria-live="polite"
      >
        {callStatusText(state)}
      </p>
      {state.phase === 'waiting_approval' && (
        <p className="live-call-hint">La tarjeta de aprobación está en el chat.</p>
      )}
      {state.transcript.length > 0 && (
        <ul className="live-call-transcript" aria-label="Transcripción">
          {state.transcript.map((line) => (
            <li key={line.id} data-role={line.role}>
              <span>{line.role === 'user' ? 'Tú' : 'Linkoo'}</span> {line.text}
            </li>
          ))}
        </ul>
      )}
      <div className="live-call-actions">
        {active ? (
          <>
            <Button
              type="button"
              variant="outline"
              aria-pressed={state.muted}
              onClick={() => call.setMuted(!state.muted)}
            >
              {state.muted ? <Mic size={16} /> : <MicOff size={16} />}
              {state.muted ? 'Activar' : 'Silenciar'}
            </Button>
            <Button type="button" variant="outline" onClick={call.hangUp}>
              <PhoneOff size={16} />
              Colgar
            </Button>
          </>
        ) : (
          <>
            <Button type="button" variant="outline" onClick={call.start}>
              <RotateCcw size={16} />
              Reconectar
            </Button>
            <Button type="button" variant="ghost" onClick={call.dismiss}>
              Cerrar
            </Button>
          </>
        )}
      </div>
    </section>
  );
}
