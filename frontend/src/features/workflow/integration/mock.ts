import { DEMO_PRODUCT } from '../fixtures';
import { REG_ASSESSMENT, REG_INPUT } from '../regulatory/mock';
import type { WorkflowDemoState } from '../types';
import {
  consolidate,
  type AcquisitionMode,
  type ConsolidatedDataset,
  type DataRequirement,
  type IdMapping,
  type IntegrationInput,
  type RawRecord,
  type SourceId,
  type SourceMapping,
  type SourceSystem,
} from './model';
import { integrationViews } from './view';

/**
 * Mock-Provider der Datenintegration (Stufe 02). Deterministische Fixtures
 * statt echter Systemverbindungen; keine Zugangsdaten, keine Schreibzugriffe,
 * keine echte PCF-Berechnung. Die Systemzuordnung ist eine Demo-Konfiguration.
 *
 * Konsistenz: Produkt, Unternehmen, Katalog und Regelversion kommen aus der
 * Bewertung der Stufe 01. Werk-, Artikel- und Teile-IDs gab es im Mock nicht –
 * sie sind bewusst synthetische Platzhalter (…-DEMO-…). Lieferant S-14 (Zellen)
 * und S-07 (Gehäuse) stammen aus den Stufen 03/05, der Massenkonflikt 40/42 kg
 * aus Stufe 05.
 */

const PLANT_ID = 'PLANT-DEMO-01';

export const SOURCES: SourceSystem[] = [
  { id: 'pdm', label: 'PDM / PLM', system: 'CONTACT CDB', adapter: 'REST-Leseadapter', availability: 'available', readAccess: true, schema: 'Teil, Stückliste, Attribute', owner: 'Produktentwicklung' },
  { id: 'erp', label: 'ERP', system: 'ERP (System nicht festgelegt)', adapter: 'REST-Leseadapter bzw. systemspezifische API', availability: 'available', readAccess: true, schema: 'Artikel, Werk, Fertigungsauftrag, Charge', owner: 'Produktion / Werkslogistik' },
  { id: 'scm', label: 'SCM / SRM', system: 'SCM/SRM (System nicht festgelegt)', adapter: 'REST-, Datei- bzw. Datenaustauschadapter', availability: 'available', readAccess: true, schema: 'Lieferant, Lieferantenteil, Nachweis', owner: 'Einkauf / Lieferantenmanagement' },
  { id: 'excel', label: 'Excel', system: 'XLSX-Datei (strukturiert)', adapter: 'XLSX-Import mit Spaltenmapping', availability: 'available', readAccess: true, schema: 'Blätter „Werk_Energie“, „Ergänzungen“', owner: 'Produktion / Energiemanagement' },
  { id: 'lca', label: 'LCA / PCF', system: 'LCA-Werkzeug (perspektivisch openLCA)', adapter: 'IPC-/REST-/gRPC-Adapter oder Ergebnisimport', availability: 'available', readAccess: true, schema: 'PCF-Ergebnis, Methodik, Systemgrenze', owner: 'Nachhaltigkeit / LCA' },
];

/** Weitere mögliche Quellen, im ersten Ausbau bewusst nicht angebunden. */
export const NOT_CONNECTED = ['MES', 'QMS', 'DMS', 'EMS', 'PIM', 'BMS/IoT', 'ESG-/CCF-System'];

const STAMP: Record<SourceId, string> = {
  pdm: '2026-11-28',
  erp: '2026-12-01',
  scm: '2026-11-30',
  excel: '2026-11-15',
  lca: '2026-10-02',
};

type Granularity = DataRequirement['granularity'];

interface Spec {
  catalog: string;
  label: string;
  target: string;
  granularity: Granularity;
  owner: string;
  mode: AcquisitionMode;
  lead?: SourceId;
  unit?: string;
  blocking?: boolean;
  sourceNote?: string;
  /** Quelle, Quellfeld, Join-Schlüssel. */
  maps?: [SourceId, string, string][];
}

