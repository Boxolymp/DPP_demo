import { describe, expect, it } from 'vitest';
import { STEP_DETAIL, STEP_WORKSPACE } from './fixtures';
import { taskStates, usedSources, workingAgent } from './tasks';

describe('Hub-Inhalte je Schritt', () => {
  for (const [stage, d] of Object.entries(STEP_DETAIL)) {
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

describe('Aufgabenzustände (Was das System gerade tut)', () => {
  const tasks = STEP_DETAIL['01'].tasks;

  it('Schritt 01 live entspricht dem Vorbild: 4 erledigt, 1 läuft, 1 offen', () => {
    expect(taskStates(tasks, 'live')).toEqual(['done', 'done', 'done', 'done', 'running', 'open']);
  });

  it('der arbeitende Agent ist der Besitzer der laufenden Aufgabe', () => {
    expect(workingAgent(tasks, taskStates(tasks, 'live'))).toBe('regulatory');
  });

  it('abgeschlossen: alles erledigt; Vorschau: alles offen und keine Daten genutzt', () => {
    expect(new Set(taskStates(tasks, 'done'))).toEqual(new Set(['done']));
    const preview = taskStates(tasks, 'preview');
    expect(new Set(preview)).toEqual(new Set(['open']));
    expect(usedSources(tasks, preview).size).toBe(0);
  });

  it('ohne explizite Momentaufnahme läuft im aktiven Schritt die letzte Aufgabe', () => {
    const states = taskStates(STEP_DETAIL['07'].tasks, 'live');
    expect(states[states.length - 1]).toBe('running');
    expect(states.filter((s) => s === 'running')).toHaveLength(1);
  });

  it('genutzte Daten: alle laufenden/erledigten, beim Filter nur die des Agenten', () => {
    const states = taskStates(tasks, 'live');
    expect(usedSources(tasks, states)).toEqual(new Set(['pdm', 'company', 'law']));
    expect(usedSources(tasks, states, 'company')).toEqual(new Set(['company']));
  });
});

describe('Arbeitsplatz Schritt 01', () => {
  it('jeder Tab hat einen echten Inhalt', () => {
    const ws = STEP_WORKSPACE['01'];
    for (const tab of ws.tabs) expect(ws.panels?.[tab]).toBeDefined();
  });

  it('das Ergebnis (Anforderungskatalog) erscheint erst nach Abschluss', () => {
    expect(STEP_WORKSPACE['01'].panels?.Ergebnis?.pendingUntilDone).toBeTruthy();
  });
});
