import type { IconName } from '../../components/ui/Icon';
import type { StageId, StepId, StepStatus, WorkflowDemoState } from './types';

/** Rolle eines Prozessknotens (Spec §4). */
export type NodeRole = 'ai' | 'system' | 'rule' | 'human' | 'event';

/** Farbton der Karte (Icon, Rollen-Pill, Nummer) nach den Referenzbildern. */
export type NodeTone = 'violet' | 'navy' | 'pink' | 'blue' | 'orange' | 'green';

export interface StepMeta {
  id: StepId;
  role: NodeRole;
  /** Rollenlabel gemäß Spec-Tabelle §4 (hat Vorrang vor den Bildlabels). */
  roleLabel: string;
  title: string;
  icon: IconName;
  tone: NodeTone;
  /** Ausnahmezweig (03/05) wird rechts neben dem Gateway gezeichnet. */
  exception?: boolean;
}

export const ROLE_LABEL: Record<NodeRole, string> = {
  ai: 'KI-AGENT',
  system: 'SYSTEM',
  rule: 'REGEL',
  human: 'MENSCH',
  event: 'EREIGNIS',
};

/** Reihenfolge und Metadaten der sieben Schritte; einzige Quelle für den Graphen. */
export const STEPS: readonly StepMeta[] = [
  { id: '01', role: 'ai', roleLabel: 'KI / REGEL', title: 'Anforderungen bestimmen', icon: 'sparkle', tone: 'violet' },
  { id: '02', role: 'system', roleLabel: 'SYSTEM', title: 'Produktdaten zusammenführen', icon: 'card', tone: 'navy' },
  { id: '03', role: 'ai', roleLabel: 'KI-AGENT', title: 'Daten nachfordern', icon: 'chat', tone: 'pink', exception: true },
  { id: '04', role: 'ai', roleLabel: 'KI / REGELN / SYSTEM', title: 'Qualität & Plausibilität prüfen', icon: 'shield', tone: 'blue' },
  { id: '05', role: 'human', roleLabel: 'MENSCH', title: 'Abweichung prüfen', icon: 'users', tone: 'orange', exception: true },
  { id: '06', role: 'rule', roleLabel: 'REGEL / SYSTEM', title: 'DPP erzeugen', icon: 'gear', tone: 'green' },
  { id: '07', role: 'system', roleLabel: 'SYSTEM', title: 'DPP bereitstellen', icon: 'card', tone: 'navy' },
] as const;

export const STEP_BY_ID = Object.fromEntries(STEPS.map((s) => [s.id, s])) as Record<StepId, StepMeta>;

const REACHED: ReadonlySet<StepStatus> = new Set(['active', 'waiting', 'completed']);

/**
 * Welche Verbindungen des Graphen bereits durchlaufen sind (durchgezogen und
 * farbig statt grau gepunktet). Rein aus dem Run-Zustand abgeleitet, damit
 * Graph und Prozessstatus nie auseinanderlaufen.
 */
export function flowState(s: WorkflowDemoState) {
  const st = s.status;
  const reached = (id: StepId) => REACHED.has(st[id]);
  const gw1Evaluated = st['02'] === 'completed' || reached('03');
  const gw2Evaluated = st['04'] === 'completed' || reached('05');
  return {
    toS01: reached('01'),
    toS02: reached('02'),
    toGw1: gw1Evaluated,
    gw1Yes: reached('04'),
    gw1No: reached('03'),
    toGw2: gw2Evaluated,
    gw2Yes: reached('06'),
    gw2No: reached('05'),
    toS07: reached('07'),
    toEnd: s.activeStep === 'published',
    /** Rücksprung 03 → 02 bzw. 05 → 04 wurde tatsächlich genommen. */
    loop03: st['03'] === 'completed',
    loop05: st['05'] === 'completed',
  };
}

export type FlowState = ReturnType<typeof flowState>;

/**
 * Wurde die Stage in diesem Run bereits erreicht? Nicht erreichte Schritte
 * dürfen nur als Vorschau erscheinen (keine Haken, keine Ergebnisbehauptung).
 */
export function stageReached(s: WorkflowDemoState, stage: StageId): boolean {
  if (stage === 'start') return true;
  if (stage === 'published') return s.activeStep === 'published';
  return REACHED.has(s.status[stage]);
}
