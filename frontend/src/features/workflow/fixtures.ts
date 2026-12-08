import { INTEGRATION_TODOS } from './integration/todos';
import { REG_TODOS } from './regulatory/todos';
import type { AgentTask, Scenario, StageId, StepDetail, StepWorkspace, UserTaskId, Worker, WorkflowDemoState } from './types';

/**
 * Zentraler Demo-Datensatz (Mock). Alle Zahlen sind illustrative Beispielwerte
 * für die Battery X-200 und werden ausschließlich hier gepflegt (Spec §6.4).
 * Keine echte Seriennummer, Registry-ID oder Lieferantenidentität.
 */
export const DEMO_PRODUCT = {
  id: 'BAT-00200',
  name: 'Battery X-200',
  group: 'Batterie (EV)',
  type: 'Battery Pack',
  revision: 'Rev. 03',
  capacity: '75 kWh',
  mass: '480 kg',
  chemistry: 'NMC',
  image: '/images/oem/pack.webp',
} as const;

/**
 * Folgeprodukt desselben Unternehmens für das Szenario „Neuen Produktpass anlegen“:
 * Die DPP-Readiness (Katalog, Anbindungen, Bereitstellung) stammt aus dem Durchlauf der X-200.
 * Beispielwerte, gepflegt nur hier.
 */
export const NEW_PRODUCT = {
  id: 'BAT-00300',
  name: 'Battery X-300',
  group: 'Batterie (EV)',
  type: 'Battery Pack',
  revision: 'Rev. 01',
  capacity: '60 kWh',
  mass: '395 kg',
  chemistry: 'LFP',
  image: '/images/oem/pack.webp',
} as const;

export type DemoProduct = typeof DEMO_PRODUCT | typeof NEW_PRODUCT;

/** Produkt im angebundenen PDM (Auswahl in Schritt 00 des Szenarios „Neuen Produktpass anlegen“). */
export interface PdmProduct {
  id: string;
  name: string;
  type: string;
  revision: string;
  chemistry: string;
  capacity: string;
  /** Freigabe der Revision im PDM (ISO-Datum); fehlt, solange sie in Konstruktion ist. */
  releasedAt?: string;
  lifecycle: 'released' | 'inWork';
  passport: 'none' | 'published';
  productClass: string;
  bomStatus: string;
  /** Erste Einzelbatterie aus ERP/MES (Seriennummer), falls bereits erzeugt. */
  instanceId?: string;
  /** Stand der Daten im PDM (ISO-Datum). */
  syncedAt: string;
}

/**
 * Produkte im PDM (CONTACT). Wählbar ist eine freigegebene Revision ohne Produktpass – im
 * Szenario die Battery X-300. Beispieldaten; die X-150 dient nur als nicht wählbarer Gegenfall.
 */
export const PDM_PRODUCTS: readonly PdmProduct[] = [
  {
    ...pick(NEW_PRODUCT),
    releasedAt: '2026-12-05',
    lifecycle: 'released',
    passport: 'none',
    productClass: 'Traktionsbatterie (EV)',
    bomStatus: 'Engineering-BOM freigegeben · As-built aus MES',
    instanceId: 'X300-P-0001',
    syncedAt: '2026-12-07',
  },
  {
    ...pick(DEMO_PRODUCT),
    releasedAt: '2026-11-20',
    lifecycle: 'released',
    passport: 'published',
    productClass: 'Traktionsbatterie (EV)',
    bomStatus: 'freigegeben',
    syncedAt: '2026-12-07',
  },
  {
    id: 'BAT-00150',
    name: 'Battery X-150',
    type: 'Battery Pack',
    revision: 'Rev. 02',
    chemistry: 'LFP',
    capacity: '45 kWh',
    lifecycle: 'inWork',
    passport: 'none',
    productClass: 'Traktionsbatterie (EV)',
    bomStatus: 'in Konstruktion',
    syncedAt: '2026-12-07',
  },
];

function pick(p: DemoProduct) {
  return { id: p.id, name: p.name, type: p.type, revision: p.revision, chemistry: p.chemistry, capacity: p.capacity };
}

/** Wählbar: freigegeben und noch ohne Produktpass. */
export const pdmSelectable = (p: PdmProduct) => p.lifecycle === 'released' && p.passport === 'none';
export const pdmProductById = (id: string | undefined) => PDM_PRODUCTS.find((p) => p.id === id);

/** Produkt des Szenarios: „Neuen Produktpass anlegen“ arbeitet mit der X-300, alle anderen mit der X-200. */
export const productFor = (scenario: Scenario): DemoProduct => (scenario === 'newPassport' ? NEW_PRODUCT : DEMO_PRODUCT);

/**
 * Mittelpanel-Inhalt je Stage: links Agenten/Services, rechts die Daten, die sie
 * nutzen, darunter "Was das System gerade tut" in Ausführungsreihenfolge.
 * Texte nach den Referenzbildern 01/02/04/07; `agent` → workers[].id,
 * `sources` → data[].id.
 */
