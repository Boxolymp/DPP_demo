import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { Icon, type IconName } from '../../components/ui/Icon';
import type { StepDetail, WorkerKind } from './types';

/**
 * Hub nach dem KI-Agenten-Vorbild: links Agenten/Services, Mitte der Knoten des
 * Schritts, rechts die Daten. Der arbeitende (bzw. angeklickte) Agent erhält einen
 * Strang in seiner Farbe in die Mitte, genutzte Daten einen grünen. Die Stränge
 * werden aus den gemessenen Kartenpositionen gezeichnet (ResizeObserver, Cleanup
 * beim Unmount).
 */

const KIND_ICON: Record<WorkerKind, IconName> = { agent: 'robot', service: 'gear', human: 'users' };

interface Anchor {
  id: string;
  x: number;
  y: number;
}

interface Geometry {
  w: number;
  h: number;
  left: Anchor[];
  right: Anchor[];
  cx: number;
  cy: number;
  r: number;
}

function useGeometry(ref: RefObject<HTMLDivElement>): Geometry | null {
  const [geo, setGeo] = useState<Geometry | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const box = el.getBoundingClientRect();
      const anchors = (attr: 'left' | 'right') =>
        Array.from(el.querySelectorAll<HTMLElement>(`[data-wire-${attr}]`)).map((n) => {
          const r = n.getBoundingClientRect();
          return {
            id: n.dataset[attr === 'left' ? 'wireLeft' : 'wireRight'] ?? '',
            x: (attr === 'left' ? r.right : r.left) - box.left,
            y: r.top - box.top + r.height / 2,
          };
        });
      const core = el.querySelector<HTMLElement>('[data-wire-core]')?.getBoundingClientRect();
      if (!core) return;
      setGeo({
        w: box.width,
        h: box.height,
        left: anchors('left'),
        right: anchors('right'),
        cx: core.left - box.left + core.width / 2,
        cy: core.top - box.top + core.height / 2,
        r: core.width / 2,
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return geo;
}

/** Strang mit waagerechtem Austritt und Eintritt (kubische Bézierkurve). */
function curve(x1: number, y1: number, x2: number, y2: number): string {
  const k = (x2 - x1) * 0.5;
  return `M${x1},${y1} C${x1 + k},${y1} ${x2 - k},${y2} ${x2},${y2}`;
}

/** Punkt auf dem Kreisrand; die Stränge fächern leicht auf statt in einem Punkt zu enden. */
function rim(g: Geometry, y: number, side: -1 | 1) {
  const dy = Math.max(-g.r * 0.7, Math.min(g.r * 0.7, (y - g.cy) * 0.4));
  return { x: g.cx + side * Math.sqrt(g.r * g.r - dy * dy), y: g.cy + dy };
}

export function AgentHub({
  detail,
  highlightId,
  filterId,
  used,
  working,
  finished,
  tasksId,
  onSelect,
}: {
  detail: StepDetail;
  /** Agent mit farbigem Strang: der arbeitende oder der angeklickte. */
  highlightId: string;
  /** Angeklickter Agent, nach dem die Aufgabenliste gefiltert ist. */
  filterId: string | null;
  /** Daten mit grünem Strang. */
  used: Set<string>;
  /** Schritt läuft oder lief: farbige Stränge; in der Vorschau alles grau. */
  working: boolean;
  /** Schritt abgeschlossen: Haken an Agenten und genutzten Daten. */
  finished: boolean;
  tasksId: string;
  onSelect: (id: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const geo = useGeometry(ref);
  const tone = (id: string) => detail.workers.find((w) => w.id === id)?.tone ?? 'violet';

  const wires = geo && (
    <svg className="wf-ahub__wires" width={geo.w} height={geo.h} viewBox={`0 0 ${geo.w} ${geo.h}`} aria-hidden="true">
      {geo.left.map((a) => {
        const end = rim(geo, a.y, -1);
        const active = working && a.id === highlightId;
        return (
          <path
            key={`l-${a.id}`}
            className={`wf-wire${active ? ` wf-wire--agent wf-wire--${tone(a.id)}` : ''}`}
            d={curve(a.x, a.y, end.x, end.y)}
          />
        );
      })}
      {geo.right.map((a) => {
        const start = rim(geo, a.y, 1);
        return <path key={`r-${a.id}`} className={`wf-wire${used.has(a.id) ? ' wf-wire--data' : ''}`} d={curve(start.x, start.y, a.x, a.y)} />;
      })}
    </svg>
  );

  return (
    <div className="wf-ahub" ref={ref}>
      {wires}
      <span className="wf-ahub__label wf-ahub__label--left">{detail.workersLabel}</span>
      <span className="wf-ahub__label wf-ahub__label--right">{detail.dataLabel}</span>

      <div className="wf-ahub__col wf-ahub__col--left">
        {detail.workers.map((w) => {
          const isFilter = w.id === filterId;
          const isWorking = working && w.id === highlightId;
          return (
            <button
              key={w.id}
              type="button"
              data-wire-left={w.id}
              className={`wf-agent wf-agent--${w.kind} wf-agent--${w.tone ?? 'violet'}${isWorking ? ' is-working' : ''}${isFilter ? ' is-selected' : ''}`}
              aria-pressed={isFilter}
              title={isFilter ? 'Erneut klicken: alle Aufgaben anzeigen' : 'Aufgaben dieses Agenten anzeigen'}
              aria-controls={tasksId}
              onClick={() => onSelect(w.id)}
            >
              <span className="wf-agent__icon"><Icon name={KIND_ICON[w.kind]} size={26} /></span>
              <span className="wf-agent__text">
                <span className="wf-agent__label">{w.label}</span>
                {w.sublabel && <small>{w.sublabel}</small>}
              </span>
              {finished && (
                <span className="wf-mini-check" role="img" aria-label="erledigt"><Icon name="check" size={13} /></span>
              )}
            </button>
          );
        })}
      </div>

      <div className="wf-ahub__core">
        <span className="wf-ahub__circle" data-wire-core>
          <span className="wf-ahub__logo"><Icon name={detail.hubIcon} size={30} /></span>
        </span>
        <strong className="wf-ahub__title">{detail.hubTitle}</strong>
        <small className="wf-ahub__sub">{detail.hubSublabel}</small>
        {detail.hubFooter && (
          <div className="wf-ahub__footer">
            {detail.hubFooter.map((f) => (
              <span key={f.label} className="wf-ahub__fn">
                <span className="wf-ahub__fn-icon"><Icon name={f.icon} size={15} /></span>
                {f.label}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="wf-ahub__col wf-ahub__col--right">
        {detail.data.map((d) => {
          const inUse = used.has(d.id);
          return (
            <div
              key={d.id}
              data-wire-right={d.id}
              className={`wf-datanode${inUse ? ' is-used' : ''}${d.muted ? ' is-muted' : ''}`}
            >
              <span className="wf-datanode__icon"><Icon name={d.icon} size={20} /></span>
              <span className="wf-agent__text">
                <span className="wf-agent__label">
                  {d.label}
                  {d.badge && <em className="wf-datanode__badge">{d.badge}</em>}
                </span>
                {d.sublabel && <small>{d.sublabel}</small>}
              </span>
              {inUse && <span className="sr-only">(wird vom ausgewählten Agenten genutzt)</span>}
              {inUse && finished && (
                <span className="wf-mini-check" role="img" aria-label="erledigt"><Icon name="check" size={13} /></span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
