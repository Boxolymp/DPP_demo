import { initWorkflow, workflowReducer } from './controller';
import { STEP_DETAIL } from './fixtures';
import { stageReached } from './graph';
import { integrationViewsFor } from './integration/mock';
import { REG_TODO_VIEWS } from './regulatory/mock';
import type { TodoView } from './regulatory/view';
import type { TaskState } from './tasks';
import { TIMING, todoDuration } from './timing';
import type { AgentTask, PublishingMode, Scenario, StageId, WorkflowDemoState } from './types';

/**
 * Präsentationssteuerung des moderierten Workflows. Getrennt von der
 * fachlichen Prozesslogik (controller.ts) und der Taktung (timing.ts):
 *
 * - Ein Klick auf den zentralen Button startet genau eine Stufe.
 * - Ihre To-dos laufen nacheinander durch; höchstens eines ist aktiv.
 * - Nach dem letzten To-do schaltet der fachliche Controller weiter, und die
 *   Steuerung wartet ohne Zeitlimit auf den nächsten Klick.
 *
 * Jeder Takt ist ein `tick` mit `runId` und `seq`; veraltete Takte (nach
 * Reset, Szenariowechsel oder doppelt geplant) werden ignoriert.
 */

export type ShowPhase = 'idle' | 'running' | 'awaiting_next' | 'completed';
export type Beat = 'enter' | 'todo' | 'gap' | 'exit';

export interface Presentation {
  phase: ShowPhase;
  /** Präsentierte bzw. zuletzt präsentierte Stufe. */
  stage: StageId | null;
  /** Index des aktiven To-dos. */
  todo: number;
  /** Bereits eingeblendete Befunde des aktiven To-dos. */
  revealed: number;
  beat: Beat;
  seq: number;
  /** Laufende Stufe angehalten: kein Takt, Animationen eingefroren. */
  paused: boolean;
}

export interface CockpitState {
  run: WorkflowDemoState;
  show: Presentation;
}

export type CockpitAction =
  | { type: 'control' }
  | { type: 'tick'; runId: string; seq: number }
  | { type: 'togglePause' }
  | { type: 'skip' }
  | { type: 'reset'; scenario?: Scenario }
  | { type: 'select'; stage: StageId }
  | { type: 'setMode'; mode: PublishingMode };

const ADVANCE = { type: 'advance' } as const;

export function initCockpit(scenario: Scenario = 'happy'): CockpitState {
  return {
    run: initWorkflow(scenario),
    show: { phase: 'idle', stage: null, todo: 0, revealed: 0, beat: 'enter', seq: 0, paused: false },
  };
}

/** Detailbefunde eines To-dos (Stufe 01: R01–R09, Stufe 02: D01–D12 abhängig vom Datenstand des Runs). */
export function todoDetails(task: AgentTask, run: WorkflowDemoState): TodoView | undefined {
  if (!task.id) return undefined;
  return REG_TODO_VIEWS[task.id] ?? integrationViewsFor(run)[task.id];
}

interface PlanItem {
  duration: number;
  findings: number;
}

export function stagePlan(stage: StageId, run: WorkflowDemoState): PlanItem[] {
  return STEP_DETAIL[stage].tasks.map((t) => ({
    duration: todoDuration(t.duration),
    findings: todoDetails(t, run)?.findings.length ?? 0,
  }));
}

/** Gesamtdauer einer Stufe inkl. Einstieg, Übergängen und Abschluss (ms). */
export function stageDuration(stage: StageId, run: WorkflowDemoState): number {
  const plan = stagePlan(stage, run);
  return (
    TIMING.stageEnter +
    plan.reduce((sum, p) => sum + p.duration, 0) +
    Math.max(0, plan.length - 1) * TIMING.todoTransition +
    TIMING.stageComplete
  );
}

/**
 * Volle Dauer des aktuellen Takts; null = kein Timer (Leerlauf, wartet auf
 * Klick, abgeschlossen). Eine Pause hält den Takt an, ändert aber nicht seine
 * Dauer – die Restzeit führt useWorkflow.
 */
