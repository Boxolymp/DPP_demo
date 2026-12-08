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
    // Der Ausnahmezweig ist offen, bis feststeht, dass er nicht benötigt wird.
    expect(s.status['03']).toBe('pending');
    expect(s.openGaps).toBe(0);
  });

  it('setzt offene Lücken je Szenario', () => {
    expect(initWorkflow('newPassport').openGaps).toBe(2);
  });

  it('„Neuen Produktpass anlegen“ arbeitet mit dem Folgeprodukt Battery X-300', () => {
    const s = initWorkflow('newPassport');
    expect(s.product).toMatchObject({ id: 'BAT-00300', name: 'Battery X-300', revision: 'Rev. 01' });
    expect(s.input).toEqual({ confirmed: [], manual: {}, approvals: [], shares: [] });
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

describe('workflowReducer – Ausnahmezweig', () => {
  it('Lieferantenlücken der X-300 führen über 03 zurück zur Vollständigkeitsprüfung', () => {
    let s = initWorkflow('newPassport');
    s = run(s, advance, advance, advance); // -> Produkt wählen -> 01 -> 02
    s = run(s, advance); // 02 Gateway: unvollständig -> 03
    expect(s.activeStep).toBe('03');
    s = run(s, advance); // 03 Antwort -> zurück zu 02
    expect(s.activeStep).toBe('02');
    expect(s.openGaps).toBe(0);
    s = run(s, advance); // 02 -> 04 (jetzt vollständig)
    expect(s.activeStep).toBe('04');
    expect(s.status['03']).toBe('completed');
  });
});

describe('workflowReducer – Aufgaben des Menschen', () => {
  it('Bestätigung speichert Aufgabe und Eingabe, protokolliert sie und ändert den Fortschritt nicht', () => {
    const s = run(initWorkflow('newPassport'), advance, advance, advance);
    const done = run(s, { type: 'confirm', task: 'complete', input: { manual: { 'battery.safetyInstructions': 'SI-1' } } });
    expect(done.input).toEqual({ confirmed: ['complete'], manual: { 'battery.safetyInstructions': 'SI-1' }, approvals: [], shares: [] });
    expect(done.events[done.events.length - 1]).toMatchObject({ step: '02', message: 'Datenlücke bearbeitet, Nachforderung gestartet' });
    expect(done.status).toEqual(s.status);
    expect(done.activeStep).toBe(s.activeStep);
  });

  const config = {
    start: 'template' as const,
    templateId: 'tpl-ev-x200',
    templateName: 'Batteriepass Elektrofahrzeugbatterie (Feb 2027)',
    templateCategory: 'ev',
    name: 'Batteriepass Battery X-300',
    purpose: 'Gesetzlicher Batteriepass',
    modules: ['service'],
    environment: 'pilot' as const,
  };

  it('Konfiguration und Produktbindung werden übernommen und protokolliert', () => {
    let s = run(initWorkflow('newPassport'), { type: 'confirm', task: 'configure', input: { setup: config } });
    expect(s.input.setup).toEqual(config);
    expect(s.events[s.events.length - 1]).toMatchObject({ step: 'start', message: 'Pass-Entwurf konfiguriert' });
    s = run(s, { type: 'confirm', task: 'product', input: { setup: { productId: 'BAT-00300', instanceId: 'X300-P-0001' } } });
    expect(s.input.setup).toEqual({ ...config, productId: 'BAT-00300', instanceId: 'X300-P-0001' });
    expect(s.events[s.events.length - 1].detail).toContain('Battery X-300 · Rev. 01 · X300-P-0001');
    s = run(s, advance);
    expect(s.activeStep).toBe('binding');
    s = run(s, advance);
    expect(s.events[s.events.length - 1]).toMatchObject({ step: '01', message: 'Produktpass-Anlage gestartet' });
  });

  it('ein beim Abgleich angepasstes Template wird als Anpassung protokolliert', () => {
    const ind = { ...config, templateId: 'd8888862-1338-42fe-9443-c59cbf9c591d', templateName: 'Industrie', templateCategory: 'industrial' };
    let s = run(initWorkflow('newPassport'), { type: 'confirm', task: 'configure', input: { setup: ind } });
    s = run(s, { type: 'confirm', task: 'matching', input: { setup: { templateId: 'tpl-ev-x200', templateName: 'EV', templateCategory: 'ev' } } });
    expect(s.input.setup).toMatchObject({ templateId: 'tpl-ev-x200', templateCategory: 'ev' });
    expect(s.events[s.events.length - 1].message).toBe('Regulatorische Baseline übernommen, Template angepasst');
  });

  it('Freigabe bindet die Prüfsumme; „Änderungen anfordern“ verlangt einen Kommentar und protokolliert ihn', () => {
    const s0 = run(initWorkflow('newPassport'), { type: 'confirm', task: 'configure', input: { setup: config } });
    expect(run(s0, { type: 'decide', decision: 'changes', comment: '  ' })).toBe(s0);
    const s1 = run(s0, { type: 'decide', decision: 'changes', comment: 'Sicherheitshinweise aktualisieren' });
    expect(s1.input.approvals).toHaveLength(1);
    expect(s1.input.approvals[0]).toMatchObject({ decision: 'changes', comment: 'Sicherheitshinweise aktualisieren' });
    expect(s1.events[s1.events.length - 1]).toMatchObject({ message: 'Änderungen angefordert', level: 'warning' });
    const s2 = run(s1, { type: 'confirm', task: 'approve' });
    expect(s2.input.approvals[1].decision).toBe('approve');
    expect(s2.input.approvals[1].hash).toMatch(/^[0-9a-f]{8}$/);
    expect(run(s2, { type: 'decide', decision: 'reject', comment: 'zu spät' })).toBe(s2);
  });

  it('doppelte Bestätigung und Bestätigung in anderen Szenarien bleiben wirkungslos', () => {
    const s = run(initWorkflow('newPassport'), { type: 'confirm', task: 'matching' });
    expect(run(s, { type: 'confirm', task: 'matching' })).toBe(s);
    const happy = initWorkflow('happy');
    expect(run(happy, { type: 'confirm', task: 'matching' })).toBe(happy);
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
    const reset = run(s, { type: 'reset', scenario: 'newPassport' as Scenario });
    expect(reset.activeStep).toBe('start');
    expect(reset.scenario).toBe('newPassport');
    expect(reset.runId).not.toBe(s.runId);
  });
});
