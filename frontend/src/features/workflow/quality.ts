import { datasetFor } from './integration/mock';
import { COVERAGE_LABEL, COVERAGE_ORDER, type ConsolidatedAttribute, type ConsolidatedDataset } from './integration/model';
import { COVERAGE_TONE, fmtValue, PCF_STATUS_LABEL } from './integration/view';
import type { TodoView } from './regulatory/view';
import type { Finding, Highlight, Light, WorkflowDemoState } from './types';

/**
 * Detailbefunde des Kapitels „Trust“: Stufe 04 (Q01–Q07, Qualität & Plausibilität prüfen)
 * und Stufe 05 (K01–K05, Abweichung prüfen). Alle Werte stammen aus demselben
 * konsolidierten Datensatz wie Stufe 02 – keine eigenen Zahlen.
 */

/** Der Konflikt, den das Szenario „Fachlicher Konflikt“ an den Fachbereich eskaliert. */
const ESCALATED_ATTRIBUTE = 'component.housing.mass';

const sourceLabel = (d: ConsolidatedDataset, id: string) => d.sourceRegistry.find((s) => s.id === id)?.label ?? id;

const alternativesText = (d: ConsolidatedDataset, a: ConsolidatedAttribute) =>
  a.alternatives.map((x) => `${sourceLabel(d, x.sourceId)} ${fmtValue(x.value, x.unit)}`).join(' ↔ ');

const leadValue = (a: ConsolidatedAttribute) => a.alternatives.find((x) => x.sourceId === a.sourceId) ?? a.alternatives[0];

/** Eskaliert, solange im Szenario „Fachlicher Konflikt“ die Entscheidung des Fachbereichs aussteht. */
const isEscalated = (a: ConsolidatedAttribute, run: WorkflowDemoState) =>
  a.targetAttribute === ESCALATED_ATTRIBUTE && run.scenario === 'conflict' && run.openConflicts > 0;

const isDecided = (a: ConsolidatedAttribute, run: WorkflowDemoState) =>
  a.targetAttribute === ESCALATED_ATTRIBUTE && run.scenario === 'conflict' && run.openConflicts === 0;

function conflictFinding(d: ConsolidatedDataset, a: ConsolidatedAttribute, run: WorkflowDemoState): Finding {
  const lead = leadValue(a);
  const leadText = `${fmtValue(lead.value, lead.unit)} (${sourceLabel(d, lead.sourceId)}${a.revision ? ` ${a.revision}` : ''})`;
  if (isEscalated(a, run)) return { label: a.label, value: `${alternativesText(d, a)} → nicht eindeutig, Klärung durch Fachbereich`, tone: 'warn' };
  if (isDecided(a, run)) return { label: a.label, value: `${alternativesText(d, a)} → entschieden: ${leadText}`, tone: 'ok' };
  return { label: a.label, value: `${alternativesText(d, a)} → führende Quelle: ${leadText}, Alternative dokumentiert`, tone: 'info' };
}

