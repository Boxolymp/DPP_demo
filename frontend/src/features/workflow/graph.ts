import type { IconName } from '../../components/ui/Icon';
import type { StageId, StepId, StepStatus, WorkflowDemoState } from './types';

/**
 * Fortschrittsnavigation der linken Spalte: fünf Kapitel (Hauptschritte) des
 * Happy Path. Der Ausnahmezweig 03 (Daten nachfordern) erscheint nicht als
 * eigene Zeile; er gehört zum Hauptschritt, der ihn auslöst, und hält ihn
 * offen, bis er abgeschlossen ist. Die fachliche
 * Logik bleibt im Controller; hier wird nur projiziert.
 */
export interface MainStep {
  /** Sichtbare Nummer (01–05). */
  no: string;
  /** Kapiteltitel (Storyline Understand → Share). */
  title: string;
  /** Kurze Erklärung des Kapitels. */
  subtitle: string;
  /** Fachlicher Schrittname (wie in Spalte 2 und 3); als Tooltip und für Screenreader. */
  label: string;
  icon: IconName;
  /** Zugehörige Prozessstufen; die erste ist der Hauptschritt selbst, weitere sind Ausnahmezweige. */
  stages: readonly StageId[];
}

export const MAIN_STEPS: readonly MainStep[] = [
  { no: '01', title: 'Understand', subtitle: 'Klarheit über Anforderungen', label: 'Anforderungen bestimmen', icon: 'clipboard', stages: ['01'] },
  { no: '02', title: 'Connect', subtitle: 'Wissen aus allen Systemen', label: 'Produktdaten zusammenführen', icon: 'layers', stages: ['02', '03'] },
  { no: '03', title: 'Trust', subtitle: 'Verlässliche Produktdaten', label: 'Qualität & Plausibilität prüfen', icon: 'shield', stages: ['04'] },
  { no: '04', title: 'Create', subtitle: 'Ein digitaler Produktpass', label: 'DPP erzeugen', icon: 'gear', stages: ['06'] },
  { no: '05', title: 'Share', subtitle: 'Wissen zugänglich machen', label: 'DPP bereitstellen', icon: 'globe', stages: ['07'] },
];

/** pending = noch nicht gestartet (wird nicht gerendert). */
export type ProgressStatus = 'pending' | 'active' | 'completed';

export interface ProgressStep extends MainStep {
  status: ProgressStatus;
  /** Eine Stufe dieses Hauptschritts wird gerade präsentiert (To-dos laufen). */
  running: boolean;
}

const OPEN: ReadonlySet<StepStatus> = new Set(['active', 'waiting']);
const REACHED: ReadonlySet<StepStatus> = new Set(['active', 'waiting', 'completed']);

/**
 * Status je Hauptschritt, rein aus Run und Präsentation abgeleitet:
 * - sichtbar erst, wenn eine seiner Stufen tatsächlich gestartet wurde – der
 *   Abschluss des Vorgängers allein (Folgestufe "bereit") blendet nichts ein;
 * - abgeschlossen erst, wenn der Hauptschritt abgeschlossen ist und kein
 *   Ausnahmezweig mehr offen ist (Rücksprung 03 → 02 inklusive).
 */
export function progressSteps(run: WorkflowDemoState, runningStage: StageId | null): ProgressStep[] {
  // Die fünf Kapitel enthalten nur nummerierte Stufen (kein „start“/„published“).
  const st = (id: StageId): StepStatus => run.status[id as StepId];
  return MAIN_STEPS.map((m) => {
    const [main, ...branches] = m.stages;
    const running = runningStage !== null && (m.stages as readonly StageId[]).includes(runningStage);
    const started =
      running ||
      m.stages.some((id) => st(id) === 'completed' || st(id) === 'waiting') ||
      branches.some((id) => OPEN.has(st(id)));
    const completed = !running && st(main) === 'completed' && !branches.some((id) => OPEN.has(st(id)));
    const status: ProgressStatus = completed ? 'completed' : started ? 'active' : 'pending';
    return { ...m, status, running };
  });
}

/** Anteil abgeschlossener Hauptschritte (0–100); nie zeitbasiert, nie nach sichtbaren Zeilen. */
export function progressPercent(steps: readonly ProgressStep[]): number {
  return Math.round((steps.filter((s) => s.status === 'completed').length / steps.length) * 100);
}

/**
 * Sichtbarer Status einer Zeile. "In Bearbeitung" nur, solange tatsächlich gearbeitet wird;
 * in der Pause bzw. beim Warten auf den nächsten Klick (z. B. vor einem Ausnahmezweig) nicht.
 */
export function stepStateText(step: ProgressStep, paused: boolean, awaitingInput = false): string {
  if (step.status === 'completed') return 'abgeschlossen';
  if (step.status === 'pending') return 'ausstehend';
  if (!step.running) return 'Wartet auf Fortsetzung';
  if (awaitingInput) return 'Wartet auf Ihre Eingabe';
  return paused ? 'Pausiert' : 'In Bearbeitung';
}

/** Kurze Ansage des aktuellen Fortschritts für die höfliche Live-Region (ändert sich nur bei Statuswechseln). */
export function progressAnnouncement(steps: readonly ProgressStep[], published: boolean, paused: boolean, awaitingInput = false): string {
  if (published) return 'Produktpass veröffentlicht.';
  const open = steps.find((s) => s.status === 'active');
  if (open) return `Kapitel ${open.no} ${open.title}: ${stepStateText(open, paused, awaitingInput)}.`;
  const done = steps.filter((s) => s.status === 'completed');
  const last = done[done.length - 1];
  return last ? `Kapitel ${last.no} ${last.title} abgeschlossen – ${done.length} von ${steps.length}.` : '';
}

/** Welche Stufe ein Klick auf den Hauptschritt zeigt: die laufende Stufe, sonst den Hauptschritt. */
export function stageOf(step: ProgressStep, runningStage: StageId | null): StageId {
  return step.running && runningStage ? runningStage : step.stages[0];
}

/**
 * Wurde die Stage in diesem Run bereits erreicht? Nicht erreichte Schritte
 * dürfen nur als Vorschau erscheinen (keine Haken, keine Ergebnisbehauptung).
 */
export function stageReached(s: WorkflowDemoState, stage: StageId): boolean {
  if (stage === 'start') return true;
  if (stage === 'published') return s.activeStep === 'published';
  return REACHED.has(s.status[stage]);
}
