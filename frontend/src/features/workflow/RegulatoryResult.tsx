import type { ReactNode } from 'react';
import { Icon } from '../../components/ui/Icon';
import { STEP_DETAIL } from './fixtures';
import type { StageView } from './presentation';
import { Chip, doneChecker, KV, ResultColumn } from './ResultColumn';
import {
  APPLICABILITY_LABEL,
  APPLICABILITY_ORDER,
  CATEGORY_LABEL,
  countByStatus,
  fmtDate,
  ROLE_LABEL,
  SOURCE_KIND_LABEL,
} from './regulatory/model';
import { REG_ASSESSMENT as A, REG_INPUT } from './regulatory/mock';
import {
  countsText,
  deadlines,
  legalBasis,
  RESULT_BLOCKS,
  sourceText,
  sourceTone,
  STATUS_TONE,
  type ResultBlockId,
} from './regulatory/view';
import type { WorkflowDemoState } from './types';

/**
 * Rechte Spalte der Stufe 01: konkrete Befunde der regulatorischen Analyse,
 * kumulativ freigegeben über dieselben To-do-Abschlüsse wie die Mitte (keine
 * eigene Taktung). Keine Erfüllungs- oder Konformitätsaussage.
 */

const missing = (v: string | undefined, text = 'nicht angegeben') => v ?? <Chip tone="warn">{text}</Chip>;

function ContextBlock({ done }: { done: (id: string) => boolean }) {
  const p = A.productContext;
  const c = A.companyContext;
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
      { label: 'Zielmarkt', value: A.marketContext.market },
      { label: 'Größen-/Umsatzkriterium', value: c.dueDiligenceSize ? (c.dueDiligenceSize === 'met' ? 'erfüllt' : 'nicht erfüllt') : missing(undefined) },
    );
  }
  return <KV rows={rows} />;
}

