/**
 * Datenintegration (Workflow-Stufe 02) – Datenmodell und reine Logik.
 *
 * Getrennt nach den Rollen aus der Anforderung: Quellregister und
 * Adapter-Ergebnisse (SourceAdapter), Zuordnung Anforderung → Quelle
 * (MappingService), Zusammenführung (ConsolidationService) und PCF-Status
 * (PcfProvider). Alles läuft auf deterministischen Mock-Daten; echte Adapter
 * können später die Rohdatensätze liefern. Keine schreibenden Operationen.
 *
 * Grundsätze: Rohwerte bleiben erhalten, fehlende Werte werden nie mit 0
 * gefüllt, Konflikte werden gekennzeichnet statt still aufgelöst, und ein
 * PCF-Ergebnis bleibt null, solange es nicht vorliegt.
 */
import type { Applicability, Assessment } from '../regulatory/model';

/** `manual`: Eingabe im DPP-Cockpit für Werte ohne führendes System (mit Protokoll). */
export type SourceId = 'pdm' | 'erp' | 'scm' | 'excel' | 'lca' | 'manual';

export interface SourceSystem {
  id: SourceId;
  label: string;
  /** Konkretes System nur, wenn vorgegeben (z. B. CONTACT CDB); sonst generisch. */
  system: string;
  adapter: string;
  /** Simulierte Verfügbarkeit und Leseberechtigung. */
  availability: 'available' | 'unavailable';
  readAccess: boolean;
  schema: string;
  /** Fachlicher Datenowner auf Systemebene. */
  owner: string;
}

export type AcquisitionMode = 'direct' | 'derived' | 'calculated' | 'external_request';

export const ACQUISITION_LABEL: Record<AcquisitionMode, string> = {
  direct: 'direkt',
  derived: 'abgeleitet',
  calculated: 'Berechnung',
  external_request: 'externe Anfrage',
};

/** Fachlich festgelegte Datenanforderung (Attribut), abgeleitet aus einer Katalog-Anforderung. */
export interface DataRequirement {
  id: string;
  /** Anforderung aus dem Katalog der Stufe 01 (z. B. REQ-ID-02). */
  catalogRequirementId: string;
  label: string;
  targetAttribute: string;
  granularity: 'Modell' | 'Instanz' | 'Komponente' | 'Werk';
  unit?: string;
  owner: string;
  leadingSource?: SourceId;
  acquisitionMode: AcquisitionMode;
  /** Fehlt der Wert, kann der Datensatz nicht zur Validierung (Demo-Konfiguration). */
  blockingIfMissing?: boolean;
  /** Hinweis, wenn keine Quelle angebunden ist. */
  sourceNote?: string;
}

export interface SourceMapping {
  requirementId: string;
  sourceId: SourceId;
  sourceField: string;
  targetAttribute: string;
  owner: string;
  acquisitionMode: AcquisitionMode;
  joinKey: string;
  granularity: DataRequirement['granularity'];
  unit?: string;
}

export interface RawRecord {
  id: string;
  sourceId: SourceId;
  /** Objekt im Quellsystem (Artikel, Stücklistenposition, Datei/Zeile …). */
  objectId: string;
  field: string;
  value: string | number;
  unit?: string;
  timestamp: string;
  revision?: string;
}

export interface SourceRun {
  sourceId: SourceId;
  status: 'read' | 'unavailable';
  records: number;
  objects: string[];
}

export type CoverageStatus = 'available' | 'calculation_required' | 'external_request' | 'conflicting' | 'not_found';

export const COVERAGE_ORDER: readonly CoverageStatus[] = [
  'available',
  'calculation_required',
  'external_request',
  'conflicting',
  'not_found',
];

export const COVERAGE_LABEL: Record<CoverageStatus, string> = {
  available: 'verfügbar',
  calculation_required: 'Berechnung erforderlich',
  external_request: 'extern anzufragen',
  conflicting: 'widersprüchlich',
  not_found: 'nicht gefunden',
};

