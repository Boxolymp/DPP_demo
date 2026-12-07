import { describe, expect, it } from 'vitest';
import { isLocalOnly, LEVEL_ORDER, PASSPORTS, passportPath, passportUrl, publicPassport, publishedRun } from './passport';

describe('QR-Ziel: mobile Pass-Seite', () => {
  it('baut die absolute Adresse aus der Basisadresse, auch unter einem Unterpfad', () => {
    expect(passportPath('BAT-00200')).toBe('passport/BAT-00200');
    expect(passportUrl('https://dpp.example.org', 'BAT-00200')).toBe('https://dpp.example.org/passport/BAT-00200');
    expect(passportUrl('https://dpp.example.org/demo/', 'BAT-00300')).toBe('https://dpp.example.org/demo/passport/BAT-00300');
  });

  it('erkennt Adressen, die ein Smartphone nicht erreicht', () => {
    expect(isLocalOnly('http://127.0.0.1:5173/passport/BAT-00200')).toBe(true);
    expect(isLocalOnly('http://localhost:4173/x')).toBe(true);
    expect(isLocalOnly('http://192.168.1.20:5173/passport/BAT-00200')).toBe(false);
  });
});

describe('Öffentliche Pass-Ansicht', () => {
  const passport = publicPassport();
  const rows = passport.sections.flatMap((s) => s.rows);
  const row = (label: string) => rows.find((r) => r.label === label);

  it('zeigt dasselbe Produkt wie das Cockpit nach der Veröffentlichung', () => {
    const run = publishedRun();
    expect(run.activeStep).toBe('published');
    expect(passport).toMatchObject({ id: 'BAT-00200', name: 'Battery X-200', revision: run.product.revision, dppVersion: '1.0' });
  });

  it('enthält nur Angaben der Zugriffsklasse „öffentlich“', () => {
    expect(rows.length).toBeGreaterThan(0);
    for (const label of ['Kathodenzusammensetzung', 'Anode und Elektrolyt', 'SoH-Erstwert je Batterie', 'Sicherheitshinweise']) {
      expect(row(label), label).toBeUndefined();
    }
  });

  it('Werte stimmen mit dem konsolidierten Datensatz überein; fehlende Werte heißen „noch nicht verfügbar“', () => {
    expect(row('Batteriemasse')).toMatchObject({ value: '480 kg', available: true });
    expect(row('Gehäusemasse (Massenabgleich)')).toMatchObject({ value: '40 kg', available: true }); // führende Quelle
    expect(row('CO₂-Fußabdruck gesamt')).toMatchObject({ value: 'noch nicht verfügbar', available: false });
    expect(rows.every((r) => r.value !== '' && r.value !== 'undefined')).toBe(true);
  });

  it('Wirtschaftsakteur und Komponenten wie im Datenbestand, ohne Lieferantendaten', () => {
    const operator = passport.sections.find((x) => x.id === 'wirtschaftsakteur');
    expect(operator?.rows.find((r) => r.label === 'Unternehmen')?.value).toBe('Muster Batterietechnik GmbH');
    expect(passport.sections.map((x) => x.title)).toEqual(expect.arrayContaining(['Komponente Zelle', 'Komponente Gehäuse']));
    expect(JSON.stringify(passport)).not.toMatch(/S-14|S-07/);
    expect(rows.find((r) => r.label === 'Zellchemie-Nachweis')?.value).toBe('liegt vor');
  });

  it('jede Angabe hat eine Ebene für den Filter', () => {
    expect(rows.every((r) => LEVEL_ORDER.includes(r.level))).toBe(true);
    expect(new Set(rows.map((r) => r.level)).size).toBeGreaterThan(1);
  });

  it('Historie nur mit belegten Ereignissen; Datum nur, wo im Datenbestand vorhanden', () => {
    expect(passport.history.map((e) => e.title)).toEqual(['Inverkehrbringen (geplant)', 'Produktpass veröffentlicht', 'Herstellung']);
    expect(passport.history.filter((e) => e.when).map((e) => e.when)).toEqual(['01.03.2027']);
  });
});

describe('Öffentliche Pass-Seite der Battery X-300 (Neuen Produktpass anlegen)', () => {
  const passport = publicPassport(publishedRun(PASSPORTS['BAT-00300']));
  const rows = passport.sections.flatMap((s) => s.rows);
  const row = (label: string) => rows.find((r) => r.label === label);

  it('eigene Kennung, eigene Werte aus dem Datensatz der X-300', () => {
    expect(passport).toMatchObject({ id: 'BAT-00300', name: 'Battery X-300', revision: 'Rev. 01', dppVersion: '1.0' });
    expect(row('Batteriemasse')).toMatchObject({ value: '395 kg', available: true });
    expect(row('Batteriechemie')?.value).toBe('LFP');
    expect(row('Zellchemie-Nachweis')?.value).toBe('liegt vor'); // nach der Nachforderung eingegangen
    expect(passport.history.filter((e) => e.when).map((e) => e.when)).toEqual(['01.06.2027']);
  });

  it('keine Lieferanten- und keine manuell erfassten internen Angaben', () => {
    expect(JSON.stringify(passport)).not.toMatch(/S-21|S-07|SI-0300/);
    expect(row('Sicherheitshinweise')).toBeUndefined();
  });

  it('unbekannte Kennung hat keinen Pass', () => {
    expect(PASSPORTS['BAT-99999']).toBeUndefined();
  });
});
