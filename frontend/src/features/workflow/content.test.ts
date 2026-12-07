import { describe, expect, it } from 'vitest';
import { detailFor, STEP_DETAIL, USER_TASKS } from './fixtures';
import type { StageId, StepDetail } from './types';
import { REG_TODO_VIEWS } from './regulatory/mock';
import { RESULT_BLOCKS } from './regulatory/view';
import { usedSources, workingAgent, type TaskState } from './tasks';

const NEW_PASSPORT_DETAILS: [string, StepDetail][] = (Object.keys(STEP_DETAIL) as StageId[]).flatMap((stage): [string, StepDetail][] =>
  stage === '02'
    ? [
        [`newPassport ${stage} (Nachforderung)`, detailFor({ scenario: 'newPassport', openGaps: 2 }, stage)],
        [`newPassport ${stage} (Übernahme)`, detailFor({ scenario: 'newPassport', openGaps: 0 }, stage)],
      ]
    : [[`newPassport ${stage}`, detailFor({ scenario: 'newPassport', openGaps: 0 }, stage)]],
);

describe('Szenario „Neuen Produktpass anlegen“ – Aufgaben des Menschen', () => {
  it('jede Aufgabe steht genau einmal im Ablauf und gehört dem Menschen', () => {
    const rows = NEW_PASSPORT_DETAILS.flatMap(([, d]) => d.tasks.filter((t) => t.userTask));
    expect(rows.map((t) => t.userTask).sort()).toEqual(Object.keys(USER_TASKS).sort());
    for (const [, d] of NEW_PASSPORT_DETAILS) {
      for (const t of d.tasks.filter((x) => x.userTask)) expect(d.workers.find((w) => w.id === t.agent)?.kind).toBe('human');
    }
  });

  it('andere Szenarien enthalten keine Aufgaben des Menschen', () => {
    for (const d of Object.values(STEP_DETAIL)) expect(d.tasks.some((t) => t.userTask)).toBe(false);
  });
});

describe('Hub-Inhalte je Schritt', () => {
  for (const [stage, d] of [...Object.entries(STEP_DETAIL), ...NEW_PASSPORT_DETAILS] as [string, StepDetail][]) {
    it(`${stage}: Aufgaben gehören zu vorhandenen Agenten und nutzen vorhandene Daten`, () => {
      const workerIds = new Set(d.workers.map((w) => w.id));
      expect(workerIds.size).toBe(d.workers.length);
      const dataIds = new Set(d.data.map((n) => n.id));
      expect(dataIds.size).toBe(d.data.length);
      for (const t of d.tasks) {
        expect(workerIds).toContain(t.agent);
        for (const src of t.sources ?? []) expect(dataIds).toContain(src);
      }
      // Jeder Agent ist klickbar und hat daher mindestens eine Aufgabe.
      for (const id of workerIds) expect(d.tasks.some((t) => t.agent === id)).toBe(true);
    });

    it(`${stage}: ausgegraute Daten werden von keiner Aufgabe genutzt`, () => {
      const muted = new Set(d.data.filter((n) => n.muted).map((n) => n.id));
      expect(d.tasks.flatMap((t) => t.sources ?? []).filter((id) => muted.has(id))).toEqual([]);
    });
  }
});

describe('Stufe 01 – Anforderungen bestimmen (R01–R09)', () => {
  const tasks = STEP_DETAIL['01'].tasks;

  it('ersetzt die To-do-Liste durch die neun fachlichen Schritte in Reihenfolge', () => {
    expect(tasks.map((t) => t.id)).toEqual(['R01', 'R02', 'R03', 'R04', 'R05', 'R06', 'R07', 'R08', 'R09']);
  });

  it('jedes To-do hat Befunde und eine Kurzfassung', () => {
    for (const t of tasks) {
      const v = REG_TODO_VIEWS[t.id!];
      expect(v.findings.length).toBeGreaterThan(0);
      expect(v.summary).not.toBe('');
    }
  });

  it('Ergebnisblöcke hängen nur an vorhandenen To-dos', () => {
    const ids = new Set(tasks.map((t) => t.id));
    for (const b of RESULT_BLOCKS) for (const dep of b.dependsOnTodoIds) expect(ids).toContain(dep);
  });

  it('keine Erfüllungs- oder Konformitätsbehauptung in den Befunden', () => {
    const text = JSON.stringify(REG_TODO_VIEWS);
    expect(text).not.toMatch(/rechtskonform|zertifiziert|Compliance erfüllt|konform\b/i);
  });
});

describe('Aufgabenzustände (Was das System gerade tut)', () => {
  const tasks = STEP_DETAIL['01'].tasks;
  const at = (running: number): TaskState[] => tasks.map((_, i) => (i < running ? 'done' : i === running ? 'running' : 'open'));

  it('der arbeitende Agent ist der Besitzer der laufenden Aufgabe', () => {
    expect(workingAgent(tasks, at(0))).toBe('product');
    expect(workingAgent(tasks, at(2))).toBe('company');
    expect(workingAgent(tasks, at(5))).toBe('regulatory');
  });

  it('ohne laufende Aufgabe: zuletzt erledigte, vor dem Start keiner', () => {
    expect(workingAgent(tasks, tasks.map(() => 'done'))).toBe('regulatory');
    expect(workingAgent(tasks, tasks.map(() => 'open'))).toBeNull();
  });

  it('genutzte Daten: nur laufende/erledigte Aufgaben, beim Filter nur die des Agenten', () => {
    expect(usedSources(tasks, at(0))).toEqual(new Set(['pdm']));
    expect(usedSources(tasks, at(3))).toEqual(new Set(['pdm', 'company', 'rules', 'law']));
    expect(usedSources(tasks, at(3), 'company')).toEqual(new Set(['company']));
    expect(usedSources(tasks, tasks.map(() => 'open')).size).toBe(0);
  });
});
