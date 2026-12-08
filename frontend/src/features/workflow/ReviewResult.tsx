import type { ReactNode } from 'react';
import { lineage, manifestHash, reviewChecklist, reviewVerdict, reviewViewsFor } from './dppPath';
import { detailFor } from './fixtures';
import type { StageView } from './presentation';
import { Amp, doneChecker, Findings, KV, Lead, Question, ResultColumn, Verdict } from './ResultColumn';
import type { Highlight, WorkflowDemoState } from './types';

/**
 * Rechte Spalte von 07 Prüfen & freigeben („Neuen Produktpass anlegen“), geordnet nach den
 * Fragen eines Prüfers: Was wurde geprüft? → Wer sieht was? → Woher stammen die Werte? →
 * Fazit „Ist genau diese Version freigegeben?“. Befunde dieselben wie in der Mitte (A01–A04).
 */

const BLOCKS = [
  { id: 'checklist', title: 'Was wurde geprüft?', dependsOnTodoIds: ['A01'] },
  { id: 'views', title: 'Wer sieht was?', dependsOnTodoIds: ['A02'] },
  { id: 'lineage', title: 'Woher stammen die Werte?', dependsOnTodoIds: ['A03'] },
  { id: 'verdict', title: 'Fazit: Ist Version 1.0 freigegeben?', dependsOnTodoIds: ['A04'] },
] as const;

const EMPTY_TEXT: Record<StageView['mode'], string> = {
  preview: 'Dieser Schritt wurde in diesem Run noch nicht erreicht.',
  ready: 'Die Prüfergebnisse erscheinen, sobald die erzeugte Version geprüft wird.',
  live: 'Die Prüfung startet – zuerst wird die Prüfliste zur Version zusammengestellt.',
  done: '',
};

function highlights(run: WorkflowDemoState): Highlight[] {
  const list = reviewChecklist(run);
  const v = reviewVerdict(run);
  return [
    { value: `${list.before.filter((c) => c.ok).length} von ${list.before.length}`, label: 'Prüfpunkte vor der Freigabe erfüllt' },
    { value: String(lineage(run).total), label: 'Werte mit nachvollziehbarer Herkunft' },
    { value: v.answer === 'Ja' ? 'freigegeben' : v.answer, label: 'Version 1.0', light: v.light },
  ];
}

export function ReviewResult({ run, view }: { run: WorkflowDemoState; view: StageView }) {
  const tasks = detailFor(run, 'review').tasks;
  const done = doneChecker(tasks, view);
  const views = reviewViewsFor(run);
  const list = reviewChecklist(run);
  const open = list.before.filter((c) => !c.ok);
  const lin = lineage(run);
  const v = reviewVerdict(run);

  const content: Record<(typeof BLOCKS)[number]['id'], ReactNode> = {
    checklist: (
      <Question
        summary={
          <Lead light={open.length ? 'yellow' : 'green'}>
            <strong>
              {list.before.length - open.length} von {list.before.length}
            </strong>{' '}
            Prüfpunkten erfüllt{open.length ? ` – offen: ${open.map((c) => c.label).join(', ')}` : ''}. Erst bei der Veröffentlichung: {list.atPublication.join(', ')}.
          </Lead>
        }
      >
        <Findings views={views} ids={['A01']} tasks={tasks} />
      </Question>
    ),
    views: (
      <Question
        summary={
          <Lead light="green">
            Drei Sichten erzeugt: <strong>öffentlich</strong>, berechtigtes Interesse, Behörden – geschützte Angaben erscheinen nicht im öffentlichen Pass.
          </Lead>
        }
      >
        <Findings views={views} ids={['A02']} tasks={tasks} />
      </Question>
    ),
    lineage: (
      <Question
        summary={
          <Lead light="green">
            <strong>{lin.total} Werte</strong> aus {lin.used.length} Quellen zurückverfolgbar, manuelle Werte mit Prüfer protokolliert.
          </Lead>
        }
      >
        <Findings views={views} ids={['A03']} tasks={tasks} />
      </Question>
    ),
    verdict: (
      <Verdict light={v.light} question="Ist Version 1.0 zur Veröffentlichung freigegeben?" answer={v.answer} statement={v.statement}>
        <KV
          rows={[
            { label: 'Version · Prüfsumme', value: `1.0 · ${manifestHash(run)}` },
            {
              label: 'Entscheidungen',
              value: run.input.approvals.length ? run.input.approvals.map((a) => (a.decision === 'approve' ? 'freigegeben' : a.decision === 'changes' ? 'Änderungen angefordert' : 'abgelehnt')).join(' → ') : <Amp light="yellow">noch keine</Amp>,
            },
            { label: 'Weiter mit', value: '08 Veröffentlichen' },
          ]}
        />
      </Verdict>
    ),
  };

  return <ResultColumn blocks={BLOCKS} content={content} done={done} view={view} emptyIcon="shield" emptyText={EMPTY_TEXT} highlights={highlights(run)} />;
}
