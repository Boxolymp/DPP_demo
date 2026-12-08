import { describe, expect, it } from 'vitest';
import { detailFor, STEP_DETAIL } from './fixtures';
import {
  cockpitReducer,
  controlView,
  delayOf,
  initCockpit,
  introProgress,
  openTask,
  stageView,
  todoDetails,
  type CockpitState,
} from './presentation';
import { TIMING } from './timing';
import type { Scenario, StageId, UserTaskId } from './types';
import { OWN_TEMPLATES } from './templates';
import { defaultInput, templateFit, templateSetup } from './userTasks';

const click = (s: CockpitState) => cockpitReducer(s, { type: 'control' });
const tick = (s: CockpitState) => cockpitReducer(s, { type: 'tick', runId: s.run.runId, seq: s.show.seq });

/** Spielt alle geplanten Takte ab, bis die Steuerung auf einen Klick wartet; sammelt Zustände und Wartezeit. */
function play(s: CockpitState) {
  const seen: CockpitState[] = [];
  let waited = 0;
  for (let guard = 0; guard < 500; guard++) {
    const d = delayOf(s);
    if (d === null) break;
    waited += d;
    s = tick(s);
    seen.push(s);
  }
  return { state: s, seen, waited };
}

describe('Zentraler Workflow-Button', () => {
  it('Initial "Workflow starten", danach gesperrt "In Bearbeitung …"', () => {
    const s = initCockpit();
    expect(controlView(s)).toMatchObject({ label: 'Workflow starten', disabled: false });
    expect(delayOf(s)).toBeNull(); // kein Timer im Leerlauf
    const running = click(s);
    expect(controlView(running)).toMatchObject({ label: 'In Bearbeitung …', disabled: true });
    expect(running.run.activeStep).toBe('01');
    expect(running.run.selectedStep).toBe('01');
  });

  it('Mehrfachklick während einer Stufe ändert nichts', () => {
    const running = click(initCockpit());
    expect(click(running)).toBe(running);
    const mid = tick(tick(running));
    expect(click(mid)).toBe(mid);
  });

  it('ein Klick startet genau eine Stufe; danach wartet die Steuerung ohne Timer', () => {
    const { state } = play(click(initCockpit()));
    expect(state.show.phase).toBe('awaiting_next');
    expect(delayOf(state)).toBeNull();
    expect(state.run.status['01']).toBe('completed');
    expect(state.run.activeStep).toBe('02');
    expect(stageView(state, '02').mode).toBe('ready'); // nicht automatisch gestartet
    expect(controlView(state)).toMatchObject({ label: 'Nächster Schritt', disabled: false });
    // Abschlussansicht der Stufe bleibt stehen.
    expect(state.run.selectedStep).toBe('01');
    expect(stageView(state, '01').mode).toBe('done');
  });
});

describe('Einführung beim ersten Durchlauf', () => {
  it('Agenten-Spalte erst mit Beginn des ersten To-dos, Ergebnisse erst nach dessen Abschluss', () => {
    const idle = initCockpit();
    expect(introProgress(idle)).toEqual({ agents: false, results: false });
    const entering = click(idle); // Stufe gestartet, Agenten noch nicht aktiv
    expect(introProgress(entering)).toEqual({ agents: false, results: false });
    let s = tick(entering); // R01 läuft
    expect(introProgress(s)).toEqual({ agents: true, results: false });
    while (s.show.beat === 'todo' && s.show.todo === 0) s = tick(s); // bis R01 abgeschlossen
    expect(introProgress(s)).toEqual({ agents: true, results: true });
    expect(introProgress(play(entering).state)).toEqual({ agents: true, results: true });
  });
});

