/**
 * Direkter Import aus CONTACT CDB / PDM (Objektklasse `cust_batteryinstance`) über die freigegebene
 * REST-Schnittstelle der CONTACT-Instanz (127.0.0.1:8080). Der Browser spricht nur den eigenen Origin an
 * (`/contact-rest/…`); der Vite-Proxy (dev/preview, `vite.config.ts`) reicht genau diesen einen Pfad an
 * CONTACT durch. So gilt das CONTACT-Login-Cookie, und es ist kein CORS nötig.
 *
 * Antworten sind ungeprüfte Importdaten: Sie werden nur angezeigt, nicht gespeichert und nicht in
 * Fachfelder übernommen.
 */

export const CDB_SOURCE = {
  system: 'CONTACT CDB / PDM',
  objectClass: 'cust_batteryinstance',
  operation: 'CDB_ShowObject',
  /** Pfad auf der CONTACT-Instanz. */
  upstreamPath: '/internal/uisupport/form/operation/class/CDB_ShowObject/cust_batteryinstance',
  upstreamOrigin: 'http://127.0.0.1:8080',
} as const;

/** Präfix des lokalen Proxys; muss zu `vite.config.ts` passen. */
export const CDB_PROXY_PREFIX = '/contact-rest';
export const CDB_URL = `${CDB_PROXY_PREFIX}${CDB_SOURCE.upstreamPath}`;
export const CDB_TIMEOUT_MS = 20_000;

export type CdbMethod = 'GET' | 'POST';

export interface CdbResult {
  method: CdbMethod;
  ok: boolean;
  /** HTTP-Status; 0 = keine Antwort (Netzwerkfehler, Abbruch, Zeitüberschreitung). */
  status: number;
  kind: 'json' | 'text' | 'none';
  data?: unknown;
  text: string;
  /** Verständliche Meldung bei Fehlern oder Auffälligkeiten. */
  message?: string;
  durationMs: number;
  receivedAt: string;
}

/** Prüft den POST-Body. Leer = `{}`; sonst muss es gültiges JSON sein. */
export function parseRequestBody(text: string): { ok: true; body: string } | { ok: false; error: string } {
  const trimmed = text.trim();
  if (!trimmed) return { ok: true, body: '{}' };
  try {
    return { ok: true, body: JSON.stringify(JSON.parse(trimmed)) };
  } catch (e) {
    return { ok: false, error: `Kein gültiges JSON: ${e instanceof Error ? e.message : String(e)}` };
  }
}

function statusMessage(status: number): string | undefined {
  if (status === 401 || status === 403)
    return 'Nicht angemeldet oder keine Berechtigung. Bitte zuerst in CONTACT anmelden (Quellsysteme → PDM) und erneut senden.';
  if (status === 404) return 'Schnittstelle nicht gefunden (404). Pfad bzw. Objektklasse in CONTACT prüfen.';
  if (status === 405) return 'Methode von CONTACT nicht erlaubt (405).';
  if (status >= 500) return `CONTACT nicht erreichbar oder Serverfehler (${status}). Läuft die Instanz auf ${CDB_SOURCE.upstreamOrigin}?`;
  if (status >= 400) return `Anfrage von CONTACT abgelehnt (${status}).`;
  return undefined;
}

