import type { MainStep, ProgressStatus, ProgressStep } from './graph';
import { openTask, stageView, type CockpitState } from './presentation';
import type { StageId, UserTaskId } from './types';

/**
 * Fortschritt im Szenario „Neuen Produktpass anlegen“: die neun Schritte des DPP-Pfads
 * (Spezifikation v2.0, 01–09; 05 nur bei Bedarf). Reine Projektion aus Run und Präsentation –
 * ein Schritt erscheint erst, wenn er tatsächlich beginnt (wie die Kapitel in „DPP Readiness“),
 * und ist abgeschlossen, wenn seine Entscheidung bestätigt bzw. seine Stufe fachlich
 * abgeschlossen ist, nie nach Zeit.
 */

export const DPP_STEPS: readonly MainStep[] = [
  { no: '01', title: 'Pass konfigurieren', subtitle: 'Ausgangsbasis, Zweck, Module', label: 'Configure DPP', icon: 'layers', stages: ['start'] },
  { no: '02', title: 'Produkt wählen', subtitle: 'aus dem PDM, Dublettenprüfung', label: 'Select Product', icon: 'box', stages: ['binding'] },
  { no: '03', title: 'Regularien abgleichen', subtitle: 'Baseline, Abdeckung, Zugriff', label: 'Regulatory Matching', icon: 'scale', stages: ['01'] },
  { no: '04', title: 'Datenverfügbarkeit prüfen', subtitle: 'Werte, Qualität, Herkunft', label: 'Data Availability Check', icon: 'database', stages: ['02', '04'] },
  { no: '05', title: 'Datenlücken schließen', subtitle: 'nur bei Bedarf', label: 'Resolve Data Gaps', icon: 'truck', stages: ['03'] },
  { no: '06', title: 'Pass erzeugen', subtitle: 'versionierter Kandidat', label: 'Create DPP', icon: 'gear', stages: ['06'] },
  { no: '07', title: 'Prüfen & freigeben', subtitle: 'genau diese Version', label: 'Review & Approve', icon: 'shield', stages: ['review'] },
  { no: '08', title: 'Veröffentlichen', subtitle: 'URL, QR, Zugriffstest, Registry', label: 'Publish', icon: 'globe', stages: ['07'] },
  { no: '09', title: 'Teilen', subtitle: 'Link, QR-Code, Export', label: 'Share', icon: 'link', stages: ['sharing'] },
];

export function dppSteps(s: CockpitState): ProgressStep[] {
  const { run, show } = s;
  const c = (t: UserTaskId) => run.input.confirmed.includes(t);
  const open = openTask(s)?.userTask;
  const live = show.phase === 'running' || show.phase === 'awaiting_input';
  const at = (stage: StageId) => live && show.stage === stage;
  const st = run.status;

  // 04 und 05 teilen sich die Stufe 02 (erster und zweiter Datenabgleich).
  const resolving = at('03') || open === 'complete' || open === 'accept';
  const running: Record<string, boolean> = {
    '01': at('start'),
    '02': at('binding'),
    '03': at('01'),
    '04': (at('02') || at('04')) && !resolving,
    '05': resolving,
    '06': at('06'),
    '07': at('review'),
    '08': at('07'),
    '09': at('sharing'),
  };
  const done: Record<string, boolean> = {
    '01': c('configure') && run.activeStep !== 'start',
    '02': st.binding === 'completed',
    '03': st['01'] === 'completed',
    '04': st['04'] === 'completed',
    '05': st['03'] === 'completed' && c('accept'),
    '06': st['06'] === 'completed',
    '07': st.review === 'completed',
    '08': st['07'] === 'completed',
    '09': st.sharing === 'completed',
  };
  // Begonnen = die Stufe wurde betreten (läuft oder ist durchlaufen); „bereit“ allein blendet nichts ein.
  const entered = (stage: StageId) => {
    const mode = stageView(s, stage).mode;
    return mode === 'live' || mode === 'done';
  };
  const started: Record<string, boolean> = {
    '01': entered('start'),
    '02': entered('binding'),
    '03': entered('01'),
    '04': entered('02') || entered('04'),
    '05': resolving || entered('03') || c('complete'),
    '06': entered('06'),
    '07': entered('review'),
    '08': entered('07'),
    '09': entered('sharing'),
  };
  return DPP_STEPS.map((m) => {
    const status: ProgressStatus = done[m.no] && !running[m.no] ? 'completed' : running[m.no] || started[m.no] ? 'active' : 'pending';
    return { ...m, status, running: running[m.no] };
  });
}
