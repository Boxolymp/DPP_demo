import { submodelFill } from './create';
import { passportPath } from './passport';
import { CHANNELS, channelText, channelTone, isPublished, MODE_LABEL } from './publishing';
import type { TodoView } from './regulatory/view';
import type { ChannelStatus, Finding, Highlight, Light, WorkflowDemoState } from './types';

/**
 * Kapitel „Share“ (Stufe 07, DPP bereitstellen): Befunde S01–S06 und Fazit aus dem
 * Publikationsstatus des Runs. Erfolg gilt erst nach Bestätigung (Kanalstatus „success“),
 * nie schon mit dem Abschluss eines To-dos.
 */

/** Zugriffsklassen nach Anforderung REQ-ACC-01 (Anforderungskatalog). */
export const ACCESS_CLASSES = ['öffentlich', 'berechtigtes Interesse', 'Behörden'] as const;

/** Pflicht- bzw. optionale Kanäle (Data Carrier gehört zum Hosting). */
const REQUIRED: Record<(typeof CHANNELS)[number]['key'], 'Pflicht' | 'Optional'> = {
  registry: 'Pflicht',
  hosting: 'Pflicht',
  carrier: 'Pflicht',
  dataspace: 'Optional',
};

export const channelLight = (status: ChannelStatus): Light =>
  status === 'success' ? 'green' : status === 'failed' ? 'red' : status === 'notConfigured' || status === 'simulated' ? 'grey' : 'yellow';

const channel = (run: WorkflowDemoState, key: (typeof CHANNELS)[number]['key']): Finding => {
  const def = CHANNELS.find((c) => c.key === key)!;
  const status = run.publishing[key];
  const text =
    status === 'success'
      ? channelText(def, status)
      : status === 'simulated'
        ? 'simuliert – keine echte externe Bestätigung'
        : `${channelText(def, status)} – Bestätigung steht aus`;
  return { label: def.row, value: text, tone: channelTone(status) };
};

export function shareViewsFor(run: WorkflowDemoState): Record<string, TodoView> {
  const submodels = submodelFill(run).submodels.length;
  const verified = run.publishing.verification === 'success';
  return {
    S01: {
      findings: [
        { label: 'Bereitstellungsmodell', value: MODE_LABEL[run.publishing.mode], tone: 'info' },
        ...CHANNELS.map((c) => ({ label: c.row, value: REQUIRED[c.key] })),
      ],
      summary: `Übergabe an ${MODE_LABEL[run.publishing.mode]}`,
    },
    S02: {
      findings: [
        { label: 'AAS-Struktur', value: run.aasSchemaPassed ? 'Strukturprüfung bestanden' : 'ausstehend', tone: run.aasSchemaPassed ? 'ok' : 'warn' },
        { label: 'Teilmodelle', value: `${submodels} nach IDTA 02035` },
        { label: 'DPP-Version', value: run.dppVersion ?? '–' },
      ],
      summary: run.aasSchemaPassed ? `Struktur geprüft · ${submodels} Teilmodelle` : 'Strukturprüfung ausstehend',
    },
    S03: {
      findings: [
        channel(run, 'registry'),
        { label: 'Registrierte Kennung', value: run.publishing.registry === 'simulated' ? 'keine (Simulation)' : run.product.id },         { label: 'Umfang', value: 'nur Kennung – der vollständige Pass liegt beim DPP Service' },
      ],
      summary: `EU DPP Registry: ${channelText(CHANNELS[0], run.publishing.registry)}`,
    },
    S04: {
      findings: [channel(run, 'hosting'), channel(run, 'carrier'), { label: 'Pfad der Pass-Seite', value: `/${passportPath(run.product.id)}` }],
      summary: `DPP Service: ${channelText(CHANNELS[1], run.publishing.hosting)} · QR-Code: ${channelText(CHANNELS[2], run.publishing.carrier)}`,
    },
    S05: {
      findings: [channel(run, 'dataspace'), { label: 'Zweck', value: 'B2B-Austausch im Datenraum (optional)' }],
      summary: `Catena-X: ${channelText(CHANNELS[3], run.publishing.dataspace)}`,
    },
    S06: {
      findings: [
        { label: 'Erreichbarkeit', value: verified ? 'geprüft' : 'Bestätigung steht aus', tone: verified ? 'ok' : 'warn' },
        { label: 'Zugriffsklassen', value: ACCESS_CLASSES.join(' · ') },
        { label: 'Version', value: run.dppVersion ? `${run.dppVersion} · ${run.product.revision}` : '–' },
      ],
      summary: verified ? 'Erreichbarkeit, Zugriffsrechte und Version geprüft' : 'Verifikation läuft',
    },
  };
}

