import type { StageId, StepDetail, StepWorkspace, WorkspaceRow } from './types';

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
    assignment: 'Ein neues Produkt wurde für die Marktfreigabe gemeldet. Starte den DPP-Prozess für die Battery X-200.',
    hubTitle: 'Workflowmanagement',
    hubSublabel: 'Neues Produkt · Marktfreigabe',
    hubIcon: 'bolt',
    workersLabel: 'Auslöser',
    dataLabel: 'Produktkontext',
    workers: [{ id: 'trigger', label: 'Workflow-Trigger', sublabel: 'Marktfreigabe gemeldet', kind: 'service' }],
    data: [{ id: 'pdm', label: 'Produktanlage', sublabel: 'PDM · Battery X-200', icon: 'database' }],
    tasks: [
      { agent: 'trigger', text: 'Neues Produkt registrieren:', bold: 'Battery X-200', sources: ['pdm'], tag: 'PDM', tagTone: 'info' },
      { agent: 'trigger', text: 'DPP-Prozessinstanz starten', tag: 'Demo-Run', tagTone: 'neutral' },
    ],
    primaryAction: 'Anforderungen ermitteln',
  },
  '01': {
    title: 'Policy Automation – Anforderungen bestimmen',
    icon: 'atom',
    headTone: 'warn',
    assignment:
      'Ermittle die geltenden DPP-Anforderungen für das Produkt Battery X-200 und die Rolle des Unternehmens.',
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
      { id: 'law', label: 'Rechtsgrundlagen', sublabel: 'EU-Batterieverordnung (EU) 2023/1542', icon: 'scale' },
    ],
    tasks: [
      { agent: 'product', text: 'Produktstammblatt öffnen:', bold: 'Battery X-200', sources: ['pdm'], tag: 'PDM', tagTone: 'info' },
      { agent: 'product', text: 'Produkt klassifizieren:', bold: 'Elektrofahrzeugbatterie (EV)', sources: ['pdm'] },
      {
        agent: 'company',
        text: 'Unternehmenskontext ermitteln:',
        bold: 'OEM, Inverkehrbringen in der EU',
        sources: ['company'],
        tag: 'Unternehmensprofil',
        tagTone: 'ok',
      },
      {
        agent: 'regulatory',
        text: 'Rechtsgrundlagen identifizieren: Art. 77, 78, Anhang XIII',
        sources: ['law'],
        tag: 'EU 2023/1542',
        tagTone: 'active',
      },
      { agent: 'regulatory', text: 'Anwendbare Datenanforderungen ableiten …', sources: ['law'], live: 'running' },
      { agent: 'regulatory', text: 'Anforderungskatalog erstellen', live: 'open' },
    ],
    hubFooter: [
      { label: 'Zugriff', icon: 'shield' },
      { label: 'Prüfung', icon: 'search' },
      { label: 'Protokoll', icon: 'doc' },
      { label: 'Regelwerk', icon: 'command' },
    ],
    primaryAction: 'Anforderungen ermitteln',
  },
  '02': {
    title: 'Data Acquisition & Integration – Produktdaten zusammenführen',
    icon: 'database',
    headTone: 'info',
    assignment:
      'Erfasse alle erforderlichen Produktdaten für die Battery X-200 aus internen Systemen und von Zulieferern (gemäß Anforderungskatalog).',
    hubTitle: 'Data Acquisition & Integration',
    hubSublabel: 'Abruf · Empfang · Speicherung · Datenherkunft',
    hubIcon: 'database',
    workersLabel: 'Integrations-Services',
    dataLabel: 'Interne Quellen & Lieferkette',
    workers: [
      { id: 'connector', label: 'Connector intern', sublabel: 'eigener Wertschöpfungsanteil', kind: 'service', tone: 'blue' },
      { id: 'gateway', label: 'Supplier Gateway', sublabel: 'externer Wertschöpfungsanteil', kind: 'service', tone: 'green' },
      { id: 'mapping', label: 'Mapping-Agent', sublabel: 'Zuordnung zum Katalog', kind: 'agent', tone: 'violet' },
      { id: 'staging', label: 'Staging-Service', sublabel: 'Rohdaten & Herkunft', kind: 'service', tone: 'blue' },
    ],
    data: [
      { id: 'pdm', label: 'PDM / PLM', sublabel: 'Produktstruktur (BOM), Stammdaten', icon: 'database' },
      { id: 'erp', label: 'ERP / MES', sublabel: 'Fertigung, Material, Prozesse', icon: 'factory' },
      { id: 'lca', label: 'LCA / QM', sublabel: 'Umwelt- & Emissionsdaten', icon: 'leaf' },
      { id: 'dataspace', label: 'Datenräume', sublabel: 'standardisierter Austausch', icon: 'globe' },
      { id: 'portal', label: 'Supplier Portal', sublabel: 'Datenbereitstellung für Zulieferer', icon: 'truck' },
      { id: 'upload', label: 'File Upload', sublabel: 'z. B. Excel, CSV, JSON, PDF', icon: 'box' },
    ],
    tasks: [
      {
        agent: 'connector',
        text: 'Verbindung zu internen Systemen herstellen und Daten abrufen',
        sources: ['pdm', 'erp', 'lca'],
        tag: 'PDM · ERP · LCA',
        tagTone: 'info',
      },
      {
        agent: 'gateway',
        text: 'Zuliefererdaten empfangen (Datenraum, Upload, Supplier Portal)',
        sources: ['dataspace', 'upload', 'portal'],
        tag: 'Lieferkette',
        tagTone: 'ok',
      },
      {
        agent: 'mapping',
        text: 'Daten gemäß Anforderungskatalog zusammenführen und zuordnen',
        sources: ['pdm'],
        tag: 'Staging',
        tagTone: 'active',
      },
      { agent: 'staging', text: 'Daten bereitstellen für Vollständigkeitsprüfung …', live: 'running' },
    ],
    primaryAction: 'Vollständigkeit prüfen',
  },
  '03': {
    title: 'Data Request – Daten nachfordern',
    icon: 'info',
    headTone: 'open',
    assignment:
      'Es fehlen Pflichtangaben. Fordere die fehlenden Datenpunkte bei den zuständigen internen Stellen und Zulieferern an.',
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
      { id: 'mail', label: 'E-Mail-Versand', sublabel: 'in der Demo nicht aktiv', icon: 'mail', muted: true },
    ],
    tasks: [
      { agent: 'request', text: 'Fehlende Datenpunkte identifizieren:', bold: '2 offen', sources: ['catalog'], tag: 'Katalog v1.2', tagTone: 'warn' },
      { agent: 'request', text: 'Zuständigkeit ermitteln:', bold: 'Supplier S-14 · LCA / QM', sources: ['lca'] },
      { agent: 'request', text: 'Nachforderung erzeugen (simuliert)', sources: ['portal'], tag: 'Supplier Portal', tagTone: 'info' },
      { agent: 'tracking', text: 'Eingang und Frist überwachen (illustrativ) …', sources: ['portal'], live: 'running' },
      { agent: 'tracking', text: 'Eingang an Schritt 02 melden', live: 'open' },
    ],
    primaryAction: 'Antwort simulieren',
  },
  '04': {
    title: 'Data Quality & Validation – Qualität & Plausibilität prüfen',
    icon: 'shield',
    headTone: 'info',
    assignment:
      'Prüfe die zusammengeführten Produktdaten auf Qualität, Plausibilität und Konsistenz mit dem Anforderungskatalog und der PCF-Version.',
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
      { agent: 'identity', text: 'Daten mit Anforderungskatalog (v1.2) abgeglichen', sources: ['catalog', 'raw'], tag: 'Policy Automation', tagTone: 'active' },
      { agent: 'identity', text: 'Einheiten harmonisiert:', bold: '480.000 g → 480 kg', sources: ['raw'] },
      { agent: 'versions', text: 'PCF-Version und Methodik geprüft (Rev. 03, ISO 14067)', sources: ['pcf'], tag: 'PCF / LCA', tagTone: 'ok' },
      { agent: 'calculation', text: 'Redundanzen erkannt und konsolidiert (6 → 1)', sources: ['raw'], tag: 'Regeln', tagTone: 'info' },
      { agent: 'calculation', text: 'Berechnungen durchgeführt (z. B. Gesamtmasse: 480 kg)', sources: ['bom'], tag: 'Calculation', tagTone: 'info' },
      { agent: 'validation', text: 'Plausibilität geprüft (Wertebereiche, Summen, Abhängigkeiten)', sources: ['raw', 'bom'], tag: 'Regeln', tagTone: 'info' },
      { agent: 'validation', text: 'Datenqualität bestätigt und für die Product Data Foundation freigegeben', tag: 'Freigabe', tagTone: 'ok' },
    ],
    primaryAction: 'Daten freigeben & DPP erzeugen',
  },
  '05': {
    title: 'Exception Handling – Abweichung prüfen',
    icon: 'user',
    headTone: 'warn',
    assignment:
      'Ein fachlicher Konflikt ist nicht eindeutig auflösbar. Lege den belegten gültigen Wert fest und dokumentiere die Entscheidung.',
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
      { agent: 'conflict', text: 'Konflikt und betroffene Regel anzeigen:', bold: 'Masse-Plausibilität', tag: '1 Konflikt', tagTone: 'warn' },
      { agent: 'conflict', text: 'Belegte Alternativen gegenüberstellen:', bold: 'PDM 40 kg ↔ Lieferant 42 kg', sources: ['pdm', 'supplier'] },
      { agent: 'expert', text: 'Beleg prüfen:', bold: 'Lieferschein S-07', sources: ['evidence'] },
      { agent: 'expert', text: 'Gültigen Wert festlegen und begründen …', live: 'running' },
      { agent: 'expert', text: 'Entscheidung und Herkunft protokollieren', sources: ['audit'], live: 'open' },
    ],
    primaryAction: 'Entscheidung dokumentieren',
  },
  '06': {
    title: 'DPP Structuring & Publishing – DPP erzeugen',
    icon: 'box',
    headTone: 'active',
    assignment:
      'Bringe die validierten Produktdaten in die DPP-Produktstruktur, strukturiere sie via AAS und bereite die Veröffentlichung vor.',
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
    primaryAction: 'DPP bereitstellen',
  },
  '07': {
    title: 'DPP Bereitstellung – DPP bereitstellen',
    icon: 'box',
    headTone: 'active',
    assignment:
      'Den validierten, AAS-basierten DPP veröffentlichen, bei der EU Registry registrieren und – bei Bedarf – in einem Datenraum bereitstellen.',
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
      { agent: 'registry', text: 'Registrierung bei der EU DPP Registry durchführen (simuliert)', sources: ['registry'], tag: 'EU Registry', tagTone: 'ok' },
      { agent: 'hosting', text: 'DPP bereitstellen (Demo-URL & QR-Code erzeugen)', sources: ['service', 'carrier'], tag: 'Hosting', tagTone: 'ok' },
      { agent: 'dataspace', text: 'Datenraumanbindung aktivieren (Catena-X, optional)', sources: ['dataspace'], tag: 'Dataspace', tagTone: 'info' },
      { agent: 'verify', text: 'Erreichbarkeit, Zugriffsrechte und Version prüfen', sources: ['registry', 'service', 'carrier'], tag: 'Verification', tagTone: 'ok' },
    ],
    primaryAction: 'DPP veröffentlichen',
  },
  published: {
    title: 'DPP Publishing Overview',
    icon: 'check',
    headTone: 'warn',
    assignment: 'Überwache die erfolgreiche Veröffentlichung des DPP und dokumentiere alle Bereitstellungsschritte.',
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
      { agent: 'registry', text: 'Kennung registriert (simuliert)', sources: ['registry'], tag: 'EU Registry', tagTone: 'ok' },
      { agent: 'hosting', text: 'DPP Service online (Demo)', sources: ['service', 'carrier'], tag: 'Hosting', tagTone: 'ok' },
      { agent: 'access', text: 'Zugriffsrechte gesetzt (öffentlich / berechtigt / behördlich)', sources: ['service', 'dataspace'], tag: 'Zugriff', tagTone: 'info' },
      { agent: 'monitoring', text: 'Erreichbarkeit und Version 1.0 überwachen – wartet auf nächsten Auftrag', sources: ['registry', 'service', 'carrier', 'dataspace'], tag: 'Monitoring', tagTone: 'active' },
    ],
    hubFooter: [
      { label: 'Zugriff', icon: 'lock' },
      { label: 'Schutz', icon: 'shield' },
      { label: 'Protokoll', icon: 'doc' },
    ],
    banner: 'Alle Publikationsschritte erfolgreich abgeschlossen (simuliert)',
    showEventLog: true,
    primaryAction: 'Produktpass ansehen',
  },
};

