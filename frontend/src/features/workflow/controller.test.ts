import { describe, expect, it } from 'vitest';
import { initWorkflow, workflowReducer, type WorkflowAction } from './controller';
import type { Scenario, WorkflowDemoState } from './types';

/** Wendet mehrere Aktionen nacheinander an. */
function run(state: WorkflowDemoState, ...actions: WorkflowAction[]): WorkflowDemoState {
  return actions.reduce(workflowReducer, state);
}

const advance: WorkflowAction = { type: 'advance' };

describe('workflowReducer – Initialisierung', () => {
  it('startet im Startzustand mit Battery X-200 und leerem Fortschritt', () => {
    const s = initWorkflow('happy');
    expect(s.activeStep).toBe('start');
    expect(s.product.id).toBe('BAT-00200');
    expect(s.simulated).toBe(true);
    // Ausnahmezweige sind offen, bis feststeht, dass sie nicht benötigt werden.
    expect(s.status['03']).toBe('pending');
    expect(s.status['05']).toBe('pending');
    expect(s.openGaps).toBe(0);
  });

  it('setzt offene Lücken bzw. Konflikte je Szenario', () => {
    expect(initWorkflow('newPassport').openGaps).toBe(2);
    expect(initWorkflow('conflict').openConflicts).toBe(1);
  });

  it('„Neuen Produktpass anlegen“ arbeitet mit dem Folgeprodukt Battery X-300', () => {
    const s = initWorkflow('newPassport');
    expect(s.product).toMatchObject({ id: 'BAT-00300', name: 'Battery X-300', revision: 'Rev. 01' });
    expect(s.input).toEqual({ confirmed: [], manual: {} });
  });
});

describe('workflowReducer – Happy Path', () => {
  it('führt über 01 → 02 → 04 → 06 → 07 → published ohne Ausnahmezweige', () => {
    let s = initWorkflow('happy');
    s = run(s, advance); // start -> 01
    expect(s.activeStep).toBe('01');
    s = run(s, advance); // 01 -> 02
    expect(s.activeStep).toBe('02');
    s = run(s, advance); // 02 -> 04 (Gateway: vollständig)
    expect(s.activeStep).toBe('04');
    s = run(s, advance); // 04 -> 06
    expect(s.activeStep).toBe('06');
    expect(s.qualityGatePassed).toBe(true);
    s = run(s, advance); // 06 -> 07
    expect(s.activeStep).toBe('07');
    s = run(s, advance); // 07 -> published
    expect(s.activeStep).toBe('published');
    expect(s.status['03']).toBe('notRequired');
    expect(s.status['05']).toBe('notRequired');
    expect(s.publishing.verification).toBe('success');
    expect(s.dppVersion).toBe('1.0');
  });

  it('löst auf der Abschlussübersicht keine weitere Veröffentlichung aus', () => {
    let s = initWorkflow('happy');
    for (let i = 0; i < 6; i++) s = run(s, advance);
    const before = s;
    const after = run(s, advance);
    expect(after).toBe(before);
  });
});

describe('workflowReducer – Ausnahmezweige', () => {
  it('Lieferantenlücken der X-300 führen über 03 zurück zur Vollständigkeitsprüfung', () => {
    let s = initWorkflow('newPassport');
    s = run(s, advance, advance); // -> 01 -> 02
    s = run(s, advance); // 02 Gateway: unvollständig -> 03
    expect(s.activeStep).toBe('03');
    s = run(s, advance); // 03 Antwort -> zurück zu 02
    expect(s.activeStep).toBe('02');
    expect(s.openGaps).toBe(0);
    s = run(s, advance); // 02 -> 04 (jetzt vollständig)
    expect(s.activeStep).toBe('04');
    expect(s.status['03']).toBe('completed');
  });

  it('fachlicher Konflikt führt über 05 zurück zur Qualitätsprüfung', () => {
    let s = initWorkflow('conflict');
    s = run(s, advance, advance, advance); // -> 04
    expect(s.activeStep).toBe('04');
    s = run(s, advance); // 04 -> 05 (Konflikt)
    expect(s.activeStep).toBe('05');
    s = run(s, advance); // 05 Entscheidung -> zurück zu 04
    expect(s.activeStep).toBe('04');
    expect(s.openConflicts).toBe(0);
    s = run(s, advance); // 04 -> 06
    expect(s.activeStep).toBe('06');
    expect(s.status['05']).toBe('completed');
  });
});

