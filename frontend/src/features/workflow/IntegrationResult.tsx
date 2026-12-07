import type { ReactNode } from 'react';
import { STEP_DETAIL } from './fixtures';
import { datasetFor, NOT_CONNECTED } from './integration/mock';
import { ACQUISITION_LABEL, COVERAGE_LABEL, COVERAGE_ORDER, type ConsolidatedDataset, type SourceId } from './integration/model';
import {
  COVERAGE_LIGHT,
  coverageText,
  fmtValue,
  handoverVerdict,
  INTEGRATION_BLOCKS,
  integrationHighlights,
  PCF_STATUS_LABEL,
  sourceLabel,
  type IntegrationBlockId,
} from './integration/view';
import type { StageView } from './presentation';
import { REG_ASSESSMENT as A } from './regulatory/mock';
import { Amp, Chip, doneChecker, KV, Lead, Question, ResultColumn, Verdict } from './ResultColumn';
import type { WorkflowDemoState } from './types';

/**
 * Rechte Spalte der Stufe 02 (Connect), geordnet nach den Fragen eines Kunden zu seinen
 * Daten: Bedarf und Quellen → Systeme → gelesene Daten → CO₂-Fußabdruck → Zusammenführung →
 * Vollständigkeit → Fazit zur Übergabe. Sichtbar ist je Frage die Kurzantwort; Details auf
 * Wunsch. Ampel = Datenstatus (Grün vorhanden, Gelb offen, Grau Berechnung folgt, Rot fehlt
 * bzw. blockiert). Freigabe über dieselben To-do-Abschlüsse wie die Mitte; der Datensatz
 * ist nicht validiert, Abdeckung meint Verfügbarkeit, nicht Compliance.
 */

type Done = (id: string) => boolean;
type DS = ConsolidatedDataset;

