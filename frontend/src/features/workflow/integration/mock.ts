import { DEMO_PRODUCT, NEW_PRODUCT } from '../fixtures';
import { REG_ASSESSMENT, REG_ASSESSMENT_NEW, REG_INPUT } from '../regulatory/mock';
import type { Assessment } from '../regulatory/model';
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
 * sie sind bewusst synthetische Platzhalter (z. B. HSG-0001). Lieferant S-14 (Zellen)
 * und S-07 (Gehäuse) stammen aus den Stufen 03/05, der Massenkonflikt 40/42 kg
 * aus Stufe 05.
 *
 * Folgeprodukt Battery X-300 (Szenario „Neuen Produktpass anlegen“): dieselben Quellen,
 * Datenanforderungen und Mappings (DPP-Readiness), eigene Rohdaten. Neuer Zelllieferant S-21
 * liefert erst auf Nachforderung (Stufe 03); Sicherheitshinweise erfasst der Mensch manuell.
 */

const PLANT_ID = 'PLANT-01';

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
  manual: '2026-12-07',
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

const company = REG_INPUT.company.name;

/** Produktspezifische Eingaben; Quellen, Anforderungen und Mappings bleiben gleich (Readiness). */
interface ProductSetup {
  product: { id: string; revision: string };
  assessment: Assessment;
  records: RawRecord[];
  idMappings: IdMapping[];
  pcfInputs: IntegrationInput['pcf']['inputs'];
}

/* --- Battery X-200 ------------------------------------------------------- */

const REV = DEMO_PRODUCT.revision;
const X200 = `${DEMO_PRODUCT.id} ${REV}`;

/** Rohdatensätze je Adapter in Ladereihenfolge (PDM, ERP, SCM, Excel). */
const RECORDS: RawRecord[] = [
  rec('pdm', X200, 'manufacturer', company, undefined, REV),
  rec('pdm', X200, 'mass', Number.parseFloat(DEMO_PRODUCT.mass), 'kg', REV),
  rec('pdm', 'HSG-0001 (Gehäuse)', 'housingMass', 40, 'kg', REV),
  rec('pdm', X200, 'capacity', Number.parseFloat(DEMO_PRODUCT.capacity), 'kWh', REV),
  rec('pdm', X200, 'chemistry', DEMO_PRODUCT.chemistry, undefined, REV),
  rec('pdm', X200, 'nominalVoltage', 400, 'V', REV),
  rec('pdm', X200, 'cycleTarget', 4000, 'Zyklen', REV),
  rec('pdm', X200, 'temperatureRange', '−20 … 55 °C', undefined, REV),
  rec('pdm', 'DOC-0417 (Demontage)', 'dismantlingDoc', 'Demontageanleitung DOC-0417 (Referenz)', undefined, REV),
  rec('pdm', 'Stückliste Rev. 03', 'bomSpareParts', 'Ersatzteilpositionen aus Stückliste (Batterie, Module, Zellen)', undefined, REV),

  rec('erp', 'ART-0200', 'manufacturer', company),
  rec('erp', 'ART-0200', 'netWeight', 480000, 'g'),
  rec('erp', 'ART-0200', 'plant', PLANT_ID),
  rec('erp', 'ART-0200', 'serialNumberRange', 'Nummernkreis BX200-…'),
  rec('erp', 'FA-0815 (Fertigungsauftrag)', 'productionOrder', 'je Batterie aus Fertigungsauftrag FA-0815'),
  rec('erp', 'FA-0815 (Fertigungsauftrag)', 'lifecycleStatus', 'original (neu)'),

  rec('scm', 'S-07-HSG (Lieferant S-07)', 'housingMass', 42, 'kg'),
  rec('scm', 'S-14-CELL (Supplier S-14)', 'criticalRawMaterials', 'Kobalt, Lithium, Nickel, Graphit (Lieferantenerklärung)'),
  rec('scm', 'S-14-CELL (Supplier S-14)', 'chemistryEvidence', 'Zellchemie-Nachweis Supplier S-14 (Referenz)'),
  rec('scm', 'S-14-CELL (Supplier S-14)', 'cellCycleLife', 3500, 'Zyklen'),

  rec('excel', 'Ergaenzungen.xlsx · Zeile 4', 'eolInformation', 'Rücknahme- und Recyclinghinweise (Referenz)'),
  rec('excel', 'Ergaenzungen.xlsx · Zeile 7', 'testReportRefs', 'PB-0003, PB-0005'),
  rec('excel', 'Ergaenzungen.xlsx · Zeile 9', 'recycledNickelShare', 8, '%'),
];

