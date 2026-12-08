import { DEFAULT_CONFIG, effectiveTemplate, ENVIRONMENT_LABEL, EXISTING_DPPS, manifestHash, moduleById, readiness, regulatoryMatch, setupCategory, START_LABEL, structureCoverage } from './dppPath';
import { NEW_PRODUCT, PDM_PRODUCTS, pdmProductById, pdmSelectable } from './fixtures';
import { datasetFor, MANUAL_ATTRIBUTE, SUPPLIER_GAPS } from './integration/mock';
import type { ConsolidatedDataset } from './integration/model';
import { fmtValue } from './integration/view';
import { MODE_LABEL } from './publishing';
import { CATEGORY_LABEL, fmtDate, type BatteryCategory } from './regulatory/model';
import { assessmentFor, REG_ASSESSMENT } from './regulatory/mock';
import type { TodoView } from './regulatory/view';
import { REQUEST, REQUESTED } from './request';
import { OFFICIAL_TEMPLATES, OWN_TEMPLATES, TEMPLATE_STATUS_LABEL, templateById, templateStats, usable, type PassTemplate } from './templates';
import type { AgentTask, PassSetup, StageId, TaskInput, UserTaskId, WorkflowDemoState } from './types';

/**
 * Aufgaben des Menschen im Szenario „Neuen Produktpass anlegen“ (DPP-Pfad 01–09): Das System
 * bereitet vor, der Ablauf hält an der Aufgabe, bis sie bestätigt ist. Hier stehen Zuordnung,
 * Vorgaben für „Überspringen“ und die Befunde (Details) der erledigten Aufgaben.
 */

export const USER_TASK_STAGE: Record<UserTaskId, StageId> = {
  configure: 'start',
  product: 'binding',
  matching: '01',
  complete: '02',
  send: '03',
  accept: '02',
  create: '06',
  approve: 'review',
  publish: '07',
  share: 'sharing',
};

/** Reihenfolge der Aufgaben im Ablauf (auch für die Anzeige erledigter Aufgaben je Schritt). */
export const USER_TASK_ORDER: readonly UserTaskId[] = ['configure', 'product', 'matching', 'complete', 'send', 'accept', 'create', 'approve', 'publish', 'share'];

/** Vorschlag für die manuelle Eingabe; wird nur beim Überspringen automatisch eingesetzt. */
export const SAFETY_REF_SUGGESTION = 'SI-0300 Sicherheitshinweise, Rev. 01';

/** Mindestlänge einer manuell erfassten Dokumentreferenz bzw. eines Freigabekommentars. */
export const MIN_MANUAL_LENGTH = 3;

export const isOpenUserTask = (task: AgentTask | undefined, run: WorkflowDemoState): task is AgentTask & { userTask: UserTaskId } =>
  !!task?.userTask && !run.input.confirmed.includes(task.userTask);

/** Ausgangsbasis aus einem Katalog-Template (ersetzt Import und Kopie). */
export const templateSetup = (t: PassTemplate): Partial<PassSetup> => ({
  start: 'template',
  templateId: t.id,
  templateName: t.name,
  templateCategory: t.category,
  importFile: undefined,
  importSummary: undefined,
  copyFrom: undefined,
});

/** Eingaben, mit denen „Überspringen“ eine Aufgabe bestätigt. */
export function defaultInput(task: UserTaskId, run?: WorkflowDemoState): TaskInput | undefined {
  switch (task) {
    case 'configure':
      return { setup: { ...DEFAULT_CONFIG, ...templateSetup(templateById(DEFAULT_CONFIG.templateId)!) } };
    case 'product': {
      const p = pdmProductById(NEW_PRODUCT.id)!;
      return { setup: { productId: p.id, instanceId: p.instanceId } };
    }
    case 'matching': {
      // Passt die Ausgangsbasis nicht zur Einstufung, übernimmt „Überspringen“ das passende Template.
      const fit = run ? templateFit(run) : undefined;
      return fit && !fit.fits && fit.alternatives[0] ? { setup: templateSetup(fit.alternatives[0]) } : undefined;
    }
    case 'complete':
      return { manual: { [MANUAL_ATTRIBUTE]: SAFETY_REF_SUGGESTION } };
    case 'share':
      return { shares: [] };
    default:
      return undefined;
  }
}

/** Gewähltes Produkt bekannt (außerhalb von „Neuen Produktpass anlegen“ immer). */
export const productChosen = (run: WorkflowDemoState) => run.scenario !== 'newPassport' || run.input.confirmed.includes('product');

/** Für die gewählte Kategorie nutzbare Templates (eigene vor offiziellen). */
export const templatesFor = (category: BatteryCategory | undefined) =>
  [...OWN_TEMPLATES, ...OFFICIAL_TEMPLATES].filter((t) => usable(t) && !t.outdated && t.category === category);

/**
 * Passt die Ausgangsbasis zur Einstufung aus 03? „Von Grund auf“ passt immer – die Baseline
 * entsteht dort aus den Regeln. Template, Kopie und Import müssen zur Kategorie passen.
 */
export function templateFit(run: WorkflowDemoState) {
  const category = assessmentFor(run.scenario).productContext.category;
  const setup = run.input.setup;
  const fits = !!setup && !!category && (setup.start === 'scratch' || setupCategory(setup) === category);
  return { setup, category, fits, alternatives: fits ? [] : templatesFor(category) };
}

export const categoryLabel = (c: string | undefined) => (c && c in CATEGORY_LABEL ? CATEGORY_LABEL[c as BatteryCategory] : 'nicht erkannt');

