import type { IconName } from '../../components/ui/Icon';
import { initWorkflow, workflowReducer } from './controller';
import { DEMO_PRODUCT, NEW_PRODUCT, productFor } from './fixtures';
import { DATA_REQUIREMENTS, datasetFor } from './integration/mock';
import type { ConsolidatedAttribute, DataRequirement } from './integration/model';
import { fmtValue } from './integration/view';
import { assessmentFor } from './regulatory/mock';
import { fmtDate, ROLE_LABEL } from './regulatory/model';
import type { Scenario, WorkflowDemoState } from './types';
import { defaultInput, USER_TASK_ORDER } from './userTasks';

/**
 * Öffentliche Pass-Seite des im Workflow veröffentlichten Produkts (Ziel des QR-Codes).
 * Projektion desselben konsolidierten Datensatzes wie im Cockpit; gezeigt werden nur
 * Attribute, deren Anforderung die Zugriffsklasse „öffentlich“ hat. Aufbau: Abschnitte je
 * Anforderungskategorie, Wirtschaftsakteur, Komponenten und eine Historie – ohne erfundene Daten.
 */

/** Veröffentlichte Pässe: Kennung → Szenario, dessen Endzustand die Pass-Seite zeigt. */
export const PASSPORTS: Readonly<Record<string, Scenario>> = {
  [DEMO_PRODUCT.id]: 'happy',
  [NEW_PRODUCT.id]: 'newPassport',
};
const PUBLIC_ACCESS = 'öffentlich';

/** Relativer Pfad der Pass-Seite (ohne führenden Schrägstrich, für BASE_URL und URL-Auflösung). */
export const passportPath = (id: string) => `passport/${encodeURIComponent(id)}`;

/** Absolute URL für den QR-Code; `root` ist die öffentlich erreichbare Basisadresse des Demonstrators. */
export function passportUrl(root: string, id: string): string {
  return new URL(passportPath(id), root.endsWith('/') ? root : `${root}/`).href;
}

/** Öffentlich erreichbare Basisadresse: VITE_PUBLIC_BASE_URL, sonst die aktuelle Adresse des Demonstrators. */
export function publicRoot(): string {
  const configured = import.meta.env.VITE_PUBLIC_BASE_URL as string | undefined;
  return configured || new URL(import.meta.env.BASE_URL, window.location.origin).href;
}

/** Nur auf diesem Rechner erreichbar – ein Smartphone kann die Adresse nicht öffnen. */
export function isLocalOnly(url: string): boolean {
  const host = new URL(url).hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host.endsWith('.localhost');
}

/**
 * Endzustand eines Szenarios: derselbe Datenstand, den das Cockpit nach der Veröffentlichung zeigt.
 * Die manuell erfasste Angabe der X-300 ist nicht öffentlich und beeinflusst die Pass-Seite nicht.
 */
export function publishedRun(scenario: Scenario = 'happy'): WorkflowDemoState {
  let run = initWorkflow(scenario);
  if (scenario === 'newPassport') {
    for (const task of USER_TASK_ORDER) run = workflowReducer(run, { type: 'confirm', task, input: defaultInput(task, run) });
  }
  for (let guard = 0; guard < 20 && run.activeStep !== 'published'; guard++) run = workflowReducer(run, { type: 'advance' });
  return run;
}

/** Ebene, auf der ein Attribut geführt wird (Filter wie „Produkt / Charge / Einzelstück“). */
export type PassportLevel = DataRequirement['granularity'];
export const LEVEL_ORDER: readonly PassportLevel[] = ['Modell', 'Komponente', 'Werk', 'Instanz'];

export interface PassportRow {
  label: string;
  value: string;
  available: boolean;
  level: PassportLevel;
}

export interface PassportSection {
  id: string;
  title: string;
  icon: IconName;
  rows: PassportRow[];
}

export interface PassportEvent {
  id: string;
  title: string;
  /** Datum nur, wenn im Datenbestand vorhanden. */
  when?: string;
  lines: string[];
  /** Maschinenlesbare Ereignisdaten (JSON-Ansicht). */
  data: Record<string, string>;
}

export interface PublicPassport {
  id: string;
  name: string;
  description: string;
  group: string;
  revision: string;
  image: string;
  dppVersion?: string;
  identifiers: { label: string; value: string }[];
  sections: PassportSection[];
  history: PassportEvent[];
}

const CATEGORY_ICON: Record<string, IconName> = {
  Produktidentifikation: 'card',
  Materialzusammensetzung: 'flask',
  Kreislaufwirtschaft: 'recycle',
  'Identifikatoren & Interoperabilität': 'qr',
  'Leistung & Haltbarkeit': 'bolt',
  'CO₂-Fußabdruck': 'leaf',
};

const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function publicValue(a: ConsolidatedAttribute, level: PassportLevel): PassportRow {
  // Nachweise öffentlich nur als vorhanden: Dokumentreferenzen nennen Lieferanten und bleiben intern.
  if (a.targetAttribute.startsWith('evidence.') && a.status === 'available') return { label: a.label, value: 'liegt vor', available: true, level };
  if (a.status === 'available') return { label: a.label, value: fmtValue(a.value, a.unit), available: true, level };
  // Widersprüchliche Werte: Wert der führenden Quelle, wie in der Qualitätsprüfung festgelegt.
  const lead = a.status === 'conflicting' ? a.alternatives.find((x) => x.sourceId === a.sourceId) : undefined;
  if (lead) return { label: a.label, value: fmtValue(lead.value, lead.unit), available: true, level };
  return { label: a.label, value: 'noch nicht verfügbar', available: false, level };
}

