import type { ReactNode } from 'react';
import { detailFor, STEP_DETAIL } from './fixtures';
import { datasetFor } from './integration/mock';
import { COVERAGE_LABEL, COVERAGE_ORDER } from './integration/model';
import { COVERAGE_LIGHT, coverageText, fmtValue, PCF_STATUS_LABEL } from './integration/view';
import type { StageView } from './presentation';
import { exceptionHighlights, trustHighlights, trustVerdict, trustViewsFor } from './quality';
import { Amp, doneChecker, Findings as TaskFindings, KV, Lead, Question, ResultColumn, Verdict } from './ResultColumn';
import type { TodoView } from './regulatory/view';
import type { WorkflowDemoState } from './types';

/**
 * Rechte Spalte des Kapitels Trust, geordnet nach den Fragen eines Kunden zur Datenqualität.
 * Stufe 04 (Qualität & Plausibilität prüfen) endet mit dem Fazit zur Freigabe, Stufe 05
 * (Abweichung prüfen) mit dem Fazit zur Entscheidung. Sichtbar ist je Frage die Kurzantwort;
 * die Details sind dieselben Befunde wie unter „Details“ in der Mitte (Q01–Q07, K01–K05).
 * Ampel = Datenstatus wie bei Connect (Grün in Ordnung, Gelb offen, Grau Berechnung folgt,
 * Rot blockiert bzw. nicht eindeutig).
 */

const QUALITY_BLOCKS = [
  { id: 'catalog', title: 'Erfüllen die Daten den Anforderungskatalog?', dependsOnTodoIds: ['Q01'] },
  { id: 'cleanup', title: 'Sind Einheiten und Mehrfachangaben bereinigt?', dependsOnTodoIds: ['Q02', 'Q04'] },
  { id: 'pcf', title: 'Ist der CO₂-Fußabdruck belastbar?', dependsOnTodoIds: ['Q03'] },
  { id: 'plausibility', title: 'Stimmen Berechnungen und Werte?', dependsOnTodoIds: ['Q05', 'Q06'] },
  { id: 'open', title: 'Was ist noch offen?', dependsOnTodoIds: ['Q07'] },
  { id: 'verdict', title: 'Fazit: Freigabe für den Produktpass?', dependsOnTodoIds: ['Q07'] },
] as const;

const EXCEPTION_BLOCKS = [
  { id: 'conflict', title: 'Worum geht die Abweichung?', dependsOnTodoIds: ['K01'] },
  { id: 'evidence', title: 'Welche Belege gibt es?', dependsOnTodoIds: ['K02', 'K03'] },
  { id: 'decision', title: 'Fazit: Ist die Abweichung entschieden?', dependsOnTodoIds: ['K04', 'K05'] },
] as const;

const TASKS = [...STEP_DETAIL['04'].tasks, ...STEP_DETAIL['05'].tasks];

const Findings = ({ views, ids }: { views: Record<string, TodoView>; ids: readonly string[] }) => (
  <TaskFindings views={views} ids={ids} tasks={TASKS} />
);

const EMPTY_TEXT: Record<StageView['mode'], string> = {
  preview: 'Dieser Schritt wurde in diesem Run noch nicht erreicht.',
  ready: 'Die Prüfergebnisse erscheinen hier, sobald die Prüfungen sie freigeben.',
  live: 'Die Prüfung startet – erste Ergebnisse folgen nach dem Abgleich mit dem Anforderungskatalog.',
  done: '',
};

