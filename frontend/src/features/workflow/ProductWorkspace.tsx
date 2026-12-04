import { useEffect, useState } from 'react';
import { Icon } from '../../components/ui/Icon';
import { DEMO_PRODUCT, STEP_WORKSPACE } from './fixtures';
import { IntegrationResult } from './IntegrationResult';
import { Rows } from './parts';
import type { StageView } from './presentation';
import { PublishedTab } from './PublishedWorkspace';
import { isPublished, MODE_LABEL, publishingRows } from './publishing';
import { RegulatoryResult } from './RegulatoryResult';
import type { PublishingMode, StageId, StepWorkspace, WorkflowDemoState } from './types';
import { PanelNo } from './IntroSlot';

/** Schritt 07 leitet Status und Kopfzeile aus dem Run ab (nie vorab "registriert"). */
function stepView(stage: StageId, state: WorkflowDemoState): Pick<StepWorkspace, 'rows' | 'headline'> {
  const ws = STEP_WORKSPACE[stage];
  if (stage !== '07') return ws;
  const mode = MODE_LABEL[state.publishing.mode];
  return {
    rows: publishingRows(state),
    headline: isPublished(state)
      ? { text: 'DPP bereitgestellt (simuliert)', sub: `Bereitstellungsmodell: ${mode} · DPP v${state.dppVersion}`, tone: 'ok' }
      : { text: 'Bereitstellung vorbereitet', sub: `Bereitstellungsmodell: ${mode} · noch nicht veröffentlicht`, tone: 'info' },
  };
}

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
  onMode,
}: {
  stage: StageId;
  run: WorkflowDemoState;
  view: StageView;
  onMode: (m: PublishingMode) => void;
}) {
  const ws = STEP_WORKSPACE[stage];
  const [tab, setTab] = useState(0);
  // Beim Wechsel des betrachteten Schritts den ersten Tab aktivieren.
  useEffect(() => setTab(0), [stage]);

  const endView = stage === 'published';
  // Ergebnisse erst nach Abschluss der Stufe (keine vorweggenommenen Befunde).
  const visible = stage === 'start' || view.mode === 'done';
  const sv = stepView(stage, run);
  const rows = visible ? sv.rows : sv.rows.map((r) => ({ label: r.label, value: 'ausstehend', tone: 'neutral' as const }));
  const headline = visible ? sv.headline : undefined;

  return (
    <section className="wf-panel wf-panel--workspace" aria-label={ws.title}>
      <header className="wf-panel__head">
        <PanelNo no={3} />
        <span className="wf-panel__hicon"><Icon name={stage === '01' ? 'scale' : stage === '02' ? 'database' : 'box'} size={18} /></span>
        <h2>{ws.title}</h2>
        <span className="wf-panel__context">{run.product.name}</span>
      </header>

      {stage === '01' ? (
        <RegulatoryResult run={run} view={view} />
      ) : stage === '02' ? (
        <IntegrationResult run={run} view={view} />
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

                {stage === '07' && (
                  <fieldset className="wf-mode" disabled={view.mode !== 'ready'}>
                    <legend>Bereitstellungsoption (konfiguriert)</legend>
                    {(['buy', 'make'] as PublishingMode[]).map((m) => (
                      <label key={m} className={`wf-mode__opt${run.publishing.mode === m ? ' is-active' : ''}`}>
                        <input
                          type="radio"
                          name="wf-mode"
                          checked={run.publishing.mode === m}
                          onChange={() => onMode(m)}
                        />
                        {m === 'buy' ? 'BUY – DPP-Provider (Lizenz, gehostet)' : 'MAKE – Open Source (self-hosted)'}
                      </label>
                    ))}
                  </fieldset>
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