export const STEP_DETAIL: Record<StageId, StepDetail> = {
  start: {
    title: 'DPP-Pflicht prüfen',
    icon: 'bolt',
    headTone: 'active',
    hubTitle: 'Workflowmanagement',
    hubSublabel: 'Neues Produkt · Marktfreigabe',
    hubIcon: 'bolt',
    workersLabel: 'Auslöser',
    dataLabel: 'Produktkontext',
    workers: [{ id: 'trigger', label: 'Workflow-Trigger', sublabel: 'Marktfreigabe gemeldet', kind: 'service' }],
    data: [{ id: 'pdm', label: 'Produktanlage', sublabel: 'PDM · Battery X-200', icon: 'database' }],
    tasks: [
      { agent: 'trigger', text: 'Neues Produkt registrieren:', bold: 'Battery X-200', sources: ['pdm'], tag: 'PDM', tagTone: 'info' },
      { agent: 'trigger', text: 'DPP-Prozessinstanz starten', tag: 'Workflow', tagTone: 'neutral' },
    ],
  },
  binding: {
    // Nur im Szenario „Neuen Produktpass anlegen“ (02 Select Product); die Aufgabe des Menschen ergänzt NEW_DETAIL.
    title: '02 Produkt wählen',
    icon: 'box',
    headTone: 'active',
    hubTitle: 'Produktbindung',
    hubSublabel: 'PDM · Identität · Dublettenprüfung',
    hubIcon: 'database',
    workersLabel: 'Services & Mensch',
    dataLabel: 'Bestand',
    workers: [
      { id: 'pdm', label: 'PDM-Konnektor', sublabel: 'CONTACT · angebunden', kind: 'service' },
      { id: 'trigger', label: 'Workflow-Trigger', sublabel: 'Prozessinstanz', kind: 'service' },
    ],
    data: [
      { id: 'pdmdata', label: 'Produkte', sublabel: 'PDM · Revisionen & Freigaben', icon: 'database' },
      { id: 'readiness', label: 'DPP-Readiness', sublabel: 'Katalog · Anbindungen · Bereitstellung', icon: 'check' },
    ],
    tasks: [
      { id: 'P02', agent: 'pdm', text: 'Produkte ohne Produktpass aus dem PDM abrufen', sources: ['pdmdata'], tag: 'PDM', tagTone: 'info' },
      { id: 'P03', agent: 'pdm', text: 'Produktbindung, Identitäten und Dubletten prüfen', sources: ['pdmdata'], tag: 'PDM', tagTone: 'info' },
      { id: 'P04', agent: 'trigger', text: 'Vorhandene DPP-Readiness übernehmen und Prozessinstanz starten', sources: ['readiness'], tag: 'Workflow', tagTone: 'ok' },
    ],
  },
  '01': {
    title: 'Policy Automation – Anforderungen bestimmen',
    icon: 'atom',
    headTone: 'warn',
    hubTitle: 'Policy Automation',
    hubSublabel: 'Regeln · Prüfung · Ableitung',
    hubIcon: 'paragraph',
    workersLabel: 'Kontextanalyse',
    dataLabel: 'Informationsquellen',
    workers: [
      { id: 'regulatory', label: 'Regulatory Agent', sublabel: 'Rechtsanforderungen prüfen', kind: 'agent', tone: 'violet' },
      { id: 'product', label: 'Product Agent', sublabel: 'Produkt klassifizieren', kind: 'agent', tone: 'blue' },
      { id: 'company', label: 'Company Agent', sublabel: 'Rolle & Verantwortung bewerten', kind: 'agent', tone: 'green' },
    ],
    data: [
      { id: 'pdm', label: 'Produktstammblatt', sublabel: 'PDM · Battery X-200', icon: 'database' },
      { id: 'company', label: 'Unternehmensprofil', sublabel: 'Rolle · Märkte · Organisation', icon: 'factory' },
      { id: 'law', label: 'Rechtsquellen', sublabel: 'EUR-Lex · Amtsblatt', icon: 'scale' },
      { id: 'rules', label: 'Regelbasis Batteriepass', sublabel: 'Policy & Rule Engine', icon: 'command', badge: 'v2.1' },
    ],
    tasks: REG_TODOS,
    hubFooter: [
      { label: 'Zugriff', icon: 'shield' },
      { label: 'Prüfung', icon: 'search' },
      { label: 'Protokoll', icon: 'doc' },
      { label: 'Regelwerk', icon: 'command' },
    ],
  },
  '02': {
    title: 'Data Acquisition & Integration – Produktdaten zusammenführen',
    icon: 'database',
    headTone: 'info',
    hubTitle: 'Data Acquisition & Integration',
    hubSublabel: 'Abruf · Zuordnung · Konsolidierung · Datenherkunft',
    hubIcon: 'database',
    workersLabel: 'Integrations-Services',
    dataLabel: 'Katalog & Quellsysteme',
    workers: [
      { id: 'mapping', label: 'Mapping-Agent', sublabel: 'Anforderung → Quelle → Owner', kind: 'agent', tone: 'violet' },
      { id: 'connector', label: 'Connector intern', sublabel: 'PDM · ERP · Excel', kind: 'service', tone: 'blue' },
      { id: 'gateway', label: 'Supplier Gateway', sublabel: 'SCM / SRM', kind: 'service', tone: 'green' },
      { id: 'pcf', label: 'PCF-Provider', sublabel: 'Ergebnis oder Berechnungsbedarf', kind: 'service', tone: 'orange' },
      { id: 'staging', label: 'Staging-Service', sublabel: 'Konsolidierung & Herkunft', kind: 'service', tone: 'blue' },
    ],
    data: [
      { id: 'catalog', label: 'Anforderungskatalog', sublabel: 'aus Stufe 01', icon: 'doc', badge: 'v1.2' },
      { id: 'pdm', label: 'PDM / PLM', sublabel: 'CONTACT CDB · REST', icon: 'database' },
      { id: 'erp', label: 'ERP', sublabel: 'Artikel, Werk, Charge', icon: 'factory' },
      { id: 'scm', label: 'SCM / SRM', sublabel: 'Lieferanten & Nachweise', icon: 'truck' },
      { id: 'excel', label: 'Excel-Import', sublabel: 'XLSX mit Spaltenmapping', icon: 'layers' },
      { id: 'lca', label: 'LCA / PCF', sublabel: 'perspektivisch openLCA', icon: 'leaf' },
    ],
    tasks: INTEGRATION_TODOS,
  },
  '03': {
    title: 'Data Request – Daten nachfordern',
    icon: 'info',
    headTone: 'open',
    hubTitle: 'Nachforderung',
    hubSublabel: 'Lücken · Zuständigkeit · Nachverfolgung',
    hubIcon: 'chat',
    workersLabel: 'Agenten & Services',
    dataLabel: 'Kanäle & Bezug',
    workers: [
      { id: 'request', label: 'Nachforderungs-Agent', sublabel: 'Lücken und Zuständigkeit', kind: 'agent', tone: 'violet' },
      { id: 'tracking', label: 'Tracking-Service', sublabel: 'Eingang überwachen', kind: 'service', tone: 'blue' },
    ],
    data: [
      { id: 'catalog', label: 'Anforderungskatalog', icon: 'doc', badge: 'v1.2' },
      { id: 'srm', label: 'Lieferantenstamm', sublabel: 'SCM / SRM', icon: 'users' },
      { id: 'portal', label: 'Supplier Portal', sublabel: 'Supplier S-21 · Zellen (neu)', icon: 'truck' },
      { id: 'mail', label: 'E-Mail-Versand', sublabel: 'nicht aktiv', icon: 'mail', muted: true },
    ],
    tasks: [
      { id: 'N01', agent: 'request', text: 'Fehlende Datenpunkte übernehmen:', bold: '2 offen', sources: ['catalog'], tag: 'Katalog v1.2', tagTone: 'warn' },
      { id: 'N02', agent: 'request', text: 'Zuständigkeit ermitteln:', bold: 'Supplier S-21 (Zellen)', sources: ['srm'], tag: 'SRM', tagTone: 'info' },
      { id: 'N03', agent: 'request', text: 'Neuen Lieferanten im Supplier Portal freischalten', sources: ['srm', 'portal'], tag: 'Onboarding', tagTone: 'active' },
      { id: 'N04', agent: 'request', text: 'Anfrage vorbereiten (Datenpunkte, Format, Frist)', sources: ['portal'] },
      { id: 'N05', agent: 'tracking', text: 'Anfrage zustellen, Eingang und Frist überwachen', sources: ['portal'], tag: 'Tracking', tagTone: 'info' },
      { id: 'N06', agent: 'tracking', text: 'Antwort eingegangen:', bold: '2 von 2 Datenpunkten', sources: ['portal'], tag: 'Supplier Portal', tagTone: 'ok' },
      { id: 'N07', agent: 'tracking', text: 'Eingang an Schritt 02 melden', tag: 'Stufe 02', tagTone: 'active' },
    ],
  },
  '04': {
    title: 'Data Quality & Validation – Qualität & Plausibilität prüfen',
    icon: 'shield',
    headTone: 'info',
    hubTitle: 'Data Quality Engine',
    hubSublabel: 'Validierung · Harmonisierung · Optimierung',
    hubIcon: 'sparkle',
    workersLabel: 'KI- & Regel-Agenten',
    dataLabel: 'Prüfgrundlagen',
    workers: [
      { id: 'identity', label: 'Identity & Mapping', sublabel: 'IDs, Semantik, Einheiten', kind: 'agent', tone: 'violet' },
      { id: 'versions', label: 'Versions- & PCF-Agent', sublabel: 'Stände & Methodik', kind: 'agent', tone: 'green' },
      { id: 'calculation', label: 'Berechnungs-Service', sublabel: 'Roll-up & Redundanzen', kind: 'service', tone: 'blue' },
      { id: 'validation', label: 'Validierungsregeln', sublabel: 'Plausibilität & Freigabe', kind: 'service', tone: 'blue' },
    ],
    data: [
      { id: 'catalog', label: 'Anforderungskatalog', sublabel: 'aus Policy Automation', icon: 'doc', badge: 'v1.2' },
      { id: 'raw', label: 'Produktdaten', sublabel: 'interne + externe Quellen', icon: 'database' },
      { id: 'pcf', label: 'PCF-Datensatz', sublabel: 'ISO 14067', icon: 'leaf', badge: 'Rev. 03' },
      { id: 'bom', label: 'Produktstruktur (BOM)', sublabel: 'Batterie, Modul, Zelle', icon: 'box', badge: 'v03' },
    ],
    tasks: [
      { id: 'Q01', agent: 'identity', text: 'Daten mit Anforderungskatalog (v1.2) abgeglichen', sources: ['catalog', 'raw'], tag: 'Policy Automation', tagTone: 'active' },
      { id: 'Q02', agent: 'identity', text: 'Einheiten harmonisiert:', bold: '480.000 g → 480 kg', sources: ['raw'] },
      { id: 'Q03', agent: 'versions', text: 'PCF-Methodik und Datenstand geprüft', sources: ['pcf'], tag: 'PCF / LCA', tagTone: 'ok' },
      { id: 'Q04', agent: 'calculation', text: 'Redundanzen erkannt und konsolidiert', sources: ['raw'], tag: 'Regeln', tagTone: 'info' },
      { id: 'Q05', agent: 'calculation', text: 'Berechnungen durchgeführt (z. B. Gesamtmasse: 480 kg)', sources: ['bom'], tag: 'Calculation', tagTone: 'info' },
      { id: 'Q06', agent: 'validation', text: 'Plausibilität geprüft (Wertebereiche, Summen, Abhängigkeiten)', sources: ['raw', 'bom'], tag: 'Regeln', tagTone: 'info' },
      { id: 'Q07', agent: 'validation', text: 'Datenqualität bestätigt und für die Product Data Foundation freigegeben', tag: 'Freigabe', tagTone: 'ok' },
    ],
  },
  '06': {
    title: 'DPP Structuring & Publishing – DPP erzeugen',
    icon: 'box',
    headTone: 'active',
    hubTitle: 'AAS Structuring Engine',
    hubSublabel: 'Strukturierung · Mapping · Validierung',
    hubIcon: 'box',
    workersLabel: 'Regel- & System-Services',
    dataLabel: 'Eingangsdaten',
    workers: [
      { id: 'template', label: 'Template-Service', sublabel: 'DPP & Domäne', kind: 'service', tone: 'green' },
      { id: 'mapping', label: 'Mapping-Regeln', sublabel: 'Attribute → Submodelle', kind: 'service', tone: 'green' },
      { id: 'builder', label: 'AAS-Builder', sublabel: 'Submodelle erzeugen', kind: 'service', tone: 'blue' },
      { id: 'validator', label: 'Schema-Validator', sublabel: 'AAS / IDTA', kind: 'service', tone: 'blue' },
    ],
    data: [
      { id: 'foundation', label: 'Product Data Foundation', sublabel: 'validierte & freigegebene Daten', icon: 'database' },
      { id: 'catalog', label: 'Anforderungskatalog', sublabel: 'Policy Automation', icon: 'doc', badge: 'v1.2' },
      { id: 'templates', label: 'DPP-Submodellvorlagen', sublabel: 'AAS / IDTA', icon: 'layers', badge: 'v03' },
    ],
    tasks: [
      { id: 'C01', agent: 'template', text: 'Template auswählen:', bold: 'Batteriepass nach IDTA 02035', sources: ['templates'], tag: 'IDTA', tagTone: 'info' },
      { id: 'C02', agent: 'mapping', text: 'Attribute auf AAS-Teilmodelle abbilden', sources: ['foundation'] },
      { id: 'C03', agent: 'template', text: 'Semantic IDs aus freigegebener Vorlage übernehmen', sources: ['templates'] },
      { id: 'C04', agent: 'builder', text: 'AAS-Teilmodelle erzeugen und befüllen', sources: ['foundation'], tag: 'AAS', tagTone: 'active' },
      { id: 'C05', agent: 'validator', text: 'Struktur prüfen (AAS / IDTA 02035, DPP-Anforderungen)', sources: ['catalog', 'templates'], tag: 'Struktur', tagTone: 'ok' },
    ],
    resultCards: [
      { label: 'EU Registry', sublabel: 'Kennung registrieren', icon: 'globe', tone: 'warn', badge: 'Pflicht' },
      { label: 'DPP Service', sublabel: 'bereitstellen & hosten', icon: 'qr', tone: 'warn', badge: 'Pflicht' },
      { label: 'Datenraum', sublabel: 'B2B, z. B. Catena-X', icon: 'link', tone: 'neutral', badge: 'Optional' },
    ],
  },
  review: {
    // Nur im Szenario „Neuen Produktpass anlegen“ (07 Review & Approve).
    title: '07 Prüfen & freigeben',
    icon: 'shield',
    headTone: 'warn',
    hubTitle: 'Review & Approval',
    hubSublabel: 'Prüfliste · Sichten · Nachweise · Freigabe',
    hubIcon: 'shield',
    workersLabel: 'Prüfservices & Mensch',
    dataLabel: 'Prüfgegenstand',
    workers: [
      { id: 'checker', label: 'Prüfservice', sublabel: 'Prüfliste zur Version', kind: 'service', tone: 'blue' },
      { id: 'views', label: 'Sichten-Generator', sublabel: 'je Zugriffsklasse', kind: 'service', tone: 'blue' },
      { id: 'lineage', label: 'Herkunft', sublabel: 'Quellen & Nachweise', kind: 'agent', tone: 'green' },
    ],
    data: [
      { id: 'candidate', label: 'Version 1.0', sublabel: 'Kandidat mit Prüfsumme', icon: 'doc' },
      { id: 'policy', label: 'Zugriffsregeln', sublabel: 'öffentlich · berechtigt · Behörden', icon: 'lock' },
      { id: 'evidence', label: 'Nachweise', sublabel: 'Quellen, Lieferant, manuelle Werte', icon: 'clipboard' },
    ],
    tasks: [
      { id: 'A01', agent: 'checker', text: 'Prüfliste zur Version 1.0 zusammenstellen', sources: ['candidate'], tag: 'Prüfliste', tagTone: 'info' },
      { id: 'A02', agent: 'views', text: 'Sichten je Zugriffsklasse erzeugen', sources: ['candidate', 'policy'], tag: 'Zugriff', tagTone: 'info' },
      { id: 'A03', agent: 'lineage', text: 'Herkunft und Nachweise der Werte verknüpfen', sources: ['evidence'], tag: 'Herkunft', tagTone: 'ok' },
      { id: 'A04', agent: 'checker', text: 'Freigabe protokollieren und an Version und Prüfsumme binden', sources: ['candidate'], tag: 'Audit', tagTone: 'ok' },
    ],
  },
  '07': {
    title: 'DPP Bereitstellung – DPP bereitstellen',
    icon: 'box',
    headTone: 'active',
    hubTitle: 'Publishing Orchestrator',
    hubSublabel: 'Veröffentlichen · Registrieren · Bereitstellen · Überwachen',
    hubIcon: 'globe',
    workersLabel: 'Publishing-Services',
    dataLabel: 'Zielsysteme',
    workers: [
      { id: 'hosting', label: 'Hosting-Service', sublabel: 'Übergabe & Zugriff', kind: 'service', tone: 'blue' },
      { id: 'validator', label: 'Schema-Validator', sublabel: 'AAS / IDTA', kind: 'service', tone: 'blue' },
      { id: 'registry', label: 'Registry-Service', sublabel: 'Kennung registrieren', kind: 'service', tone: 'violet' },
      { id: 'dataspace', label: 'Datenraum-Connector', sublabel: 'optional', kind: 'service', tone: 'green' },
      { id: 'verify', label: 'Verifikation', sublabel: 'Erreichbarkeit & Version', kind: 'agent', tone: 'green' },
    ],
    data: [
      { id: 'registry', label: 'EU DPP Registry', sublabel: 'nur Kennung', icon: 'globe', badge: 'Pflicht' },
      { id: 'service', label: 'DPP Service / Hosting', sublabel: 'vollständiger DPP', icon: 'box', badge: 'Pflicht' },
      { id: 'carrier', label: 'Data Carrier (QR)', sublabel: 'Vorschau', icon: 'qr' },
      { id: 'dataspace', label: 'Datenraum (Catena-X)', sublabel: 'B2B-Kanal', icon: 'link', badge: 'Optional' },
    ],
    tasks: [
      { id: 'S01', agent: 'hosting', text: 'DPP an gewählte Bereitstellungslösung übergeben', sources: ['service'], tag: 'Publishing', tagTone: 'active' },
      { id: 'S02', agent: 'validator', text: 'AAS-Struktur und Datenmodell validieren', tag: 'AAS / IDTA', tagTone: 'info' },
      { id: 'S03', agent: 'registry', text: 'Registrierung bei der EU DPP Registry durchführen', sources: ['registry'], tag: 'EU Registry', tagTone: 'ok' },
      { id: 'S04', agent: 'hosting', text: 'DPP bereitstellen (URL & QR-Code erzeugen)', sources: ['service', 'carrier'], tag: 'Hosting', tagTone: 'ok' },
      { id: 'S05', agent: 'dataspace', text: 'Datenraumanbindung aktivieren (Catena-X, optional)', sources: ['dataspace'], tag: 'Dataspace', tagTone: 'info' },
      { id: 'S06', agent: 'verify', text: 'Erreichbarkeit, Zugriffsrechte und Version prüfen', sources: ['registry', 'service', 'carrier'], tag: 'Verification', tagTone: 'ok' },
    ],
  },
  sharing: {
    // Nur im Szenario „Neuen Produktpass anlegen“ (09 Share).
    title: '09 Teilen',
    icon: 'link',
    headTone: 'active',
    hubTitle: 'Share',
    hubSublabel: 'Link · QR-Code · Export',
    hubIcon: 'link',
    workersLabel: 'Services & Mensch',
    dataLabel: 'Kanäle',
    workers: [{ id: 'channels', label: 'Share-Service', sublabel: 'Kanäle & Protokoll', kind: 'service', tone: 'blue' }],
    data: [
      { id: 'url', label: 'Öffentliche URL', sublabel: 'persistent, ohne Token', icon: 'link' },
      { id: 'qr', label: 'QR-Code', sublabel: 'SVG', icon: 'qr' },
      { id: 'export', label: 'Export', sublabel: 'öffentliche Sicht · JSON', icon: 'download' },
    ],
    tasks: [
      { id: 'T01', agent: 'channels', text: 'Freigegebene Kanäle für die veröffentlichte Version ermitteln', sources: ['url', 'qr', 'export'], tag: 'Kanäle', tagTone: 'info' },
      { id: 'T02', agent: 'channels', text: 'Teilen protokollieren (Kanal, Version, Zeitpunkt)', tag: 'Audit', tagTone: 'ok' },
    ],
  },
  published: {
    title: 'DPP Publishing Overview',
    icon: 'check',
    headTone: 'warn',
    hubTitle: 'DPP Gateway',
    hubSublabel: 'Publishing Orchestrator',
    hubIcon: 'doc',
    workersLabel: 'Prozess-Services / Agenten',
    dataLabel: 'Zielsysteme / Bereitstellung',
    workers: [
      { id: 'registry', label: 'Registry', kind: 'agent', tone: 'violet' },
      { id: 'hosting', label: 'Hosting', kind: 'agent', tone: 'violet' },
      { id: 'access', label: 'Zugriff', kind: 'agent', tone: 'violet' },
      { id: 'monitoring', label: 'Monitoring', kind: 'agent', tone: 'violet' },
    ],
    data: [
      { id: 'registry', label: 'EU DPP Registry', icon: 'globe' },
      { id: 'service', label: 'DPP Service', icon: 'box' },
      { id: 'carrier', label: 'Data Carrier (QR)', icon: 'qr' },
      { id: 'dataspace', label: 'Datenraum / Catena-X', icon: 'link' },
    ],
    tasks: [
      { agent: 'registry', text: 'Kennung registriert', sources: ['registry'], tag: 'EU Registry', tagTone: 'ok' },
      { agent: 'hosting', text: 'DPP Service online', sources: ['service', 'carrier'], tag: 'Hosting', tagTone: 'ok' },
      { agent: 'access', text: 'Zugriffsrechte gesetzt (öffentlich / berechtigt / behördlich)', sources: ['service', 'dataspace'], tag: 'Zugriff', tagTone: 'info' },
      { agent: 'monitoring', text: 'Erreichbarkeit und Version 1.0 überwachen – wartet auf nächsten Auftrag', sources: ['registry', 'service', 'carrier', 'dataspace'], tag: 'Monitoring', tagTone: 'active' },
    ],
    hubFooter: [
      { label: 'Zugriff', icon: 'lock' },
      { label: 'Schutz', icon: 'shield' },
      { label: 'Protokoll', icon: 'doc' },
    ],
    banner: 'Alle Publikationsschritte erfolgreich abgeschlossen',
    showEventLog: true,
  },
};

