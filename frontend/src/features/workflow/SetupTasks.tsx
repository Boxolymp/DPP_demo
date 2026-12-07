import { useId, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../../components/ui/Icon';
import { saveFile } from '../../lib/download';
import { PDM_PRODUCTS, pdmSelectable, type PdmProduct } from './fixtures';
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
import type { PassSetup } from './types';
import { templateSetup } from './userTasks';

/**
 * Entscheidungen in Schritt 00 von „Neuen Produktpass anlegen“: Ausgangsbasis (Template aus dem
 * Katalog oder importierter Datensatz) und Produkt aus dem angebundenen PDM. Filter, Katalog-Import
 * und Download wirken nur in dieser Karte; übernommen wird erst die bestätigte Auswahl.
 */

type SetupDraft = Partial<PassSetup>;
type Change = (s: SetupDraft) => void;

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
        Struktur: {stats.submodels} Teilmodelle · {stats.elements} Datenelemente
      </summary>
      <p className="wf-you__hint">
        Zugriff laut Template: {TEMPLATE_ACCESS.map((a) => `${a} ${stats.byAccess[a]}`).join(' · ')}
      </p>
      <KV rows={TEMPLATE_SUBMODELS.map((s) => ({ label: s.label, value: `${s.elements.length} Elemente` }))} />
    </details>
  );
}

/* --- Ausgangsbasis: Template oder Import ---------------------------------- */

const DEFAULT_STATUSES: TemplateStatus[] = ['draft', 'published'];

function TemplateList({ value, onChange }: { value: SetupDraft; onChange: Change }) {
  const uid = useId();
  const [statuses, setStatuses] = useState<TemplateStatus[]>(DEFAULT_STATUSES);
  const [range, setRange] = useState<DateRange>(EMPTY_RANGE);
  const [official, setOfficial] = useState(false);
  const all = official ? [...OWN_TEMPLATES, ...OFFICIAL_TEMPLATES] : OWN_TEMPLATES;
  const shown = filterTemplates(all, statuses, range);
  const filtered = range.from || range.to || statuses.join() !== DEFAULT_STATUSES.join();
  const selected = templateById(value.source === 'template' ? value.templateId : undefined);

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
        <button type="button" className="wf-mini" onClick={() => setOfficial(true)} disabled={official}>
          <Icon name="download" size={14} /> {official ? `${OFFICIAL_TEMPLATES.length} offizielle Templates importiert` : 'Offizielle Templates importieren'}
        </button>
      </div>

      {shown.length === 0 ? (
        <p className="wf-you__hint">Keine Templates für diesen Filter.</p>
      ) : (
        <ul className="wf-pick" aria-label="Templates">
          {shown.map((t) => (
            <li key={t.id} className={`wf-pick__item${selected?.id === t.id ? ' is-selected' : ''}`}>
              <label className="wf-pick__main">
                <input
                  type="radio"
                  name={`${uid}-tpl`}
                  value={t.id}
                  checked={selected?.id === t.id}
                  disabled={!usable(t)}
                  onChange={() => onChange(templateSetup(t))}
                />
                <span>
                  <strong>{t.name}</strong>
                  <span className="wf-pick__meta">
                    <Chip tone={STATUS_TONE[t.status]}>{TEMPLATE_STATUS_LABEL[t.status]}</Chip>
                    <Chip tone={t.origin === 'official' ? 'info' : 'neutral'}>{t.origin === 'official' ? 'Offiziell' : 'Eigenes'}</Chip>
                    <span>{CATEGORY_LABEL[t.category]}</span>
                    <span>erstellt {fmtDate(t.createdAt)}</span>
                    {t.usedFor && <span>genutzt für {t.usedFor}</span>}
                    {!usable(t) && <span>archiviert – nicht für neue Pässe</span>}
                  </span>
                </span>
              </label>
              <button type="button" className="wf-mini" onClick={() => downloadTemplate(t)} aria-label={`Template „${t.name}“ herunterladen (JSON)`}>
                <Icon name="download" size={14} /> JSON
              </button>
            </li>
          ))}
        </ul>
      )}
      {selected && <Structure />}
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
    onChange({});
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
          source: 'import',
          templateId: 'import',
          templateName: r.template.name,
          templateCategory: r.template.category,
          importFile: r.template.fileName,
          importSummary: `${r.template.submodels} Teilmodelle (${r.template.known} Batteriepass) · ${r.template.elements} Datenelemente`,
        });
      },
      () => token === reads.current && setError('Die Datei konnte nicht gelesen werden.'),
    );
  };

  return (
    <>
      <div className="wf-you__field">
        <label htmlFor={`${uid}-file`}>JSON-Datei wählen (open-dpp oder AAS)</label>
        <input id={`${uid}-file`} type="file" accept=".json,application/json" onChange={(e) => onFile(e.target.files?.[0])} aria-describedby={`${uid}-hint`} />
        <small id={`${uid}-hint`}>
          Die Datei bleibt im Browser. Übernommen wird die Struktur, keine Werte – die holen die Agenten aus den angebundenen Systemen.
        </small>
      </div>
      {error && <p className="wf-you__error" role="alert">{error}</p>}
      {result && value.source === 'import' && (
        <KV
          rows={[
            { label: 'Datensatz', value: <>{result.name} <Chip tone="warn">Importiert · ungeprüft</Chip></> },
            { label: 'Inhaltsspezifikation', value: result.contentSpecificationId ?? 'nicht angegeben' },
            { label: 'Kategorie laut Datei', value: categoryLabel(result.category) },
            { label: 'Teilmodelle', value: `${result.submodels} (davon ${result.known} der Batteriepass-Struktur)` },
            { label: 'Datenelemente', value: String(result.elements) },
          ]}
        />
      )}
    </>
  );
}

