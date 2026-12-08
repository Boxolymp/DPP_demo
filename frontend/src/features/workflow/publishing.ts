import type { IconName } from '../../components/ui/Icon';
import type { ChannelStatus, CockpitTone, PublishingMode, WorkflowDemoState, WorkspaceRow } from './types';

type ChannelKey = 'registry' | 'hosting' | 'carrier' | 'dataspace';

interface ChannelDef {
  key: ChannelKey;
  /** Kachelname (Abschlussübersicht). */
  label: string;
  /** Zeilenname (Publikationsstatus). */
  row: string;
  icon: IconName;
  /** Text bei simuliertem Erfolg. */
  ok: string;
}

/** Simuliert: im Demonstrator ausgeführt, ohne echte externe Bestätigung. */
export const SIMULATED_TEXT = 'simuliert';

/** Bereitstellungskanäle nach references/07-publishing.png und 08-completed.png. */
export const CHANNELS: readonly ChannelDef[] = [
  { key: 'registry', label: 'EU Registry', row: 'EU DPP Registry (Registrierung)', icon: 'globe', ok: 'registriert' },
  { key: 'hosting', label: 'DPP Service', row: 'DPP Hosting (Bereitstellung)', icon: 'box', ok: 'online' },
  { key: 'carrier', label: 'QR-Code', row: 'Data Carrier (QR-Code)', icon: 'qr', ok: 'aktiv' },
  { key: 'dataspace', label: 'Catena-X', row: 'Datenraum (Catena-X, optional)', icon: 'link', ok: 'verbunden' },
];

const STATUS_TEXT: Record<Exclude<ChannelStatus, 'success'>, string> = {
  pending: 'ausstehend',
  simulated: SIMULATED_TEXT,
  running: 'läuft',
  failed: 'fehlgeschlagen',
  notConfigured: 'nicht konfiguriert',
};

const STATUS_TONE: Record<ChannelStatus, CockpitTone> = {
  pending: 'warn',
  running: 'info',
  success: 'ok',
  simulated: 'info',
  failed: 'open',
  notConfigured: 'neutral',
};

export function channelText(def: ChannelDef, status: ChannelStatus): string {
  return status === 'success' ? def.ok : STATUS_TEXT[status];
}

export const channelTone = (status: ChannelStatus): CockpitTone => STATUS_TONE[status];

export const MODE_LABEL: Record<PublishingMode, string> = {
  buy: 'BUY · DPP-Provider',
  make: 'MAKE · Open Source',
};

/** Publikation gilt erst nach erfolgreicher (simulierter) Verifikation als abgeschlossen. */
export const isPublished = (s: WorkflowDemoState): boolean => s.publishing.verification === 'success';

/** Publikationsstatus aus dem Run-Zustand – nie vor der Aktion als erfolgreich. */
export function publishingRows(s: WorkflowDemoState): WorkspaceRow[] {
  return [
    {
      label: 'AAS-Erzeugung & Validierung',
      value: s.aasSchemaPassed ? 'Bestanden' : 'ausstehend',
      tone: s.aasSchemaPassed ? 'ok' : 'warn',
    },
    ...CHANNELS.map((c) => ({
      label: c.row,
      value: channelText(c, s.publishing[c.key]),
      tone: channelTone(s.publishing[c.key]),
    })),
  ];
}

interface AccessDef {
  label: string;
  icon: IconName;
  text: string;
  /** Kanal, dessen Status als Chip gezeigt wird. */
  channel?: ChannelKey;
}

/** Zugriffskanäle & Endpunkte; keine echte URL (Spec §5.7: nur Platzhalter ohne Navigation). */
export const ACCESS: readonly AccessDef[] = [
  { label: 'Öffentlicher Zugriff', icon: 'link', text: 'Öffentliche DPP-URL (über QR-Code erreichbar)', channel: 'hosting' },
  { label: 'B2B-Zugriff', icon: 'users', text: 'Rollenbasiert (z. B. OEM, Lieferant, Recycler)' },
  { label: 'Data Carrier', icon: 'qr', text: 'QR-Code (am Produkt / auf Verpackung)', channel: 'carrier' },
  { label: 'Datenraum', icon: 'link', text: 'Catena-X', channel: 'dataspace' },
];
