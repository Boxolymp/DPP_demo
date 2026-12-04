import type { ReactNode } from 'react';
import { Icon, type IconName } from '../../components/ui/Icon';
import { flowState, STEP_BY_ID, type StepMeta } from './graph';
import type { StageId, StepStatus, WorkflowDemoState } from './types';
import { PanelNo } from './IntroSlot';

/**
 * Fenster 1 – unveränderlicher Workflow (Spec §4), Geometrie nach
 * references/00-workflow.png und 08-completed.png: durchgehende Linie mit
 * Punkt-Anschlüssen; durchlaufene Abschnitte durchgezogen und je Phase farbig
 * (violett → blau → grün), offene grau gepunktet. Gateways liegen auf der
 * Linie, Ausnahmezweige rechts daneben. Rücksprünge (gestrichelt) und
 * Warte-/Entscheidungszustand erscheinen nur, wenn der Zweig genommen wurde.
 */

type Phase = 'a' | 'b' | 'c';
type Select = (id: StageId) => void;

const STATUS_TEXT: Record<StepStatus, string> = {
  pending: 'ausstehend',
  active: 'aktiv',
  waiting: 'wartet',
  completed: 'abgeschlossen',
  notRequired: 'nicht benötigt',
  failed: 'fehlgeschlagen',
};

function CheckBadge() {
  return (
    <span className="wf-check" aria-hidden="true">
      <Icon name="check" size={14} />
    </span>
  );
}

function StepCard({
  step,
  status,
  running,
  selected,
  onSelect,
}: {
  step: StepMeta;
  status: StepStatus;
  /** Die Stufe wird gerade präsentiert (To-dos laufen). */
  running: boolean;
  selected: boolean;
  onSelect: Select;
}) {
  const done = status === 'completed';
  const showState = status === 'notRequired' || status === 'waiting' || status === 'failed';
  const stateText = running ? 'läuft' : status === 'active' ? 'bereit' : STATUS_TEXT[status];
  return (
    <button
      type="button"
      className={`wf-node wf-node--${status} wf-tone--${step.tone}${running ? ' is-running' : ''}${selected ? ' is-selected' : ''}`}
      aria-current={status === 'active' ? 'step' : undefined}
      aria-pressed={selected}
      aria-label={`${step.id} ${step.title} – ${stateText}`}
      onClick={() => onSelect(step.id)}
    >
      <span className="wf-node__icon"><Icon name={step.icon} size={20} /></span>
      <span className="wf-node__body">
        <span className="wf-node__role">{step.roleLabel}</span>
        <span className="wf-node__title">{step.title}</span>
        {showState && <span className="wf-node__state">{STATUS_TEXT[status]}</span>}
      </span>
      <span className="wf-node__marker">
        {done ? <CheckBadge /> : <span className="wf-node__idx">{step.id}</span>}
      </span>
    </button>
  );
}

function EventNode({
  stage,
  label,
  icon,
  variant,
  state,
  selected,
  onSelect,
  check,
}: {
  stage: StageId;
  label: string;
  icon: IconName;
  variant: 'start' | 'end';
  state: 'pending' | 'active' | 'completed';
  selected: boolean;
  onSelect: Select;
  check: boolean;
}) {
  const stateText = state === 'completed' ? 'abgeschlossen' : state === 'active' ? 'aktiv' : 'ausstehend';
  return (
    <button
      type="button"
      className={`wf-event wf-event--${variant} wf-event--${state}${selected ? ' is-selected' : ''}`}
      aria-pressed={selected}
      aria-label={`${label} – ${stateText}`}
      onClick={() => onSelect(stage)}
    >
      <span className="wf-event__icon"><Icon name={icon} size={18} /></span>
      <span className="wf-event__body"><strong>{label}</strong></span>
      {check && <span className="wf-node__marker"><CheckBadge /></span>}
    </button>
  );
}

/** Senkrechter Verbindungsabschnitt mit Punkt-Anschlüssen oben und unten. */
function Conn({ phase, done, ja }: { phase: Phase; done: boolean; ja?: boolean }) {
  return (
    <div className={`wf-conn wf-ph-${phase}${done ? ' is-done' : ''}`} aria-hidden="true">
      <span className="wf-line" />
      <i className="wf-dot wf-dot--top" />
      <i className="wf-dot wf-dot--bottom" />
      {ja && <span className="wf-pill wf-pill--ja">ja</span>}
    </div>
  );
}

/** Hauptknoten; optional mit gestricheltem Rücksprung vom Ausnahmezweig darunter. */
function Item({ loop, children }: { loop?: 'pink' | 'orange'; children: ReactNode }) {
  return (
    <div className="wf-item">
      {children}
      {loop && <span className={`wf-loop wf-loop--${loop}`} aria-hidden="true" />}
    </div>
  );
}

