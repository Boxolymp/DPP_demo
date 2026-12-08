import type { BatteryCategory } from './regulatory/model';

/**
 * Pass-Templates für das Szenario „Neuen Produktpass anlegen“ (Schritt 00). Ein Template ist die
 * Struktur des Passes (Teilmodelle, Datenelemente, Zugriffsklassen) ohne Werte; die Werte holen
 * die Agenten später aus den angebundenen Systemen.
 *
 * Struktur nach dem open-dpp-Template „Batteriepass (Sonstige Industriebatterien über 2 kWh
 * Feb 2027)“ (AAS-Umgebung mit sechs Teilmodellen und Lese-Rechten je Rolle). Zugriffsklassen
 * aus den Rollen des Templates abgeleitet: anonym → öffentlich; Repairer, Recycler,
 * IndependentOperator → berechtigtes Interesse; nur MarketSurveillance → Behörden & Kommission.
 * Katalogeinträge, Datumsangaben und Inhaltsspezifikationen sind Beispieldaten.
 */

export type TemplateStatus = 'draft' | 'published' | 'archived';
export type TemplateAccess = 'öffentlich' | 'berechtigtes Interesse' | 'Behörden & Kommission';

export const TEMPLATE_STATUS_LABEL: Record<TemplateStatus, string> = {
  draft: 'Entwurf',
  published: 'Veröffentlicht',
  archived: 'Archiviert',
};

export const TEMPLATE_STATUSES: readonly TemplateStatus[] = ['draft', 'published', 'archived'];
export const TEMPLATE_ACCESS: readonly TemplateAccess[] = ['öffentlich', 'berechtigtes Interesse', 'Behörden & Kommission'];

export interface PassTemplate {
  id: string;
  name: string;
  category: BatteryCategory;
  status: TemplateStatus;
  /** Anlage im eigenen Bestand (ISO-Datum). */
  createdAt: string;
  origin: 'own' | 'official';
  contentSpecificationId: string;
  version: string;
  /** Rechtsbezug, aus dem die Struktur abgeleitet ist. */
  legalRef: string;
  languages: string;
  /** Vorschlag; verbindlich legt 03 Regulatory Matching die Granularität fest. */
  granularity: string;
  /** Letzte fachliche Prüfung des Templates (ISO-Datum). */
  lastReviewed: string;
  /** Bereits für ein Produkt im Einsatz. */
  usedFor?: string;
  /** Grund, warum das Template veraltet ist (nicht als konform empfehlen). */
  outdated?: string;
}

const BATT = '(EU) 2023/1542, Art. 77 · Anhang XIII';
const META = { languages: 'DE · EN', granularity: 'Einzelbatterie (item)', legalRef: BATT } as const;

/** Eigene Templates der Organisation (Ausgangsbestand). */
export const OWN_TEMPLATES: readonly PassTemplate[] = [
  {
    id: 'tpl-ev-x200',
    name: 'Batteriepass Elektrofahrzeugbatterie (Feb 2027)',
    category: 'ev',
    status: 'published',
    createdAt: '2026-11-23',
    origin: 'own',
    contentSpecificationId: 'EV_Feb27_2.0.1',
    version: '1.0',
    lastReviewed: '2026-11-23',
    ...META,
    usedFor: 'Battery X-200',
  },
  {
    id: 'd8888862-1338-42fe-9443-c59cbf9c591d',
    name: 'Batteriepass (Sonstige Industriebatterien über 2 kWh Feb 2027)',
    category: 'industrial',
    status: 'draft',
    createdAt: '2026-12-07',
    origin: 'own',
    contentSpecificationId: 'Other_Industrial_Above_2kWh_Feb27_2.0.1',
    version: '1.0',
    lastReviewed: '2026-12-07',
    ...META,
  },
  {
    id: 'tpl-ev-pilot',
    name: 'Batteriepass Elektrofahrzeugbatterie (Pilot)',
    category: 'ev',
    status: 'archived',
    createdAt: '2026-06-15',
    origin: 'own',
    contentSpecificationId: 'EV_Pilot_1.0.0',
    version: '0.9',
    lastReviewed: '2026-06-15',
    ...META,
    granularity: 'Modell',
    outdated: 'Regelstand vor der Änderung durch (EU) 2025/1561',
  },
];