const WERK = { label: 'Werk', values: [{ sourceId: 'erp' as const, id: PLANT_ID }, { sourceId: 'excel' as const, id: 'Blatt Werk_Energie · Werk 01' }] };
const ENERGY_GAP = { label: 'Werkbezogener Energieverbrauch 2026', sourceId: 'excel' as const, status: 'missing' as const, detail: 'Import enthält nur Januar bis Juni 2026', responsible: 'Produktion / Energiemanagement' };
const FACTORS = { label: 'Emissionsfaktoren Hintergrundprozesse', sourceId: 'lca' as const, status: 'available' as const, detail: 'LCI-Datenbank, Lizenz separat prüfen' };

const SETUP_X200: ProductSetup = {
  product: DEMO_PRODUCT,
  assessment: REG_ASSESSMENT,
  records: RECORDS,
  idMappings: [
    { label: 'Produkt / Artikel', values: [{ sourceId: 'pdm', id: X200 }, { sourceId: 'erp', id: 'ART-0200' }] },
    { label: 'Zelle', values: [{ sourceId: 'pdm', id: 'CELL-0001' }, { sourceId: 'scm', id: 'S-14-CELL' }] },
    { label: 'Gehäuse', values: [{ sourceId: 'pdm', id: 'HSG-0001' }, { sourceId: 'scm', id: 'S-07-HSG' }] },
    WERK,
  ],
  pcfInputs: [
    { label: 'Stückliste mit Massen', sourceId: 'pdm', status: 'available', detail: 'Batterie → Module → Zellen, Rev. 03' },
    { label: 'Materialverbrauch je Fertigungsauftrag', sourceId: 'erp', status: 'available', detail: 'FA-0815' },
    { label: 'Lieferanten-PCF Zellen', sourceId: 'scm', status: 'available', detail: 'Systemgrenze, Einheit, Zeitraum und Version geprüft; Doppelzählung der Zellfertigung ausgeschlossen' },
    ENERGY_GAP,
    FACTORS,
  ],
};

/* --- Battery X-300 (Neuen Produktpass anlegen) ---------------------------- */

const REV_NEW = NEW_PRODUCT.revision;
const X300 = `${NEW_PRODUCT.id} ${REV_NEW}`;
const CELL_S21 = 'S-21-CELL (Supplier S-21)';

/** Zielattribute, die der neue Zelllieferant S-21 erst auf Nachforderung liefert (Stufe 03). */
export const SUPPLIER_GAPS = ['evidence.cellChemistry', 'battery.criticalRawMaterials'] as const;

/** Wert ohne führendes System: erfasst der Mensch in Stufe 02 (Battery X-300). */
export const MANUAL_ATTRIBUTE = 'battery.safetyInstructions';