/** Relevante Produktinformationen (references/01-policy-automation.png). */
const PRODUCT_INFO_ROWS: WorkspaceRow[] = [
  { label: 'Batteriekategorie', value: 'Elektrofahrzeugbatterie (EV)', tone: 'ok', icon: 'battery' },
  { label: 'Nennkapazität', value: DEMO_PRODUCT.capacity, tone: 'ok', icon: 'bolt' },
  { label: 'Batteriemasse', value: DEMO_PRODUCT.mass, tone: 'ok', icon: 'weight' },
  { label: 'Batteriechemie', value: DEMO_PRODUCT.chemistry, tone: 'ok', icon: 'flask' },
  { label: 'Wiederaufladbar', value: 'Ja', tone: 'ok', icon: 'recycle' },
  { label: 'Produktstruktur (BOM)', value: 'Verfügbar', tone: 'ok', icon: 'layers' },
];

/** Bekannte Werte werden nicht erneut erfragt, nur fehlender Kontext (Spec §5.1). */
const MISSING_CONTEXT_ROWS: WorkspaceRow[] = [
  { label: 'Geplantes Inverkehrbringen', value: 'Bitte angeben', tone: 'warn' },
  { label: 'Zielmarkt', value: 'Bitte angeben', tone: 'warn' },
];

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
    note: 'Prozessinstanz bereit. Starte den DPP-Prozess, um die Anforderungen zu ermitteln.',
  },
  '01': {
    title: 'Produktakte & Arbeitsplatz',
    tabs: ['Produktkontext', 'Unternehmen', 'Regulatorik', 'Ergebnis'],
    source: { label: 'Produktstammblatt', sub: 'Quelle: PDM · Rev. 03' },
    productMeta: [
      { label: 'Produkt-ID', value: DEMO_PRODUCT.id },
      { label: 'Produktgruppe', value: 'Batterie' },
      { label: 'Produktart', value: DEMO_PRODUCT.type },
    ],
    rowsTitle: 'Relevante Produktinformationen',
    rows: PRODUCT_INFO_ROWS,
    panels: {
      Produktkontext: {
        title: 'Relevante Produktinformationen',
        style: 'plain',
        rows: PRODUCT_INFO_ROWS,
        attentionTitle: 'Fehlende Kontextinformationen',
        attention: MISSING_CONTEXT_ROWS,
      },
      Unternehmen: {
        title: 'Unternehmensprofil',
        style: 'plain',
        rows: [
          { label: 'Lieferkettenposition', value: 'OEM (Zusammenführung der Lieferkette)', tone: 'ok', icon: 'factory' },
          { label: 'Absatzmarkt', value: 'EU', tone: 'ok', icon: 'globe' },
          { label: 'Regulatorische Rolle', value: 'vorläufig – Inverkehrbringen offen', tone: 'warn', icon: 'scale' },
        ],
        attentionTitle: 'Fehlende Kontextinformationen',
        attention: MISSING_CONTEXT_ROWS,
        note: 'Die rechtliche Verantwortung wird getrennt von der Lieferkettenposition bestimmt.',
      },
      Regulatorik: {
        title: 'Rechtsgrundlagen',
        style: 'plain',
        rows: [
          { label: 'Regelwerk', value: 'EU-Batterieverordnung (EU) 2023/1542', tone: 'ok', icon: 'scale' },
          { label: 'Bestimmungen', value: 'Art. 77, 78, Anhang XIII', tone: 'ok', icon: 'paragraph' },
          { label: 'Regelwerksstand', value: 'v1.2 (illustrativ)', icon: 'clock' },
          { label: 'Kundenanforderungen', value: 'getrennt geführt · nicht angebunden', icon: 'doc' },
        ],
        note: 'Illustrative Zuordnung, keine Rechtsprüfung. Verbindliche Aussagen erfordern ein fachlich geprüftes Regelwerk.',
      },
      Ergebnis: {
        title: 'Anforderungskatalog v1.2 (Auszug)',
        style: 'plain',
        pendingUntilDone:
          'Der Anforderungskatalog entsteht mit „Anforderungen ermitteln“. Solange Zielmarkt und Inverkehrbringen offen sind, gilt er nur als vorläufig.',
        rows: [
          { label: 'REQ-01 · Produktidentifikation', value: 'anwendbar · Anhang XIII', tone: 'ok', icon: 'qr' },
          { label: 'REQ-02 · Kategorie & Chemie', value: 'anwendbar · Anhang XIII', tone: 'ok', icon: 'flask' },
          { label: 'REQ-03 · CO₂-Fußabdruck (PCF)', value: 'anwendbar · Anhang XIII', tone: 'ok', icon: 'leaf' },
          { label: 'REQ-04 · Materialzusammensetzung', value: 'anwendbar · Anhang XIII', tone: 'ok', icon: 'layers' },
          { label: 'REQ-05 · Zugriffsrechte', value: 'anwendbar · Art. 78', tone: 'ok', icon: 'lock' },
        ],
        note: 'Illustrativer Auszug: Anforderungs-ID, Datenpunkt, Anwendbarkeit und Quelle. Keine Rechtsprüfung.',
      },
    },
  },
  '02': {
    title: 'Produktakte & Datenstatus',
    tabs: ['Datenübersicht', 'Quellen & Anbindung', 'Lieferkette', 'DPP-Fortschritt'],
    source: { label: 'Rolle: OEM', sub: 'Zusammenführung der Lieferkette' },
    headline: { text: 'Datenbeschaffung · 76 %', sub: 'Interne 56 % · Externe 20 % · 24 % ausstehend', tone: 'info' },
    rowsTitle: 'Angeschlossene Quellen',
    rows: [
      { label: 'PDM / PLM', value: 'Verbunden', tone: 'ok' },
      { label: 'ERP / MES', value: 'Verbunden', tone: 'ok' },
      { label: 'LCA / QM', value: 'Verbunden', tone: 'ok' },
      { label: 'Datenraum (Lieferanten)', value: 'Aktiv', tone: 'ok' },
      { label: 'Supplier Portal', value: 'Aktiv', tone: 'ok' },
      { label: 'File Upload (Excel/CSV/PDF)', value: 'Verfügbar', tone: 'neutral' },
    ],
    note: 'Rohdaten / Staging – noch keine finale Harmonisierung oder Validierung in diesem Schritt.',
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
    note: 'Nachforderung ist simuliert – es wird keine echte Nachricht gesendet.',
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
    note: 'Beispiel (automatisch gelöst): 480.000 g → 480 kg; Redundanz Masse (PDM & Lieferant) → 1 valider Wert.',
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
    note: 'QR/URL sind Demo-Werte ohne echte Veröffentlichung.',
  },
  published: {
    title: 'Digitaler Produktpass & Arbeitsplatz',
    tabs: ['Übersicht', 'Publizierung', 'Zugriff', 'Audit'],
    headline: {
      text: 'Veröffentlichung erfolgreich',
      sub: 'Der DPP ist (simuliert) registriert, erreichbar und für die vorgesehenen Kanäle freigegeben.',
      tone: 'ok',
    },
    rows: [], // eigene Ansicht in PublishedWorkspace (Kanäle, Pass, Zugriffe aus dem Run)
    note: 'Simulierte Veröffentlichung – keine echte Registrierung, URL oder QR-Freigabe. „Demo neu starten“ setzt nur den lokalen Zustand zurück.',
  },
};