/** Kurzbezeichnung der Ausgangsbasis. */
export function basisText(setup: Partial<PassSetup> | undefined): string {
  if (!setup?.start) return '–';
  if (setup.start === 'scratch') return START_LABEL.scratch.title;
  if (setup.start === 'copy') return `Kopie der Konfiguration von ${EXISTING_DPPS.find((d) => d.id === setup.copyFrom)?.name ?? '–'}`;
  if (setup.importFile) return `Import: ${setup.templateName ?? setup.importFile}`;
  return effectiveTemplate(setup)?.name ?? setup.templateName ?? '–';
}

/** Befunde der System-To-dos in 01/02 (P01–P04). */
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
        { label: 'Bestehende DPPs', value: EXISTING_DPPS.map((d) => `${d.name} v${d.version}`).join(' · ') },
        { label: 'Struktur', value: `${stats.submodels} Teilmodelle · ${stats.elements} Datenelemente` },
      ],
      summary: `${OWN_TEMPLATES.length} eigene Templates und ${EXISTING_DPPS.length} bestehender DPP geladen`,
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
            { label: 'Revision', value: `${product.revision} · ${product.bomStatus}` },
            { label: 'Einzelbatterie', value: product.instanceId ? `${product.instanceId} (ERP/MES)` : 'noch nicht erzeugt' },
            { label: 'Dublettenprüfung', value: 'kein bestehender DPP für diese Produktidentität', tone: 'ok' },
          ]
        : [{ label: 'Produkt', value: 'noch nicht gewählt', tone: 'warn' }],
      summary: product ? `${product.name} gebunden · keine Dublette` : 'wartet auf Ihre Auswahl',
    },
    P05: {
      findings: setup
        ? [
            { label: 'Entwurf', value: `${setup.name} · Konfiguration v1`, tone: 'ok' },
            { label: 'Status', value: 'Entwurf – noch keine Aussage zur Konformität' },
          ]
        : [{ label: 'Entwurf', value: 'wartet auf Ihre Konfiguration', tone: 'warn' }],
      summary: setup ? 'Entwurf angelegt' : 'wartet auf Ihre Konfiguration',
    },
    P04: {
      findings: [
        { label: 'Ausgangsbasis', value: basisText(setup) },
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
  const d = datasetFor(run);
  const setup = run.input.setup;
  const product = pdmProductById(setup?.productId);
  const manual = run.input.manual[MANUAL_ATTRIBUTE];
  const supplied = SUPPLIER_GAPS.map((t) => attr(d, t)).filter((x) => x !== undefined);
  const m = regulatoryMatch(run);
  const sc = structureCoverage(run);
  const r = readiness(run);
  const approval = run.input.approvals.find((x) => x.decision === 'approve');
  return {
    U01: {
      findings: setup
        ? [
            { label: 'Ausgangsbasis', value: basisText(setup), tone: 'ok' },
            { label: 'Name · Zweck', value: `${setup.name} · ${setup.purpose}` },
            { label: 'Module', value: setup.modules.map((id) => moduleById(id)?.label ?? id).join(', ') || 'keine' },
            { label: 'Umgebung', value: ENVIRONMENT_LABEL[setup.environment] },
          ]
        : [{ label: 'Konfiguration', value: 'noch nicht gewählt', tone: 'warn' }],
      summary: 'Von Ihnen konfiguriert · Entwurf angelegt',
    },
    U02: {
      findings: product
        ? [
            { label: 'Produkt', value: `${product.name} · ${product.id}`, tone: 'ok' },
            { label: 'Revision', value: `${product.revision} · freigegeben` },
            { label: 'Einzelbatterie', value: setup?.instanceId ?? 'noch nicht erzeugt' },
            { label: 'Quelle', value: 'PDM (CONTACT)' },
          ]
        : [{ label: 'Produkt', value: 'noch nicht gewählt', tone: 'warn' }],
      summary: 'Von Ihnen bestätigt',
    },
    U03: {
      findings: [
        { label: 'Kategorie', value: categoryLabel(m.category), tone: 'ok' },
        { label: 'Anforderungskatalog', value: `${a.catalogVersion} · ${a.requirements.length} Anforderungen`, tone: 'ok' },
        { label: 'Strukturabdeckung', value: `${sc.value} (${sc.covered} von ${sc.total} Pflichtfeldern)`, tone: 'ok' },
        { label: 'Granularität', value: m.granularity },
        { label: 'Bedingt – in Klärung', value: String(m.counts.conditional), tone: m.counts.conditional ? 'warn' : 'ok' },
      ],
      summary: 'Von Ihnen übernommen · Konfiguration geprüft',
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
        { label: 'Pflichtdaten verfügbar', value: `${r.mandatory.ready} von ${r.mandatory.total}` },
        { label: 'Version', value: '1.0 (Entwurf)' },
      ],
      summary: 'Von Ihnen ausgelöst',
    },
    U08: {
      findings: [
        { label: 'Entscheidung', value: approval ? 'zur Veröffentlichung freigegeben' : 'ausstehend', tone: approval ? 'ok' : 'warn' },
        { label: 'Prüfsumme der Version', value: approval?.hash ?? manifestHash(run) },
        { label: 'Vorherige Entscheidungen', value: String(run.input.approvals.filter((x) => x.decision !== 'approve').length) },
      ],
      summary: 'Von Ihnen freigegeben',
    },
    U09: {
      findings: [
        { label: 'Bereitstellung', value: MODE_LABEL[run.publishing.mode] },
        { label: 'Umgebung', value: setup ? ENVIRONMENT_LABEL[setup.environment] : '–' },
        { label: 'EU-Registry', value: 'simuliert – keine echte Registrierung', tone: 'info' },
      ],
      summary: 'Von Ihnen gestartet',
    },
    U10: {
      findings: [{ label: 'Genutzte Kanäle', value: run.input.shares.join(', ') || 'keine zusätzlichen' }],
      summary: 'Von Ihnen abgeschlossen',
    },
  };
}
