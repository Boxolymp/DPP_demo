import type { IconName } from '../../components/ui/Icon';

/** Nummerierte Hauptschritte des DPP-Prozesses (03/05 sind Ausnahmezweige). */
export type StepId = '01' | '02' | '03' | '04' | '05' | '06' | '07';
export type StageId = StepId | 'start' | 'published';

export type StepStatus = 'pending' | 'active' | 'waiting' | 'completed' | 'notRequired' | 'failed';
export type Scenario = 'happy' | 'missingData' | 'conflict';
export type PublishingMode = 'buy' | 'make';
export type ChannelStatus = 'pending' | 'running' | 'success' | 'failed' | 'notConfigured';

/** Ton für Status-Chips; getrennt vom FieldStatus der Fachseiten. */
export type CockpitTone = 'ok' | 'warn' | 'open' | 'info' | 'neutral' | 'active';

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
  openConflicts: number;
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
  /** Läuft gerade eine simulierte Verarbeitung (Button gesperrt). */
  busy: boolean;
  events: WorkflowEvent[];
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
  /** Ausführender Agent (Worker-ID). */
  agent: string;
  text: string;
  /** Hervorgehobener Gegenstand der Aufgabe. */
  bold?: string;
  /** IDs der Datenknoten (rechts), die diese Aufgabe nutzt – erhalten den grünen Strang. */
  sources?: string[];
  tag?: string;
  tagTone?: CockpitTone;
  /** Momentaufnahme im aktiven Schritt (wie im Vorbild); ohne Angabe erledigt. */
  live?: 'running' | 'open';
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
  /** Auftrag vom Workflowmanagement. */
  assignment: string;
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
  primaryAction: string;
}

export interface WorkspaceRow {
  label: string;
  value: string;
  tone?: CockpitTone;
  icon?: IconName;
}

/** Inhalt eines Tabs im rechten Arbeitsplatz. */
export interface TabPanel {
  title?: string;
  /** plain: Wert als Text + Statuskreis (Vorbild 01); chip: Wert als Status-Chip. */
  style?: 'plain' | 'chip';
  rows: WorkspaceRow[];
  attentionTitle?: string;
  attention?: WorkspaceRow[];
  note?: string;
  /** Inhalt erst nach Abschluss des Schritts; vorher dieser Hinweis. */
  pendingUntilDone?: string;
}

export interface StepWorkspace {
  title: string;
  tabs: string[];
  /** Produkt-Unterkarte (Quelle, z. B. "Produktstammblatt · PDM · Rev. 03"). */
  source?: { label: string; sub: string };
  /** Angaben in der Produktkarte; Standard: Produkt-ID, Produktgruppe, Revision. */
  productMeta?: { label: string; value: string }[];
  /** Echte Tab-Inhalte; ohne Eintrag zeigt der Tab die Standardliste. */
  panels?: Record<string, TabPanel>;
  /** Überschrift der Hauptliste (z. B. "Relevante Produktinformationen"). */
  rowsTitle?: string;
  headline?: { text: string; sub: string; tone: CockpitTone };
  rows: WorkspaceRow[];
  /** Zweite Gruppe mit Warn-Charakter (z. B. "Fehlende Kontextinformationen"). */
  attentionTitle?: string;
  attention?: WorkspaceRow[];
  note?: string;
}