const RECORDS_NEW: RawRecord[] = [
  rec('pdm', X300, 'manufacturer', company, undefined, REV_NEW),
  rec('pdm', X300, 'mass', Number.parseFloat(NEW_PRODUCT.mass), 'kg', REV_NEW),
  rec('pdm', 'HSG-0300 (Gehäuse)', 'housingMass', 36, 'kg', REV_NEW),
  rec('pdm', X300, 'capacity', Number.parseFloat(NEW_PRODUCT.capacity), 'kWh', REV_NEW),
  rec('pdm', X300, 'chemistry', NEW_PRODUCT.chemistry, undefined, REV_NEW),
  rec('pdm', X300, 'nominalVoltage', 384, 'V', REV_NEW),
  rec('pdm', X300, 'cycleTarget', 6000, 'Zyklen', REV_NEW),
  rec('pdm', X300, 'temperatureRange', '−20 … 55 °C', undefined, REV_NEW),
  rec('pdm', 'DOC-0532 (Demontage)', 'dismantlingDoc', 'Demontageanleitung DOC-0532 (Referenz)', undefined, REV_NEW),
  rec('pdm', 'Stückliste Rev. 01', 'bomSpareParts', 'Ersatzteilpositionen aus Stückliste (Batterie, Module, Zellen)', undefined, REV_NEW),

  rec('erp', 'ART-0300', 'manufacturer', company),
  rec('erp', 'ART-0300', 'netWeight', 395000, 'g'),
  rec('erp', 'ART-0300', 'plant', PLANT_ID),
  rec('erp', 'ART-0300', 'serialNumberRange', 'Nummernkreis BX300-…'),
  rec('erp', 'FA-0921 (Fertigungsauftrag)', 'productionOrder', 'je Batterie aus Fertigungsauftrag FA-0921'),
  rec('erp', 'FA-0921 (Fertigungsauftrag)', 'lifecycleStatus', 'original (neu)'),

  rec('scm', 'S-07-HSG-300 (Lieferant S-07)', 'housingMass', 36, 'kg'),
  rec('scm', CELL_S21, 'criticalRawMaterials', 'Lithium, Graphit, Phosphor (Lieferantenerklärung)'),
  rec('scm', CELL_S21, 'chemistryEvidence', 'Zellchemie-Nachweis Supplier S-21 (Referenz)'),
  rec('scm', CELL_S21, 'cellCycleLife', 6000, 'Zyklen'),

  rec('excel', 'Ergaenzungen.xlsx · Zeile 12', 'eolInformation', 'Rücknahme- und Recyclinghinweise (Referenz)'),
  rec('excel', 'Ergaenzungen.xlsx · Zeile 13', 'testReportRefs', 'PB-0011, PB-0012'),
  rec('excel', 'Ergaenzungen.xlsx · Zeile 14', 'recycledNickelShare', 'entfällt – LFP-Zellen enthalten kein Nickel'),
];

const SETUP_X300: ProductSetup = {
  product: NEW_PRODUCT,
  assessment: REG_ASSESSMENT_NEW,
  records: RECORDS_NEW,
  idMappings: [
    { label: 'Produkt / Artikel', values: [{ sourceId: 'pdm', id: X300 }, { sourceId: 'erp', id: 'ART-0300' }] },
    { label: 'Zelle', values: [{ sourceId: 'pdm', id: 'CELL-0300' }, { sourceId: 'scm', id: 'S-21-CELL' }] },
    { label: 'Gehäuse', values: [{ sourceId: 'pdm', id: 'HSG-0300' }, { sourceId: 'scm', id: 'S-07-HSG-300' }] },
    WERK,
  ],
  pcfInputs: [
    { label: 'Stückliste mit Massen', sourceId: 'pdm', status: 'available', detail: 'Batterie → Module → Zellen, Rev. 01' },
    { label: 'Materialverbrauch je Fertigungsauftrag', sourceId: 'erp', status: 'available', detail: 'FA-0921' },
    { label: 'Lieferanten-PCF Zellen', sourceId: 'scm', status: 'available', detail: 'Supplier S-21 · Systemgrenze, Einheit, Zeitraum und Version geprüft; Doppelzählung der Zellfertigung ausgeschlossen' },
    ENERGY_GAP,
    FACTORS,
  ],
};

const fromS21 = (r: RawRecord) => r.objectId.startsWith('S-21');

/** Antwort des neuen Zelllieferanten S-21 (Rohdaten) mit Zielattribut laut Mapping. */
export const SUPPLIER_RESPONSE = RECORDS_NEW.filter(fromS21).map((record) => ({
  record,
  target: MAPPINGS.find((m) => m.sourceId === record.sourceId && m.sourceField === record.field)?.targetAttribute ?? record.field,
}));

/** Manuelle Erfassung im DPP-Cockpit – nur für Werte ohne führendes System, mit Protokoll. */
const MANUAL_SOURCE: SourceSystem = {
  id: 'manual',
  label: 'Manuelle Erfassung',
  system: 'DPP-Cockpit (Eingabe)',
  adapter: 'Formulareingabe mit Protokoll',
  availability: 'available',
  readAccess: true,
  schema: 'Einzelwerte ohne führendes System',
  owner: 'Produktverantwortung',
};

