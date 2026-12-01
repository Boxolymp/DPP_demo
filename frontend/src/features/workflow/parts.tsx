import { Icon } from '../../components/ui/Icon';
import type { WorkflowEvent, WorkspaceRow } from './types';

/**
 * Wert-Zeilen. chip: Wert als Status-Chip; plain (Vorbild 01): Symbol, Text und
 * grüner Statuskreis, offene Angaben als oranger Hinweis. Status nie nur über Farbe.
 */
export function Rows({ rows, variant = 'chip' }: { rows: WorkspaceRow[]; variant?: 'chip' | 'plain' }) {
  if (variant === 'plain') {
    return (
      <dl className="wf-rows wf-rows--plain">
        {rows.map((r) => (
          <div key={r.label} className={`wf-row wf-row--${r.tone ?? 'neutral'}`}>
            <dt>
              <span className="wf-row__icon" aria-hidden="true">
                {r.tone === 'warn' ? <Icon name="info" size={17} /> : r.icon ? <Icon name={r.icon} size={17} /> : null}
              </span>
              {r.label}
            </dt>
            <dd>
              {r.tone === 'warn' ? (
                <span className="wf-chip wf-chip--warn">{r.value}</span>
              ) : (
                <span className="wf-row__val">{r.value}</span>
              )}
              {r.tone === 'ok' && (
                <span className="wf-okdot" role="img" aria-label="vorhanden"><Icon name="check" size={12} /></span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    );
  }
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
