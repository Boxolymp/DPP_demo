import { datasetFor, MANUAL_ATTRIBUTE } from './integration/mock';
import type { CoverageStatus } from './integration/model';
import { publicPassport } from './passport';
import { assessmentFor } from './regulatory/mock';
import type { AccessClass, Applicability, BatteryCategory, ReqCategory, Requirement } from './regulatory/model';
import type { TodoView } from './regulatory/view';
import { TEMPLATE_SUBMODELS, templateById } from './templates';
import type { PassSetup, StartMode, WorkflowDemoState } from './types';

/**
 * Fachlogik des DPP-Pfads 01–09 im Szenario „Neuen Produktpass anlegen“ (Spezifikation
 * „DPP Management & Product Data Exchange“ v2.0): Konfiguration (01), regulatorischer Abgleich
 * (03), Datenbereitschaft (04), Statusdimensionen und Prüfsumme der Version. Rein und
 * deterministisch; Werte stammen aus Assessment und konsolidiertem Datensatz, nie aus der UI.
 */

/* --- 01 Configure DPP ----------------------------------------------------- */

export const START_LABEL: Record<StartMode, { title: string; sub: string }> = {
  template: { title: 'Template verwenden', sub: 'eigenes, offizielles oder importiertes Template' },
  scratch: { title: 'Von Grund auf', sub: 'leerer Entwurf – die regulatorische Baseline kommt in 03' },
  copy: { title: 'Aus bestehendem DPP', sub: 'Konfiguration übernehmen, keine Produktwerte' },
};

export type ModuleKind = 'contractual' | 'voluntary' | 'internal';

export interface DppModule {
  id: string;
  label: string;
  kind: ModuleKind;
  hint: string;
}

/** Wählbare Zusatzmodule; standardmäßig nicht öffentlich. */
export const MODULES: readonly DppModule[] = [
  { id: 'customer', label: 'Kundenanforderungen', kind: 'contractual', hint: 'vertragliche Angaben für Abnehmer' },
  { id: 'sustainability', label: 'Zusätzliche Nachhaltigkeitsdaten', kind: 'voluntary', hint: 'über die Pflicht hinaus' },
  { id: 'service', label: 'Service & Reparatur', kind: 'voluntary', hint: 'Werkstatt- und Ersatzteilinformationen' },
  { id: 'circular', label: 'Circular Economy', kind: 'voluntary', hint: 'Second Life, Wiederaufbereitung' },
  { id: 'intelligence', label: 'Product Intelligence', kind: 'internal', hint: 'interne Analytics – kein DPP-Inhalt' },
];

export const MODULE_KIND_LABEL: Record<ModuleKind, string> = {
  contractual: 'vertraglich',
  voluntary: 'freiwillig',
  internal: 'intern, kein Passinhalt',
};

export const moduleById = (id: string) => MODULES.find((m) => m.id === id);

/** Bereits erstellte DPPs, deren Konfiguration wiederverwendet werden kann. */
export interface ExistingDpp {
  id: string;
  name: string;
  version: string;
  status: string;
  templateId: string;
  modules: string[];
}

export const EXISTING_DPPS: readonly ExistingDpp[] = [
  { id: 'BAT-00200', name: 'Battery X-200', version: '1.0', status: 'veröffentlicht', templateId: 'tpl-ev-x200', modules: ['service'] },
];

/** Bei einer Kopie übernommen bzw. bewusst nicht übernommen (AT-03). */
export const COPY_TAKES = ['Template und Soll-Struktur', 'Module', 'Zugriffsvorschläge', 'Mappings (werden erneut geprüft)'] as const;
export const COPY_SKIPS = ['Produktwerte', 'Produkt- und Registry-Kennungen', 'Freigaben', 'personenbezogene Daten'] as const;

/** Vorgabe für „Überspringen“: Template der X-200 wiederverwenden. */
export const DEFAULT_CONFIG: Omit<PassSetup, 'templateName' | 'templateCategory'> = {
  start: 'template',
  templateId: 'tpl-ev-x200',
  name: 'Batteriepass Battery X-300',
  purpose: 'Gesetzlicher Batteriepass für das Inverkehrbringen in der EU',
  modules: ['service'],
  environment: 'pilot',
};