describe('workflowReducer – Aufgaben des Menschen', () => {
  it('Bestätigung speichert Aufgabe und Eingabe, protokolliert sie und ändert den Fortschritt nicht', () => {
    const s = run(initWorkflow('newPassport'), advance, advance);
    const done = run(s, { type: 'confirm', task: 'complete', input: { manual: { 'battery.safetyInstructions': 'SI-1' } } });
    expect(done.input).toEqual({ confirmed: ['complete'], manual: { 'battery.safetyInstructions': 'SI-1' } });
    expect(done.events[done.events.length - 1]).toMatchObject({ step: '02', message: 'Angaben ergänzt, Nachforderung gestartet' });
    expect(done.status).toEqual(s.status);
    expect(done.activeStep).toBe(s.activeStep);
  });

  it('Ausgangsbasis und Produkt werden übernommen und protokolliert', () => {
    const tpl = { source: 'template' as const, templateId: 'tpl-ev-x200', templateName: 'Batteriepass Elektrofahrzeugbatterie (Feb 2027)', templateCategory: 'ev' };
    let s = run(initWorkflow('newPassport'), { type: 'confirm', task: 'template', input: { setup: tpl } });
    expect(s.input.setup).toEqual(tpl);
    expect(s.events[s.events.length - 1]).toMatchObject({ step: 'start', message: 'Template gewählt' });
    s = run(s, { type: 'confirm', task: 'product', input: { setup: { productId: 'BAT-00300' } } });
    expect(s.input.setup).toEqual({ ...tpl, productId: 'BAT-00300' });
    expect(s.events[s.events.length - 1].detail).toContain('Battery X-300 · Rev. 01');
    s = run(s, advance);
    expect(s.events[s.events.length - 1]).toMatchObject({ step: '01', message: 'Produktpass-Anlage gestartet' });
    expect(s.events[s.events.length - 1].detail).toContain(tpl.templateName);
  });

  it('ein beim Prüfen angepasstes Template wird als Anpassung protokolliert', () => {
    const ind = { source: 'template' as const, templateId: 'd8888862-1338-42fe-9443-c59cbf9c591d', templateName: 'Industrie', templateCategory: 'industrial' };
    let s = run(initWorkflow('newPassport'), { type: 'confirm', task: 'template', input: { setup: ind } });
    s = run(s, { type: 'confirm', task: 'classify', input: { setup: { templateId: 'tpl-ev-x200', templateName: 'EV', templateCategory: 'ev' } } });
    expect(s.input.setup).toMatchObject({ templateId: 'tpl-ev-x200', templateCategory: 'ev' });
    expect(s.events[s.events.length - 1].message).toBe('Einstufung bestätigt, Template angepasst');
  });

  it('doppelte Bestätigung und Bestätigung in anderen Szenarien bleiben wirkungslos', () => {
    const s = run(initWorkflow('newPassport'), { type: 'confirm', task: 'classify' });
    expect(run(s, { type: 'confirm', task: 'classify' })).toBe(s);
    const happy = initWorkflow('happy');
    expect(run(happy, { type: 'confirm', task: 'classify' })).toBe(happy);
  });
});

describe('workflowReducer – Ansicht und Reset', () => {
  it('das Betrachten eines Schritts ändert Fortschritt und Daten nicht', () => {
    let s = initWorkflow('happy');
    s = run(s, advance, advance); // aktiv: 02
    const selected = run(s, { type: 'select', stage: '01' });
    expect(selected.selectedStep).toBe('01');
    expect(selected.activeStep).toBe('02');
    expect(selected.status).toEqual(s.status);
  });

  it('Reset erzeugt eine frische Run-Instanz im gewählten Szenario', () => {
    let s = initWorkflow('happy');
    s = run(s, advance, advance);
    const reset = run(s, { type: 'reset', scenario: 'conflict' as Scenario });
    expect(reset.activeStep).toBe('start');
    expect(reset.scenario).toBe('conflict');
    expect(reset.runId).not.toBe(s.runId);
  });
});