function GatewayRow({
  question,
  icon,
  tone,
  noTone,
  inPhase,
  outPhase,
  inDone,
  outDone,
  noDone,
  children,
}: {
  question: string;
  icon: IconName;
  tone: 'violet' | 'teal';
  noTone: 'pink' | 'orange';
  inPhase: Phase;
  outPhase: Phase;
  inDone: boolean;
  outDone: boolean;
  noDone: boolean;
  children: ReactNode;
}) {
  return (
    <div className="wf-gwrow">
      <div className={`wf-gw wf-gw--${tone}`}>
        <span className={`wf-gw__seg wf-gw__seg--in wf-ph-${inPhase}${inDone ? ' is-done' : ''}`} aria-hidden="true">
          <span className="wf-line" />
        </span>
        <span className={`wf-gw__seg wf-gw__seg--out wf-ph-${outPhase}${outDone ? ' is-done' : ''}`} aria-hidden="true">
          <span className="wf-line" />
        </span>
        <span className="wf-gw__q">{question}</span>
        <span className={`wf-gw__dia${inDone ? ' is-reached' : ''}`} aria-hidden="true">
          <span className="wf-gw__sq" />
          <span className="wf-gw__glyph"><Icon name={icon} size={17} /></span>
          <i className="wf-dot wf-dot--top" />
          <i className="wf-dot wf-dot--bottom" />
          <i className="wf-dot wf-dot--right" />
        </span>
        <span className={`wf-gw__no wf-gw__no--${noTone}${noDone ? ' is-done' : ''}`} aria-hidden="true">
          <span className={`wf-pill wf-pill--${noTone}`}>nein</span>
        </span>
      </div>
      <div className={`wf-gwrow__branch wf-gw__no--${noTone}${noDone ? ' is-done' : ''}`}>
        <i className="wf-dot wf-dot--left" aria-hidden="true" />
        {children}
      </div>
    </div>
  );
}

/** Warte- bzw. Entscheidungszustand unter dem Ausnahmezweig (nur wenn genommen). */
function BranchState({ status, tone, waitIcon, waitLabel, doneLabel }: {
  status: StepStatus;
  tone: 'pink' | 'orange';
  waitIcon: IconName;
  waitLabel: string;
  doneLabel: string;
}) {
  if (status !== 'active' && status !== 'waiting' && status !== 'completed') return null;
  const done = status === 'completed';
  return (
    <div className={`wf-bstate wf-bstate--${done ? 'done' : tone}`}>
      <span className="wf-bstate__line" aria-hidden="true" />
      <span className="wf-bstate__dot" aria-hidden="true"><Icon name={done ? 'check' : waitIcon} size={14} /></span>
      <span className="wf-bstate__label">{done ? doneLabel : waitLabel}</span>
    </div>
  );
}

export function WorkflowGraph({
  state,
  runningStage,
  onSelect,
}: {
  state: WorkflowDemoState;
  runningStage: StageId | null;
  onSelect: Select;
}) {
  const sel = state.selectedStep;
  const st = state.status;
  const f = flowState(state);
  const card = (id: '01' | '02' | '03' | '04' | '05' | '06' | '07') => (
    <StepCard step={STEP_BY_ID[id]} status={st[id]} running={runningStage === id} selected={sel === id} onSelect={onSelect} />
  );

  return (
    <section className="wf-panel wf-panel--graph" aria-label="DPP-Workflowmanagement">
      <header className="wf-panel__head">
        <PanelNo no={1} />
        <h2>DPP – Workflowmanagement</h2>
      </header>
      <div className="wf-graph">
        <div className="wf-flow">
          <EventNode
            stage="start"
            variant="start"
            label="DPP-Prozess ausgelöst"
            icon="doc"
            state={state.activeStep === 'start' ? 'active' : 'completed'}
            check={state.activeStep !== 'start'}
            selected={sel === 'start'}
            onSelect={onSelect}
          />
          <Conn phase="a" done={f.toS01} />
          <Item>{card('01')}</Item>
          <Conn phase="a" done={f.toS02} />
          <Item loop={f.loop03 ? 'pink' : undefined}>{card('02')}</Item>
          <Conn phase="a" done={f.toGw1} />
          <GatewayRow
            question="vollständig?"
            icon="clipboard"
            tone="violet"
            noTone="pink"
            inPhase="a"
            outPhase="b"
            inDone={f.toGw1}
            outDone={f.gw1Yes}
            noDone={f.gw1No}
          >
            {card('03')}
            <BranchState status={st['03']} tone="pink" waitIcon="mail" waitLabel="Wartet auf Daten" doneLabel="Daten eingegangen" />
          </GatewayRow>
          <Conn phase="b" done={f.gw1Yes} ja />
          <Item loop={f.loop05 ? 'orange' : undefined}>{card('04')}</Item>
          <Conn phase="b" done={f.toGw2} />
          <GatewayRow
            question="eindeutig?"
            icon="scale"
            tone="teal"
            noTone="orange"
            inPhase="b"
            outPhase="c"
            inDone={f.toGw2}
            outDone={f.gw2Yes}
            noDone={f.gw2No}
          >
            {card('05')}
            <BranchState status={st['05']} tone="orange" waitIcon="pen" waitLabel="Entscheidung ausstehend" doneLabel="Entscheidung dokumentiert" />
          </GatewayRow>
          <Conn phase="c" done={f.gw2Yes} ja />
          <Item>{card('06')}</Item>
          <Conn phase="c" done={f.toS07} />
          <Item>{card('07')}</Item>
          <Conn phase="c" done={f.toEnd} />
          <EventNode
            stage="published"
            variant="end"
            label="Produktpass veröffentlicht"
            icon="check"
            state={f.toEnd ? 'completed' : 'pending'}
            check={false}
            selected={sel === 'published'}
            onSelect={onSelect}
          />
        </div>
      </div>
    </section>
  );
}