/** Offizielle Templates, die sich in den eigenen Bestand importieren lassen. */
export const OFFICIAL_TEMPLATES: readonly PassTemplate[] = [
  { id: 'off-ev', name: 'Batteriepass – Elektrofahrzeugbatterie (Feb 2027)', category: 'ev', status: 'published', createdAt: '2026-12-07', origin: 'official', contentSpecificationId: 'EV_Feb27_2.0.1', version: '2.0.1', lastReviewed: '2026-12-01', ...META },
  { id: 'off-lmt', name: 'Batteriepass – LV-Batterie (Feb 2027)', category: 'lmt', status: 'published', createdAt: '2026-12-07', origin: 'official', contentSpecificationId: 'LMT_Feb27_2.0.1', version: '2.0.1', lastReviewed: '2026-12-01', ...META },
  { id: 'off-ind', name: 'Batteriepass – Sonstige Industriebatterie über 2 kWh (Feb 2027)', category: 'industrial', status: 'published', createdAt: '2026-12-07', origin: 'official', contentSpecificationId: 'Other_Industrial_Above_2kWh_Feb27_2.0.1', version: '2.0.1', lastReviewed: '2026-12-01', ...META },
];

/** Vorgabe für „Überspringen“: das Template, mit dem die Battery X-200 DPP-ready wurde. */
export const DEFAULT_TEMPLATE_ID = 'tpl-ev-x200';

const BY_ID = new Map([...OWN_TEMPLATES, ...OFFICIAL_TEMPLATES].map((t) => [t.id, t]));
export const templateById = (id: string | undefined): PassTemplate | undefined => (id ? BY_ID.get(id) : undefined);

/** Für einen neuen Pass nutzbar (archivierte Templates nicht). */
export const usable = (t: PassTemplate) => t.status !== 'archived';

/* --- Struktur (Teilmodelle und Datenelemente) ----------------------------- */

interface TemplateElement {
  idShort: string;
  label: string;
  access: TemplateAccess;
}

export interface TemplateSubmodel {
  idShort: string;
  label: string;
  elements: TemplateElement[];
}

const P: TemplateAccess = 'öffentlich';
const L: TemplateAccess = 'berechtigtes Interesse';
const A: TemplateAccess = 'Behörden & Kommission';
const sm = (idShort: string, label: string, elements: [string, string, TemplateAccess][]): TemplateSubmodel => ({
  idShort,
  label,
  elements: elements.map(([id, l, access]) => ({ idShort: id, label: l, access })),
});

