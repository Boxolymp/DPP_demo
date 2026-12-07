import { DATASET_FULL, datasetFor, MANUAL_ATTRIBUTE, SUPPLIER_GAPS } from './integration/mock';
import type { ConsolidatedDataset } from './integration/model';
import { fmtValue } from './integration/view';
import { MODE_LABEL } from './publishing';
import { CATEGORY_LABEL, fmtDate } from './regulatory/model';
import { assessmentFor, REG_ASSESSMENT } from './regulatory/mock';
import type { TodoView } from './regulatory/view';
import { REQUEST, REQUESTED } from './request';
import { NEW_PRODUCT, PDM_PRODUCTS, pdmProductById, pdmSelectable } from './fixtures';
import {
  DEFAULT_TEMPLATE_ID,
  OFFICIAL_TEMPLATES,
  OWN_TEMPLATES,
  TEMPLATE_STATUS_LABEL,
  templateById,
  templateStats,
  usable,
  type PassTemplate,
} from './templates';
import type { BatteryCategory } from './regulatory/model';
import type { AgentTask, PassSetup, StageId, TaskInput, UserTaskId, WorkflowDemoState } from './types';

/**
 * Aufgaben des Menschen im Szenario „Neuen Produktpass anlegen“: Die Agenten bereiten vor,
 * der Ablauf hält an der Aufgabe an, bis sie bestätigt ist. Hier stehen Zuordnung, Vorgaben
 * für „Überspringen“ und die Befunde (Details) der erledigten Aufgaben.
 */

export const USER_TASK_STAGE: Record<UserTaskId, StageId> = {
  template: 'start',
  product: 'start',
  classify: '01',
  complete: '02',
  send: '03',
  accept: '02',
  release: '04',
  review: '06',
  publish: '07',
};

/** Reihenfolge der Aufgaben im Ablauf (auch für die Anzeige erledigter Aufgaben je Schritt). */
export const USER_TASK_ORDER: readonly UserTaskId[] = ['template', 'product', 'classify', 'complete', 'send', 'accept', 'release', 'review', 'publish'];

/** Vorschlag für die manuelle Eingabe; wird nur beim Überspringen automatisch eingesetzt. */
export const SAFETY_REF_SUGGESTION = 'SI-0300 Sicherheitshinweise, Rev. 01';

/** Mindestlänge einer manuell erfassten Dokumentreferenz. */
export const MIN_MANUAL_LENGTH = 3;

export const isOpenUserTask = (task: AgentTask | undefined, run: WorkflowDemoState): task is AgentTask & { userTask: UserTaskId } =>
  !!task?.userTask && !run.input.confirmed.includes(task.userTask);

/** Ausgangsbasis aus einem Katalog-Template. */
export const templateSetup = (t: PassTemplate): Partial<PassSetup> => ({
  source: 'template',
  templateId: t.id,
  templateName: t.name,
  templateCategory: t.category,
  importFile: undefined,
  importSummary: undefined,
});

/** Eingaben, mit denen „Überspringen“ eine Aufgabe bestätigt. */
export function defaultInput(task: UserTaskId, run?: WorkflowDemoState): TaskInput | undefined {
  switch (task) {
    case 'template':
      return { setup: templateSetup(templateById(DEFAULT_TEMPLATE_ID)!) };
    case 'product':
      return { setup: { productId: NEW_PRODUCT.id } };
    case 'classify': {
      // Passt das gewählte Template nicht zur Einstufung, übernimmt „Überspringen“ das passende.
      const fit = run ? templateFit(run) : undefined;
      return fit && !fit.fits && fit.alternatives[0] ? { setup: templateSetup(fit.alternatives[0]) } : undefined;
    }
    case 'complete':
      return { manual: { [MANUAL_ATTRIBUTE]: SAFETY_REF_SUGGESTION } };
    default:
      return undefined;
  }
}

/** Gewähltes Produkt bekannt (außerhalb von „Neuen Produktpass anlegen“ immer). */
export const productChosen = (run: WorkflowDemoState) => run.scenario !== 'newPassport' || run.input.confirmed.includes('product');

/** Für die gewählte Kategorie nutzbare Templates (eigene vor offiziellen). */
export const templatesFor = (category: BatteryCategory | undefined) =>
  [...OWN_TEMPLATES, ...OFFICIAL_TEMPLATES].filter((t) => usable(t) && t.category === category);

