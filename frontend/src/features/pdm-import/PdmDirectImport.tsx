import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Badge, STATUS_LABEL } from '../../components/ui/DataValue';
import {
  CDB_SOURCE,
  CDB_PROXY_PREFIX,
  CDB_TIMEOUT_MS,
  cdbRequest,
  flattenJson,
  parseRequestBody,
  type CdbMethod,
  type CdbResult,
} from '../../lib/contact/cdbRest';

/** Eine Anfrage je Methode: neue Anfrage oder Verlassen der Seite bricht die laufende ab. */
function useCdbCall(method: CdbMethod) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CdbResult | null>(null);
  const ctrl = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      ctrl.current?.abort();
      ctrl.current = null;
    },
    [],
  );

  const run = useCallback(
    async (body?: string) => {
      ctrl.current?.abort();
      const c = new AbortController();
      ctrl.current = c;
      const timer = setTimeout(() => c.abort('timeout'), CDB_TIMEOUT_MS);
      setBusy(true);
      const r = await cdbRequest(method, body, c.signal);
      clearTimeout(timer);
      if (ctrl.current !== c) return; // abgelöst oder Seite verlassen
      ctrl.current = null;
      setResult(r);
      setBusy(false);
    },
    [method],
  );

  return { busy, result, run };
}

/** Kurze Statusmeldung für Screenreader statt der ganzen Ergebnistabelle. */
function Announce({ busy, r }: { busy: boolean; r: CdbResult | null }) {
  const text = busy ? 'Anfrage läuft' : r ? (r.ok ? `${r.method}: Antwort erhalten, HTTP ${r.status}` : `${r.method}: ${r.message ?? 'Fehler'}`) : '';
  return (
    <p className="sr-only" aria-live="polite">
      {text}
    </p>
  );
}

const TIME = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

