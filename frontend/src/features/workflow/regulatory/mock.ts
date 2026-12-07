import { DEMO_PRODUCT, NEW_PRODUCT } from '../fixtures';
import type { Scenario } from '../types';
import { assessRegulatory, type Assessment, type RegulatoryInput, type Rule } from './model';
import { todoViews, type TodoView } from './view';

/**
 * Mock-Provider der regulatorischen Analyse (Stufe 01). Ausschließlich
 * illustrative Beispieldaten – keine bestätigten Unternehmens- oder
 * Produktfakten und keine Live-Verbindung zu EUR-Lex. Rechtsbeispiele vor
 * externer Präsentation gegen den offiziellen Rechtsstand prüfen
 * (CELEX 32023R1542, 32025R1561). Später durch einen Backend-Adapter ersetzbar.
 *
 * Konsistentes Szenario (vorhandene Fixtures haben Vorrang): Produkt-ID
 * BAT-00200, Objekttyp "Battery Pack", Rev. 03, 75 kWh, NMC. Zielmarkt EU und
 * Inverkehrbringen sind jetzt bekannt; offen bleibt das Größen-/
 * Umsatzkriterium. Für die Unternehmensidentität gab es keinen Mock-Wert –
 * Name und ID sind bewusst synthetische Platzhalter.
 */

const PASS_FROM = '2027-02-18';

