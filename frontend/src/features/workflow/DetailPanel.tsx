import { useId, useState } from 'react';
import { Icon } from '../../components/ui/Icon';
import { AgentHub } from './AgentHub';
import { STEP_DETAIL } from './fixtures';
import { stageReached } from './graph';
import { EventLog } from './parts';
import { taskStates, usedSources, workingAgent, type ViewMode } from './tasks';
import type { StageId, WorkflowDemoState } from './types';

/**
 * Mittelpanel. Wird je Stage neu gemountet (key im Cockpit). Ohne Auswahl zeigt
 * die Liste alle Aufgaben des Systems und der Strang führt vom arbeitenden
 * Agenten in die Mitte; ein Klick auf einen Agenten filtert auf dessen Aufgaben.
 * Die Auswahl ist reine Ansicht und ändert den Run nicht.
 */
export function DetailPanel({ stage, state }: { stage: StageId; state: WorkflowDemoState }) {
  const d = STEP_DETAIL[stage];
  const mode: ViewMode = !stageReached(state, stage) ? 'preview' : stage === state.activeStep ? 'live' : 'done';
  const notRequired = stage !== 'start' && stage !== 'published' && state.status[stage] === 'notRequired';
  const finished = mode === 'done' || (stage === 'published' && mode === 'live');
  const [filterId, setFilterId] = useState<string | null>(null);
  const tasksId = useId();

  const states = taskStates(d.tasks, mode);
  const highlightId = filterId ?? workingAgent(d.tasks, states);
  const used = mode === 'preview' ? new Set<string>() : usedSources(d.tasks, states, filterId);
  const filterLabel = d.workers.find((w) => w.id === filterId)?.label;
  const visible = d.tasks.map((t, i) => ({ t, state: states[i] })).filter(({ t }) => !filterId || t.agent === filterId);

  return (
    <section className="wf-panel wf-panel--detail" aria-label={d.title}>
      <header className="wf-panel__head">
        <span className={`wf-panel__dot wf-panel__dot--${d.headTone}`} aria-hidden="true" />
        <h2>{d.title}</h2>
        <span className="wf-panel__context">arbeitet im Auftrag des DPP-Prozesses</span>
      </header>

      <div className="wf-detail">
        <div className="wf-assignment">
          <Icon name="doc" size={16} />
          <p>
            <strong>Auftrag vom Workflowmanagement:</strong> {d.assignment}
          </p>
        </div>

        <AgentHub
          detail={d}
          highlightId={highlightId}
          filterId={filterId}
          used={used}
          working={mode !== 'preview'}
          finished={finished}
          tasksId={tasksId}
          onSelect={(id) => setFilterId((cur) => (cur === id ? null : id))}
        />

        {d.resultCards && (
          <div className="wf-results">
            {d.resultCards.map((n) => (
              <div key={n.label} className={`wf-result wf-result--${n.tone ?? 'neutral'}`}>
                <span className="wf-result__icon"><Icon name={n.icon} size={16} /></span>
                <div>
                  <span className="wf-result__label">
                    {n.label}
                    {n.badge && <em className="wf-datanode__badge">{n.badge}</em>}
                  </span>
                  <small>{n.sublabel}</small>
                </div>
              </div>
            ))}
          </div>
        )}

        {d.banner && mode !== 'preview' && (
          <div className="wf-banner">
            <span className="wf-check" aria-hidden="true"><Icon name="check" size={16} /></span>
            <strong>{d.banner}</strong>
          </div>
        )}

        <section className="wf-tasks" id={tasksId} aria-live="polite" aria-label="Was das System gerade tut">
          <header className="wf-tasks__head">
            <h3>Was das System gerade tut</h3>
            {filterLabel && (
              <span className="wf-tasks__filter">
                <span className="wf-tasks__who">{filterLabel}</span>
                <button type="button" className="wf-tasks__all" onClick={() => setFilterId(null)}>
                  Alle anzeigen
                </button>
              </span>
            )}
          </header>
          <ul className="wf-tasks__list">
            {visible.map(({ t, state: st }) => (
              <li key={`${t.agent}-${t.text}`} className={`wf-task wf-task--${st}`}>
                <span className="wf-task__mark">
                  {st === 'done' && <Icon name="check" size={13} />}
                  <span className="sr-only">{st === 'done' ? 'erledigt: ' : st === 'running' ? 'läuft: ' : 'offen: '}</span>
                </span>
                <span className="wf-task__text">
                  {t.text}
                  {t.bold && <> <strong>{t.bold}</strong></>}
                </span>
                {t.tag && <em className={`wf-tag wf-tag--${t.tagTone ?? 'info'}`}>{t.tag}</em>}
              </li>
            ))}
          </ul>
          {mode === 'done' && <p className="wf-tasks__note">Abgeschlossener Schritt – nur zur Ansicht.</p>}
          {mode === 'preview' && (
            <p className="wf-tasks__note">
              {notRequired
                ? 'Nicht benötigt – dieser Zweig wurde in diesem Run nicht durchlaufen.'
                : 'Vorschau – dieser Schritt wurde in diesem Run noch nicht erreicht.'}
            </p>
          )}
        </section>

        {d.showEventLog && mode !== 'preview' && (
          <section className="wf-tasks" aria-label="Ereignisprotokoll des Runs">
            <header className="wf-tasks__head">
              <h3>Ereignisprotokoll des Runs</h3>
            </header>
            <EventLog events={state.events} />
          </section>
        )}
      </div>
    </section>
  );
}
