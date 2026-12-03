import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { Icon } from '../../components/ui/Icon';
import { AREAS, AREA_ITEM_PARAM, areaPath, externalLinkProps, topLevelItemOf, type Area, type AreaItem } from '../../lib/pages';

function ItemLink({ areaId, item, active, sub = false }: { areaId: Area['id']; item: AreaItem; active: boolean; sub?: boolean }) {
  const external = externalLinkProps(item);
  const className = `switcher__item sidebar__item${sub ? ' sidebar__item--sub' : ''}`;
  return external ? (
    <a {...external} className={className}>
      {item.label}
    </a>
  ) : (
    <Link
      to={areaPath(areaId, item.id)}
      className={`${className}${active ? ' active' : ''}`}
      aria-current={active ? 'page' : undefined}
    >
      {item.label}
    </Link>
  );
}

/**
 * Dauerhaft sichtbare Bereichsnavigation im Stil der Header-Umschalter.
 * Je Bereich ein Dropdown mit den Einträgen; der Bereich der aktuellen Seite ist aufgeklappt.
 * Einträge mit Untereinträgen (z. B. PDM → Direkt-Import) haben ein eigenes Dropdown; der Eintrag selbst bleibt ein Link.
 */
export function Sidebar() {
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const selected = params.get(AREA_ITEM_PARAM);
  const current = AREAS.find((a) => pathname === areaPath(a.id))?.id;
  const currentParent = current
    ? topLevelItemOf(AREAS.find((a) => a.id === current)!.items as readonly AreaItem[], selected)
    : undefined;
  const parentKey = currentParent?.children ? `${current}/${currentParent.id}` : undefined;
  const [open, setOpen] = useState<ReadonlySet<string>>(
    () => new Set([current, parentKey].filter((k): k is string => Boolean(k))),
  );

  useEffect(() => {
    setOpen((s) => {
      const missing = [current, parentKey].filter((k): k is string => Boolean(k) && !s.has(k!));
      return missing.length ? new Set([...s, ...missing]) : s;
    });
    // `selected` als Abhängigkeit: Auch der Wechsel PDM → Untereintrag klappt ein zuvor geschlossenes Dropdown wieder auf.
  }, [current, parentKey, selected]);

  const toggle = (id: string) =>
    setOpen((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <aside id="sidebar" className="sidebar">
      <nav aria-label="Bereiche">
        <ul className="sidebar__groups">
          {AREAS.map((area) => {
            const isOpen = open.has(area.id);
            const listId = `sidebar-${area.id}`;
            return (
              <li key={area.id} className="switcher switcher--stack">
                <button
                  type="button"
                  className={`switcher__item sidebar__toggle${area.id === current ? ' current' : ''}`}
                  aria-expanded={isOpen}
                  aria-controls={listId}
                  onClick={() => toggle(area.id)}
                >
                  <Icon name={area.icon} size={16} />
                  {area.label}
                  <span className="sidebar__chevron">
                    <Icon name="chevron" size={14} />
                  </span>
                </button>
                <ul id={listId} className="sidebar__items" hidden={!isOpen}>
                  {(area.items as readonly AreaItem[]).map((item) => {
                    const isActive = (id: string) => area.id === current && selected === id;
                    if (!item.children) {
                      return (
                        <li key={item.id}>
                          <ItemLink areaId={area.id} item={item} active={isActive(item.id)} />
                        </li>
                      );
                    }
                    const key = `${area.id}/${item.id}`;
                    const subOpen = open.has(key);
                    const subId = `sidebar-${area.id}-${item.id}`;
                    return (
                      <li key={item.id}>
                        <div className="sidebar__row">
                          <ItemLink areaId={area.id} item={item} active={isActive(item.id)} />
                          <button
                            type="button"
                            className="sidebar__subtoggle"
                            aria-expanded={subOpen}
                            aria-controls={subId}
                            aria-label={`${item.label}: Unterseiten ${subOpen ? 'einklappen' : 'aufklappen'}`}
                            onClick={() => toggle(key)}
                          >
                            <span className="sidebar__chevron">
                              <Icon name="chevron" size={14} />
                            </span>
                          </button>
                        </div>
                        <ul id={subId} className="sidebar__items" hidden={!subOpen}>
                          {item.children.map((child) => (
                            <li key={child.id}>
                              <ItemLink areaId={area.id} item={child} active={isActive(child.id)} sub />
                            </li>
                          ))}
                        </ul>
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ul>
      </nav>
    </aside>
  );
}
