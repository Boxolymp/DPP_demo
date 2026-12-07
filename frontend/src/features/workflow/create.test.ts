import { describe, expect, it } from 'vitest';
import { createVerdict, createViewsFor, submodelFill } from './create';
import { STEP_DETAIL } from './fixtures';
import { publishedRun } from './passport';
import { todoDetails } from './presentation';

describe('Kapitel Create – Abbildung auf IDTA-02035-Teilmodelle', () => {
  const run = publishedRun();
  const { submodels, unmapped } = submodelFill(run);
  const fill = (idta: string) => submodels.find((s) => s.entry.idta === idta)!;

  it('alle Datenpunkte sind einem der sieben Teilmodelle zugeordnet', () => {
    expect(submodels).toHaveLength(7);
    expect(unmapped).toEqual([]);
    expect(submodels.reduce((n, s) => n + s.fields.length, 0)).toBe(27);
  });

  it('Befüllung je Teilmodell folgt dem Datensatz (Widersprüche mit dem Wert der führenden Quelle)', () => {
    expect(fill('02035-1').light).toBe('green'); // Typenschild vollständig
    expect(fill('02035-4').light).toBe('green'); // Technische Daten inkl. Lebensdauer (führende Quelle)
    expect(fill('02035-3').light).toBe('grey'); // PCF: Berechnung folgt
    expect(fill('02035-6')).toMatchObject({ light: 'yellow', filled: 2 }); // Materialzusammensetzung teilweise
    expect(fill('02035-4').fields.find((f) => f.label === 'Gehäusemasse (Massenabgleich)')?.value).toBe('40 kg');
  });

  it('jede Aufgabe der Stufe 06 hat Details; Fazit nennt die nachzuliefernden Felder', () => {
    for (const t of STEP_DETAIL['06'].tasks) expect(todoDetails(t, run)?.findings.length, t.text).toBeGreaterThan(0);
    const v = createVerdict(run);
    expect(v).toMatchObject({ answer: 'Ja', light: 'green' });
    expect(v.empty).toHaveLength(8);
    expect(v.statement).toContain('(Version 1.0) ist als Asset Administration Shell erzeugt');
    expect(createViewsFor(run).C05.summary).toBe('Struktur gültig · 8 Felder ohne Wert');
  });
});
