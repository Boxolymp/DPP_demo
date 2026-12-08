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
  it('jedes To-do der Stufe 04 hat Befunde und eine Kurzfassung', () => {
    const run = runTo('happy', 3); // 04 aktiv
    for (const t of STEP_DETAIL['04'].tasks) {
      const v = todoDetails(t, run);
      expect(v, t.text).toBeDefined();
      expect(v!.findings.length).toBeGreaterThan(0);
      expect(v!.summary).not.toBe('');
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
});

describe('Ergebnisspalte Trust – Fazit zur Freigabe', () => {
  it('DPP Readiness: Ja, freigegeben; offene Angaben werden nachgeliefert', () => {
    const v = trustVerdict(runTo('happy', 3));
    expect(v).toMatchObject({ answer: 'Ja', light: 'green' });
    expect(v.pending.length).toBe(5);
  });
});