/** Rechter Arbeitsplatz je Stage. */
export const STEP_WORKSPACE: Record<StageId, StepWorkspace> = {
  start: {
    title: 'Produktakte & Arbeitsplatz',
    tabs: ['Produktkontext'],
    source: { label: 'Produktstammblatt', sub: 'Quelle: PDM · Rev. 03' },
    rowsTitle: 'Produktkontext',
    rows: [
      { label: 'Produkt-ID', value: DEMO_PRODUCT.id },
      { label: 'Produktgruppe', value: DEMO_PRODUCT.group },
      { label: 'Revision', value: DEMO_PRODUCT.revision },
    ],
    note: 'Prozessinstanz bereit. „Workflow starten“ oben rechts startet die erste Stufe.',
  },
  binding: {
    // Eigene Ansicht (SetupResult): Zusammenfassung von Konfiguration und Produktbindung.
    title: 'Produktpass anlegen',
    tabs: [],
    rows: [],
  },
  '01': {
    // Eigene Ansicht (RegulatoryResult): kumulativ entstehende Befunde aus derselben Bewertung wie die Mitte.
    title: 'Ergebnis der regulatorischen Analyse',
    tabs: [],
    rows: [],
  },
  '02': {
    // Eigene Ansicht (IntegrationResult): kumulativ aus demselben Datensatz wie die Mitte.
    title: 'Ergebnis der Datenkonsolidierung',
    tabs: [],
    rows: [],
  },
  '03': {
    // Eigene Ansicht (RequestResult): aus demselben Datensatz wie die Mitte (N01–N07).
    title: 'Ergebnis der Nachforderung',
    tabs: [],
    rows: [],
  },
  '04': {
    // Eigene Ansicht (TrustResult): Kundenfragen aus denselben Befunden wie die Mitte (Q01–Q07).
    title: 'Ergebnis der Qualitätsprüfung',
    tabs: [],
    rows: [],
  },
  '06': {
    // Eigene Ansicht (CreateResult): Kundenfragen aus denselben Befunden wie die Mitte (C01–C05).
    title: 'Ergebnis der DPP-Erzeugung',
    tabs: [],
    rows: [],
  },
  review: {
    // Eigene Ansicht (ReviewResult): Prüfliste, Sichten, Herkunft, Freigabe (A01–A04).
    title: 'Ergebnis der Prüfung & Freigabe',
    tabs: [],
    rows: [],
  },
  '07': {
    // Eigene Ansicht (ShareResult): Kundenfragen aus dem Publikationsstatus des Runs (S01–S06).
    title: 'Ergebnis der Bereitstellung',
    tabs: [],
    rows: [],
  },
  sharing: {
    // Eigene Ansicht (SharingResult): Kanäle und Protokoll (T01–T02).
    title: 'Ergebnis des Teilens',
    tabs: [],
    rows: [],
  },
  published: {
    title: 'Digitaler Produktpass & Arbeitsplatz',
    tabs: ['Übersicht', 'Publizierung', 'Zugriff', 'Audit'],
    headline: {
      text: 'Veröffentlichung erfolgreich',
      sub: 'Der DPP ist registriert, erreichbar und für die vorgesehenen Kanäle freigegeben.',
      tone: 'ok',
    },
    rows: [], // eigene Ansicht in PublishedWorkspace (Kanäle, Pass, Zugriffe aus dem Run)
  },
};