/** Passt das gewählte Template bzw. der Import zur Einstufung aus Schritt 01? */
export function templateFit(run: WorkflowDemoState) {
  const category = assessmentFor(run.scenario).productContext.category;
  const setup = run.input.setup;
  const fits = !!setup && !!category && setup.templateCategory === category;
  return { setup, category, fits, alternatives: fits ? [] : templatesFor(category) };
}

const categoryLabel = (c: string | undefined) => (c && c in CATEGORY_LABEL ? CATEGORY_LABEL[c as BatteryCategory] : 'nicht erkannt');

/** Befunde der Agenten-To-dos in Schritt 00 (P01–P04). */
export function setupViewsFor(run: WorkflowDemoState): Record<string, TodoView> {
  const stats = templateStats();
  const setup = run.input.setup;
  const product = pdmProductById(setup?.productId);
  const selectable = PDM_PRODUCTS.filter(pdmSelectable).length;
  return {
    P01: {
      findings: [
        { label: 'Eigene Templates', value: OWN_TEMPLATES.map((t) => `${t.name} (${TEMPLATE_STATUS_LABEL[t.status]})`).join(' · ') },
        { label: 'Offizieller Katalog', value: `${OFFICIAL_TEMPLATES.length} Templates importierbar`, tone: 'info' },
        { label: 'Struktur', value: `${stats.submodels} Teilmodelle · ${stats.elements} Datenelemente` },
      ],
      summary: `${OWN_TEMPLATES.length} eigene Templates geladen`,
    },
    P02: {
      findings: PDM_PRODUCTS.map((p) => ({
        label: `${p.name} · ${p.revision}`,
        value: pdmSelectable(p) ? 'freigegeben · ohne Pass' : p.passport === 'published' ? 'Pass vorhanden' : 'in Konstruktion',
        tone: pdmSelectable(p) ? ('ok' as const) : ('neutral' as const),
      })),
      summary: `${PDM_PRODUCTS.length} Produkte, ${selectable} ohne Pass wählbar`,
    },
    P03: {
      findings: product
        ? [
            { label: 'Produkt', value: `${product.name} · ${product.id}`, tone: 'ok' },
            { label: 'Revision', value: product.revision },
            { label: 'Chemie · Kapazität', value: `${product.chemistry} · ${product.capacity}` },
          ]
        : [{ label: 'Produkt', value: 'noch nicht gewählt', tone: 'warn' }],
      summary: product ? `${product.name} übernommen` : 'wartet auf Ihre Auswahl',
    },
    P04: {
      findings: [
        { label: 'Template', value: setup?.templateName ?? '–' },
        { label: 'Readiness', value: 'Anforderungskatalog, Anbindungen und Bereitstellung aus der Battery X-200' },
      ],
      summary: 'Prozessinstanz gestartet',
    },
  };
}

/** Bestätigte Aufgaben eines Schritts in Ablaufreihenfolge. */
export const confirmedIn = (run: WorkflowDemoState, stage: StageId): UserTaskId[] =>
  USER_TASK_ORDER.filter((t) => USER_TASK_STAGE[t] === stage && run.input.confirmed.includes(t));

/* --- Kennzahlen, die die Aufgaben zur Prüfung vorlegen --------------------- */

const attr = (d: ConsolidatedDataset, target: string) => d.consolidatedAttributes.find((a) => a.targetAttribute === target);

/** Masse je kWh, gerundet auf eine Nachkommastelle – nur wenn beide Werte vorliegen. */
function massPerKwh(d: ConsolidatedDataset): number | undefined {
  const m = attr(d, 'battery.mass')?.value;
  const c = attr(d, 'battery.ratedCapacity')?.value;
  return typeof m === 'number' && typeof c === 'number' && c ? Math.round((m / c) * 10) / 10 : undefined;
}

/** Vergleich mit dem Vorgängerprodukt (Battery X-200) als Plausibilitätshinweis, keine Prüfregel. */
export function predecessorComparison(run: WorkflowDemoState) {
  const now = massPerKwh(datasetFor(run));
  const before = massPerKwh(DATASET_FULL);
  return {
    name: REG_ASSESSMENT.productContext.name,
    now: now === undefined ? '–' : fmtValue(now, 'kg/kWh'),
    before: before === undefined ? '–' : fmtValue(before, 'kg/kWh'),
  };
}

