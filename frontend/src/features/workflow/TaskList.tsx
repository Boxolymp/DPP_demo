import { useEffect, useId, useRef, useState } from 'react';
import { Icon } from '../../components/ui/Icon';
import { todoDetails, type StageView } from './presentation';
import type { AgentTask, WorkflowDemoState } from './types';

const STATE_TEXT = { done: 'erledigt', running: 'läuft', open: 'ausstehend' } as const;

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

/**
 * Zeigt nur die konfigurierte Präsentationsdauer des To-dos (keine gemessene
 * Verarbeitung). Der Startversatz wird beim Mounten festgehalten, damit der
 * Balken beim Zurückwechseln an der richtigen Stelle steht, aber nicht springt.
 */
function ProgressBar({ durationMs, elapsedMs }: { durationMs: number; elapsedMs: number }) {
  const [offset] = useState(elapsedMs);
  return (
    <span className="wf-task__bar" aria-hidden="true">
      <span style={{ animationDuration: `${durationMs}ms`, animationDelay: `-${offset}ms` }} />
    </span>
  );
}

/**
 * "Was das System gerade tut": To-dos in Ausführungsreihenfolge. Das laufende
 * To-do öffnet seine Detailansicht inline und blendet die Befunde nacheinander
 * ein; abgeschlossene To-dos klappen zur Kurzfassung ein und lassen sich
 * manuell wieder öffnen, ohne den Ablauf zu beeinflussen.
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
  const { states, running, revealed } = view;

  useEffect(() => {
    if (running >= 0 && runningRef.current) keepVisible(runningRef.current);
  }, [running, revealed]);

  const toggle = (i: number) =>
    setOpened((cur) => {
      const next = new Set(cur);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  const announce = running >= 0 ? `Läuft: ${tasks[running].text}` : view.mode === 'done' ? 'Stufe abgeschlossen' : '';

  return (
    <>
      <p className="sr-only" aria-live="polite">{announce}</p>
      <ul className="wf-tasks__list">
        {tasks.map((t, i) => {
          if (filterId && t.agent !== filterId) return null;
          const st = states[i];
          const details = todoDetails(t, run);
          const isRunning = i === running;
          const showDetails = details && ((isRunning && revealed > 0) || (st === 'done' && opened.has(i)));
          const count = isRunning ? revealed : details?.findings.length ?? 0;
          const detailsId = `${baseId}-d${i}`;
          return (
            <li
              key={t.id ?? `${t.agent}-${t.text}`}
              ref={isRunning ? runningRef : undefined}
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

              {isRunning && <ProgressBar key={running} durationMs={view.runningMs} elapsedMs={view.elapsedMs} />}

              {details && st === 'done' && !opened.has(i) && <p className="wf-task__summary">{details.summary}</p>}

              {showDetails && (
                <ol className="wf-findings" id={detailsId} aria-label={`Befunde: ${t.text}`}>
                  {details.findings.slice(0, count).map((f, k) => (
                    <li key={k} className={`wf-finding wf-finding--${f.tone ?? 'plain'}`}>
                      <span className="wf-finding__label">{f.label}</span>
                      <span className="wf-finding__value">{f.value}</span>
                    </li>
                  ))}
                </ol>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
