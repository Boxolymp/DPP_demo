/**
 * Regulatorische Analyse (Workflow-Stufe 01) – Datenmodell und reine
 * Bewertungslogik. Kennt weder React noch Präsentationstakt; ein späteres
 * Backend kann `assessRegulatory` durch einen API-Aufruf ersetzen.
 *
 * Die Bewertung gilt immer für die Kombination aus Produkt/Revision,
 * Unternehmen/Rolle, Markt und Stichtag. Ein anderer Kontext ergibt eine neue
 * Bewertung (anderer `contextKey`), nie die Wiederverwendung der alten.
 * Ergebnis ist der Umsetzungsbedarf, nie eine Aussage über Erfüllung.
 */

export type BatteryCategory = 'ev' | 'lmt' | 'industrial' | 'portable' | 'sli';
export type IntendedUse = 'road-traction' | 'light-vehicle' | 'stationary' | 'portable' | 'starter';

export const CATEGORY_LABEL: Record<BatteryCategory, string> = {
  ev: 'Elektrofahrzeugbatterie',
  lmt: 'LV-Batterie (leichte Verkehrsmittel)',
  industrial: 'Industriebatterie',
  portable: 'Gerätebatterie',
  sli: 'SLI-Batterie',
};

const CATEGORY_BY_USE: Record<IntendedUse, BatteryCategory> = {
  'road-traction': 'ev',
  'light-vehicle': 'lmt',
  stationary: 'industrial',
  portable: 'portable',
  starter: 'sli',
};

/** Anwendbarkeit je Regel; disjunkt, jede Pflicht hat genau einen Status. */
export type Applicability = 'applicable' | 'future' | 'conditional' | 'not_applicable' | 'undetermined';

export const APPLICABILITY_ORDER: readonly Applicability[] = [
  'applicable',
  'future',
  'conditional',
  'not_applicable',
  'undetermined',
];

export const APPLICABILITY_LABEL: Record<Applicability, string> = {
  applicable: 'anwendbar',
  future: 'zukünftig',
  conditional: 'bedingt',
  not_applicable: 'nicht anwendbar',
  undetermined: 'ungeklärt',
};

export interface ProductProfile {
  productId: string;
  name: string;
  revision: string;
  objectType: string;
  /** Klassifikation im PDM – nicht ungeprüft die rechtliche Kategorie. */
  pdmClass: string;
  sourceSystem: string;
  dataAsOf: string;
  intendedUse?: IntendedUse;
  intendedUseLabel?: string;
  capacityKWh?: number;
  chemistry?: string;
  condition?: string;
  lifecycle?: string;
  /** Geplantes Inverkehrbringen (ISO-Datum); getrennt vom Bewertungsstichtag. */
  plannedPlacementDate?: string;
}

export interface CompanyProfile {
  companyId: string;
  name: string;
  /** Geschäftsbeschreibung (z. B. OEM) – keine rechtliche Rolle. */
  businessDescription: string;
  legalEntity?: string;
  activityLabel: string;
  manufactures: boolean;
  placesOnMarketFirst: boolean;
  targetMarkets: string[];
  /** Rolle im Szenario fachlich bestätigt (Mock). */
  roleConfirmed: boolean;
  /** Größen-/Umsatzkriterium für Sorgfaltspflichten; fehlt → ungeklärt. */
  dueDiligenceSize?: 'met' | 'not_met';
}

export type EconomicRole = 'manufacturer_placing' | 'other_operator' | 'undetermined';

export const ROLE_LABEL: Record<EconomicRole, string> = {
  manufacturer_placing: 'Hersteller und inverkehrbringender Wirtschaftsakteur',
  other_operator: 'kein Erstinverkehrbringer (z. B. Händler)',
  undetermined: 'nicht bestimmbar',
};

export type SourceKind = 'basic' | 'consolidated' | 'amending' | 'delegated' | 'corrigendum' | 'standard';
export type LegalStatus = 'draft' | 'published' | 'in_force' | 'repealed';

