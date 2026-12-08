import { catalog as IDTA_CATALOG, type CatalogEntry } from '../../lib/aas/adapter';
import catalogJson from '../../lib/aas/submodels.json';
import { datasetFor } from './integration/mock';
import type { ConsolidatedAttribute } from './integration/model';
import { fmtValue } from './integration/view';
import type { TodoView } from './regulatory/view';
import type { Finding, Highlight, Light, WorkflowDemoState } from './types';

/**
 * Kapitel „Create“ (Stufe 06, DPP erzeugen): Abbildung des freigegebenen Datensatzes auf
 * die sieben Teilmodelle des Batteriepasses nach IDTA 02035 (Asset Administration Shell).
 * Die Zuordnung erfolgt auf Teilmodell-Ebene; Werte stammen aus demselben Datensatz wie
 * Connect und Trust. Keine eigene AAS-Laufzeit, kein vollständiges IDTA-Schema.
 */

/** Teilmodell je Zielattribut (IDTA 02035-1 … -7). */
const SUBMODEL_OF: Record<string, CatalogEntry['idta']> = {
  'battery.uniqueIdentifier': '02035-1',
  'battery.manufacturer': '02035-1',
  'battery.manufacturingPlace': '02035-1',
  'battery.manufacturingDate': '02035-1',
  'battery.mass': '02035-1',
  'dataCarrier.identifierLink': '02035-1',
  'evidence.testReports': '02035-2',
  'evidence.cellChemistry': '02035-2',
  'battery.carbonFootprint.total': '02035-3',
  'battery.carbonFootprint.phases': '02035-3',
  'battery.carbonFootprint.class': '02035-3',
  'battery.ratedCapacity': '02035-4',
  'battery.nominalVoltage': '02035-4',
  'battery.expectedLifetimeCycles': '02035-4',
  'battery.temperatureRange': '02035-4',
  'component.housing.mass': '02035-4',
  'battery.status': '02035-5',
  'battery.stateOfHealth': '02035-5',
  'battery.chemistry': '02035-6',
  'battery.hazardousSubstances': '02035-6',
  'battery.criticalRawMaterials': '02035-6',
  'battery.cathodeComposition': '02035-6',
  'battery.anodeElectrolyteComposition': '02035-6',
  'battery.dismantlingInformation': '02035-7',
  'battery.spareParts': '02035-7',
  'battery.safetyInstructions': '02035-7',
  'battery.endOfLifeInformation': '02035-7',
};

export const TEMPLATE = { name: 'Batteriepass nach IDTA 02035', catalogVersion: catalogJson.catalogVersion };

/** Wert für den Pass: vorhanden oder – bei Widerspruch – der Wert der führenden Quelle (wie in Trust festgelegt). */
function passValue(a: ConsolidatedAttribute): string | null {
  if (a.status === 'available' && a.value !== null) return fmtValue(a.value, a.unit);
  if (a.status === 'conflicting') {
    const lead = a.alternatives.find((x) => x.sourceId === a.sourceId);
    return lead ? fmtValue(lead.value, lead.unit) : null;
  }
  return null;
}

export interface SubmodelFill {
  entry: CatalogEntry;
  /** Abgebildete Attribute mit Wert bzw. „ohne Wert“. */
  fields: { label: string; value: string | null; pendingCalculation: boolean }[];
  filled: number;
  light: Light;
}

/** Befüllung der sieben Teilmodelle aus dem Datensatz des Runs. */
export function submodelFill(run: WorkflowDemoState): { submodels: SubmodelFill[]; unmapped: string[] } {
  const attrs = datasetFor(run).consolidatedAttributes;
  const submodels = IDTA_CATALOG.map((entry) => {
    const fields = attrs
      .filter((a) => SUBMODEL_OF[a.targetAttribute] === entry.idta)
      .map((a) => ({ label: a.label, value: passValue(a), pendingCalculation: a.status === 'calculation_required' }));
    const filled = fields.filter((f) => f.value !== null).length;
    const light: Light =
      fields.length && filled === fields.length
        ? 'green'
        : filled > 0
          ? 'yellow'
          : fields.length && fields.every((f) => f.pendingCalculation)
            ? 'grey'
            : 'red';
    return { entry, fields, filled, light };
  });
  const unmapped = attrs.filter((a) => !SUBMODEL_OF[a.targetAttribute]).map((a) => a.label);
  return { submodels, unmapped };
}

const FILL_TONE: Record<Light, Finding['tone']> = { green: 'ok', yellow: 'warn', grey: 'active', red: 'open' };