/** Wertet eine HTTP-Antwort aus, ohne etwas zu erfinden: JSON wird geparst, alles andere bleibt Text. */
export function interpretResponse(
  method: CdbMethod,
  status: number,
  contentType: string | null,
  text: string,
  durationMs: number,
  receivedAt = new Date().toISOString(),
): CdbResult {
  const base = { method, status, text, durationMs, receivedAt };
  const httpOk = status >= 200 && status < 300;
  const errorMsg = statusMessage(status);
  if (!text.trim()) {
    return { ...base, ok: httpOk, kind: 'none', message: errorMsg ?? (httpOk ? 'Antwort ohne Inhalt.' : undefined) };
  }
  const ct = (contentType ?? '').toLowerCase();
  const looksJson = ct.includes('json') || /^[[{]/.test(text.trim());
  if (looksJson) {
    try {
      return { ...base, ok: httpOk, kind: 'json', data: JSON.parse(text), message: errorMsg };
    } catch {
      return { ...base, ok: false, kind: 'text', message: errorMsg ?? 'Antwort als JSON gekennzeichnet, aber nicht lesbar.' };
    }
  }
  const html = ct.includes('html') || /^\s*<(!doctype|html)/i.test(text);
  return {
    ...base,
    ok: false,
    kind: 'text',
    message:
      errorMsg ??
      (html
        ? 'CONTACT hat HTML statt JSON geliefert – vermutlich die Anmeldeseite. Bitte in CONTACT anmelden (Quellsysteme → PDM).'
        : 'Antwort ist kein JSON.'),
  };
}

export interface FlatRow {
  path: string;
  value: string;
  type: 'string' | 'number' | 'boolean' | 'null' | 'empty';
}

/** Flacht JSON zu Pfad/Wert-Zeilen ab (Tiefensuche); `0`, `false` und `null` bleiben erhalten. */
export function flattenJson(value: unknown, limit = 400): { rows: FlatRow[]; truncated: boolean } {
  const rows: FlatRow[] = [];
  let truncated = false;
  const walk = (v: unknown, path: string) => {
    if (rows.length >= limit) {
      truncated = true;
      return;
    }
    if (v === null) rows.push({ path, value: 'null', type: 'null' });
    else if (Array.isArray(v)) {
      if (v.length === 0) rows.push({ path, value: '[]', type: 'empty' });
      else v.forEach((x, i) => walk(x, `${path}[${i}]`));
    } else if (typeof v === 'object') {
      const entries = Object.entries(v as Record<string, unknown>);
      if (entries.length === 0) rows.push({ path, value: '{}', type: 'empty' });
      else for (const [k, x] of entries) walk(x, path ? `${path}.${k}` : k);
    } else if (typeof v === 'number') rows.push({ path, value: String(v), type: 'number' });
    else if (typeof v === 'boolean') rows.push({ path, value: String(v), type: 'boolean' });
    else rows.push({ path, value: String(v), type: 'string' });
  };
  walk(value, '');
  return { rows, truncated };
}

/**
 * Ruft die Schnittstelle auf. Wirft nie: Netzwerkfehler, Abbruch und Zeitüberschreitung kommen als
 * `CdbResult` mit `status: 0` zurück. Der Aufrufer bricht über `signal` ab (Unmount, neue Anfrage, Timeout).
 */
export async function cdbRequest(method: CdbMethod, body: string | undefined, signal: AbortSignal): Promise<CdbResult> {
  const started = performance.now();
  try {
    const res = await fetch(CDB_URL, {
      method,
      headers: method === 'POST' ? { Accept: 'application/json', 'Content-Type': 'application/json' } : { Accept: 'application/json' },
      body: method === 'POST' ? body : undefined,
      credentials: 'same-origin',
      signal,
    });
    const text = await res.text();
    return interpretResponse(method, res.status, res.headers.get('content-type'), text, Math.round(performance.now() - started));
  } catch (e) {
    const durationMs = Math.round(performance.now() - started);
    const timeout = signal.aborted && signal.reason === 'timeout';
    const message = timeout
      ? `Zeitüberschreitung nach ${CDB_TIMEOUT_MS / 1000} s – CONTACT hat nicht geantwortet.`
      : signal.aborted
        ? 'Anfrage abgebrochen.'
        : `Keine Verbindung zum lokalen Proxy bzw. zu CONTACT (${e instanceof Error ? e.message : String(e)}).`;
    return { method, ok: false, status: 0, kind: 'none', text: '', message, durationMs, receivedAt: new Date().toISOString() };
  }
}