export const ENVIRONMENT_LABEL: Record<PassSetup['environment'], string> = {
  pilot: 'Pilot (Testumgebung)',
  production: 'Produktiv',
};

export const CONFIG_VERSION = 'v1';
export const draftId = (run: WorkflowDemoState) => `DRAFT-${run.product.id}-01`;

/** Ausgangskonfiguration: Template einer Kopie bzw. kein Template bei „Von Grund auf“. */
export function effectiveTemplate(setup: Partial<PassSetup> | undefined) {
  if (!setup) return undefined;
  if (setup.start === 'copy') return templateById(EXISTING_DPPS.find((d) => d.id === setup.copyFrom)?.templateId);
  if (setup.start === 'template' && !setup.importFile) return templateById(setup.templateId);
  return undefined;
}

/** Kategorie der Ausgangsbasis (Template, Kopie oder Import). */
export function setupCategory(setup: Partial<PassSetup> | undefined): string | undefined {
  return effectiveTemplate(setup)?.category ?? setup?.templateCategory;
}

/* --- 03 Regulatory Matching ---------------------------------------------- */

/** Teilmodell des Batteriepass-Templates je Anforderungskategorie (null = kein Template-Feld). */
const SUBMODEL_FOR: Record<ReqCategory, string | null> = {
  Produktidentifikation: 'identifiersAndProductData',
  Materialzusammensetzung: 'batteryMaterialsAndComposition',
  'CO₂-Fußabdruck': null,
  'Leistung & Haltbarkeit': 'performanceAndDurability',
  Kreislaufwirtschaft: 'circularityAndResourceEfficiency',
  Konformitätsinformationen: 'symbolsLabelsAndDocumentationOfConformity',
  Zugriffsrechte: null,
  'Identifikatoren & Interoperabilität': null,
  Aktualisierungspflichten: 'identifiersAndProductData',
  Sorgfaltspflichten: null,
};

const SUBMODEL_LABEL = new Map(TEMPLATE_SUBMODELS.map((s) => [s.idShort, s.label]));

export type MatchKind = 'mandatory' | 'notYetDue' | 'conditional' | 'notApplicable' | 'control';

export const MATCH_LABEL: Record<MatchKind, string> = {
  mandatory: 'Pflicht',
  notYetDue: 'Pflicht, noch nicht fällig',
  conditional: 'bedingt – ungeklärt',
  notApplicable: 'nicht anwendbar',
  control: 'Funktion / Nachweis (kein Passfeld)',
};

const KIND_OF: Record<Applicability, MatchKind> = {
  applicable: 'mandatory',
  future: 'notYetDue',
  conditional: 'conditional',
  undetermined: 'conditional',
  not_applicable: 'notApplicable',
};

export interface MatchedRequirement {
  req: Requirement;
  kind: MatchKind;
  /** Teilmodell im Template, das die Anforderung abbildet. */
  submodel?: string;
  /** Vom gewählten Template strukturell abgedeckt (vor Übernahme der Baseline). */
  covered: boolean;
}

export interface RegulatoryMatch {
  category?: BatteryCategory;
  items: MatchedRequirement[];
  counts: Record<MatchKind, number>;
  /** Passfelder, die strukturell abgebildet sein müssen (Pflicht inkl. noch nicht fällig). */
  structural: MatchedRequirement[];
  /** Davon vom Template abgedeckt (vor der Baseline). */
  coveredBefore: number;
  /** Fehlen im Template; kommen mit der Baseline hinzu. */
  missingInTemplate: MatchedRequirement[];
  granularity: string;
  access: Record<Exclude<AccessClass, 'intern (kein Passfeld)'>, number>;
  sources: string[];
}