/* --- Szenario „Neuen Produktpass anlegen“ ---------------------------------- */

/** Der Mensch im Ablauf: prüft, ergänzt und gibt frei – die Agenten bereiten vor. */
const YOU: Worker = { id: 'you', label: 'Sie', sublabel: 'Produktverantwortung · prüfen & freigeben', kind: 'human', tone: 'orange' };

/** Zeile „Ihre Aufgabe“ in der Aufgabenliste; der Ablauf hält dort, bis sie bestätigt ist. */
const ask = (id: string, userTask: UserTaskId, text: string): AgentTask => ({
  id,
  agent: 'you',
  text,
  userTask,
  tag: 'Ihre Aufgabe',
  tagTone: 'warn',
});

/** Aufgaben des Menschen je Schritt (ID-Reihenfolge = Ablauf). */
export const USER_TASKS: Record<UserTaskId, AgentTask> = {
  configure: ask('U01', 'configure', 'Pass konfigurieren: Ausgangsbasis, Zweck und Module wählen'),
  product: ask('U02', 'product', 'Produkt aus dem PDM wählen und bestätigen'),
  matching: ask('U03', 'matching', 'Regulatorische Anforderungen prüfen und übernehmen'),
  complete: ask('U04', 'complete', 'Datenlücken bearbeiten: Wert erfassen und Nachforderung starten'),
  send: ask('U05', 'send', 'Anfrage an Supplier S-21 prüfen und senden'),
  accept: ask('U06', 'accept', 'Gelieferte Werte prüfen und übernehmen'),
  create: ask('U07', 'create', 'Produktpass erzeugen'),
  approve: ask('U08', 'approve', 'Version prüfen und zur Veröffentlichung freigeben'),
  publish: ask('U09', 'publish', 'Veröffentlichung starten'),
  share: ask('U10', 'share', 'Pass teilen'),
};

