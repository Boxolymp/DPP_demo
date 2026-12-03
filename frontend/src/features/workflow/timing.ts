/**
 * Zentrale Präsentations-Taktung des moderierten Workflows (ms).
 *
 * Reine Anzeigedauer für die verbale Erläuterung – keine gemessene oder
 * fachliche Verarbeitungsdauer. Einzelne To-dos können eine eigene Dauer in
 * ms oder eine Gewichtung tragen (`AgentTask.duration`). Komponenten setzen
 * keine eigenen Timeouts; einzig `useWorkflow` plant den jeweils nächsten Takt.
 */
export const TIMING = {
  /** Einstieg in eine Workflow-Stufe, bevor das erste To-do startet. */
  stageEnter: 600,
  /** Dauer je To-do nach Gewichtung. */
  todo: {
    simple: 5000,
    standard: 7000,
    intensive: 12000,
  },
  /** Ruhiger Übergang zwischen zwei To-dos. */
  todoTransition: 500,
  /** Abschluss einer Stufe, bevor der Prozess weiterschaltet. */
  stageComplete: 700,
} as const;

export type TodoWeight = keyof typeof TIMING.todo;

export function todoDuration(duration: number | TodoWeight | undefined): number {
  return typeof duration === 'number' ? duration : TIMING.todo[duration ?? 'standard'];
}