const MANUAL_MAPPING: SourceMapping[] = DATA_REQUIREMENTS.filter((r) => r.targetAttribute === MANUAL_ATTRIBUTE).map((r) => ({
  requirementId: r.id,
  sourceId: 'manual',
  sourceField: 'safetyInstructions',
  targetAttribute: r.targetAttribute,
  owner: r.owner,
  acquisitionMode: 'direct',
  joinKey: 'Produkt-ID',
  granularity: r.granularity,
}));

function inputFor(setup: ProductSetup, records: RawRecord[], extra?: { sources: SourceSystem[]; mappings: SourceMapping[] }): IntegrationInput {
  const { assessment, product } = setup;
  const rev = product.revision.replace(/\D/g, '');
  return {
    assessment,
    plantId: PLANT_ID,
    sources: [...SOURCES, ...(extra?.sources ?? [])],
    dataRequirements: DATA_REQUIREMENTS,
    mappings: [...MAPPINGS, ...(extra?.mappings ?? [])],
    records,
    idMappings: setup.idMappings,
    pcf: {
      modelId: `${product.id} ${product.revision}`,
      plantId: PLANT_ID,
      methodVersion: 'Art. 7 und Anhang II (EU) 2023/1542 – delegierter Rechtsakt im Entwurf (Stufe 01)',
      systemBoundary: 'Lebenszyklusphasen nach Anhang II (vor produktiver Nutzung prüfen)',
      functionalUnit: '1 kWh über die Lebensdauer bereitgestellte Energie (laut Anhang II, prüfen)',
      referencePeriod: '2026',
      inputs: setup.pcfInputs,
      resultValue: null,
      resultUnit: 'kg CO₂e/kWh',
      evidenceRefs: [],
      verificationStatus: 'nicht verifiziert',
    },
    datasetVersion: `DS-${assessment.productId}-R${rev}-${assessment.companyId}-v0.1`,
  };
}

/** Eingabe der Datenintegration für die Battery X-200. */
export function integrationInput(): IntegrationInput {
  return inputFor(SETUP_X200, RECORDS);
}

/**
 * Eingabe für die Battery X-300: Solange die Nachforderung offen ist, fehlen die Lieferungen
 * von S-21; manuelle Werte kommen aus dem Run (Eingabe des Menschen in Stufe 02).
 */
export function integrationInputNew(supplierDelivered: boolean, manual: Record<string, string> = {}): IntegrationInput {
  const records = supplierDelivered ? RECORDS_NEW : RECORDS_NEW.filter((r) => !fromS21(r));
  const value = manual[MANUAL_ATTRIBUTE]?.trim();
  const manualRecords = value ? [rec('manual', `${X300} · Eingabe Produktverantwortung`, 'safetyInstructions', value, undefined, REV_NEW)] : [];
  return inputFor(SETUP_X300, [...records, ...manualRecords], { sources: [MANUAL_SOURCE], mappings: MANUAL_MAPPING });
}

export const DATASET_FULL = consolidate(integrationInput());
export const VIEWS_FULL = integrationViews(DATASET_FULL, REG_ASSESSMENT);

/** Datensätze der X-300 je Eingabestand; klein gehalten, weil nur wenige Kombinationen vorkommen. */
const NEW_CACHE = new Map<string, { dataset: ConsolidatedDataset; views: ReturnType<typeof integrationViews> }>();

function newPassportData(run: WorkflowDemoState) {
  const delivered = run.openGaps === 0;
  const key = `${delivered}|${run.input.manual[MANUAL_ATTRIBUTE] ?? ''}`;
  let hit = NEW_CACHE.get(key);
  if (!hit) {
    if (NEW_CACHE.size > 20) NEW_CACHE.clear();
    const dataset = consolidate(integrationInputNew(delivered, run.input.manual));
    hit = { dataset, views: integrationViews(dataset, REG_ASSESSMENT_NEW) };
    NEW_CACHE.set(key, hit);
  }
  return hit;
}

/** Datensatz zum Run: X-200 bzw. – im Szenario „Neuen Produktpass anlegen“ – X-300 mit dem Stand der Nachforderung. */
export function datasetFor(run: WorkflowDemoState): ConsolidatedDataset {
  return { ...(run.scenario === 'newPassport' ? newPassportData(run).dataset : DATASET_FULL), runId: run.runId };
}

export function integrationViewsFor(run: WorkflowDemoState) {
  return run.scenario === 'newPassport' ? newPassportData(run).views : VIEWS_FULL;
}
