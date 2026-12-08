import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../../components/ui/Icon';
import { copyText, saveFile } from '../../lib/download';
import {
  DEFAULT_CONFIG,
  ENVIRONMENT_LABEL,
  lastApproval,
  manifestHash,
  MATCH_LABEL,
  moduleById,
  MODULE_KIND_LABEL,
  readiness,
  regulatoryMatch,
  structureCoverage,
  submodelLabel,
} from './dppPath';
import { detailFor, pdmProductById, USER_TASKS } from './fixtures';
import { DATA_REQUIREMENTS, datasetFor, MANUAL_ATTRIBUTE, SUPPLIER_GAPS } from './integration/mock';
import type { CoverageStatus } from './integration/model';
import { fmtValue } from './integration/view';
import { passportUrl, publicPassport, publicRoot } from './passport';
import type { StageView } from './presentation';
import { MODE_LABEL } from './publishing';
import { qrSvgMarkup } from './QrCode';
import { CATEGORY_LABEL, fmtDate } from './regulatory/model';
import { assessmentFor } from './regulatory/mock';
import { passVerdict } from './regulatory/view';
import { REQUEST, REQUESTED } from './request';
import { Meter } from './parts';
import { Amp, Chip, KV } from './ResultColumn';
import { configureReady, ConfigureChoice, ProductChoice } from './SetupTasks';
import { SHARE_CHANNELS } from './share';
import { ModeChoice } from './ShareResult';
import type { ApprovalDecision, PassSetup, PublishingMode, StageId, TaskInput, UserTaskId, WorkflowDemoState } from './types';
import { basisText, catalogDiff, categoryLabel, confirmedIn, MIN_MANUAL_LENGTH, SAFETY_REF_SUGGESTION, templateFit, templateSetup } from './userTasks';

/**
 * „Ihre Aufgabe“ (Szenario „Neuen Produktpass anlegen“, DPP-Pfad 01–09): Das System hat
 * vorbereitet, hier entscheidet, ergänzt und bestätigt der Mensch. Erst danach läuft der Schritt
 * weiter. Erledigte Aufgaben bleiben als kurze Zeile mit dem Ergebnis stehen.
 */

export type ConfirmTask = (task: UserTaskId, input?: TaskInput) => void;
export type DecideTask = (decision: Exclude<ApprovalDecision, 'approve'>, comment: string) => void;

type SetupDraft = Partial<PassSetup>;

const BUTTON: Record<UserTaskId, string> = {
  configure: 'Konfiguration übernehmen',
  product: 'Produkt bestätigen',
  matching: 'Regulatorische Anforderungen übernehmen',
  complete: 'Speichern und nachfordern',
  send: 'Anfrage senden',
  accept: 'Werte übernehmen',
  create: 'Produktpass erzeugen',
  approve: 'Zur Veröffentlichung freigeben',
  publish: 'Veröffentlichung starten',
  share: 'Abschließen',
};

/** Pflicht-Bestätigungen je Aufgabe (bewusste Prüfung statt Durchklicken). */
function checksFor(task: UserTaskId, run: WorkflowDemoState): string[] {
  switch (task) {
    case 'matching':
      return [
        `Einstufung als ${categoryLabel(regulatoryMatch(run).category)} und Anwendbarkeit geprüft.`,
        'Mir ist bewusst: Die Bestätigung ist keine rechtliche Zertifizierung.',
      ];
    case 'accept':
      return ['Werte und Nachweis des Lieferanten geprüft.'];
    case 'approve':
      return ['Ich habe genau diese Version (1.0) mit allen Sichten geprüft.'];
    case 'publish':
      return ['Ich bin berechtigt, die Veröffentlichung zu veranlassen.'];
    default:
      return [];
  }
}

const supplierAttrs = (run: WorkflowDemoState) =>
  SUPPLIER_GAPS.map((t) => datasetFor(run).consolidatedAttributes.find((a) => a.targetAttribute === t)).filter((a) => a !== undefined);

