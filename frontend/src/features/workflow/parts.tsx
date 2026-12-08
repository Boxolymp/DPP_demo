import { Icon } from '../../components/ui/Icon';
import type { WorkflowEvent, WorkspaceRow } from './types';

/** Wert-Zeilen mit Status-Chip; Status nie nur über Farbe (Symbol + Text). */
export function Rows({ rows }: { rows: WorkspaceRow[] }) {
  return (
    <dl className="wf-rows">
      {rows.map((r) => (
        <div key={r.label} className="wf-row">
          <dt>{r.label}</dt>
          <dd>
            <span className={`wf-chip wf-chip--${r.tone ?? 'neutral'}`}>{r.value}</span>
            {r.tone === 'ok' && <Icon name="check" size={16} />}
            {r.tone === 'warn' && <Icon name="info" size={16} />}
          </dd>
        </div>
      ))}
    </dl>
  );
}

const LEVEL_TEXT: Record<WorkflowEvent['level'], string> = {
  info: 'Info',
  success: 'Erfolg',
  warning: 'Warnung',
  error: 'Fehler',
};

/** Kumuliertes Ereignisprotokoll des Runs (Spec §5.8), neuester Eintrag unten hervorgehoben. */
export function EventLog({ events }: { events: WorkflowEvent[] }) {
  return (
    <ol className="wf-log">
      {events.map((e, i) => (
        <li key={e.id} className={`wf-log__item wf-log__item--${e.level}${i === events.length - 1 ? ' is-last' : ''}`}>
          <span className="wf-log__dot" aria-hidden="true" />
          <span className="wf-log__msg">
            <span className="sr-only">{LEVEL_TEXT[e.level]}: </span>
            <strong>{e.message}</strong>
            {e.detail && <span className="wf-log__detail"> ({e.detail})</span>}
          </span>
          <time className="wf-log__time">{e.timestamp}</time>
        </li>
      ))}
    </ol>
  );
}

/** Anteil als Balken mit Text (z. B. Strukturabdeckung, Data Readiness); nie als Konformitätsnachweis. */
export function Meter({ label, value, max, text }: { label: string; value: number; max: number; text: string }) {
  const pct = max ? Math.round((value / max) * 100) : 0;
  return (
    <div className="wf-meter">
      <span className="wf-meter__label">
        {label} <strong>{text}</strong>
      </span>
      <span className="wf-meter__track" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-valuetext={text}>
        <span className="wf-meter__fill" style={{ transform: `scaleX(${pct / 100})` }} />
      </span>
    </div>
  );
}
