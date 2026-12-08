import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Icon, type IconName } from '../../components/ui/Icon';
import type { StageView } from './presentation';
import type { TodoView } from './regulatory/view';
import type { AgentTask, CockpitTone, Highlight, Light } from './types';

/**
 * Rechte Ergebnisspalte der Kapitel: oben „Was dieser Schritt liefert“ (Kennzahlen, erst nach
 * Abschluss der Stufe), darunter die Kundenfragen als kompakte Zeilen (Ampelpunkt, Frage,
 * Kurzantwort; Details per Klick auf die Zeile) und am Ende das Fazit. Blöcke erscheinen,
 * sobald eines ihrer To-dos abgeschlossen ist, und gelten als vorläufig, bis alle
 * abgeschlossen sind. Keine eigene Taktung – Grundlage sind dieselben To-do-Zustände wie in der Mitte.
 */

/** Id der Blocküberschrift (Frage), damit „Details“ für Screenreader die Frage mitnennt. */
const BlockTitle = createContext<string | undefined>(undefined);

/**
 * Kennzahlen des DPP-Pfads über den Ergebnissen (Szenario „Neuen Produktpass anlegen“, z. B.
 * Strukturabdeckung, Data Readiness, Version). Gesetzt vom Arbeitsplatz, sonst leer.
 */
export const FactsSlot = createContext<ReactNode>(null);

export function Chip({ tone = 'neutral', children }: { tone?: CockpitTone; children: ReactNode }) {
  return <span className={`wf-chip wf-chip--${tone}`}>{children}</span>;
}

