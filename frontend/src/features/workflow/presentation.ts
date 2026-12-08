import { initWorkflow, workflowReducer } from './controller';
import { detailFor } from './fixtures';
import { stageReached } from './graph';
import { integrationViewsFor } from './integration/mock';
import { createViewsFor } from './create';
import { reviewViewsFor } from './dppPath';
import { trustViewsFor } from './quality';
import { requestViewsFor } from './request';
import { sharingViewsFor, shareViewsFor } from './share';
import { regTodoViewsFor } from './regulatory/mock';
import type { TodoView } from './regulatory/view';
import type { TaskState } from './tasks';
import { TIMING } from './timing';
import type { AgentTask, PublishingMode, Scenario, StageId, TaskInput, UserTaskId, WorkflowDemoState } from './types';
import { defaultInput, isOpenUserTask, setupViewsFor, userTaskViewsFor } from './userTasks';

/**
 * Präsentationssteuerung des moderierten Workflows. Getrennt von der
 * fachlichen Prozesslogik (controller.ts) und der Taktung (timing.ts):
 *
 * - Ein Klick auf den zentralen Button startet genau eine Stufe.
 * - Ihre To-dos laufen nacheinander je TIMING.todo durch; höchstens eines ist aktiv.
 *   Befunde werden nicht live eingeblendet (nur auf Klick über "Details").
 * - Nach dem letzten To-do schaltet der fachliche Controller weiter, und die
 *   Steuerung wartet ohne Zeitlimit auf den nächsten Klick.
 *
 * - Szenario „Neuen Produktpass anlegen“: Erreicht der Ablauf eine Aufgabe des Menschen
 *   (`userTask`), hält er ohne Timer an (`awaiting_input`), bis sie bestätigt ist; danach
 *   läuft die Stufe weiter.
 *
 * Jeder Takt ist ein `tick` mit `runId` und `seq`; veraltete Takte (nach
 * Reset, Szenariowechsel oder doppelt geplant) werden ignoriert.
 */

export type ShowPhase = 'idle' | 'running' | 'awaiting_input' | 'awaiting_next' | 'completed';
export type Beat = 'enter' | 'todo' | 'exit';