const SPECS: Spec[] = [
  { catalog: 'REQ-ID-01', label: 'Eindeutige Batteriekennung', target: 'battery.uniqueIdentifier', granularity: 'Instanz', owner: 'Produktion', mode: 'derived', lead: 'erp', maps: [['erp', 'serialNumberRange', 'Artikel-ID']] },
  { catalog: 'REQ-ID-02', label: 'Hersteller', target: 'battery.manufacturer', granularity: 'Modell', owner: 'Stammdatenmanagement', mode: 'direct', lead: 'pdm', maps: [['pdm', 'manufacturer', 'Produkt-ID'], ['erp', 'manufacturer', 'Artikel-ID']] },
  { catalog: 'REQ-ID-02', label: 'Herstellungsort (Werk)', target: 'battery.manufacturingPlace', granularity: 'Werk', owner: 'Produktion', mode: 'direct', lead: 'erp', maps: [['erp', 'plant', 'Artikel-ID']] },
  { catalog: 'REQ-ID-02', label: 'Herstellungsdatum', target: 'battery.manufacturingDate', granularity: 'Instanz', owner: 'Produktion', mode: 'derived', lead: 'erp', maps: [['erp', 'productionOrder', 'Fertigungsauftrag']] },
  { catalog: 'REQ-ID-02', label: 'Batteriemasse', target: 'battery.mass', granularity: 'Modell', owner: 'Produktentwicklung', mode: 'direct', lead: 'pdm', unit: 'kg', maps: [['pdm', 'mass', 'Produkt-ID'], ['erp', 'netWeight', 'Artikel-ID']] },
  { catalog: 'REQ-ID-02', label: 'Gehäusemasse (Massenabgleich)', target: 'component.housing.mass', granularity: 'Komponente', owner: 'Produktentwicklung', mode: 'direct', lead: 'pdm', unit: 'kg', maps: [['pdm', 'housingMass', 'Teil-ID'], ['scm', 'housingMass', 'Lieferantenteil']] },
  { catalog: 'REQ-ID-02', label: 'Nennkapazität', target: 'battery.ratedCapacity', granularity: 'Modell', owner: 'Produktentwicklung', mode: 'direct', lead: 'pdm', unit: 'kWh', maps: [['pdm', 'capacity', 'Produkt-ID']] },
  { catalog: 'REQ-MAT-01', label: 'Batteriechemie', target: 'battery.chemistry', granularity: 'Modell', owner: 'Produktentwicklung', mode: 'direct', lead: 'pdm', maps: [['pdm', 'chemistry', 'Produkt-ID']] },
  { catalog: 'REQ-MAT-01', label: 'Gefährliche Stoffe', target: 'battery.hazardousSubstances', granularity: 'Komponente', owner: 'Einkauf / Lieferantenmanagement', mode: 'external_request', lead: 'scm' },
  { catalog: 'REQ-MAT-01', label: 'Kritische Rohstoffe', target: 'battery.criticalRawMaterials', granularity: 'Komponente', owner: 'Einkauf / Lieferantenmanagement', mode: 'direct', lead: 'scm', maps: [['scm', 'criticalRawMaterials', 'Lieferantenteil']] },
  { catalog: 'REQ-MAT-01', label: 'Zellchemie-Nachweis', target: 'evidence.cellChemistry', granularity: 'Komponente', owner: 'Supplier S-14', mode: 'direct', lead: 'scm', blocking: true, maps: [['scm', 'chemistryEvidence', 'Lieferantenteil']] },
  { catalog: 'REQ-MAT-02', label: 'Kathodenzusammensetzung', target: 'battery.cathodeComposition', granularity: 'Komponente', owner: 'Supplier S-14', mode: 'external_request', lead: 'scm' },
  { catalog: 'REQ-MAT-02', label: 'Anode und Elektrolyt', target: 'battery.anodeElectrolyteComposition', granularity: 'Komponente', owner: 'Supplier S-14', mode: 'external_request', lead: 'scm' },
  { catalog: 'REQ-CIRC-01', label: 'Demontageinformationen', target: 'battery.dismantlingInformation', granularity: 'Modell', owner: 'Produktentwicklung', mode: 'direct', lead: 'pdm', maps: [['pdm', 'dismantlingDoc', 'Produkt-ID']] },
  { catalog: 'REQ-CIRC-01', label: 'Ersatzteilnummern', target: 'battery.spareParts', granularity: 'Komponente', owner: 'Produktentwicklung', mode: 'derived', lead: 'pdm', maps: [['pdm', 'bomSpareParts', 'Stücklistenposition']] },
  { catalog: 'REQ-CIRC-01', label: 'Sicherheitshinweise', target: 'battery.safetyInstructions', granularity: 'Modell', owner: 'Produktsicherheit', mode: 'direct', sourceNote: 'kein führendes System konfiguriert (z. B. DMS, nicht angebunden)' },
  { catalog: 'REQ-CIRC-02', label: 'Rücknahme und Recycling', target: 'battery.endOfLifeInformation', granularity: 'Modell', owner: 'Nachhaltigkeit / LCA', mode: 'direct', lead: 'excel', maps: [['excel', 'eolInformation', 'Produkt-ID']] },
  { catalog: 'REQ-CONF-01', label: 'Prüfberichte (Referenzen)', target: 'evidence.testReports', granularity: 'Modell', owner: 'Qualitätsmanagement', mode: 'direct', lead: 'excel', maps: [['excel', 'testReportRefs', 'Produkt-ID']] },
  { catalog: 'REQ-UPD-01', label: 'Batteriestatus', target: 'battery.status', granularity: 'Instanz', owner: 'Produktion', mode: 'derived', lead: 'erp', maps: [['erp', 'lifecycleStatus', 'Fertigungsauftrag']] },
  { catalog: 'REQ-INT-02', label: 'QR-Verknüpfung (Kennung)', target: 'dataCarrier.identifierLink', granularity: 'Instanz', owner: 'Produktion', mode: 'derived', lead: 'erp', maps: [['erp', 'serialNumberRange', 'Artikel-ID']] },
  { catalog: 'REQ-PERF-01', label: 'Nennspannung', target: 'battery.nominalVoltage', granularity: 'Modell', owner: 'Produktentwicklung', mode: 'direct', lead: 'pdm', unit: 'V', maps: [['pdm', 'nominalVoltage', 'Produkt-ID']] },
  { catalog: 'REQ-PERF-01', label: 'Erwartete Lebensdauer', target: 'battery.expectedLifetimeCycles', granularity: 'Modell', owner: 'Produktentwicklung', mode: 'direct', lead: 'pdm', unit: 'Zyklen', maps: [['pdm', 'cycleTarget', 'Produkt-ID'], ['scm', 'cellCycleLife', 'Lieferantenteil']] },
  { catalog: 'REQ-PERF-01', label: 'Temperaturbereich', target: 'battery.temperatureRange', granularity: 'Modell', owner: 'Produktentwicklung', mode: 'direct', lead: 'pdm', maps: [['pdm', 'temperatureRange', 'Produkt-ID']] },
  { catalog: 'REQ-PERF-02', label: 'SoH-Erstwert je Batterie', target: 'battery.stateOfHealth', granularity: 'Instanz', owner: 'Service / BMS', mode: 'direct', sourceNote: 'BMS/IoT im ersten Ausbau nicht angebunden' },
  { catalog: 'REQ-CF-01', label: 'CO₂-Fußabdruck gesamt', target: 'battery.carbonFootprint.total', granularity: 'Modell', owner: 'Nachhaltigkeit / LCA', mode: 'calculated', lead: 'lca', unit: 'kg CO₂e/kWh' },
  { catalog: 'REQ-CF-01', label: 'CO₂-Fußabdruck je Lebenszyklusphase', target: 'battery.carbonFootprint.phases', granularity: 'Modell', owner: 'Nachhaltigkeit / LCA', mode: 'calculated', lead: 'lca', unit: 'kg CO₂e/kWh' },
  { catalog: 'REQ-CF-01', label: 'CO₂-Leistungsklasse', target: 'battery.carbonFootprint.class', granularity: 'Modell', owner: 'Nachhaltigkeit / LCA', mode: 'calculated', lead: 'lca' },
  // Separat geführt (zukünftig bzw. ungeklärt in Stufe 01):
  { catalog: 'REQ-CIRC-03', label: 'Recycling-Anteil (Ni), vorgezogen', target: 'battery.recycledContent.nickel', granularity: 'Modell', owner: 'LCA / QM', mode: 'direct', lead: 'excel', unit: '%', blocking: true, maps: [['excel', 'recycledNickelShare', 'Produkt-ID']] },
  { catalog: 'REQ-DD-02', label: 'Angaben zur verantwortungsvollen Beschaffung', target: 'battery.dueDiligenceReport', granularity: 'Modell', owner: 'Einkauf / Lieferantenmanagement', mode: 'external_request', lead: 'scm' },
];