function insertAfter(tasks: AgentTask[], afterId: string, task: AgentTask): AgentTask[] {
  const i = tasks.findIndex((t) => t.id === afterId);
  return i < 0 ? [...tasks, task] : [...tasks.slice(0, i + 1), task, ...tasks.slice(i + 1)];
}

/** Aufgaben des Menschen einfügen; `afterId` null = an den Anfang. */
const withYou = (d: StepDetail, ...inserts: [afterId: string | null, task: AgentTask][]): StepDetail => ({
  ...d,
  workers: [...d.workers, YOU],
  tasks: inserts.reduce((list, [afterId, task]) => (afterId === null ? [task, ...list] : insertAfter(list, afterId, task)), d.tasks),
});

const NEW_DETAIL: Record<Exclude<StageId, '02'>, StepDetail> & { '02gaps': StepDetail; '02accept': StepDetail } = {
  ...STEP_DETAIL,
  start: {
    ...STEP_DETAIL.start,
    title: '01 Pass konfigurieren',
    hubTitle: 'Workflowmanagement',
    hubSublabel: 'Ausgangsbasis · Zweck · Module',
    workersLabel: 'Services & Mensch',
    dataLabel: 'Bestand',
    workers: [
      { id: 'catalog', label: 'Template-Service', sublabel: 'eigene & offizielle Templates', kind: 'service' },
      { id: 'trigger', label: 'Workflow-Trigger', sublabel: 'Prozessinstanz', kind: 'service' },
      YOU,
    ],
    data: [
      { id: 'templates', label: 'Template-Katalog', sublabel: 'Struktur & Zugriffsklassen', icon: 'layers' },
      { id: 'dpps', label: 'Bestehende DPPs', sublabel: 'Konfigurationen zur Wiederverwendung', icon: 'doc' },
    ],
    tasks: [
      { id: 'P01', agent: 'catalog', text: 'Template-Katalog und bestehende DPPs laden', sources: ['templates', 'dpps'], tag: 'Templates', tagTone: 'info' },
      USER_TASKS.configure,
      { id: 'P05', agent: 'trigger', text: 'Pass-Entwurf anlegen (Konfiguration v1, Status Entwurf)', sources: ['templates'], tag: 'Entwurf', tagTone: 'neutral' },
    ],
  },
  binding: withYou(STEP_DETAIL.binding, ['P02', USER_TASKS.product]),
  '01': withYou(
    {
      ...STEP_DETAIL['01'],
      title: '03 Regularien abgleichen',
      data: STEP_DETAIL['01'].data.map((n) => (n.id === 'pdm' ? { ...n, sublabel: `PDM · ${NEW_PRODUCT.name}` } : n)),
    },
    ['R09', USER_TASKS.matching],
  ),
  '02gaps': withYou({ ...STEP_DETAIL['02'], title: '04 Datenverfügbarkeit prüfen' }, ['D11', USER_TASKS.complete]),
  '02accept': withYou({ ...STEP_DETAIL['02'], title: '04 Datenverfügbarkeit erneut prüfen' }, ['D11', USER_TASKS.accept]),
  '03': withYou({ ...STEP_DETAIL['03'], title: '05 Datenlücken schließen – Nachforderung' }, ['N04', USER_TASKS.send]),
  '04': {
    ...STEP_DETAIL['04'],
    title: '04 Datenqualität und Plausibilität prüfen',
    // Ohne Zahlen der X-200: die Werte der X-300 stehen in den Befunden und rechts.
    tasks: STEP_DETAIL['04'].tasks.map((t) =>
      t.id === 'Q02' ? { ...t, text: 'Einheiten harmonisiert', bold: undefined } : t.id === 'Q05' ? { ...t, text: 'Berechnungen durchgeführt (z. B. Gesamtmasse)' } : t,
    ),
  },
  '06': withYou({ ...STEP_DETAIL['06'], title: '06 Pass erzeugen', resultCards: undefined }, [null, USER_TASKS.create]),
  review: withYou(STEP_DETAIL.review, ['A03', USER_TASKS.approve]),
  '07': withYou({ ...STEP_DETAIL['07'], title: '08 Veröffentlichen' }, [null, USER_TASKS.publish]),
  sharing: withYou(STEP_DETAIL.sharing, ['T01', USER_TASKS.share]),
  published: {
    ...STEP_DETAIL.published,
    title: 'Produktpass bereitgestellt (simulierte Veröffentlichung)',
    tasks: [
      { agent: 'registry', text: 'EU-Registry-Anmeldung simuliert – keine Registry-Kennung', sources: ['registry'], tag: 'simuliert', tagTone: 'neutral' },
      { agent: 'hosting', text: 'Pass-Seite und QR-Code erreichbar', sources: ['service', 'carrier'], tag: 'Hosting', tagTone: 'ok' },
      { agent: 'access', text: 'Zugriffstest bestanden: öffentliche Sicht ohne geschützte Felder', sources: ['service'], tag: 'Zugriff', tagTone: 'info' },
      { agent: 'monitoring', text: 'Kennzeichnung am Produkt als eigene Produktionsaufgabe offen', tag: 'Kennzeichnung', tagTone: 'warn' },
    ],
    banner: 'Bereitstellung abgeschlossen – EU-Registry simuliert, kein Produktivstatus',
  },
};