export function delayOf({ show, run }: CockpitState): number | null {
  if (show.phase !== 'running' || !show.stage) return null;
  switch (show.beat) {
    case 'enter':
      return TIMING.stageEnter;
    case 'gap':
      return TIMING.todoTransition;
    case 'exit':
      return TIMING.stageComplete;
    case 'todo': {
      // Die Dauer verteilt sich gleichmäßig auf die Befunde und den Abschluss.
      const item = stagePlan(show.stage, run)[show.todo];
      return Math.round(item.duration / (item.findings + 1));
    }
  }
}

function start(s: CockpitState): CockpitState {
  if (s.show.phase === 'running' || s.show.phase === 'completed') return s;
  let run = s.run;
  if (run.activeStep === 'start') run = workflowReducer(run, ADVANCE); // DPP-Prozess auslösen → Stufe 01
  if (run.activeStep === 'published') return s;
  const stage = run.activeStep;
  return {
    run: { ...run, selectedStep: stage },
    show: { phase: 'running', stage, todo: 0, revealed: 0, beat: 'enter', seq: s.show.seq + 1, paused: false },
  };
}

function tick(s: CockpitState): CockpitState {
  const { show } = s;
  const stage = show.stage as StageId;
  const plan = stagePlan(stage, s.run);
  const seq = show.seq + 1;
  switch (show.beat) {
    case 'enter':
      return { ...s, show: { ...show, seq, beat: plan.length > 0 ? 'todo' : 'exit', todo: 0, revealed: 0 } };
    case 'todo': {
      if (show.revealed < plan[show.todo].findings) return { ...s, show: { ...show, seq, revealed: show.revealed + 1 } };
      return { ...s, show: { ...show, seq, beat: show.todo < plan.length - 1 ? 'gap' : 'exit' } };
    }
    case 'gap':
      return { ...s, show: { ...show, seq, beat: 'todo', todo: show.todo + 1, revealed: 0 } };
    case 'exit': {
      // Fachlicher Abschluss der Stufe; die Ansicht bleibt beim Betrachteten
      // (nach der letzten Stufe: finale DPP-Ansicht).
      const viewed = s.run.selectedStep;
      const run = workflowReducer(s.run, ADVANCE);
      const completed = run.activeStep === 'published';
      return {
        run: { ...run, selectedStep: completed && viewed === stage ? 'published' : viewed },
        show: { ...show, seq, phase: completed ? 'completed' : 'awaiting_next', paused: false },
      };
    }
  }
}

/**
 * Überspringt die moderierte Demo: spielt alle verbleibenden Stufen des Szenarios ohne
 * Wartezeit durch (gleiche fachliche Logik und Reihenfolge wie im Ablauf) und zeigt danach
 * Schritt 01, damit sich Ablauf und Ergebnisse Schritt für Schritt durchklicken lassen.
 */
function skip(s: CockpitState): CockpitState {
  let cur: CockpitState = { ...s, show: { ...s.show, paused: false } };
  for (let guard = 0; guard < 5000 && cur.show.phase !== 'completed'; guard++) {
    const next = cur.show.phase === 'running' ? tick(cur) : start(cur);
    if (next === cur) break;
    cur = next;
  }
  return { ...cur, run: { ...cur.run, selectedStep: '01' } };
}

