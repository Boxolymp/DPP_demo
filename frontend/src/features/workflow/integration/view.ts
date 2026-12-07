import type { Assessment } from '../regulatory/model';
import type { TodoView } from '../regulatory/view';
import type { CockpitTone, Finding, Highlight, Light } from '../types';
import {
  ACQUISITION_LABEL,
  type AcquisitionMode,
  COVERAGE_LABEL,
  COVERAGE_ORDER,
  type CoverageStatus,
  type ConsolidatedDataset,
  type PcfAssessment,
  type RawRecord,
  type SourceId,
} from './model';

/**
 * Darstellung der Datenintegration: Befunde je To-do (D01–D12, Mitte) und
 * Ergebnisblöcke (rechts) aus demselben konsolidierten Datensatz.
 */

export const COVERAGE_TONE: Record<CoverageStatus, CockpitTone> = {
  available: 'ok',
  calculation_required: 'active',
  external_request: 'info',
  conflicting: 'warn',
  not_found: 'open',
};

export const PCF_STATUS_LABEL: Record<PcfAssessment['calculationStatus'], string> = {
  result_available: 'Ergebnis vorhanden',
  calculation_required: 'Berechnung erforderlich',
  inputs_missing: 'Berechnung erforderlich – Eingangsgrößen fehlen',
};

export function fmtValue(value: string | number | null, unit?: string): string {
  if (value === null) return '–';
  const v = typeof value === 'number' ? value.toLocaleString('de-DE') : value;
  return unit ? `${v} ${unit}` : v;
}

export function coverageText(c: ConsolidatedDataset['coverage']): string {
  return COVERAGE_ORDER.filter((s) => c[s] > 0)
    .map((s) => `${c[s]} ${COVERAGE_LABEL[s]}`)
    .join(' · ');
}

export function sourceLabel(d: ConsolidatedDataset, id?: SourceId): string {
  return d.sourceRegistry.find((s) => s.id === id)?.label ?? 'keine Quelle';
}

/** Rohdatensatz → Bezeichnung der Datenanforderung (über das Mapping). */
function recordLabel(d: ConsolidatedDataset, r: RawRecord): string {
  const m = d.sourceMappings.find((x) => x.sourceId === r.sourceId && x.sourceField === r.field);
  const attr = m && [...d.consolidatedAttributes, ...d.separate.flatMap((s) => s.attributes)].find((a) => a.requirementId === m.requirementId);
  return attr?.label ?? r.field;
}

function sourceFindings(d: ConsolidatedDataset, id: SourceId): Finding[] {
  const run = d.sourceRuns.find((r) => r.sourceId === id);
  const records = d.rawRecords.filter((r) => r.sourceId === id);
  const assigned = d.consolidatedAttributes.filter((a) => a.sourceId === id && a.status !== 'not_found').length;
  return [
    ...records.map((r) => ({ label: recordLabel(d, r), value: `${fmtValue(r.value, r.unit)} · ${r.objectId}` })),
    {
      label: 'Ergebnis',
      value: `${run?.records ?? 0} Datensätze aus ${run?.objects.length ?? 0} Objekten · ${assigned} Datenanforderungen eindeutig zugeordnet`,
      tone: 'info',
    },
  ];
}