export const DATA_REQUIREMENTS: DataRequirement[] = SPECS.map((s, i) => ({
  id: `DR-${String(i + 1).padStart(2, '0')}`,
  catalogRequirementId: s.catalog,
  label: s.label,
  targetAttribute: s.target,
  granularity: s.granularity,
  unit: s.unit,
  owner: s.owner,
  leadingSource: s.lead,
  acquisitionMode: s.mode,
  blockingIfMissing: s.blocking,
  sourceNote: s.sourceNote,
}));

const MAPPINGS: SourceMapping[] = SPECS.flatMap((s, i) =>
  (s.maps ?? []).map(([sourceId, sourceField, joinKey]) => ({
    requirementId: DATA_REQUIREMENTS[i].id,
    sourceId,
    sourceField,
    targetAttribute: s.target,
    owner: s.owner,
    acquisitionMode: s.mode,
    joinKey,
    granularity: s.granularity,
    unit: s.unit,
  })),
);

const rec = (sourceId: SourceId, objectId: string, field: string, value: string | number, unit?: string, revision?: string): RawRecord => ({
  id: `${sourceId}:${objectId}:${field}`,
  sourceId,
  objectId,
  field,
  value,
  unit,
  timestamp: STAMP[sourceId],
  revision,
});

const REV = DEMO_PRODUCT.revision;
const company = REG_INPUT.company.name;