function qualityViews(d: ConsolidatedDataset, run: WorkflowDemoState): Record<string, TodoView> {
  const attrs = d.consolidatedAttributes;
  const withStatus = (st: ConsolidatedAttribute['status']) => attrs.filter((a) => a.status === st);
  const converted = attrs.filter((a) => a.transformation?.includes('Einheit'));
  const redundant = attrs.filter((a) => a.transformation?.includes('übereinstimmend'));
  const conflicts = withStatus('conflicting');
  const escalated = conflicts.filter((a) => isEscalated(a, run));
  const pcf = d.pcfAssessment;
  const mass = attrs.find((a) => a.targetAttribute === 'battery.mass');
  const external = withStatus('external_request');
  const notFound = withStatus('not_found');
  const blocking = d.openIssues.filter((i) => i.blocking).length;
  const labels = (list: ConsolidatedAttribute[]) => list.map((a) => a.label).join(', ') || 'keine';

  return {
    Q01: {
      findings: [
        { label: 'Anforderungskatalog', value: `${d.catalogVersion} · ${d.catalogId}`, tone: 'info' },
        { label: 'Datensatz', value: d.datasetVersion },
        { label: 'Geprüfte Datenpunkte', value: String(d.coverage.total) },
        ...COVERAGE_ORDER.map((st) => ({ label: COVERAGE_LABEL[st], value: String(d.coverage[st]), tone: COVERAGE_TONE[st] })),
      ],
      summary: `${d.coverage.total} Datenpunkte gegen Katalog ${d.catalogVersion} abgeglichen · ${d.coverage.available} verfügbar`,
    },
    Q02: {
      findings: converted.length
        ? converted.map((a) => ({ label: a.label, value: `${fmtValue(a.value, a.unit)} · ${a.transformation!.split(' · ')[0]}`, tone: 'ok' as const }))
        : [{ label: 'Umrechnungen', value: 'keine erforderlich' }],
      summary: `${converted.length} Mengenangabe${converted.length === 1 ? '' : 'n'} umgerechnet · Rohwerte erhalten`,
    },
    Q03: {
      findings: [
        { label: 'Methode', value: pcf.methodVersion },
        { label: 'Systemgrenze', value: pcf.systemBoundary },
        { label: 'Funktionelle Einheit', value: pcf.functionalUnit },
        { label: 'Bezugszeitraum', value: pcf.referencePeriod },
        { label: 'Status', value: PCF_STATUS_LABEL[pcf.calculationStatus], tone: pcf.calculationStatus === 'result_available' ? 'ok' : 'warn' },
        { label: 'Fehlende Eingangsdaten', value: pcf.inputGaps.map((g) => g.label).join(', ') || 'keine', tone: pcf.inputGaps.length ? 'warn' : 'ok' },
        { label: 'Unternehmensbilanz (CCF)', value: 'nicht als PCF-Ersatz verwendet', tone: 'info' },
      ],
      summary: pcf.inputGaps.length
        ? `${PCF_STATUS_LABEL[pcf.calculationStatus]}: ${pcf.inputGaps.map((g) => g.label).join(', ')}`
        : PCF_STATUS_LABEL[pcf.calculationStatus],
    },
    Q04: {
      findings: [
        ...redundant.map((a) => ({ label: a.label, value: a.transformation!.split(' · ').find((t) => t.includes('übereinstimmend'))!, tone: 'ok' as const })),
        ...d.idMappings.map((m) => ({ label: `ID-Zuordnung ${m.label}`, value: m.values.map((v) => `${v.id} (${sourceLabel(d, v.sourceId)})`).join(' ↔ ') })),
      ],
      summary: `${redundant.length} doppelte Angaben einmal gezählt · ${d.idMappings.length} Objekt-IDs quellübergreifend zugeordnet`,
    },
    Q05: {
      findings: [
        ...(mass ? [{ label: 'Gesamtmasse', value: fmtValue(mass.value, mass.unit), tone: 'ok' as const }] : []),
        ...withStatus('calculation_required').map((a) => ({ label: a.label, value: `${COVERAGE_LABEL[a.status]}${a.note ? ` – ${a.note}` : ''}`, tone: 'warn' as const })),
      ],
      summary: `${mass ? `Gesamtmasse ${fmtValue(mass.value, mass.unit)} · ` : ''}${d.coverage.calculation_required} Werte warten auf die PCF-Berechnung`,
    },
    Q06: {
      findings: conflicts.length ? conflicts.map((a) => conflictFinding(d, a, run)) : [{ label: 'Abweichungen', value: 'keine', tone: 'ok' }],
      summary: escalated.length
        ? `${escalated.length} Abweichung nicht eindeutig – an „Abweichung prüfen“ übergeben`
        : conflicts.length
          ? `${conflicts.length} Abweichungen geklärt, Alternativen dokumentiert`
          : 'Alle Werte plausibel',
    },
    Q07: {
      findings: [
        escalated.length
          ? { label: 'Freigabe', value: 'zurückgestellt – Abweichung in Klärung', tone: 'warn' }
          : { label: 'Freigabe', value: 'für die Product Data Foundation freigegeben', tone: 'ok' },
        { label: 'Extern angefragt', value: labels(external), tone: external.length ? 'info' : 'ok' },
        { label: 'Nicht gefunden', value: labels(notFound), tone: notFound.length ? 'open' : 'ok' },
        { label: 'Blockierende Datenlücken', value: String(blocking), tone: blocking ? 'warn' : 'ok' },
      ],
      summary: escalated.length
        ? 'Freigabe zurückgestellt, bis die Abweichung entschieden ist'
        : `Freigegeben · ${external.length + notFound.length} offene Angaben nachzuliefern`,
    },
  };
}

