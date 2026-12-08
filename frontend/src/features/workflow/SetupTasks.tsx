import { useId, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../components/ui/Icon';
import { saveFile } from '../../lib/download';
import { COPY_SKIPS, COPY_TAKES, ENVIRONMENT_LABEL, EXISTING_DPPS, MODULE_KIND_LABEL, MODULES, START_LABEL } from './dppPath';
import { PDM_PRODUCTS, pdmSelectable, type PdmProduct } from './fixtures';
import { passportPath } from './passport';
import { assessmentFor } from './regulatory/mock';
import { ROLE_LABEL } from './regulatory/model';
import { CATEGORY_LABEL, fmtDate, type BatteryCategory } from './regulatory/model';
import { Chip, KV } from './ResultColumn';
import {
  EMPTY_RANGE,
  filterTemplates,
  inRange,
  MAX_IMPORT_BYTES,
  OFFICIAL_TEMPLATES,
  OWN_TEMPLATES,
  parseTemplateFile,
  TEMPLATE_ACCESS,
  TEMPLATE_STATUS_LABEL,
  TEMPLATE_STATUSES,
  TEMPLATE_SUBMODELS,
  templateById,
  templateDocument,
  templateFileName,
  templateStats,
  usable,
  type DateRange,
  type ImportedTemplate,
  type PassTemplate,
  type TemplateStatus,
} from './templates';
import type { PassSetup, StartMode, WorkflowDemoState } from './types';
import { templateSetup } from './userTasks';

/**
 * Entscheidungen in 01 Configure DPP und 02 Select Product („Neuen Produktpass anlegen“):
 * Ausgangsbasis (Template, von Grund auf, aus bestehendem DPP), Name, Zweck, Module und Umgebung;
 * danach das Produkt aus dem angebundenen PDM. Filter, Katalog-Import und Download wirken nur in
 * dieser Karte; übernommen wird erst die bestätigte Auswahl. `onChange` liefert Teiländerungen.
 */

type SetupDraft = Partial<PassSetup>;
type Change = (patch: SetupDraft) => void;

const categoryLabel = (c: string | undefined) => (c && c in CATEGORY_LABEL ? CATEGORY_LABEL[c as BatteryCategory] : 'nicht erkannt');

const STATUS_TONE: Record<TemplateStatus, 'ok' | 'warn' | 'neutral'> = { published: 'ok', draft: 'warn', archived: 'neutral' };

const downloadTemplate = (t: PassTemplate) => saveFile(templateFileName(t), JSON.stringify(templateDocument(t), null, 2), 'application/json');

/* --- Zeitraum ------------------------------------------------------------- */

function RangeFields({ label, value, onChange }: { label: string; value: DateRange; onChange: (r: DateRange) => void }) {
  const uid = useId();
  return (
    <fieldset className="wf-range">
      <legend>{label}</legend>
      <label htmlFor={`${uid}-from`}>von</label>
      <input id={`${uid}-from`} type="date" value={value.from} max={value.to || undefined} onChange={(e) => onChange({ ...value, from: e.target.value })} />
      <label htmlFor={`${uid}-to`}>bis</label>
      <input id={`${uid}-to`} type="date" value={value.to} min={value.from || undefined} onChange={(e) => onChange({ ...value, to: e.target.value })} />
    </fieldset>
  );
}

/* --- Struktur eines Templates --------------------------------------------- */

function Structure() {
  const stats = templateStats();
  return (
    <details className="wf-you__preview">
      <summary>
        Datenmodule: {stats.submodels} Teilmodelle · {stats.elements} Datenelemente
      </summary>
      <p className="wf-you__hint">
        Zugriff laut Template: {TEMPLATE_ACCESS.map((a) => `${a} ${stats.byAccess[a]}`).join(' · ')}
      </p>
      <KV rows={TEMPLATE_SUBMODELS.map((s) => ({ label: s.label, value: `${s.elements.length} Elemente` }))} />
    </details>
  );
}

/* --- 01 Ausgangsbasis ----------------------------------------------------- */

const DEFAULT_STATUSES: TemplateStatus[] = ['draft', 'published'];

function TemplateList({ value, onChange }: { value: SetupDraft; onChange: Change }) {
  const uid = useId();
  const [statuses, setStatuses] = useState<TemplateStatus[]>(DEFAULT_STATUSES);
  const [range, setRange] = useState<DateRange>(EMPTY_RANGE);
  const [official, setOfficial] = useState(false);
  const [importing, setImporting] = useState(false);
  const all = official ? [...OWN_TEMPLATES, ...OFFICIAL_TEMPLATES] : OWN_TEMPLATES;
  const shown = filterTemplates(all, statuses, range);
  const filtered = range.from || range.to || statuses.join() !== DEFAULT_STATUSES.join();
  const selected = value.start === 'template' && !value.importFile ? templateById(value.templateId) : undefined;

  const toggle = (st: TemplateStatus, on: boolean) =>
    setStatuses((cur) => TEMPLATE_STATUSES.filter((x) => (x === st ? on : cur.includes(x))));

  return (
    <>
      <div className="wf-filter">
        <fieldset className="wf-filter__status">
          <legend>Status</legend>
          {TEMPLATE_STATUSES.map((st) => (
            <label key={st}>
              <input type="checkbox" checked={statuses.includes(st)} onChange={(e) => toggle(st, e.target.checked)} />
              {TEMPLATE_STATUS_LABEL[st]}
            </label>
          ))}
        </fieldset>
        <RangeFields label="Erstellt zwischen" value={range} onChange={setRange} />
        {filtered && (
          <button type="button" className="wf-link" onClick={() => { setStatuses(DEFAULT_STATUSES); setRange(EMPTY_RANGE); }}>
            Filter zurücksetzen
          </button>
        )}
      </div>

      <div className="wf-pick__bar">
        <span aria-live="polite">{shown.length} von {all.length} Templates</span>
        <span className="wf-pick__actions">
          <button type="button" className="wf-mini" onClick={() => setOfficial(true)} disabled={official}>
            <Icon name="download" size={14} /> {official ? `${OFFICIAL_TEMPLATES.length} offizielle Templates importiert` : 'Offizielle Templates importieren'}
          </button>
          <button type="button" className="wf-mini" aria-expanded={importing} onClick={() => setImporting((v) => !v)}>
            <Icon name="doc" size={14} /> Template-Datei importieren
          </button>
        </span>
      </div>
      {importing && <ImportPanel value={value} onChange={onChange} />}

      {shown.length === 0 ? (
        <p className="wf-you__hint">Keine Templates für diesen Filter.</p>
      ) : (
        <ul className="wf-pick" aria-label="Templates">
          {shown.map((t) => {
            const pickable = usable(t) && !t.outdated;
            return (
              <li key={t.id} className={`wf-pick__item${selected?.id === t.id ? ' is-selected' : ''}`}>
                <label className="wf-pick__main">
                  <input
                    type="radio"
                    name={`${uid}-tpl`}
                    value={t.id}
                    checked={selected?.id === t.id}
                    disabled={!pickable}
                    onChange={() => onChange(templateSetup(t))}
                  />
                  <span>
                    <strong>
                      {t.name} · v{t.version}
                    </strong>
                    <span className="wf-pick__meta">
                      <Chip tone={STATUS_TONE[t.status]}>{TEMPLATE_STATUS_LABEL[t.status]}</Chip>
                      <Chip tone={t.origin === 'official' ? 'info' : 'neutral'}>{t.origin === 'official' ? 'Offiziell' : 'Eigenes'}</Chip>
                      {t.outdated && <Chip tone="open">veraltet</Chip>}
                      <span>{CATEGORY_LABEL[t.category]}</span>
                      <span>{t.legalRef}</span>
                      <span>{t.languages}</span>
                      <span>Granularität: {t.granularity}</span>
                      <span>geprüft {fmtDate(t.lastReviewed)}</span>
                      {t.usedFor && <span>genutzt für {t.usedFor}</span>}
                      {t.outdated && <span>{t.outdated}</span>}
                    </span>
                  </span>
                </label>
                <button type="button" className="wf-mini" onClick={() => downloadTemplate(t)} aria-label={`Template „${t.name}“ herunterladen (JSON)`}>
                  <Icon name="download" size={14} /> JSON
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {(selected || value.importFile) && <Structure />}
      <p className="wf-you__hint">Ein Template ist ein Vorschlag, kein Konformitätsnachweis – 03 gleicht es mit den Regularien ab.</p>
    </>
  );
}

function ImportPanel({ value, onChange }: { value: SetupDraft; onChange: Change }) {
  const uid = useId();
  const reads = useRef(0);
  const [result, setResult] = useState<ImportedTemplate | null>(null);
  const [error, setError] = useState('');

  const onFile = (file: File | undefined) => {
    setError('');
    setResult(null);
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      setError(`Die Datei ist größer als ${MAX_IMPORT_BYTES / 1_000_000} MB.`);
      return;
    }
    const token = ++reads.current;
    file.text().then(
      (text) => {
        if (token !== reads.current) return;
        const r = parseTemplateFile(text, file.name);
        if (!r.ok) return setError(r.error);
        setResult(r.template);
        onChange({
          start: 'template',
          templateId: 'import',
          templateName: r.template.name,
          templateCategory: r.template.category,
          importFile: r.template.fileName,
          importSummary: `${r.template.submodels} Teilmodelle (${r.template.known} Batteriepass) · ${r.template.elements} Datenelemente`,
          copyFrom: undefined,
        });
      },
      () => token === reads.current && setError('Die Datei konnte nicht gelesen werden.'),
    );
  };

  return (
    <div className="wf-subpanel">
      <div className="wf-you__field">
        <label htmlFor={`${uid}-file`}>Template-Datei wählen (open-dpp- oder AAS-JSON)</label>
        <input id={`${uid}-file`} type="file" accept=".json,application/json" onChange={(e) => onFile(e.target.files?.[0])} aria-describedby={`${uid}-hint`} />
        <small id={`${uid}-hint`}>Die Datei bleibt im Browser. Übernommen wird die Struktur, keine Werte.</small>
      </div>
      {error && <p className="wf-you__error" role="alert">{error}</p>}
      {result && value.importFile === result.fileName && (
        <KV
          rows={[
            { label: 'Template', value: <>{result.name} <Chip tone="warn">Importiert · ungeprüft</Chip></> },
            { label: 'Inhaltsspezifikation', value: result.contentSpecificationId ?? 'nicht angegeben' },
            { label: 'Kategorie laut Datei', value: categoryLabel(result.category) },
            { label: 'Teilmodelle', value: `${result.submodels} (davon ${result.known} der Batteriepass-Struktur)` },
            { label: 'Datenelemente', value: String(result.elements) },
          ]}
        />
      )}
    </div>
  );
}

function CopyList({ value, onChange }: { value: SetupDraft; onChange: Change }) {
  const uid = useId();
  return (
    <>
      <ul className="wf-pick" aria-label="Bestehende DPPs">
        {EXISTING_DPPS.map((d) => (
          <li key={d.id} className={`wf-pick__item${value.copyFrom === d.id ? ' is-selected' : ''}`}>
            <label className="wf-pick__main">
              <input
                type="radio"
                name={`${uid}-copy`}
                checked={value.copyFrom === d.id}
                onChange={() =>
                  onChange({ start: 'copy', copyFrom: d.id, modules: d.modules, templateId: undefined, templateName: undefined, templateCategory: undefined, importFile: undefined, importSummary: undefined })
                }
              />
              <span>
                <strong>
                  {d.name} · Version {d.version}
                </strong>
                <span className="wf-pick__meta">
                  <Chip tone="ok">{d.status}</Chip>
                  <span>Template: {templateById(d.templateId)?.name ?? '–'}</span>
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <KV
        rows={[
          { label: 'Wird übernommen', value: COPY_TAKES.join(', ') },
          { label: 'Wird nicht übernommen', value: COPY_SKIPS.join(', ') },
        ]}
      />
    </>
  );
}

const START_ORDER: StartMode[] = ['template', 'scratch', 'copy'];

/** 01 Configure DPP: Ausgangsbasis, Name/Zweck, Module, Umgebung. */
export function ConfigureChoice({ value, onChange }: { value: SetupDraft; onChange: Change }) {
  const uid = useId();
  const [start, setStart] = useState<StartMode | undefined>(value.start);
  const pick = (m: StartMode) => {
    if (m === start) return;
    setStart(m);
    // Wechsel des Einstiegs verwirft die bisherige Ausgangsbasis.
    onChange({ start: m, templateId: undefined, templateName: undefined, templateCategory: undefined, importFile: undefined, importSummary: undefined, copyFrom: undefined });
  };
  const modules = value.modules ?? [];
  const toggleModule = (id: string, on: boolean) => onChange({ modules: MODULES.map((m) => m.id).filter((m) => (m === id ? on : modules.includes(m))) });

  return (
    <>
      <p className="wf-you__lead">Womit beginnt der Pass? Die Konfiguration ist ein Entwurf – über die Konformität entscheidet erst der Abgleich mit den Regularien.</p>
      <div className="wf-seg wf-seg--3" role="radiogroup" aria-label="Ausgangsbasis">
        {START_ORDER.map((m) => (
          <label key={m} className={`wf-seg__opt${start === m ? ' is-active' : ''}`}>
            <input type="radio" name={`${uid}-start`} checked={start === m} onChange={() => pick(m)} />
            <span>
              <strong>{START_LABEL[m].title}</strong>
              <small>{START_LABEL[m].sub}</small>
            </span>
          </label>
        ))}
      </div>
      {start === 'template' && <TemplateList value={value} onChange={onChange} />}
      {start === 'scratch' && (
        <p className="wf-you__hint">Leerer, konfigurierbarer Entwurf. Die gesetzlichen Mindestanforderungen schlägt 03 als Baseline vor; sie sind nicht abwählbar.</p>
      )}
      {start === 'copy' && <CopyList value={value} onChange={onChange} />}

      {start && (
        <>
          <h4 className="wf-you__sub">Name und Zweck</h4>
          <div className="wf-you__grid">
            <div className="wf-you__field">
              <label htmlFor={`${uid}-name`}>Name des Passes</label>
              <input id={`${uid}-name`} type="text" value={value.name ?? ''} onChange={(e) => onChange({ name: e.target.value })} autoComplete="off" />
            </div>
            <div className="wf-you__field">
              <label htmlFor={`${uid}-purpose`}>Zweck</label>
              <input id={`${uid}-purpose`} type="text" value={value.purpose ?? ''} onChange={(e) => onChange({ purpose: e.target.value })} autoComplete="off" />
            </div>
          </div>

          <fieldset className="wf-you__checks wf-you__modules">
            <legend className="wf-you__sub">Zusätzliche Module (optional)</legend>
            {MODULES.map((m) => (
              <label key={m.id}>
                <input type="checkbox" checked={modules.includes(m.id)} onChange={(e) => toggleModule(m.id, e.target.checked)} />
                <span>
                  {m.label} <Chip tone={m.kind === 'contractual' ? 'info' : 'neutral'}>{MODULE_KIND_LABEL[m.kind]}</Chip>
                  <small> – {m.hint}</small>
                </span>
              </label>
            ))}
          </fieldset>

          <fieldset className="wf-you__checks">
            <legend className="wf-you__sub">Umgebung</legend>
            {(['pilot', 'production'] as const).map((env) => (
              <label key={env}>
                <input type="radio" name={`${uid}-env`} checked={(value.environment ?? 'pilot') === env} disabled={env === 'production'} onChange={() => onChange({ environment: env })} />
                <span>
                  {ENVIRONMENT_LABEL[env]}
                  {env === 'production' && <small> – im Demonstrator nicht verfügbar (keine echte Registry-Anbindung)</small>}
                </span>
              </label>
            ))}
          </fieldset>
        </>
      )}
    </>
  );
}

/** Konfiguration vollständig genug, um sie zu übernehmen. */
export const configureReady = (v: SetupDraft) =>
  !!v.start &&
  !!v.name?.trim() &&
  (v.start === 'scratch' || (v.start === 'copy' ? !!v.copyFrom : !!v.templateId));

/* --- 02 Produkt aus dem PDM ------------------------------------------------ */

function productState(p: PdmProduct): ReactNode {
  if (pdmSelectable(p)) return <Chip tone="ok">freigegeben · ohne Pass</Chip>;
  return p.passport === 'published' ? <Chip tone="neutral">DPP vorhanden</Chip> : <Chip tone="neutral">in Konstruktion</Chip>;
}

export function ProductChoice({ run, value, onChange }: { run: WorkflowDemoState; value: SetupDraft; onChange: Change }) {
  const uid = useId();
  const [query, setQuery] = useState('');
  const [range, setRange] = useState<DateRange>(EMPTY_RANGE);
  const q = query.trim().toLowerCase();
  const shown = PDM_PRODUCTS.filter(
    (p) =>
      (!q || `${p.name} ${p.id} ${p.revision} ${p.productClass}`.toLowerCase().includes(q)) &&
      ((!range.from && !range.to) || (!!p.releasedAt && inRange(p.releasedAt, range))),
  );
  const chosen = PDM_PRODUCTS.find((p) => p.id === value.productId);
  const company = assessmentFor(run.scenario).companyContext;
  return (
    <>
      <p className="wf-you__lead">
        Für welches Produkt entsteht der Pass? Gesucht wird im angebundenen PDM (CONTACT). Wählbar ist eine freigegebene Revision ohne bestehenden Pass.
      </p>
      <div className="wf-filter">
        <div className="wf-you__field wf-filter__search">
          <label htmlFor={`${uid}-q`}>Suche (Name, Artikelnummer, Revision, Klasse)</label>
          <input id={`${uid}-q`} type="search" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
        </div>
        <RangeFields label="Freigegeben zwischen" value={range} onChange={setRange} />
        {(range.from || range.to || q) && (
          <button type="button" className="wf-link" onClick={() => { setRange(EMPTY_RANGE); setQuery(''); }}>
            Filter zurücksetzen
          </button>
        )}
      </div>
      <div className="wf-pick__bar">
        <span aria-live="polite">{shown.length} von {PDM_PRODUCTS.length} Produkten</span>
      </div>
      {shown.length === 0 ? (
        <p className="wf-you__hint">Keine Produkte für diese Suche.</p>
      ) : (
        <ul className="wf-pick" aria-label="Produkte im PDM">
          {shown.map((p) => (
            <li key={p.id} className={`wf-pick__item${value.productId === p.id ? ' is-selected' : ''}`}>
              <label className="wf-pick__main">
                <input
                  type="radio"
                  name={`${uid}-product`}
                  value={p.id}
                  checked={value.productId === p.id}
                  disabled={!pdmSelectable(p)}
                  onChange={() => onChange({ productId: p.id, instanceId: p.instanceId })}
                />
                <span>
                  <strong>
                    {p.name} · {p.revision}
                  </strong>
                  <span className="wf-pick__meta">
                    {productState(p)}
                    <span>{p.id}</span>
                    <span>{p.productClass}</span>
                    <span>
                      {p.chemistry} · {p.capacity}
                    </span>
                    <span>{p.releasedAt ? `freigegeben ${fmtDate(p.releasedAt)}` : 'noch nicht freigegeben'}</span>
                  </span>
                </span>
              </label>
              {p.passport === 'published' && (
                <Link className="wf-mini" to={`/${passportPath(p.id)}`} target="_blank" rel="noopener">
                  <Icon name="link" size={14} /> DPP öffnen
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
      {chosen && (
        <KV
          rows={[
            { label: 'Produkt', value: `${chosen.name} · ${chosen.id} · ${chosen.type}` },
            { label: 'Revision · BOM', value: `${chosen.revision} · ${chosen.bomStatus}` },
            { label: 'Identifikatoren', value: `Modell ${chosen.id}${chosen.instanceId ? ` · Einzelbatterie ${chosen.instanceId} (ERP/MES)` : ' · Einzelbatterie noch nicht erzeugt'}` },
            { label: 'Wirtschaftsakteur', value: `${company.name} – ${ROLE_LABEL[company.role]}` },
            { label: 'Dublettenprüfung', value: <Chip tone="ok">kein DPP für diese Produktidentität</Chip> },
            { label: 'Quelle', value: `PDM (CONTACT) · Stand ${fmtDate(chosen.syncedAt)}` },
          ]}
        />
      )}
      <p className="wf-you__hint">Die rechtlich erforderliche Granularität (Modell, Charge, Einzelbatterie) prüft 03 verbindlich.</p>
    </>
  );
}