export function cockpitReducer(s: CockpitState, action: CockpitAction): CockpitState {
  switch (action.type) {
    case 'control':
      return start(s);
    case 'tick':
      if (s.show.phase !== 'running' || s.show.paused || action.runId !== s.run.runId || action.seq !== s.show.seq) return s;
      return tick(s);
    case 'skip':
      return s.show.phase === 'completed' ? s : skip(s);
    case 'togglePause':
      // Nur eine laufende Stufe lässt sich anhalten; die Position (To-do, Befund) bleibt erhalten.
      if (s.show.phase !== 'running') return s;
      return { ...s, show: { ...s.show, paused: !s.show.paused } };
    case 'reset':
      return initCockpit(action.scenario ?? s.run.scenario);
    case 'select': {
      const run = workflowReducer(s.run, action);
      return run === s.run ? s : { ...s, run };
    }
    case 'setMode':
      // Bereitstellungsoption nur vor dem Start von Stufe 07 wählbar.
      if (s.run.activeStep !== '07' || s.show.phase === 'running') return s;
      return { ...s, run: workflowReducer(s.run, action) };
    default:
      return s;
  }
}

/* --- Ableitungen für die Darstellung ------------------------------------ */

/** live = läuft, ready = nächste Stufe (wartet auf Klick), done = durchlaufen, preview = nicht erreicht. */
export type ViewMode = 'live' | 'ready' | 'done' | 'preview';

export interface StageView {
  mode: ViewMode;
  states: TaskState[];
  /** Index des laufenden To-dos, sonst -1. */
  running: number;
  revealed: number;
  /** Präsentationsdauer und bereits verstrichener Anteil des laufenden To-dos (ms). */
  runningMs: number;
  elapsedMs: number;
}

export function stageView(s: CockpitState, stage: StageId): StageView {
  const tasks = STEP_DETAIL[stage].tasks;
  const { show, run } = s;
  const all = (st: TaskState) => tasks.map(() => st);
  const base = { running: -1, revealed: 0, runningMs: 0, elapsedMs: 0 };
  if (show.phase === 'running' && show.stage === stage) {
    const states = tasks.map((_, i): TaskState => {
      if (i < show.todo) return 'done';
      if (i > show.todo || show.beat === 'enter') return 'open';
      return show.beat === 'todo' ? 'running' : 'done';
    });
    if (show.beat !== 'todo') return { ...base, mode: 'live', states };
    const item = stagePlan(stage, run)[show.todo];
    return {
      mode: 'live',
      states,
      running: show.todo,
      revealed: show.revealed,
      runningMs: item.duration,
      elapsedMs: Math.round((item.duration * show.revealed) / (item.findings + 1)),
    };
  }
  if (!stageReached(run, stage)) return { ...base, mode: 'preview', states: all('open') };
  if (stage === run.activeStep && stage !== 'published') return { ...base, mode: 'ready', states: all('open') };
  return { ...base, mode: 'done', states: all('done') };
}

/**
 * Einführung beim ersten Durchlauf: Die Agenten-Spalte öffnet, sobald das erste To-do
 * tatsächlich beginnt; die Ergebnis-Spalte, sobald das erste To-do abgeschlossen ist und
 * damit der erste Ergebnisblock vorliegt. Danach bleibt beides offen (Latch im Cockpit).
 */
export function introProgress({ show }: CockpitState): { agents: boolean; results: boolean } {
  if (show.phase === 'idle') return { agents: false, results: false };
  if (show.phase !== 'running') return { agents: true, results: true };
  return {
    agents: show.beat !== 'enter',
    results: show.todo > 0 || show.beat === 'gap' || show.beat === 'exit',
  };
}

export interface ControlView {
  label: string;
  disabled: boolean;
  kind: 'start' | 'next' | 'busy' | 'paused' | 'done';
}

/** Beschriftung und Zustand des zentralen Workflow-Buttons. */
export function controlView(s: CockpitState): ControlView {
  switch (s.show.phase) {
    case 'idle':
      return { label: 'Demo starten', disabled: false, kind: 'start' };
    case 'running':
      return s.show.paused
        ? { label: 'Pausiert', disabled: true, kind: 'paused' }
        : { label: 'In Bearbeitung …', disabled: true, kind: 'busy' };
    case 'awaiting_next':
      return { label: 'Nächster Schritt', disabled: false, kind: 'next' };
    case 'completed':
      return { label: 'Demo abgeschlossen', disabled: true, kind: 'done' };
  }
}
