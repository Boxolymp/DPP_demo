import type { ReactNode } from 'react';
import { createHighlights, createVerdict, createViewsFor, submodelFill, TEMPLATE } from './create';
import { detailFor } from './fixtures';
import type { StageView } from './presentation';
import { Amp, doneChecker, Findings, KV, Lead, Question, ResultColumn, Verdict } from './ResultColumn';
import { ModeChoice } from './ShareResult';
import type { Light, PublishingMode, WorkflowDemoState } from './types';

/**
 * Rechte Spalte des Kapitels Create (Stufe 06, DPP erzeugen), geordnet nach den Fragen eines
 * Kunden: Standard → Abbildung der Daten → Befüllung der Teilmodelle → technische Gültigkeit →
 * Fazit „Produktpass erzeugt?“. Sichtbar ist je Frage die Kurzantwort; Details auf Wunsch.
 * Ampel = Befüllung (Grün vollständig, Gelb teilweise, Grau Berechnung folgt, Rot ohne Werte).
 */

const BLOCKS = [
  { id: 'standard', title: 'Nach welchem Standard wird der Pass aufgebaut?', dependsOnTodoIds: ['C01', 'C03'] },
  { id: 'mapping', title: 'Wie werden Ihre Daten abgebildet?', dependsOnTodoIds: ['C02'] },
  { id: 'fill', title: 'Welche Teilmodelle sind befüllt?', dependsOnTodoIds: ['C04'] },
  { id: 'valid', title: 'Ist der Pass technisch gültig?', dependsOnTodoIds: ['C05'] },
  { id: 'verdict', title: 'Fazit: Ist der Produktpass erzeugt?', dependsOnTodoIds: ['C05'] },
] as const;

const FILL_LABEL: Record<Light, string> = { green: 'vollständig', yellow: 'teilweise', grey: 'Berechnung folgt', red: 'ohne Werte' };
const FILL_ORDER: readonly Light[] = ['green', 'yellow', 'grey', 'red'];

const EMPTY_TEXT: Record<StageView['mode'], string> = {
  preview: 'Dieser Schritt wurde in diesem Run noch nicht erreicht.',
  ready: 'Die Ergebnisse erscheinen hier, sobald der Pass aufgebaut wird.',
  live: 'Der Aufbau startet – erste Ergebnisse folgen nach der Wahl der Vorlage.',
  done: '',
};

export function CreateResult({
  run,
  view,
  modeOpen,
  onMode,
}: {
  run: WorkflowDemoState;
  view: StageView;
  modeOpen: boolean;
  onMode: (m: PublishingMode) => void;
}) {
  const tasks = detailFor(run, '06').tasks;
  const done = doneChecker(tasks, view);
  const views = createViewsFor(run);
  const { submodels, unmapped } = submodelFill(run);
  const fields = submodels.reduce((n, s) => n + s.fields.length, 0);
  const counts = FILL_ORDER.map((l) => [l, submodels.filter((s) => s.light === l).length] as const).filter(([, n]) => n > 0);
  const v = createVerdict(run);

  const content: Record<(typeof BLOCKS)[number]['id'], ReactNode> = {
    standard: (
      <Question
        summary={
          <Lead light="green">
            <strong>Asset Administration Shell</strong> mit {submodels.length} Teilmodellen – {TEMPLATE.name}
            {done('C03') ? '; Semantic IDs aus der Vorlage übernommen.' : '.'}
          </Lead>
        }
      >
        <Findings views={views} ids={['C01', 'C03'].filter(done)} tasks={tasks} />
      </Question>
    ),
    mapping: (
      <Question
        summary={
          <Lead light={unmapped.length ? 'yellow' : 'green'}>
            <strong>{fields} Datenpunkte</strong> auf {submodels.length} Teilmodelle abgebildet
            {unmapped.length ? ` – ${unmapped.length} noch ohne Teilmodell.` : ' – alle zugeordnet.'}
          </Lead>
        }
      >
        <Findings views={views} ids={['C02']} tasks={tasks} />
      </Question>
    ),
    fill: (
      <Question
        summary={
          <Lead light={submodels.every((s) => s.light === 'green') ? 'green' : 'yellow'}>
            {counts.map(([l, n], i) => (
              <span key={l}>
                {i > 0 && ', '}
                <strong>{n}</strong> {FILL_LABEL[l]}
              </span>
            ))}{' '}
            (von {submodels.length} Teilmodellen).
          </Lead>
        }
      >
        {submodels.map((s) => (
          <div key={s.entry.idta} className="wf-q__task">
            <h4 className="wf-reg__h4">
              <span className="wf-task__id">{s.entry.idta}</span>
              {s.entry.name}
              <Amp light={s.light}>{FILL_LABEL[s.light]}</Amp>
            </h4>
            <KV
              rows={s.fields.map((f) => ({
                label: f.label,
                value: f.value ?? <Amp light={f.pendingCalculation ? 'grey' : 'yellow'}>{f.pendingCalculation ? 'Berechnung folgt' : 'ohne Wert – wird nachgeliefert'}</Amp>,
              }))}
            />
          </div>
        ))}
      </Question>
    ),
    valid: (
      <Question
        summary={
          <Lead light="green">
            <strong>Struktur gültig</strong>: {submodels.length} Teilmodelle mit Semantic ID aus der Vorlage
            {v.empty.length ? `; ${v.empty.length} Felder noch ohne Wert.` : '.'}
          </Lead>
        }
      >
        <Findings views={views} ids={['C05']} tasks={tasks} />
      </Question>
    ),
    verdict: (
      <Verdict light={v.light} question="Ist der Produktpass erzeugt?" answer={v.answer} statement={v.statement}>
        <KV
          rows={[
            { label: 'Format', value: `Asset Administration Shell · ${TEMPLATE.name}` },
            ...(run.dppVersion ? [{ label: 'DPP-Version', value: run.dppVersion }] : []),
            { label: 'Teilmodelle', value: counts.map(([l, n]) => `${n} ${FILL_LABEL[l]}`).join(' · ') },
            ...(v.empty.length ? [{ label: 'Wird nachgeliefert', value: v.empty.join(', ') }] : []),
            { label: 'Weiter mit', value: '05 Share – DPP bereitstellen' },
          ]}
        />
      </Verdict>
    ),
  };
  return (
    <ResultColumn
      blocks={BLOCKS}
      content={content}
      done={done}
      view={view}
      emptyIcon="box"
      emptyText={EMPTY_TEXT}
      highlights={createHighlights(run)}
      // Nächster Schritt: Die Option für 05 Share wird hier gewählt, solange Share noch nicht läuft.
      intro={modeOpen ? <ModeChoice run={run} open onMode={onMode} legend="Nächster Schritt: Bereitstellungsoption für 05 Share wählen" /> : undefined}
    />
  );
}
