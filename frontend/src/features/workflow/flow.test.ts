import { describe, expect, it } from 'vitest';
import { initWorkflow, workflowReducer, type WorkflowAction } from './controller';
import { flowState, stageReached } from './graph';
import { publishingRows } from './publishing';
import type { Scenario, WorkflowDemoState } from './types';

const advance: WorkflowAction = { type: 'advance' };

function runTo(scenario: Scenario, steps: number): WorkflowDemoState {
  let s = initWorkflow(scenario);
  for (let i = 0; i < steps; i++) s = workflowReducer(s, advance);
  return s;
}

describe('flowState – durchlaufener Pfad', () => {
  it('ist zu Beginn komplett offen (grau)', () => {
    const f = flowState(initWorkflow('happy'));
    expect(Object.values(f).every((v) => v === false)).toBe(true);
  });

  it('färbt nur den Abschnitt bis zum aktiven Schritt', () => {
    const f = flowState(runTo('happy', 2)); // aktiv: 02
    expect(f.toS01).toBe(true);
    expect(f.toS02).toBe(true);
    expect(f.toGw1).toBe(false);
    expect(f.gw1Yes).toBe(false);
  });

  it('Happy Path: gesamter Hauptpfad durchlaufen, Ausnahmezweige und Rücksprünge nicht', () => {
    const f = flowState(runTo('happy', 6));
    expect([f.toS01, f.toS02, f.toGw1, f.gw1Yes, f.toGw2, f.gw2Yes, f.toS07, f.toEnd]).toEqual(Array(8).fill(true));
    expect([f.gw1No, f.gw2No, f.loop03, f.loop05]).toEqual([false, false, false, false]);
  });

  it('fehlende Daten: Nein-Zweig und Rücksprung 03 → 02 werden sichtbar', () => {
    const waiting = flowState(runTo('missingData', 3)); // aktiv: 03
    expect(waiting.gw1No).toBe(true);
    expect(waiting.loop03).toBe(false);
    const back = flowState(runTo('missingData', 4)); // Antwort eingegangen, wieder 02
    expect(back.loop03).toBe(true);
    expect(back.gw1Yes).toBe(false);
  });

  it('Konflikt: Nein-Zweig und Rücksprung 05 → 04', () => {
    const f = flowState(runTo('conflict', 5)); // 04 → 05 → zurück zu 04
    expect(f.gw2No).toBe(true);
    expect(f.loop05).toBe(true);
    expect(f.gw2Yes).toBe(false);
  });
});

describe('stageReached – Vorschau statt Ergebnisbehauptung', () => {
  it('künftige Schritte und die Übersicht gelten erst nach Erreichen als erreicht', () => {
    const s = runTo('happy', 2); // aktiv: 02
    expect(stageReached(s, 'start')).toBe(true);
    expect(stageReached(s, '01')).toBe(true);
    expect(stageReached(s, '02')).toBe(true);
    expect(stageReached(s, '04')).toBe(false);
    expect(stageReached(s, 'published')).toBe(false);
    expect(stageReached(runTo('happy', 6), 'published')).toBe(true);
  });
});

describe('Publikation – Status aus dem Run', () => {
  it('meldet vor der Aktion nichts als registriert', () => {
    const rows = publishingRows(runTo('happy', 5)); // aktiv: 07
    expect(rows.find((r) => r.label.startsWith('EU DPP Registry'))?.value).toBe('ausstehend');
    expect(rows.find((r) => r.label.startsWith('AAS'))?.value).toBe('Bestanden');
  });

  it('zeigt nach der simulierten Veröffentlichung die Kanalzustände', () => {
    const rows = publishingRows(runTo('happy', 6));
    expect(rows.find((r) => r.label.startsWith('EU DPP Registry'))?.value).toBe('registriert');
    expect(rows.every((r) => r.tone === 'ok')).toBe(true);
  });

  it('Abschluss enthält das kumulierte Protokoll aller Schritte, nicht nur Publishing', () => {
    const s = runTo('happy', 6);
    const steps = new Set(s.events.map((e) => e.step));
    for (const id of ['start', '01', '02', '04', '06', '07', 'published']) expect(steps.has(id as never)).toBe(true);
    expect(s.events[s.events.length - 1].message).toContain('Produktpass veröffentlicht');
  });
});
