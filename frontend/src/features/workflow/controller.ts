import { manifestHash } from './dppPath';
import { pdmProductById, productFor } from './fixtures';
import { assessmentFor } from './regulatory/mock';
import type {
  ApprovalDecision,
  PublishingMode,
  Scenario,
  StageId,
  StepId,
  StepStatus,
  TaskInput,
  UserTaskId,
  WorkflowDemoState,
  WorkflowEvent,
} from './types';

export type WorkflowAction =
  | { type: 'reset'; scenario?: Scenario }
  | { type: 'select'; stage: StageId }
  | { type: 'setMode'; mode: PublishingMode }
  | { type: 'advance' }
  /** Aufgabe des Menschen bestätigt (Szenario „Neuen Produktpass anlegen“), ggf. mit Eingaben. */
  | { type: 'confirm'; task: UserTaskId; input?: TaskInput }
  /** 07 Review & Approve: Änderungen anfordern oder ablehnen (mit Begründung); Freigabe über `confirm`. */
  | { type: 'decide'; decision: Exclude<ApprovalDecision, 'approve'>; comment: string };

/** Ereignis je bestätigter Aufgabe: Meldung und Ergänzung (nach Übernahme der Eingaben). */
function confirmEvent(task: UserTaskId, s: WorkflowDemoState, templateChanged: boolean): [string, string] {
  const setup = s.input.setup;
  switch (task) {
    case 'configure':
      return ['Pass-Entwurf konfiguriert', `${setup?.name ?? '–'} · Konfiguration v1 · Status Entwurf · durch Sie`];
    case 'product': {
      const p = pdmProductById(setup?.productId);
      return ['Produkt gebunden', `${p ? `${p.name} · ${p.revision}` : '–'}${setup?.instanceId ? ` · ${setup.instanceId}` : ''} · durch Sie`];
    }
    case 'matching':
      return templateChanged
        ? ['Regulatorische Baseline übernommen, Template angepasst', `${setup?.templateName ?? '–'} · durch Sie`]
        : ['Regulatorische Baseline übernommen', 'Konfiguration geprüft · durch Sie'];
    case 'approve':
      return ['Zur Veröffentlichung freigegeben', `Version 1.0 · Prüfsumme ${manifestHash(s)} · durch Sie`];
    case 'share':
      return ['Teilen abgeschlossen', s.input.shares.length ? `${s.input.shares.join(', ')} · durch Sie` : 'keine zusätzlichen Kanäle · durch Sie'];
    default:
      return CONFIRM_EVENT[task];
  }
}

const CONFIRM_EVENT: Record<'complete' | 'send' | 'accept' | 'create' | 'publish', [string, string]> = {
  complete: ['Datenlücke bearbeitet, Nachforderung gestartet', 'manuelle Erfassung protokolliert · durch Sie'],
  send: ['Anfrage freigegeben und gesendet', 'Supplier Portal · durch Sie'],
  accept: ['Lieferantenwerte übernommen', 'geprüft · durch Sie'],
  create: ['DPP-Erzeugung ausgelöst', 'Version 1.0 · durch Sie'],
  publish: ['Veröffentlichung gestartet', 'Pilot · Registry simuliert · durch Sie'],
};

const DECISION_EVENT: Record<Exclude<ApprovalDecision, 'approve'>, string> = {
  changes: 'Änderungen angefordert',
  reject: 'Version abgelehnt',
};

/** Der Ausnahmezweig 03 startet offen; nicht genutzt wird er am Ende "nicht benötigt" (Spec §4). */
const INITIAL_STATUS: Record<StepId, StepStatus> = {
  binding: 'pending',
  '01': 'pending',
  '02': 'pending',
  '03': 'pending',
  '04': 'pending',
  '06': 'pending',
  review: 'pending',
  '07': 'pending',
  sharing: 'pending',
};

