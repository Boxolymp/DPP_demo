import { describe, expect, it } from 'vitest';
import { initWorkflow, workflowReducer } from './controller';
import { STEP_DETAIL } from './fixtures';
import { publishedRun } from './passport';
import { todoDetails } from './presentation';
import { channelLight, shareVerdict, shareViewsFor } from './share';
import type { WorkflowDemoState } from './types';

function runTo(steps: number): WorkflowDemoState {
  let s = initWorkflow('happy');
  for (let i = 0; i < steps; i++) s = workflowReducer(s, { type: 'advance' });
  return s;
}

describe('Kapitel Share – Bereitstellung', () => {
  it('vor der Bestätigung kein Erfolg: Fazit „Noch nicht“, Kanäle „Bestätigung steht aus“', () => {
    const run = runTo(5); // Stufe 07 aktiv, Kanäle noch ausstehend
    expect(run.activeStep).toBe('07');
    expect(shareVerdict(run)).toMatchObject({ answer: 'Noch nicht', light: 'yellow' });
    expect(shareViewsFor(run).S03.findings[0].value).toContain('Bestätigung steht aus');
  });

  it('nach bestätigter Verifikation: Ja, veröffentlicht mit Version', () => {
    const run = publishedRun();
    const v = shareVerdict(run);
    expect(v).toMatchObject({ answer: 'Ja', light: 'green' });
    expect(v.statement).toContain('(Version 1.0)');
    for (const t of STEP_DETAIL['07'].tasks) expect(todoDetails(t, run)?.findings.length, t.text).toBeGreaterThan(0);
  });

  it('Kanal-Ampel: bestätigt grün, ausstehend gelb, fehlgeschlagen rot, nicht konfiguriert grau', () => {
    expect([channelLight('success'), channelLight('pending'), channelLight('failed'), channelLight('notConfigured')]).toEqual(['green', 'yellow', 'red', 'grey']);
  });
});
