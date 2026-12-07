import type { ReactNode } from 'react';
import { Icon } from '../../components/ui/Icon';
import { detailFor } from './fixtures';
import type { StageView } from './presentation';
import { Amp, Chip, doneChecker, KV, Lead, Question, ResultColumn, Verdict } from './ResultColumn';
import { APPLICABILITY_LABEL, CATEGORY_LABEL, fmtDate, ROLE_LABEL, SOURCE_KIND_LABEL, type Assessment, type Obligation } from './regulatory/model';
import { assessmentFor } from './regulatory/mock';
import {
  deadlines,
  legalBasis,
  LIGHT,
  LIGHT_LABEL,
  LIGHT_ORDER,
  lightCounts,
  passVerdict,
  regHighlights,
  RESULT_BLOCKS,
  sourceText,
  sourceTone,
  type ResultBlockId,
} from './regulatory/view';
import type { WorkflowDemoState } from './types';

/**
 * Rechte Spalte der Stufe 01 (Understand), geordnet nach den Fragen eines Kunden zur
 * Regulatorik: Produkt und Rolle → Vorschriften → Pflichten → Fristen → Passinhalt →
 * Offenes → Fazit zur Passpflicht. Sichtbar sind je Frage nur die Kurzantwort; die Details
 * öffnen sich bei Bedarf. Ampel = Betroffenheit (Rot Pflicht, Gelb Klärung, Grau später,
 * Grün nicht betroffen). Freigabe über dieselben To-do-Abschlüsse wie die Mitte.
 */

type Done = (id: string) => boolean;

const missing = (v: string | undefined, text = 'nicht angegeben') => v ?? <Chip tone="warn">{text}</Chip>;

function ContextBlock({ a, done }: { a: Assessment; done: Done }) {
  const p = a.productContext;
  const c = a.companyContext;
  const rows: { label: string; value: ReactNode }[] = [];
  if (done('R01')) {
    rows.push(
      { label: 'Produkt', value: `${p.name} · ${p.revision}` },
      { label: 'Produkt-ID', value: p.productId },
      { label: 'Objekttyp (PDM)', value: p.objectType },
    );
  }
  if (done('R02')) {
    rows.push(
      { label: 'Regulatorische Kategorie', value: p.category ? `${CATEGORY_LABEL[p.category]} (abgeleitet)` : missing(undefined, 'nicht bestimmbar') },
      { label: 'Geplantes Inverkehrbringen', value: p.plannedPlacementDate ? fmtDate(p.plannedPlacementDate) : missing(undefined, 'fehlt') },
    );
  }
  if (done('R03')) {
    rows.push(
      { label: 'Unternehmen', value: `${c.name} · ${c.companyId}` },
      { label: 'Unternehmenstyp', value: `${c.businessDescription} (Geschäftsbeschreibung)` },
      { label: 'Rechtliche Rolle', value: `${ROLE_LABEL[c.role]}${c.roleConfirmed ? ' (im Szenario bestätigt)' : ''}` },
      { label: 'Tätigkeit', value: c.activityLabel },
      { label: 'Zielmarkt', value: a.marketContext.market },
      { label: 'Größen-/Umsatzkriterium', value: c.dueDiligenceSize ? (c.dueDiligenceSize === 'met' ? 'erfüllt' : 'nicht erfüllt') : missing(undefined) },
    );
  }
  const summary =
    done('R02') && done('R03') && p.category ? (
      <Lead>
        Die {p.name} ist eine <strong>{CATEGORY_LABEL[p.category]}</strong>; {c.name} ist <strong>{ROLE_LABEL[c.role]}</strong> im Markt{' '}
        {a.marketContext.market}.
      </Lead>
    ) : (
      <Lead>
        Produkt erkannt: <strong>{p.name} · {p.revision}</strong> – Einordnung von Produkt und Rolle läuft.
      </Lead>
    );
  return (
    <Question summary={summary}>
      <KV rows={rows} />
    </Question>
  );
}