export function TemplateChoice({ value, onChange }: { value: SetupDraft; onChange: Change }) {
  const uid = useId();
  const [mode, setMode] = useState<PassSetup['source']>(value.source ?? 'template');
  const pick = (m: PassSetup['source']) => {
    if (m === mode) return;
    setMode(m);
    onChange({});
  };
  const options: [PassSetup['source'], string, string][] = [
    ['template', 'Template verwenden', 'eigenes oder offizielles Template'],
    ['import', 'Datensatz importieren', 'open-dpp- oder AAS-JSON'],
  ];
  return (
    <>
      <p className="wf-you__lead">Womit soll der Pass beginnen? Ein Template legt fest, welche Angaben der Pass enthält und wer sie sehen darf.</p>
      <div className="wf-seg" role="radiogroup" aria-label="Ausgangsbasis">
        {options.map(([m, label, sub]) => (
          <label key={m} className={`wf-seg__opt${mode === m ? ' is-active' : ''}`}>
            <input type="radio" name={`${uid}-mode`} checked={mode === m} onChange={() => pick(m)} />
            <span>
              <strong>{label}</strong>
              <small>{sub}</small>
            </span>
          </label>
        ))}
      </div>
      {mode === 'template' ? <TemplateList value={value} onChange={onChange} /> : <ImportPanel value={value} onChange={onChange} />}
    </>
  );
}

/* --- Produkt aus dem PDM --------------------------------------------------- */

function productState(p: PdmProduct): ReactNode {
  if (pdmSelectable(p)) return <Chip tone="ok">freigegeben · ohne Pass</Chip>;
  return p.passport === 'published' ? <Chip tone="neutral">Pass vorhanden</Chip> : <Chip tone="neutral">in Konstruktion</Chip>;
}

export function ProductChoice({ value, onChange }: { value: SetupDraft; onChange: Change }) {
  const uid = useId();
  const [range, setRange] = useState<DateRange>(EMPTY_RANGE);
  const shown = PDM_PRODUCTS.filter((p) => (!range.from && !range.to) || (!!p.releasedAt && inRange(p.releasedAt, range)));
  return (
    <>
      <p className="wf-you__lead">
        Produkte aus dem angebundenen PDM (CONTACT). Wählbar ist eine freigegebene Revision, die noch keinen Produktpass hat.
      </p>
      <div className="wf-filter">
        <RangeFields label="Freigegeben zwischen" value={range} onChange={setRange} />
        {(range.from || range.to) && (
          <button type="button" className="wf-link" onClick={() => setRange(EMPTY_RANGE)}>
            Filter zurücksetzen
          </button>
        )}
      </div>
      <div className="wf-pick__bar">
        <span aria-live="polite">{shown.length} von {PDM_PRODUCTS.length} Produkten</span>
      </div>
      {shown.length === 0 ? (
        <p className="wf-you__hint">Keine Produkte für diesen Zeitraum.</p>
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
                  onChange={() => onChange({ productId: p.id })}
                />
                <span>
                  <strong>
                    {p.name} · {p.revision}
                  </strong>
                  <span className="wf-pick__meta">
                    {productState(p)}
                    <span>{p.id}</span>
                    <span>
                      {p.type} · {p.chemistry} · {p.capacity}
                    </span>
                    <span>{p.releasedAt ? `freigegeben ${fmtDate(p.releasedAt)}` : 'noch nicht freigegeben'}</span>
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
