import { INTEGRATION_TODOS } from './integration/todos';
import { REG_TODOS } from './regulatory/todos';
import type { StageId, StepDetail, StepWorkspace } from './types';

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
 * Mittelpanel-Inhalt je Stage: links Agenten/Services, rechts die Daten, die sie
 * nutzen, darunter "Was das System gerade tut" in Ausführungsreihenfolge.
 * Texte nach den Referenzbildern 01/02/04/07; `agent` → workers[].id,
 * `sources` → data[].id.
 */
export const STEP_DETAIL: Record<StageId, StepDetail> = {
  start: {
    title: 'DPP-Prozess ausgelöst',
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
    workersLabel: 'KI-Agenten',
    dataLabel: 'Kanäle & Bezug',
    workers: [
      { id: 'request', label: 'Nachforderungs-Agent', sublabel: 'Lücken identifizieren', kind: 'agent', tone: 'violet' },
      { id: 'tracking', label: 'Tracking-Service', sublabel: 'Eingang überwachen', kind: 'service', tone: 'blue' },
    ],
    data: [
      { id: 'catalog', label: 'Anforderungskatalog', icon: 'doc', badge: 'v1.2' },
      { id: 'portal', label: 'Supplier Portal', sublabel: 'Supplier S-14', icon: 'truck' },
      { id: 'lca', label: 'LCA / QM', sublabel: 'interner Fachbereich', icon: 'leaf' },
      { id: 'mail', label: 'E-Mail-Versand', sublabel: 'nicht aktiv', icon: 'mail', muted: true },
    ],
    tasks: [
      { agent: 'request', text: 'Fehlende Datenpunkte identifizieren:', bold: '2 offen', sources: ['catalog'], tag: 'Katalog v1.2', tagTone: 'warn' },
      { agent: 'request', text: 'Zuständigkeit ermitteln:', bold: 'Supplier S-14 · LCA / QM', sources: ['lca'] },
      { agent: 'request', text: 'Nachforderung erzeugen', sources: ['portal'], tag: 'Supplier Portal', tagTone: 'info' },
      { agent: 'tracking', text: 'Eingang und Frist überwachen', sources: ['portal'] },
      { agent: 'tracking', text: 'Eingang an Schritt 02 melden' },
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
  '05': {
    title: 'Exception Handling – Abweichung prüfen',
    icon: 'user',
    headTone: 'warn',
    hubTitle: 'Konfliktklärung',
    hubSublabel: 'Konflikt · Beleg · Entscheidung',
    hubIcon: 'users',
    workersLabel: 'Mensch & Agent',
    dataLabel: 'Belege',
    workers: [
      { id: 'conflict', label: 'Konflikt-Agent', sublabel: 'Alternativen belegen', kind: 'agent', tone: 'violet' },
      { id: 'expert', label: 'Fachbereich (Mensch)', sublabel: 'Entscheidung treffen', kind: 'human', tone: 'orange' },
    ],
    data: [
      { id: 'pdm', label: 'PDM', sublabel: 'Gehäusemasse 40 kg · Rev. 03', icon: 'database' },
      { id: 'supplier', label: 'Lieferantendaten', sublabel: 'Gehäusemasse 42 kg', icon: 'truck' },
      { id: 'evidence', label: 'Nachweise', sublabel: 'Lieferschein S-07', icon: 'doc' },
      { id: 'audit', label: 'Audit-Protokoll', icon: 'clipboard' },
    ],
    tasks: [
      { id: 'K01', agent: 'conflict', text: 'Konflikt und betroffene Regel anzeigen:', bold: 'Masse-Plausibilität', tag: '1 Konflikt', tagTone: 'warn' },
      { id: 'K02', agent: 'conflict', text: 'Belegte Alternativen gegenüberstellen:', bold: 'PDM 40 kg ↔ Lieferant 42 kg', sources: ['pdm', 'supplier'] },
      { id: 'K03', agent: 'expert', text: 'Beleg prüfen:', bold: 'Lieferschein S-07', sources: ['evidence'] },
      { id: 'K04', agent: 'expert', text: 'Gültigen Wert festlegen und begründen' },
      { id: 'K05', agent: 'expert', text: 'Entscheidung und Herkunft protokollieren', sources: ['audit'] },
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
      { agent: 'template', text: 'Template auswählen:', bold: 'DPP & Domäne Batterie', sources: ['templates'], tag: 'IDTA', tagTone: 'info' },
      { agent: 'mapping', text: 'Attribute auf AAS-Submodelle abbilden', sources: ['foundation'] },
      { agent: 'template', text: 'Semantic IDs aus freigegebener Vorlage übernehmen', sources: ['templates'] },
      { agent: 'builder', text: 'AAS-Submodelle erzeugen:', bold: 'Product, Material, PCF, EoL', sources: ['foundation'], tag: 'AAS', tagTone: 'active' },
      { agent: 'validator', text: 'Schema validieren (AAS / IDTA, DPP-Anforderungen)', sources: ['catalog', 'templates'], tag: 'Schema', tagTone: 'ok' },
    ],
    resultCards: [
      { label: 'EU Registry', sublabel: 'Kennung registrieren', icon: 'globe', tone: 'warn', badge: 'Pflicht' },
      { label: 'DPP Service', sublabel: 'bereitstellen & hosten', icon: 'qr', tone: 'warn', badge: 'Pflicht' },
      { label: 'Datenraum', sublabel: 'B2B, z. B. Catena-X', icon: 'link', tone: 'neutral', badge: 'Optional' },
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
      { agent: 'hosting', text: 'DPP an gewählte Bereitstellungslösung übergeben', sources: ['service'], tag: 'Publishing', tagTone: 'active' },
      { agent: 'validator', text: 'AAS-Struktur und Datenmodell validieren', tag: 'AAS / IDTA', tagTone: 'info' },
      { agent: 'registry', text: 'Registrierung bei der EU DPP Registry durchführen', sources: ['registry'], tag: 'EU Registry', tagTone: 'ok' },
      { agent: 'hosting', text: 'DPP bereitstellen (URL & QR-Code erzeugen)', sources: ['service', 'carrier'], tag: 'Hosting', tagTone: 'ok' },
      { agent: 'dataspace', text: 'Datenraumanbindung aktivieren (Catena-X, optional)', sources: ['dataspace'], tag: 'Dataspace', tagTone: 'info' },
      { agent: 'verify', text: 'Erreichbarkeit, Zugriffsrechte und Version prüfen', sources: ['registry', 'service', 'carrier'], tag: 'Verification', tagTone: 'ok' },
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
    title: 'Produktakte & Nachforderung',
    tabs: ['Aufgaben', 'Vorschau', 'Eingang'],
    headline: { text: '2 offene Datenpunkte', sub: 'Wartet auf Lieferantenantwort', tone: 'warn' },
    rowsTitle: 'Offene Aufgaben',
    rows: [
      { label: 'Zellchemie-Nachweis', value: 'Offen · Supplier S-14', tone: 'warn' },
      { label: 'Recycling-Anteil (Ni)', value: 'Offen · LCA / QM', tone: 'warn' },
    ],
  },
  '04': {
    title: 'Produktakte & Validierungsergebnis',
    tabs: ['Übersicht', 'Prüfdetails', 'PCF & Versionen', 'Datenherkunft'],
    headline: { text: 'Qualitätsprüfung erfolgreich', sub: 'Datenstand vollständig, konsistent und für den DPP nutzbar.', tone: 'ok' },
    rowsTitle: 'Prüfergebnis im Detail',
    rows: [
      { label: 'Anforderungsabgleich (Policy)', value: '132 / 132 erfüllt', tone: 'ok' },
      { label: 'PCF-Version & Methodik', value: 'Rev. 03 (ISO 14067)', tone: 'ok' },
      { label: 'Versionenkonsistenz', value: 'konsistent', tone: 'ok' },
      { label: 'Redundanzen', value: '6 erkannt, 6 aufgelöst', tone: 'ok' },
      { label: 'Berechnungen & Aggregationen', value: 'Gesamtmasse: 480 kg', tone: 'ok' },
      { label: 'Plausibilitätsprüfungen', value: 'Alle Werte im Sollbereich', tone: 'ok' },
      { label: 'Gaps', value: '0 offen', tone: 'ok' },
    ],
    note: 'Automatisch gelöst: 480.000 g → 480 kg; Redundanz Masse (PDM & Lieferant) → 1 valider Wert.',
  },
  '05': {
    title: 'Produktakte & Konfliktlösung',
    tabs: ['Gegenüberstellung', 'Belege', 'Entscheidung'],
    headline: { text: '1 Konflikt – Klärung erforderlich', sub: 'Gehäusemasse: PDM 40 kg ↔ Lieferant 42 kg', tone: 'warn' },
    rowsTitle: 'Gegenüberstellung',
    rows: [
      { label: 'Quelle A · PDM', value: '40 kg · Rev. 03', tone: 'info' },
      { label: 'Quelle B · Lieferant', value: '42 kg · Lieferschein S-07', tone: 'warn' },
    ],
    note: 'Entscheidung dokumentieren oder Daten nachfordern – keine direkte Publikation aus dem Ausnahmezweig.',
  },
  '06': {
    title: 'Digitaler Produktpass – Battery X-200',
    tabs: ['Übersicht', 'AAS-Submodelle', 'Publizierung', 'Zugriff & Nutzung'],
    source: { label: 'AAS-DPP', sub: 'Strukturierte Produktdaten' },
    headline: { text: 'Struktur erzeugt (AAS)', sub: 'Schema-Prüfung bestanden · EU-Registrierung ausstehend', tone: 'info' },
    rowsTitle: 'AAS-Submodelle (Auszug)',
    rows: [
      { label: 'Produktidentifikation', value: 'ID, Typ, Variante, Revision', tone: 'ok' },
      { label: 'Technische Eigenschaften', value: 'Masse, Kapazität, Leistung', tone: 'ok' },
      { label: 'Materialzusammensetzung', value: 'Materialien, Anteile, Herkunft', tone: 'ok' },
      { label: 'CO₂-Fußabdruck (PCF)', value: 'ISO 14067, Rev. 03', tone: 'ok' },
      { label: 'Kreislaufwirtschaft', value: 'Reparatur, Recycling, Second Life', tone: 'ok' },
    ],
    note: 'Noch kein veröffentlichter Pass – AAS-Struktur erzeugt, Publizierung im nächsten Schritt.',
  },
  '07': {
    title: 'Bereitstellungs-Cockpit',
    tabs: ['Übersicht', 'Registry', 'Hosting & Zugriff', 'Datenraum', 'Logs'],
    rowsTitle: 'Publikationsstatus',
    rows: [], // aus dem Run abgeleitet (publishingRows), nie vorab "registriert"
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
