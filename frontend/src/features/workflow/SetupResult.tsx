import { pdmProductById, workspaceFor } from './fixtures';
import { Rows } from './parts';
import type { StageView } from './presentation';
import { KV } from './ResultColumn';
import type { WorkflowDemoState } from './types';
import { UserTaskCard, type ConfirmTask } from './UserTaskCard';

/**
 * Rechte Spalte von Schritt 00 im Szenario „Neuen Produktpass anlegen“: die Entscheidungen
 * (Ausgangsbasis, Produkt), das Gewählte und der Weg zum Pass in Kürze.
 */

const PATH = [
  ['Ausgangsbasis wählen', 'eigenes oder offizielles Template – oder einen Datensatz importieren'],
  ['Produkt aus dem PDM wählen', 'freigegebene Revision ohne Produktpass'],
  ['Regularien prüfen', 'Einstufung, Anforderungskatalog und Passung des Templates'],
  ['Fehlende Daten holen', 'aus den angebundenen Systemen, bei Bedarf beim Lieferanten nachfordern'],
  ['Prüfen und freigeben', 'Qualität, öffentliche Sicht, Veröffentlichung'],
] as const;

export function SetupResult({ run, view, onConfirm }: { run: WorkflowDemoState; view: StageView; onConfirm: ConfirmTask }) {
  const ws = workspaceFor(run, 'start');
  const setup = run.input.setup;
  const product = run.input.confirmed.includes('product') ? pdmProductById(setup?.productId) : undefined;

  return (
    <div className="wf-ws wf-setup">
      <div className="wf-ws__body">
        <UserTaskCard stage="start" run={run} view={view} onConfirm={onConfirm} />

        {run.input.confirmed.includes('template') && setup && (
          <section aria-labelledby="wf-setup-basis">
            <h3 id="wf-setup-basis" className="wf-ws__group">Ihre Ausgangsbasis</h3>
            <KV
              rows={[
                { label: setup.source === 'import' ? 'Importierter Datensatz' : 'Template', value: setup.templateName },
                ...(setup.importSummary ? [{ label: 'Struktur', value: setup.importSummary }] : []),
                { label: 'Produkt', value: product ? `${product.name} · ${product.id} · ${product.revision}` : 'noch nicht gewählt' },
              ]}
            />
          </section>
        )}

        <section aria-labelledby="wf-setup-path">
          <h3 id="wf-setup-path" className="wf-ws__group">So entsteht der Produktpass</h3>
          <ol className="wf-setup__path">
            {PATH.map(([title, sub]) => (
              <li key={title}>
                <strong>{title}</strong>
                <small>{sub}</small>
              </li>
            ))}
          </ol>
        </section>

        {ws.attention && (
          <section aria-labelledby="wf-setup-ready">
            <h3 id="wf-setup-ready" className="wf-ws__group wf-ws__group--warn">{ws.attentionTitle}</h3>
            <Rows rows={ws.attention} />
          </section>
        )}
        {view.mode === 'ready' && ws.note && <p className="wf-ws__note">{ws.note}</p>}
      </div>
    </div>
  );
}