export const SOURCE_KIND_LABEL: Record<SourceKind, string> = {
  basic: 'Basisrechtsakt',
  consolidated: 'Konsolidierte Fassung',
  amending: 'Änderungsrechtsakt',
  delegated: 'Delegierter Rechtsakt',
  corrigendum: 'Berichtigungen',
  standard: 'Norm / Spezifikation',
};

export const LEGAL_STATUS_LABEL: Record<LegalStatus, string> = {
  draft: 'Entwurf',
  published: 'veröffentlicht',
  in_force: 'in Kraft',
  repealed: 'aufgehoben',
};

export interface LegalSource {
  id: string;
  title: string;
  /** Kurzbezeichnung, z. B. "(EU) 2023/1542". */
  short: string;
  celex?: string;
  kind: SourceKind;
  legalStatus: LegalStatus;
  version: string;
  /** Simulierter Abruf. */
  fetch: 'ok' | 'unavailable';
  /** Rechtsverbindlich (Normen und konsolidierte Fassungen sind es nicht). */
  binding: boolean;
  origin: string;
}

export type ReqCategory =
  | 'Produktidentifikation'
  | 'Materialzusammensetzung'
  | 'CO₂-Fußabdruck'
  | 'Leistung & Haltbarkeit'
  | 'Kreislaufwirtschaft'
  | 'Konformitätsinformationen'
  | 'Zugriffsrechte'
  | 'Identifikatoren & Interoperabilität'
  | 'Aktualisierungspflichten'
  | 'Sorgfaltspflichten';

export type AccessClass = 'öffentlich' | 'berechtigtes Interesse' | 'Behörden & Kommission' | 'intern (kein Passfeld)';

export interface RequirementSpec {
  id: string;
  category: ReqCategory;
  title: string;
  legalRef: string;
  level: 'Modell' | 'Instanz' | 'Modell & Instanz' | 'Unternehmen';
  access: AccessClass;
  /** Benötigtes Datenfeld bzw. Nachweis. */
  field: string;
  openPoint?: string;
}

export interface Rule {
  id: string;
  title: string;
  legalRef: string;
  /** Rechtsakt, aus dem die Regel stammt. */
  actId: string;
  version: string;
  categories: BatteryCategory[];
  /** Pflicht trifft den inverkehrbringenden Wirtschaftsakteur. */
  placingOnly: boolean;
  applicableFrom?: string;
  /** Anwendungsbeginn hängt von diesem (ggf. noch nicht erlassenen) Rechtsakt ab. */
  pendingOn?: string;
  needsDueDiligenceSize?: boolean;
  /** Quellen, deren Rechtsstand für die Regel geprüft sein muss. */
  sourceIds: string[];
  crossRefs: string[];
  scopeNote?: string;
  requirements: RequirementSpec[];
}

export type ChangeKind = 'new' | 'changed' | 'removed' | 'deadline' | 'exception';

export const CHANGE_KIND_LABEL: Record<ChangeKind, string> = {
  new: 'neu',
  changed: 'geändert',
  removed: 'entfernt',
  deadline: 'Frist geändert',
  exception: 'Ausnahme geändert',
};

export interface RuleChange {
  id: string;
  sourceId: string;
  ruleId: string;
  kind: ChangeKind;
  ref: string;
  subject: string;
  before: string;
  after: string;
  ruleVersionBefore: string;
  ruleVersionAfter: string;
  /** Fachliche Freigabe der Regelversion (im Mock vorbelegt, keine juristische Freigabe). */
  approved: boolean;
}

export interface RegulatoryInput {
  product: ProductProfile;
  company: CompanyProfile;
  market: string;
  assessmentDate: string;
  ruleSetVersion: string;
  catalogVersion: string;
  sources: LegalSource[];
  /** Erwartete Quellen laut Versionsmanifest des Szenarios. */
  expectedSourceIds: string[];
  rules: Rule[];
  changes: RuleChange[];
}

/* --- Ergebnis ------------------------------------------------------------ */