/**
 * Mittelpanel-Inhalt einer Stage im Szenario des Runs. Im Szenario „Neuen Produktpass anlegen“
 * arbeiten dieselben Agenten, ergänzt um die Aufgaben des Menschen; Schritt 02 fordert im ersten
 * Durchlauf nach und übernimmt im zweiten die Lieferantenantwort.
 */
export function detailFor(run: Pick<WorkflowDemoState, 'scenario' | 'openGaps'>, stage: StageId): StepDetail {
  if (run.scenario !== 'newPassport') return STEP_DETAIL[stage];
  if (stage === '02') return run.openGaps > 0 ? NEW_DETAIL['02gaps'] : NEW_DETAIL['02accept'];
  return NEW_DETAIL[stage];
}

/** Rechter Arbeitsplatz im Startzustand des Szenarios „Neuen Produktpass anlegen“ (Ansicht: SetupResult). */
const NEW_START_WORKSPACE: StepWorkspace = {
  title: 'Produktpass anlegen',
  tabs: [],
  rows: [],
  attentionTitle: 'Vorhandene DPP-Readiness (aus Battery X-200)',
  attention: [
    { label: 'Anforderungskatalog', value: 'v1.2 vorhanden', tone: 'ok' },
    { label: 'Quellsysteme', value: 'PDM · ERP · SCM · Excel · LCA angebunden', tone: 'ok' },
    { label: 'Bereitstellung', value: 'Registry, DPP Service, QR eingerichtet', tone: 'ok' },
  ],
  note: 'Sie legen den Produktpass selbst an: Die Agenten bereiten jeden Schritt vor, Sie wählen, prüfen und geben frei. „Produktpass anlegen“ oben rechts startet den Ablauf.',
};

/** Abschluss im neuen Pass: bereitgestellt, Registry simuliert – nie „registriert“. */
const NEW_PUBLISHED_WORKSPACE: StepWorkspace = {
  ...STEP_WORKSPACE.published,
  headline: {
    text: 'Bereitstellung abgeschlossen (simuliert)',
    sub: 'Pass-Seite und QR-Code sind erreichbar. Die EU-Registry-Anmeldung ist simuliert – kein Produktivstatus.',
    tone: 'info',
  },
};

export function workspaceFor(run: Pick<WorkflowDemoState, 'scenario'>, stage: StageId): StepWorkspace {
  if (run.scenario !== 'newPassport') return STEP_WORKSPACE[stage];
  return stage === 'start' || stage === 'binding' ? NEW_START_WORKSPACE : stage === 'published' ? NEW_PUBLISHED_WORKSPACE : STEP_WORKSPACE[stage];
}
