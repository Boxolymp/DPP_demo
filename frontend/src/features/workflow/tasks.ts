import type { AgentTask } from './types';

export type TaskState = 'done' | 'running' | 'open';

/** Der arbeitende Agent: Besitzer der laufenden Aufgabe, sonst der zuletzt erledigten. */
export function workingAgent(tasks: AgentTask[], states: TaskState[]): string | null {
  const running = states.indexOf('running');
  if (running >= 0) return tasks[running].agent;
  const lastDone = states.lastIndexOf('done');
  return lastDone >= 0 ? tasks[lastDone].agent : null;
}

/** Daten, die bereits genutzt werden (laufende/erledigte Aufgaben), optional nur eines Agenten. */
export function usedSources(tasks: AgentTask[], states: TaskState[], agent?: string | null): Set<string> {
  return new Set(
    tasks.flatMap((t, i) => (states[i] !== 'open' && (!agent || t.agent === agent) ? t.sources ?? [] : [])),
  );
}