function QualityResult({ run, view }: { run: WorkflowDemoState; view: StageView }) {
  const done = doneChecker(detailFor(run, '04').tasks, view);
  const d = datasetFor(run);
  const views = trustViewsFor(run);
  const attrs = d.consolidatedAttributes;
  const c = d.coverage;
  const converted = attrs.filter((a) => a.transformation?.includes('Einheit')).length;
  const redundant = attrs.filter((a) => a.transformation?.includes('übereinstimmend')).length;
  const pcf = d.pcfAssessment;
  const pcfReady = pcf.calculationStatus === 'result_available';
  const mass = attrs.find((a) => a.targetAttribute === 'battery.mass');
  const conflicts = attrs.filter((a) => a.status === 'conflicting');
  const v = trustVerdict(run);
  const open = c.total - c.available;

  const content: Record<(typeof QUALITY_BLOCKS)[number]['id'], ReactNode> = {
    catalog: (
      <Question
        summary={
          <Lead light={open ? 'yellow' : 'green'}>
            <strong>{c.total} Datenpunkte</strong> gegen Katalog {d.catalogVersion} geprüft – {c.available} verfügbar
            {open ? `, ${open} noch offen.` : '.'}
          </Lead>
        }
      >
        <div className="wf-reg__bar" role="img" aria-label={`${c.total} Datenpunkte: ${coverageText(c)}`}>
          {COVERAGE_ORDER.filter((s) => c[s] > 0).map((s) => (
            <span key={s} className={`wf-reg__seg wf-amp-seg--${COVERAGE_LIGHT[s]}`} style={{ flexGrow: c[s] }} />
          ))}
        </div>
        <ul className="wf-reg__legend">
          {COVERAGE_ORDER.map((s) => (
            <li key={s}>
              <Amp light={COVERAGE_LIGHT[s]}>
                <strong>{c[s]}</strong> {COVERAGE_LABEL[s]}
              </Amp>
            </li>
          ))}
        </ul>
        <KV
          rows={[
            { label: 'Anforderungskatalog', value: `${d.catalogVersion} · ${d.catalogId}` },
            { label: 'Datensatz', value: d.datasetVersion },
          ]}
        />
      </Question>
    ),
    cleanup: (
      <Question
        summary={
          <Lead light="green">
            {done('Q02') && (
              <>
                <strong>{converted} Mengenangabe{converted === 1 ? '' : 'n'}</strong> umgerechnet (Rohwerte erhalten)
              </>
            )}
            {done('Q02') && done('Q04') && ', '}
            {done('Q04') && (
              <>
                <strong>{redundant} Doppelangaben</strong> einmal gezählt, {d.idMappings.length} Objekt-IDs quellübergreifend zugeordnet
              </>
            )}
            .
          </Lead>
        }
      >
        <Findings views={views} ids={['Q02', 'Q04'].filter(done)} />
      </Question>
    ),
    pcf: (
      <Question
        summary={
          <Lead light={pcfReady ? 'green' : 'yellow'}>
            {pcfReady ? (
              <>
                PCF liegt vor: <strong>{fmtValue(pcf.resultValue, pcf.resultUnit)}</strong>; Methodik geprüft.
              </>
            ) : (
              <>
                <strong>Noch nicht belastbar</strong> – Methodik geprüft,{' '}
                {pcf.inputGaps.length ? `es fehlt: ${pcf.inputGaps.map((g) => g.label).join(', ')}` : `Status: ${PCF_STATUS_LABEL[pcf.calculationStatus]}`}.
              </>
            )}
          </Lead>
        }
      >
        <Findings views={views} ids={['Q03']} />
      </Question>
    ),
    plausibility: (
      <Question
        summary={
          <Lead light={v.escalated.length ? 'red' : conflicts.length ? 'yellow' : 'green'}>
            {done('Q05') && mass && (
              <>
                Gesamtmasse <strong>{fmtValue(mass.value, mass.unit)}</strong> berechnet
                {done('Q06') ? '; ' : '.'}
              </>
            )}
            {done('Q06') &&
              (v.escalated.length
                ? `${v.escalated.length} Abweichung nicht eindeutig (${v.escalated.join(', ')}) – Klärung durch den Fachbereich.`
                : conflicts.length
                  ? [
                      v.decided.length ? `${v.decided.join(', ')} vom Fachbereich entschieden` : '',
                      conflicts.length > v.decided.length
                        ? `${conflicts.length - v.decided.length} ${conflicts.length - v.decided.length === 1 ? 'Abweichung' : 'Abweichungen'} über die führende Quelle geklärt`
                        : '',
                    ]
                      .filter(Boolean)
                      .join(', ') + ' – Alternativen dokumentiert.'
                  : 'alle Werte plausibel.')}
          </Lead>
        }
      >
        <Findings views={views} ids={['Q05', 'Q06'].filter(done)} />
      </Question>
    ),
    open: (
      <Question
        summary={
          <Lead light={v.pending.length ? 'yellow' : 'green'}>
            {v.pending.length ? (
              <>
                <strong>{v.pending.length} Angaben</strong> werden nachgeliefert (extern angefragt oder nicht gefunden) – keine davon blockiert.
              </>
            ) : (
              'Keine offenen Angaben.'
            )}
          </Lead>
        }
      >
        <Findings views={views} ids={['Q07']} />
      </Question>
    ),
    verdict: (
      <Verdict light={v.light} question="Ist der Datenstand für den Produktpass freigegeben?" answer={v.answer} statement={v.statement}>
        <KV
          rows={[
            { label: 'Datensatz', value: d.datasetVersion },
            { label: 'Geprüft gegen', value: `Anforderungskatalog ${d.catalogVersion}` },
            ...(v.escalated.length ? [{ label: 'In Klärung', value: <Amp light="red">{v.escalated.join(', ')}</Amp> }] : []),
            ...(v.pending.length ? [{ label: 'Wird nachgeliefert', value: v.pending.join(', ') }] : []),
            { label: 'Weiter mit', value: v.escalated.length ? '„Abweichung prüfen“ (Fachbereich)' : '04 Create – DPP erzeugen' },
          ]}
        />
      </Verdict>
    ),
  };
  return (
    <ResultColumn blocks={QUALITY_BLOCKS} content={content} done={done} view={view} emptyIcon="shield" emptyText={EMPTY_TEXT} highlights={trustHighlights(run)} />
  );
}

