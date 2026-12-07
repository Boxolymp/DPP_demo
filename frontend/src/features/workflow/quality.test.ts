import { describe, expect, it } from 'vitest';
import { initWorkflow, workflowReducer } from './controller';
import { STEP_DETAIL } from './fixtures';
import { todoDetails } from './presentation';
import { trustVerdict, trustViewsFor } from './quality';
import type { Scenario, WorkflowDemoState } from './types';

function runTo(scenario: Scenario, steps: number): WorkflowDemoState {
  let s = initWorkflow(scenario);
  for (let i = 0; i < steps; i++) s = workflowReducer(s, { type: 'advance' });
  return s;
}
const finding = (run: WorkflowDemoState, id: string, label: string) => trustViewsFor(run)[id].findings.find((f) => f.label === label);

describe('Kapitel Trust – Details je Arbeitsauftrag', () => {
  it('jedes To-do der Stufen 04 und 05 hat Befunde und eine Kurzfassung', () => {
    const run = runTo('conflict', 4); // 04 einmal durchlaufen, 05 aktiv
    for (const stage of ['04', '05'] as const) {
      for (const t of STEP_DETAIL[stage].tasks) {
        const v = todoDetails(t, run);
        expect(v, t.text).toBeDefined();
        expect(v!.findings.length).toBeGreaterThan(0);
        expect(v!.summary).not.toBe('');
      }
    }
  });

  it('Zahlen stammen aus dem konsolidierten Datensatz (Gesamtmasse, Einheiten, Abdeckung)', () => {
    const run = runTo('happy', 3); // 04 aktiv
    expect(finding(run, 'Q05', 'Gesamtmasse')?.value).toBe('480 kg');
    expect(trustViewsFor(run).Q02.findings[0].value).toContain('Einheit g → kg');
    expect(finding(run, 'Q01', 'Geprüfte Datenpunkte')?.value).toBe('27');
  });

  it('Happy Path: Abweichungen über die führende Quelle geklärt, Freigabe erteilt', () => {
    const run = runTo('happy', 3);
    expect(finding(run, 'Q06', 'Gehäusemasse (Massenabgleich)')).toMatchObject({ tone: 'info' });
    expect(finding(run, 'Q06', 'Gehäusemasse (Massenabgleich)')?.value).toContain('führende Quelle');
    expect(finding(run, 'Q07', 'Freigabe')).toMatchObject({ tone: 'ok' });
  });

  it('Fachlicher Konflikt: erst eskaliert und Freigabe zurückgestellt, nach der Entscheidung geklärt', () => {
    const open = runTo('conflict', 4);
    expect(finding(open, 'Q06', 'Gehäusemasse (Massenabgleich)')).toMatchObject({ tone: 'warn' });
    expect(finding(open, 'Q07', 'Freigabe')).toMatchObject({ value: 'zurückgestellt – Abweichung in Klärung', tone: 'warn' });
    const decided = runTo('conflict', 5); // 05 abgeschlossen, zurück zu 04
    expect(finding(decided, 'Q06', 'Gehäusemasse (Massenabgleich)')?.value).toContain('entschieden: 40 kg');
    expect(finding(decided, 'Q07', 'Freigabe')).toMatchObject({ tone: 'ok' });
  });

  it('Abweichung prüfen: Differenz, Alternativen und festgelegter Wert passen zur Gegenüberstellung', () => {
    const run = runTo('conflict', 4);
    expect(finding(run, 'K01', 'Abweichung')?.value).toBe('2 kg (5 %)');
    expect(trustViewsFor(run).K01.summary).toContain('40 kg');
    expect(trustViewsFor(run).K01.summary).toContain('42 kg');
    expect(finding(run, 'K04', 'Festgelegter Wert')?.value).toContain('40 kg');
  });
});

describe('Ergebnisspalte Trust – Fazit zur Freigabe', () => {
  it('DPP Readiness: Ja, freigegeben; offene Angaben werden nachgeliefert', () => {
    const v = trustVerdict(runTo('happy', 3));
    expect(v).toMatchObject({ answer: 'Ja', light: 'green', escalated: [] });
    expect(v.pending.length).toBe(5);
  });

  it('Fachlicher Konflikt: erst Nein (Gehäusemasse in Klärung), nach der Entscheidung Ja', () => {
    expect(trustVerdict(runTo('conflict', 4))).toMatchObject({ answer: 'Nein', light: 'red', escalated: ['Gehäusemasse (Massenabgleich)'] });
    expect(trustVerdict(runTo('conflict', 5))).toMatchObject({ answer: 'Ja', light: 'green', decided: ['Gehäusemasse (Massenabgleich)'] });
  });
});