export const TEMPLATE_SUBMODELS: readonly TemplateSubmodel[] = [
  sm('dppHeader', 'DPP-Kopfdaten', [
    ['granularity', 'Granularität', P],
    ['economicOperatorId', 'Kennung des Wirtschaftsakteurs', A],
    ['contentSpecificationIds', 'Kennungen der Inhaltsspezifikationen', P],
    ['facilityId', 'Anlagenkennung', A],
    ['lastUpdated', 'Zuletzt aktualisiert', P],
    ['dppSchemaVersion', 'DPP-Schemaversion', P],
  ]),
  sm('batteryMaterialsAndComposition', 'Batteriematerialien und Zusammensetzung', [
    ['batteryChemistry', 'Batteriechemie', P],
    ['criticalRawMaterials', 'Kritische Rohstoffe', P],
    ['hazardousSubstancesAndTheirImpact', 'Gefährliche Stoffe und ihre Auswirkungen', P],
    ['materialsUsedInCathodeAnodeAndElectrolyte', 'In Kathode, Anode und Elektrolyt verwendete Materialien', L],
  ]),
  sm('circularityAndResourceEfficiency', 'Kreislauffähigkeit und Ressourceneffizienz', [
    ['dismantlingInformation', 'Informationen zur Demontage', L],
    ['partNumbersForComponents', 'Teilenummern der Komponenten', L],
    ['informationOnSourcesOfSpareParts', 'Bezugsquellen für Ersatzteile', L],
    ['safetyMeasures', 'Sicherheitsmaßnahmen', L],
    ['renewableContentShare', 'Anteil erneuerbarer Inhalte', P],
    ['informationOnTheRoleOfEndUsersInContributingToWastePrevention', 'Rolle der Endnutzer bei der Abfallvermeidung', P],
    ['informationOnTheRoleOfEndUsersInContributingToTheSeparateCollectionOfWasteBatteries', 'Rolle der Endnutzer bei der getrennten Sammlung', P],
    ['informationOnBatteryCollectionPreparationForSecondLifeAndOnTreatmentAtEndOfLife', 'Sammlung, Zweitnutzung und Behandlung am Lebensende', P],
  ]),
  sm('identifiersAndProductData', 'Bezeichner und Produktdaten', [
    ['thirdPartyServiceProvider', 'Drittanbieter-Dienstleister', A],
    ['batteryModelIdentifier', 'Batteriemodell-Kennung', P],
    ['batterySerialNumber', 'Batterie-Seriennummer', P],
    ['uniqueManufacturerIdentifier', 'Eindeutige Herstellerkennung', A],
    ['economicOperatorInformation', 'Informationen zum Wirtschaftsakteur', P],
    ['manufacturerInformation', 'Herstellerkennzeichnung und Informationen', P],
    ['manufacturingPlace', 'Herstellungsort', P],
    ['manufacturingDate', 'Herstellungsdatum', P],
    ['dateOfPuttingTheBatteryIntoService', 'Datum der Inbetriebnahme', P],
    ['warrantyPeriod', 'Garantiezeitraum', P],
    ['batteryCategory', 'Batteriekategorie', P],
    ['batteryMass', 'Batteriemasse', P],
    ['batteryStatus', 'Batteriestatus', A],
  ]),
  sm('performanceAndDurability', 'Leistung und Haltbarkeit', [
    ['remainingCapacity', 'Restkapazität', A],
    ['capacityFade', 'Kapazitätsverlust', A],
    ['stateOfChargeSoC', 'Ladezustand (SoC)', A],
    ['minimumVoltage', 'Minimale Spannung', P],
    ['maximumVoltage', 'Maximale Spannung', P],
    ['nominalVoltage', 'Nennspannung', P],
    ['originalPowerCapability', 'Ursprüngliche Leistungsfähigkeit', P],
    ['remainingPowerCapability', 'Verbleibende Leistungsfähigkeit', A],
    ['powerFade', 'Leistungsverlust', A],
    ['maximumPermittedBatteryPower', 'Maximal zulässige Batterieleistung', P],
    ['initialRoundTripEnergyEfficiency', 'Anfänglicher Energie-Wirkungsgrad', P],
    ['roundTripEnergyEfficiencyAt50PerCentOfCycleLife', 'Energie-Wirkungsgrad bei 50 % der Zyklenlebensdauer', P],
    ['energyRoundTripEfficiencyFade', 'Verlust des Energie-Wirkungsgrads', A],
    ['initialInternalResistanceOfBatteryCellAndPackModuleRecommended', 'Anfänglicher Innenwiderstand (empfohlen)', P],
    ['internalResistanceIncreaseOfPackCellAndModuleRecommended', 'Anstieg des Innenwiderstands (empfohlen)', A],
    ['expectedLifetimeInCalendarYears', 'Erwartete Lebensdauer in Kalenderjahren', A],
    ['expectedLifetimeNumberOfChargeDischargeCycles', 'Erwartete Lebensdauer (Lade-/Entladezyklen)', P],
    ['numberOfFullChargingAndDischargingCycles', 'Anzahl vollständiger Lade-/Entladezyklen', A],
    ['cycleLifeReferenceTest', 'Referenztest zur Zyklenlebensdauer', P],
    ['cRateOfRelevantCycleLifeTest', 'C-Rate des maßgeblichen Zyklentests', P],
    ['temperatureInformation', 'Temperaturinformationen', A],
    ['temperatureRangeIdleStateLowerBoundary', 'Temperaturbereich Ruhezustand, untere Grenze', P],
    ['temperatureRangeIdleStateUpperBoundary', 'Temperaturbereich Ruhezustand, obere Grenze', P],
    ['informationOnAccidents', 'Informationen zu Unfällen', A],
  ]),
  sm('symbolsLabelsAndDocumentationOfConformity', 'Zeichen, Kennzeichnungen und Konformitätsnachweise', [
    ['separateCollectionSymbol', 'Symbol für getrennte Sammlung', P],
    ['symbolsForCadmiumAndLead', 'Symbole für Cadmium und Blei', P],
    ['extinguishingAgent', 'Löschmittel', P],
    ['meaningOfLabelsAndSymbols', 'Bedeutung von Beschriftungen und Symbolen', P],
    ['euDeclarationOfConformity', 'EU-Konformitätserklärung', P],
    ['resultsOfTestReportsProvingCompliance', 'Ergebnisse von Prüfberichten', A],
  ]),
];