/** Unterschiede im Anforderungsumfang gegenüber dem Vorgängerprodukt (Status je Anforderung). */
export function catalogDiff(run: WorkflowDemoState): string[] {
  const base = new Map(REG_ASSESSMENT.requirements.map((r) => [r.id, r.status]));
  return assessmentFor(run.scenario)
    .requirements.filter((r) => base.get(r.id) !== r.status)
    .map((r) => r.title);
}

/** Befunde der erledigten Aufgaben (Details in der Mitte). */
export function userTaskViewsFor(run: WorkflowDemoState): Record<string, TodoView> {
  const a = assessmentFor(run.scenario);
  const p = a.productContext;
  const d = datasetFor(run);
  const diff = catalogDiff(run);
  const manual = run.input.manual[MANUAL_ATTRIBUTE];
  const supplied = SUPPLIER_GAPS.map((t) => attr(d, t)).filter((x) => x !== undefined);
  const cmp = predecessorComparison(run);
  const setup = run.input.setup;
  const product = pdmProductById(setup?.productId);
  const fit = templateFit(run);
  return {
    U01: {
      findings: setup
        ? [
            { label: setup.source === 'import' ? 'Importierter Datensatz' : 'Template', value: setup.templateName, tone: 'ok' },
            { label: 'Kategorie laut Template', value: categoryLabel(setup.templateCategory) },
            ...(setup.importSummary ? [{ label: 'Struktur', value: setup.importSummary }] : []),
          ]
        : [{ label: 'Ausgangsbasis', value: 'noch nicht gewählt', tone: 'warn' }],
      summary: setup?.source === 'import' ? 'Von Ihnen importiert' : 'Von Ihnen gewählt',
    },
    U02: {
      findings: product
        ? [
            { label: 'Produkt', value: `${product.name} · ${product.id}`, tone: 'ok' },
            { label: 'Revision', value: `${product.revision} · freigegeben` },
            { label: 'Quelle', value: 'PDM (CONTACT)' },
          ]
        : [{ label: 'Produkt', value: 'noch nicht gewählt', tone: 'warn' }],
      summary: 'Von Ihnen gewählt',
    },
    U03: {
      findings: [
        { label: 'Kategorie', value: p.category ? CATEGORY_LABEL[p.category] : 'nicht bestimmbar', tone: 'ok' },
        { label: 'Anforderungskatalog', value: `${a.catalogVersion} · ${a.requirements.length} Anforderungen`, tone: 'ok' },
        { label: 'Template', value: fit.setup ? `${fit.setup.templateName} · ${fit.fits ? 'passt' : 'passt nicht'}` : '–', tone: fit.fits ? 'ok' : 'warn' },
        { label: `Unterschied zu ${REG_ASSESSMENT.productContext.name}`, value: diff.length ? diff.join(', ') : 'keiner im Anforderungsumfang' },
      ],
      summary: 'Von Ihnen bestätigt',
    },
    U04: {
      findings: [
        { label: 'Sicherheitshinweise (manuell erfasst)', value: manual ?? '–', tone: manual ? 'ok' : 'warn' },
        { label: 'Nachforderung', value: `${REQUESTED.map((i) => i.label).join(', ')} bei ${REQUEST.supplier}`, tone: 'info' },
      ],
      summary: 'Von Ihnen ergänzt · Nachforderung gestartet',
    },
    U05: {
      findings: [
        { label: 'Empfänger', value: `${REQUEST.supplier} · ${REQUEST.channel}` },
        { label: 'Frist', value: fmtDate(REQUEST.deadline) },
      ],
      summary: 'Von Ihnen gesendet',
    },
    U06: {
      findings: supplied.map((x) => ({ label: x.label, value: fmtValue(x.value, x.unit), tone: x.status === 'available' ? ('ok' as const) : ('warn' as const) })),
      summary: 'Von Ihnen geprüft und übernommen',
    },
    U07: {
      findings: [
        { label: 'Geprüfte Datenpunkte', value: String(d.coverage.total) },
        { label: `Masse je kWh (${cmp.name})`, value: `${cmp.now} (${cmp.before})` },
      ],
      summary: 'Von Ihnen freigegeben',
    },
    U08: {
      findings: [{ label: 'Öffentliche Sicht', value: 'geprüft', tone: 'ok' }],
      summary: 'Von Ihnen geprüft · Pass erzeugt',
    },
    U09: {
      findings: [
        { label: 'Bereitstellung', value: MODE_LABEL[run.publishing.mode] },
        { label: 'Kennung', value: run.product.id },
      ],
      summary: 'Von Ihnen freigegeben',
    },
  };
}
