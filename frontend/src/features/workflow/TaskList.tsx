import { useEffect, useId, useRef, useState } from 'react';
import { Icon } from '../../components/ui/Icon';
import { todoDetails, type StageView } from './presentation';
import { TIMING } from './timing';
import type { AgentTask, WorkflowDemoState } from './types';

const STATE_TEXT = { done: 'erledigt', running: 'läuft', input: 'wartet auf Ihre Eingabe', open: 'ausstehend' } as const;

/**
 * Hält das laufende To-do im scrollbaren Mittelpanel sichtbar – nur wenn es
 * aus dem Blick gerät, sanft und ohne die Seite selbst zu verschieben.
 */
function keepVisible(el: HTMLElement) {
  const scroller = el.closest<HTMLElement>('.wf-detail');
  if (!scroller) return;
  const box = scroller.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  const pad = 12;
  let delta = 0;
  if (r.bottom > box.bottom - pad) delta = r.bottom - box.bottom + pad;
  if (r.top - delta < box.top + pad) delta = r.top - box.top - pad;
  if (Math.abs(delta) < 2) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  scroller.scrollBy({ top: delta, behavior: reduce ? 'auto' : 'smooth' });
}

/** Zeigt nur die konfigurierte Präsentationsdauer des To-dos (keine gemessene Verarbeitung). */
function ProgressBar() {
  return (
    <span className="wf-task__bar" aria-hidden="true">
      <span style={{ animationDuration: `${TIMING.todo}ms` }} />
    </span>
  );
}

/**
 * "Was das System gerade tut": To-dos in Ausführungsreihenfolge. Zwischenergebnisse
 * werden nicht live eingeblendet: Kurzfassung und Befunde eines erledigten To-dos
 * öffnen sich erst auf Klick über "Details", ohne den Ablauf zu beeinflussen.
 */
export function TaskList({
  tasks,
  run,
  view,
  filterId,
}: {
  tasks: AgentTask[];
  run: WorkflowDemoState;
  view: StageView;
  filterId: string | null;
}) {
  const [opened, setOpened] = useState<ReadonlySet<number>>(() => new Set());
  const runningRef = useRef<HTMLLIElement>(null);
  const baseId = useId();
  const { states, running } = view;

  const waiting = states.indexOf('input');
  const current = running >= 0 ? running : waiting;

  useEffect(() => {
    if (current >= 0 && runningRef.current) keepVisible(runningRef.current);
  }, [current]);

  const toggle = (i: number) =>
    setOpened((cur) => {
      const next = new Set(cur);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  // Bei 1 s je To-do keine Ansage pro To-do (zu kleinteilig); nur der Stufenabschluss.
  const announce = view.mode === 'done' ? 'Stufe abgeschlossen' : '';

  return (
    <>
      <p className="sr-only" aria-live="polite">{announce}</p>
      <ul className="wf-tasks__list">
        {tasks.map((t, i) => {
          if (filterId && t.agent !== filterId) return null;
          const st = states[i];
          const details = todoDetails(t, run);
          const isRunning = i === running;
          const showDetails = details && st === 'done' && opened.has(i);
          const detailsId = `${baseId}-d${i}`;
          return (
            <li
              key={t.id ?? `${t.agent}-${t.text}`}
              ref={i === current ? runningRef : undefined}
              className={`wf-task wf-task--${st}${showDetails ? ' is-expanded' : ''}`}
            >
              <div className="wf-task__row">
                <span className="wf-task__mark">
                  {st === 'done' && <Icon name="check" size={13} />}
                  <span className="sr-only">{STATE_TEXT[st]}: </span>
                </span>
                <span className="wf-task__text">
                  {t.id && <span className="wf-task__id">{t.id}</span>}
                  {t.text}
                  {t.bold && <> <strong>{t.bold}</strong></>}
                </span>
                {t.tag && <em className={`wf-tag wf-tag--${t.tagTone ?? 'info'}`}>{t.tag}</em>}
                {details && st === 'done' && (
                  <button
                    type="button"
                    className="wf-task__toggle"
                    aria-expanded={opened.has(i)}
                    aria-controls={detailsId}
                    onClick={() => toggle(i)}
                  >
                    <span className="sr-only">Befunde zu {t.text} </span>
                    {opened.has(i) ? 'Weniger' : 'Details'}
                  </button>
                )}
              </div>

              {isRunning && <ProgressBar key={running} />}

              {showDetails && (
                <div id={detailsId}>
                  <p className="wf-task__summary">{details.summary}</p>
                  <ol className="wf-findings" aria-label={`Befunde: ${t.text}`}>
                    {details.findings.map((f, k) => (
                      <li key={k} className={`wf-finding wf-finding--${f.tone ?? 'plain'}`}>
                        <span className="wf-finding__label">{f.label}</span>
                        <span className="wf-finding__value">{f.value}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