/** Ergebnis einer erledigten Aufgabe in einem Satz. */
function doneText(task: UserTaskId, run: WorkflowDemoState): string {
  const setup = run.input.setup;
  switch (task) {
    case 'configure':
      return `${basisText(setup)} · ${setup?.modules.length ?? 0} Module · Entwurf, Konfiguration v1`;
    case 'product': {
      const p = pdmProductById(setup?.productId);
      return p ? `${p.name} · ${p.revision}${setup?.instanceId ? ` · ${setup.instanceId}` : ''}` : '–';
    }
    case 'matching': {
      const sc = structureCoverage(run);
      return `${categoryLabel(regulatoryMatch(run).category)} · Strukturabdeckung ${sc.value} · Konfiguration geprüft`;
    }
    case 'complete':
      return `Sicherheitshinweise: ${run.input.manual[MANUAL_ATTRIBUTE] ?? '–'} · ${REQUESTED.length} Datenpunkte nachgefordert`;
    case 'send':
      return `an ${REQUEST.supplier} · Frist ${fmtDate(REQUEST.deadline)}`;
    case 'accept':
      return `${supplierAttrs(run).length} Werte von ${REQUEST.supplier} übernommen`;
    case 'create':
      return 'Version 1.0 erzeugt';
    case 'approve':
      return `Version 1.0 freigegeben · Prüfsumme ${run.input.approvals.find((a) => a.decision === 'approve')?.hash ?? '–'}`;
    case 'publish':
      return `${MODE_LABEL[run.publishing.mode]} · EU-Registry simuliert`;
    case 'share':
      return run.input.shares.length ? `geteilt über ${run.input.shares.join(', ')}` : 'keine zusätzlichen Kanäle';
  }
}

/* --- Bausteine ------------------------------------------------------------ */

function List({ items }: { items: { key: string; label: ReactNode; chip?: ReactNode }[] }) {
  return (
    <ul className="wf-you__list">
      {items.map((i) => (
        <li key={i.key}>
          <span>{i.label}</span>
          {i.chip}
        </li>
      ))}
    </ul>
  );
}

/* --- 03 Regulatory Matching ------------------------------------------------ */

function MatchingBody({ run, setup, onSetup }: { run: WorkflowDemoState; setup: SetupDraft; onSetup: (p: SetupDraft) => void }) {
  const uid = useId();
  const a = assessmentFor(run.scenario);
  const m = regulatoryMatch(run);
  const v = passVerdict(a);
  const fit = templateFit(run);
  const diff = catalogDiff(run);
  const conditional = m.items.filter((i) => i.kind === 'conditional');
  const controls = m.items.filter((i) => i.kind === 'control');
  const modules = run.input.setup?.modules ?? [];
  return (
    <>
      <p className="wf-you__lead">
        Das System hat die {run.product.name} eingestuft und Ihren Entwurf mit dem Anforderungskatalog abgeglichen. Pflichtanforderungen kommen als Baseline hinzu – sie
        sind nicht abwählbar.
      </p>
      <KV
        rows={[
          { label: 'Rechtsakte', value: m.sources.join(' · ') || '–' },
          { label: 'Kategorie', value: m.category ? CATEGORY_LABEL[m.category] : <Chip tone="warn">nicht bestimmbar</Chip> },
          { label: 'Batteriepass', value: v ? `${v.answer}${v.obligation.applicableFrom ? ` · ab ${fmtDate(v.obligation.applicableFrom)}` : ''}` : '–' },
          { label: 'Granularität', value: m.granularity },
          { label: 'Ausgangsbasis', value: fit.fits ? <Amp light="green">{basisText(run.input.setup)} · passt</Amp> : <Amp light="yellow">{basisText(run.input.setup)} · für {categoryLabel(fit.setup?.templateCategory)} – passt nicht</Amp> },
          { label: 'Unterschied zur Battery X-200', value: diff.length ? diff.join(', ') : 'keiner – gleicher Umfang' },
        ]}
      />

      <Meter label="Strukturabdeckung Ihrer Ausgangsbasis" value={m.coveredBefore} max={m.structural.length} text={`${m.coveredBefore} von ${m.structural.length} Pflichtfeldern`} />
      {m.missingInTemplate.length > 0 && (
        <>
          <h4 className="wf-you__sub">Ergänzt die Baseline</h4>
          <List
            items={m.missingInTemplate.map((i) => ({
              key: i.req.id,
              label: `${i.req.title} → ${submodelLabel(i.submodel)}`,
              chip: <Chip tone="info">{MATCH_LABEL[i.kind]} · nicht abwählbar</Chip>,
            }))}
          />
        </>
      )}

      <h4 className="wf-you__sub">Einordnung der {m.items.length} Anforderungen</h4>
      <List
        items={(['mandatory', 'notYetDue', 'conditional', 'control', 'notApplicable'] as const).map((k) => ({
          key: k,
          label: MATCH_LABEL[k],
          chip: <Chip tone={k === 'conditional' && m.counts[k] ? 'warn' : 'neutral'}>{m.counts[k]}</Chip>,
        }))}
      />
      {conditional.length > 0 && (
        <p className="wf-you__hint">
          Bedingt, noch ungeklärt: {conditional.map((i) => i.req.title).join('; ')} – wird dem Compliance Reviewer vorgelegt und bis dahin nicht als „nicht anwendbar“ geführt.
        </p>
      )}
      {controls.length > 0 && <p className="wf-you__hint">Funktionen / Nachweise ohne Passfeld: {controls.map((i) => i.req.title).join('; ')}.</p>}

      <h4 className="wf-you__sub">Zugriff</h4>
      <KV
        rows={[
          ...Object.entries(m.access).map(([k, n]) => ({ label: k, value: `${n} Anforderungen` })),
          ...(modules.length
            ? [{ label: 'Zusatzmodule', value: modules.map((id) => `${moduleById(id)?.label ?? id} (${MODULE_KIND_LABEL[moduleById(id)?.kind ?? 'voluntary']}, nicht öffentlich)`).join(', ') }]
            : []),
        ]}
      />

      {!fit.fits && (
        <fieldset className="wf-you__alt">
          <legend>Passendes Template für {categoryLabel(fit.category)} wählen</legend>
          {fit.alternatives.map((t) => (
            <label key={t.id}>
              <input type="radio" name={`${uid}-alt`} checked={setup.templateId === t.id} onChange={() => onSetup(templateSetup(t))} />
              <span>
                {t.name} <Chip tone={t.origin === 'official' ? 'info' : 'neutral'}>{t.origin === 'official' ? 'Offiziell' : 'Eigenes'}</Chip>
              </span>
            </label>
          ))}
        </fieldset>
      )}
    </>
  );
}

