import type { AgentTask } from './types';

/** live = aktiver Schritt, done = bereits durchlaufen, preview = noch nicht erreicht. */
export type ViewMode = 'live' | 'done' | 'preview';
export type TaskState = 'done' | 'running' | 'open';

/**
 * Zustand jeder Aufgabe in "Was das System gerade tut". Im aktiven Schritt gilt
 * die Momentaufnahme aus den Fixtures (wie im Vorbild: erledigt, läuft, offen);
 * fehlt eine laufende Aufgabe, läuft die erste offene bzw. die letzte.
 */
export function taskStates(tasks: AgentTask[], mode: ViewMode): TaskState[] {
  if (mode === 'preview') return tasks.map(() => 'open');
  if (mode === 'done') return tasks.map(() => 'done');
  const states: TaskState[] = tasks.map((t) => t.live ?? 'done');
  if (states.length > 0 && !states.includes('running')) {
    const firstOpen = states.indexOf('open');
    states[firstOpen >= 0 ? firstOpen : states.length - 1] = 'running';
  }
  return states;
}

/** Der arbeitende Agent: Besitzer der laufenden Aufgabe, sonst der letzten. */
export function workingAgent(tasks: AgentTask[], states: TaskState[]): string {
  const i = states.indexOf('running');
  return tasks[i >= 0 ? i : tasks.length - 1].agent;
}

/** Daten, die bereits genutzt werden (laufende/erledigte Aufgaben), optional nur eines Agenten. */
export function usedSources(tasks: AgentTask[], states: TaskState[], agent?: string | null): Set<string> {
  return new Set(
    tasks.flatMap((t, i) => (states[i] !== 'open' && (!agent || t.agent === agent) ? t.sources ?? [] : [])),
  );
}
