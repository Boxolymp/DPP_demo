import { describe, expect, it } from 'vitest';
import {
  categoryOfSpec,
  EMPTY_RANGE,
  filterTemplates,
  OFFICIAL_TEMPLATES,
  OWN_TEMPLATES,
  parseTemplateFile,
  templateDocument,
  templateStats,
} from './templates';

describe('Template-Katalog – Filter', () => {
  const all = [...OWN_TEMPLATES, ...OFFICIAL_TEMPLATES];

  it('filtert nach Status', () => {
    expect(filterTemplates(all, ['archived'], EMPTY_RANGE).map((t) => t.id)).toEqual(['tpl-ev-pilot']);
    expect(filterTemplates(all, [], EMPTY_RANGE)).toEqual([]);
  });

  it('filtert nach Erstellungszeitraum, Grenzen einschließlich, leere Grenze offen', () => {
    const own = filterTemplates(OWN_TEMPLATES, ['draft', 'published', 'archived'], { from: '2026-11-23', to: '2026-11-23' });
    expect(own.map((t) => t.id)).toEqual(['tpl-ev-x200']);
    expect(filterTemplates(OWN_TEMPLATES, ['draft', 'published', 'archived'], { from: '2026-12-01', to: '' })).toHaveLength(1);
    expect(filterTemplates(OWN_TEMPLATES, ['draft', 'published', 'archived'], { from: '', to: '2026-07-01' })).toHaveLength(1);
  });
});

describe('Template-Struktur', () => {
  it('sechs Teilmodelle; Zugriffsklassen summieren sich zur Elementzahl', () => {
    const s = templateStats();
    expect(s.submodels).toBe(6);
    expect(Object.values(s.byAccess).reduce((a, b) => a + b, 0)).toBe(s.elements);
    expect(s.byAccess['öffentlich']).toBeGreaterThan(0);
  });

  it('Kategorie aus der Inhaltsspezifikation', () => {
    expect(categoryOfSpec('Other_Industrial_Above_2kWh_Feb27_2.0.1')).toBe('industrial');
    expect(categoryOfSpec('EV_Feb27_2.0.1')).toBe('ev');
    expect(categoryOfSpec('LMT_Feb27_2.0.1')).toBe('lmt');
    expect(categoryOfSpec('Unbekannt')).toBeUndefined();
    expect(categoryOfSpec(undefined)).toBeUndefined();
  });
});

describe('Template-Import', () => {
  /** Ausschnitt im Aufbau einer open-dpp-Exportdatei (AAS-Umgebung mit Rechten und Werten). */
  const openDpp = {
    id: 'd8888862',
    environment: {
      assetAdministrationShells: [
        {
          displayName: [
            { language: 'de', text: 'Batteriepass (Sonstige Industriebatterien über 2 kWh Feb 2027)' },
            { language: 'en', text: 'Battery passport' },
          ],
        },
      ],
      submodels: [
        {
          idShort: 'dppHeader',
          submodelElements: [
            { idShort: 'granularity', value: [] },
            {
              idShort: 'contentSpecificationIds',
              value: [{ idShort: 'row_1', value: [{ idShort: 'value', value: 'Other_Industrial_Above_2kWh_Feb27_2.0.1' }] }],
            },
          ],
        },
        { idShort: 'batteryMaterialsAndComposition', submodelElements: [{ idShort: 'batteryChemistry' }] },
        { idShort: 'eigenesTeilmodell', submodelElements: [] },
      ],
    },
    format: 'open-dpp:json',
  };

  it('liest Name, Inhaltsspezifikation, Kategorie und Struktur einer open-dpp-Datei', () => {
    const r = parseTemplateFile(JSON.stringify(openDpp), 'template.json');
    expect(r).toEqual({
      ok: true,
      template: {
        fileName: 'template.json',
        name: 'Batteriepass (Sonstige Industriebatterien über 2 kWh Feb 2027)',
        contentSpecificationId: 'Other_Industrial_Above_2kWh_Feb27_2.0.1',
        category: 'industrial',
        submodels: 3,
        elements: 3,
        known: 2,
      },
    });
  });

  it('akzeptiert eine reine AAS-Umgebung ohne Namen (Dateiname als Ersatz)', () => {
    const r = parseTemplateFile(JSON.stringify({ submodels: [{ idShort: 'x', submodelElements: [] }] }), 'aas.json');
    expect(r).toMatchObject({ ok: true, template: { name: 'aas.json', category: undefined, submodels: 1 } });
  });

  it('meldet ungültiges JSON und Dateien ohne Teilmodelle verständlich', () => {
    expect(parseTemplateFile('{kaputt', 'a.json')).toEqual({ ok: false, error: 'Die Datei ist kein gültiges JSON.' });
    expect(parseTemplateFile('[]', 'a.json')).toMatchObject({ ok: false });
    expect(parseTemplateFile('{"environment":{}}', 'a.json')).toMatchObject({ ok: false });
  });

  it('ein heruntergeladenes Template lässt sich wieder importieren (gleiche Struktur und Kategorie)', () => {
    for (const t of [...OWN_TEMPLATES, ...OFFICIAL_TEMPLATES]) {
      const r = parseTemplateFile(JSON.stringify(templateDocument(t)), 'x.json');
      expect(r).toMatchObject({
        ok: true,
        template: { name: t.name, category: t.category, submodels: 6, known: 6, elements: templateStats().elements },
      });
    }
  });
});