export function integrationViews(d: ConsolidatedDataset, a: Assessment): Record<string, TodoView> {
  const attrs = d.consolidatedAttributes;
  const lead = (id: SourceId) => attrs.filter((x) => x.sourceId === id && x.status !== 'not_found');
  const modes = (Object.keys(ACQUISITION_LABEL) as AcquisitionMode[])
    .map((mode) => [mode, attrs.filter((x) => x.acquisitionMode === mode).length] as const)
    .filter(([, n]) => n > 0)
    .map(([mode, n]) => `${n} ${ACQUISITION_LABEL[mode]}`)
    .join(' · ');
  const withoutSource = attrs.filter((x) => !x.sourceId).length;
  const conflicts = attrs.filter((x) => x.status === 'conflicting');
  const converted = attrs.filter((x) => x.transformation?.includes('Einheit'));
  const blocking = d.openIssues.filter((i) => i.blocking);
  const pcf = d.pcfAssessment;
  const catalogCount = new Set(attrs.map((x) => x.catalogRequirementId)).size;
  const separateText = d.separate.map((s) => s.catalogRequirementId).join(', ');

  return {
    D01: {
      findings: [
        { label: 'Produkt', value: `${a.productContext.name} · ${d.productId} · ${d.productRevision}` },
        { label: 'Unternehmen', value: `${a.companyContext.name} · ${d.companyId}` },
        { label: 'Markt', value: a.marketContext.market },
        { label: 'Katalog', value: `${d.catalogId} · ${d.catalogVersion}`, tone: 'active' },
        { label: 'Regelversion', value: `Batteriepass ${a.ruleSetVersion}` },
        { label: 'Anwendbare Datenanforderungen', value: `${attrs.length} Attribute zu ${catalogCount} Katalog-Anforderungen (anwendbar oder bedingt)`, tone: 'active' },
        { label: 'Separat geführt', value: `${d.separate.length} Anforderungen: zukünftig, ungeklärt oder Nicht-Datenpflicht (${separateText})`, tone: 'neutral' },
      ],
      summary: `Katalog ${d.catalogVersion} übernommen · ${attrs.length} Datenanforderungen · ${d.separate.length} separat`,
    },
    D02: {
      findings: [
        ...d.sourceRegistry.map((s) => ({ label: s.label, value: `${s.system} · ${s.schema}` })),
        { label: 'Nicht angebunden', value: 'MES, QMS, DMS, EMS, PIM, BMS/IoT, ESG-/CCF-System – im ersten Ausbau nicht vorgesehen', tone: 'neutral' },
      ],
      summary: `${d.sourceRegistry.length} konfigurierte Quellen`,
    },
    D03: {
      findings: [
        ...d.sourceRegistry.map((s) => ({ label: `führend: ${s.label}`, value: `${lead(s.id).length} Attribute · Owner ${s.owner}` })),
        { label: 'Beschaffungsweg', value: modes, tone: 'info' },
        { label: 'Ohne führende Quelle', value: `${withoutSource} Attribute – Owner benannt, Quelle offen`, tone: withoutSource ? 'warn' : 'info' },
        { label: 'Granularität', value: 'Modell, Instanz, Komponente, Werk – je Attribut festgelegt' },
      ],
      summary: `${attrs.length - withoutSource} Attribute mit führender Quelle · ${withoutSource} ohne Quelle`,
    },
    D04: {
      findings: d.sourceRegistry.map((s) => ({
        label: s.label,
        value: `${s.adapter} · ${s.availability === 'available' ? 'erreichbar' : 'nicht erreichbar'} · ${s.readAccess ? 'Leseberechtigung' : 'keine Leseberechtigung'}`,
        tone: s.availability === 'available' && s.readAccess ? ('info' as const) : ('open' as const),
      })),
      summary: `${d.sourceRuns.filter((r) => r.status === 'read').length}/${d.sourceRegistry.length} Verbindungen verfügbar · nur lesend`,
    },
    D05: { findings: sourceFindings(d, 'pdm'), summary: summaryFor(d, 'pdm') },
    D06: { findings: sourceFindings(d, 'erp'), summary: summaryFor(d, 'erp') },
    D07: { findings: sourceFindings(d, 'scm'), summary: summaryFor(d, 'scm') },
    D08: {
      findings: [
        { label: 'Datei', value: 'Ergaenzungen.xlsx und Werk_Energie.xlsx' },
        { label: 'Spaltenmapping', value: 'Spalte → Zielattribut · Einheit · Bezugszeitraum', tone: 'info' },
        ...sourceFindings(d, 'excel'),
      ],
      summary: summaryFor(d, 'excel'),
    },
    D09: {
      findings: [
        { label: 'Vorhandenes Ergebnis', value: pcf.resultValue === null ? 'kein freigegebener PCF gefunden' : fmtValue(pcf.resultValue, pcf.resultUnit), tone: pcf.resultValue === null ? 'warn' : 'info' },
        { label: 'Modell / Werk', value: `${pcf.modelId} · ${pcf.plantId}` },
        { label: 'Methodik', value: pcf.methodVersion },
        { label: 'Funktionelle Einheit', value: pcf.functionalUnit },
        ...pcf.inputs.map((i) => ({
          label: `Eingang: ${i.label}`,
          value: i.status === 'available' ? `vorhanden (${sourceLabel(d, i.sourceId)}) · ${i.detail}` : `fehlt – ${i.detail} · zuständig: ${i.responsible}`,
          tone: i.status === 'available' ? ('info' as const) : ('open' as const),
        })),
        { label: 'CCF', value: 'Unternehmensbilanz – nicht als Ersatz für den PCF verwendet', tone: 'neutral' },
        { label: 'Status', value: PCF_STATUS_LABEL[pcf.calculationStatus], tone: 'warn' },
      ],
      summary: `${PCF_STATUS_LABEL[pcf.calculationStatus]} · Ergebnis: ${fmtValue(pcf.resultValue)}`,
    },
    D10: {
      findings: [
        ...d.idMappings.map((m) => ({ label: `ID-Mapping ${m.label}`, value: m.values.map((v) => `${sourceLabel(d, v.sourceId)} ${v.id}`).join(' ↔ ') })),
        { label: 'Revision', value: `${d.productRevision} in PDM und Stückliste konsistent` },
        { label: 'Einheiten', value: `${converted.length} harmonisiert (${converted.map((c) => c.label).join(', ')}) – Rohwerte erhalten`, tone: 'info' },
        ...conflicts.map((c) => ({
          label: `Konflikt: ${c.label}`,
          value: `${c.alternatives.map((v) => `${sourceLabel(d, v.sourceId)} ${fmtValue(v.value, v.unit)}`).join(' ↔ ')} – nicht aufgelöst`,
          tone: 'warn' as const,
        })),
        { label: 'Rohdaten', value: `${d.rawRecords.length} Datensätze unverändert erhalten` },
      ],
      summary: `${d.idMappings.length} ID-Zuordnungen · ${converted.length} ${converted.length === 1 ? 'Einheit' : 'Einheiten'} harmonisiert · ${conflicts.length} ${conflicts.length === 1 ? 'Konflikt' : 'Konflikte'} gekennzeichnet`,
    },
    D11: {
      findings: [
        ...COVERAGE_ORDER.map((s) => ({ label: COVERAGE_LABEL[s], value: String(d.coverage[s]), tone: COVERAGE_TONE[s] })),
        { label: 'Verfügbarkeit', value: `${d.coverage.available}/${d.coverage.total} = ${d.coverage.percentAvailable.toLocaleString('de-DE')} % (nicht Compliance oder Qualität)`, tone: 'info' },
        { label: 'Blockierend', value: blocking.length ? `${blocking.length} – ${blocking.map((b) => b.text.split(':')[0]).join(', ')}` : 'keine', tone: blocking.length ? 'open' : 'info' },
      ],
      summary: `${coverageText(d.coverage)}${blocking.length ? ` · ${blocking.length} blockierend` : ''}`,
    },
    D12: {
      findings: [
        { label: 'Datensatz', value: `${d.datasetVersion} (Entwurf)`, tone: 'active' },
        { label: 'Bezug', value: `${d.assessmentId} · Katalog ${d.catalogVersion}` },
        { label: 'Herkunft', value: `${d.rawRecords.length} Rohdatensätze aus ${d.sourceRuns.filter((r) => r.records > 0).length} Quellen, je Attribut mit Quellobjekt` },
        { label: 'Offene Punkte', value: String(d.openIssues.length), tone: d.openIssues.length ? 'warn' : 'info' },
        {
          label: 'Übergabe',
          value: d.handover === 'blocked' ? 'blockiert – Daten nachfordern erforderlich' : 'bereit für „Qualität & Plausibilität prüfen“, nicht validiert',
          tone: d.handover === 'blocked' ? 'open' : 'info',
        },
      ],
      summary: `${d.datasetVersion} · ${d.openIssues.length} offene Punkte · ${d.handover === 'blocked' ? 'Übergabe blockiert' : 'bereit zur Validierung'}`,
    },
  };
}