function exceptionViews(d: ConsolidatedDataset): Record<string, TodoView> {
  const a = d.consolidatedAttributes.find((x) => x.targetAttribute === ESCALATED_ATTRIBUTE);
  if (!a || a.alternatives.length < 2) return {};
  const lead = leadValue(a);
  const other = a.alternatives.find((x) => x !== lead)!;
  const delta = typeof lead.value === 'number' && typeof other.value === 'number' ? Math.abs(other.value - lead.value) : null;
  const pct = delta !== null && typeof lead.value === 'number' && lead.value ? Math.round((delta / lead.value) * 100) : null;
  // Objekt-IDs der Rohdaten tragen einen Zusatz („HSG-0001 (Gehäuse)“), die ID-Zuordnung nur die ID.
  const ids = d.idMappings.find((m) => m.values.some((v) => lead.objectId.startsWith(v.id) || other.objectId.startsWith(v.id)));
  const leadText = `${fmtValue(lead.value, lead.unit)} (${sourceLabel(d, lead.sourceId)}${a.revision ? ` ${a.revision}` : ''})`;

  return {
    K01: {
      findings: [
        { label: 'Betroffene Regel', value: 'Masse-Plausibilität' },
        { label: 'Attribut', value: a.label },
        { label: 'Abweichung', value: delta !== null ? `${fmtValue(delta, lead.unit)}${pct !== null ? ` (${pct} %)` : ''}` : 'nicht berechenbar', tone: 'warn' },
        { label: 'Folge', value: 'Freigabe zurückgestellt, bis eine Entscheidung dokumentiert ist', tone: 'warn' },
      ],
      summary: `${a.label}: ${alternativesText(d, a)}`,
    },
    K02: {
      findings: [
        ...a.alternatives.map((x) => ({ label: sourceLabel(d, x.sourceId), value: `${fmtValue(x.value, x.unit)} · ${x.objectId}`, tone: (x === lead ? 'info' : 'warn') as Finding['tone'] })),
        { label: 'Führende Quelle laut Mapping', value: sourceLabel(d, lead.sourceId) },
      ],
      summary: `${a.alternatives.length} belegte Alternativen gegenübergestellt`,
    },
    K03: {
      findings: [
        { label: 'Beleg', value: 'Lieferschein S-07' },
        ...(ids ? [{ label: `Zuordnung ${ids.label}`, value: ids.values.map((v) => `${v.id} (${sourceLabel(d, v.sourceId)})`).join(' ↔ ') }] : []),
        { label: 'Ergebnis', value: 'Beleg dem Lieferantenteil zugeordnet und geprüft', tone: 'ok' },
      ],
      summary: 'Lieferschein S-07 geprüft',
    },
    K04: {
      findings: [
        { label: 'Festgelegter Wert', value: leadText, tone: 'ok' },
        { label: 'Nicht übernommen', value: `${fmtValue(other.value, other.unit)} (${sourceLabel(d, other.sourceId)}) – als Alternative dokumentiert`, tone: 'info' },
        { label: 'Begründung', value: 'belegter Wert der führenden Quelle' },
      ],
      summary: `Gültiger Wert: ${leadText}`,
    },
    K05: {
      findings: [
        { label: 'Audit-Eintrag', value: 'Entscheidung mit Begründung und Beleg protokolliert', tone: 'ok' },
        { label: 'Herkunft', value: `${sourceLabel(d, lead.sourceId)}${a.revision ? ` · ${a.revision}` : ''} · ${lead.objectId}` },
        { label: 'Weiter mit', value: 'erneuter Prüfung in „Qualität & Plausibilität prüfen“' },
      ],
      summary: 'Entscheidung und Herkunft protokolliert',
    },
  };
}