export interface TemplateStats {
  submodels: number;
  elements: number;
  byAccess: Record<TemplateAccess, number>;
}

/** Kennzahlen der Template-Struktur (immer aus den Einzelelementen gezählt). */
export function templateStats(submodels: readonly TemplateSubmodel[] = TEMPLATE_SUBMODELS): TemplateStats {
  const byAccess = Object.fromEntries(TEMPLATE_ACCESS.map((a) => [a, 0])) as Record<TemplateAccess, number>;
  let elements = 0;
  for (const s of submodels) {
    for (const e of s.elements) {
      byAccess[e.access] += 1;
      elements += 1;
    }
  }
  return { submodels: submodels.length, elements, byAccess };
}

/* --- Filter (Status, Zeitraum) --------------------------------------------- */

export interface DateRange {
  /** ISO-Datum (einschließlich); leer = offen. */
  from: string;
  to: string;
}

export const EMPTY_RANGE: DateRange = { from: '', to: '' };

/** Liegt ein ISO-Datum im Zeitraum (Grenzen einschließlich, leere Grenze = offen)? */
export const inRange = (date: string, r: DateRange) => (!r.from || date >= r.from) && (!r.to || date <= r.to);

export function filterTemplates(list: readonly PassTemplate[], statuses: readonly TemplateStatus[], range: DateRange): PassTemplate[] {
  return list.filter((t) => statuses.includes(t.status) && inRange(t.createdAt, range));
}

/* --- Download (open-dpp-JSON) -------------------------------------------- */

const OPEN_DPP_STATUS: Record<TemplateStatus, string> = { draft: 'Draft', published: 'Published', archived: 'Archived' };
const de = (text: string) => [{ language: 'de', text }];

/**
 * Template als open-dpp-JSON (AAS-Umgebung): Struktur ohne Werte, Zugriffsklasse je Element als
 * Qualifier. Die Inhaltsspezifikation steht im DPP-Kopf, damit ein erneuter Import die Kategorie erkennt.
 */
export function templateDocument(t: PassTemplate) {
  return {
    id: t.id,
    environment: {
      assetAdministrationShells: [
        {
          assetInformation: { assetKind: 'Type' },
          displayName: de(t.name),
          administration: { version: '1', revision: '0' },
          submodels: TEMPLATE_SUBMODELS.map((s) => ({ type: 'ModelReference', keys: [{ type: 'Submodel', value: `${t.id}/${s.idShort}` }] })),
        },
      ],
      submodels: TEMPLATE_SUBMODELS.map((s) => ({
        id: `${t.id}/${s.idShort}`,
        idShort: s.idShort,
        displayName: de(s.label),
        submodelElements: s.elements.map((e) => ({
          idShort: e.idShort,
          displayName: de(e.label),
          modelType: e.idShort === 'contentSpecificationIds' ? 'SubmodelElementList' : 'Property',
          qualifiers: [{ type: 'AccessClass', valueType: 'String', value: e.access }],
          value: e.idShort === 'contentSpecificationIds' ? [{ idShort: 'row', value: [{ idShort: 'value', value: t.contentSpecificationId }] }] : null,
        })),
      })),
      conceptDescriptions: [],
    },
    createdAt: t.createdAt,
    format: 'open-dpp:json',
    lastStatusChange: { currentStatus: OPEN_DPP_STATUS[t.status] },
  };
}

