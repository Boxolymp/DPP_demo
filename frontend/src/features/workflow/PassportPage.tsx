import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { DemoNote, Logo } from '../../app/shell/AppShell';
import { Icon } from '../../components/ui/Icon';
import {
  LEVEL_ORDER,
  PASSPORT_ID,
  passportUrl,
  publicPassport,
  publicRoot,
  type PassportEvent,
  type PassportLevel,
  type PassportSection,
} from './passport';
import { QrCode, qrSvgMarkup } from './QrCode';

/**
 * Öffentliche Pass-Seite (Ziel des QR-Codes im Schritt „Produktpass veröffentlicht“), fürs
 * Smartphone gebaut, auf dem Desktop zweispaltig. Kopf mit Bild, Kennungen, Adresse und QR-Code;
 * darunter Ebenenfilter, die Reiter „Produktpass“ und „Historie“ und aufklappbare Abschnitte.
 * Zeigt nur öffentliche Angaben; keine Navigation, keine Sidebar.
 */

type Tab = 'dpp' | 'history';

/**
 * Zwischenablage; über http (z. B. Smartphone im lokalen Netz) fehlt die Clipboard-API,
 * dann über ein kurz eingefügtes Textfeld.
 */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = document.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.opacity = '0';
    document.body.appendChild(field);
    field.select();
    const ok = document.execCommand('copy');
    field.remove();
    return ok;
  }
}