export interface SourceCheck {
  id: string;
  source?: LegalSource;
  /** retrieved = simuliert abgerufen; unavailable = Abruf fehlgeschlagen; missing = nicht im Register. */
  retrieval: 'retrieved' | 'unavailable' | 'missing';
  checkedAt: string;
}

export interface ChangeImpact {
  change: RuleChange;
  affectedRequirementIds: string[];
  unaffectedRequirementCount: number;
  /** Änderung ist belegt (Quelle abrufbar) und die neue Regelversion freigegeben. */
  activated: boolean;
}

export interface Obligation {
  id: string;
  ruleId: string;
  title: string;
  legalRef: string;
  actId: string;
  ruleVersion: string;
  status: Applicability;
  reason: string;
  responsible: string;
  applicableFrom?: string;
  crossRefs: string[];
  evidence: string[];
}

export interface Requirement extends RequirementSpec {
  obligationId: string;
  ruleVersion: string;
  status: Applicability;
  condition: string;
  reason: string;
  responsible: string;
  applicableFrom?: string;
  openPoints: string[];
}

export interface OpenIssue {
  id: string;
  kind: 'context' | 'source' | 'rule';
  text: string;
}

export interface Assessment {
  assessmentId: string;
  /** Bindung an Produkt, Unternehmen, Markt und Stichtag. */
  contextKey: string;
  productId: string;
  productRevision: string;
  companyId: string;
  companyContext: CompanyProfile & { role: EconomicRole };
  productContext: ProductProfile & { category?: BatteryCategory };
  marketContext: { market: string };
  assessmentDate: string;
  plannedPlacementDate?: string;
  sourceChecks: SourceCheck[];
  coverage: { expected: number; retrieved: number };
  ruleSetVersion: string;
  changeImpacts: ChangeImpact[];
  obligations: Obligation[];
  requirements: Requirement[];
  openIssues: OpenIssue[];
  catalogId: string;
  catalogVersion: string;
  counts: Record<Applicability, number>;
}

/* --- Hilfen -------------------------------------------------------------- */

export function fmtDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

export function deriveCategory(p: ProductProfile): BatteryCategory | undefined {
  return p.intendedUse ? CATEGORY_BY_USE[p.intendedUse] : undefined;
}

export function deriveRole(c: CompanyProfile): EconomicRole {
  if (c.manufactures && c.placesOnMarketFirst) return 'manufacturer_placing';
  if (!c.placesOnMarketFirst) return 'other_operator';
  return 'undetermined';
}

/** Statussummen immer aus den Einzelobjekten. */
export function countByStatus(items: { status: Applicability }[]): Record<Applicability, number> {
  const counts = Object.fromEntries(APPLICABILITY_ORDER.map((s) => [s, 0])) as Record<Applicability, number>;
  for (const it of items) counts[it.status] += 1;
  return counts;
}

/* --- Bewertung ----------------------------------------------------------- */