export function regulatoryMatch(run: WorkflowDemoState): RegulatoryMatch {
  const a = assessmentFor(run.scenario);
  const setup = run.input.setup;
  const hasTemplate = !!effectiveTemplate(setup) || !!setup?.importFile;
  const items: MatchedRequirement[] = a.requirements.map((req) => {
    const control = req.access === 'intern (kein Passfeld)' && req.status !== 'not_applicable';
    const kind: MatchKind = control ? 'control' : KIND_OF[req.status];
    const submodel = SUBMODEL_FOR[req.category] ?? undefined;
    return { req, kind, submodel, covered: hasTemplate && !!submodel };
  });
  const counts = Object.fromEntries((Object.keys(MATCH_LABEL) as MatchKind[]).map((k) => [k, 0])) as Record<MatchKind, number>;
  for (const i of items) counts[i.kind] += 1;
  const structural = items.filter((i) => i.kind === 'mandatory' || i.kind === 'notYetDue');
  const access = { öffentlich: 0, 'berechtigtes Interesse': 0, 'Behörden & Kommission': 0 };
  for (const i of items) {
    if (i.kind !== 'notApplicable' && i.kind !== 'control' && i.req.access !== 'intern (kein Passfeld)') access[i.req.access] += 1;
  }
  const instance = structural.some((i) => i.req.level.includes('Instanz'));
  return {
    category: a.productContext.category,
    items,
    counts,
    structural,
    coveredBefore: structural.filter((i) => i.covered).length,
    missingInTemplate: structural.filter((i) => !i.covered),
    granularity: instance ? 'Einzelbatterie (item) mit Modellinformationen' : 'Modell',
    access,
    sources: a.sourceChecks.filter((c) => c.retrieval === 'retrieved' && c.source).map((c) => `${c.source!.short} – ${c.source!.title}`),
  };
}

export const submodelLabel = (id: string | undefined) => (id ? SUBMODEL_LABEL.get(id) ?? id : 'neues Teilmodell');

/** Regulatory Structure Coverage in Prozent; N/A bei null Anforderungen (nie künstlich 100 %). */
export function structureCoverage(run: WorkflowDemoState): { value: string; covered: number; total: number } {
  const m = regulatoryMatch(run);
  const total = m.structural.length;
  // Nach Übernahme der Baseline (03 bestätigt) sind alle Pflichtfelder strukturell abgebildet.
  const covered = run.input.confirmed.includes('matching') ? total : m.coveredBefore;
  return { value: total ? `${Math.round((covered / total) * 100)} %` : 'N/A', covered, total };
}

/* --- 04 Data Availability --------------------------------------------------- */

export type ReadinessClass = 'available' | 'review' | 'missing';

export const READINESS_LABEL: Record<ReadinessClass, string> = {
  available: 'verfügbar',
  review: 'prüfen',
  missing: 'fehlt',
};

/** Reduzierte UI-Einteilung; Detailgrund bleibt im Datensatz. */
const READINESS_OF: Record<CoverageStatus, ReadinessClass> = {
  available: 'available',
  conflicting: 'review',
  calculation_required: 'review',
  external_request: 'missing',
  not_found: 'missing',
};

export interface Readiness {
  mandatory: { ready: number; total: number };
  overall: { ready: number; total: number };
  byClass: Record<ReadinessClass, number>;
  notYetDue: number;
}

/**
 * Data Readiness: verwendbare Werte / anwendbare fällige Werte. Pflicht = Anforderungen mit
 * Status „anwendbar“; noch nicht fällige Werte werden getrennt ausgewiesen.
 */
export function readiness(run: WorkflowDemoState): Readiness {
  const status = new Map(assessmentFor(run.scenario).requirements.map((r) => [r.id, r.status]));
  const attrs = datasetFor(run).consolidatedAttributes;
  const byClass: Record<ReadinessClass, number> = { available: 0, review: 0, missing: 0 };
  for (const x of attrs) byClass[READINESS_OF[x.status]] += 1;
  const due = attrs.filter((x) => status.get(x.catalogRequirementId) !== 'future');
  const mandatory = due.filter((x) => status.get(x.catalogRequirementId) === 'applicable');
  const ready = (list: typeof attrs) => list.filter((x) => x.status === 'available').length;
  return {
    mandatory: { ready: ready(mandatory), total: mandatory.length },
    overall: { ready: ready(due), total: due.length },
    byClass,
    notYetDue: attrs.length - due.length,
  };
}

/* --- Statusdimensionen (Spezifikation Kap. 5) ------------------------------ */

export interface StatusDimension {
  label: string;
  value: string;
  tone: 'ok' | 'warn' | 'open' | 'info' | 'neutral';
}

export function lastApproval(run: WorkflowDemoState) {
  return run.input.approvals[run.input.approvals.length - 1];
}