/** Rohdatensätze je Adapter in Ladereihenfolge (PDM, ERP, SCM, Excel). */
const RECORDS: RawRecord[] = [
  rec('pdm', `${DEMO_PRODUCT.id} ${REV}`, 'manufacturer', company, undefined, REV),
  rec('pdm', `${DEMO_PRODUCT.id} ${REV}`, 'mass', Number.parseFloat(DEMO_PRODUCT.mass), 'kg', REV),
  rec('pdm', 'HSG-DEMO-01 (Gehäuse)', 'housingMass', 40, 'kg', REV),
  rec('pdm', `${DEMO_PRODUCT.id} ${REV}`, 'capacity', Number.parseFloat(DEMO_PRODUCT.capacity), 'kWh', REV),
  rec('pdm', `${DEMO_PRODUCT.id} ${REV}`, 'chemistry', DEMO_PRODUCT.chemistry, undefined, REV),
  rec('pdm', `${DEMO_PRODUCT.id} ${REV}`, 'nominalVoltage', 400, 'V', REV),
  rec('pdm', `${DEMO_PRODUCT.id} ${REV}`, 'cycleTarget', 4000, 'Zyklen', REV),
  rec('pdm', `${DEMO_PRODUCT.id} ${REV}`, 'temperatureRange', '−20 … 55 °C', undefined, REV),
  rec('pdm', 'DOC-DEMO-17 (Demontage)', 'dismantlingDoc', 'Demontageanleitung DOC-DEMO-17 (Referenz)', undefined, REV),
  rec('pdm', 'Stückliste Rev. 03', 'bomSpareParts', 'Ersatzteilpositionen aus Stückliste (Batterie, Module, Zellen)', undefined, REV),

  rec('erp', 'ART-DEMO-200', 'manufacturer', company),
  rec('erp', 'ART-DEMO-200', 'netWeight', 480000, 'g'),
  rec('erp', 'ART-DEMO-200', 'plant', PLANT_ID),
  rec('erp', 'ART-DEMO-200', 'serialNumberRange', 'Nummernkreis BX200-DEMO-…'),
  rec('erp', 'FA-DEMO-0815 (Fertigungsauftrag)', 'productionOrder', 'je Batterie aus Fertigungsauftrag FA-DEMO-0815'),
  rec('erp', 'FA-DEMO-0815 (Fertigungsauftrag)', 'lifecycleStatus', 'original (neu)'),

  rec('scm', 'S-07-HSG (Lieferant S-07)', 'housingMass', 42, 'kg'),
  rec('scm', 'S-14-CELL (Supplier S-14)', 'criticalRawMaterials', 'Kobalt, Lithium, Nickel, Graphit (Lieferantenerklärung)'),
  rec('scm', 'S-14-CELL (Supplier S-14)', 'chemistryEvidence', 'Zellchemie-Nachweis Supplier S-14 (Referenz)'),
  rec('scm', 'S-14-CELL (Supplier S-14)', 'cellCycleLife', 3500, 'Zyklen'),

  rec('excel', 'Ergaenzungen.xlsx · Zeile 4', 'eolInformation', 'Rücknahme- und Recyclinghinweise (Referenz)'),
  rec('excel', 'Ergaenzungen.xlsx · Zeile 7', 'testReportRefs', 'PB-DEMO-03, PB-DEMO-05'),
  rec('excel', 'Ergaenzungen.xlsx · Zeile 9', 'recycledNickelShare', 8, '%'),
];

