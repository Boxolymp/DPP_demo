import { describe, expect, it } from 'vitest';
import { AREAS, externalLinkProps, flatAreaItems, topLevelItemOf, type AreaItem } from './pages';

describe('externalLinkProps', () => {
  it('liefert für interne Einträge nichts', () => {
    expect(externalLinkProps({ id: 'erp', label: 'ERP' })).toBeUndefined();
  });

  it('öffnet externe Seiten im neuen Tab', () => {
    expect(externalLinkProps({ id: 'x', label: 'X', href: 'https://example.org' })).toEqual({
      href: 'https://example.org',
      target: '_blank',
      rel: 'noopener noreferrer',
    });
  });
});

describe('Untereinträge der Bereiche', () => {
  it('PDM hat den Direkt-Import als Untereintrag; PDM selbst bleibt die CONTACT-Einbettung', () => {
    const sources = AREAS.find((a) => a.id === 'sources')!;
    const items: readonly AreaItem[] = sources.items;
    const pdm = items.find((i) => i.id === 'pdm')!;
    expect(pdm.children?.map((c) => c.id)).toEqual(['pdm-import']);
    expect(sources.embedUrl).toBe('http://127.0.0.1:8081/dashboard');
    expect(flatAreaItems(items).map((i) => i.id)).toContain('pdm-import');
    expect(topLevelItemOf(items, 'pdm-import')?.id).toBe('pdm');
    expect(topLevelItemOf(items, 'erp')?.id).toBe('erp');
  });

  it('Open DPP öffnet in einem neuen Tab (Login bleibt dort erhalten), nicht eingebettet', () => {
    const platforms = AREAS.find((a) => a.id === 'data-platforms')!;
    const openDpp = (platforms.items as readonly AreaItem[]).find((i) => i.id === 'open-dpp')!;
    expect(externalLinkProps(openDpp)).toMatchObject({ href: 'https://cloud.open-dpp.de', target: '_blank' });
    expect('embedUrl' in platforms).toBe(false);
  });

  it('Eintrags-IDs sind je Bereich eindeutig (Auswahl per ?item=)', () => {
    for (const area of AREAS) {
      const ids = flatAreaItems(area.items as readonly AreaItem[]).map((i) => i.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});
