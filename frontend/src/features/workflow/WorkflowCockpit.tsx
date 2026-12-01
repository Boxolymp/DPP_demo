import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../components/ui/Icon';
import { DetailPanel } from './DetailPanel';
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
  const { state, advance, select, setMode, reset } = useWorkflow('happy');
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Fokus beim Eintritt auf die Cockpit-Überschrift (Spec §2.1).
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <div className="wf-cockpit">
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
            <span className="sr-only">Szenario wählen</span>
            <select
              value={state.scenario}
              onChange={(e) => reset(e.target.value as Scenario)}
            >
              {SCENARIOS.map((s) => (
                <option key={s.id} value={s.id}>
                  Szenario: {s.label}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="wf-btn wf-btn--ghost wf-btn--sm" onClick={() => reset()}>
            <Icon name="arrow" size={14} /> Neu starten
          </button>
        </div>
      </div>

      <div className="wf-grid">
        <WorkflowGraph state={state} onSelect={select} />
        <DetailPanel key={state.selectedStep} stage={state.selectedStep} state={state} />
        <ProductWorkspace
          stage={state.selectedStep}
          state={state}
          onAdvance={advance}
          onReset={() => reset()}
          onMode={setMode}
        />
      </div>
    </div>
  );
}