const RULES: Rule[] = [
  {
    id: 'R-PASS-EV',
    title: 'Batteriepass',
    legalRef: 'Art. 77 Abs. 1',
    actId: 'S-1542',
    version: 'v2.0',
    categories: ['ev'],
    placingOnly: true,
    applicableFrom: PASS_FROM,
    sourceIds: ['S-1542'],
    crossRefs: ['Art. 78', 'Anhang XIII', 'Anhang VI Teil A'],
    requirements: [
      { id: 'REQ-ID-01', category: 'Produktidentifikation', title: 'Eindeutige Kennung je Batterie', legalRef: 'Art. 77 Abs. 3', level: 'Instanz', access: 'öffentlich', field: 'battery.uniqueIdentifier' },
      { id: 'REQ-ID-02', category: 'Produktidentifikation', title: 'Allgemeine Batterieangaben (Hersteller, Kategorie, Herstellungsort und -datum, Masse, Kapazität)', legalRef: 'Anhang XIII Nr. 1 i. V. m. Anhang VI Teil A', level: 'Modell & Instanz', access: 'öffentlich', field: 'battery.generalInformation' },
      { id: 'REQ-MAT-01', category: 'Materialzusammensetzung', title: 'Chemie, gefährliche Stoffe, kritische Rohstoffe', legalRef: 'Anhang XIII Nr. 1', level: 'Modell', access: 'öffentlich', field: 'battery.materialComposition' },
      { id: 'REQ-MAT-02', category: 'Materialzusammensetzung', title: 'Detaillierte Zusammensetzung (Kathode, Anode, Elektrolyt)', legalRef: 'Anhang XIII Nr. 2', level: 'Modell', access: 'berechtigtes Interesse', field: 'battery.detailedComposition' },
      { id: 'REQ-CIRC-01', category: 'Kreislaufwirtschaft', title: 'Demontage, Ersatzteile und Sicherheitshinweise', legalRef: 'Anhang XIII Nr. 2', level: 'Modell', access: 'berechtigtes Interesse', field: 'battery.dismantlingInformation' },
      { id: 'REQ-CIRC-02', category: 'Kreislaufwirtschaft', title: 'Rücknahme und Bewirtschaftung von Altbatterien', legalRef: 'Anhang XIII Nr. 1', level: 'Modell', access: 'öffentlich', field: 'battery.endOfLifeInformation' },
      { id: 'REQ-CONF-01', category: 'Konformitätsinformationen', title: 'Prüfberichte als Konformitätsnachweis', legalRef: 'Anhang XIII Nr. 3', level: 'Modell', access: 'Behörden & Kommission', field: 'evidence.testReports' },
      { id: 'REQ-UPD-01', category: 'Aktualisierungspflichten', title: 'Status und dynamische Werte fortschreiben (z. B. umgenutzt, Abfall)', legalRef: 'Art. 77 i. V. m. Anhang XIII Nr. 4', level: 'Instanz', access: 'berechtigtes Interesse', field: 'battery.status' },
    ],
  },
  {
    id: 'R-PASS-DESIGN',
    title: 'Technische Gestaltung und Zugriffsrechte',
    legalRef: 'Art. 78',
    actId: 'S-1542',
    version: 'v2.0',
    categories: ['ev'],
    placingOnly: true,
    applicableFrom: PASS_FROM,
    sourceIds: ['S-1542'],
    crossRefs: ['Anhang XIII'],
    requirements: [
      { id: 'REQ-ACC-01', category: 'Zugriffsrechte', title: 'Zugriffsklassen umsetzen (öffentlich, berechtigtes Interesse, Behörden)', legalRef: 'Art. 78 i. V. m. Anhang XIII', level: 'Modell', access: 'intern (kein Passfeld)', field: 'Zugriffskonzept (Nachweis)' },
      { id: 'REQ-INT-01', category: 'Identifikatoren & Interoperabilität', title: 'Maschinenlesbar, interoperabel, auf offenen Standards', legalRef: 'Art. 78', level: 'Modell', access: 'intern (kein Passfeld)', field: 'Datenmodell und Schnittstelle (Nachweis)', openPoint: 'Technische Konkretisierung (Normen) fachlich festlegen' },
    ],
  },
  {
    id: 'R-QR',
    title: 'QR-Code mit Zugang zum Batteriepass',
    legalRef: 'Art. 13 Abs. 6, Art. 77 Abs. 3',
    actId: 'S-1542',
    version: 'v2.0',
    categories: ['ev'],
    placingOnly: true,
    applicableFrom: PASS_FROM,
    sourceIds: ['S-1542'],
    crossRefs: [],
    requirements: [
      { id: 'REQ-INT-02', category: 'Identifikatoren & Interoperabilität', title: 'QR-Code auf der Batterie, verknüpft mit der eindeutigen Kennung', legalRef: 'Art. 13 Abs. 6, Art. 77 Abs. 3', level: 'Instanz', access: 'öffentlich', field: 'dataCarrier.qrCode' },
    ],
  },
  {
    id: 'R-PERF',
    title: 'Leistungs- und Haltbarkeitsparameter',
    legalRef: 'Art. 10',
    actId: 'S-1542',
    version: 'v2.0',
    categories: ['ev', 'lmt', 'industrial'],
    placingOnly: true,
    applicableFrom: '2024-08-18',
    sourceIds: ['S-1542'],
    crossRefs: ['Anhang IV'],
    requirements: [
      { id: 'REQ-PERF-01', category: 'Leistung & Haltbarkeit', title: 'Nennkapazität, Spannungen, Leistungsfähigkeit, erwartete Lebensdauer', legalRef: 'Art. 10 i. V. m. Anhang IV; Anhang XIII Nr. 1', level: 'Modell', access: 'öffentlich', field: 'battery.performance' },
    ],
  },
  {
    id: 'R-SOH',
    title: 'Gesundheitszustand im Batteriemanagementsystem',
    legalRef: 'Art. 14',
    actId: 'S-1542',
    version: 'v2.0',
    categories: ['ev', 'lmt', 'industrial'],
    placingOnly: true,
    applicableFrom: '2024-08-18',
    sourceIds: ['S-1542'],
    crossRefs: ['Anhang VII'],
    requirements: [
      { id: 'REQ-PERF-02', category: 'Leistung & Haltbarkeit', title: 'Gesundheitszustand (SoH) je Batterie bereitstellen', legalRef: 'Art. 14; Anhang XIII Nr. 4', level: 'Instanz', access: 'berechtigtes Interesse', field: 'battery.stateOfHealth' },
    ],
  },
  {
    id: 'R-CF',
    title: 'CO₂-Fußabdruck-Erklärung',
    legalRef: 'Art. 7',
    actId: 'S-1542',
    version: 'v2.0',
    categories: ['ev'],
    placingOnly: true,
    pendingOn: 'S-DA-CF',
    sourceIds: ['S-1542', 'S-DA-CF'],
    crossRefs: ['Anhang II'],
    requirements: [
      { id: 'REQ-CF-01', category: 'CO₂-Fußabdruck', title: 'CO₂-Fußabdruck je funktioneller Einheit, Leistungsklasse und Erklärung', legalRef: 'Art. 7; Anhang XIII Nr. 1', level: 'Modell', access: 'öffentlich', field: 'battery.carbonFootprint', openPoint: 'Berechnungsmethode erst mit dem delegierten Rechtsakt verbindlich' },
    ],
  },
  {
    id: 'R-RC',
    title: 'Rezyklatanteil – Dokumentation',
    legalRef: 'Art. 8 Abs. 1',
    actId: 'S-1542',
    version: 'v2.0',
    categories: ['ev', 'industrial'],
    placingOnly: true,
    applicableFrom: '2028-08-18',
    sourceIds: ['S-1542'],
    crossRefs: [],
    requirements: [
      { id: 'REQ-CIRC-03', category: 'Kreislaufwirtschaft', title: 'Rezyklatanteile (Kobalt, Blei, Lithium, Nickel)', legalRef: 'Art. 8; Anhang XIII Nr. 1', level: 'Modell', access: 'öffentlich', field: 'battery.recycledContent', openPoint: 'Berechnungsmethodik (delegierter Rechtsakt) beobachten' },
    ],
  },
  {
    id: 'R-DD',
    title: 'Sorgfaltspflichten in der Lieferkette',
    legalRef: 'Art. 48 i. V. m. Art. 47',
    actId: 'S-1542',
    version: 'v2.1',
    categories: ['ev', 'lmt', 'industrial', 'portable', 'sli'],
    placingOnly: true,
    applicableFrom: '2027-08-18',
    needsDueDiligenceSize: true,
    sourceIds: ['S-1542', 'S-1561'],
    crossRefs: ['Art. 52'],
    requirements: [
      { id: 'REQ-DD-01', category: 'Sorgfaltspflichten', title: 'Strategie zur Erfüllung der Sorgfaltspflichten', legalRef: 'Art. 48', level: 'Unternehmen', access: 'intern (kein Passfeld)', field: 'Sorgfaltspflichtenkonzept (Nachweis)' },
      { id: 'REQ-DD-02', category: 'Sorgfaltspflichten', title: 'Angaben zur verantwortungsvollen Beschaffung im Pass', legalRef: 'Anhang XIII Nr. 1 i. V. m. Art. 52', level: 'Modell', access: 'öffentlich', field: 'battery.dueDiligenceReport' },
    ],
  },
  {
    id: 'R-PASS-IND',
    title: 'Batteriepass für Industriebatterien > 2 kWh',
    legalRef: 'Art. 77 Abs. 1',
    actId: 'S-1542',
    version: 'v2.0',
    categories: ['industrial'],
    placingOnly: true,
    applicableFrom: PASS_FROM,
    sourceIds: ['S-1542'],
    crossRefs: [],
    scopeNote: 'Die Grenze > 2 kWh gilt nur für Industriebatterien, nicht für Elektrofahrzeugbatterien.',
    requirements: [
      { id: 'REQ-IND-01', category: 'Produktidentifikation', title: 'Batteriepass für Industriebatterie > 2 kWh', legalRef: 'Art. 77 Abs. 1', level: 'Modell & Instanz', access: 'öffentlich', field: 'battery.passport (Industrie)' },
    ],
  },
  {
    id: 'R-PASS-LMT',
    title: 'Batteriepass für LV-Batterien',
    legalRef: 'Art. 77 Abs. 1',
    actId: 'S-1542',
    version: 'v2.0',
    categories: ['lmt'],
    placingOnly: true,
    applicableFrom: PASS_FROM,
    sourceIds: ['S-1542'],
    crossRefs: [],
    requirements: [
      { id: 'REQ-LMT-01', category: 'Produktidentifikation', title: 'Batteriepass für LV-Batterie', legalRef: 'Art. 77 Abs. 1', level: 'Modell & Instanz', access: 'öffentlich', field: 'battery.passport (LV)' },
    ],
  },
  {
    id: 'R-REMOV',
    title: 'Entfernbarkeit und Austauschbarkeit',
    legalRef: 'Art. 11',
    actId: 'S-1542',
    version: 'v2.0',
    categories: ['portable', 'lmt'],
    placingOnly: false,
    applicableFrom: PASS_FROM,
    sourceIds: ['S-1542'],
    crossRefs: [],
    requirements: [
      { id: 'REQ-REM-01', category: 'Kreislaufwirtschaft', title: 'Vom Endnutzer entfernbar und austauschbar', legalRef: 'Art. 11', level: 'Modell', access: 'intern (kein Passfeld)', field: 'Produktdesign (Nachweis)' },
    ],
  },
];

