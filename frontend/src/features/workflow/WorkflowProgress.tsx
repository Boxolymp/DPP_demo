import { useEffect, useRef } from 'react';
import { Icon, type IconName } from '../../components/ui/Icon';
import {
  progressAnnouncement,
  progressPercent,
  progressSteps,
  stageOf,
  stepStateText,
  type ProgressStep,
} from './graph';
import { PanelNo } from './IntroSlot';
import type { StageId, WorkflowDemoState } from './types';

/**
 * Fenster 1 – minimalistische Fortschrittsnavigation in fünf Kapiteln (Understand → Share).
 * Schritt 00 steht immer da; jedes Kapitel erscheint erst, wenn es inhaltlich startet, und
 * erhält beim Abschluss einen Haken. Zukünftige Kapitel belegen keinen Raum. Gesteuert wird ausschließlich über die Buttons oben rechts; ein
 * Klick auf eine Zeile wählt nur die Ansicht in Spalte 2 und 3.
 */

type Select = (id: StageId) => void;

function StepIcon({ icon }: { icon: IconName }) {
  // Schichten: Erfolgsfläche mit Haken (unten), darüber Arbeitsfläche mit Fach-Icon.
  // Beim Abschluss blendet die Arbeitsfläche aus und der Haken wird von links nach rechts
  // freigelegt – nur über opacity/transform, nur beim Statuswechsel (CSS-Transition).
  return (
    <span className="wf-ps__icon" aria-hidden="true">
      <span className="wf-ps__check">
        <Icon name="check" size={19} />
        <span className="wf-ps__wipe" />
      </span>
      <span className="wf-ps__work" />
      <span className="wf-ps__glyph"><Icon name={icon} size={19} /></span>
    </span>
  );
}

function StepRow({
  step,
  paused,
  awaitingInput,
  selected,
  onSelect,
  runningStage,
}: {
  step: ProgressStep;
  paused: boolean;
  awaitingInput: boolean;
  selected: boolean;
  onSelect: Select;
  runningStage: StageId | null;
}) {
  const state = stepStateText(step, paused, awaitingInput);
  const active = step.status === 'active';
  return (
    <li className={`wf-ps wf-ps--${step.status}${step.running ? ' is-running' : ''}`}>
      <button
        type="button"
        className={`wf-ps__row${selected ? ' is-selected' : ''}`}
        aria-current={active ? 'step' : undefined}
        aria-pressed={selected}
        aria-label={`Kapitel ${step.no} ${step.title}: ${step.subtitle} (${step.label}) – ${state}`}
        title={`${step.label} – Ansicht öffnen`}
        onClick={() => onSelect(stageOf(step, runningStage))}
      >
        <StepIcon icon={step.icon} />
        <span className="wf-ps__body">
          <span className="wf-ps__no">{step.no}</span>
          <span className="wf-ps__label">{step.title}</span>
          <span className="wf-ps__sub">{step.subtitle}</span>
          {active && <span className="wf-ps__state">{state}</span>}
        </span>
        <span className="wf-ps__chev"><Icon name="chevron" size={16} /></span>
      </button>
    </li>
  );
}

function EventRow({
  variant,
  no,
  label,
  sub,
  icon,
  selected,
  onSelect,
  stage,
}: {
  variant: 'start' | 'ready' | 'end';
  no?: string;
  label: string;
  sub?: string;
  icon: IconName;
  selected: boolean;
  onSelect: Select;
  stage: StageId;
}) {
  return (
    <li className={`wf-ps wf-ps--event wf-ps--${variant}`}>
      <button
        type="button"
        className={`wf-ps__row${selected ? ' is-selected' : ''}`}
        aria-pressed={selected}
        title="Ansicht öffnen"
        onClick={() => onSelect(stage)}
      >
        <span className="wf-ps__icon" aria-hidden="true">
          <span className="wf-ps__glyph"><Icon name={icon} size={19} /></span>
        </span>
        <span className="wf-ps__body">
          {no && <span className="wf-ps__no">{no}</span>}
          <span className="wf-ps__label">{label}</span>
          {sub && <span className="wf-ps__sub">{sub}</span>}
        </span>
        <span className="wf-ps__chev"><Icon name="chevron" size={16} /></span>
      </button>
    </li>
  );
}