export interface AlternativeValue {
  sourceId: SourceId;
  value: string | number;
  unit?: string;
  objectId: string;
}

export interface ConsolidatedAttribute {
  requirementId: string;
  catalogRequirementId: string;
  label: string;
  targetAttribute: string;
  acquisitionMode: AcquisitionMode;
  /** null, solange kein eindeutiger Wert vorliegt (nie 0 als Ersatz). */
  value: string | number | null;
  unit?: string;
  objectRef: string;
  sourceId?: SourceId;
  sourceObjectId?: string;
  timestamp?: string;
  revision?: string;
  transformation?: string;
  status: CoverageStatus;
  alternatives: AlternativeValue[];
  owner: string;
  blocking: boolean;
  note?: string;
}

export interface PcfInput {
  label: string;
  sourceId: SourceId;
  status: 'available' | 'missing';
  detail: string;
  /** Zuständige Rolle bei fehlender Eingangsgröße. */
  responsible?: string;
}

export interface PcfAssessment {
  calculationStatus: 'result_available' | 'calculation_required' | 'inputs_missing';
  modelId: string;
  plantId: string;
  methodVersion: string;
  systemBoundary: string;
  functionalUnit: string;
  referencePeriod: string;
  inputs: PcfInput[];
  inputGaps: PcfInput[];
  /** Ergebnis bleibt null, solange kein freigegebener PCF vorliegt. */
  resultValue: number | null;
  resultUnit: string;
  evidenceRefs: string[];
  verificationStatus: string;
  /** CCF existiert ggf. als Unternehmensbilanz, wird aber nie als PCF-Ersatz verwendet. */
  ccfUsed: false;
}

export interface OpenDataIssue {
  id: string;
  text: string;
  owner: string;
  sourceId?: SourceId;
  blocking: boolean;
}

/** Katalog-Anforderungen, die nicht in die Abdeckung zählen, sondern separat geführt werden. */
export interface SeparateItem {
  catalogRequirementId: string;
  title: string;
  reason: 'future' | 'undetermined' | 'non_data';
  attributes: ConsolidatedAttribute[];
}

export interface IdMapping {
  label: string;
  values: { sourceId: SourceId; id: string }[];
}

export interface ConsolidatedDataset {
  runId?: string;
  assessmentId: string;
  catalogId: string;
  catalogVersion: string;
  companyId: string;
  productId: string;
  productRevision: string;
  plantId: string;
  sourceRegistry: SourceSystem[];
  sourceMappings: SourceMapping[];
  sourceRuns: SourceRun[];
  rawRecords: RawRecord[];
  consolidatedAttributes: ConsolidatedAttribute[];
  separate: SeparateItem[];
  idMappings: IdMapping[];
  coverage: Record<CoverageStatus, number> & { total: number; percentAvailable: number };
  openIssues: OpenDataIssue[];
  pcfAssessment: PcfAssessment;
  datasetVersion: string;
  /** Bereit zur fachlichen Validierung (Stufe 04) oder durch blockierende Lücken gestoppt. */
  handover: 'ready_for_validation' | 'blocked';
}

export interface IntegrationInput {
  assessment: Assessment;
  plantId: string;
  sources: SourceSystem[];
  dataRequirements: DataRequirement[];
  mappings: SourceMapping[];
  records: RawRecord[];
  idMappings: IdMapping[];
  pcf: Omit<PcfAssessment, 'inputGaps' | 'calculationStatus' | 'ccfUsed'>;
  datasetVersion: string;
}

/* --- Logik ---------------------------------------------------------------- */

const UNIT_FACTORS: Record<string, { to: string; factor: number }> = {
  g: { to: 'kg', factor: 0.001 },
  t: { to: 'kg', factor: 1000 },
  Wh: { to: 'kWh', factor: 0.001 },
};

/** Einheit harmonisieren; der Rohwert bleibt im Rohdatensatz erhalten. */
export function normalize(value: string | number, unit?: string): { value: string | number; unit?: string; converted: boolean } {
  if (typeof value === 'number' && unit && UNIT_FACTORS[unit]) {
    const { to, factor } = UNIT_FACTORS[unit];
    return { value: Math.round(value * factor * 1000) / 1000, unit: to, converted: true };
  }
  return { value, unit, converted: false };
}