export interface Presentation {
  phase: ShowPhase;
  /** Präsentierte bzw. zuletzt präsentierte Stufe. */
  stage: StageId | null;
  /** Index des aktiven To-dos (bzw. der offenen Aufgabe des Menschen). */
  todo: number;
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
  | { type: 'setMode'; mode: PublishingMode }
  | { type: 'confirm'; task: UserTaskId; input?: TaskInput }
  | { type: 'decide'; decision: 'changes' | 'reject'; comment: string };

const ADVANCE = { type: 'advance' } as const;

export function initCockpit(scenario: Scenario = 'happy'): CockpitState {
  return {
    run: initWorkflow(scenario),
    show: { phase: 'idle', stage: null, todo: 0, beat: 'enter', seq: 0, paused: false },
  };
}

/**
 * Detailbefunde eines To-dos (Einstieg im neuen Pass: P01–P04, Prüfen & Freigeben: A01–A04, Teilen: T01–T02, Stufe 01: R01–R09, 02: D01–D12, 03: N01–N07, 04: Q01–Q07,
 * 06: C01–C05, 07: S01–S06, Aufgaben des Menschen: U01–U09; je nach Datenstand des Runs).
 */
export function todoDetails(task: AgentTask, run: WorkflowDemoState): TodoView | undefined {
  if (!task.id) return undefined;
  const id = task.id;
  switch (id[0]) {
    case 'A':
      return reviewViewsFor(run)[id];
    case 'P':
      return setupViewsFor(run)[id];
    case 'R':
      return regTodoViewsFor(run.scenario)[id];
    case 'D':
      return integrationViewsFor(run)[id];
    case 'N':
      return requestViewsFor(run)[id];
    case 'Q':
      return trustViewsFor(run)[id];
    case 'C':
      return createViewsFor(run)[id];
    case 'S':
      return shareViewsFor(run)[id];
    case 'T':
      return sharingViewsFor(run)[id];
    case 'U':
      return userTaskViewsFor(run)[id];
    default:
      return undefined;
  }
}

const tasksOf = (s: CockpitState, stage: StageId) => detailFor(s.run, stage).tasks;

/**
 * Volle Dauer des aktuellen Takts; null = kein Timer (Leerlauf, wartet auf
 * Klick, abgeschlossen). Eine Pause hält den Takt an, ändert aber nicht seine
 * Dauer – die Restzeit führt useWorkflow.
 */
export function delayOf({ show }: CockpitState): number | null {
  if (show.phase !== 'running' || !show.stage) return null;
  switch (show.beat) {
    case 'enter':
      return TIMING.stageEnter;
    case 'todo':
      return TIMING.todo;
    case 'exit':
      return TIMING.stageComplete;
  }
}

function start(s: CockpitState): CockpitState {
  // Nur aus dem Leerlauf bzw. beim Warten auf den nächsten Klick; nie während einer offenen Aufgabe.
  if (s.show.phase !== 'idle' && s.show.phase !== 'awaiting_next') return s;
  let run = s.run;
  // DPP-Prozess auslösen → Stufe 01. Beim neuen Pass ist Schritt 00 eine eigene Stufe (Ausgangsbasis wählen).
  if (run.activeStep === 'start' && run.scenario !== 'newPassport') run = workflowReducer(run, ADVANCE);
  if (run.activeStep === 'published') return s;
  const stage = run.activeStep;
  return {
    run: { ...run, selectedStep: stage },
    show: { phase: 'running', stage, todo: 0, beat: 'enter', seq: s.show.seq + 1, paused: false },
  };
}

/**
 * Weiter zum To-do `idx` der laufenden Stufe: nach dem letzten folgt der Stufenabschluss; eine
 * offene Aufgabe des Menschen hält den Ablauf an und holt ihre Stufe in den Blick.
 */
function proceed(s: CockpitState, idx: number, seq: number): CockpitState {
  const stage = s.show.stage as StageId;
  const tasks = tasksOf(s, stage);
  if (idx >= tasks.length) return { ...s, show: { ...s.show, seq, phase: 'running', beat: 'exit' } };
  if (isOpenUserTask(tasks[idx], s.run)) {
    return { run: { ...s.run, selectedStep: stage }, show: { ...s.show, seq, phase: 'awaiting_input', beat: 'todo', todo: idx } };
  }
  return { ...s, show: { ...s.show, seq, phase: 'running', beat: 'todo', todo: idx } };
}

function tick(s: CockpitState): CockpitState {
  const { show } = s;
  const seq = show.seq + 1;
  switch (show.beat) {
    case 'enter':
      return proceed(s, 0, seq);
    case 'todo':
      // Nächstes To-do schließt direkt an; nach dem letzten folgt der Stufenabschluss.
      return proceed(s, show.todo + 1, seq);
    case 'exit': {
      // Fachlicher Abschluss der Stufe; die Ansicht bleibt beim Betrachteten
      // (nach der letzten Stufe: finale DPP-Ansicht).
      const stage = show.stage as StageId;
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
    const next =
      cur.show.phase === 'running' ? tick(cur) : cur.show.phase === 'awaiting_input' ? confirmDefault(cur) : start(cur);
    if (next === cur) break;
    cur = next;
  }
  return { ...cur, run: { ...cur.run, selectedStep: '01' } };
}

/** Offene Aufgabe des Menschen, an der der Ablauf gerade hält. */
export function openTask(s: CockpitState): (AgentTask & { userTask: UserTaskId }) | undefined {
  if (s.show.phase !== 'awaiting_input' || !s.show.stage) return undefined;
  const task = tasksOf(s, s.show.stage)[s.show.todo];
  return isOpenUserTask(task, s.run) ? task : undefined;
}

/** Bestätigt die offene Aufgabe und setzt die Stufe fort (nächstes To-do bzw. Abschluss). */
function confirm(s: CockpitState, task: UserTaskId, input?: TaskInput): CockpitState {
  if (openTask(s)?.userTask !== task) return s;
  const run = workflowReducer(s.run, { type: 'confirm', task, input });
  return proceed({ ...s, run }, s.show.todo + 1, s.show.seq + 1);
}

/** „Überspringen“: offene Aufgabe mit den Vorgaben bestätigen. */
function confirmDefault(s: CockpitState): CockpitState {
  const task = openTask(s)?.userTask;
  return task ? confirm(s, task, defaultInput(task, s.run)) : s;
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
      // Bereitstellungsoption nur vor dem Start von Stufe 07 bzw. solange die Veröffentlichung noch nicht gestartet ist.
      if (s.run.activeStep !== '07' || s.show.phase === 'running') return s;
      if (s.show.phase === 'awaiting_input' && openTask(s)?.userTask !== 'publish') return s;
      return { ...s, run: workflowReducer(s.run, action) };
    case 'confirm':
      return confirm(s, action.task, action.input);
    case 'decide':
      // Nur während der offenen Freigabe; die Stufe bleibt bei der Aufgabe stehen.
      if (openTask(s)?.userTask !== 'approve') return s;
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
}

export function stageView(s: CockpitState, stage: StageId): StageView {
  const tasks = tasksOf(s, stage);
  const { show, run } = s;
  const all = (st: TaskState) => tasks.map(() => st);
  const base = { running: -1 };
  if (show.phase === 'awaiting_input' && show.stage === stage) {
    const states = tasks.map((_, i): TaskState => (i < show.todo ? 'done' : i === show.todo ? 'input' : 'open'));
    return { ...base, mode: 'live', states };
  }
  if (show.phase === 'running' && show.stage === stage) {
    const states = tasks.map((_, i): TaskState => {
      if (i < show.todo) return 'done';
      if (i > show.todo || show.beat === 'enter') return 'open';
      return show.beat === 'todo' ? 'running' : 'done';
    });
    return { mode: 'live', states, running: show.beat === 'todo' ? show.todo : -1 };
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
    results: show.todo > 0 || show.beat === 'exit',
  };
}

export interface ControlView {
  label: string;
  disabled: boolean;
  kind: 'start' | 'next' | 'busy' | 'paused' | 'input' | 'done';
}

/** Beschriftung und Zustand des zentralen Workflow-Buttons. */
export function controlView(s: CockpitState): ControlView {
  switch (s.show.phase) {
    case 'idle':
      return { label: s.run.scenario === 'newPassport' ? 'Produktpass anlegen' : 'Workflow starten', disabled: false, kind: 'start' };
    case 'awaiting_input':
      return { label: 'Wartet auf Ihre Eingabe', disabled: true, kind: 'input' };
    case 'running':
      return s.show.paused
        ? { label: 'Pausiert', disabled: true, kind: 'paused' }
        : { label: 'In Bearbeitung …', disabled: true, kind: 'busy' };
    case 'awaiting_next':
      return { label: 'Nächster Schritt', disabled: false, kind: 'next' };
    case 'completed':
      return { label: 'Workflow abgeschlossen', disabled: true, kind: 'done' };
  }
}
