import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../components/ui/Icon';
import { DetailPanel } from './DetailPanel';
import { IntroSlot } from './IntroSlot';
import { dppSteps } from './dppProgress';
import { controlView, introProgress, openTask, stageView } from './presentation';
import { ProductWorkspace } from './ProductWorkspace';
import { WorkflowProgress } from './WorkflowProgress';
import { useWorkflow } from './useWorkflow';
import type { Scenario, StageId } from './types';

const SCENARIOS: { id: Scenario; label: string }[] = [
  { id: 'happy', label: 'DPP Readiness' },
  { id: 'newPassport', label: 'Neuen Produktpass anlegen' },
];

export function WorkflowCockpit() {
  const { state, control, togglePause, skip, select, setMode, reset, confirm, decide } = useWorkflow('happy');
  const { run, show } = state;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const ctl = controlView(state);
  const view = stageView(state, run.selectedStep);
  // Bereitstellungsoption ist nur wählbar, solange Share (Stufe 07) bereit, aber nicht gestartet ist.
  // Beim neuen Pass zusätzlich, solange die Veröffentlichung (08) noch nicht gestartet ist.
  const modeOpen = stageView(state, '07').mode === 'ready' || openTask(state)?.userTask === 'publish';
  const dpp = run.scenario === 'newPassport' ? dppSteps(state) : undefined;
  // Eine Stufe, die auf eine Aufgabe des Menschen wartet, gilt in der Fortschrittsliste als laufend.
  const awaitingInput = show.phase === 'awaiting_input';
  const runningStage = show.phase === 'running' || awaitingInput ? show.stage : null;

  // Einführung nur beim ersten Durchlauf je Seitenbesuch: Agenten- und Ergebnis-Spalte öffnen
  // erst, wenn dort tatsächlich etwas passiert, und bleiben danach offen (auch nach Reset/Szenario).
  const [intro, setIntro] = useState({ agents: false, results: false });
  const progress = introProgress(state);
  if ((progress.agents && !intro.agents) || (progress.results && !intro.results)) {
    setIntro({ agents: intro.agents || progress.agents, results: intro.results || progress.results });
  }
  // Wer vorab einen Schritt anklickt, will ihn sehen: dann sofort alles öffnen (kein toter Klick).
  const selectStep = useCallback(
    (stage: StageId) => {
      setIntro({ agents: true, results: true });
      select(stage);
    },
    [select],
  );

  // Fokus beim Eintritt auf die Cockpit-Überschrift (Spec §2.1).
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <div className={`wf-cockpit${show.paused ? ' is-paused' : ''}`}>
      <div className="wf-cockpit__bar">
        <Link to="/" className="wf-back">
          <Icon name="arrow" size={16} /> Zurück zum Showroom
        </Link>
        <h1 ref={headingRef} tabIndex={-1} className="wf-cockpit__title">
          DPP-Workflow – Von Produktdaten zum Produktpass
        </h1>
        <div className="wf-cockpit__controls">
          <label className="wf-scenario">
            <span className="sr-only">Szenario wählen (setzt den Ablauf zurück)</span>
            <select value={run.scenario} onChange={(e) => reset(e.target.value as Scenario)}>
              {SCENARIOS.map((s) => (
                <option key={s.id} value={s.id}>
                  Szenario: {s.label}
                </option>
              ))}
            </select>
          </label>
          {/* Zentraler Workflow-Button: startet genau eine Stufe, nie automatisch die nächste. */}
          <button
            type="button"
            className={`wf-btn wf-btn--primary wf-control wf-control--${ctl.kind}`}
            onClick={control}
            disabled={ctl.disabled}
            aria-busy={ctl.kind === 'busy'}
          >
            {ctl.kind === 'start' && <Icon name="play" size={18} />}
            {ctl.kind === 'busy' && <span className="wf-control__pulse" aria-hidden="true" />}
            {ctl.kind === 'input' && <Icon name="user" size={17} />}
            {ctl.label}
            {ctl.kind === 'next' && <Icon name="arrow" size={17} />}
            {ctl.kind === 'done' && <Icon name="check" size={17} />}
          </button>
          {/* Pause/Fortsetzen der laufenden Stufe; nur aktiv, solange eine Stufe läuft. */}
          <button
            type="button"
            className={`wf-pause${show.paused ? ' is-paused' : ''}`}
            onClick={togglePause}
            disabled={show.phase !== 'running'}
            aria-label={show.paused ? 'Workflow fortsetzen' : 'Workflow pausieren'}
            title={show.paused ? 'Workflow fortsetzen' : 'Workflow pausieren'}
          >
            <Icon name={show.paused ? 'playSolid' : 'pause'} size={18} />
          </button>
          {/* Überspringen: alle Schritte sofort abschließen, danach Ergebnisse je Schritt links in der Fortschrittsliste anklicken. */}
          <button
            type="button"
            className="wf-skip"
            onClick={skip}
            disabled={show.phase === 'completed'}
            aria-label="Workflow überspringen"
            title="Workflow überspringen – alle Schritte sofort abschließen und Ergebnisse je Schritt anzeigen"
          >
            <Icon name="skip" size={18} />
          </button>
        </div>
      </div>

      <div className="wf-grid">
        <WorkflowProgress state={run} runningStage={runningStage} paused={show.paused} awaitingInput={awaitingInput} dppSteps={dpp} onSelect={selectStep} />
        <div className={`wf-slot${intro.agents ? ' is-shown' : ''}`}>
          {intro.agents ? (
            <DetailPanel key={`${run.runId}-${run.selectedStep}`} stage={run.selectedStep}
              run={run}
              view={view}
              onConfirm={confirm}
              onDecide={decide}
              modeOpen={modeOpen}
              onMode={setMode}
            />
          ) : (
            <IntroSlot no={2} icon="robot" title="Agenten bei der Arbeit">
              {run.scenario === 'newPassport'
                ? 'Hier bereiten die Agenten jeden Schritt vor; an den markierten Stellen prüfen und bestätigen Sie selbst – Start über „Produktpass anlegen“ oben rechts.'
                : 'Hier arbeiten die Agenten Schritt für Schritt, sobald der Workflow startet – Start über „Workflow starten“ oben rechts.'}
            </IntroSlot>
          )}
        </div>
        <div className={`wf-slot${intro.results ? ' is-shown' : ''}`}>
          {intro.results ? (
            <ProductWorkspace stage={run.selectedStep} run={run} view={view} modeOpen={modeOpen && run.scenario !== 'newPassport'} onMode={setMode} />
          ) : (
            <IntroSlot no={3} icon="clipboard" title="Ergebnisse">
              Hier erscheinen die Ergebnisse, sobald die ersten vorliegen.
            </IntroSlot>
          )}
        </div>
      </div>
    </div>
  );
}