describe('Demo überspringen', () => {
  const skip = (s: CockpitState) => cockpitReducer(s, { type: 'skip' });
  const scenarios: Scenario[] = ['happy', 'newPassport'];

  it.each(scenarios)('%s: alle Schritte sofort abgeschlossen, gleiches Ergebnis wie der moderierte Ablauf', (sc) => {
    const skipped = skip(initCockpit(sc));
    const played = fullRun(sc).s;
    expect(skipped.show.phase).toBe('completed');
    expect(controlView(skipped)).toMatchObject({ kind: 'done', disabled: true });
    expect(delayOf(skipped)).toBeNull(); // kein Timer mehr
    expect(skipped.run.status).toEqual(played.run.status);
    expect(skipped.run.activeStep).toBe('published');
    // Danach Schritt 01 mit vollständigen Ergebnissen; jeder Schritt ist durchlaufen.
    expect(skipped.run.selectedStep).toBe('01');
    expect(stageView(skipped, '01').mode).toBe('done');
    expect(introProgress(skipped)).toEqual({ agents: true, results: true });
  });

  it('auch mitten im Ablauf und aus der Pause heraus; nach Abschluss wirkungslos', () => {
    const paused = cockpitReducer(tick(tick(click(initCockpit()))), { type: 'togglePause' });
    const skipped = skip(paused);
    expect(skipped.show).toMatchObject({ phase: 'completed', paused: false });
    expect(skip(skipped)).toBe(skipped);
  });
});