export function assessRegulatory(input: RegulatoryInput): Assessment {
  const { product, company, market, assessmentDate } = input;
  const category = deriveCategory(product);
  const role = deriveRole(company);
  const sourceById = new Map(input.sources.map((s) => [s.id, s]));

  const sourceChecks: SourceCheck[] = input.expectedSourceIds.map((id) => {
    const source = sourceById.get(id);
    return {
      id,
      source,
      retrieval: !source ? 'missing' : source.fetch === 'unavailable' ? 'unavailable' : 'retrieved',
      checkedAt: assessmentDate,
    };
  });
  const checkById = new Map(sourceChecks.map((c) => [c.id, c]));
  const retrieved = (id: string) => checkById.get(id)?.retrieval === 'retrieved';

  const changeByRule = new Map(input.changes.map((c) => [c.ruleId, c]));
  const placement = product.plannedPlacementDate;
  const marketOk = company.targetMarkets.includes(market);

  const evaluate = (rule: Rule): Pick<Obligation, 'status' | 'reason' | 'responsible'> => {
    const responsible =
      role === 'manufacturer_placing'
        ? `${company.name} (${ROLE_LABEL[role]})`
        : rule.placingOnly
          ? 'inverkehrbringender Wirtschaftsakteur (nicht dieses Unternehmen)'
          : company.name;
    const unavailable = rule.sourceIds.filter((id) => !retrieved(id));
    const change = changeByRule.get(rule.id);
    const changeNote = change ? ` (geändert durch ${sourceById.get(change.sourceId)?.short ?? change.sourceId})` : '';

    if (!category) {
      return { status: 'undetermined', reason: 'Rechtliche Kategorie nicht bestimmbar: Verwendungszweck fehlt.', responsible };
    }
    if (!rule.categories.includes(category)) {
      const scope = rule.categories.map((c) => CATEGORY_LABEL[c]).join(', ');
      return {
        status: 'not_applicable',
        reason: `Gilt für ${scope}; das Produkt ist eine ${CATEGORY_LABEL[category]}.${rule.scopeNote ? ` ${rule.scopeNote}` : ''}`,
        responsible: '–',
      };
    }
    if (!marketOk) {
      return { status: 'not_applicable', reason: `Kein Inverkehrbringen im Markt ${market} vorgesehen.`, responsible: '–' };
    }
    if (rule.placingOnly && role === 'undetermined') {
      return { status: 'undetermined', reason: 'Wirtschaftsakteursrolle nicht bestimmbar.', responsible };
    }
    if (rule.placingOnly && role === 'other_operator') {
      return {
        status: 'not_applicable',
        reason: 'Pflicht trifft den inverkehrbringenden Wirtschaftsakteur; dieses Unternehmen ist es im bewerteten Kontext nicht.',
        responsible,
      };
    }
    if (unavailable.length > 0) {
      const names = unavailable.map((id) => sourceById.get(id)?.short ?? id).join(', ');
      return { status: 'undetermined', reason: `Rechtsstand nicht prüfbar: Quelle nicht verfügbar (${names}).`, responsible };
    }
    if (!placement) {
      return { status: 'undetermined', reason: 'Geplantes Inverkehrbringen fehlt – Fristbezug nicht bestimmbar.', responsible };
    }
    if (rule.needsDueDiligenceSize && company.dueDiligenceSize === undefined) {
      const from = rule.applicableFrom ? ` Falls erfüllt: ab ${fmtDate(rule.applicableFrom)}${changeNote}.` : '';
      return {
        status: 'undetermined',
        reason: `Größen- bzw. Umsatzkriterium im Unternehmensprofil nicht angegeben.${from}`,
        responsible,
      };
    }
    if (rule.needsDueDiligenceSize && company.dueDiligenceSize === 'not_met') {
      return { status: 'not_applicable', reason: 'Größen- bzw. Umsatzkriterium laut Unternehmensprofil nicht erfüllt.', responsible };
    }
    const pending = rule.pendingOn ? sourceById.get(rule.pendingOn) : undefined;
    if (pending && pending.legalStatus === 'draft') {
      return {
        status: 'conditional',
        reason: `Anwendungsbeginn hängt vom ${SOURCE_KIND_LABEL[pending.kind]} ab (Stand: ${LEGAL_STATUS_LABEL[pending.legalStatus]}).`,
        responsible,
      };
    }
    if (rule.applicableFrom && rule.applicableFrom > placement) {
      return {
        status: 'future',
        reason: `Gilt ab ${fmtDate(rule.applicableFrom)}${changeNote}, also nach dem geplanten Inverkehrbringen am ${fmtDate(placement)}.`,
        responsible,
      };
    }
    const since = rule.applicableFrom ? `Gilt ab ${fmtDate(rule.applicableFrom)}; ` : '';
    return {
      status: 'applicable',
      reason: `${since}zum geplanten Inverkehrbringen am ${fmtDate(placement)} erforderlich.`,
      responsible,
    };
  };

  const obligations: Obligation[] = input.rules.map((rule) => ({
    id: `OBL-${rule.id}`,
    ruleId: rule.id,
    title: rule.title,
    legalRef: rule.legalRef,
    actId: rule.actId,
    ruleVersion: rule.version,
    applicableFrom: rule.applicableFrom,
    crossRefs: rule.crossRefs,
    evidence: rule.sourceIds,
    ...evaluate(rule),
  }));
  const obligationByRule = new Map(obligations.map((o) => [o.ruleId, o]));

  const requirements: Requirement[] = input.rules.flatMap((rule) => {
    const o = obligationByRule.get(rule.id)!;
    return rule.requirements.map((spec) => ({
      ...spec,
      obligationId: o.id,
      ruleVersion: rule.version,
      status: o.status,
      condition: `${rule.categories.map((c) => CATEGORY_LABEL[c]).join(' / ')}${rule.placingOnly ? ' · inverkehrbringender Akteur' : ''}`,
      reason: o.reason,
      responsible: o.responsible,
      applicableFrom: rule.applicableFrom,
      openPoints: [
        ...(spec.openPoint ? [spec.openPoint] : []),
        ...(o.status === 'undetermined' || o.status === 'conditional' ? [o.reason] : []),
      ],
    }));
  });

  const changeImpacts: ChangeImpact[] = input.changes.map((change) => {
    const affected = requirements.filter((r) => r.obligationId === `OBL-${change.ruleId}`).map((r) => r.id);
    return {
      change,
      affectedRequirementIds: affected,
      unaffectedRequirementCount: requirements.length - affected.length,
      activated: change.approved && retrieved(change.sourceId),
    };
  });

  const openIssues: OpenIssue[] = [];
  if (!product.plannedPlacementDate) openIssues.push({ id: 'ctx-placement', kind: 'context', text: 'Geplantes Inverkehrbringen angeben (Produktprofil).' });
  if (!product.intendedUse) openIssues.push({ id: 'ctx-use', kind: 'context', text: 'Verwendungszweck angeben (Produktprofil).' });
  if (company.dueDiligenceSize === undefined && input.rules.some((r) => r.needsDueDiligenceSize)) {
    openIssues.push({ id: 'ctx-size', kind: 'context', text: 'Größen- bzw. Umsatzkriterium für Sorgfaltspflichten klären (Unternehmensprofil).' });
  }
  for (const c of sourceChecks) {
    if (c.retrieval !== 'retrieved') {
      openIssues.push({
        id: `src-${c.id}`,
        kind: 'source',
        text: `Quelle ${c.retrieval === 'missing' ? 'nicht im Register' : 'nicht verfügbar'}: ${c.source?.short ?? c.id}.`,
      });
    } else if (c.source?.legalStatus === 'draft') {
      openIssues.push({ id: `src-${c.id}`, kind: 'source', text: `${c.source.title}: erst im Entwurf – Anwendungsbeginn offen.` });
    }
  }
  for (const r of requirements) {
    if (r.openPoint && r.status !== 'not_applicable') openIssues.push({ id: `req-${r.id}`, kind: 'rule', text: `${r.id}: ${r.openPoint}` });
  }

  const rev = product.revision.replace(/\D/g, '');
  const contextKey = [product.productId, rev, company.companyId, role, market, product.plannedPlacementDate ?? '-', assessmentDate].join('|');
  return {
    assessmentId: `ASM-${product.productId}-R${rev}-${company.companyId}-${assessmentDate.replace(/-/g, '')}`,
    contextKey,
    productId: product.productId,
    productRevision: product.revision,
    companyId: company.companyId,
    companyContext: { ...company, role },
    productContext: { ...product, category },
    marketContext: { market },
    assessmentDate,
    plannedPlacementDate: product.plannedPlacementDate,
    sourceChecks,
    coverage: { expected: sourceChecks.length, retrieved: sourceChecks.filter((c) => c.retrieval === 'retrieved').length },
    ruleSetVersion: input.ruleSetVersion,
    changeImpacts,
    obligations,
    requirements,
    openIssues,
    catalogId: `KAT-${product.productId}-R${rev}-${company.companyId}-${market}`,
    catalogVersion: input.catalogVersion,
    counts: countByStatus(requirements),
  };
}