export function WorkflowProgress({
  state,
  runningStage,
  paused,
  awaitingInput = false,
  dppSteps,
  onSelect,
}: {
  state: WorkflowDemoState;
  runningStage: StageId | null;
  paused: boolean;
  /** Die laufende Stufe hält an einer Aufgabe des Menschen. */
  awaitingInput?: boolean;
  /** „Neuen Produktpass anlegen“: neun Schritte des DPP-Pfads (statt fünf Kapitel), erscheinen beim Start. */
  dppSteps?: ProgressStep[];
  onSelect: Select;
}) {
  const sel = state.selectedStep;
  const steps = dppSteps ?? progressSteps(state, runningStage);
  const visible = steps.filter((s) => s.status !== 'pending');
  const started = state.activeStep !== 'start';
  const published = state.activeStep === 'published';
  const done = steps.filter((s) => s.status === 'completed').length;
  const percent = progressPercent(steps);
  const success = published && done === steps.length;

  // Neueste Zeile bei Überlauf sanft sichtbar machen – nur innerhalb der Spalte, ohne die Seite zu scrollen.
  const listRef = useRef<HTMLDivElement>(null);
  const rows = visible.length + (published ? 1 : 0);
  useEffect(() => {
    const box = listRef.current;
    const last = box?.querySelector<HTMLElement>('.wf-ps:last-child');
    if (!box || !last) return;
    const bottom = last.offsetTop + last.offsetHeight + 12;
    if (bottom <= box.scrollTop + box.clientHeight) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    box.scrollTo({ top: bottom - box.clientHeight, behavior: reduce ? 'auto' : 'smooth' });
  }, [rows]);

  return (
    <section className="wf-panel wf-panel--graph" aria-label="DPP-Workflowmanagement">
      <header className="wf-panel__head">
        <PanelNo no={1} />
        <h2>DPP – Workflowmanagement</h2>
      </header>

      <div className="wf-progress">
        <div className="wf-progress__meta">
          <span id="wf-progress-label">Fortschritt</span>
          <span className="wf-progress__count">
            {done} / {steps.length} abgeschlossen
          </span>
        </div>
        <div
          className={`wf-progress__track${success ? ' is-success' : ''}`}
          role="progressbar"
          aria-labelledby="wf-progress-label"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-valuetext={`${done} von ${steps.length} Schritten abgeschlossen`}
        >
          <span className="wf-progress__fill" style={{ transform: `scaleX(${percent / 100})` }} />
        </div>
      </div>

      <div className="wf-steps" ref={listRef}>
        <ol className={`wf-steps__list${dppSteps ? ' wf-steps__list--compact' : ''}`} aria-label="Kapitel des DPP-Prozesses">
          {/* Schritt 00 steht immer als Einstieg da; die Schritte danach erscheinen, sobald sie beginnen. */}
          <EventRow
            variant={started ? 'start' : 'ready'}
            no="00"
            stage="start"
            label={dppSteps ? 'Produktpass anlegen' : 'DPP-Pflicht prüfen'}
            sub={dppSteps ? 'Neuer Pass für ein Produkt aus dem PDM' : 'Braucht dieses Produkt einen Produktpass?'}
            icon={started ? 'circleCheck' : 'search'}
            selected={sel === 'start' && !dppSteps?.some((x) => x.status !== 'pending')}
            onSelect={onSelect}
          />
          {visible.map((s) => (
            <StepRow
              key={s.no}
              step={s}
              paused={paused}
              awaitingInput={awaitingInput}
              runningStage={runningStage}
              selected={(s.stages as readonly StageId[]).includes(sel)}
              onSelect={onSelect}
            />
          ))}
          {published && (
            <EventRow
              variant="end"
              stage="published"
              label={state.publishing.registry === 'simulated' ? 'Produktpass bereitgestellt (simuliert)' : 'Produktpass veröffentlicht'}
              icon="qr"
              selected={sel === 'published'}
              onSelect={onSelect}
            />
          )}
        </ol>
      </div>
      <p className="sr-only" aria-live="polite">
        {progressAnnouncement(steps, published, paused, awaitingInput)}
      </p>
    </section>
  );
}
