import { useEffect, useRef, type ReactNode } from 'react';
import { Icon, type IconName } from '../../components/ui/Icon';
import type { StageView } from './presentation';
import type { AgentTask, CockpitTone } from './types';

/**
 * Rechte Ergebnisspalte für Stufen mit fachlicher Sequenz (01, 02): Blöcke
 * erscheinen, sobald eines ihrer To-dos abgeschlossen ist, und gelten als
 * vorläufig, bis alle abgeschlossen sind. Keine eigene Taktung – Grundlage
 * sind dieselben To-do-Zustände wie in der Mitte.
 */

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

/** Prüffunktion "To-do abgeschlossen?" aus den To-do-Zuständen der Ansicht. */
export function doneChecker(tasks: AgentTask[], view: StageView): (id: string) => boolean {
  const ids = new Set(tasks.filter((_, i) => view.states[i] === 'done').map((t) => t.id));
  return (id) => ids.has(id);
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
  disclaimer,
}: {
  blocks: readonly Block[];
  content: Record<string, ReactNode>;
  done: (id: string) => boolean;
  view: StageView;
  emptyIcon: IconName;
  emptyText: Record<StageView['mode'], string>;
  disclaimer: ReactNode;
}) {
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
        {released.length === 0 ? (
          <div className="wf-reg__empty">
            <Icon name={emptyIcon} size={26} />
            <strong>Noch keine Ergebnisse</strong>
            <span>{emptyText[view.mode]}</span>
          </div>
        ) : (
          released.map((b) => (
            <section key={b.id} data-block={b.id} className="wf-reg__block" aria-label={b.title}>
              <header className="wf-reg__head">
                <h3>{b.title}</h3>
                {!b.dependsOnTodoIds.every(done) && <Chip tone="neutral">vorläufig</Chip>}
              </header>
              {content[b.id]}
            </section>
          ))
        )}
        <p className="wf-ws__note wf-reg__disclaimer">
          <Icon name="info" size={13} /> {disclaimer}
        </p>
      </div>
    </div>
  );
}
