import type { ReactNode } from 'react';
import { detailFor } from './fixtures';
import type { StageView } from './presentation';
import { fmtDate } from './regulatory/model';
import { REQUEST, REQUESTED, requestHighlights, requestVerdict, requestViewsFor, RESPONSE } from './request';
import { Amp, doneChecker, Findings, KV, Lead, Question, ResultColumn, Verdict } from './ResultColumn';
import type { WorkflowDemoState } from './types';

/**
 * Rechte Spalte des Ausnahmezweigs 03 (Daten nachfordern), geordnet nach den Fragen eines
 * Kunden: Was fehlt? → Wer liefert? → Was wurde angefragt? → Fazit „Sind die Daten da?“.
 * Ampel = Datenstand (Rot blockiert, Gelb offen, Grün eingegangen).
 */

const BLOCKS = [
  { id: 'gaps', title: 'Welche Daten fehlen?', dependsOnTodoIds: ['N01'] },
  { id: 'who', title: 'Wer liefert sie?', dependsOnTodoIds: ['N02', 'N03'] },
  { id: 'request', title: 'Was wird angefragt?', dependsOnTodoIds: ['N04', 'N05'] },
  { id: 'verdict', title: 'Fazit: Sind die Daten eingegangen?', dependsOnTodoIds: ['N06', 'N07'] },
] as const;

const EMPTY_TEXT: Record<StageView['mode'], string> = {
  preview: 'Dieser Schritt wurde in diesem Run noch nicht erreicht.',
  ready: 'Die Ergebnisse erscheinen hier, sobald die Nachforderung vorbereitet wird.',
  live: 'Die Nachforderung startet – erste Ergebnisse folgen nach der Übernahme der Lücken.',
  done: '',
};

export function RequestResult({ run, view }: { run: WorkflowDemoState; view: StageView }) {
  const tasks = detailFor(run, '03').tasks;
  const done = doneChecker(tasks, view);
  const views = requestViewsFor(run);
  const sent = run.input.confirmed.includes('send');
  const v = requestVerdict(done('N06'));
  const blocking = REQUESTED.filter((i) => i.blocking).length;

  const content: Record<(typeof BLOCKS)[number]['id'], ReactNode> = {
    gaps: (
      <Question
        summary={
          <Lead light={blocking ? 'red' : 'yellow'}>
            <strong>{REQUESTED.length} Datenpunkte</strong> des neuen Zelllieferanten fehlen{blocking ? ` – ${blocking} davon blockiert die Übergabe.` : '.'}
          </Lead>
        }
      >
        <Findings views={views} ids={['N01']} tasks={tasks} />
      </Question>
    ),
    who: (
      <Question
        summary={
          <Lead light="green">
            <strong>{REQUEST.supplier}</strong> ({REQUEST.component}){done('N03') ? ` ist im ${REQUEST.channel} freigeschaltet.` : ' ist zuständig.'}
          </Lead>
        }
      >
        <Findings views={views} ids={['N02', 'N03'].filter(done)} tasks={tasks} />
      </Question>
    ),
    request: (
      <Question
        summary={
          <Lead light={sent ? 'green' : 'yellow'}>
            {sent ? (
              <>
                Anfrage <strong>von Ihnen gesendet</strong> · Frist {fmtDate(REQUEST.deadline)}.
              </>
            ) : (
              <>
                Anfrage vorbereitet – <strong>wartet auf Ihre Freigabe</strong>.
              </>
            )}
          </Lead>
        }
      >
        <Findings views={views} ids={['N04', 'N05'].filter(done)} tasks={tasks} />
      </Question>
    ),
    verdict: (
      <Verdict light={v.light} question="Sind die angefragten Daten eingegangen?" answer={v.answer} statement={v.statement}>
        <KV rows={RESPONSE.map((r) => ({ label: r.label, value: <Amp light="green">{r.value}</Amp> }))} />
      </Verdict>
    ),
  };

  return (
    <ResultColumn
      blocks={BLOCKS}
      content={content}
      done={done}
      view={view}
      emptyIcon="truck"
      emptyText={EMPTY_TEXT}
      highlights={requestHighlights(run)}
    />
  );
}