const fillText = (s: SubmodelFill) =>
  s.light === 'grey' ? `${s.fields.length} Felder – Berechnung folgt` : `${s.filled} von ${s.fields.length} Feldern mit Wert`;

/** Detailbefunde C01–C05 (Mitte) zum Datenstand des Runs. */
export function createViewsFor(run: WorkflowDemoState): Record<string, TodoView> {
  const { submodels, unmapped } = submodelFill(run);
  const fields = submodels.reduce((n, s) => n + s.fields.length, 0);
  const empty = submodels.flatMap((s) => s.fields.filter((f) => f.value === null).map((f) => f.label));
  return {
    C01: {
      findings: [
        { label: 'Vorlage', value: TEMPLATE.name, tone: 'info' },
        { label: 'Teilmodelle', value: String(submodels.length) },
        { label: 'Vorlagenkatalog', value: `Stand ${TEMPLATE.catalogVersion}` },
      ],
      summary: `${TEMPLATE.name} · ${submodels.length} Teilmodelle`,
    },
    C02: {
      findings: [
        ...submodels.map((s) => ({ label: `${s.entry.idta} ${s.entry.name}`, value: `${s.fields.length} Datenpunkte` })),
        { label: 'Ohne Teilmodell', value: unmapped.length ? unmapped.join(', ') : 'keine', tone: unmapped.length ? 'warn' : 'ok' },
      ],
      summary: `${fields} Datenpunkte auf ${submodels.length} Teilmodelle abgebildet`,
    },
    C03: {
      findings: submodels.map((s) => ({ label: `${s.entry.idta} ${s.entry.idShort}`, value: `${s.entry.semanticIds[0]} · Vorlage ${s.entry.templateVersion}` })),
      summary: `${submodels.length} Semantic IDs aus der Vorlage übernommen`,
    },
    C04: {
      findings: submodels.map((s) => ({ label: `${s.entry.idta} ${s.entry.name}`, value: fillText(s), tone: FILL_TONE[s.light] })),
      summary: `${submodels.filter((s) => s.light === 'green').length} von ${submodels.length} Teilmodellen vollständig befüllt`,
    },
    C05: {
      findings: [
        { label: 'Struktur', value: `${submodels.length} Teilmodelle mit Semantic ID aus der Vorlage`, tone: 'ok' },
        { label: 'Pflichtfelder ohne Wert', value: empty.length ? empty.join(', ') : 'keine', tone: empty.length ? 'warn' : 'ok' },
        { label: 'Prüfumfang', value: 'Teilmodell-Ebene – kein vollständiges IDTA-Schema' },
      ],
      summary: `Struktur gültig · ${empty.length} Felder ohne Wert`,
    },
  };
}

export interface CreateVerdict {
  answer: 'Ja';
  light: Light;
  statement: string;
  /** Felder ohne Wert, die nachgeliefert bzw. berechnet werden. */
  empty: string[];
}

/** Fazit: Ist der Produktpass erzeugt? (Nach der Strukturprüfung C05.) */
export function createVerdict(run: WorkflowDemoState): CreateVerdict {
  const { submodels } = submodelFill(run);
  const empty = submodels.flatMap((s) => s.fields.filter((f) => f.value === null).map((f) => f.label));
  const version = run.dppVersion ? ` (Version ${run.dppVersion})` : '';
  return {
    answer: 'Ja',
    light: 'green',
    statement: `Der Produktpass der ${run.product.name}${version} ist als Asset Administration Shell erzeugt – bereit für ${run.scenario === 'newPassport' ? '07 Prüfen & freigeben' : '05 Share'}${
      empty.length ? `; ${empty.length} Felder ohne Wert werden nachgeliefert` : ''
    }.`,
    empty,
  };
}

/** Mehrwert von Create auf einen Blick: Teilmodelle, befüllte Felder, erzeugte Pass-Version. */
export function createHighlights(run: WorkflowDemoState): Highlight[] {
  const { submodels } = submodelFill(run);
  const fields = submodels.reduce((n, s) => n + s.fields.length, 0);
  const filled = submodels.reduce((n, s) => n + s.filled, 0);
  return [
    { value: String(submodels.length), label: 'Teilmodelle nach IDTA 02035 als AAS erzeugt' },
    { value: `${filled} von ${fields}`, label: 'Datenfeldern mit Wert befüllt', light: filled === fields ? 'green' : 'yellow' },
    { value: run.dppVersion ?? '–', label: 'Pass-Version' },
  ];
}
