import { useEffect, useState } from 'react';
import { Icon } from '../../components/ui/Icon';
import { DEMO_PRODUCT, STEP_WORKSPACE } from './fixtures';
import { IntegrationResult } from './IntegrationResult';
import { Rows } from './parts';
import type { StageView } from './presentation';
import { PublishedTab } from './PublishedWorkspace';
import { CreateResult } from './CreateResult';
import { RegulatoryResult } from './RegulatoryResult';
import { ShareResult } from './ShareResult';
import { TrustResult } from './TrustResult';
import type { PublishingMode, StageId, WorkflowDemoState } from './types';
import { PanelNo } from './IntroSlot';

const PENDING_TEXT: Record<StageView['mode'], string> = {
  preview: 'Vorschau – Ergebnisse liegen erst nach Ausführung dieses Schritts vor.',
  ready: 'Bereit – Ergebnisse erscheinen nach Abschluss dieser Stufe.',
  live: 'In Bearbeitung – Ergebnisse erscheinen nach Abschluss der To-dos.',
  done: '',
};

export function ProductWorkspace({
  stage,
  run,
  view,
  modeOpen,
  onMode,
}: {
  stage: StageId;
  run: WorkflowDemoState;
  view: StageView;
  /** Bereitstellungsoption wählbar (Share bereit, nicht gestartet). */
  modeOpen: boolean;
  onMode: (m: PublishingMode) => void;
}) {
  const ws = STEP_WORKSPACE[stage];
  const [tab, setTab] = useState(0);
  // Beim Wechsel des betrachteten Schritts den ersten Tab aktivieren.
  useEffect(() => setTab(0), [stage]);

  const endView = stage === 'published';
  // Ergebnisse erst nach Abschluss der Stufe (keine vorweggenommenen Befunde).
  const visible = stage === 'start' || view.mode === 'done';
  const rows = visible ? ws.rows : ws.rows.map((r) => ({ label: r.label, value: 'ausstehend', tone: 'neutral' as const }));
  const headline = visible ? ws.headline : undefined;

  return (
    <section className="wf-panel wf-panel--workspace" aria-label={ws.title}>
      <header className="wf-panel__head">
        <PanelNo no={3} />
        <span className="wf-panel__hicon"><Icon name={stage === '01' ? 'scale' : stage === '02' ? 'database' : stage === '04' ? 'shield' : stage === '05' ? 'users' : stage === '07' ? 'globe' : 'box'} size={18} /></span>
        <h2>{ws.title}</h2>
        <span className="wf-panel__context">{run.product.name}</span>
      </header>

      {stage === '01' ? (
        <RegulatoryResult run={run} view={view} />
      ) : stage === '02' ? (
        <IntegrationResult run={run} view={view} />
      ) : stage === '04' || stage === '05' ? (
        <TrustResult stage={stage} run={run} view={view} />
      ) : stage === '06' ? (
        <CreateResult run={run} view={view} modeOpen={modeOpen} onMode={onMode} />
      ) : stage === '07' ? (
        <ShareResult run={run} view={view} modeOpen={modeOpen} onMode={onMode} />
      ) : (
        <div className="wf-ws">
          {!endView && (
            <div className="wf-product">
              {ws.source && (
                <div className="wf-product__source">
                  <Icon name="doc" size={26} />
                  <div>
                    <strong>
                      {ws.source.label} <Icon name="link" size={15} />
                    </strong>
                    <small>{ws.source.sub}</small>
                  </div>
                </div>
              )}
              <div className="wf-product__main">
                <img className="wf-product__img" src={DEMO_PRODUCT.image} alt="" width="92" height="64" loading="lazy" />
                <div>
                  <strong>{run.product.name}</strong>
                  <span className="wf-product__meta"><span className="wf-product__key">Produkt-ID:</span> {run.product.id}</span>
                  <span className="wf-product__meta"><span className="wf-product__key">Produktgruppe:</span> {run.product.group}</span>
                  <span className="wf-product__meta"><span className="wf-product__key">Revision:</span> {run.product.revision}</span>
                </div>
              </div>
            </div>
          )}

          <div className="wf-tabs" role="tablist" aria-label="Ansichten">
            {ws.tabs.map((t, i) => (
              <button
                key={t}
                type="button"
                role="tab"
                id={`wf-tab-${stage}-${i}`}
                aria-selected={i === tab}
                aria-controls={`wf-tabpanel-${stage}`}
                className={`wf-tab${i === tab ? ' is-active' : ''}`}
                onClick={() => setTab(i)}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="wf-ws__body" id={`wf-tabpanel-${stage}`} role="tabpanel" aria-labelledby={`wf-tab-${stage}-${tab}`}>
            {endView ? (
              <PublishedTab tab={ws.tabs[tab]} state={run} />
            ) : (
              <>
                <p className="wf-ws__view">Ansicht: {ws.tabs[tab]}</p>
                {!visible && (
                  <p className="wf-ws__preview">
                    <Icon name={view.mode === 'preview' ? 'eye' : 'clock'} size={14} /> {PENDING_TEXT[view.mode]}
                  </p>
                )}

                {headline && (
                  <div className={`wf-headline wf-headline--${headline.tone}`}>
                    <Icon name={headline.tone === 'ok' ? 'check' : 'info'} size={18} />
                    <div>
                      <strong>{headline.text}</strong>
                      <small>{headline.sub}</small>
                    </div>
                  </div>
                )}

                {ws.rowsTitle && <h3 className="wf-ws__group">{ws.rowsTitle}</h3>}
                <Rows rows={rows} />

                {visible && ws.attention && (
                  <>
                    <h3 className="wf-ws__group wf-ws__group--warn">{ws.attentionTitle}</h3>
                    <Rows rows={ws.attention} />
                  </>
                )}

                {visible && ws.note && <p className="wf-ws__note">{ws.note}</p>}
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