function summaryFor(d: ConsolidatedDataset, id: SourceId): string {
  const run = d.sourceRuns.find((r) => r.sourceId === id);
  const assigned = d.consolidatedAttributes.filter((a) => a.sourceId === id && a.status !== 'not_found').length;
  return `${run?.records ?? 0} Datensätze · ${assigned} Datenanforderungen zugeordnet`;
}

/** Ergebnisblöcke der rechten Spalte mit ihren fachlichen Voraussetzungen. */
/**
 * Ergebnisblöcke der rechten Spalte (Connect) – geordnet nach den Fragen eines Kunden zu
 * seinen Daten; das Fazit zur Übergabe an die Qualitätsprüfung steht am Ende.
 */
export const INTEGRATION_BLOCKS = [
  { id: 'mapping', title: 'Welche Daten braucht der Pass – und woher kommen sie?', dependsOnTodoIds: ['D01', 'D02', 'D03'] },
  { id: 'systems', title: 'Sind die Systeme erreichbar?', dependsOnTodoIds: ['D04'] },
  { id: 'extracted', title: 'Welche Daten wurden gelesen?', dependsOnTodoIds: ['D05', 'D06', 'D07', 'D08'] },
  { id: 'pcf', title: 'Wie steht es um den CO₂-Fußabdruck?', dependsOnTodoIds: ['D09'] },
  { id: 'consolidation', title: 'Passen die Daten zusammen?', dependsOnTodoIds: ['D10'] },
  { id: 'coverage', title: 'Wie vollständig sind die Daten?', dependsOnTodoIds: ['D11'] },
  { id: 'handover', title: 'Fazit: Bereit für die Qualitätsprüfung?', dependsOnTodoIds: ['D12'] },
] as const;

