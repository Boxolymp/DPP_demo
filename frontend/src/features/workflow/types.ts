import type { IconName } from '../../components/ui/Icon';

/**
 * Stufen des DPP-Prozesses (03 ist der Ausnahmezweig „Daten nachfordern“). `binding` (Produkt
 * wählen), `review` (Prüfen & Freigeben) und `sharing` (Teilen) durchläuft nur das Szenario
 * „Neuen Produktpass anlegen“; die Konfiguration läuft dort in `start`.
 */
export type StepId = 'binding' | '01' | '02' | '03' | '04' | '06' | 'review' | '07' | 'sharing';
export type StageId = StepId | 'start' | 'published';

export type StepStatus = 'pending' | 'active' | 'waiting' | 'completed' | 'notRequired' | 'failed';
export type Scenario = 'happy' | 'newPassport';
/**
 * Entscheidungen des Menschen im Szenario „Neuen Produktpass anlegen“ (DPP-Pfad 01–09): Das
 * System prüft und schlägt vor, der Mensch entscheidet und gibt frei. Weiter geht es erst nach
 * der Bestätigung.
 */
export type UserTaskId =
  | 'configure'
  | 'product'
  | 'matching'
  | 'complete'
  | 'send'
  | 'accept'
  | 'create'
  | 'approve'
  | 'publish'
  | 'share';

/** Einstieg in 01 Configure DPP. */
export type StartMode = 'template' | 'scratch' | 'copy';

/**
 * Konfiguration des Pass-Entwurfs (01) und Produktbindung (02). Kategorie als Schlüssel der
 * Batteriekategorie. Aus einem bestehenden DPP wird nur die Konfiguration übernommen, nie
 * Produktwerte, Kennungen, Freigaben oder Registry-IDs.
 */
export interface PassSetup {
  start: StartMode;
  templateId?: string;
  templateName?: string;
  templateCategory?: string;
  /** Template aus einer importierten Datei (nur Name und Struktur, keine Werte). */
  importFile?: string;
  importSummary?: string;
  /** Quelle der Konfiguration bei „Aus bestehendem DPP“. */
  copyFrom?: string;
  name: string;
  purpose: string;
  /** Freiwillige bzw. vertragliche Zusatzmodule. */
  modules: string[];
  environment: 'pilot' | 'production';
  productId?: string;
  /** Einzelbatterie (Seriennummer aus ERP/MES), falls bereits erzeugt. */
  instanceId?: string;
}

export type ApprovalDecision = 'approve' | 'changes' | 'reject';

export interface ApprovalRecord {
  decision: ApprovalDecision;
  comment: string;
  /** Prüfsumme der geprüften Version. */
  hash: string;
}

/** Eingaben beim Bestätigen einer Aufgabe. */
export interface TaskInput {
  /** Manuell erfasste Werte je Zielattribut (z. B. "battery.safetyInstructions"). */
  manual?: Record<string, string>;
  setup?: Partial<PassSetup>;
  /** Genutzte Teilen-Kanäle (09 Share). */
  shares?: string[];
}

export type PublishingMode = 'buy' | 'make';
/** `simulated`: im Demonstrator ausgeführt, ohne echte externe Bestätigung (z. B. EU-Registry). */
export type ChannelStatus = 'pending' | 'running' | 'success' | 'simulated' | 'failed' | 'notConfigured';

/** Ton für Status-Chips; getrennt vom FieldStatus der Fachseiten. */
export type CockpitTone = 'ok' | 'warn' | 'open' | 'info' | 'neutral' | 'active';

/** Ampel der Ergebnisspalten; Bedeutung je Schritt (Understand: Betroffenheit, Connect: Datenstatus). */
export type Light = 'red' | 'yellow' | 'grey' | 'green';

/** Kennzahl „Was dieser Schritt liefert“ oben in der Ergebnisspalte (erst nach Abschluss der Stufe). */
export interface Highlight {
  value: string;
  label: string;
  light?: Light;
}

export interface WorkflowEvent {
  id: string;
  step: StageId;
  timestamp: string;
  level: 'info' | 'success' | 'warning' | 'error';
  message: string;
  /** Ergänzung in Klammern, z. B. "(optional, Catena-X)". */
  detail?: string;
  sourceRef?: string;
}