function ExceptionResult({ run, view }: { run: WorkflowDemoState; view: StageView }) {
  const done = doneChecker(detailFor(run, '05').tasks, view);
  const views = trustViewsFor(run);
  const deviation = views.K01?.findings.find((f) => f.label === 'Abweichung')?.value;
  const decided = views.K04?.findings.find((f) => f.label === 'Festgelegter Wert')?.value;

  const content: Record<(typeof EXCEPTION_BLOCKS)[number]['id'], ReactNode> = {
    conflict: (
      <Question
        summary={
          <Lead light="yellow">
            {views.K01?.summary}
            {deviation ? ` – Abweichung ${deviation}.` : '.'}
          </Lead>
        }
      >
        <Findings views={views} ids={['K01']} />
      </Question>
    ),
    evidence: (
      <Question
        summary={
          <Lead light={done('K03') ? 'green' : 'yellow'}>
            {views.K02?.summary}
            {done('K03') ? `; ${views.K03?.summary}.` : ' – Beleg wird geprüft.'}
          </Lead>
        }
      >
        <Findings views={views} ids={['K02', 'K03'].filter(done)} />
      </Question>
    ),
    decision: (
      <Verdict
        light={done('K04') ? 'green' : 'yellow'}
        question="Ist die Abweichung entschieden?"
        answer={done('K04') ? 'Ja' : 'Noch nicht'}
        statement={done('K04') ? `Gültiger Wert: ${decided} – ${done('K05') ? 'Entscheidung protokolliert; ' : ''}weiter mit erneuter Prüfung.` : 'Der Fachbereich prüft die Belege.'}
      >
        <Findings views={views} ids={['K04', 'K05'].filter(done)} />
        <p className="wf-reg__scope">Keine direkte Veröffentlichung aus dem Ausnahmezweig – nach der Entscheidung folgt die erneute Qualitätsprüfung.</p>
      </Verdict>
    ),
  };
  return (
    <ResultColumn blocks={EXCEPTION_BLOCKS} content={content} done={done} view={view} emptyIcon="users" emptyText={EMPTY_TEXT} highlights={exceptionHighlights(run)} />
  );
}

export function TrustResult({ stage, run, view }: { stage: '04' | '05'; run: WorkflowDemoState; view: StageView }) {
  return stage === '04' ? <QualityResult run={run} view={view} /> : <ExceptionResult run={run} view={view} />;
}