function ResultView({ r }: { r: CdbResult }) {
  const flat = r.kind === 'json' ? flattenJson(r.data) : null;
  return (
    <div className="cdb-result">
      <p className="cdb-result__meta small">
        <span>
          {r.method} · {r.status ? `HTTP ${r.status}` : 'keine Antwort'} · {r.durationMs} ms · {TIME.format(new Date(r.receivedAt))}
        </span>
        {r.ok ? (
          <Badge tone="warn">{STATUS_LABEL.imported}</Badge>
        ) : (
          <Badge tone="open">Fehler</Badge>
        )}
      </p>
      {r.message ? <p className={`small ${r.ok ? 'muted' : 'cdb-result__error'}`}>{r.message}</p> : null}

      {flat && flat.rows.length > 0 ? (
        <div className="cdb-table__wrap">
          <table className="cdb-table">
            <caption className="sr-only">Felder der Antwort</caption>
            <thead>
              <tr>
                <th scope="col">Pfad</th>
                <th scope="col">Wert</th>
              </tr>
            </thead>
            <tbody>
              {flat.rows.map((row) => (
                <tr key={row.path}>
                  <td className="cdb-table__path">{row.path || '(Wurzel)'}</td>
                  <td className={`cdb-table__value cdb-table__value--${row.type}`}>{row.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {flat?.truncated ? <p className="small muted">Gekürzt: nur die ersten {flat.rows.length} Werte; vollständig unter „Rohantwort“.</p> : null}

      {r.text ? (
        <details className="cdb-raw" open={r.kind !== 'json'}>
          <summary>Rohantwort ({r.text.length.toLocaleString('de-DE')} Zeichen)</summary>
          <pre>{r.kind === 'json' ? JSON.stringify(r.data, null, 2) : r.text.slice(0, 20_000)}</pre>
        </details>
      ) : null}
    </div>
  );
}

/**
 * Quellsysteme → PDM → Direkt-Import: ruft die CONTACT-REST-Schnittstelle der Objektklasse
 * `cust_batteryinstance` per GET bzw. POST auf und zeigt die Antwort als ungeprüften Import.
 * Nichts wird gespeichert oder in die Fachseiten übernommen; die CONTACT-Einbettung unter „PDM“ bleibt unverändert.
 */
export function PdmDirectImport() {
  const get = useCdbCall('GET');
  const post = useCdbCall('POST');
  const [body, setBody] = useState('{}');
  const [bodyError, setBodyError] = useState<string | null>(null);
  const bodyId = useId();
  const bodyErrId = useId();

  const send = () => {
    const parsed = parseRequestBody(body);
    if (!parsed.ok) {
      setBodyError(parsed.error);
      return;
    }
    setBodyError(null);
    void post.run(parsed.body);
  };

  const takeFromGet = () => {
    if (get.result?.kind !== 'json') return;
    setBody(JSON.stringify(get.result.data, null, 2));
    setBodyError(null);
  };

  return (
    <div className="cdb">
      <section className="card cdb-source" aria-labelledby="cdb-source-title">
        <div className="card__head">
          <h2 id="cdb-source-title">Direkt-Import aus CONTACT (REST)</h2>
          <Badge tone="warn">{STATUS_LABEL.imported}</Badge>
        </div>
        <dl className="cdb-source__kv small">
          <div>
            <dt>Quellsystem</dt>
            <dd>{CDB_SOURCE.system}</dd>
          </div>
          <div>
            <dt>Objektklasse</dt>
            <dd>
              <code>{CDB_SOURCE.objectClass}</code>
            </dd>
          </div>
          <div>
            <dt>Operation</dt>
            <dd>
              <code>{CDB_SOURCE.operation}</code>
            </dd>
          </div>
          <div>
            <dt>Endpunkt</dt>
            <dd>
              <code>
                {CDB_SOURCE.upstreamOrigin}
                {CDB_SOURCE.upstreamPath}
              </code>
            </dd>
          </div>
        </dl>
        <p className="muted small">
          Abruf über den lokalen Proxy der Demo (<code>{CDB_PROXY_PREFIX}/…</code>) mit der bestehenden CONTACT-Anmeldung. Antworten sind
          ungeprüft, bleiben nur auf dieser Seite und werden weder gespeichert noch in die Fachseiten oder den Produktpass übernommen.
        </p>
      </section>

      <div className="cdb-grid">
        <section className="card cdb-call" aria-labelledby="cdb-get-title" aria-busy={get.busy}>
          <div className="card__head">
            <h2 id="cdb-get-title">
              <span className="cdb-method cdb-method--get">GET</span> Formular abrufen
            </h2>
          </div>
          <p className="muted small">Liest die Formular- bzw. Objektdaten der Operation für die Objektklasse aus CONTACT.</p>
          <div className="cdb-actions">
            <button type="button" className="btn btn--primary" onClick={() => void get.run()} disabled={get.busy}>
              {get.busy ? 'Wird abgerufen …' : 'GET senden'}
            </button>
          </div>
          <Announce busy={get.busy} r={get.result} />
          {get.result ? <ResultView r={get.result} /> : null}
        </section>

        <section className="card cdb-call" aria-labelledby="cdb-post-title" aria-busy={post.busy}>
          <div className="card__head">
            <h2 id="cdb-post-title">
              <span className="cdb-method cdb-method--post">POST</span> Anfrage senden
            </h2>
          </div>
          <label htmlFor={bodyId} className="small">
            Request-Body (JSON, wird unverändert an CONTACT gesendet)
          </label>
          <textarea
            id={bodyId}
            className="cdb-body"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={8}
            spellCheck={false}
            aria-invalid={bodyError ? true : undefined}
            aria-describedby={bodyError ? bodyErrId : undefined}
          />
          {bodyError ? (
            <p id={bodyErrId} className="small cdb-result__error">
              {bodyError}
            </p>
          ) : null}
          <div className="cdb-actions">
            <button type="button" className="btn btn--primary" onClick={send} disabled={post.busy}>
              {post.busy ? 'Wird gesendet …' : 'POST senden'}
            </button>
            <button type="button" className="btn" onClick={takeFromGet} disabled={get.result?.kind !== 'json'}>
              Body aus GET-Antwort übernehmen
            </button>
          </div>
          <Announce busy={post.busy} r={post.result} />
          {post.result ? <ResultView r={post.result} /> : null}
        </section>
      </div>
    </div>
  );
}