/**
 * Ampel des Datenstatus (Connect): Grün = vorhanden, Gelb = offen bzw. zu klären,
 * Grau = Berechnung folgt, Rot = nicht gefunden. Keine Aussage zu Compliance oder Qualität.
 */
export const COVERAGE_LIGHT: Record<CoverageStatus, Light> = {
  available: 'green',
  calculation_required: 'grey',
  external_request: 'yellow',
  conflicting: 'yellow',
  not_found: 'red',
};

export interface HandoverVerdict {
  answer: 'Ja' | 'Nein';
  light: Light;
  statement: string;
  /** Blockierende Punkte (nur bei „Nein“). */
  blocking: string[];
  /** Nicht blockierende offene Punkte, die mitgegeben werden. */
  open: number;
}

/** Fazit: Kann der Datensatz an „Qualität & Plausibilität prüfen“ übergeben werden? */
export function handoverVerdict(d: ConsolidatedDataset): HandoverVerdict {
  const blocking = d.openIssues.filter((i) => i.blocking);
  const open = d.openIssues.length - blocking.length;
  if (d.handover === 'blocked') {
    return {
      answer: 'Nein',
      light: 'red',
      statement: `Es fehlen ${blocking.length} blockierende Angaben – erst nach der Nachforderung kann der Datensatz geprüft werden.`,
      blocking: blocking.map((i) => i.text),
      open,
    };
  }
  return {
    answer: 'Ja',
    light: 'green',
    statement: `Der Datensatz ${d.datasetVersion} geht an „Qualität & Plausibilität prüfen“${open ? ` – ${open} offene Punkte werden mitgegeben, keiner blockiert` : ''}.`,
    blocking: [],
    open,
  };
}

export type IntegrationBlockId = (typeof INTEGRATION_BLOCKS)[number]['id'];

/** Mehrwert von Connect auf einen Blick: zugeordnete Datenpunkte, Verfügbarkeit, erkannte Widersprüche. */
export function integrationHighlights(d: ConsolidatedDataset): Highlight[] {
  const c = d.coverage;
  const open = c.total - c.available;
  const blocking = d.openIssues.filter((i) => i.blocking).length;
  const conflicts = d.consolidatedAttributes.filter((x) => x.status === 'conflicting').length;
  return [
    { value: String(d.consolidatedAttributes.length), label: `Datenpunkte aus ${d.sourceRegistry.length} Quellsystemen zusammengeführt` },
    {
      value: `${c.percentAvailable.toLocaleString('de-DE')} %`,
      label: `verfügbar (${c.available} von ${c.total} Datenpunkten)`,
      light: blocking ? 'red' : open ? 'yellow' : 'green',
    },
    { value: String(conflicts), label: conflicts === 1 ? 'Widerspruch erkannt' : 'Widersprüche erkannt', light: conflicts ? 'yellow' : 'green' },
  ];
}