const IN_SCOPE: ReadonlySet<Applicability> = new Set(['applicable', 'conditional']);

export function countCoverage(items: { status: CoverageStatus }[]): ConsolidatedDataset['coverage'] {
  const counts = Object.fromEntries(COVERAGE_ORDER.map((s) => [s, 0])) as Record<CoverageStatus, number>;
  for (const it of items) counts[it.status] += 1;
  const total = items.length;
  return { ...counts, total, percentAvailable: total ? Math.round((counts.available / total) * 1000) / 10 : 0 };
}

export function consolidate(input: IntegrationInput): ConsolidatedDataset {
  const { assessment: a } = input;
  const sourceById = new Map(input.sources.map((s) => [s.id, s]));
  const readable = (id: SourceId) => {
    const s = sourceById.get(id);
    return !!s && s.availability === 'available' && s.readAccess;
  };
  const records = input.records.filter((r) => readable(r.sourceId));
  const catalogById = new Map(a.requirements.map((r) => [r.id, r]));

  const attribute = (dr: DataRequirement): ConsolidatedAttribute => {
    const maps = input.mappings.filter((m) => m.requirementId === dr.id);
    const raws = maps.flatMap((m) =>
      records.filter((r) => r.sourceId === m.sourceId && r.field === m.sourceField),
    );
    const base = {
      requirementId: dr.id,
      catalogRequirementId: dr.catalogRequirementId,
      label: dr.label,
      targetAttribute: dr.targetAttribute,
      acquisitionMode: dr.acquisitionMode,
      objectRef: `${a.productId} ${a.productRevision} · ${dr.granularity}`,
      owner: dr.owner,
      alternatives: [] as AlternativeValue[],
    };
    if (raws.length === 0) {
      if (dr.acquisitionMode === 'calculated') {
        return { ...base, value: null, unit: dr.unit, sourceId: dr.leadingSource, status: 'calculation_required', blocking: false, note: 'kein freigegebenes Ergebnis in der Quelle' };
      }
      if (dr.acquisitionMode === 'external_request') {
        return { ...base, value: null, unit: dr.unit, sourceId: dr.leadingSource, status: 'external_request', blocking: false, note: 'beim Lieferanten anzufragen' };
      }
      return {
        ...base,
        value: null,
        unit: dr.unit,
        sourceId: dr.leadingSource,
        status: 'not_found',
        blocking: !!dr.blockingIfMissing,
        note: dr.sourceNote ?? 'in den angebundenen Quellen nicht gefunden',
      };
    }
    const normalized = raws.map((r) => ({ raw: r, ...normalize(r.value, r.unit) }));
    const distinct = new Set(normalized.map((n) => `${n.value}|${n.unit ?? ''}`));
    const alternatives = normalized.map((n) => ({ sourceId: n.raw.sourceId, value: n.value, unit: n.unit, objectId: n.raw.objectId }));
    const lead = normalized.find((n) => n.raw.sourceId === dr.leadingSource) ?? normalized[0];
    if (distinct.size > 1) {
      return {
        ...base,
        value: null,
        unit: lead.unit,
        sourceId: lead.raw.sourceId,
        sourceObjectId: lead.raw.objectId,
        timestamp: lead.raw.timestamp,
        revision: lead.raw.revision,
        status: 'conflicting',
        alternatives,
        blocking: false,
        note: 'Werte weichen ab – Klärung in „Qualität & Plausibilität prüfen“',
      };
    }
    const converted = normalized.filter((n) => n.converted);
    const transformation = [
      dr.acquisitionMode === 'derived' ? 'abgeleitet' : '',
      converted.length ? `Einheit ${converted[0].raw.unit} → ${converted[0].unit} (Rohwert erhalten)` : '',
      raws.length > 1 ? `${raws.length} Quellen übereinstimmend, einmal gezählt` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    return {
      ...base,
      value: lead.value,
      unit: lead.unit,
      sourceId: lead.raw.sourceId,
      sourceObjectId: lead.raw.objectId,
      timestamp: lead.raw.timestamp,
      revision: lead.raw.revision,
      transformation: transformation || undefined,
      status: 'available',
      alternatives: raws.length > 1 ? alternatives : [],
      blocking: false,
    };
  };

  // Umfang: nur Datenanforderungen zu anwendbaren bzw. bedingten Katalogpflichten.
  const scoped = input.dataRequirements.filter((dr) => {
    const req = catalogById.get(dr.catalogRequirementId);
    return req && IN_SCOPE.has(req.status) && req.access !== 'intern (kein Passfeld)';
  });
  const consolidatedAttributes = scoped.map(attribute);

  // Separat: zukünftige und ungeklärte Anforderungen sowie Nicht-Datenpflichten.
  const separate: SeparateItem[] = a.requirements
    .filter((r) => r.status !== 'not_applicable' && !(IN_SCOPE.has(r.status) && r.access !== 'intern (kein Passfeld)'))
    .map((r) => ({
      catalogRequirementId: r.id,
      title: r.title,
      reason: r.access === 'intern (kein Passfeld)' ? 'non_data' : r.status === 'future' ? 'future' : 'undetermined',
      attributes: input.dataRequirements.filter((dr) => dr.catalogRequirementId === r.id).map(attribute),
    }));

  const sourceRuns: SourceRun[] = input.sources.map((s) => {
    const own = records.filter((r) => r.sourceId === s.id);
    return {
      sourceId: s.id,
      status: readable(s.id) ? 'read' : 'unavailable',
      records: own.length,
      objects: [...new Set(own.map((r) => r.objectId))],
    };
  });

  const pcfGaps = input.pcf.inputs.filter((i) => i.status === 'missing' || !readable(i.sourceId));
  const pcfAssessment: PcfAssessment = {
    ...input.pcf,
    inputGaps: pcfGaps,
    calculationStatus: input.pcf.resultValue !== null ? 'result_available' : pcfGaps.length ? 'inputs_missing' : 'calculation_required',
    ccfUsed: false,
  };

  const openIssues: OpenDataIssue[] = [];
  for (const s of input.sources) {
    if (!readable(s.id)) openIssues.push({ id: `src-${s.id}`, text: `${s.label}: Verbindung nicht verfügbar`, owner: s.owner, sourceId: s.id, blocking: true });
  }
  const allAttrs = [...consolidatedAttributes, ...separate.flatMap((s) => s.attributes)];
  for (const at of allAttrs) {
    if (at.status === 'available') continue;
    openIssues.push({
      id: `attr-${at.requirementId}`,
      text: `${at.label}: ${COVERAGE_LABEL[at.status]}${at.note ? ` – ${at.note}` : ''}`,
      owner: at.owner,
      sourceId: at.sourceId,
      blocking: at.blocking,
    });
  }
  for (const g of pcfGaps) {
    openIssues.push({ id: `pcf-${g.label}`, text: `PCF-Eingangsgröße fehlt: ${g.label} (${g.detail})`, owner: g.responsible ?? '–', sourceId: g.sourceId, blocking: false });
  }

  return {
    assessmentId: a.assessmentId,
    catalogId: a.catalogId,
    catalogVersion: a.catalogVersion,
    companyId: a.companyId,
    productId: a.productId,
    productRevision: a.productRevision,
    plantId: input.plantId,
    sourceRegistry: input.sources,
    sourceMappings: input.mappings,
    sourceRuns,
    rawRecords: records,
    consolidatedAttributes,
    separate,
    idMappings: input.idMappings,
    coverage: countCoverage(consolidatedAttributes),
    openIssues,
    pcfAssessment,
    datasetVersion: input.datasetVersion,
    handover: openIssues.some((i) => i.blocking) ? 'blocked' : 'ready_for_validation',
  };
}