function Section({ section, open, onToggle }: { section: PassportSection; open: boolean; onToggle: () => void }) {
  const bodyId = `pp-sec-${section.id}`;
  return (
    <section className="pp-acc">
      <h3 className="pp-acc__h">
        <button type="button" className="pp-acc__btn" aria-expanded={open} aria-controls={bodyId} onClick={onToggle}>
          <span className="pp-acc__chev" aria-hidden="true"><Icon name="chevron" size={16} /></span>
          <span className="pp-acc__icon" aria-hidden="true"><Icon name={section.icon} size={20} /></span>
          <span className="pp-acc__title">{section.title}</span>
          <span className="pp-acc__count">{section.rows.length}</span>
        </button>
      </h3>
      <dl className="pp-acc__body" id={bodyId} hidden={!open}>
        {section.rows.map((r) => (
          <div key={r.label} className={r.available ? undefined : 'is-open'}>
            <dt>{r.label}</dt>
            <dd>{r.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function HistoryItem({ event }: { event: PassportEvent }) {
  const [showData, setShowData] = useState(false);
  const dataId = `pp-ev-${event.id}`;
  return (
    <li className="pp-ev">
      <span className="pp-ev__dot" aria-hidden="true" />
      <div className="pp-ev__body">
        <h3 className="pp-ev__title">{event.title}</h3>
        {event.when && <p className="pp-ev__when">{event.when}</p>}
        {event.lines.map((l) => (
          <p key={l} className="pp-ev__line">{l}</p>
        ))}
        <button type="button" className="pp-link-btn" aria-expanded={showData} aria-controls={dataId} onClick={() => setShowData((v) => !v)}>
          {showData ? 'Ereignisdaten ausblenden' : 'Ereignisdaten anzeigen'}
        </button>
        {showData && <pre className="pp-ev__json" id={dataId}>{JSON.stringify(event.data, null, 2)}</pre>}
      </div>
    </li>
  );
}

export function PassportPage() {
  const { passportId } = useParams();
  const passport = useMemo(() => (passportId === PASSPORT_ID ? publicPassport() : null), [passportId]);
  const url = useMemo(() => passportUrl(publicRoot(), passportId ?? PASSPORT_ID), [passportId]);
  const [level, setLevel] = useState<PassportLevel | 'all'>('all');
  const [tab, setTab] = useState<Tab>('dpp');
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const [copied, setCopied] = useState('');

  if (!passport) {
    return (
      <div className="pp">
        <header className="pp__top"><Logo /><DemoNote /></header>
        <main className="pp__main pp__main--narrow">
          <h1 className="pp__title">Produktpass nicht gefunden</h1>
          <p className="pp__muted">Zu dieser Kennung ist kein Produktpass hinterlegt.</p>
          <Link to="/">Zum Showroom</Link>
        </main>
      </div>
    );
  }

  const levels = LEVEL_ORDER.filter((l) => passport.sections.some((s) => s.rows.some((r) => r.level === l)));
  const sections = passport.sections
    .map((s) => ({ ...s, rows: level === 'all' ? s.rows : s.rows.filter((r) => r.level === level) }))
    .filter((s) => s.rows.length > 0);
  const allOpen = sections.length > 0 && sections.every((s) => open.has(s.id));
  const toggle = (id: string) =>
    setOpen((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const copyLink = async () => {
    setCopied((await copyText(url)) ? 'Link kopiert' : 'Kopieren nicht möglich – Link bitte manuell kopieren');
  };
  const downloadQr = () => {
    const href = URL.createObjectURL(new Blob([qrSvgMarkup(url)], { type: 'image/svg+xml' }));
    const a = document.createElement('a');
    a.href = href;
    a.download = `DPP-${passport.id}-QR.svg`;
    a.click();
    URL.revokeObjectURL(href);
  };

  return (
    <div className="pp">
      <header className="pp__top">
        <Logo />
        <DemoNote />
      </header>
      <main className="pp__main">
        <div className="pp__media">
          <img className="pp__img" src={passport.image} alt={passport.name} width="480" height="330" />
        </div>

        <section className="pp__head" aria-labelledby="pp-title">
          <h1 id="pp-title" className="pp__title">{passport.name}</h1>
          <p className="pp__desc">{passport.description}</p>
          <ul className="pp__ids" aria-label="Kennungen">
            {passport.identifiers.map((i) => (
              <li key={i.label}>{i.label} | {i.value}</li>
            ))}
          </ul>
          <a className="pp__url" href={url}>{url}</a>
          <div className="pp__qr">
            <QrCode value={url} label={`QR-Code zum Produktpass ${passport.name}`} />
            <div className="pp__qr-actions">
              <button type="button" className="pp-round" onClick={copyLink} aria-label="Link kopieren" title="Link kopieren">
                <Icon name="link" size={18} />
              </button>
              <button type="button" className="pp-round" onClick={downloadQr} aria-label="QR-Code herunterladen" title="QR-Code herunterladen (SVG)">
                <Icon name="download" size={18} />
              </button>
            </div>
          </div>
          <p className="sr-only" aria-live="polite">{copied}</p>
          {copied && <p className="pp__toast" aria-hidden="true">{copied}</p>}
        </section>

        <aside className="pp__filter" aria-labelledby="pp-filter-title">
          <h2 id="pp-filter-title" className="pp__filter-title">Ebene filtern</h2>
          <p className="pp__muted">Angaben werden auf verschiedenen Ebenen geführt. Filtern Sie nach Modell, Komponente, Werk oder Einzelstück.</p>
          <div className="pp__chips">
            {(['all', ...levels] as const).map((l) => (
              <button key={l} type="button" className="pp-chip" aria-pressed={level === l} onClick={() => setLevel(l)}>
                {l === 'all' ? 'Alle' : l === 'Instanz' ? 'Einzelstück' : l}
              </button>
            ))}
          </div>
        </aside>

        <section className="pp__content">
          <div className="pp__tabs-row">
            <div className="pp__tabs" role="tablist" aria-label="Ansicht">
              <button type="button" role="tab" id="pp-tab-dpp" aria-selected={tab === 'dpp'} aria-controls="pp-panel-dpp" className="pp-tab" onClick={() => setTab('dpp')}>
                Produktpass
              </button>
              <button type="button" role="tab" id="pp-tab-history" aria-selected={tab === 'history'} aria-controls="pp-panel-history" className="pp-tab" onClick={() => setTab('history')}>
                Historie
              </button>
            </div>
            {tab === 'dpp' && (
              <button type="button" className="pp-ghost" onClick={() => setOpen(allOpen ? new Set() : new Set(sections.map((s) => s.id)))}>
                {allOpen ? 'Alle zuklappen' : 'Alle aufklappen'}
              </button>
            )}
          </div>

          {tab === 'dpp' ? (
            <div role="tabpanel" id="pp-panel-dpp" aria-labelledby="pp-tab-dpp">
              {sections.map((s) => (
                <Section key={s.id} section={s} open={open.has(s.id)} onToggle={() => toggle(s.id)} />
              ))}
            </div>
          ) : (
            <div role="tabpanel" id="pp-panel-history" aria-labelledby="pp-tab-history">
              <ol className="pp-history">
                {passport.history.map((e) => (
                  <HistoryItem key={e.id} event={e} />
                ))}
              </ol>
            </div>
          )}
          <p className="pp__foot">Öffentliche Angaben · Zugriffsklasse „öffentlich“</p>
        </section>
      </main>
    </div>
  );
}
