import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PageHero } from '../../components/ui/SectionCard';
import {
  AREAS,
  AREA_ITEM_PARAM,
  areaPath,
  externalLinkProps,
  flatAreaItems,
  topLevelItemOf,
  type Area,
  type AreaItem,
} from '../../lib/pages';

/** Einträge mit eigener Ansicht (`bereich/eintrag`); alle übrigen zeigen die Einbettung bzw. den Platzhalter. */
const ITEM_VIEWS: Partial<Record<string, LazyExoticComponent<ComponentType>>> = {
  'data-factory/datastructure': lazy(() =>
    import('../datastructure/DatastructureOverview').then((m) => ({ default: m.DatastructureOverview })),
  ),
  'sources/pdm-import': lazy(() => import('../pdm-import/PdmDirectImport').then((m) => ({ default: m.PdmDirectImport }))),
};

/**
 * Bereichsseite der Sidebar. Einträge mit eigener Ansicht zeigen diese; sonst zeigen Einträge bzw. Bereiche mit
 * `embedUrl` ausschließlich die eingebettete Anwendung; ohne beides bewusst nur Platzhalter, damit keine Inhalte erfunden werden.
 */
export function AreaPage({ areaId }: { areaId: Area['id'] }) {
  const area = AREAS.find((a) => a.id === areaId)!;
  const number = AREAS.indexOf(area) + 1;
  const [params] = useSearchParams();
  const items: readonly AreaItem[] = area.items;
  const selectedId = params.get(AREA_ITEM_PARAM);
  const item = flatAreaItems(items).find((i) => i.id === selectedId);
  const activeTop = topLevelItemOf(items, selectedId);
  const View = item ? ITEM_VIEWS[`${area.id}/${item.id}`] : undefined;
  const embedUrl = View ? undefined : (item?.embedUrl ?? ('embedUrl' in area ? area.embedUrl : undefined));
  const parentLabel = item && activeTop && activeTop !== item ? `${activeTop.label} · ` : '';

  if (embedUrl) {
    return <iframe className="area-embed" src={embedUrl} title={`${area.label}: ${item?.label ?? 'Dashboard'}`} />;
  }

  return (
    <div className="page">
      <PageHero
        title={`${number}. ${area.label}`}
        subtitle={item ? `Ausgewählt: ${parentLabel}${item.label}` : 'Bitte einen Eintrag auswählen.'}
      />
      <nav className="area-select" aria-label={`${area.label}: Auswahl`}>
        {items.map((i) => {
          const external = externalLinkProps(i);
          return external ? (
            <a key={i.id} {...external} className="area-select__item">
              {i.label}
            </a>
          ) : (
            <Link
              key={i.id}
              to={areaPath(area.id, i.id)}
              className={`area-select__item${i.id === activeTop?.id ? ' active' : ''}`}
              aria-current={i.id === item?.id ? 'page' : undefined}
            >
              {i.label}
            </Link>
          );
        })}
      </nav>
      {View ? (
        <Suspense fallback={<p className="loading" role="status">Wird geladen …</p>}>
          <View />
        </Suspense>
      ) : (
        <section className="card area-placeholder" aria-labelledby="area-placeholder-title">
          <h2 id="area-placeholder-title">{item ? item.label : area.label}</h2>
          <p className="muted">Inhalt in Vorbereitung.</p>
        </section>
      )}
    </div>
  );
}
