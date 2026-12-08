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
import { statusDimensions } from './dppPath';
import { Chip } from './ResultColumn';
import type { PublishingMode } from './types';
import { UserTaskCard, type ConfirmTask, type DecideTask } from './UserTaskCard';

/** Was in 01 von „Neuen Produktpass anlegen“ zu tun ist (vor dem Start sichtbar). */
const SETUP_TODO = [
  ['Ausgangsbasis wählen', 'Template, von Grund auf oder aus einem bestehenden DPP'],
  ['Name, Zweck und Module festlegen', 'freiwillige Module sind standardmäßig nicht öffentlich'],
] as const;

/**
 * Mittelpanel. Wird je Run und Stage neu gemountet (key im Cockpit). Der
 * Fortschritt kommt ausschließlich aus der Präsentationssteuerung (`view`);
 * ein Klick auf einen Agenten filtert nur die Ansicht.
 *
 * Im Szenario „Neuen Produktpass anlegen“ zeigt die Mitte den aktuellen Schritt: Status,
 * was zu tun ist (dort wird gehandelt) und die Teilprüfungen des Systems – keine Agenten-Grafik.
 */
export function DetailPanel({
  stage,
  run,
  view,
  onConfirm,
  onDecide,
  modeOpen = false,
  onMode,
}: {
  stage: StageId;
  run: WorkflowDemoState;
  view: StageView;
  /** Aufgabe des Menschen bestätigen (Szenario „Neuen Produktpass anlegen“). */
  onConfirm: ConfirmTask;
  onDecide?: DecideTask;
  modeOpen?: boolean;
  onMode?: (m: PublishingMode) => void;
}) {
  const d = detailFor(run, stage);
  const decide = run.scenario === 'newPassport';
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
        <span className="wf-panel__context">{decide ? 'Ihre Entscheidungen' : 'arbeitet im Auftrag des DPP-Prozesses'}</span>
      </header>

      <div className="wf-detail">
        {decide && (
          <ul className="wf-status" aria-label="Status des Produktpasses">
            {statusDimensions(run).map((dim) => (
              <li key={dim.label}>
                <span>{dim.label}</span>
                <Chip tone={dim.tone}>{dim.value}</Chip>
              </li>
            ))}
          </ul>
        )}
        {decide ? (
          stage === 'start' && mode === 'ready' ? (
            <section className="wf-todo" aria-labelledby={`${tasksId}-todo`}>
              <h3 id={`${tasksId}-todo`}>Was ist zu tun?</h3>
              <ol>
                {SETUP_TODO.map(([title, sub]) => (
                  <li key={title}>
                    <strong>{title}</strong>
                    <small>{sub}</small>
                  </li>
                ))}
              </ol>
              <p className="wf-tasks__note">„Produktpass anlegen“ oben rechts startet – die Auswahl treffen Sie dann hier. Das Produkt wählen Sie im nächsten Schritt.</p>
            </section>
          ) : (
            <div className="wf-act">
              <UserTaskCard stage={stage} run={run} view={view} onConfirm={onConfirm} onDecide={onDecide} modeOpen={modeOpen} onMode={onMode} />
            </div>
          )
        ) : (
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
        )}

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

        <section className={`wf-tasks wf-tasks--${mode}`} id={tasksId} aria-label={decide ? 'Prüfungen des Systems' : 'Was das System gerade tut'}>
          <header className="wf-tasks__head">
            <h3>{decide ? 'Prüfungen des Systems in diesem Schritt' : 'Was das System gerade tut'}</h3>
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
          {states.includes('input') && !decide && (
            <p className="wf-tasks__note wf-tasks__note--input">
              Wartet auf Sie – bitte rechts unter „Ihre Aufgabe“ prüfen und bestätigen.
            </p>
          )}
          {mode === 'ready' && !decide && (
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
