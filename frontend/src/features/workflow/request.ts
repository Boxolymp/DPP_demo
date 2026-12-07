import { DATA_REQUIREMENTS, SUPPLIER_GAPS, SUPPLIER_RESPONSE } from './integration/mock';
import { fmtValue } from './integration/view';
import { fmtDate } from './regulatory/model';
import type { TodoView } from './regulatory/view';
import type { Highlight, Light, WorkflowDemoState } from './types';

/**
 * Kapitel „Connect“, Ausnahmezweig 03 (Daten nachfordern) im Szenario „Neuen Produktpass
 * anlegen“: Der neue Zelllieferant S-21 liefert zwei Datenpunkte erst auf Anfrage. Befunde
 * N01–N07 und Ergebnis aus denselben Datenanforderungen und Rohdaten wie Stufe 02.
 */

export const REQUEST = {
  supplier: 'Supplier S-21',
  component: 'Zellen (LFP)',
  channel: 'Supplier Portal',
  owner: 'Einkauf / Lieferantenmanagement',
  format: 'strukturierte Eingabe im Supplier Portal, Nachweis als Dokument',
  deadline: '2026-12-14',
} as const;

export interface RequestedItem {
  label: string;
  target: string;
  blocking: boolean;
}

/** Angefragte Datenpunkte (Bezeichnung und Pflichtcharakter aus den Datenanforderungen). */
export const REQUESTED: RequestedItem[] = SUPPLIER_GAPS.map((target) => {
  const dr = DATA_REQUIREMENTS.find((r) => r.targetAttribute === target)!;
  return { label: dr.label, target, blocking: !!dr.blockingIfMissing };
});

const requested = (run: WorkflowDemoState) => run.input.confirmed.includes('send');

/** Antwort des Lieferanten: dieselben Rohdatensätze, die Stufe 02 danach übernimmt. */
export const RESPONSE = SUPPLIER_RESPONSE.map(({ record, target }) => ({
  objectId: record.objectId,
  label: DATA_REQUIREMENTS.find((dr) => dr.targetAttribute === target)?.label ?? record.field,
  value: fmtValue(record.value, record.unit),
}));

export function requestViewsFor(run: WorkflowDemoState): Record<string, TodoView> {
  const sent = requested(run);
  return {
    N01: {
      findings: REQUESTED.map((i) => ({ label: i.label, value: i.blocking ? 'fehlt – blockiert die Übergabe' : 'fehlt', tone: i.blocking ? 'open' : 'warn' })),
      summary: `${REQUESTED.length} Datenpunkte fehlen`,
    },
    N02: {
      findings: [
        { label: 'Zuständig', value: `${REQUEST.supplier} · ${REQUEST.component}` },
        { label: 'Intern verantwortlich', value: REQUEST.owner },
        { label: 'Grundlage', value: 'Stücklistenposition Zelle ↔ Lieferantenteil S-21-CELL' },
      ],
      summary: `${REQUEST.supplier} liefert ${REQUESTED.length} Datenpunkte`,
    },
    N03: {
      findings: [
        { label: 'Zugang', value: `${REQUEST.channel} für ${REQUEST.supplier} freigeschaltet`, tone: 'ok' },
        { label: 'Sichtbarkeit', value: 'nur Anfragen zu diesem Produkt – keine Daten anderer Lieferanten' },
      ],
      summary: `${REQUEST.supplier} im ${REQUEST.channel} freigeschaltet`,
    },
    N04: {
      findings: [
        ...REQUESTED.map((i) => ({ label: i.label, value: 'angefragt' })),
        { label: 'Format', value: REQUEST.format },
        { label: 'Frist', value: fmtDate(REQUEST.deadline) },
      ],
      summary: `Anfrage vorbereitet · Frist ${fmtDate(REQUEST.deadline)}`,
    },
    N05: {
      findings: [
        { label: 'Freigabe', value: sent ? 'von Ihnen gesendet' : 'steht aus', tone: sent ? 'ok' : 'warn' },
        { label: 'Zustellung', value: REQUEST.channel },
        { label: 'Frist', value: fmtDate(REQUEST.deadline) },
      ],
      summary: sent ? `Anfrage zugestellt · Frist ${fmtDate(REQUEST.deadline)}` : 'Anfrage noch nicht gesendet',
    },
    N06: {
      findings: RESPONSE.map((r) => ({ label: r.label, value: `${r.value} · ${r.objectId}`, tone: 'ok' as const })),
      summary: `Antwort mit ${RESPONSE.length} Werten eingegangen`,
    },
    N07: {
      findings: [{ label: 'Weiter mit', value: 'Schritt 02 – Produktdaten zusammenführen (erneuter Durchlauf)', tone: 'active' }],
      summary: 'Eingang an Schritt 02 gemeldet',
    },
  };
}

export interface RequestVerdict {
  answer: 'Ja' | 'Noch nicht';
  light: Light;
  statement: string;
}

/** Fazit: Sind die angefragten Daten eingegangen? Erst nach dem Eingang (N06) „Ja“. */
export function requestVerdict(received: boolean): RequestVerdict {
  return received
    ? { answer: 'Ja', light: 'green', statement: `${REQUEST.supplier} hat geantwortet. Schritt 02 übernimmt die Werte – Sie prüfen sie dort vor der Übernahme.` }
    : { answer: 'Noch nicht', light: 'yellow', statement: `Die Anfrage an ${REQUEST.supplier} läuft – Frist ${fmtDate(REQUEST.deadline)}.` };
}

export function requestHighlights(run: WorkflowDemoState): Highlight[] {
  return [
    { value: String(REQUESTED.length), label: `Datenpunkte bei ${REQUEST.supplier} angefragt` },
    { value: requested(run) ? 'gesendet' : 'offen', label: 'Anfrage (von Ihnen freigegeben)', light: requested(run) ? 'green' : 'yellow' },
    { value: `${REQUESTED.length} von ${REQUESTED.length}`, label: 'Datenpunkten geliefert', light: 'green' },
  ];
}