export const REG_INPUT: RegulatoryInput = {
  product: {
    productId: DEMO_PRODUCT.id,
    name: DEMO_PRODUCT.name,
    revision: DEMO_PRODUCT.revision,
    objectType: DEMO_PRODUCT.type,
    pdmClass: 'Traktionsbatterie',
    sourceSystem: 'PDM',
    dataAsOf: '2026-11-28',
    intendedUse: 'road-traction',
    intendedUseLabel: 'Fahrzeugantrieb (Straßenfahrzeug)',
    capacityKWh: Number.parseFloat(DEMO_PRODUCT.capacity),
    chemistry: `Lithium-Ionen (${DEMO_PRODUCT.chemistry})`,
    condition: 'Neuprodukt',
    lifecycle: 'vor Inverkehrbringen',
    plannedPlacementDate: '2027-03-01',
  },
  company: {
    companyId: 'ORG-0001',
    name: 'Muster Batterietechnik GmbH',
    businessDescription: 'OEM',
    legalEntity: 'GmbH mit Sitz in der EU',
    activityLabel: 'Herstellung und erstmalige Bereitstellung in der EU',
    manufactures: true,
    placesOnMarketFirst: true,
    targetMarkets: ['EU'],
    roleConfirmed: true,
    // dueDiligenceSize bewusst nicht gesetzt: im Mock nicht erhoben.
  },
  market: 'EU',
  assessmentDate: '2026-12-01',
  ruleSetVersion: 'v2.1',
  catalogVersion: 'v1.2',
  sources: [
    { id: 'S-1542', title: 'Verordnung (EU) 2023/1542 (Batterien)', short: '(EU) 2023/1542', celex: '32023R1542', kind: 'basic', legalStatus: 'in_force', version: 'ABl. L 191 vom 28.07.2023', fetch: 'ok', binding: true, origin: 'EUR-Lex' },
    { id: 'S-1542-CONS', title: 'Konsolidierte Fassung (EU) 2023/1542', short: 'konsolidierte Fassung', kind: 'consolidated', legalStatus: 'published', version: 'Stand inkl. (EU) 2025/1561', fetch: 'ok', binding: false, origin: 'EUR-Lex' },
    { id: 'S-1561', title: 'Verordnung (EU) 2025/1561 (Sorgfaltspflichten)', short: '(EU) 2025/1561', celex: '32025R1561', kind: 'amending', legalStatus: 'in_force', version: 'ABl. 2025', fetch: 'ok', binding: true, origin: 'EUR-Lex' },
    { id: 'S-DA-CF', title: 'Delegierter Rechtsakt CO₂-Fußabdruck (Art. 7)', short: 'Delegierter Rechtsakt Art. 7', kind: 'delegated', legalStatus: 'draft', version: 'Entwurfsstand', fetch: 'ok', binding: false, origin: 'Quellenregister' },
    { id: 'S-CORR', title: 'Berichtigungen zu (EU) 2023/1542', short: 'Berichtigungen', kind: 'corrigendum', legalStatus: 'published', version: 'ohne Auswirkung im Prüfumfang', fetch: 'ok', binding: true, origin: 'EU-Amtsblatt' },
    { id: 'S-DKE', title: 'DIN DKE SPEC 99100 (Datenattribute Batteriepass)', short: 'DIN DKE SPEC 99100', kind: 'standard', legalStatus: 'published', version: 'Referenz', fetch: 'ok', binding: false, origin: 'Normenregister' },
  ],
  expectedSourceIds: ['S-1542', 'S-1542-CONS', 'S-1561', 'S-DA-CF', 'S-CORR', 'S-DKE'],
  rules: RULES,
  changes: [
    {
      id: 'CHG-1561-48',
      sourceId: 'S-1561',
      ruleId: 'R-DD',
      kind: 'deadline',
      ref: 'Art. 48',
      subject: 'Sorgfaltspflichten – Anwendungsbeginn',
      before: '18.08.2025',
      after: '18.08.2027',
      ruleVersionBefore: 'v2.0',
      ruleVersionAfter: 'v2.1',
      approved: true,
    },
  ],
};

