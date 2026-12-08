import type { ReactNode } from 'react';
import { detailFor } from './fixtures';
import { passportUrl, publicRoot } from './passport';
import type { StageView } from './presentation';
import { Amp, doneChecker, Findings, KV, Lead, Question, ResultColumn, Verdict } from './ResultColumn';
import { SHARE_CHANNELS, sharingViewsFor } from './share';
import type { Highlight, WorkflowDemoState } from './types';

/**
 * Rechte Spalte von 09 Teilen („Neuen Produktpass anlegen“): Welche Kanäle gibt es? → Fazit
 * „Was wurde geteilt?“. Teilen ist optional und getrennt vom Veröffentlichungsstatus.
 */

const BLOCKS = [
  { id: 'channels', title: 'Über welche Kanäle lässt sich der Pass teilen?', dependsOnTodoIds: ['T01'] },
  { id: 'verdict', title: 'Fazit: Was wurde geteilt?', dependsOnTodoIds: ['T02'] },
] as const;

const EMPTY_TEXT: Record<StageView['mode'], string> = {
  preview: 'Dieser Schritt wurde in diesem Run noch nicht erreicht.',
  ready: 'Die Kanäle erscheinen, sobald Sie den Schritt starten.',
  live: 'Die freigegebenen Kanäle werden ermittelt.',
  done: '',
};

export function SharingResult({ run, view }: { run: WorkflowDemoState; view: StageView }) {
  const tasks = detailFor(run, 'sharing').tasks;
  const done = doneChecker(tasks, view);
  const views = sharingViewsFor(run);
  const active = SHARE_CHANNELS.filter((c) => c.active);
  const shared = run.input.confirmed.includes('share');
  const used = run.input.shares;
  const highlights: Highlight[] = [
    { value: `${active.length} von ${SHARE_CHANNELS.length}`, label: 'Kanäle verfügbar' },
    { value: shared ? String(used.length) : '–', label: 'Kanäle genutzt', light: shared ? 'green' : 'yellow' },
  ];

  const content: Record<(typeof BLOCKS)[number]['id'], ReactNode> = {
    channels: (
      <Question
        summary={
          <Lead light="green">
            <strong>{active.map((c) => c.label).join(', ')}</strong> verfügbar; {SHARE_CHANNELS.filter((c) => !c.active).map((c) => c.label).join(', ')} noch nicht umgesetzt.
          </Lead>
        }
      >
        <Findings views={views} ids={['T01']} tasks={tasks} />
      </Question>
    ),
    verdict: (
      <Verdict
        light={shared ? 'green' : 'yellow'}
        question="Was wurde geteilt?"
        answer={shared ? (used.length ? used.join(', ') : 'nichts Zusätzliches') : 'Noch nicht'}
        statement="Teilen ist optional: Der veröffentlichte Pass ist über URL und QR-Code erreichbar, auch ohne zusätzliche Kanäle."
      >
        <KV
          rows={[
            { label: 'Öffentliche URL', value: passportUrl(publicRoot(), run.product.id) },
            { label: 'Version', value: run.dppVersion ?? '1.0' },
            { label: 'Protokoll', value: shared ? 'Kanal, Version und Zeitpunkt protokolliert' : <Amp light="yellow">wartet auf Ihre Auswahl</Amp> },
          ]}
        />
      </Verdict>
    ),
  };

  return <ResultColumn blocks={BLOCKS} content={content} done={done} view={view} emptyIcon="link" emptyText={EMPTY_TEXT} highlights={highlights} />;
}
