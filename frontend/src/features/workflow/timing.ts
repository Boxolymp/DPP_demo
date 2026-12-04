/**
 * Zentrale Präsentations-Taktung des moderierten Workflows (ms).
 *
 * Reine Anzeigedauer – keine gemessene oder fachliche Verarbeitungsdauer.
 * Jedes To-do (Arbeitsauftrag) läuft gleich lang; seine Befunde erscheinen
 * nicht live, sondern erst auf Klick über "Details". Komponenten setzen
 * keine eigenen Timeouts; einzig `useWorkflow` plant den jeweils nächsten Takt.
 */
export const TIMING = {
  /** Einstieg in eine Workflow-Stufe, bevor das erste To-do startet. */
  stageEnter: 600,
  /** Dauer je To-do (Arbeitsauftrag). */
  todo: 1000,
  /** Abschluss einer Stufe, bevor der Prozess weiterschaltet. */
  stageComplete: 700,
} as const;