function LegalBlock({ a, done }: { a: Assessment; done: Done }) {
  const bases = legalBasis(a);
  const drafts = a.sourceChecks.filter((s) => s.retrieval === 'retrieved' && s.source?.legalStatus === 'draft').length;
  const nonBinding = a.sourceChecks.filter((s) => s.source && !s.source.binding).length;
  const gaps = a.coverage.expected - a.coverage.retrieved;
  return (
    <Question
      summary={
        <Lead>
          {bases.length === 1 ? 'Ein Rechtsakt bestimmt' : `${bases.length} Rechtsakte bestimmen`} Ihre Pflichten:{' '}
          <strong>{bases.map((b) => b.check.source?.short ?? b.check.id).join(' und ')}</strong>
          {done('R05') && drafts > 0 ? ` – ${drafts} weiterer Rechtsakt ist noch im Entwurf.` : '.'}
        </Lead>
      }
    >
      <ul className="wf-reg__list">
        {bases.map((b) => (
          <li key={b.check.id} className="wf-reg__item">
            <div className="wf-reg__line">
              <strong>{b.check.source?.short ?? b.check.id}</strong>
              <span className="wf-reg__sub">{b.check.source ? SOURCE_KIND_LABEL[b.check.source.kind] : ''}</span>
            </div>
            <span className="wf-reg__sub">
              {b.refs}
              {b.check.source?.celex ? ` · CELEX ${b.check.source.celex}` : ''}
            </span>
            {b.crossRefs && <span className="wf-reg__sub">Querverweise: {b.crossRefs}</span>}
            {done('R05') && <span className="wf-reg__sub">Rechtsstand: {sourceText(b.check)}</span>}
            <span className="wf-reg__rel">
              {done('R07') ? <Chip tone={b.tone}>{b.relevance}</Chip> : <Chip tone="neutral">Kandidat – Anwendbarkeit folgt in R07</Chip>}
            </span>
          </li>
        ))}
      </ul>

      {done('R06') &&
        a.changeImpacts.map(({ change, affectedRequirementIds, activated }) => {
          const act = a.sourceChecks.find((s) => s.id === change.sourceId)?.source?.short ?? change.sourceId;
          const target = a.obligations.find((o) => o.ruleId === change.ruleId);
          return (
            <div key={change.id} className="wf-reg__change">
              <div className="wf-reg__line">
                <strong>Erkannte Änderung · {act}</strong>
                <Chip tone={activated ? 'info' : 'open'}>{activated ? 'fachlich freigegeben' : 'Freigabe ausstehend'}</Chip>
              </div>
              <span className="wf-reg__sub">
                {change.ref} · {change.subject}
              </span>
              <div className="wf-reg__delta">
                <span>
                  <small>bisher</small>
                  <s>{change.before}</s>
                </span>
                <Icon name="arrow" size={16} />
                <span>
                  <small>geändert</small>
                  <strong>{change.after}</strong>
                </span>
              </div>
              <span className="wf-reg__sub">
                Regel {change.ruleId}: {change.ruleVersionBefore} → {change.ruleVersionAfter} · betroffen: {affectedRequirementIds.join(', ')}
              </span>
              <span className="wf-reg__sub">
                Anwendbarkeit für das Unternehmen: {done('R07') && target ? APPLICABILITY_LABEL[target.status] : 'wird in R07 separat bewertet'}
              </span>
            </div>
          );
        })}

      {done('R05') && (
        <details className="wf-reg__more">
          <summary>Rechtsstand und Quellen ({a.sourceChecks.length})</summary>
          <KV
            rows={[
              { label: 'Prüfzeitpunkt', value: fmtDate(a.assessmentDate) },
              {
                label: 'Quellenabdeckung',
                value: <Chip tone={gaps ? 'open' : 'info'}>{`${a.coverage.retrieved} von ${a.coverage.expected} · relativ zum Prüfumfang`}</Chip>,
              },
              { label: 'Aktualität', value: <Chip tone={drafts ? 'warn' : 'info'}>{drafts ? `${drafts} Rechtsakt im Entwurf` : 'kein Entwurf offen'}</Chip> },
              { label: 'Nicht rechtsverbindlich', value: `${nonBinding} Referenzen (Norm, konsolidierte Fassung, Entwurf)` },
            ]}
          />
          <ul className="wf-reg__list">
            {a.sourceChecks.map((s) => (
              <li key={s.id} className="wf-reg__item">
                <div className="wf-reg__line">
                  <strong>{s.source?.short ?? s.id}</strong>
                  <Chip tone={sourceTone(s)}>{s.source ? SOURCE_KIND_LABEL[s.source.kind] : 'fehlt'}</Chip>
                </div>
                <span className="wf-reg__sub">{sourceText(s)}</span>
                <span className="wf-reg__sub">
                  Herkunft: {s.source?.origin ?? '–'} · Abgleich {fmtDate(s.checkedAt)}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="wf-reg__scope">Prüfumfang: Regelbasis Batteriepass {a.ruleSetVersion} – keine Aussage zu sonstiger Unternehmensregulatorik.</p>
    </Question>
  );
}

function ObligationItem({ o }: { o: Obligation }) {
  return (
    <li className="wf-reg__item">
      <details>
        <summary className="wf-reg__line">
          <span>
            {o.title} <small>({o.legalRef})</small>
          </span>
          <Chip tone="neutral">{APPLICABILITY_LABEL[o.status]}</Chip>
        </summary>
        <span className="wf-reg__sub">{o.reason}</span>
        <span className="wf-reg__sub">
          Verantwortlich: {o.responsible} · Regel {o.ruleId} {o.ruleVersion}
        </span>
      </details>
    </li>
  );
}

function ObligationsBlock({ a }: { a: Assessment }) {
  const counts = lightCounts(a.obligations);
  return (
    <Question
      summary={
        <Lead light={counts.red ? 'red' : undefined}>
          <strong>{counts.red} Pflichten</strong> mit Handlungsbedarf
          {counts.yellow ? `, ${counts.yellow} noch zu klären` : ''}
          {counts.grey ? `, ${counts.grey} später` : ''}
          {counts.green ? ` – ${counts.green} betreffen Sie nicht` : ''}.
        </Lead>
      }
    >
      {LIGHT_ORDER.filter((l) => counts[l] > 0).map((l) => {
        const items = a.obligations.filter((o) => LIGHT[o.status] === l);
        const list = (
          <ul className="wf-reg__list">
            {items.map((o) => (
              <ObligationItem key={o.id} o={o} />
            ))}
          </ul>
        );
        // „Nicht betroffen“ ist für den Kunden nachrangig und startet zugeklappt.
        return l === 'green' ? (
          <details key={l} className="wf-q__group">
            <summary>
              <Amp light={l}>{LIGHT_LABEL[l]}</Amp> <span className="wf-q__count">{items.length}</span>
            </summary>
            {list}
          </details>
        ) : (
          <div key={l} className="wf-q__group">
            <h4 className="wf-reg__h4">
              <Amp light={l}>{LIGHT_LABEL[l]}</Amp> <span className="wf-q__count">{items.length}</span>
            </h4>
            {list}
          </div>
        );
      })}
    </Question>
  );
}

function DeadlinesBlock({ a }: { a: Assessment }) {
  const items = deadlines(a);
  const next = items.find((d) => d.light === 'red' && d.date >= a.assessmentDate);
  return (
    <Question
      summary={
        next ? (
          <Lead light="red">
            Nächste Pflichtfrist: <strong>{fmtDate(next.date)}</strong> – {next.label}
            {next.more > 0 ? ` (+${next.more} weitere)` : ''}.
          </Lead>
        ) : (
          <Lead>Keine Pflichtfrist offen.</Lead>
        )
      }
    >
      <ol className="wf-reg__timeline">
        {items.map((d) => (
          <li key={`${d.date}-${d.label}`} className={`wf-reg__tick wf-reg__tick--${d.light ?? 'ctx'}`}>
            <time dateTime={d.date}>{fmtDate(d.date)}</time>
            <span>
              {d.label}
              {d.more > 0 && <small> (+{d.more} weitere mit gleicher Frist)</small>}
              {d.light && <small className="wf-reg__tick-l"> · {LIGHT_LABEL[d.light]}</small>}
            </span>
          </li>
        ))}
      </ol>
    </Question>
  );
}

function RequirementsBlock({ a, done, handedOver }: { a: Assessment; done: Done; handedOver: boolean }) {
  const total = a.requirements.length;
  const counts = lightCounts(a.requirements);
  const categories = [...new Set(a.requirements.map((r) => r.category))];
  const summary = LIGHT_ORDER.filter((l) => counts[l] > 0)
    .map((l) => `${counts[l]} ${LIGHT_LABEL[l]}`)
    .join(' · ');
  return (
    <Question
      summary={
        <Lead light={counts.red ? 'red' : undefined}>
          <strong>{counts.red} von {total} Anforderungen</strong> müssen in den Batteriepass bzw. umgesetzt werden.
        </Lead>
      }
    >
      <div className="wf-reg__bar" role="img" aria-label={`${total} Anforderungen: ${summary}`}>
        {LIGHT_ORDER.filter((l) => counts[l] > 0).map((l) => (
          <span key={l} className={`wf-reg__seg wf-amp-seg--${l}`} style={{ flexGrow: counts[l] }} />
        ))}
      </div>
      <ul className="wf-reg__legend">
        {LIGHT_ORDER.filter((l) => counts[l] > 0).map((l) => (
          <li key={l}>
            <Amp light={l}>
              <strong>{counts[l]}</strong> {LIGHT_LABEL[l]}
            </Amp>
          </li>
        ))}
      </ul>
      <ul className="wf-reg__cats">
        {categories.map((cat) => {
          const items = a.requirements.filter((r) => r.category === cat);
          const c = lightCounts(items);
          return (
            <li key={cat} title={LIGHT_ORDER.filter((l) => c[l]).map((l) => `${c[l]} ${LIGHT_LABEL[l]}`).join(' · ')}>
              {cat} <strong>{items.length}</strong>
            </li>
          );
        })}
      </ul>
      <details className="wf-reg__more">
        <summary>Einzelanforderungen ({total})</summary>
        <ul className="wf-reg__list">
          {a.requirements.map((r) => (
            <li key={r.id} className="wf-reg__item">
              <details>
                <summary className="wf-reg__line">
                  <span>
                    <span className="wf-task__id">{r.id}</span>
                    {r.title}
                  </span>
                  <Amp light={LIGHT[r.status]}>{APPLICABILITY_LABEL[r.status]}</Amp>
                </summary>
                <KV
                  rows={[
                    { label: 'Rechtsgrundlage', value: r.legalRef },
                    { label: 'Regel', value: `${r.obligationId.replace('OBL-', '')} ${r.ruleVersion}` },
                    { label: 'Bedingung', value: r.condition },
                    { label: 'Begründung', value: r.reason },
                    { label: 'Ab', value: r.applicableFrom ? fmtDate(r.applicableFrom) : 'offen' },
                    { label: 'Ebene', value: r.level },
                    { label: 'Zugriffsklasse', value: r.access },
                    { label: 'Datenfeld / Nachweis', value: r.field },
                    { label: 'Verantwortlich', value: r.responsible },
                    ...(r.openPoints.length ? [{ label: 'Offen', value: r.openPoints.join(' · ') }] : []),
                  ]}
                />
              </details>
            </li>
          ))}
        </ul>
      </details>
      {done('R09') && (
        <details className="wf-reg__more">
          <summary>Anforderungskatalog {a.catalogVersion}</summary>
          <KV
            rows={[
              { label: 'Katalog', value: a.catalogId },
              { label: 'Version', value: a.catalogVersion },
              { label: 'Produkt / Revision', value: `${a.productId} · ${a.productRevision}` },
              { label: 'Unternehmen / Markt', value: `${a.companyId} · ${a.marketContext.market}` },
              { label: 'Bewertungsstichtag', value: fmtDate(a.assessmentDate) },
              { label: 'Regelbasis', value: `Batteriepass ${a.ruleSetVersion}` },
              { label: 'Anforderungen', value: `${total} · ${summary}` },
              {
                label: 'Übergabe',
                value: <Chip tone="info">{handedOver ? 'an 02 Connect übergeben (Datenbeschaffung)' : 'bereit zur Übergabe an 02 Connect'}</Chip>,
              },
            ]}
          />
        </details>
      )}
    </Question>
  );
}

const ISSUE_KIND: Record<Assessment['openIssues'][number]['kind'], string> = {
  context: 'Produkt- oder Unternehmensangabe',
  source: 'Rechtsquelle',
  rule: 'Anforderung',
};

function OpenBlock({ a }: { a: Assessment }) {
  const verdict = passVerdict(a);
  return (
    <Question
      summary={
        <Lead light={a.openIssues.length ? 'yellow' : 'green'}>
          {a.openIssues.length ? `${a.openIssues.length} Punkte sind offen` : 'Keine offenen Punkte'}
          {verdict?.answer === 'Ja' && a.openIssues.length ? ' – die Batteriepass-Pflicht selbst ist eindeutig bewertet.' : '.'}
        </Lead>
      }
    >
      <ul className="wf-reg__list">
        {a.openIssues.map((i) => (
          <li key={i.id} className="wf-reg__item">
            <div className="wf-reg__line">
              <span>{i.text}</span>
              <Amp light="yellow">{ISSUE_KIND[i.kind]}</Amp>
            </div>
          </li>
        ))}
      </ul>
    </Question>
  );
}

function VerdictBlock({ a }: { a: Assessment }) {
  const v = passVerdict(a);
  if (!v) return null;
  const act = a.sourceChecks.find((s) => s.id === v.obligation.actId)?.source?.short;
  return (
    <Verdict light={v.light} question="Ist ein Batteriepass Pflicht?" answer={v.answer} statement={v.statement}>
      <KV
        rows={[
          { label: 'Pflichtenträger', value: v.obligation.responsible },
          { label: 'Rechtsgrundlage', value: `${act ?? ''} ${v.obligation.legalRef}`.trim() },
          ...(v.obligation.applicableFrom ? [{ label: 'Gilt ab', value: fmtDate(v.obligation.applicableFrom) }] : []),
          { label: 'Begründung', value: v.obligation.reason },
          ...(v.together.length ? [{ label: 'Gilt zusammen mit', value: v.together.map((o) => `${o.title} (${o.legalRef})`).join(' · ') }] : []),
        ]}
      />
      {v.caveats.length > 0 && (
        <>
          <h4 className="wf-reg__h4">Zu beachten (nicht Teil der Passpflicht)</h4>
          <ul className="wf-reg__list">
            {v.caveats.map((o) => (
              <li key={o.id} className="wf-reg__item">
                <div className="wf-reg__line">
                  <span>{o.title}</span>
                  <Amp light={LIGHT[o.status]}>{APPLICABILITY_LABEL[o.status]}</Amp>
                </div>
                <span className="wf-reg__sub">{o.reason}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Verdict>
  );
}

const EMPTY_TEXT: Record<StageView['mode'], string> = {
  preview: 'Dieser Schritt wurde in diesem Run noch nicht erreicht.',
  ready: 'Die Befunde erscheinen hier, sobald die Analyse sie freigibt.',
  live: 'Die Analyse startet – erste Befunde folgen nach dem Abruf der Produktstammdaten.',
  done: '',
};

export function RegulatoryResult({ run, view }: { run: WorkflowDemoState; view: StageView }) {
  const a = assessmentFor(run.scenario);
  const done = doneChecker(detailFor(run, '01').tasks, view);
  const content: Record<ResultBlockId, ReactNode> = {
    context: <ContextBlock a={a} done={done} />,
    legal: <LegalBlock a={a} done={done} />,
    obligations: <ObligationsBlock a={a} />,
    deadlines: <DeadlinesBlock a={a} />,
    requirements: <RequirementsBlock a={a} done={done} handedOver={run.status['01'] === 'completed'} />,
    open: <OpenBlock a={a} />,
    verdict: <VerdictBlock a={a} />,
  };
  return (
    <ResultColumn blocks={RESULT_BLOCKS} content={content} done={done} view={view} emptyIcon="scale" emptyText={EMPTY_TEXT} highlights={regHighlights(a)} />
  );
}
