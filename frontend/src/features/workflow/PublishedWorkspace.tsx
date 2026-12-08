import { Icon } from '../../components/ui/Icon';
import { STEP_WORKSPACE, productFor, workspaceFor } from './fixtures';
import { EventLog, Rows } from './parts';
import { isLocalOnly, passportUrl, publicRoot } from './passport';
import { ACCESS, CHANNELS, channelText, channelTone, isPublished, publishingRows } from './publishing';
import { QrCode } from './QrCode';
import type { WorkflowDemoState } from './types';

/** Rechter Arbeitsplatz im Endzustand nach references/08-completed.png. */

function ChannelTiles({ state }: { state: WorkflowDemoState }) {
  return (
    <ul className="wf-tiles">
      {CHANNELS.map((c) => {
        const status = state.publishing[c.key];
        return (
          <li key={c.key} className="wf-tile">
            <span className="wf-tile__head">
              <Icon name={c.icon} size={18} />
              {c.label}
            </span>
            <span className={`wf-chip wf-chip--${channelTone(status)}`}>
              {status === 'success' && <Icon name="check" size={13} />} {channelText(c, status)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function AccessList({ state }: { state: WorkflowDemoState }) {
  return (
    <ul className="wf-access">
      {ACCESS.map((a) => {
        const def = a.channel ? CHANNELS.find((c) => c.key === a.channel) : undefined;
        const status = a.channel ? state.publishing[a.channel] : undefined;
        return (
          <li key={a.label} className="wf-access__item">
            <Icon name={a.icon} size={18} />
            <strong>{a.label}</strong>
            <span className="wf-access__text">{a.text}</span>
            {def && status && (
              <span className={`wf-chip wf-chip--${channelTone(status)}`}>{channelText(def, status)}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function PassportCard({ state }: { state: WorkflowDemoState }) {
  const published = isPublished(state);
  return (
    <section className="wf-passport" aria-label={`Digitaler Produktpass – ${state.product.name}`}>
      <h3>Digitaler Produktpass – {state.product.name}</h3>
      <div className="wf-passport__main">
        <img className="wf-passport__img" src={productFor(state.scenario).image} alt="" width="160" height="110" loading="lazy" />
        <dl className="wf-kv">
          <div><dt>Produkt-ID:</dt><dd>{state.product.id}</dd></div>
          <div><dt>Produktgruppe:</dt><dd>{state.product.group}</dd></div>
          <div><dt>Revision:</dt><dd>{state.product.revision}</dd></div>
          <div><dt>DPP-Version:</dt><dd>{state.dppVersion ?? '–'}</dd></div>
          <div>
            <dt>Veröffentlichung:</dt>
            <dd>
              <span className={`wf-chip wf-chip--${published ? 'ok' : 'warn'}`}>
                {published && <Icon name="check" size={13} />} {published ? 'erfolgreich' : 'ausstehend'}
              </span>
            </dd>
          </div>
        </dl>
      </div>
      <h3 className="wf-passport__sub">Zugriffskanäle & Endpunkte</h3>
      <AccessList state={state} />
    </section>
  );
}

/** Großer, scanbarer QR-Code auf die mobile Pass-Seite – erst nach bestätigter Veröffentlichung. */
function PassportQr({ state }: { state: WorkflowDemoState }) {
  if (!isPublished(state)) return null;
  const url = passportUrl(publicRoot(), state.product.id);
  return (
    <section className="wf-qr" aria-label="QR-Code zum Produktpass">
      <QrCode value={url} label={`QR-Code: Produktpass ${state.product.name} auf dem Smartphone öffnen`} />
      <p className="wf-qr__title">Mit dem Smartphone scannen</p>
      <a className="wf-qr__url" href={url} target="_blank" rel="noreferrer">{url}</a>
      {isLocalOnly(url) && (
        <p className="wf-qr__warn">
          Diese Adresse erreicht nur dieser Rechner. Für Smartphones den Demonstrator über seine Netzwerk- oder Serveradresse
          öffnen oder VITE_PUBLIC_BASE_URL setzen.
        </p>
      )}
    </section>
  );
}

function SuccessBox({ state }: { state: WorkflowDemoState }) {
  const ws = workspaceFor(state, 'published');
  if (!isPublished(state) || !ws.headline) return null;
  return (
    <div className="wf-success">
      <span className="wf-check" aria-hidden="true"><Icon name="check" size={16} /></span>
      <div>
        <strong>{ws.headline.text}</strong>
        <p>{ws.headline.sub}</p>
      </div>
    </div>
  );
}

export function PublishedTab({ tab, state }: { tab: string; state: WorkflowDemoState }) {
  const note = STEP_WORKSPACE.published.note;
  switch (tab) {
    case 'Publizierung':
      return (
        <>
          <ChannelTiles state={state} />
          <Rows rows={publishingRows(state)} />
        </>
      );
    case 'Zugriff':
      return <AccessList state={state} />;
    case 'Audit':
      return <EventLog events={state.events} />;
    default:
      return (
        <>
          <PassportQr state={state} />
          <ChannelTiles state={state} />
          <PassportCard state={state} />
          <SuccessBox state={state} />
          {note && <p className="wf-ws__note">{note}</p>}
        </>
      );
  }
}
