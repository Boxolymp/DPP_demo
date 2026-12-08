import type { ReactNode } from 'react';
import { CONFIG_VERSION, draftId, effectiveTemplate, ENVIRONMENT_LABEL, moduleById, MODULE_KIND_LABEL } from './dppPath';
import { pdmProductById, workspaceFor } from './fixtures';
import { Rows } from './parts';
import type { StageView } from './presentation';
import { fmtDate } from './regulatory/model';
import { assessmentFor } from './regulatory/mock';
import { Chip, KV } from './ResultColumn';
import { TEMPLATE_ACCESS, TEMPLATE_STATUS_LABEL, templateStats } from './templates';
import type { WorkflowDemoState } from './types';
import { basisText, categoryLabel } from './userTasks';

/**
 * Rechte Spalte von 01 Configure DPP und 02 Select Product („Neuen Produktpass anlegen“):
 * Zusammenfassung dessen, was gewählt wurde – Konfiguration und Produktbindung – und wie es
 * weitergeht. Gewählt wird in der Mitte.
 */

const NEXT = [
  ['03 Regularien abgleichen', 'Baseline, Strukturabdeckung, Granularität, Zugriff'],
  ['04 Datenverfügbarkeit prüfen', 'Werte aus den angebundenen Systemen, Qualität, Herkunft'],
  ['05 Datenlücken schließen', 'nur bei Bedarf – Erfassung, Lieferantenanfrage'],
  ['06–09 Erzeugen, freigeben, veröffentlichen, teilen', 'jeweils mit Ihrer Entscheidung'],
] as const;

function Choice({ title, done, current, children }: { title: string; done: boolean; current: boolean; children: ReactNode }) {
  return (
    <section className={`wf-sum${done ? '' : ' is-open'}`} aria-label={title}>
      <header className="wf-sum__head">
        <h4>{title}</h4>
        {done ? <Chip tone="ok">übernommen</Chip> : <Chip tone={current ? 'warn' : 'neutral'}>{current ? 'jetzt in der Mitte wählen' : 'offen'}</Chip>}
      </header>
      {children}
    </section>
  );
}

export function SetupResult({ run, view }: { run: WorkflowDemoState; view: StageView }) {
  const ws = workspaceFor(run, 'start');
  const { confirmed, setup } = run.input;
  const configured = confirmed.includes('configure') && !!setup;
  const bound = confirmed.includes('product');
  const tpl = configured ? effectiveTemplate(setup) : undefined;
  const product = bound ? pdmProductById(setup?.productId) : undefined;
  const company = assessmentFor(run.scenario).companyContext;
  const stats = templateStats();
  const live = view.mode === 'live';

  return (
    <div className="wf-ws wf-setup">
      <div className="wf-ws__body">
        <h3 className="wf-ws__group">Ihre Auswahl</h3>

        <Choice title="01 Konfiguration" done={configured} current={live && !configured}>
          {configured ? (
            <KV
              rows={[
                { label: 'Entwurf', value: `${draftId(run)} · Konfiguration ${CONFIG_VERSION} · Status Entwurf` },
                { label: 'Ausgangsbasis', value: basisText(setup) },
                ...(tpl
                  ? [
                      { label: 'Template', value: `v${tpl.version} · ${TEMPLATE_STATUS_LABEL[tpl.status]} · ${tpl.origin === 'official' ? 'offiziell' : 'eigen'} · geprüft ${fmtDate(tpl.lastReviewed)}` },
                      { label: 'Datenmodule', value: `${stats.submodels} Teilmodelle · ${stats.elements} Datenelemente` },
                      { label: 'Zugriff laut Template', value: TEMPLATE_ACCESS.map((a) => `${a} ${stats.byAccess[a]}`).join(' · ') },
                    ]
                  : []),
                ...(setup.importFile ? [{ label: 'Datei', value: <>{setup.importFile} <Chip tone="warn">Importiert · ungeprüft</Chip></> }] : []),
                ...(setup.start !== 'scratch' ? [{ label: 'Kategorie laut Ausgangsbasis', value: categoryLabel(tpl?.category ?? setup.templateCategory) }] : []),
                { label: 'Name · Zweck', value: `${setup.name} · ${setup.purpose}` },
                {
                  label: 'Module',
                  value: setup.modules.length ? setup.modules.map((id) => `${moduleById(id)?.label ?? id} (${MODULE_KIND_LABEL[moduleById(id)?.kind ?? 'voluntary']})`).join(', ') : 'keine',
                },
                { label: 'Umgebung', value: ENVIRONMENT_LABEL[setup.environment] },
              ]}
            />
          ) : (
            <p>Ausgangsbasis, Zweck und Module – noch ohne Aussage zur Konformität.</p>
          )}
        </Choice>

        <Choice title="02 Produktbindung" done={!!product} current={live && configured && !bound}>
          {product ? (
            <KV
              rows={[
                { label: 'Produkt', value: `${product.name} · ${product.id}` },
                { label: 'Revision · BOM', value: `${product.revision} · ${product.bomStatus}` },
                { label: 'Einzelbatterie', value: setup?.instanceId ? `${setup.instanceId} (ERP/MES)` : 'noch nicht erzeugt' },
                { label: 'Wirtschaftsakteur', value: company.name },
                { label: 'Bestehende DPPs', value: 'keine – Dublettenprüfung bestanden' },
                { label: 'Quelle', value: `PDM (CONTACT) · Stand ${fmtDate(product.syncedAt)}` },
              ]}
            />
          ) : (
            <p>Freigegebene Revision aus dem PDM, die noch keinen Produktpass hat.</p>
          )}
        </Choice>

        <section aria-label="So geht es weiter">
          <h3 className="wf-ws__group">So geht es weiter</h3>
          <ol className="wf-setup__path">
            {NEXT.map(([title, sub]) => (
              <li key={title}>
                <strong>{title}</strong>
                <small>{sub}</small>
              </li>
            ))}
          </ol>
        </section>

        {ws.attention && (
          <section aria-label={ws.attentionTitle}>
            <h3 className="wf-ws__group wf-ws__group--warn">{ws.attentionTitle}</h3>
            <Rows rows={ws.attention} />
          </section>
        )}
      </div>
    </div>
  );
}
