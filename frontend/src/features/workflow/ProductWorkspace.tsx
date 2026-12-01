import { useEffect, useState } from 'react';
import { Icon } from '../../components/ui/Icon';
import { DEMO_PRODUCT, STEP_DETAIL, STEP_WORKSPACE } from './fixtures';
import { stageReached } from './graph';
import { Rows } from './parts';
import { PublishedTab } from './PublishedWorkspace';
import { isPublished, MODE_LABEL, publishingRows } from './publishing';
import type { PublishingMode, StageId, StepWorkspace, TabPanel, WorkflowDemoState } from './types';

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

/** Echter Tab-Inhalt (z. B. Schritt 01: Produktkontext, Unternehmen, Regulatorik, Ergebnis). */
function PanelView({ panel, reached, done }: { panel: TabPanel; reached: boolean; done: boolean }) {
  if (!reached) {
    return (
      <p className="wf-ws__preview">
        <Icon name="eye" size={14} /> Vorschau – Ergebnisse liegen erst nach Ausführung dieses Schritts vor.
      </p>
    );
  }
  if (panel.pendingUntilDone && !done) {
    return (
      <p className="wf-ws__preview">
        <Icon name="clock" size={14} /> {panel.pendingUntilDone}
      </p>
    );
  }
  const variant = panel.style ?? 'chip';
  return (
    <>
      <div className="wf-card">
        {panel.title && <h3 className="wf-card__title">{panel.title}</h3>}
        <Rows rows={panel.rows} variant={variant} />
      </div>
      {panel.attention && (
        <div className="wf-card">
          {panel.attentionTitle && <h3 className="wf-card__title">{panel.attentionTitle}</h3>}
          <Rows rows={panel.attention} variant={variant} />
        </div>
      )}
      {panel.note && <p className="wf-ws__note">{panel.note}</p>}
    </>
  );
}

export function ProductWorkspace({
  stage,
  state,
  onAdvance,
  onReset,
  onMode,
}: {
  stage: StageId;
  state: WorkflowDemoState;
  onAdvance: () => void;
  onReset: () => void;
  onMode: (m: PublishingMode) => void;
}) {
  const ws = STEP_WORKSPACE[stage];
  const [tab, setTab] = useState(0);
  // Beim Wechsel des betrachteten Schritts den ersten Tab aktivieren.
  useEffect(() => setTab(0), [stage]);

  const isActive = stage === state.activeStep;
  const runDone = state.activeStep === 'published';
  const endView = stage === 'published';
  const primaryLabel = STEP_DETAIL[state.activeStep].primaryAction;
  // Nicht erreichte Schritte nur als Vorschau: keine Ergebnis- oder Erfolgsbehauptung.
  const reached = stageReached(state, stage);
  const view = stepView(stage, state);
  const rows = reached ? view.rows : view.rows.map((r) => ({ label: r.label, value: 'ausstehend', tone: 'neutral' as const }));
  const headline = reached ? view.headline : undefined;
  const panel = ws.panels?.[ws.tabs[tab]];
  const stepDone = stage !== 'start' && stage !== 'published' && state.status[stage] === 'completed';
  const meta = ws.productMeta ?? [
    { label: 'Produkt-ID', value: state.product.id },
    { label: 'Produktgruppe', value: state.product.group },
    { label: 'Revision', value: state.product.revision },
  ];

  return (
    <section className="wf-panel wf-panel--workspace" aria-label={ws.title}>
      <header className="wf-panel__head">
        <span className="wf-panel__hicon"><Icon name="box" size={18} /></span>
        <h2>{ws.title}</h2>
        <span className="wf-panel__context">{state.product.name}</span>
      </header>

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
                <strong>{state.product.name}</strong>
                {meta.map((m) => (
                  <span key={m.label} className="wf-product__meta">
                    <span className="wf-product__key">{m.label}:</span> {m.value}
                  </span>
                ))}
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
            <PublishedTab tab={ws.tabs[tab]} state={state} />
          ) : panel ? (
            <PanelView panel={panel} reached={reached} done={stepDone} />
          ) : (
            <>
              <p className="wf-ws__view">Ansicht: {ws.tabs[tab]}</p>
              {!reached && (
                <p className="wf-ws__preview">
                  <Icon name="eye" size={14} /> Vorschau – Ergebnisse liegen erst nach Ausführung dieses Schritts vor.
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

              {reached && ws.attention && (
                <>
                  <h3 className="wf-ws__group wf-ws__group--warn">{ws.attentionTitle}</h3>
                  <Rows rows={ws.attention} />
                </>
              )}

              {stage === '07' && (
                <fieldset className="wf-mode" disabled={!isActive}>
                  <legend>Bereitstellungsoption (konfiguriert)</legend>
                  {(['buy', 'make'] as PublishingMode[]).map((m) => (
                    <label key={m} className={`wf-mode__opt${state.publishing.mode === m ? ' is-active' : ''}`}>
                      <input
                        type="radio"
                        name="wf-mode"
                        checked={state.publishing.mode === m}
                        onChange={() => onMode(m)}
                      />
                      {m === 'buy' ? 'BUY – DPP-Provider (Lizenz, gehostet)' : 'MAKE – Open Source (self-hosted)'}
                    </label>
                  ))}
                </fieldset>
              )}

              {reached && ws.note && <p className="wf-ws__note">{ws.note}</p>}
            </>
          )}
        </div>

        <div className="wf-ws__action">
          {runDone ? (
            <button type="button" className="wf-btn wf-btn--ghost" onClick={onReset}>
              <Icon name="arrow" size={16} /> Demo neu starten
            </button>
          ) : isActive ? (
            <button type="button" className="wf-btn wf-btn--primary" onClick={onAdvance} disabled={state.busy}>
              {state.busy ? (
                <>Verarbeitung …</>
              ) : (
                <>
                  <Icon name="play" size={19} /> {primaryLabel}
                </>
              )}
            </button>
          ) : (
            <p className="wf-ws__readonly">
              <Icon name="eye" size={15} /> Nur Ansicht – aktiver Schritt: {labelFor(state.activeStep)}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

function labelFor(stage: StageId): string {
  if (stage === 'start') return 'Start';
  if (stage === 'published') return 'Veröffentlicht';
  return `Schritt ${stage}`;
}