function LegalBlock({ done }: { done: (id: string) => boolean }) {
  return (
    <ul className="wf-reg__list">
      {legalBasis(A).map((b) => (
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
      <li className="wf-reg__scope">
        Prüfumfang: Regelbasis Batteriepass {A.ruleSetVersion} – keine Aussage zu sonstiger Unternehmensregulatorik.
      </li>
    </ul>
  );
}

function CurrencyBlock({ done }: { done: (id: string) => boolean }) {
  const drafts = A.sourceChecks.filter((s) => s.retrieval === 'retrieved' && s.source?.legalStatus === 'draft').length;
  const nonBinding = A.sourceChecks.filter((s) => s.source && !s.source.binding).length;
  const gaps = A.coverage.expected - A.coverage.retrieved;
  return (
    <>
      <KV
        rows={[
          { label: 'Prüfzeitpunkt', value: `${fmtDate(A.assessmentDate)} (simuliert)` },
          {
            label: 'Quellenabdeckung',
            value: <Chip tone={gaps ? 'open' : 'info'}>{`${A.coverage.retrieved} von ${A.coverage.expected} · relativ zum Prüfumfang`}</Chip>,
          },
          {
            label: 'Aktualität',
            value: <Chip tone={drafts ? 'warn' : 'info'}>{drafts ? `${drafts} Rechtsakt im Entwurf` : 'kein Entwurf offen'}</Chip>,
          },
          { label: 'Nicht rechtsverbindlich', value: `${nonBinding} Referenzen (Norm, konsolidierte Fassung, Entwurf)` },
        ]}
      />
      <details className="wf-reg__more">
        <summary>Quellenregister ({A.sourceChecks.length})</summary>
        <ul className="wf-reg__list">
          {A.sourceChecks.map((s) => (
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

      {done('R06') &&
        A.changeImpacts.map(({ change, affectedRequirementIds, activated }) => {
          const act = A.sourceChecks.find((s) => s.id === change.sourceId)?.source?.short ?? change.sourceId;
          const target = A.obligations.find((o) => o.ruleId === change.ruleId);
          return (
            <div key={change.id} className="wf-reg__change">
              <div className="wf-reg__line">
                <strong>Erkannte Änderung · {act}</strong>
                <Chip tone={activated ? 'info' : 'open'}>{activated ? 'fachlich freigegeben (Mock)' : 'Freigabe ausstehend'}</Chip>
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
                Anwendbarkeit für das Unternehmen:{' '}
                {done('R07') && target ? APPLICABILITY_LABEL[target.status] : 'wird in R07 separat bewertet'}
              </span>
            </div>
          );
        })}
    </>
  );
}

function ObligationsBlock() {
  const pass = A.obligations.find((o) => o.ruleId === 'R-PASS-EV');
  const passAct = A.sourceChecks.find((s) => s.id === pass?.actId)?.source?.short;
  return (
    <>
      {pass && (
        <div className={`wf-reg__lead wf-reg__lead--${STATUS_TONE[pass.status]}`}>
          <strong>
            Batteriepass {pass.status === 'applicable' ? 'erforderlich' : APPLICABILITY_LABEL[pass.status]}
            {A.plannedPlacementDate ? ` zum geplanten Inverkehrbringen am ${fmtDate(A.plannedPlacementDate)}` : ''}
          </strong>
          <KV
            rows={[
              { label: 'Pflichtenträger', value: pass.responsible },
              { label: 'Rechtsgrundlage', value: `${passAct ?? ''} ${pass.legalRef}` },
              { label: 'Begründung', value: pass.reason },
            ]}
          />
        </div>
      )}

      <h4 className="wf-reg__h4">Fristen</h4>
      <ol className="wf-reg__timeline">
        {deadlines(A).map((d) => (
          <li key={`${d.date}-${d.label}`} className={`wf-reg__tick wf-reg__tick--${d.tone}`}>
            <time dateTime={d.date}>{fmtDate(d.date)}</time>
            <span>
              {d.label}
              {d.more > 0 && <small> (+{d.more} weitere mit gleicher Frist)</small>}
            </span>
          </li>
        ))}
      </ol>

      <h4 className="wf-reg__h4">Pflichten im Prüfumfang ({A.obligations.length})</h4>
      <ul className="wf-reg__list">
        {A.obligations.map((o) => (
          <li key={o.id} className="wf-reg__item">
            <details>
              <summary className="wf-reg__line">
                <span>
                  {o.title} <small>({o.legalRef})</small>
                </span>
                <Chip tone={STATUS_TONE[o.status]}>{APPLICABILITY_LABEL[o.status]}</Chip>
              </summary>
              <span className="wf-reg__sub">{o.reason}</span>
              <span className="wf-reg__sub">
                Verantwortlich: {o.responsible} · Regel {o.ruleId} {o.ruleVersion}
              </span>
            </details>
          </li>
        ))}
      </ul>
    </>
  );
}

function RequirementsBlock() {
  const total = A.requirements.length;
  const categories = [...new Set(A.requirements.map((r) => r.category))];
  return (
    <>
      <div className="wf-reg__bar" role="img" aria-label={`${total} Anforderungen: ${countsText(A.counts)}`}>
        {APPLICABILITY_ORDER.filter((s) => A.counts[s] > 0).map((s) => (
          <span key={s} className={`wf-reg__seg wf-reg__seg--${STATUS_TONE[s]}`} style={{ flexGrow: A.counts[s] }} />
        ))}
      </div>
      <ul className="wf-reg__legend">
        {APPLICABILITY_ORDER.map((s) => (
          <li key={s} className={`wf-reg__lg wf-reg__lg--${STATUS_TONE[s]}`}>
            <strong>{A.counts[s]}</strong> {APPLICABILITY_LABEL[s]}
          </li>
        ))}
      </ul>
      <ul className="wf-reg__cats">
        {categories.map((cat) => {
          const items = A.requirements.filter((r) => r.category === cat);
          return (
            <li key={cat} title={countsText(countByStatus(items))}>
              {cat} <strong>{items.length}</strong>
            </li>
          );
        })}
      </ul>
      <details className="wf-reg__more">
        <summary>Einzelanforderungen ({total})</summary>
        <ul className="wf-reg__list">
          {A.requirements.map((r) => (
            <li key={r.id} className="wf-reg__item">
              <details>
                <summary className="wf-reg__line">
                  <span>
                    <span className="wf-task__id">{r.id}</span>
                    {r.title}
                  </span>
                  <Chip tone={STATUS_TONE[r.status]}>{APPLICABILITY_LABEL[r.status]}</Chip>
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
    </>
  );
}

function CatalogBlock({ handedOver }: { handedOver: boolean }) {
  return (
    <>
      <KV
        rows={[
          { label: 'Katalog', value: `${A.catalogId}` },
          { label: 'Version', value: A.catalogVersion },
          { label: 'Produkt / Revision', value: `${A.productId} · ${A.productRevision}` },
          { label: 'Unternehmen / Markt', value: `${A.companyId} · ${A.marketContext.market}` },
          { label: 'Bewertungsstichtag', value: `${fmtDate(A.assessmentDate)} (simuliert)` },
          { label: 'Regelbasis', value: `Batteriepass ${A.ruleSetVersion}` },
          { label: 'Anforderungen', value: `${A.requirements.length} · ${countsText(A.counts)}` },
          {
            label: 'Übergabe',
            value: <Chip tone="info">{handedOver ? 'an Schritt 02 übergeben (Datenbeschaffung)' : 'bereit zur Übergabe an Schritt 02'}</Chip>,
          },
        ]}
      />
      <h4 className="wf-reg__h4">Offene Klärungspunkte ({A.openIssues.length})</h4>
      <ul className="wf-reg__issues">
        {A.openIssues.map((i) => (
          <li key={i.id}>
            <Icon name="info" size={14} /> {i.text}
          </li>
        ))}
      </ul>
    </>
  );
}

const EMPTY_TEXT: Record<StageView['mode'], string> = {
  preview: 'Dieser Schritt wurde in diesem Run noch nicht erreicht.',
  ready: 'Die Befunde erscheinen hier, sobald die Analyse sie freigibt.',
  live: 'Die Analyse startet – erste Befunde folgen nach dem Abruf der Produktstammdaten.',
  done: '',
};

export function RegulatoryResult({ run, view }: { run: WorkflowDemoState; view: StageView }) {
  const done = doneChecker(STEP_DETAIL['01'].tasks, view);
  const content: Record<ResultBlockId, ReactNode> = {
    context: <ContextBlock done={done} />,
    legal: <LegalBlock done={done} />,
    currency: <CurrencyBlock done={done} />,
    obligations: <ObligationsBlock />,
    requirements: <RequirementsBlock />,
    catalog: <CatalogBlock handedOver={run.status['01'] === 'completed'} />,
  };
  return (
    <ResultColumn
      blocks={RESULT_BLOCKS}
      content={content}
      done={done}
      view={view}
      emptyIcon="scale"
      emptyText={EMPTY_TEXT}
      disclaimer={`Simulierte Analyse auf Mock-Regelbasis (${REG_INPUT.ruleSetVersion}) – keine Rechtsberatung und keine Aussage über die Erfüllung der Pflichten. Rechtsbeispiele (CELEX 32023R1542, 32025R1561) vor externer Präsentation gegen den maßgeblichen Rechtsstand prüfen.`}
    />
  );
}