/** Getrennte Statusdimensionen; der Gesamtstatus wird nie in einer Spalte vermischt. */
export function statusDimensions(run: WorkflowDemoState): StatusDimension[] {
  const c = (t: Parameters<typeof run.input.confirmed.includes>[0]) => run.input.confirmed.includes(t);
  const published = run.activeStep === 'published';
  const workflow: StatusDimension = published
    ? { label: 'Workflow', value: 'abgeschlossen', tone: 'ok' }
    : c('create')
      ? { label: 'Workflow', value: 'bereit zur Prüfung', tone: 'info' }
      : c('complete') && !c('accept')
        ? { label: 'Workflow', value: 'Datenlücken offen', tone: 'warn' }
        : c('matching')
          ? { label: 'Workflow', value: 'Konfiguration geprüft', tone: 'info' }
          : { label: 'Workflow', value: 'Entwurf', tone: 'neutral' };
  const last = lastApproval(run);
  const approval: StatusDimension = c('approve')
    ? { label: 'Freigabe', value: 'freigegeben', tone: 'ok' }
    : last?.decision === 'changes'
      ? { label: 'Freigabe', value: 'Änderungen angefordert', tone: 'warn' }
      : last?.decision === 'reject'
        ? { label: 'Freigabe', value: 'abgelehnt', tone: 'open' }
        : c('create')
          ? { label: 'Freigabe', value: 'ausstehend', tone: 'warn' }
          : { label: 'Freigabe', value: 'nicht angefragt', tone: 'neutral' };
  const publication: StatusDimension = published
    ? { label: 'Veröffentlichung', value: 'simuliert', tone: 'info' }
    : c('publish')
      ? { label: 'Veröffentlichung', value: 'läuft', tone: 'warn' }
      : { label: 'Veröffentlichung', value: 'nicht veröffentlicht', tone: 'neutral' };
  const registry: StatusDimension =
    run.publishing.registry === 'simulated'
      ? { label: 'EU-Registry', value: 'simuliert', tone: 'info' }
      : c('publish')
        ? { label: 'EU-Registry', value: 'ausstehend', tone: 'warn' }
        : { label: 'EU-Registry', value: 'nicht gestartet', tone: 'neutral' };
  return [workflow, approval, publication, registry];
}

/* --- 06 Create: Prüfsumme der Version --------------------------------------- */