export function publicPassport(run: WorkflowDemoState = publishedRun()): PublicPassport {
  const d = datasetFor(run);
  const A = assessmentFor(run.scenario);
  const requirements = new Map(A.requirements.map((r) => [r.id, r]));
  const granularity = new Map(DATA_REQUIREMENTS.map((r) => [r.id, r.granularity]));
  const attr = (target: string) => d.consolidatedAttributes.find((a) => a.targetAttribute === target);
  const value = (target: string) => {
    const a = attr(target);
    return a && a.value !== null ? fmtValue(a.value, a.unit) : undefined;
  };

  // 1. Öffentliche Attribute je Anforderungskategorie
  const byCategory = new Map<string, PassportRow[]>();
  for (const a of d.consolidatedAttributes) {
    const req = requirements.get(a.catalogRequirementId);
    if (req?.access !== PUBLIC_ACCESS) continue;
    const rows = byCategory.get(req.category) ?? [];
    rows.push(publicValue(a, granularity.get(a.requirementId) ?? 'Modell'));
    byCategory.set(req.category, rows);
  }
  const sections: PassportSection[] = [...byCategory].map(([title, rows]) => ({ id: slug(title), title, icon: CATEGORY_ICON[title] ?? 'doc', rows }));

  // 2. Wirtschaftsakteur (Herstellerangaben sind öffentlich)
  const c = A.companyContext;
  sections.push({
    id: 'wirtschaftsakteur',
    title: 'Wirtschaftsakteur',
    icon: 'factory',
    rows: [
      { label: 'Unternehmen', value: c.name, available: true, level: 'Modell' },
      { label: 'Organisations-ID', value: c.companyId, available: true, level: 'Modell' },
      ...(c.legalEntity ? [{ label: 'Rechtsform / Sitz', value: c.legalEntity, available: true, level: 'Modell' as const }] : []),
      { label: 'Rolle', value: ROLE_LABEL[c.role], available: true, level: 'Modell' },
      { label: 'Tätigkeit', value: c.activityLabel, available: true, level: 'Modell' },
    ],
  });

  // 3. Komponenten aus der quellübergreifenden ID-Zuordnung (nur interne Teile-ID, keine Lieferantendaten)
  for (const m of d.idMappings) {
    const own = m.values.find((v) => v.sourceId === 'pdm');
    if (!own || own.id.startsWith(run.product.id)) continue;
    sections.push({
      id: `komponente-${slug(m.label)}`,
      title: `Komponente ${m.label}`,
      icon: 'box',
      rows: [
        { label: 'Komponente', value: m.label, available: true, level: 'Komponente' },
        { label: 'Teile-ID', value: own.id, available: true, level: 'Komponente' },
      ],
    });
  }

  // 4. Historie – nur Ereignisse, die der Datenbestand belegt; Daten nur, wo vorhanden
  const p = A.productContext;
  const plant = value('battery.manufacturingPlace');
  const order = value('battery.manufacturingDate');
  const history: PassportEvent[] = [];
  if (p.plannedPlacementDate) {
    history.push({
      id: 'placement',
      title: 'Inverkehrbringen (geplant)',
      when: fmtDate(p.plannedPlacementDate),
      lines: [c.name, `Markt: ${A.marketContext.market}`],
      data: { event: 'placingOnMarket', status: 'planned', date: p.plannedPlacementDate, productId: run.product.id, operator: c.companyId, market: A.marketContext.market },
    });
  }
  history.push({
    id: 'passport',
    title: 'Produktpass veröffentlicht',
    lines: [`DPP-Version ${run.dppVersion ?? '–'} · ${run.product.revision}`, `Datensatz ${d.datasetVersion}`, `Anforderungskatalog ${d.catalogVersion}`],
    data: { event: 'passportPublished', productId: run.product.id, dppVersion: run.dppVersion ?? '', revision: run.product.revision, dataset: d.datasetVersion, catalog: d.catalogId },
  });
  history.push({
    id: 'manufacturing',
    title: 'Herstellung',
    lines: [c.name, ...(plant ? [`Werk: ${plant}`] : []), ...(order ? [`Datum: ${order}`] : [])],
    data: { event: 'manufacturing', productId: run.product.id, operator: c.companyId, ...(plant ? { plant } : {}), ...(order ? { date: order } : {}) },
  });

  return {
    id: run.product.id,
    name: run.product.name,
    description: [p.chemistry, run.product.group].filter(Boolean).join(' · '),
    group: run.product.group,
    revision: run.product.revision,
    image: productFor(run.scenario).image,
    dppVersion: run.dppVersion,
    identifiers: [
      { label: 'Produkt-ID', value: run.product.id },
      { label: 'Revision', value: run.product.revision },
      ...(run.dppVersion ? [{ label: 'DPP', value: `v${run.dppVersion}` }] : []),
    ],
    sections,
    history,
  };
}