describe('Sequenzielle Abarbeitung', () => {
  it('Stufe 01: alle neun To-dos nacheinander, höchstens eines aktiv, keines übersprungen', () => {
    const start = click(initCockpit());
    const { seen } = play(start);
    const order: number[] = [];
    for (const s of [start, ...seen]) {
      if (s.show.phase !== 'running') continue;
      const v = stageView(s, '01');
      const running = v.states.filter((x) => x === 'running').length;
      expect(running).toBeLessThanOrEqual(1);
      // Nie ein späteres To-do erledigt, solange ein früheres offen ist.
      const firstOpen = v.states.indexOf('open');
      if (firstOpen >= 0) expect(v.states.slice(firstOpen).every((x) => x === 'open')).toBe(true);
      if (v.running >= 0 && order[order.length - 1] !== v.running) order.push(v.running);
    }
    expect(order).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('ein Takt je To-do: nach 1 s läuft direkt das nächste, ohne Zwischenstufen für Befunde', () => {
    let s = tick(click(initCockpit())); // R01 läuft
    expect(stageView(s, '01').running).toBe(0);
    expect(delayOf(s)).toBe(TIMING.todo);
    s = tick(s);
    expect(stageView(s, '01').running).toBe(1);
    expect(stageView(s, '01').states.slice(0, 2)).toEqual(['done', 'running']);
  });

  it('Taktung aus der zentralen Konfiguration: 1 s je To-do, Stufe 01 gesamt 10,3 s', () => {
    const { waited } = play(click(initCockpit()));
    expect(TIMING.todo).toBe(1000);
    expect(waited).toBe(TIMING.stageEnter + 9 * TIMING.todo + TIMING.stageComplete);
  });

  it('veraltete Takte (falsche seq oder runId) werden ignoriert', () => {
    const s = tick(click(initCockpit()));
    expect(cockpitReducer(s, { type: 'tick', runId: s.run.runId, seq: s.show.seq - 1 })).toBe(s);
    expect(cockpitReducer(s, { type: 'tick', runId: 'alter-run', seq: s.show.seq })).toBe(s);
  });

  it('Reset bricht den Ablauf ab; ein alter Takt überschreibt den neuen Zustand nicht', () => {
    const running = tick(tick(click(initCockpit())));
    const reset = cockpitReducer(running, { type: 'reset' });
    expect(reset.show.phase).toBe('idle');
    expect(delayOf(reset)).toBeNull();
    const stale = cockpitReducer(reset, { type: 'tick', runId: running.run.runId, seq: running.show.seq });
    expect(stale).toBe(reset);
  });

  it('Pause hält an der aktuellen Position an; Fortsetzen läuft von dort weiter', () => {
    const pauseToggle = (s: CockpitState) => cockpitReducer(s, { type: 'togglePause' });
    // Im Leerlauf und beim Warten auf den nächsten Klick gibt es nichts zu pausieren.
    const idle = initCockpit();
    expect(pauseToggle(idle)).toBe(idle);
    const waiting = play(click(idle)).state;
    expect(pauseToggle(waiting)).toBe(waiting);

    const running = tick(tick(click(idle))); // R02 läuft
    const paused = pauseToggle(running);
    expect(paused.show).toMatchObject({ paused: true, todo: 1, seq: running.show.seq });
    expect(controlView(paused)).toMatchObject({ label: 'Pausiert', kind: 'paused', disabled: true });
    expect(click(paused)).toBe(paused); // Hauptbutton bleibt gesperrt
    expect(tick(paused)).toBe(paused); // kein Takt während der Pause
    expect(stageView(paused, '01')).toEqual(stageView(running, '01'));

    const resumed = pauseToggle(paused);
    expect(resumed.show.paused).toBe(false);
    expect(stageView(tick(resumed), '01').running).toBe(2);
    // Reset hebt die Pause auf.
    expect(cockpitReducer(paused, { type: 'reset' }).show.paused).toBe(false);
  });

  it('Ansicht anderer Schritte während des Ablaufs ändert den Fortschritt nicht', () => {
    const running = tick(tick(click(initCockpit())));
    const viewing = cockpitReducer(running, { type: 'select', stage: 'start' });
    expect(viewing.show).toBe(running.show);
    expect(stageView(viewing, '01').mode).toBe('live');
  });
});

/** Bestätigt die offene Aufgabe des Menschen mit den Vorgaben. */
const confirmOpen = (s: CockpitState) => {
  const task = openTask(s)!.userTask;
  return cockpitReducer(s, { type: 'confirm', task, input: defaultInput(task, s.run) });
};

function fullRun(scenario: Scenario) {
  let s = initCockpit(scenario);
  const stages: StageId[] = [];
  const tasks: UserTaskId[] = [];
  for (let guard = 0; guard < 40 && s.show.phase !== 'completed'; guard++) {
    if (s.show.phase === 'awaiting_input') {
      tasks.push(openTask(s)!.userTask);
      s = play(confirmOpen(s)).state;
      continue;
    }
    s = click(s);
    stages.push(s.show.stage as StageId);
    s = play(s).state;
  }
  return { s, stages, tasks };
}

describe('Vollständiger Ablauf bis zur finalen DPP-Ansicht', () => {
  it('Happy Path: fünf Klicks, danach "Workflow abgeschlossen" und Abschlussansicht', () => {
    const { s, stages } = fullRun('happy');
    expect(stages).toEqual(['01', '02', '04', '06', '07']);
    expect(s.run.activeStep).toBe('published');
    expect(s.run.selectedStep).toBe('published');
    expect(controlView(s)).toMatchObject({ label: 'Workflow abgeschlossen', disabled: true });
    expect(click(s)).toBe(s);
    expect(stageView(s, 'published').mode).toBe('done');
  });

  it('Neuen Produktpass anlegen: DPP-Pfad 01–09 mit Nachforderung, erneutem Datenabgleich und zehn Entscheidungen', () => {
    const { s, stages, tasks } = fullRun('newPassport');
    expect(stages).toEqual(['start', 'binding', '01', '02', '03', '02', '04', '06', 'review', '07', 'sharing']);
    expect(tasks).toEqual(['configure', 'product', 'matching', 'complete', 'send', 'accept', 'create', 'approve', 'publish', 'share']);
    expect(s.run.activeStep).toBe('published');
    expect(s.run.input.confirmed).toEqual(tasks);
  });

  it('jede Stufe hat To-dos, sodass ein Klick immer sichtbar arbeitet', () => {
    for (const st of ['01', '02', '03', '04', '06', '07'] as const) expect(STEP_DETAIL[st].tasks.length).toBeGreaterThan(0);
  });
});

describe('Ansichtsmodi', () => {
  it('nicht erreichte Stufen sind Vorschau, die nächste ist bereit', () => {
    const s = initCockpit();
    expect(stageView(s, 'start').mode).toBe('ready');
    expect(stageView(s, '01').mode).toBe('preview');
    expect(stageView(s, '01').states.every((x) => x === 'open')).toBe(true);
  });

  it('Bereitstellungsoption nur vor dem Start von Stufe 07 änderbar', () => {
    let s = initCockpit();
    expect(cockpitReducer(s, { type: 'setMode', mode: 'make' })).toBe(s);
    for (let i = 0; i < 4; i++) s = play(click(s)).state; // 01, 02, 04, 06 → 07 bereit
    expect(s.run.activeStep).toBe('07');
    const made = cockpitReducer(s, { type: 'setMode', mode: 'make' });
    expect(made.run.publishing.mode).toBe('make');
    const running = click(made);
    expect(cockpitReducer(running, { type: 'setMode', mode: 'buy' })).toBe(running);
  });
});

describe('Aufgaben des Menschen (Neuen Produktpass anlegen)', () => {
  /** Startet Schritt 00 und spielt bis zur ersten Aufgabe. */
  const atFirstTask = () => play(click(initCockpit('newPassport'))).state;

  /** Spielt mit Vorgaben bis zur offenen Aufgabe `task`. */
  function until(task: UserTaskId, s = initCockpit('newPassport')) {
    for (let guard = 0; guard < 40 && !(s.show.phase === 'awaiting_input' && openTask(s)?.userTask === task); guard++) {
      s = s.show.phase === 'awaiting_input' ? play(confirmOpen(s)).state : play(click(s)).state;
    }
    return s;
  }

  it('Startknopf heißt „Produktpass anlegen“', () => {
    expect(controlView(initCockpit('newPassport'))).toMatchObject({ label: 'Produktpass anlegen', kind: 'start' });
  });

  it('der Einstieg ist eine eigene Stufe und hält zuerst bei der Konfiguration (01)', () => {
    const s = atFirstTask();
    expect(s.show.stage).toBe('start');
    expect(s.run.activeStep).toBe('start');
    expect(openTask(s)?.userTask).toBe('configure');
  });

  it('der Ablauf hält ohne Timer an der Aufgabe; Klick, Takt und falsche Aufgabe ändern nichts', () => {
    const s = atFirstTask();
    expect(s.show.phase).toBe('awaiting_input');
    expect(delayOf(s)).toBeNull();
    expect(controlView(s)).toMatchObject({ kind: 'input', disabled: true, label: 'Wartet auf Ihre Eingabe' });
    expect(click(s)).toBe(s);
    expect(tick(s)).toBe(s);
    expect(cockpitReducer(s, { type: 'confirm', task: 'publish' })).toBe(s);
    expect(cockpitReducer(s, { type: 'togglePause' })).toBe(s);
  });

  it('die Mitte zeigt erledigte Agenten-To-dos und die wartende Aufgabe; die Ansicht springt zu ihr', () => {
    const viewing = cockpitReducer(click(initCockpit('newPassport')), { type: 'select', stage: '01' });
    const s = play(viewing).state;
    expect(s.run.selectedStep).toBe('start');
    const v = stageView(s, 'start');
    const tasks = detailFor(s.run, 'start').tasks;
    const idx = tasks.findIndex((t) => t.userTask === 'configure');
    expect(v.mode).toBe('live');
    expect(v.states[idx]).toBe('input');
    expect(v.states.filter((x) => x === 'done')).toHaveLength(idx);
  });

  it('01 und 02 sind getrennte Stufen: nach der Konfiguration folgt „Nächster Schritt“, dann die Produktwahl', () => {
    let s = play(confirmOpen(atFirstTask())).state;
    expect(s.show.phase).toBe('awaiting_next');
    expect(s.run.activeStep).toBe('binding');
    expect(s.run.input.confirmed).toEqual(['configure']);
    s = play(click(s)).state;
    expect(s.show.stage).toBe('binding');
    expect(openTask(s)?.userTask).toBe('product');
    s = play(confirmOpen(s)).state;
    expect(s.run.activeStep).toBe('01');
    expect(s.run.input.setup).toMatchObject({ start: 'template', templateId: 'tpl-ev-x200', productId: 'BAT-00300', instanceId: 'X300-P-0001' });
    expect(openTask(play(click(s)).state)?.userTask).toBe('matching');
  });

  it('Befunde der Produktwahl zeigen das gewählte Produkt', () => {
    const s = until('matching');
    const p03 = detailFor(s.run, 'binding').tasks.find((t) => t.id === 'P03')!;
    expect(todoDetails(p03, s.run)?.summary).toBe('Battery X-300 gebunden · keine Dublette');
  });

  it('08 und 09 sind getrennte Stufen: Teilen folgt nach der Veröffentlichung', () => {
    const s = until('share');
    expect(s.show.stage).toBe('sharing');
    expect(s.run.status['07']).toBe('completed');
    expect(detailFor(s.run, '07').tasks.some((t) => t.userTask === 'share')).toBe(false);
    expect(detailFor(s.run, 'sharing').tasks.map((t) => t.id)).toEqual(['T01', 'U10', 'T02']);
  });

  it('passt das Template nicht zur Einstufung, verlangt die Prüfung ein passendes; „Überspringen“ übernimmt es', () => {
    const industrial = OWN_TEMPLATES.find((t) => t.category === 'industrial')!;
    let s = cockpitReducer(atFirstTask(), {
      type: 'confirm',
      task: 'configure',
      input: { setup: { ...defaultInput('configure')!.setup, ...templateSetup(industrial) } },
    });
    s = until('matching', play(s).state);
    expect(templateFit(s.run)).toMatchObject({ fits: false, category: 'ev' });
    s = play(confirmOpen(s)).state;
    expect(templateFit(s.run).fits).toBe(true);
    expect(s.run.input.setup?.templateId).toBe('tpl-ev-x200');
  });

  it('Eingaben gehen in den Datensatz ein und sind als Befund der Aufgabe sichtbar', () => {
    let s = until('complete');
    s = cockpitReducer(s, { type: 'confirm', task: 'complete', input: { manual: { 'battery.safetyInstructions': 'DOC-SI-77' } } });
    const task = detailFor(s.run, '02').tasks.find((t) => t.userTask === 'complete')!;
    expect(todoDetails(task, s.run)?.findings[0].value).toBe('DOC-SI-77');
  });

  it('Bereitstellungsoption ist wählbar, bis die Veröffentlichung startet, danach gesperrt', () => {
    const atPublish = until('publish');
    expect(cockpitReducer(atPublish, { type: 'setMode', mode: 'make' }).run.publishing.mode).toBe('make');
    const atShare = until('share');
    expect(cockpitReducer(atShare, { type: 'setMode', mode: 'make' })).toBe(atShare);
  });

  it('„Änderungen anfordern“ hält die Freigabe offen; erst „Freigeben“ setzt den Ablauf fort', () => {
    const s = until('approve');
    const asked = cockpitReducer(s, { type: 'decide', decision: 'changes', comment: 'Prüfberichte nachreichen' });
    expect(openTask(asked)?.userTask).toBe('approve');
    expect(asked.run.input.approvals.map((a) => a.decision)).toEqual(['changes']);
    expect(cockpitReducer(until('publish'), { type: 'decide', decision: 'reject', comment: 'x y z' }).run.input.approvals).toEqual(
      until('publish').run.input.approvals,
    );
  });
});
