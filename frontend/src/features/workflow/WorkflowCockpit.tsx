import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../components/ui/Icon';
import { DetailPanel } from './DetailPanel';
import { controlView, stageView } from './presentation';
import { ProductWorkspace } from './ProductWorkspace';
import { WorkflowGraph } from './WorkflowGraph';
import { useWorkflow } from './useWorkflow';
import type { Scenario } from './types';

const SCENARIOS: { id: Scenario; label: string }[] = [
  { id: 'happy', label: 'Happy Path' },
  { id: 'missingData', label: 'Fehlende Daten' },
  { id: 'conflict', label: 'Fachlicher Konflikt' },
];

export function WorkflowCockpit() {
  const { state, control, togglePause, select, setMode, reset } = useWorkflow('happy');
  const { run, show } = state;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const ctl = controlView(state);
  const view = stageView(state, run.selectedStep);
  const runningStage = show.phase === 'running' ? show.stage : null;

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
          <span className="wf-demo-badge">
            <Icon name="info" size={13} /> Demo · Beispieldaten
          </span>
          <label className="wf-scenario">
            <span className="sr-only">Szenario wählen (setzt den Demo-Run zurück)</span>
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
            aria-label={show.paused ? 'Demo fortsetzen' : 'Demo pausieren'}
            title={show.paused ? 'Demo fortsetzen' : 'Demo pausieren'}
          >
            <Icon name={show.paused ? 'playSolid' : 'pause'} size={18} />
          </button>
        </div>
      </div>

      <div className="wf-grid">
        <WorkflowGraph state={run} runningStage={runningStage} onSelect={select} />
        <DetailPanel key={`${run.runId}-${run.selectedStep}`} stage={run.selectedStep} run={run} view={view} />
        <ProductWorkspace stage={run.selectedStep} run={run} view={view} onMode={setMode} />
      </div>
    </div>
  );
}
