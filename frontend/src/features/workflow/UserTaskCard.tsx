import { useEffect, useId, useRef, useState } from 'react';
import { Icon } from '../../components/ui/Icon';
import { detailFor, pdmProductById, USER_TASKS } from './fixtures';
import { datasetFor, MANUAL_ATTRIBUTE, SUPPLIER_GAPS } from './integration/mock';
import { fmtValue } from './integration/view';
import { passportUrl, publicPassport, publicRoot } from './passport';
import type { StageView } from './presentation';
import { MODE_LABEL } from './publishing';
import { trustVerdict } from './quality';
import { CATEGORY_LABEL, fmtDate } from './regulatory/model';
import { assessmentFor } from './regulatory/mock';
import { passVerdict } from './regulatory/view';
import { REQUEST, REQUESTED } from './request';
import { Amp, Chip, KV } from './ResultColumn';
import { ACCESS_CLASSES } from './share';
import { ProductChoice, TemplateChoice } from './SetupTasks';
import type { PassSetup, StageId, TaskInput, UserTaskId, WorkflowDemoState } from './types';
import {
  catalogDiff,
  confirmedIn,
  MIN_MANUAL_LENGTH,
  predecessorComparison,
  SAFETY_REF_SUGGESTION,
  templateFit,
  templateSetup,
} from './userTasks';

/**
 * „Ihre Aufgabe“ über den Ergebnissen (Szenario „Neuen Produktpass anlegen“): Die Agenten haben
 * vorbereitet, hier prüft, ergänzt und bestätigt der Mensch. Erst danach läuft der Schritt weiter.
 * Erledigte Aufgaben bleiben als kurze Zeile mit dem Ergebnis stehen.
 */

export type ConfirmTask = (task: UserTaskId, input?: TaskInput) => void;

type SetupDraft = Partial<PassSetup>;

const BUTTON: Record<UserTaskId, string> = {
  template: 'Ausgangsbasis übernehmen',
  product: 'Produkt übernehmen',
  classify: 'Bestätigen',
  complete: 'Speichern und nachfordern',
  send: 'Anfrage senden',
  accept: 'Werte übernehmen',
  release: 'Datenstand freigeben',
  review: 'Pass erzeugen',
  publish: 'Jetzt veröffentlichen',
};

/** Pflicht-Bestätigungen je Aufgabe (bewusste Prüfung statt Durchklicken). */
function checksFor(task: UserTaskId, run: WorkflowDemoState): string[] {
  const a = assessmentFor(run.scenario);
  const category = a.productContext.category ? CATEGORY_LABEL[a.productContext.category] : 'Batterie';
  switch (task) {
    case 'classify':
      return [`Die Einstufung als ${category} ist korrekt.`, `Anforderungskatalog ${a.catalogVersion} für die ${run.product.name} übernehmen.`];
    case 'accept':
      return ['Werte und Nachweis des Lieferanten geprüft.'];
    case 'release':
      return ['Ich gebe den Datenstand für den Produktpass frei.'];
    case 'review':
      return ['Die öffentlichen Angaben sind geprüft und enthalten nichts Vertrauliches.'];
    case 'publish':
      return ['Veröffentlichen: Der Pass wird registriert und öffentlich abrufbar.'];
    default:
      return [];
  }
}

const supplierAttrs = (run: WorkflowDemoState) =>
  SUPPLIER_GAPS.map((t) => datasetFor(run).consolidatedAttributes.find((a) => a.targetAttribute === t)).filter((a) => a !== undefined);

/** Ergebnis einer erledigten Aufgabe in einem Satz. */
function doneText(task: UserTaskId, run: WorkflowDemoState): string {
  const a = assessmentFor(run.scenario);
  const setup = run.input.setup;
  switch (task) {
    case 'template':
      return setup?.source === 'import' ? `Import: ${setup.importFile ?? setup.templateName} · ungeprüft` : `Template: ${setup?.templateName ?? '–'}`;
    case 'product': {
      const p = pdmProductById(setup?.productId);
      return p ? `${p.name} · ${p.revision} · aus dem PDM` : '–';
    }
    case 'classify':
      return `${a.productContext.category ? CATEGORY_LABEL[a.productContext.category] : 'Einstufung'} · ${setup?.templateName ?? 'Template'} · Katalog ${a.catalogVersion}`;
    case 'complete':
      return `Sicherheitshinweise: ${run.input.manual[MANUAL_ATTRIBUTE] ?? '–'} · ${REQUESTED.length} Datenpunkte nachgefordert`;
    case 'send':
      return `an ${REQUEST.supplier} · Frist ${fmtDate(REQUEST.deadline)}`;
    case 'accept':
      return `${supplierAttrs(run).length} Werte von ${REQUEST.supplier} übernommen`;
    case 'release':
      return `${datasetFor(run).coverage.total} Datenpunkte freigegeben`;
    case 'review':
      return `${publicPassport(run).sections.reduce((n, s) => n + s.rows.length, 0)} öffentliche Angaben geprüft`;
    case 'publish':
      return `Kennung ${run.product.id} · ${MODE_LABEL[run.publishing.mode]}`;
  }
}