/** Fehlende Lieferungen im Szenario „Fehlende Daten“ – passen zu Schritt 03 (2 offene Datenpunkte). */
const MISSING_IN_GAP_SCENARIO = new Set(['scm:S-14-CELL (Supplier S-14):chemistryEvidence', 'excel:Ergaenzungen.xlsx · Zeile 9:recycledNickelShare']);

const ID_MAPPINGS: IdMapping[] = [
  { label: 'Produkt / Artikel', values: [{ sourceId: 'pdm', id: `${DEMO_PRODUCT.id} ${REV}` }, { sourceId: 'erp', id: 'ART-DEMO-200' }] },
  { label: 'Zelle', values: [{ sourceId: 'pdm', id: 'CELL-DEMO-01' }, { sourceId: 'scm', id: 'S-14-CELL' }] },
  { label: 'Gehäuse', values: [{ sourceId: 'pdm', id: 'HSG-DEMO-01' }, { sourceId: 'scm', id: 'S-07-HSG' }] },
  { label: 'Werk', values: [{ sourceId: 'erp', id: PLANT_ID }, { sourceId: 'excel', id: 'Blatt Werk_Energie · Demo-Werk' }] },
];

const rev = DEMO_PRODUCT.revision.replace(/\D/g, '');

export function integrationInput(missingDeliveries: boolean): IntegrationInput {
  return {
    assessment: REG_ASSESSMENT,
    plantId: PLANT_ID,
    sources: SOURCES,
    dataRequirements: DATA_REQUIREMENTS,
    mappings: MAPPINGS,
    records: missingDeliveries ? RECORDS.filter((r) => !MISSING_IN_GAP_SCENARIO.has(r.id)) : RECORDS,
    idMappings: ID_MAPPINGS,
    pcf: {
      modelId: `${DEMO_PRODUCT.id} ${REV}`,
      plantId: PLANT_ID,
      methodVersion: 'Art. 7 und Anhang II (EU) 2023/1542 – delegierter Rechtsakt im Entwurf (Stufe 01)',
      systemBoundary: 'Lebenszyklusphasen nach Anhang II (vor produktiver Nutzung prüfen)',
      functionalUnit: '1 kWh über die Lebensdauer bereitgestellte Energie (laut Anhang II, prüfen)',
      referencePeriod: '2026 (Mock)',
      inputs: [
        { label: 'Stückliste mit Massen', sourceId: 'pdm', status: 'available', detail: 'Batterie → Module → Zellen, Rev. 03' },
        { label: 'Materialverbrauch je Fertigungsauftrag', sourceId: 'erp', status: 'available', detail: 'FA-DEMO-0815' },
        { label: 'Lieferanten-PCF Zellen', sourceId: 'scm', status: 'available', detail: 'Systemgrenze, Einheit, Zeitraum und Version geprüft; Doppelzählung der Zellfertigung ausgeschlossen (Mock)' },
        { label: 'Werkbezogener Energieverbrauch 2026', sourceId: 'excel', status: 'missing', detail: 'Import enthält nur Januar bis Juni 2026', responsible: 'Produktion / Energiemanagement' },
        { label: 'Emissionsfaktoren Hintergrundprozesse', sourceId: 'lca', status: 'available', detail: 'LCI-Datenbank, Lizenz separat prüfen' },
      ],
      resultValue: null,
      resultUnit: 'kg CO₂e/kWh',
      evidenceRefs: [],
      verificationStatus: 'nicht verifiziert',
    },
    datasetVersion: `DS-${REG_ASSESSMENT.productId}-R${rev}-${REG_ASSESSMENT.companyId}-v0.1`,
  };
}

export const DATASET_FULL = consolidate(integrationInput(false));
export const DATASET_GAPS = consolidate(integrationInput(true));
export const VIEWS_FULL = integrationViews(DATASET_FULL, REG_ASSESSMENT);
export const VIEWS_GAPS = integrationViews(DATASET_GAPS, REG_ASSESSMENT);

/** Datensatz zum Run: Solange Lieferungen offen sind (Szenario „Fehlende Daten“), fehlen sie auch hier. */
export function datasetFor(run: WorkflowDemoState): ConsolidatedDataset {
  return { ...(run.openGaps > 0 ? DATASET_GAPS : DATASET_FULL), runId: run.runId };
}

export function integrationViewsFor(run: WorkflowDemoState) {
  return run.openGaps > 0 ? VIEWS_GAPS : VIEWS_FULL;
}