export interface TrustVerdict {
  answer: 'Ja' | 'Nein';
  light: Light;
  statement: string;
  /** Abweichungen, die an den Fachbereich eskaliert sind (nur bei „Nein“). */
  escalated: string[];
  /** Abweichungen, die der Fachbereich entschieden hat. */
  decided: string[];
  /** Angaben, die extern angefragt oder nicht gefunden sind und nachgeliefert werden. */
  pending: string[];
}

/** Fazit der Qualitätsprüfung: Ist der Datenstand für die DPP-Erzeugung freigegeben? */
export function trustVerdict(run: WorkflowDemoState): TrustVerdict {
  const d = datasetFor(run);
  const escalated = d.consolidatedAttributes.filter((a) => a.status === 'conflicting' && isEscalated(a, run)).map((a) => a.label);
  const decided = d.consolidatedAttributes.filter((a) => a.status === 'conflicting' && isDecided(a, run)).map((a) => a.label);
  const pending = d.consolidatedAttributes.filter((a) => a.status === 'external_request' || a.status === 'not_found').map((a) => a.label);
  if (escalated.length) {
    return {
      answer: 'Nein',
      light: 'red',
      statement: `Freigabe zurückgestellt, bis die Abweichung (${escalated.join(', ')}) im Fachbereich entschieden ist.`,
      escalated,
      decided,
      pending,
    };
  }
  return {
    answer: 'Ja',
    light: 'green',
    statement: `Der Datenstand ist für die DPP-Erzeugung freigegeben${pending.length ? ` – ${pending.length} Angaben werden nachgeliefert` : ''}.`,
    escalated,
    decided,
    pending,
  };
}

/** Detailbefunde Q01–Q07 und K01–K05 zum aktuellen Datenstand des Runs. */
export function trustViewsFor(run: WorkflowDemoState): Record<string, TodoView> {
  const d = datasetFor(run);
  return { ...qualityViews(d, run), ...exceptionViews(d) };
}

/** Mehrwert der Qualitätsprüfung (Stufe 04): geprüfter Umfang, Abweichungen, CO₂-Fußabdruck. */
export function trustHighlights(run: WorkflowDemoState): Highlight[] {
  const d = datasetFor(run);
  const v = trustVerdict(run);
  const conflicts = d.consolidatedAttributes.filter((a) => a.status === 'conflicting').length;
  const pcf = d.pcfAssessment;
  const pcfReady = pcf.calculationStatus === 'result_available';
  return [
    { value: String(d.coverage.total), label: `Datenpunkte gegen Katalog ${d.catalogVersion} geprüft` },
    v.escalated.length
      ? { value: String(v.escalated.length), label: v.escalated.length === 1 ? 'Abweichung in Klärung' : 'Abweichungen in Klärung', light: 'red' }
      : { value: String(conflicts), label: conflicts === 1 ? 'Abweichung geklärt' : 'Abweichungen geklärt', light: 'green' },
    { value: pcfReady ? fmtValue(pcf.resultValue, pcf.resultUnit) : 'offen', label: 'CO₂-Fußabdruck (PCF)', light: pcfReady ? 'green' : 'yellow' },
  ];
}

/** Mehrwert der Abweichungsprüfung (Stufe 05): Abweichung, belegte Alternativen, festgelegter Wert. */
export function exceptionHighlights(run: WorkflowDemoState): Highlight[] {
  const d = datasetFor(run);
  const a = d.consolidatedAttributes.find((x) => x.targetAttribute === ESCALATED_ATTRIBUTE);
  const views = exceptionViews(d);
  const value = (id: string, label: string) => views[id]?.findings.find((f) => f.label === label)?.value ?? '–';
  if (!a || !views.K01) return [];
  return [
    { value: value('K01', 'Abweichung'), label: `Abweichung · ${a.label}`, light: 'yellow' },
    { value: String(a.alternatives.length), label: 'belegte Alternativen gegenübergestellt' },
    { value: value('K04', 'Festgelegter Wert'), label: 'gültiger Wert festgelegt', light: 'green' },
  ];
}
