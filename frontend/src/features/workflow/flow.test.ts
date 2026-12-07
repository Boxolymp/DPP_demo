import { describe, expect, it } from 'vitest';
import { initWorkflow, workflowReducer, type WorkflowAction } from './controller';
import { progressAnnouncement, progressPercent, progressSteps, stageOf, stageReached, stepStateText } from './graph';
import { publishingRows } from './publishing';
import type { Scenario, StageId, WorkflowDemoState } from './types';

const advance: WorkflowAction = { type: 'advance' };

function runTo(scenario: Scenario, steps: number): WorkflowDemoState {
  let s = initWorkflow(scenario);
  for (let i = 0; i < steps; i++) s = workflowReducer(s, advance);
  return s;
}

const statuses = (s: WorkflowDemoState, running: StageId | null = null) =>
  progressSteps(s, running).map((x) => x.status);

describe('Fortschrittsnavigation – progressive Hauptschritte', () => {
  it('vor dem Start: kein Schritt sichtbar, 0 %', () => {
    const steps = progressSteps(initWorkflow('happy'), null);
    expect(steps.map((x) => `${x.no} ${x.title}`)).toEqual(['01 Understand', '02 Connect', '03 Trust', '04 Create', '05 Share']);
    expect(steps.every((x) => x.status === 'pending')).toBe(true);
    expect(progressPercent(steps)).toBe(0);
  });

  it('ein Schritt erscheint erst mit seinem tatsächlichen Start, nicht schon mit dem Abschluss des Vorgängers', () => {
    const ready = runTo('happy', 2); // 01 abgeschlossen, 02 bereit (wartet auf Klick)
    expect(statuses(ready)).toEqual(['completed', 'pending', 'pending', 'pending', 'pending']);
    expect(progressPercent(progressSteps(ready, null))).toBe(20);
    const running = progressSteps(ready, '02');
    expect(running[1]).toMatchObject({ status: 'active', running: true });
    expect(running.filter((x) => x.status === 'active')).toHaveLength(1);
  });

  it('läuft gerade: noch nicht abgeschlossen, auch in der Abschlussphase der Stufe', () => {
    expect(statuses(runTo('happy', 1), '01')[0]).toBe('active');
  });

  it('Happy Path: je Abschluss +20 %, am Ende 100 %', () => {
    const percents = [1, 2, 3, 4, 5, 6].map((n) => progressPercent(progressSteps(runTo('happy', n), null)));
    expect(percents).toEqual([0, 20, 40, 60, 80, 100]);
  });

  it('Nachforderung (X-300): Hauptschritt 02 bleibt offen bis nach Nachforderung und erneutem Durchlauf', () => {
    expect(statuses(runTo('newPassport', 3))[1]).toBe('active'); // 03 bereit
    expect(statuses(runTo('newPassport', 3), '03')[1]).toBe('active'); // 03 läuft – keine eigene Zeile
    expect(statuses(runTo('newPassport', 4))[1]).toBe('active'); // zurück zu 02
    expect(statuses(runTo('newPassport', 5))).toEqual(['completed', 'completed', 'pending', 'pending', 'pending']);
  });

  it('Konflikt: Hauptschritt 03 bleibt offen bis zur dokumentierten Entscheidung und erneuten Prüfung', () => {
    expect(statuses(runTo('conflict', 4))[2]).toBe('active');
    expect(statuses(runTo('conflict', 5))[2]).toBe('active');
    expect(statuses(runTo('conflict', 6))[2]).toBe('completed');
  });

  it('Status- und Ansagetext: "In Bearbeitung" nur, solange tatsächlich gearbeitet wird', () => {
    const ready = runTo('newPassport', 3);
    const [, waiting] = progressSteps(ready, null);
    expect(stepStateText(waiting, false)).toBe('Wartet auf Fortsetzung');
    const [, running] = progressSteps(ready, '03');
    expect(stepStateText(running, false)).toBe('In Bearbeitung');
    expect(stepStateText(running, true)).toBe('Pausiert');
    expect(stepStateText(running, false, true)).toBe('Wartet auf Ihre Eingabe');
    expect(stageOf(running, '03')).toBe('03'); // Klick zeigt die laufende Ausnahmestufe
    expect(stageOf(waiting, null)).toBe('02');
    expect(progressAnnouncement(progressSteps(initWorkflow('happy'), null), false, false)).toBe('');
    expect(progressAnnouncement(progressSteps(runTo('happy', 2), null), false, false)).toBe('Kapitel 01 Understand abgeschlossen – 1 von 5.');
    expect(progressAnnouncement(progressSteps(runTo('happy', 6), null), true, false)).toBe('Produktpass veröffentlicht.');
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