/* --- 05 Resolve Data Gaps ---------------------------------------------------- */

const MEASURE: Record<CoverageStatus, string> = {
  available: '–',
  not_found: 'Aufgabe an Data Owner bzw. manuell mit Quelle erfassen',
  external_request: 'strukturierte Lieferantenanfrage',
  calculation_required: 'Berechnung bzw. Nachweis anfordern',
  conflicting: 'führende Quelle laut Mapping, Alternative dokumentiert',
};

function CompleteBody({ run, manual, onManual }: { run: WorkflowDemoState; manual: string; onManual: (v: string) => void }) {
  const inputId = useId();
  const owner = new Map(DATA_REQUIREMENTS.map((d) => [d.targetAttribute, d.owner]));
  const gaps = datasetFor(run).consolidatedAttributes.filter((x) => x.status !== 'available');
  return (
    <>
      <p className="wf-you__lead">Offene Datenpunkte mit vorgeschlagener Maßnahme. Pflichtlücken blockieren die Veröffentlichung, nicht das Speichern des Entwurfs.</p>
      <table className="wf-gaps">
        <caption className="sr-only">Offene Datenpunkte</caption>
        <thead>
          <tr>
            <th scope="col">Datenpunkt</th>
            <th scope="col">Maßnahme</th>
            <th scope="col">Verantwortlich</th>
          </tr>
        </thead>
        <tbody>
          {gaps.map((g) => (
            <tr key={g.targetAttribute}>
              <th scope="row">
                {g.label} {g.blocking && <Chip tone="open">blockiert</Chip>}
              </th>
              <td>{g.targetAttribute === MANUAL_ATTRIBUTE ? 'hier manuell erfassen' : (SUPPLIER_GAPS as readonly string[]).includes(g.targetAttribute) ? `Nachforderung bei ${REQUEST.supplier}` : MEASURE[g.status]}</td>
              <td>{owner.get(g.targetAttribute) ?? '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="wf-you__field">
        <label htmlFor={inputId}>Sicherheitshinweise – Dokumentreferenz</label>
        <input id={inputId} type="text" value={manual} onChange={(e) => onManual(e.target.value)} placeholder={`z. B. ${SAFETY_REF_SUGGESTION}`} autoComplete="off" aria-describedby={`${inputId}-hint`} />
        <small id={`${inputId}-hint`}>Kein führendes System angebunden. Wird mit Quelle „Manuelle Erfassung“, Ihnen als Prüfer und Zeitpunkt protokolliert.</small>
      </div>
      <p className="wf-you__hint">
        Nachforderung: {REQUESTED.map((i) => i.label).join(', ')} bei {REQUEST.supplier} ({REQUEST.component}) – nur die minimal benötigten Daten.
      </p>
    </>
  );
}

/* --- 06 Create ---------------------------------------------------------------- */

function CreateBody({ run }: { run: WorkflowDemoState }) {
  const r = readiness(run);
  const sc = structureCoverage(run);
  const blocking = datasetFor(run).consolidatedAttributes.filter((x) => x.blocking && x.status !== 'available').length;
  return (
    <>
      <p className="wf-you__lead">Alle Vorbedingungen sind geprüft. Sie lösen die Erzeugung aus – das System erstellt Version 1.0 als prüfbaren Kandidaten.</p>
      <Meter label="Strukturabdeckung" value={sc.covered} max={sc.total} text={sc.value} />
      <Meter label="Pflichtdaten verfügbar" value={r.mandatory.ready} max={r.mandatory.total} text={`${r.mandatory.ready} von ${r.mandatory.total}`} />
      <KV
        rows={[
          { label: 'Konfiguration', value: `${run.input.setup?.name ?? '–'} · v1` },
          { label: 'Blockierende Pflichtlücken', value: blocking ? <Amp light="red">{String(blocking)}</Amp> : <Amp light="green">keine</Amp> },
          { label: 'Noch nicht fällig', value: `${r.notYetDue} Werte – separat ausgewiesen` },
          { label: 'QR-Code', value: 'nur Vorschau – produktive Bereitstellung erst bei der Veröffentlichung' },
        ]}
      />
    </>
  );
}

/* --- 07 Review & Approve ------------------------------------------------------ */

type ViewAs = 'öffentlich' | 'berechtigtes Interesse' | 'Behörden & Kommission';
const VIEWS: ViewAs[] = ['öffentlich', 'berechtigtes Interesse', 'Behörden & Kommission'];

function ApproveBody({ run, onDecide }: { run: WorkflowDemoState; onDecide?: DecideTask }) {
  const uid = useId();
  const [view, setView] = useState<ViewAs>('öffentlich');
  const [comment, setComment] = useState('');
  const pp = publicPassport(run);
  const m = regulatoryMatch(run);
  const r = readiness(run);
  const last = lastApproval(run);
  const restricted = m.items.filter((i) => i.req.access === view && i.kind !== 'notApplicable');
  const decide = (d: Exclude<ApprovalDecision, 'approve'>) => {
    if (comment.trim().length < MIN_MANUAL_LENGTH) return;
    onDecide?.(d, comment);
    setComment('');
  };
  return (
    <>
      <p className="wf-you__lead">Sie prüfen die konkrete Version, nicht nur einen Score. Die Freigabe ist keine Veröffentlichung und keine behördliche Konformitätsbestätigung.</p>
      <KV
        rows={[
          { label: 'Version · Prüfsumme', value: `1.0 · ${manifestHash(run)}` },
          { label: 'Strukturabdeckung', value: structureCoverage(run).value },
          { label: 'Pflichtdaten', value: `${r.mandatory.ready} von ${r.mandatory.total} verfügbar` },
          { label: 'Bedingt – in Klärung', value: m.counts.conditional ? <Amp light="yellow">{`${m.counts.conditional} beim Compliance Reviewer`}</Amp> : 'keine' },
          { label: 'Granularität', value: m.granularity },
          { label: 'Bei Veröffentlichung zu erfüllen', value: 'Registry-Bestätigung, Zugriffstest, Kennzeichnung am Produkt' },
        ]}
      />
      <div className="wf-tabs" role="tablist" aria-label="Ansicht als">
        {VIEWS.map((v) => (
          <button key={v} type="button" role="tab" id={`${uid}-${v}`} aria-selected={view === v} aria-controls={`${uid}-panel`} className={`wf-tab${view === v ? ' is-active' : ''}`} onClick={() => setView(v)}>
            {v}
          </button>
        ))}
      </div>
      <div id={`${uid}-panel`} role="tabpanel" aria-labelledby={`${uid}-${view}`} className="wf-you__preview">
        {view === 'öffentlich' ? (
          pp.sections.map((s) => (
            <div key={s.id} className="wf-you__section">
              <h5>{s.title}</h5>
              <KV rows={s.rows.map((row) => ({ label: row.label, value: row.available ? row.value : <Amp light="yellow">{row.value}</Amp> }))} />
            </div>
          ))
        ) : (
          <>
            <p className="wf-you__hint">Nur für berechtigte Empfänger; im öffentlichen Pass nicht enthalten.</p>
            <List items={restricted.map((i) => ({ key: i.req.id, label: i.req.title, chip: <Chip>{i.req.level}</Chip> }))} />
          </>
        )}
      </div>
      {last && last.decision !== 'approve' && (
        <p className="wf-you__error" role="status">
          {last.decision === 'changes' ? 'Änderungen angefordert' : 'Abgelehnt'}: {last.comment}. Nach erneuter Prüfung können Sie freigeben.
        </p>
      )}
      <div className="wf-you__field">
        <label htmlFor={`${uid}-c`}>Kommentar (Pflicht bei „Änderungen anfordern“ und „Ablehnen“)</label>
        <input id={`${uid}-c`} type="text" value={comment} onChange={(e) => setComment(e.target.value)} autoComplete="off" />
      </div>
      <div className="wf-you__decide">
        <button type="button" className="wf-mini" disabled={comment.trim().length < MIN_MANUAL_LENGTH} onClick={() => decide('changes')}>
          Änderungen anfordern
        </button>
        <button type="button" className="wf-mini" disabled={comment.trim().length < MIN_MANUAL_LENGTH} onClick={() => decide('reject')}>
          Ablehnen
        </button>
      </div>
    </>
  );
}

/* --- 08 Publish ------------------------------------------------------------------- */

function PublishBody({ run, modeOpen, onMode }: { run: WorkflowDemoState; modeOpen: boolean; onMode?: (m: PublishingMode) => void }) {
  const env = run.input.setup?.environment ?? 'pilot';
  return (
    <>
      <p className="wf-you__lead">
        Die freigegebene Version wird bereitgestellt: Pass-Seite und URL, QR-Code, Zugriffstests. Die EU-Registry-Anmeldung wird im {ENVIRONMENT_LABEL[env]} simuliert – es entsteht keine echte
        Registrierung.
      </p>
      {onMode && <ModeChoice run={run} open={modeOpen} onMode={onMode} />}
      <List
        items={[
          { key: 'hash', label: `Freigegebene Version 1.0 · Prüfsumme ${run.input.approvals.find((a) => a.decision === 'approve')?.hash ?? '–'}`, chip: <Chip tone="ok">freigegeben</Chip> },
          { key: 'res', label: 'Resolver und öffentliche URL bereitstellen', chip: <Chip>folgt</Chip> },
          { key: 'acc', label: 'Zugriffstest: öffentlich vs. geschützt', chip: <Chip>folgt</Chip> },
          { key: 'reg', label: 'EU-Registry-Anmeldung', chip: <Chip tone="info">simuliert</Chip> },
          { key: 'lbl', label: 'Kennzeichnung am Produkt (QR)', chip: <Chip tone="warn">eigene Produktionsaufgabe</Chip> },
        ]}
      />
    </>
  );
}

/* --- 09 Share ------------------------------------------------------------------------ */

function ShareBody({ run, used, onUse }: { run: WorkflowDemoState; used: string[]; onUse: (ch: string) => void }) {
  const [note, setNote] = useState('');
  const url = passportUrl(publicRoot(), run.product.id);
  const pp = publicPassport(run);
  const copy = async () => {
    const ok = await copyText(url);
    setNote(ok ? 'Link kopiert' : 'Kopieren nicht möglich – Link bitte manuell kopieren');
    if (ok) onUse('Link');
  };
  const qr = () => {
    saveFile(`DPP-${run.product.id}-QR.svg`, qrSvgMarkup(url), 'image/svg+xml');
    onUse('QR-Code');
  };
  const exportJson = () => {
    const payload = { id: pp.id, version: pp.dppVersion ?? '1.0', view: 'öffentlich', exportedAt: new Date().toISOString(), url, sections: pp.sections };
    saveFile(`DPP-${run.product.id}-oeffentlich.json`, JSON.stringify(payload, null, 2), 'application/json');
    onUse('Export');
  };
  return (
    <>
      <p className="wf-you__lead">Der Pass ist bereitgestellt. Teilen ist optional – gesetzliche Zugänge funktionieren unabhängig davon.</p>
      <KV rows={[{ label: 'Öffentliche URL', value: url }]} />
      <div className="wf-you__decide">
        <button type="button" className="wf-mini" onClick={copy}>
          <Icon name="link" size={14} /> Link kopieren
        </button>
        <button type="button" className="wf-mini" onClick={qr}>
          <Icon name="qr" size={14} /> QR-Code (SVG)
        </button>
        <button type="button" className="wf-mini" onClick={exportJson}>
          <Icon name="download" size={14} /> Export öffentliche Sicht (JSON)
        </button>
      </div>
      <p className="wf-you__hint" aria-live="polite">
        {note || (used.length ? `Genutzt: ${used.join(', ')}` : 'Noch kein Kanal genutzt.')}
      </p>
      <List
        items={SHARE_CHANNELS.filter((ch) => !ch.active).map((ch) => ({ key: ch.key, label: ch.label, chip: <Chip>noch nicht umgesetzt</Chip> }))}
      />
    </>
  );
}

/* --- Karte -------------------------------------------------------------------------- */

interface BodyProps {
  task: UserTaskId;
  run: WorkflowDemoState;
  manual: string;
  onManual: (v: string) => void;
  setup: SetupDraft;
  onSetup: (p: SetupDraft) => void;
  shares: string[];
  onShare: (ch: string) => void;
  onDecide?: DecideTask;
  modeOpen: boolean;
  onMode?: (m: PublishingMode) => void;
}

function Body(p: BodyProps) {
  const { task, run } = p;
  switch (task) {
    case 'configure':
      return <ConfigureChoice value={p.setup} onChange={p.onSetup} />;
    case 'product':
      return <ProductChoice run={run} value={p.setup} onChange={p.onSetup} />;
    case 'matching':
      return <MatchingBody run={run} setup={p.setup} onSetup={p.onSetup} />;
    case 'complete':
      return <CompleteBody run={run} manual={p.manual} onManual={p.onManual} />;
    case 'send':
      return (
        <>
          <p className="wf-you__lead">Die Anfrage ist vorbereitet. Mit dem Senden erhält der Lieferant sie im {REQUEST.channel}.</p>
          <KV
            rows={[
              { label: 'Empfänger', value: `${REQUEST.supplier} · ${REQUEST.component}` },
              { label: 'Kanal', value: REQUEST.channel },
              { label: 'Datenpunkte', value: REQUESTED.map((i) => i.label).join(', ') },
              { label: 'Format', value: REQUEST.format },
              { label: 'Frist', value: fmtDate(REQUEST.deadline) },
            ]}
          />
        </>
      );
    case 'accept':
      return (
        <>
          <p className="wf-you__lead">{REQUEST.supplier} hat geantwortet. Bitte prüfen, bevor die Werte übernommen werden; danach prüft das System die Daten erneut.</p>
          <KV
            rows={supplierAttrs(run).map((x) => ({
              label: x.label,
              value: x.status === 'available' ? fmtValue(x.value, x.unit) : <Amp light="yellow">{x.note ?? 'offen'}</Amp>,
            }))}
          />
        </>
      );
    case 'create':
      return <CreateBody run={run} />;
    case 'approve':
      return <ApproveBody run={run} onDecide={p.onDecide} />;
    case 'publish':
      return <PublishBody run={run} modeOpen={p.modeOpen} onMode={p.onMode} />;
    case 'share':
      return <ShareBody run={run} used={p.shares} onUse={p.onShare} />;
  }
}

const HINT: Partial<Record<UserTaskId, string>> = {
  configure: 'Bitte Ausgangsbasis wählen und einen Namen vergeben.',
  product: 'Bitte ein Produkt wählen.',
  complete: 'Bitte zuerst die Dokumentreferenz eintragen.',
};

const initialDraft = (task: UserTaskId): SetupDraft =>
  task === 'configure' ? { name: DEFAULT_CONFIG.name, purpose: DEFAULT_CONFIG.purpose, modules: [], environment: 'pilot' } : {};

interface CardProps {
  task: UserTaskId;
  run: WorkflowDemoState;
  onConfirm: ConfirmTask;
  onDecide?: DecideTask;
  modeOpen: boolean;
  onMode?: (m: PublishingMode) => void;
}

function OpenCard({ task, run, onConfirm, onDecide, modeOpen, onMode }: CardProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const uid = useId();
  const checks = checksFor(task, run);
  const [checked, setChecked] = useState<boolean[]>(() => checks.map(() => false));
  const [manual, setManual] = useState('');
  const [setup, setSetup] = useState<SetupDraft>(() => initialDraft(task));
  const [shares, setShares] = useState<string[]>([]);
  const patch = (p: SetupDraft) => setSetup((cur) => ({ ...cur, ...p }));
  const mismatch = task === 'matching' && !templateFit(run).fits;
  const inputReady =
    task === 'configure'
      ? configureReady(setup)
      : task === 'product'
        ? !!setup.productId
        : task === 'complete'
          ? manual.trim().length >= MIN_MANUAL_LENGTH
          : mismatch
            ? !!setup.templateId
            : true;
  const ready = checked.every(Boolean) && inputReady;

  // Die Aufgabe ist der nächste Schritt: Fokus auf ihre Überschrift, ohne die Seite zu verschieben.
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  const submit = () => {
    if (!ready) return;
    if (task === 'complete') onConfirm(task, { manual: { [MANUAL_ATTRIBUTE]: manual.trim() } });
    else if (task === 'configure' || task === 'product' || mismatch) onConfirm(task, { setup });
    else if (task === 'share') onConfirm(task, { shares });
    else onConfirm(task);
  };

  return (
    <section className="wf-you" aria-labelledby={`${uid}-h`}>
      <header className="wf-you__head">
        <span className="wf-you__icon" aria-hidden="true"><Icon name="user" size={18} /></span>
        <div>
          <span className="wf-you__eyebrow">Ihre Aufgabe</span>
          <h3 id={`${uid}-h`} ref={headingRef} tabIndex={-1}>{USER_TASKS[task].text}</h3>
        </div>
      </header>
      <div className="wf-you__body">
        <Body
          task={task}
          run={run}
          manual={manual}
          onManual={setManual}
          setup={setup}
          onSetup={patch}
          shares={shares}
          onShare={(ch) => setShares((cur) => (cur.includes(ch) ? cur : [...cur, ch]))}
          onDecide={onDecide}
          modeOpen={modeOpen}
          onMode={onMode}
        />
        {checks.length > 0 && (
          <fieldset className="wf-you__checks">
            <legend className="sr-only">Bestätigungen</legend>
            {checks.map((c, i) => (
              <label key={c}>
                <input type="checkbox" checked={checked[i]} onChange={(e) => setChecked((cur) => cur.map((v, k) => (k === i ? e.target.checked : v)))} />
                {c}
              </label>
            ))}
          </fieldset>
        )}
      </div>
      <footer className="wf-you__foot">
        <button type="button" className="wf-btn wf-btn--primary" onClick={submit} disabled={!ready}>
          {BUTTON[task]}
        </button>
        {!ready && <small>{HINT[task] ?? (mismatch && !setup.templateId ? 'Bitte ein passendes Template wählen und bestätigen.' : 'Bitte zuerst bestätigen.')}</small>}
      </footer>
    </section>
  );
}

function DoneLine({ task, run }: { task: UserTaskId; run: WorkflowDemoState }) {
  return (
    <p className="wf-you-done">
      <span className="wf-check" aria-hidden="true"><Icon name="check" size={14} /></span>
      <span>
        <strong>{USER_TASKS[task].text}</strong>
        <span className="sr-only"> – erledigt: </span>
        <small>{doneText(task, run)}</small>
      </span>
    </p>
  );
}

export function UserTaskCard({
  stage,
  run,
  view,
  onConfirm,
  onDecide,
  modeOpen = false,
  onMode,
}: {
  stage: StageId;
  run: WorkflowDemoState;
  view: StageView;
  onConfirm: ConfirmTask;
  onDecide?: DecideTask;
  modeOpen?: boolean;
  onMode?: (m: PublishingMode) => void;
}) {
  if (run.scenario !== 'newPassport' || stage === 'published') return null;
  const idx = view.states.indexOf('input');
  const open = idx >= 0 ? detailFor(run, stage).tasks[idx]?.userTask : undefined;
  const done = confirmedIn(run, stage);
  if (!open && done.length === 0) return null;
  return (
    <div className="wf-you-wrap">
      {done.map((t) => (
        <DoneLine key={t} task={t} run={run} />
      ))}
      {open && <OpenCard key={`${run.runId}-${open}`} task={open} run={run} onConfirm={onConfirm} onDecide={onDecide} modeOpen={modeOpen} onMode={onMode} />}
    </div>
  );
}
