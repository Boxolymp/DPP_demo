import { DEMO_PRODUCT } from './fixtures';
import { REG_ASSESSMENT } from './regulatory/mock';
import type {
  PublishingMode,
  Scenario,
  StageId,
  StepId,
  StepStatus,
  WorkflowDemoState,
  WorkflowEvent,
} from './types';

export type WorkflowAction =
  | { type: 'reset'; scenario?: Scenario }
  | { type: 'select'; stage: StageId }
  | { type: 'setMode'; mode: PublishingMode }
  | { type: 'advance' };

/** Ausnahmezweige starten offen; nicht genutzte werden am Ende "nicht benötigt" (Spec §4). */
const INITIAL_STATUS: Record<StepId, StepStatus> = {
  '01': 'pending',
  '02': 'pending',
  '03': 'pending',
  '04': 'pending',
  '05': 'pending',
  '06': 'pending',
  '07': 'pending',
};

let runSeq = 0;
let eventSeq = 0;

function evId(): string {
  eventSeq += 1;
  return `ev-${eventSeq}`;
}

/** Zeitstempel; eine Sequenz innerhalb einer Aktion wird sekundenweise gestaffelt. */
function stamp(offsetSec = 0): string {
  return new Date(Date.now() + offsetSec * 1000).toLocaleTimeString('de-DE', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

type EventSpec = [step: StageId, message: string, detail?: string, level?: WorkflowEvent['level']];

/** Baut eine Ereignisfolge einer Aktion (in Reihenfolge, gestaffelte Zeitstempel). */
function events(...specs: EventSpec[]): WorkflowEvent[] {
  return specs.map(([step, message, detail, level = 'success'], i) => ({
    id: evId(),
    step,
    timestamp: stamp(i),
    level,
    message,
    detail,
  }));
}

export function initWorkflow(scenario: Scenario = 'happy'): WorkflowDemoState {
  runSeq += 1;
  return {
    runId: `run-${Date.now()}-${runSeq}`,
    scenario,
    activeStep: 'start',
    selectedStep: 'start',
    status: { ...INITIAL_STATUS },
    product: {
      id: DEMO_PRODUCT.id,
      name: DEMO_PRODUCT.name,
      group: DEMO_PRODUCT.group,
      revision: DEMO_PRODUCT.revision,
    },
    openGaps: scenario === 'missingData' ? 2 : 0,
    openConflicts: scenario === 'conflict' ? 1 : 0,
    qualityGatePassed: false,
    releaseGranted: false,
    aasSchemaPassed: false,
    publishing: {
      mode: 'buy',
      registry: 'pending',
      hosting: 'pending',
      carrier: 'pending',
      dataspace: 'pending',
      verification: 'pending',
    },
    events: events(['start', 'Prozessinstanz initialisiert', `${DEMO_PRODUCT.name} · Prozessinstanz`, 'info']),
    simulated: true,
  };
}

/**
 * Deterministische Prozesslogik der Simulation (fachlich, ohne Taktung).
 * `advance` schließt den aktiven Schritt ab und wählt den nächsten; ausgelöst
 * wird es nur von der Präsentationssteuerung (presentation.ts) nach dem
 * letzten To-do einer Stufe. `select` lässt Daten und Fortschritt unberührt.
 */
export function workflowReducer(state: WorkflowDemoState, action: WorkflowAction): WorkflowDemoState {
  switch (action.type) {
    case 'reset':
      return initWorkflow(action.scenario ?? state.scenario);

    case 'select':
      if (action.stage === state.selectedStep) return state;
      return { ...state, selectedStep: action.stage };

    case 'setMode':
      return { ...state, publishing: { ...state.publishing, mode: action.mode } };

    case 'advance':
      return advance(state);

    default:
      return state;
  }
}

function go(
  state: WorkflowDemoState,
  patch: Partial<WorkflowDemoState>,
  statusPatch: Partial<Record<StepId, StepStatus>>,
  next: StageId,
  newEvents: WorkflowEvent[],
): WorkflowDemoState {
  return {
    ...state,
    ...patch,
    status: { ...state.status, ...statusPatch },
    activeStep: next,
    selectedStep: next,
    events: [...state.events, ...newEvents],
  };
}

function advance(state: WorkflowDemoState): WorkflowDemoState {
  switch (state.activeStep) {
    case 'start':
      return go(state, {}, { '01': 'active' }, '01', events(['01', 'DPP-Prozess ausgelöst', 'Neues Produkt · Marktfreigabe']));

    case '01':
      return go(
        state,
        { requirementsVersion: REG_ASSESSMENT.catalogVersion },
        { '01': 'completed', '02': 'active' },
        '02',
        events(['01', 'Anforderungskatalog erstellt', `${REG_ASSESSMENT.catalogVersion} · Policy Automation`]),
      );

    case '02': {
      if (state.openGaps > 0) {
        return go(
          state,
          {},
          { '02': 'completed', '03': 'active' },
          '03',
          events(
            ['02', 'Vollständigkeitsprüfung: Pflichtdaten fehlen', `${state.openGaps} offene Datenpunkte`, 'warning'],
            ['03', 'Nachforderung erzeugt', 'Supplier Portal', 'info'],
          ),
        );
      }
      return go(
        state,
        { dataSnapshotId: 'raw-480' },
        { '02': 'completed', '04': 'active' },
        '04',
        events(['02', 'Vollständigkeitsprüfung bestanden', 'Rohdaten im Staging referenziert']),
      );
    }

    case '03':
      // Simulierte Lieferantenantwort: Lücken geschlossen, zurück zu 02.
      return go(
        state,
        { openGaps: 0 },
        { '03': 'completed', '02': 'active' },
        '02',
        events(
          ['03', 'Lieferantenantwort eingegangen', 'Supplier Portal'],
          ['02', 'Erneute Zusammenführung', 'zurück zu „Produktdaten zusammenführen“', 'info'],
        ),
      );

    case '04': {
      if (state.openConflicts > 0) {
        return go(
          state,
          {},
          { '04': 'active', '05': 'active' },
          '05',
          events(
            ['04', 'Nicht eindeutiger Konflikt erkannt', 'Gehäusemasse PDM ↔ Lieferant', 'warning'],
            ['05', 'Eskalation an Fachbereich', 'Abweichung prüfen · Mensch', 'info'],
          ),
        );
      }
      return go(
        state,
        { qualityGatePassed: true, releaseGranted: true },
        { '04': 'completed', '06': 'active' },
        '06',
        events(['04', 'Qualitätsprüfung bestanden', 'alle konfigurierten Prüfregeln · Datenstand freigegeben']),
      );
    }

    case '05':
      // Dokumentierte Entscheidung: Konflikt aufgelöst, zurück zu 04.
      return go(
        state,
        { openConflicts: 0 },
        { '05': 'completed', '04': 'active' },
        '04',
        events(
          ['05', 'Entscheidung dokumentiert', 'belegter Wert 40 kg · PDM Rev. 03'],
          ['04', 'Erneute Qualitätsprüfung', 'zurück zu „Qualität & Plausibilität prüfen“', 'info'],
        ),
      );

    case '06':
      return go(
        state,
        { aasSchemaPassed: true, dppVersion: '1.0' },
        { '06': 'completed', '07': 'active' },
        '07',
        events(['06', 'AAS-Struktur erzeugt', 'Strukturprüfung bestanden · DPP v1.0 vorbereitet']),
      );

    case '07': {
      const unused: Partial<Record<StepId, StepStatus>> = {};
      if (state.status['03'] !== 'completed') unused['03'] = 'notRequired';
      if (state.status['05'] !== 'completed') unused['05'] = 'notRequired';
      return go(
        state,
        {
          publishing: {
            mode: state.publishing.mode,
            registry: 'success',
            hosting: 'success',
            carrier: 'success',
            dataspace: 'success',
            verification: 'success',
          },
        },
        { '07': 'completed', ...unused },
        'published',
        events(
          ['07', 'AAS-DPP bereitgestellt', 'Asset Administration Shell mit DPP-Daten'],
          ['07', 'Kennung bei der EU DPP Registry registriert', 'Registry-Kennung vergeben'],
          ['07', 'DPP-URL erzeugt und verknüpft', 'mit Data Carrier verknüpft'],
          ['07', 'QR-Code zugeordnet', 'Data Carrier · Vorschau'],
          ['07', 'Zugriffsrechte gesetzt', 'öffentlich / berechtigt / behördlich'],
          ['07', 'Datenraum-Anbindung aktiviert', 'optional, Catena-X', 'info'],
          ['07', 'Erreichbarkeit geprüft', 'DPP Service erreichbar'],
          ['07', 'Version 1.0 veröffentlicht', `Revision: ${DEMO_PRODUCT.revision}`],
          ['published', 'An Workflow zurückgespielt: Produktpass veröffentlicht'],
        ),
      );
    }

    case 'published':
      return state; // Übersicht löst keine erneute Publikation aus.

    default:
      return state;
  }
}
