import { afterEach, describe, expect, it, vi } from 'vitest';
import { CDB_URL, cdbRequest, flattenJson, interpretResponse, parseRequestBody } from './cdbRest';

describe('parseRequestBody', () => {
  it('leer = {}', () => {
    expect(parseRequestBody('  ')).toEqual({ ok: true, body: '{}' });
  });
  it('gültiges JSON wird kompakt gesendet', () => {
    expect(parseRequestBody('{ "a": 1 }')).toEqual({ ok: true, body: '{"a":1}' });
  });
  it('ungültiges JSON wird abgelehnt, nichts gesendet', () => {
    const r = parseRequestBody('{ a: 1 }');
    expect(r.ok).toBe(false);
  });
});

describe('interpretResponse', () => {
  it('JSON 200 → ok, Daten geparst', () => {
    const r = interpretResponse('GET', 200, 'application/json; charset=utf-8', '{"x":0}', 12);
    expect(r).toMatchObject({ ok: true, kind: 'json', data: { x: 0 }, status: 200 });
    expect(r.message).toBeUndefined();
  });
  it('401/403 → Hinweis auf CONTACT-Anmeldung', () => {
    for (const s of [401, 403]) {
      const r = interpretResponse('POST', s, 'application/json', '{"error":"x"}', 5);
      expect(r.ok).toBe(false);
      expect(r.message).toMatch(/anmelden/);
    }
  });
  it('HTML statt JSON (Anmeldeseite) gilt nicht als Import', () => {
    const r = interpretResponse('GET', 200, 'text/html', '<!DOCTYPE html><html>Login</html>', 5);
    expect(r).toMatchObject({ ok: false, kind: 'text' });
    expect(r.message).toMatch(/Anmeldeseite/);
  });
  it('kaputtes JSON → Fehler statt erfundener Werte', () => {
    const r = interpretResponse('GET', 200, 'application/json', '{"a":', 5);
    expect(r).toMatchObject({ ok: false, kind: 'text' });
  });
  it('5xx ohne Inhalt (Proxy erreicht CONTACT nicht) → verständliche Meldung', () => {
    const r = interpretResponse('GET', 500, null, '', 5);
    expect(r).toMatchObject({ ok: false, kind: 'none' });
    expect(r.message).toMatch(/nicht erreichbar/);
  });
});

describe('flattenJson', () => {
  it('Pfade für Objekte und Arrays; 0, false und null bleiben Werte', () => {
    const { rows, truncated } = flattenJson({ a: { b: 0, c: [false, null] }, d: 'x', e: [], f: {} });
    expect(truncated).toBe(false);
    expect(rows).toEqual([
      { path: 'a.b', value: '0', type: 'number' },
      { path: 'a.c[0]', value: 'false', type: 'boolean' },
      { path: 'a.c[1]', value: 'null', type: 'null' },
      { path: 'd', value: 'x', type: 'string' },
      { path: 'e', value: '[]', type: 'empty' },
      { path: 'f', value: '{}', type: 'empty' },
    ]);
  });
  it('kürzt große Antworten und meldet es', () => {
    const { rows, truncated } = flattenJson(Array.from({ length: 50 }, (_, i) => i), 10);
    expect(rows).toHaveLength(10);
    expect(truncated).toBe(true);
  });
});

describe('cdbRequest', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('GET geht nur an den lokalen Proxy-Pfad, ohne Body', async () => {
    const fetchMock = vi.fn(async () => new Response('{"ok":1}', { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    const r = await cdbRequest('GET', undefined, new AbortController().signal);
    expect(r).toMatchObject({ ok: true, method: 'GET', data: { ok: 1 } });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(CDB_URL);
    expect(url).toMatch(/^\/contact-rest\/internal\/uisupport\/form\/operation\/class\/CDB_ShowObject\/cust_batteryinstance$/);
    expect(init).toMatchObject({ method: 'GET', credentials: 'same-origin', body: undefined });
  });

  it('POST sendet den JSON-Body mit Content-Type', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    await cdbRequest('POST', '{"a":1}', new AbortController().signal);
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(init).toMatchObject({ method: 'POST', body: '{"a":1}' });
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json');
  });

  it('Netzwerkfehler und Zeitüberschreitung werfen nicht, sondern melden status 0', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    const r = await cdbRequest('GET', undefined, new AbortController().signal);
    expect(r).toMatchObject({ ok: false, status: 0 });
    expect(r.message).toMatch(/Keine Verbindung/);

    const c = new AbortController();
    c.abort('timeout');
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new DOMException('aborted', 'AbortError'))));
    const t = await cdbRequest('GET', undefined, c.signal);
    expect(t.message).toMatch(/Zeitüberschreitung/);
  });
});