interface BodyProps {
  task: UserTaskId;
  run: WorkflowDemoState;
  manual: string;
  onManual: (v: string) => void;
  setup: SetupDraft;
  onSetup: (s: SetupDraft) => void;
}

function Body({ task, run, manual, onManual, setup, onSetup }: BodyProps) {
  const inputId = useId();
  switch (task) {
    case 'template':
      return <TemplateChoice value={setup} onChange={onSetup} />;
    case 'product':
      return <ProductChoice value={setup} onChange={onSetup} />;
    case 'classify': {
      const a = assessmentFor(run.scenario);
      const v = passVerdict(a);
      const diff = catalogDiff(run);
      const fit = templateFit(run);
      const category = a.productContext.category ? CATEGORY_LABEL[a.productContext.category] : 'die Einstufung';
      const tplCategory = fit.setup?.templateCategory as keyof typeof CATEGORY_LABEL | undefined;
      return (
        <>
          <p className="wf-you__lead">
            Die Agenten haben die {run.product.name} anhand der Regularien eingestuft und den Anforderungskatalog abgeleitet. Passen Einstufung und
            gewähltes Template zusammen?
          </p>
          <KV
            rows={[
              { label: 'Kategorie (Vorschlag)', value: a.productContext.category ? CATEGORY_LABEL[a.productContext.category] : <Chip tone="warn">nicht bestimmbar</Chip> },
              { label: 'Batteriepass', value: v ? `${v.answer}${v.obligation.applicableFrom ? ` · ab ${fmtDate(v.obligation.applicableFrom)}` : ''}` : '–' },
              {
                label: fit.setup?.source === 'import' ? 'Importierter Datensatz' : 'Gewähltes Template',
                value: fit.fits ? (
                  <Amp light="green">{fit.setup?.templateName} · passt</Amp>
                ) : (
                  <Amp light="yellow">
                    {fit.setup?.templateName ?? '–'} · {tplCategory && tplCategory in CATEGORY_LABEL ? `für ${CATEGORY_LABEL[tplCategory]}` : 'Kategorie nicht erkannt'} – passt nicht
                  </Amp>
                ),
              },
              { label: 'Anforderungskatalog', value: `${a.catalogVersion} · ${a.requirements.length} Anforderungen` },
              { label: 'Unterschied zur Battery X-200', value: diff.length ? <Amp light="yellow">{diff.join(', ')}</Amp> : 'keiner – gleicher Umfang' },
            ]}
          />
          {!fit.fits && (
            <fieldset className="wf-you__alt">
              <legend>Passendes Template für {category} wählen</legend>
              {fit.alternatives.map((t) => (
                <label key={t.id}>
                  <input type="radio" name={`${inputId}-alt`} checked={setup.templateId === t.id} onChange={() => onSetup(templateSetup(t))} />
                  <span>
                    {t.name} <Chip tone={t.origin === 'official' ? 'info' : 'neutral'}>{t.origin === 'official' ? 'Offiziell' : 'Eigenes'}</Chip>
                  </span>
                </label>
              ))}
            </fieldset>
          )}
        </>
      );
    }
    case 'complete':
      return (
        <>
          <p className="wf-you__lead">Für einen Wert gibt es kein führendes System – bitte selbst erfassen. Zwei Werte liefert der neue Zelllieferant nach.</p>
          <div className="wf-you__field">
            <label htmlFor={inputId}>Sicherheitshinweise – Dokumentreferenz</label>
            <input
              id={inputId}
              type="text"
              value={manual}
              onChange={(e) => onManual(e.target.value)}
              placeholder={`z. B. ${SAFETY_REF_SUGGESTION}`}
              autoComplete="off"
              aria-describedby={`${inputId}-hint`}
            />
            <small id={`${inputId}-hint`}>Wird mit Ihrer Eingabe und Zeitpunkt protokolliert (Quelle „Manuelle Erfassung“).</small>
          </div>
          <h4 className="wf-you__sub">Beim Lieferanten nachfordern</h4>
          <ul className="wf-you__list">
            {REQUESTED.map((i) => (
              <li key={i.target}>
                <span>{i.label}</span>
                <Chip tone={i.blocking ? 'open' : 'warn'}>{i.blocking ? 'fehlt · blockiert' : 'fehlt'}</Chip>
              </li>
            ))}
          </ul>
          <p className="wf-you__hint">Zuständig: {REQUEST.supplier} ({REQUEST.component}) – die Anfrage bereitet der Nachforderungs-Agent vor.</p>
        </>
      );
    case 'send':
      return (
        <>
          <p className="wf-you__lead">Die Anfrage ist vorbereitet. Mit dem Senden erhält der Lieferant sie im {REQUEST.channel}.</p>
          <KV
            rows={[
              { label: 'Empfänger', value: `${REQUEST.supplier} · ${REQUEST.component}` },
              { label: 'Kanal', value: REQUEST.channel },
              { label: 'Datenpunkte', value: REQUESTED.map((i) => i.label).join(', ') },
              { label: 'Format', value: REQUEST.format },
              { label: 'Frist', value: fmtDate(REQUEST.deadline) },
            ]}
          />
        </>
      );
    case 'accept':
      return (
        <>
          <p className="wf-you__lead">{REQUEST.supplier} hat geantwortet. Bitte prüfen, bevor die Werte in den Pass übernommen werden.</p>
          <KV
            rows={supplierAttrs(run).map((x) => ({
              label: x.label,
              value: x.status === 'available' ? fmtValue(x.value, x.unit) : <Amp light="yellow">{x.note ?? 'offen'}</Amp>,
            }))}
          />
        </>
      );
    case 'release': {
      const d = datasetFor(run);
      const v = trustVerdict(run);
      const conflicts = d.consolidatedAttributes.filter((x) => x.status === 'conflicting').length;
      const cmp = predecessorComparison(run);
      return (
        <>
          <p className="wf-you__lead">Die Prüfregeln sind durchgelaufen. Mit Ihrer Freigabe wird daraus der Produktpass erzeugt.</p>
          <KV
            rows={[
              { label: 'Geprüfte Datenpunkte', value: `${d.coverage.available} von ${d.coverage.total} mit Wert` },
              { label: 'Abweichungen', value: conflicts ? <Amp light="yellow">{String(conflicts)}</Amp> : <Amp light="green">keine</Amp> },
              { label: 'Werden nachgeliefert', value: v.pending.length ? `${v.pending.length} (z. B. ${v.pending[0]})` : 'keine' },
              { label: `Masse je kWh (zum Vergleich: ${cmp.name})`, value: `${cmp.now} (${cmp.before})` },
            ]}
          />
        </>
      );
    }
    case 'review': {
      const pp = publicPassport(run);
      const total = pp.sections.reduce((n, s) => n + s.rows.length, 0);
      return (
        <>
          <p className="wf-you__lead">So sehen Kunden den Pass nach dem Scannen des QR-Codes – nur Angaben der Zugriffsklasse „öffentlich“.</p>
          <details className="wf-you__preview">
            <summary>Öffentliche Vorschau: {total} Angaben in {pp.sections.length} Abschnitten</summary>
            {pp.sections.map((s) => (
              <div key={s.id} className="wf-you__section">
                <h5>{s.title}</h5>
                <KV rows={s.rows.map((r) => ({ label: r.label, value: r.available ? r.value : <Amp light="yellow">{r.value}</Amp> }))} />
              </div>
            ))}
          </details>
          <p className="wf-you__hint">Angaben für berechtigtes Interesse und Behörden bleiben geschützt und sind hier nicht enthalten.</p>
        </>
      );
    }
    case 'publish': {
      const url = passportUrl(publicRoot(), run.product.id);
      return (
        <>
          <p className="wf-you__lead">Der Pass ist erzeugt und geprüft. Mit der Freigabe wird er registriert und über URL und QR-Code abrufbar.</p>
          <KV
            rows={[
              { label: 'Kennung (EU Registry)', value: run.product.id },
              { label: 'Bereitstellung', value: MODE_LABEL[run.publishing.mode] },
              { label: 'Öffentliche Adresse', value: url },
              { label: 'Zugriffsklassen', value: ACCESS_CLASSES.join(' · ') },
            ]}
          />
        </>
      );
    }
  }
}