export interface ShareVerdict {
  answer: 'Ja' | 'Noch nicht';
  light: Light;
  statement: string;
}

/** Fazit: Ist der Produktpass veröffentlicht? Erst nach bestätigter Verifikation „Ja“. */
export function shareVerdict(run: WorkflowDemoState): ShareVerdict {
  if (isPublished(run) && run.publishing.registry === 'simulated') {
    return {
      answer: 'Ja',
      light: 'green',
      statement: `Der Produktpass der ${run.product.name}${run.dppVersion ? ` (Version ${run.dppVersion})` : ''} ist bereitgestellt und über URL und QR-Code erreichbar. Die EU-Registry-Anmeldung ist simuliert – kein Produktivstatus.`,
    };
  }
  if (isPublished(run)) {
    return {
      answer: 'Ja',
      light: 'green',
      statement: `Der Produktpass der ${run.product.name} ist veröffentlicht${run.dppVersion ? ` (Version ${run.dppVersion})` : ''}: registriert, erreichbar und über den QR-Code abrufbar.`,
    };
  }
  return { answer: 'Noch nicht', light: 'yellow', statement: 'Die Kanäle werden bereitgestellt – veröffentlicht ist der Pass erst nach bestätigter Verifikation.' };
}

/** Mehrwert von Share auf einen Blick: aktive Pflichtkanäle, veröffentlichte Version, Zugriffsklassen. */
export function shareHighlights(run: WorkflowDemoState): Highlight[] {
  const required = CHANNELS.filter((c) => REQUIRED[c.key] === 'Pflicht');
  const active = required.filter((c) => run.publishing[c.key] === 'success').length;
  const published = isPublished(run);
  return [
    {
      value: `${active} von ${required.length}`,
      label: run.publishing.registry === 'simulated' ? 'Pflichtkanäle aktiv · Registry simuliert' : 'Pflichtkanäle aktiv',
      light: active === required.length ? 'green' : 'yellow',
    },
    { value: published ? (run.dppVersion ?? '–') : '–', label: published ? 'veröffentlichte Pass-Version' : 'noch nicht veröffentlicht' },
    { value: String(ACCESS_CLASSES.length), label: 'Zugriffsklassen geregelt' },
  ];
}

/* --- 09 Teilen (nur „Neuen Produktpass anlegen“) ------------------------------- */

/** Teilen-Kanäle: umgesetzt (aktiv) oder nur vorgesehen. Gesetzliche Zugänge hängen nicht davon ab. */
export const SHARE_CHANNELS = [
  { key: 'Link', label: 'Link kopieren', active: true },
  { key: 'QR-Code', label: 'QR-Code (SVG)', active: true },
  { key: 'Export', label: 'Export öffentliche Sicht (JSON)', active: true },
  { key: 'Stakeholder', label: 'Mit Stakeholdern teilen', active: false },
  { key: 'API', label: 'API-Zugriff', active: false },
  { key: 'Einbetten', label: 'Einbetten', active: false },
] as const;

export function sharingViewsFor(run: WorkflowDemoState): Record<string, TodoView> {
  const active = SHARE_CHANNELS.filter((c) => c.active);
  const used = run.input.shares;
  const done = run.input.confirmed.includes('share');
  return {
    T01: {
      findings: SHARE_CHANNELS.map((c) => ({ label: c.label, value: c.active ? 'verfügbar' : 'noch nicht umgesetzt', tone: c.active ? ('ok' as const) : ('neutral' as const) })),
      summary: `${active.length} Kanäle verfügbar für Version ${run.dppVersion ?? '1.0'}`,
    },
    T02: {
      findings: [
        { label: 'Genutzt', value: done ? used.join(', ') || 'keine zusätzlichen Kanäle' : 'wartet auf Sie', tone: done ? ('ok' as const) : ('warn' as const) },
        { label: 'Version', value: run.dppVersion ?? '1.0' },
      ],
      summary: done ? 'Teilen protokolliert' : 'wartet auf Ihre Auswahl',
    },
  };
}
