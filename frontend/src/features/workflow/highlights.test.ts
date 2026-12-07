import { describe, expect, it } from 'vitest';
import { initWorkflow, workflowReducer } from './controller';
import { createHighlights, submodelFill } from './create';
import { datasetFor } from './integration/mock';
import { integrationHighlights } from './integration/view';
import { publishedRun } from './passport';
import { exceptionHighlights, trustHighlights } from './quality';
import { REG_ASSESSMENT as A } from './regulatory/mock';
import { lightCounts, regHighlights } from './regulatory/view';
import { shareHighlights } from './share';
import type { Scenario, WorkflowDemoState } from './types';

function runTo(scenario: Scenario, steps: number): WorkflowDemoState {
  let s = initWorkflow(scenario);
  for (let i = 0; i < steps; i++) s = workflowReducer(s, { type: 'advance' });
  return s;
}

/** „Was dieser Schritt liefert“: Kennzahlen stammen aus denselben Daten wie die Kurzantworten. */
describe('Kennzahlen je Kapitel', () => {
  it('Understand: Pflichten mit Handlungsbedarf, Passanforderungen, nächste Pflichtfrist', () => {
    const [obligations, requirements, deadline] = regHighlights(A);
    expect(obligations).toMatchObject({ value: String(lightCounts(A.obligations).red), light: 'red' });
    expect(requirements.value).toBe(`${lightCounts(A.requirements).red} von ${A.requirements.length}`);
    expect(deadline.value).toMatch(/^\d{2}\.\d{2}\.\d{4}$/);
  });

  it('Connect: Verfügbarkeit und Widersprüche wie in der Datenkonsolidierung', () => {
    const d = datasetFor(initWorkflow('happy'));
    const [points, coverage, conflicts] = integrationHighlights(d);
    expect(points.value).toBe(String(d.consolidatedAttributes.length));
    expect(coverage.label).toContain(`${d.coverage.available} von ${d.coverage.total}`);
    expect(conflicts.value).toBe(String(d.consolidatedAttributes.filter((a) => a.status === 'conflicting').length));
  });

  it('Trust: eskalierte Abweichung erscheint als „in Klärung“, sonst als „geklärt“', () => {
    expect(trustHighlights(runTo('conflict', 4))[1]).toMatchObject({ value: '1', label: 'Abweichung in Klärung', light: 'red' });
    expect(trustHighlights(publishedRun())[1]).toMatchObject({ light: 'green' });
    expect(trustHighlights(publishedRun())[1].label).toMatch(/geklärt$/);
  });

  it('Abweichung prüfen: Abweichung und festgelegter Wert aus den Befunden K01/K04', () => {
    const [deviation, alternatives, decided] = exceptionHighlights(runTo('conflict', 4));
    expect(deviation.value).toMatch(/kg/);
    expect(alternatives.value).toBe('2');
    expect(decided.value).toMatch(/kg/);
  });

  it('Create: befüllte Felder summieren die Teilmodelle', () => {
    const run = publishedRun();
    const { submodels } = submodelFill(run);
    const [count, filled, version] = createHighlights(run);
    expect(count.value).toBe(String(submodels.length));
    expect(filled.value).toBe(`${submodels.reduce((n, s) => n + s.filled, 0)} von ${submodels.reduce((n, s) => n + s.fields.length, 0)}`);
    expect(version.value).toBe('1.0');
  });

  it('Share: veröffentlichte Version erst nach bestätigter Verifikation', () => {
    const live = shareHighlights(runTo('happy', 5));
    expect(live[0]).toMatchObject({ value: '0 von 3', light: 'yellow' });
    expect(live[1]).toMatchObject({ value: '–', label: 'noch nicht veröffentlicht' });
    const done = shareHighlights(publishedRun());
    expect(done[0]).toMatchObject({ value: '3 von 3', light: 'green' });
    expect(done[1]).toMatchObject({ value: '1.0', label: 'veröffentlichte Pass-Version' });
  });
});