export const templateFileName = (t: PassTemplate) => `template-${t.id}.json`;

/* --- Import (open-dpp- oder AAS-JSON) ------------------------------------- */

/** Größte importierbare Datei; größere Dateien werden nicht gelesen. */
export const MAX_IMPORT_BYTES = 5_000_000;

export interface ImportedTemplate {
  fileName: string;
  name: string;
  contentSpecificationId?: string;
  category?: BatteryCategory;
  submodels: number;
  elements: number;
  /** Teilmodelle, die der Batteriepass-Struktur entsprechen. */
  known: number;
}

export type ImportResult = { ok: true; template: ImportedTemplate } | { ok: false; error: string };

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** Kategorie aus der Inhaltsspezifikation (z. B. „Other_Industrial_Above_2kWh_Feb27_2.0.1“). */
export function categoryOfSpec(spec: string | undefined): BatteryCategory | undefined {
  if (!spec) return undefined;
  if (/industrial/i.test(spec)) return 'industrial';
  if (/^lmt/i.test(spec)) return 'lmt';
  if (/^ev/i.test(spec)) return 'ev';
  return undefined;
}

function displayName(v: unknown): string | undefined {
  const names = arr(v).filter(isObj);
  const pick = (lang: string) => names.find((n) => n.language === lang)?.text;
  const text = pick('de') ?? pick('en') ?? names[0]?.text;
  return typeof text === 'string' && text.trim() ? text.trim() : undefined;
}

/** Erster Textwert unterhalb eines Elements (Listen und Sammlungen rekursiv). */
function firstString(v: unknown, depth = 0): string | undefined {
  if (depth > 6) return undefined;
  if (typeof v === 'string') return v;
  for (const item of arr(v)) {
    const found = isObj(item) ? firstString(item.value, depth + 1) : undefined;
    if (found) return found;
  }
  return undefined;
}

/** Liest Name, Inhaltsspezifikation und Struktur; Werte werden nicht übernommen. */
export function parseTemplateFile(text: string, fileName: string): ImportResult {
  let doc: unknown;
  try {
    doc = JSON.parse(text);
  } catch {
    return { ok: false, error: 'Die Datei ist kein gültiges JSON.' };
  }
  if (!isObj(doc)) return { ok: false, error: 'Die Datei enthält kein JSON-Objekt.' };
  const env = isObj(doc.environment) ? doc.environment : doc;
  const submodels = arr(env.submodels).filter(isObj);
  if (submodels.length === 0) return { ok: false, error: 'Keine Teilmodelle gefunden – erwartet wird ein open-dpp- oder AAS-JSON.' };

  const known = new Set(TEMPLATE_SUBMODELS.map((s) => s.idShort));
  const elementsOf = (s: Json) => arr(s.submodelElements).filter(isObj);
  const header = submodels.find((s) => s.idShort === 'dppHeader');
  const specElement = header ? elementsOf(header).find((e) => e.idShort === 'contentSpecificationIds') : undefined;
  const contentSpecificationId = specElement ? firstString(specElement.value) : undefined;
  const shell = arr(env.assetAdministrationShells).find(isObj);

  return {
    ok: true,
    template: {
      fileName,
      name: displayName(shell?.displayName) ?? (typeof shell?.idShort === 'string' ? shell.idShort : fileName),
      contentSpecificationId,
      category: categoryOfSpec(contentSpecificationId),
      submodels: submodels.length,
      elements: submodels.reduce((n, s) => n + elementsOf(s).length, 0),
      known: submodels.filter((s) => typeof s.idShort === 'string' && known.has(s.idShort)).length,
    },
  };
}