export interface WorkflowDemoState {
  runId: string;
  scenario: Scenario;
  activeStep: StageId;
  /** Nur zur Ansicht ausgewählter Schritt; ändert den Fortschritt nicht. */
  selectedStep: StageId;
  status: Record<StepId, StepStatus>;
  product: { id: string; name: string; group: string; revision: string };
  requirementsVersion?: string;
  dataSnapshotId?: string;
  openGaps: number;
  qualityGatePassed: boolean;
  releaseGranted: boolean;
  aasSchemaPassed: boolean;
  dppVersion?: string;
  publishing: {
    mode: PublishingMode;
    registry: ChannelStatus;
    hosting: ChannelStatus;
    carrier: ChannelStatus;
    dataspace: ChannelStatus;
    verification: ChannelStatus;
  };
  events: WorkflowEvent[];
  /** Eingaben des Menschen (nur im Szenario „Neuen Produktpass anlegen“ genutzt). */
  input: {
    confirmed: UserTaskId[];
    /** Manuell erfasste Werte je Zielattribut (z. B. "battery.safetyInstructions"). */
    manual: Record<string, string>;
    /** Konfiguration und Produktbindung (01, 02). */
    setup?: PassSetup;
    /** Entscheidungen in 07 Review & Approve (Historie, letzte zuerst nicht garantiert). */
    approvals: ApprovalRecord[];
    /** Genutzte Teilen-Kanäle (09 Share). */
    shares: string[];
  };
  simulated: boolean;
}

/* --- Darstellungsmodell für Mittel- und rechtes Panel (aus Fixtures) --- */

/** Ergebnis-/Zielkarte unter dem Hub (z. B. Registry, Service, Datenraum). */
export interface HubNode {
  label: string;
  sublabel?: string;
  icon: IconName;
  tone?: CockpitTone;
  badge?: string;
}

export type WorkerKind = 'agent' | 'service' | 'human';

/** Eintrag in "Was das System gerade tut", z. B. "Produktstammblatt öffnen:" + "Battery X-200". */
export interface AgentTask {
  /** Stabile To-do-ID (z. B. "R01"), falls es Detailbefunde gibt. */
  id?: string;
  /** Ausführender Agent (Worker-ID). */
  agent: string;
  text: string;
  /** Hervorgehobener Gegenstand der Aufgabe. */
  bold?: string;
  /** IDs der Datenknoten (rechts), die diese Aufgabe nutzt – erhalten den grünen Strang. */
  sources?: string[];
  tag?: string;
  tagTone?: CockpitTone;
  /** Aufgabe des Menschen: Der Ablauf hält hier an, bis sie bestätigt ist. */
  userTask?: UserTaskId;
}

/** Einzelbefund in der Inline-Detailansicht eines To-dos. */
export interface Finding {
  label: string;
  value: string;
  tone?: CockpitTone;
}

export type AgentTone = 'violet' | 'blue' | 'green' | 'orange';

/** Agent bzw. Service links im Hub; klickbar, filtert die Aufgabenliste. */
export interface Worker {
  id: string;
  label: string;
  sublabel?: string;
  kind: WorkerKind;
  tone?: AgentTone;
}

/** Datenquelle bzw. Zielsystem rechts im Hub. */
export interface DataNode {
  id: string;
  label: string;
  sublabel?: string;
  icon: IconName;
  badge?: string;
  /** In diesem Schritt nicht genutzt bzw. nicht aktiv (ausgegraut). */
  muted?: boolean;
}

export interface StepDetail {
  /** Titel des Mittelpanels, z. B. "Policy Automation – Anforderungen bestimmen". */
  title: string;
  icon: IconName;
  /** Ton des Kopf-Punkts (gelb bei KI-Schritten, blau bei System …). */
  headTone: CockpitTone;
  hubTitle: string;
  hubSublabel: string;
  hubIcon: IconName;
  /** Spaltenüberschriften über dem Hub (variieren je Schritt). */
  workersLabel: string;
  dataLabel: string;
  workers: Worker[];
  data: DataNode[];
  /** Systemweite Aufgabenliste in Ausführungsreihenfolge. */
  tasks: AgentTask[];
  /** Kleine Funktions-Icons unter dem Hub (optional, z. B. Zugriff/Prüfung …). */
  hubFooter?: { label: string; icon: IconName }[];
  /** Ergebniskarten / Zielsysteme unter dem Hub (optional). */
  resultCards?: HubNode[];
  /** Erfolgsbanner unter dem Hub (z. B. Abschlussübersicht). */
  banner?: string;
  /** Zusätzlich das kumulierte Ereignisprotokoll des Runs zeigen (Abschluss). */
  showEventLog?: boolean;
}

export interface WorkspaceRow {
  label: string;
  value: string;
  tone?: CockpitTone;
}

export interface StepWorkspace {
  title: string;
  tabs: string[];
  /** Produkt-Unterkarte (Quelle, z. B. "Produktstammblatt · PDM · Rev. 03"). */
  source?: { label: string; sub: string };
  /** Überschrift der Hauptliste (z. B. "Relevante Produktinformationen"). */
  rowsTitle?: string;
  headline?: { text: string; sub: string; tone: CockpitTone };
  rows: WorkspaceRow[];
  /** Zweite Gruppe mit Warn-Charakter (z. B. "Fehlende Kontextinformationen"). */
  attentionTitle?: string;
  attention?: WorkspaceRow[];
  note?: string;
}