/** Bewertung des Demo-Szenarios; bei anderem Kontext neu mit `assessRegulatory` berechnen. */
export const REG_ASSESSMENT = assessRegulatory(REG_INPUT);

/** Befunde und Kurzfassung je To-do (R01–R09) aus derselben Bewertung. */
export const REG_TODO_VIEWS = todoViews(REG_ASSESSMENT);

/**
 * Folgeprodukt Battery X-300 (Szenario „Neuen Produktpass anlegen“): dasselbe Unternehmen,
 * dieselben Rechtsquellen und Regeln – neu bewertet für Produkt, Chemie und Inverkehrbringen.
 */
export const REG_INPUT_NEW: RegulatoryInput = {
  ...REG_INPUT,
  product: {
    ...REG_INPUT.product,
    productId: NEW_PRODUCT.id,
    name: NEW_PRODUCT.name,
    revision: NEW_PRODUCT.revision,
    objectType: NEW_PRODUCT.type,
    dataAsOf: '2026-12-05',
    capacityKWh: Number.parseFloat(NEW_PRODUCT.capacity),
    chemistry: `Lithium-Eisenphosphat (${NEW_PRODUCT.chemistry})`,
    plannedPlacementDate: '2027-06-01',
  },
  assessmentDate: '2026-12-07',
};

export const REG_ASSESSMENT_NEW = assessRegulatory(REG_INPUT_NEW);
const REG_TODO_VIEWS_NEW = todoViews(REG_ASSESSMENT_NEW);

/** Bewertung zum Szenario des Runs (X-300 nur in „Neuen Produktpass anlegen“). */
export const assessmentFor = (scenario: Scenario): Assessment => (scenario === 'newPassport' ? REG_ASSESSMENT_NEW : REG_ASSESSMENT);

export const regTodoViewsFor = (scenario: Scenario): Record<string, TodoView> =>
  scenario === 'newPassport' ? REG_TODO_VIEWS_NEW : REG_TODO_VIEWS;