function MappingBlock({ d, done }: { d: DS; done: Done }) {
  const attrs = d.consolidatedAttributes;
  const withoutSource = attrs.filter((x) => !x.sourceId).length;
  const summary = done('D03') ? (
    <Lead light={withoutSource ? 'yellow' : 'green'}>
      <strong>{attrs.length} Datenpunkte</strong> werden aus <strong>{d.sourceRegistry.length} Quellsystemen</strong> bezogen
      {withoutSource ? ` – ${withoutSource} haben noch keine führende Quelle.` : '; jeder hat eine führende Quelle.'}
    </Lead>
  ) : (
    <Lead>
      Anforderungskatalog {d.catalogVersion} übernommen: <strong>{attrs.length} Datenpunkte</strong> – die Quellen werden zugeordnet.
    </Lead>
  );
  return (
    <Question summary={summary}>
      <KV
        rows={[
          { label: 'Produkt', value: `${A.productContext.name} · ${d.productId} · ${d.productRevision}` },
          { label: 'Unternehmen', value: d.companyId },
          { label: 'Katalog', value: `${d.catalogId} · ${d.catalogVersion}` },
          { label: 'Datenanforderungen', value: `${attrs.length} im Umfang · ${d.separate.length} Katalogpunkte separat` },
        ]}
      />
      {done('D02') && !done('D03') && (
        <p className="wf-reg__sub">Konfigurierte Quellen: {d.sourceRegistry.map((s) => s.label).join(', ')} – Zuordnung läuft.</p>
      )}
      {done('D03') && (
        <>
          <h4 className="wf-reg__h4">Führende Quelle und Owner</h4>
          <ul className="wf-reg__list">
            {d.sourceRegistry.map((s) => (
              <li key={s.id} className="wf-reg__item">
                <div className="wf-reg__line">
                  <strong>{s.label}</strong>
                  <span className="wf-reg__sub">{attrs.filter((x) => x.sourceId === s.id).length} Attribute</span>
                </div>
                <span className="wf-reg__sub">Owner: {s.owner}</span>
              </li>
            ))}
            <li className="wf-reg__item">
              <div className="wf-reg__line">
                <strong>ohne führende Quelle</strong>
                <Chip tone="warn">{attrs.filter((x) => !x.sourceId).length} Attribute</Chip>
              </div>
            </li>
          </ul>
          <details className="wf-reg__more">
            <summary>Attribut → Quelle → Owner → Beschaffungsweg ({attrs.length})</summary>
            <ul className="wf-reg__list">
              {attrs.map((x) => (
                <li key={x.requirementId} className="wf-reg__item">
                  <span>
                    <span className="wf-task__id">{x.requirementId}</span>
                    {x.label}
                  </span>
                  <span className="wf-reg__sub">
                    {sourceLabel(d, x.sourceId)} · {x.owner} · {ACQUISITION_LABEL[x.acquisitionMode]} · {x.catalogRequirementId}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
    </Question>
  );
}

function SystemsBlock({ d }: { d: DS }) {
  const ok = d.sourceRegistry.filter((s) => s.availability === 'available' && s.readAccess).length;
  const total = d.sourceRegistry.length;
  return (
    <Question
      summary={
        <Lead light={ok === total ? 'green' : 'red'}>
          <strong>
            {ok} von {total} Systemen
          </strong>{' '}
          erreichbar und lesbar{ok < total ? ` – ${total - ok} nicht verfügbar` : ''}; {NOT_CONNECTED.length} weitere sind noch nicht angebunden.
        </Lead>
      }
    >
      <ul className="wf-reg__list">
        {d.sourceRegistry.map((s) => {
          const reachable = s.availability === 'available' && s.readAccess;
          return (
            <li key={s.id} className="wf-reg__item">
              <div className="wf-reg__line">
                <strong>{s.label}</strong>
                <Amp light={reachable ? 'green' : 'red'}>{reachable ? 'erreichbar · lesend' : 'nicht verfügbar'}</Amp>
              </div>
              <span className="wf-reg__sub">
                {s.system} · {s.adapter}
              </span>
            </li>
          );
        })}
        <li className="wf-reg__scope">Noch nicht angebunden: {NOT_CONNECTED.join(', ')}.</li>
      </ul>
    </Question>
  );
}

const EXTRACT_TODOS: [string, SourceId][] = [
  ['D05', 'pdm'],
  ['D06', 'erp'],
  ['D07', 'scm'],
  ['D08', 'excel'],
];

function ExtractedBlock({ d, done }: { d: DS; done: Done }) {
  const read = EXTRACT_TODOS.filter(([todo]) => done(todo)).map(([, id]) => id);
  const records = read.reduce((n, id) => n + (d.sourceRuns.find((r) => r.sourceId === id)?.records ?? 0), 0);
  return (
    <Question
      summary={
        <Lead light={read.length ? 'green' : undefined}>
          <strong>{records} Datensätze</strong> aus {read.length} {read.length === 1 ? 'Quelle' : 'Quellen'} gelesen ({read.map((id) => sourceLabel(d, id)).join(', ')}).
        </Lead>
      }
    >
      <ul className="wf-reg__list">
        {read.map((id) => {
          const run = d.sourceRuns.find((r) => r.sourceId === id);
          const assigned = d.consolidatedAttributes.filter((x) => x.sourceId === id && x.status !== 'not_found');
          return (
            <li key={id} className="wf-reg__item">
              <div className="wf-reg__line">
                <strong>{sourceLabel(d, id)}</strong>
                <span className="wf-reg__sub">
                  {run?.records ?? 0} Datensätze · {run?.objects.length ?? 0} Objekte
                </span>
              </div>
              <span className="wf-reg__sub">
                Beispiele:{' '}
                {assigned
                  .filter((x) => x.value !== null)
                  .slice(0, 3)
                  .map((x) => `${x.label} ${fmtValue(x.value, x.unit)}`)
                  .join(' · ') || '–'}
              </span>
              <span className="wf-reg__sub">{assigned.length} Datenanforderungen eindeutig zugeordnet</span>
            </li>
          );
        })}
      </ul>
    </Question>
  );
}

function PcfBlock({ d }: { d: DS }) {
  const p = d.pcfAssessment;
  const ready = p.calculationStatus === 'result_available';
  return (
    <Question
      summary={
        <Lead light={ready ? 'green' : 'yellow'}>
          {ready ? (
            <>
              PCF liegt vor: <strong>{fmtValue(p.resultValue, p.resultUnit)}</strong>.
            </>
          ) : (
            <>
              <strong>Noch kein PCF</strong> –{' '}
              {p.inputGaps.length ? `es fehlt: ${p.inputGaps.map((g) => g.label).join(', ')}` : PCF_STATUS_LABEL[p.calculationStatus]}.
            </>
          )}
        </Lead>
      }
    >
      <KV
        rows={[
          { label: 'Status', value: <Chip tone={ready ? 'ok' : 'warn'}>{PCF_STATUS_LABEL[p.calculationStatus]}</Chip> },
          { label: 'Modell / Werk', value: `${p.modelId} · ${p.plantId}` },
          { label: 'Methodik', value: p.methodVersion },
          { label: 'Systemgrenze', value: p.systemBoundary },
          { label: 'Funktionelle Einheit', value: p.functionalUnit },
          { label: 'Bezugszeitraum', value: p.referencePeriod },
          { label: 'Ergebnis', value: p.resultValue === null ? `kein freigegebener PCF (${p.resultUnit}, nicht berechnet)` : fmtValue(p.resultValue, p.resultUnit) },
          { label: 'Nachweis / Verifizierung', value: `${p.evidenceRefs.length ? p.evidenceRefs.join(', ') : 'keine Nachweise'} · ${p.verificationStatus}` },
        ]}
      />
      <h4 className="wf-reg__h4">Eingangsgrößen</h4>
      <ul className="wf-reg__list">
        {p.inputs.map((i) => (
          <li key={i.label} className="wf-reg__item">
            <div className="wf-reg__line">
              <span>{i.label}</span>
              <Chip tone={i.status === 'available' ? 'info' : 'open'}>{i.status === 'available' ? 'vorhanden' : 'fehlt'}</Chip>
            </div>
            <span className="wf-reg__sub">
              {sourceLabel(d, i.sourceId)} · {i.detail}
              {i.responsible ? ` · zuständig: ${i.responsible}` : ''}
            </span>
          </li>
        ))}
        <li className="wf-reg__scope">CCF (Unternehmensbilanz) wird nicht als Ersatz verwendet und nicht als Batteriepass-Feld ausgegeben.</li>
      </ul>
    </Question>
  );
}

function ConsolidationBlock({ d }: { d: DS }) {
  const converted = d.consolidatedAttributes.filter((x) => x.transformation?.includes('Einheit'));
  const conflicts = d.consolidatedAttributes.filter((x) => x.status === 'conflicting');
  return (
    <Question
      summary={
        <Lead light={conflicts.length ? 'yellow' : 'green'}>
          <strong>{d.idMappings.length} Objekte</strong> quellübergreifend zugeordnet, Einheiten harmonisiert
          {conflicts.length
            ? ` – ${conflicts.length} Werte widersprechen sich (${conflicts.map((c) => c.label).join(', ')}); Klärung in „Qualität & Plausibilität prüfen“.`
            : '; keine Widersprüche.'}
        </Lead>
      }
    >
      <h4 className="wf-reg__h4">ID-Mapping</h4>
      <ul className="wf-reg__list">
        {d.idMappings.map((m) => (
          <li key={m.label} className="wf-reg__item">
            <strong>{m.label}</strong>
            <span className="wf-reg__sub">{m.values.map((v) => `${sourceLabel(d, v.sourceId)}: ${v.id}`).join(' ↔ ')}</span>
          </li>
        ))}
      </ul>
      <KV
        rows={[
          { label: 'Revision', value: `${d.productRevision} konsistent` },
          { label: 'Werk', value: d.plantId },
          { label: 'Komponentenbezug', value: 'Batterie → Module → Zellen (Stückliste)' },
          { label: 'Einheiten', value: converted.map((x) => `${x.label}: ${x.transformation}`).join('; ') || 'keine Umrechnung' },
          { label: 'Rohdaten', value: `${d.rawRecords.length} Datensätze erhalten` },
        ]}
      />
      {conflicts.map((c) => (
        <div key={c.requirementId} className="wf-reg__change">
          <div className="wf-reg__line">
            <strong>Konflikt · {c.label}</strong>
            <Chip tone="warn">nicht aufgelöst</Chip>
          </div>
          <span className="wf-reg__sub">
            {c.alternatives.map((v) => `${sourceLabel(d, v.sourceId)} ${fmtValue(v.value, v.unit)} (${v.objectId})`).join(' ↔ ')}
          </span>
          <span className="wf-reg__sub">{c.note}</span>
        </div>
      ))}
    </Question>
  );
}

function CoverageBlock({ d }: { d: DS }) {
  const c = d.coverage;
  const blocking = d.openIssues.filter((i) => i.blocking).length;
  const open = c.total - c.available;
  return (
    <Question
      summary={
        <Lead light={blocking ? 'red' : open ? 'yellow' : 'green'}>
          <strong>
            {c.available} von {c.total} Datenpunkten
          </strong>{' '}
          verfügbar ({c.percentAvailable.toLocaleString('de-DE')} %)
          {open ? ` – ${open} offen${blocking ? `, davon ${blocking} blockierend` : ''}.` : '.'}
        </Lead>
      }
    >
      <div className="wf-reg__bar" role="img" aria-label={`${c.total} Datenanforderungen: ${coverageText(c)}`}>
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
      <p className="wf-reg__sub">
        Verfügbarkeit {c.available}/{c.total} = {c.percentAvailable.toLocaleString('de-DE')} % – eindeutige Datenanforderungen, Mehrfachquellen einmal
        gezählt; keine Aussage zu Compliance oder fachlicher Qualität.
      </p>
      <h4 className="wf-reg__h4">Offene Punkte ({d.openIssues.length})</h4>
      <ul className="wf-reg__list">
        {d.openIssues.map((i) => (
          <li key={i.id} className="wf-reg__item">
            <div className="wf-reg__line">
              <span>
                {i.text} <small>· {i.owner}</small>
              </span>
              <Amp light={i.blocking ? 'red' : 'yellow'}>{i.blocking ? 'blockierend' : 'offen'}</Amp>
            </div>
          </li>
        ))}
      </ul>
      <h4 className="wf-reg__h4">Separat geführt ({d.separate.length})</h4>
      <ul className="wf-reg__list">
        {d.separate.map((s) => (
          <li key={s.catalogRequirementId} className="wf-reg__item">
            <div className="wf-reg__line">
              <span>
                <span className="wf-task__id">{s.catalogRequirementId}</span>
                {s.title}
              </span>
              <Chip tone="neutral">{s.reason === 'future' ? 'zukünftig' : s.reason === 'undetermined' ? 'ungeklärt' : 'Nicht-Datenpflicht'}</Chip>
            </div>
            {s.attributes.map((x) => (
              <span key={x.requirementId} className="wf-reg__sub">
                {x.label}: {x.status === 'available' ? fmtValue(x.value, x.unit) : COVERAGE_LABEL[x.status]}
              </span>
            ))}
          </li>
        ))}
      </ul>
    </Question>
  );
}

function HandoverBlock({ d }: { d: DS }) {
  const blocking = d.openIssues.filter((i) => i.blocking).length;
  const v = handoverVerdict(d);
  return (
    <Verdict light={v.light} question="Ist der Datensatz bereit für die Qualitätsprüfung?" answer={v.answer} statement={v.statement}>
      {v.blocking.length > 0 && (
        <>
          <h4 className="wf-reg__h4">Blockierend</h4>
          <ul className="wf-reg__list">
            {v.blocking.map((t) => (
              <li key={t} className="wf-reg__item">
                <div className="wf-reg__line">
                  <span>{t}</span>
                  <Amp light="red">blockierend</Amp>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      <KV
        rows={[
          { label: 'Datensatz', value: `${d.datasetVersion} (Entwurf)` },
          { label: 'Bewertung / Katalog', value: `${d.assessmentId} · ${d.catalogVersion}` },
          { label: 'Produkt / Werk', value: `${d.productId} ${d.productRevision} · ${d.plantId}` },
          { label: 'Unternehmen', value: d.companyId },
          { label: 'Run-ID', value: d.runId ?? '–' },
          { label: 'Herkunft', value: `${d.rawRecords.length} Rohdatensätze, je Attribut Quelle und Quellobjekt` },
          { label: 'Offene Punkte', value: `${d.openIssues.length}${blocking ? `, davon ${blocking} blockierend` : ''}` },
          {
            label: 'Übergabe',
            value:
              d.handover === 'blocked' ? (
                <Chip tone="open">blockiert – Daten nachfordern</Chip>
              ) : (
                <Chip tone="info">bereit für „Qualität & Plausibilität prüfen“</Chip>
              ),
          },
        ]}
      />
    </Verdict>
  );
}

const EMPTY_TEXT: Record<StageView['mode'], string> = {
  preview: 'Dieser Schritt wurde in diesem Run noch nicht erreicht.',
  ready: 'Die Ergebnisse der Datenkonsolidierung erscheinen hier, sobald die To-dos sie freigeben.',
  live: 'Die Integration startet – erste Ergebnisse folgen nach der Übernahme des Anforderungskatalogs.',
  done: '',
};

export function IntegrationResult({ run, view }: { run: WorkflowDemoState; view: StageView }) {
  const d = datasetFor(run);
  const done = doneChecker(STEP_DETAIL['02'].tasks, view);
  const content: Record<IntegrationBlockId, ReactNode> = {
    mapping: <MappingBlock d={d} done={done} />,
    systems: <SystemsBlock d={d} />,
    extracted: <ExtractedBlock d={d} done={done} />,
    pcf: <PcfBlock d={d} />,
    consolidation: <ConsolidationBlock d={d} />,
    coverage: <CoverageBlock d={d} />,
    handover: <HandoverBlock d={d} />,
  };
  return (
    <ResultColumn
      blocks={INTEGRATION_BLOCKS}
      content={content}
      done={done}
      view={view}
      emptyIcon="database"
      emptyText={EMPTY_TEXT}
      highlights={integrationHighlights(d)}
    />
  );
}