const HINT: Partial<Record<UserTaskId, string>> = {
  template: 'Bitte ein Template wählen oder einen Datensatz importieren.',
  product: 'Bitte ein Produkt wählen.',
  complete: 'Bitte zuerst die Dokumentreferenz eintragen.',
};

function OpenCard({ task, run, onConfirm }: { task: UserTaskId; run: WorkflowDemoState; onConfirm: ConfirmTask }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const uid = useId();
  const checks = checksFor(task, run);
  const [checked, setChecked] = useState<boolean[]>(() => checks.map(() => false));
  const [manual, setManual] = useState('');
  const [setup, setSetup] = useState<SetupDraft>({});
  const mismatch = task === 'classify' && !templateFit(run).fits;
  const inputReady =
    task === 'complete'
      ? manual.trim().length >= MIN_MANUAL_LENGTH
      : task === 'template' || mismatch
        ? !!setup.templateId
        : task === 'product'
          ? !!setup.productId
          : true;
  const ready = checked.every(Boolean) && inputReady;

  // Die Aufgabe ist der nächste Schritt: Fokus auf ihre Überschrift, ohne die Seite zu verschieben.
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

  const submit = () => {
    if (!ready) return;
    if (task === 'complete') onConfirm(task, { manual: { [MANUAL_ATTRIBUTE]: manual.trim() } });
    else if (task === 'template' || task === 'product' || mismatch) onConfirm(task, { setup });
    else onConfirm(task);
  };

  return (
    <section className="wf-you" aria-labelledby={`${uid}-h`}>
      <header className="wf-you__head">
        <span className="wf-you__icon" aria-hidden="true"><Icon name="user" size={18} /></span>
        <div>
          <span className="wf-you__eyebrow">Ihre Aufgabe</span>
          <h3 id={`${uid}-h`} ref={headingRef} tabIndex={-1}>{USER_TASKS[task].text}</h3>
        </div>
      </header>
      <div className="wf-you__body">
        <Body task={task} run={run} manual={manual} onManual={setManual} setup={setup} onSetup={setSetup} />
        {checks.length > 0 && (
          <fieldset className="wf-you__checks">
            <legend className="sr-only">Bestätigungen</legend>
            {checks.map((c, i) => (
              <label key={c}>
                <input
                  type="checkbox"
                  checked={checked[i]}
                  onChange={(e) => setChecked((cur) => cur.map((v, k) => (k === i ? e.target.checked : v)))}
                />
                {c}
              </label>
            ))}
          </fieldset>
        )}
      </div>
      <footer className="wf-you__foot">
        <button type="button" className="wf-btn wf-btn--primary" onClick={submit} disabled={!ready}>
          {BUTTON[task]}
        </button>
        {!ready && <small>{HINT[task] ?? (mismatch && !setup.templateId ? 'Bitte ein passendes Template wählen und bestätigen.' : 'Bitte zuerst bestätigen.')}</small>}
      </footer>
    </section>
  );
}

function DoneLine({ task, run }: { task: UserTaskId; run: WorkflowDemoState }) {
  return (
    <p className="wf-you-done">
      <span className="wf-check" aria-hidden="true"><Icon name="check" size={14} /></span>
      <span>
        <strong>{USER_TASKS[task].text}</strong>
        <span className="sr-only"> – erledigt: </span>
        <small>{doneText(task, run)}</small>
      </span>
    </p>
  );
}

export function UserTaskCard({ stage, run, view, onConfirm }: { stage: StageId; run: WorkflowDemoState; view: StageView; onConfirm: ConfirmTask }) {
  if (run.scenario !== 'newPassport' || stage === 'published') return null;
  const idx = view.states.indexOf('input');
  const open = idx >= 0 ? detailFor(run, stage).tasks[idx]?.userTask : undefined;
  const done = confirmedIn(run, stage);
  if (!open && done.length === 0) return null;
  return (
    <div className="wf-you-wrap">
      {done.map((t) => (
        <DoneLine key={t} task={t} run={run} />
      ))}
      {open && <OpenCard key={`${run.runId}-${open}`} task={open} run={run} onConfirm={onConfirm} />}
    </div>
  );
}