/** FNV-1a (32 Bit) über die öffentliche Projektion – Integritätsbezug der Version, keine Signatur. */
export function manifestHash(run: WorkflowDemoState): string {
  const pp = publicPassport(run);
  const text = JSON.stringify({ id: run.product.id, version: '1.0', setup: run.input.setup ?? null, sections: pp.sections });
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/* --- 07 Review & Approve ------------------------------------------------------ */

/** Herkunft der verwendbaren Werte je Quelle (Lieferant und manuelle Erfassung eigens ausgewiesen). */
export function lineage(run: WorkflowDemoState) {
  const d = datasetFor(run);
  const label = new Map(d.sourceRegistry.map((s) => [s.id, s.label]));
  const counts = new Map<string, number>();
  for (const a of d.consolidatedAttributes) {
    if (a.status !== 'available' || !a.sourceId) continue;
    const key = label.get(a.sourceId) ?? a.sourceId;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const used = [...counts.entries()].map(([source, n]) => ({ source, n }));
  return { used, total: used.reduce((sum, u) => sum + u.n, 0) };
}

/** Prüfliste der Version: was vor der Freigabe erfüllt sein muss und was erst bei der Veröffentlichung. */
export function reviewChecklist(run: WorkflowDemoState) {
  const sc = structureCoverage(run);
  const r = readiness(run);
  const m = regulatoryMatch(run);
  const blocking = datasetFor(run).consolidatedAttributes.filter((x) => x.blocking && x.status !== 'available').length;
  const setup = run.input.setup;
  return {
    before: [
      { label: 'Strukturabdeckung', value: `${sc.value} (${sc.covered} von ${sc.total})`, ok: sc.covered === sc.total },
      { label: 'Blockierende Pflichtlücken', value: blocking ? String(blocking) : 'keine', ok: blocking === 0 },
      { label: 'Pflichtdaten verfügbar', value: `${r.mandatory.ready} von ${r.mandatory.total}`, ok: r.mandatory.ready > 0 },
      { label: 'Produktidentität', value: `${run.product.id}${setup?.instanceId ? ` · ${setup.instanceId}` : ''}`, ok: !!setup?.productId },
      { label: 'Granularität', value: m.granularity, ok: true },
      { label: 'Bedingt – in Klärung', value: m.counts.conditional ? `${m.counts.conditional} beim Compliance Reviewer` : 'keine', ok: m.counts.conditional === 0 },
    ],
    atPublication: ['EU-Registry-Bestätigung (im Pilot simuliert)', 'Zugriffstest der Endpunkte', 'Kennzeichnung am Produkt'],
  };
}

export type ReviewAnswer = 'Ja' | 'Noch nicht' | 'Änderungen angefordert' | 'Abgelehnt';

/** Fazit: Ist genau diese Version zur Veröffentlichung freigegeben? */
export function reviewVerdict(run: WorkflowDemoState): { answer: ReviewAnswer; light: 'green' | 'yellow' | 'red'; statement: string } {
  const approved = run.input.approvals.find((a) => a.decision === 'approve');
  if (approved) {
    return {
      answer: 'Ja',
      light: 'green',
      statement: `Version 1.0 ist zur Veröffentlichung freigegeben (Prüfsumme ${approved.hash}). Das ist keine Veröffentlichung und keine behördliche Konformitätsbestätigung.`,
    };
  }
  const last = lastApproval(run);
  if (last?.decision === 'changes') return { answer: 'Änderungen angefordert', light: 'yellow', statement: `Begründung: ${last.comment}. Nach erneuter Prüfung ist eine Freigabe möglich.` };
  if (last?.decision === 'reject') return { answer: 'Abgelehnt', light: 'red', statement: `Begründung: ${last.comment}. Die Version wird nicht veröffentlicht, solange sie nicht erneut geprüft und freigegeben ist.` };
  return { answer: 'Noch nicht', light: 'yellow', statement: 'Die Freigabe steht aus – sie erfolgt durch Sie in der Mitte.' };
}

/** Befunde der System-To-dos in 07 (A01–A04). */
export function reviewViewsFor(run: WorkflowDemoState): Record<string, TodoView> {
  const list = reviewChecklist(run);
  const m = regulatoryMatch(run);
  const pp = publicPassport(run);
  const lin = lineage(run);
  const manual = run.input.manual[MANUAL_ATTRIBUTE];
  const v = reviewVerdict(run);
  const tone = (ok: boolean) => (ok ? ('ok' as const) : ('warn' as const));
  return {
    A01: {
      findings: [
        ...list.before.map((c) => ({ label: c.label, value: c.value, tone: tone(c.ok) })),
        { label: 'Erst bei der Veröffentlichung', value: list.atPublication.join(' · '), tone: 'info' as const },
      ],
      summary: `${list.before.filter((c) => c.ok).length} von ${list.before.length} Punkten erfüllt · Version 1.0`,
    },
    A02: {
      findings: [
        { label: 'öffentlich', value: `${pp.sections.reduce((n, s) => n + s.rows.length, 0)} Angaben in ${pp.sections.length} Abschnitten` },
        { label: 'berechtigtes Interesse', value: `${m.access['berechtigtes Interesse']} Anforderungen – nicht öffentlich` },
        { label: 'Behörden & Kommission', value: `${m.access['Behörden & Kommission']} Anforderungen – nicht öffentlich` },
      ],
      summary: '3 Sichten erzeugt',
    },
    A03: {
      findings: [
        ...lin.used.map((u) => ({ label: u.source, value: `${u.n} Werte` })),
        { label: 'Manuell erfasst', value: manual ? `Sicherheitshinweise: ${manual} (Prüfer: Sie)` : 'keine' },
      ],
      summary: `${lin.total} verwendbare Werte aus ${lin.used.length} Quellen zurückverfolgbar`,
    },
    A04: {
      findings: [
        { label: 'Entscheidung', value: v.answer, tone: v.answer === 'Ja' ? ('ok' as const) : ('warn' as const) },
        { label: 'Gebunden an', value: `Version 1.0 · Prüfsumme ${manifestHash(run)}` },
        { label: 'Entscheidungen insgesamt', value: String(run.input.approvals.length) },
      ],
      summary: v.answer === 'Ja' ? 'Freigabe protokolliert' : 'wartet auf Freigabe',
    },
  };
}