/** Stufen, die nur „Neuen Produktpass anlegen“ durchläuft; sonst am Ende „nicht benötigt“. */
const NEW_ONLY: readonly StepId[] = ['binding', 'review', 'sharing'];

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
  const product = productFor(scenario);
  const isNew = scenario === 'newPassport';
  return {
    runId: `run-${Date.now()}-${runSeq}`,
    scenario,
    activeStep: 'start',
    selectedStep: 'start',
    status: { ...INITIAL_STATUS },
    product: {
      id: product.id,
      name: product.name,
      group: product.group,
      revision: product.revision,
    },
    // Neuer Zelllieferant S-21: zwei Datenpunkte liefert er erst auf Nachforderung (Stufe 03).
    openGaps: isNew ? 2 : 0,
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
    events: events(['start', 'Prozessinstanz initialisiert', isNew ? 'Produktpass anlegen · Ausgangsbasis offen' : `${product.name} · Prozessinstanz`, 'info']),
    input: { confirmed: [], manual: {}, approvals: [], shares: [] },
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

    case 'confirm': {
      if (state.scenario !== 'newPassport' || state.input.confirmed.includes(action.task)) return state;
      const patch = action.input?.setup;
      const prev = state.input.setup;
      const setup = patch ? ({ ...prev, ...patch } as WorkflowDemoState['input']['setup']) : prev;
      const next: WorkflowDemoState = {
        ...state,
        input: {
          ...state.input,
          confirmed: [...state.input.confirmed, action.task],
          manual: { ...state.input.manual, ...action.input?.manual },
          shares: action.input?.shares ?? state.input.shares,
          ...(setup ? { setup } : {}),
        },
      };
      if (action.task === 'approve') {
        next.input.approvals = [...state.input.approvals, { decision: 'approve', comment: '', hash: manifestHash(next) }];
      }
      const [message, detail] = confirmEvent(action.task, next, !!prev && !!patch?.templateId && patch.templateId !== prev.templateId);
      return { ...next, events: [...state.events, ...events([state.activeStep, message, detail])] };
    }

    case 'decide': {
      if (state.scenario !== 'newPassport' || state.input.confirmed.includes('approve') || !action.comment.trim()) return state;
      const record = { decision: action.decision, comment: action.comment.trim(), hash: manifestHash(state) };
      return {
        ...state,
        input: { ...state.input, approvals: [...state.input.approvals, record] },
        events: [...state.events, ...events([state.activeStep, DECISION_EVENT[action.decision], `${record.comment} · durch Sie`, 'warning'])],
      };
    }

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
      // Neuer Pass: nach der Konfiguration (01) folgt die Produktwahl (02) als eigene Stufe.
      if (state.scenario === 'newPassport') {
        return go(state, {}, { binding: 'active' }, 'binding', events(['start', 'Pass-Entwurf angelegt', `${state.input.setup?.name ?? 'Entwurf'} · Konfiguration v1`]));
      }
      return go(state, {}, { '01': 'active' }, '01', events(['01', 'DPP-Prozess ausgelöst', 'Neues Produkt · Marktfreigabe']));

    case 'binding':
      return go(
        state,
        {},
        { binding: 'completed', '01': 'active' },
        '01',
        events(['01', 'Produktpass-Anlage gestartet', `${state.product.name} · ${state.input.setup?.name ?? 'Entwurf'}`]),
      );

    case '01': {
      const version = assessmentFor(state.scenario).catalogVersion;
      return go(
        state,
        { requirementsVersion: version },
        { '01': 'completed', '02': 'active' },
        '02',
        events(['01', 'Anforderungskatalog erstellt', `${version} · Policy Automation`]),
      );
    }

    case '02': {
      if (state.openGaps > 0) {
        return go(
          state,
          {},
          { '02': 'completed', '03': 'active' },
          '03',
          events(
            ['02', 'Vollständigkeitsprüfung: Lieferantendaten fehlen', `${state.openGaps} offene Datenpunkte`, 'warning'],
            ['03', 'Nachforderung angestoßen', 'Supplier S-21 · Supplier Portal', 'info'],
          ),
        );
      }
      return go(
        state,
        { dataSnapshotId: `raw-${state.product.id}` },
        { '02': 'completed', '04': 'active' },
        '04',
        events(['02', 'Vollständigkeitsprüfung bestanden', 'Rohdaten im Staging referenziert']),
      );
    }

    case '03':
      // Lieferantenantwort eingegangen: Lücken geschlossen, zurück zu 02.
      return go(
        state,
        { openGaps: 0 },
        { '03': 'completed', '02': 'active' },
        '02',
        events(
          ['03', 'Lieferantenantwort eingegangen', 'Supplier S-21 · 2 Datenpunkte'],
          ['02', 'Erneute Zusammenführung', 'zurück zu „Produktdaten zusammenführen“', 'info'],
        ),
      );

    case '04':
      return go(
        state,
        { qualityGatePassed: true, releaseGranted: true },
        { '04': 'completed', '06': 'active' },
        '06',
        events(['04', 'Qualitätsprüfung bestanden', 'alle konfigurierten Prüfregeln · Datenstand freigegeben']),
      );

    case '06':
      // Neuer Pass: erzeugte Version geht zuerst in die Prüfung & Freigabe (eigene Stufe).
      if (state.scenario === 'newPassport') {
        return go(
          state,
          { aasSchemaPassed: true, dppVersion: '1.0' },
          { '06': 'completed', review: 'active' },
          'review',
          events(['06', 'Version 1.0 erzeugt', 'Strukturprüfung bestanden · Kandidat bereit zur Prüfung']),
        );
      }
      return go(
        state,
        { aasSchemaPassed: true, dppVersion: '1.0' },
        { '06': 'completed', '07': 'active' },
        '07',
        events(['06', 'AAS-Struktur erzeugt', 'Strukturprüfung bestanden · DPP v1.0 vorbereitet']),
      );

    case 'review':
      return go(
        state,
        {},
        { review: 'completed', '07': 'active' },
        '07',
        events(['review', 'Freigabe an Version gebunden', 'Version 1.0 · bereit zur Veröffentlichung']),
      );

    case '07': {
      const unused: Partial<Record<StepId, StepStatus>> = {};
      if (state.status['03'] !== 'completed') unused['03'] = 'notRequired';
      // Neuer Pass: Registry und Datenraum ohne echte externe Bestätigung → „simuliert“ (nie „registriert“);
      // danach folgt Teilen (09) als eigene Stufe.
      if (state.scenario === 'newPassport') {
        return go(
          state,
          {
            publishing: {
              mode: state.publishing.mode,
              registry: 'simulated',
              hosting: 'success',
              carrier: 'success',
              dataspace: 'simulated',
              verification: 'success',
            },
          },
          { '07': 'completed', sharing: 'active', ...unused },
          'sharing',
          events(
            ['07', 'AAS-DPP bereitgestellt', 'Pass-Seite des Demonstrators'],
            ['07', 'EU-Registry: Registrierung simuliert', 'keine echte Registrierung, keine Registry-Kennung', 'info'],
            ['07', 'DPP-URL erzeugt und mit QR-Code verknüpft', 'Data Carrier'],
            ['07', 'Zugriffstest bestanden', 'öffentliche Sicht ohne geschützte Felder'],
            ['07', 'Datenraum-Anbindung simuliert', 'optional, Catena-X', 'info'],
            ['07', 'Version 1.0 bereitgestellt (simulierte Veröffentlichung)', `Revision: ${state.product.revision}`],
          ),
        );
      }
      for (const id of NEW_ONLY) unused[id] = 'notRequired';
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
          ['07', 'Version 1.0 veröffentlicht', `Revision: ${state.product.revision}`],
          ['published', 'An Workflow zurückgespielt: Produktpass veröffentlicht'],
        ),
      );
    }

    case 'sharing':
      return go(
        state,
        {},
        { sharing: 'completed' },
        'published',
        events(['published', 'Simulierte Veröffentlichung abgeschlossen', `kein Produktivstatus · geteilt: ${state.input.shares.join(', ') || 'keine zusätzlichen Kanäle'}`]),
      );

    case 'published':
      return state; // Übersicht löst keine erneute Publikation aus.

    default:
      return state;
  }
}