export function KV({ rows }: { rows: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="wf-kv wf-reg__kv">
      {rows.map((r) => (
        <div key={r.label}>
          <dt>{r.label}</dt>
          <dd>{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Ampelpunkt mit Text – Farbe nie allein. */
export function Amp({ light, children }: { light: Light; children: ReactNode }) {
  return (
    <span className={`wf-amp wf-amp--${light}`}>
      <span className="wf-amp__dot" aria-hidden="true" />
      {children}
    </span>
  );
}

/** Klare Kurzantwort am Anfang eines Blocks. */
export function Lead({ light, children }: { light?: Light; children: ReactNode }) {
  return <p className={`wf-q__lead${light ? ` wf-q__lead--${light}` : ''}`}>{children}</p>;
}

/** Kurzantwort immer sichtbar; Details der Frage erst auf Wunsch (zugeklappt gestartet). */
export function Question({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const titleId = useContext(BlockTitle);
  return (
    <>
      {summary}
      {/* Die Schaltfläche spannt per CSS über die ganze Zeile – Klick auf Frage oder Antwort klappt auf. */}
      <button
        type="button"
        className="wf-q__toggle"
        aria-expanded={open}
        aria-controls={id}
        aria-labelledby={titleId ? `${id}-l ${titleId}` : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        <span id={`${id}-l`}>Details</span>
        <Icon name="chevron" size={14} />
      </button>
      <div id={id} className="wf-q__details" hidden={!open}>
        {children}
      </div>
    </>
  );
}

/** Fazit-Karte: Frage, große Antwort mit Ampel und ein Satz; Begründung in den Details. */
export function Verdict({
  light,
  question,
  answer,
  statement,
  children,
}: {
  light: Light;
  question: string;
  answer: string;
  statement: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={`wf-verdict wf-verdict--${light}`}>
      <Question
        summary={
          <>
            <div className="wf-verdict__head">
              <span className="wf-verdict__light" aria-hidden="true" />
              <div>
                <p className="wf-verdict__q">
                  <span className="wf-verdict__eyebrow">Fazit</span> {question}
                </p>
                <p className="wf-verdict__a">{answer}</p>
              </div>
            </div>
            <p className="wf-verdict__statement">{statement}</p>
          </>
        }
      >
        {children}
      </Question>
    </div>
  );
}

const TONE_LIGHT: Partial<Record<CockpitTone, Light>> = { ok: 'green', warn: 'yellow', open: 'red', active: 'grey' };

/**
 * Befunde je Arbeitsauftrag – dieselben wie unter „Details“ in der Mitte. Bei mehreren
 * Aufträgen mit Zwischenüberschrift; Ampel nur, wo der Befund einen Status trägt.
 */
export function Findings({ views, ids, tasks }: { views: Record<string, TodoView>; ids: readonly string[]; tasks: readonly AgentTask[] }) {
  return (
    <>
      {ids.map((id) => {
        const task = tasks.find((t) => t.id === id);
        return (
          <div key={id} className="wf-q__task">
            {ids.length > 1 && task && (
              <h4 className="wf-reg__h4">
                <span className="wf-task__id">{id}</span>
                {task.text}
                {task.bold ? ` ${task.bold}` : ''}
              </h4>
            )}
            <KV
              rows={(views[id]?.findings ?? []).map((f) => {
                const light = f.tone ? TONE_LIGHT[f.tone] : undefined;
                return { label: f.label, value: light ? <Amp light={light}>{f.value}</Amp> : f.value };
              })}
            />
          </div>
        );
      })}
    </>
  );
}

/** Prüffunktion "To-do abgeschlossen?" aus den To-do-Zuständen der Ansicht. */
export function doneChecker(tasks: AgentTask[], view: StageView): (id: string) => boolean {
  const ids = new Set(tasks.filter((_, i) => view.states[i] === 'done').map((t) => t.id));
  return (id) => ids.has(id);
}

/** „Was dieser Schritt liefert“: drei Kennzahlen als Mehrwert des Kapitels. */
function Highlights({ items }: { items: readonly Highlight[] }) {
  return (
    <section className="wf-hl" aria-label="Was dieser Schritt liefert">
      <h3 className="wf-hl__title">Was dieser Schritt liefert</h3>
      <ul className="wf-hl__grid">
        {items.map((h) => (
          <li key={h.label} className={`wf-hl__item${h.light ? ` wf-amp--${h.light}` : ''}`}>
            <strong className="wf-hl__value">
              {h.light && <span className="wf-amp__dot" aria-hidden="true" />}
              {h.value}
            </strong>
            <span className="wf-hl__label">{h.label}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

interface Block {
  id: string;
  title: string;
  dependsOnTodoIds: readonly string[];
}

export function ResultColumn({
  blocks,
  content,
  done,
  view,
  emptyIcon,
  emptyText,
  intro,
  highlights,
}: {
  blocks: readonly Block[];
  content: Record<string, ReactNode>;
  done: (id: string) => boolean;
  view: StageView;
  emptyIcon: IconName;
  emptyText: Record<StageView['mode'], string>;
  /** Immer sichtbarer Kopfbereich über den Fragen (z. B. eine Auswahl vor dem Start). */
  intro?: ReactNode;
  /** Kennzahlen „Was dieser Schritt liefert“ – erst sichtbar, wenn die Stufe abgeschlossen ist. */
  highlights?: readonly Highlight[];
}) {
  const uid = useId();
  const facts = useContext(FactsSlot);
  const released = blocks.filter((b) => b.dependsOnTodoIds.some(done));
  const bodyRef = useRef<HTMLDivElement>(null);
  const lastId = released[released.length - 1]?.id;

  // Neu freigegebenen Block während des Ablaufs sanft in den Blick holen (nur innerhalb der Spalte).
  useEffect(() => {
    if (view.mode !== 'live' || !lastId || !bodyRef.current) return;
    const body = bodyRef.current;
    const el = body.querySelector<HTMLElement>(`[data-block="${lastId}"]`);
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    body.scrollTo({ top: Math.max(0, el.offsetTop - body.offsetTop - 8), behavior: reduce ? 'auto' : 'smooth' });
  }, [lastId, view.mode]);

  return (
    <div className="wf-ws wf-reg">
      <div className="wf-ws__body" ref={bodyRef}>
        {facts}
        {view.mode === 'done' && highlights && highlights.length > 0 && <Highlights items={highlights} />}
        {intro}
        {released.length === 0 ? (
          <div className="wf-reg__empty">
            <Icon name={emptyIcon} size={26} />
            <strong>Noch keine Ergebnisse</strong>
            <span>{emptyText[view.mode]}</span>
          </div>
        ) : (
          released.map((b) => (
            <section key={b.id} data-block={b.id} className="wf-reg__block" aria-labelledby={`${uid}-${b.id}`}>
              <header className="wf-reg__head">
                <h3 id={`${uid}-${b.id}`}>{b.title}</h3>
                {!b.dependsOnTodoIds.every(done) && <Chip tone="neutral">vorläufig</Chip>}
              </header>
              <BlockTitle.Provider value={`${uid}-${b.id}`}>{content[b.id]}</BlockTitle.Provider>
            </section>
          ))
        )}
      </div>
    </div>
  );
}
