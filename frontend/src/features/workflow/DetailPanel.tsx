import { useId, useState } from 'react';
import { Icon } from '../../components/ui/Icon';
import { AgentHub } from './AgentHub';
import { detailFor } from './fixtures';
import { EventLog } from './parts';
import type { StageView } from './presentation';
import { TaskList } from './TaskList';
import { usedSources, workingAgent } from './tasks';
import type { StageId, WorkflowDemoState } from './types';
import { PanelNo } from './IntroSlot';

/**
 * Mittelpanel. Wird je Run und Stage neu gemountet (key im Cockpit). Der
 * Fortschritt kommt ausschließlich aus der Präsentationssteuerung (`view`);
 * ein Klick auf einen Agenten filtert nur die Ansicht.
 */
export function DetailPanel({ stage, run, view }: { stage: StageId; run: WorkflowDemoState; view: StageView }) {
  const d = detailFor(run, stage);
  const { mode, states } = view;
  const notRequired = stage !== 'start' && stage !== 'published' && run.status[stage] === 'notRequired';
  const [filterId, setFilterId] = useState<string | null>(null);
  const tasksId = useId();

  const working = states.some((s) => s !== 'open');
  const highlightId = filterId ?? workingAgent(d.tasks, states) ?? '';
  const used = usedSources(d.tasks, states, filterId);
  const filterLabel = d.workers.find((w) => w.id === filterId)?.label;
  const hasDetails = d.tasks.some((t) => t.id);

  return (
    <section className="wf-panel wf-panel--detail" aria-label={d.title}>
      <header className="wf-panel__head">
        <PanelNo no={2} />
        <span className={`wf-panel__dot wf-panel__dot--${d.headTone}`} aria-hidden="true" />
        <h2>{d.title}</h2>
        <span className="wf-panel__context">arbeitet im Auftrag des DPP-Prozesses</span>
      </header>

      <div className="wf-detail">
        <AgentHub
          detail={d}
          highlightId={highlightId}
          filterId={filterId}
          used={used}
          working={working}
          finished={mode === 'done'}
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

        {d.banner && mode === 'done' && (
          <div className="wf-banner">
            <span className="wf-check" aria-hidden="true"><Icon name="check" size={16} /></span>
            <strong>{d.banner}</strong>
          </div>
        )}

        <section className={`wf-tasks wf-tasks--${mode}`} id={tasksId} aria-label="Was das System gerade tut">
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
          <TaskList tasks={d.tasks} run={run} view={view} filterId={filterId} />
          {mode === 'done' && (
            <p className="wf-tasks__note">
              Abgeschlossener Schritt – nur zur Ansicht.{hasDetails ? ' Befunde lassen sich über „Details“ erneut öffnen.' : ''}
            </p>
          )}
          {states.includes('input') && (
            <p className="wf-tasks__note wf-tasks__note--input">
              Wartet auf Sie – bitte rechts unter „Ihre Aufgabe“ prüfen und bestätigen.
            </p>
          )}
          {mode === 'ready' && (
            <p className="wf-tasks__note">
              {stage === 'start'
                ? run.scenario === 'newPassport'
                  ? 'Bereit – „Produktpass anlegen“ oben rechts startet den Ablauf mit der Wahl von Template und Produkt.'
                  : 'Bereit – „Workflow starten“ oben rechts startet die erste Stufe.'
                : 'Bereit – „Nächster Schritt“ oben rechts startet diese Stufe.'}
            </p>
          )}
          {mode === 'preview' && (
            <p className="wf-tasks__note">
              {notRequired
                ? 'Nicht benötigt – dieser Zweig wurde in diesem Run nicht durchlaufen.'
                : 'Vorschau – dieser Schritt wurde in diesem Run noch nicht erreicht.'}
            </p>
          )}
        </section>

        {d.showEventLog && mode === 'done' && (
          <section className="wf-tasks" aria-label="Ereignisprotokoll des Runs">
            <header className="wf-tasks__head">
              <h3>Ereignisprotokoll des Runs</h3>
            </header>
            <EventLog events={run.events} />
          </section>
        )}
      </div>
    </section>
  );
}
