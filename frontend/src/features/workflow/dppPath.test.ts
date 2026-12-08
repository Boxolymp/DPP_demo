import { describe, expect, it } from 'vitest';
import { initWorkflow, workflowReducer, type WorkflowAction } from './controller';
import { effectiveTemplate, readiness, regulatoryMatch, reviewVerdict, reviewViewsFor, statusDimensions, structureCoverage } from './dppPath';
import { detailFor } from './fixtures';
import { DPP_STEPS, dppSteps } from './dppProgress';
import { publishedRun } from './passport';
import { cockpitReducer, initCockpit, openTask, type CockpitState } from './presentation';
import { shareVerdict } from './share';
import type { PassSetup, WorkflowDemoState } from './types';
import { defaultInput, templateFit } from './userTasks';

const run = (s: WorkflowDemoState, ...actions: WorkflowAction[]) => actions.reduce(workflowReducer, s);
const configure = (setup: Partial<PassSetup>) =>
  run(initWorkflow('newPassport'), { type: 'confirm', task: 'configure', input: { setup: { ...defaultInput('configure')!.setup, ...setup } } });

describe('03 Regulatory Matching', () => {
  it('Template der X-200: Pflichtfelder bis auf die QR-Verknüpfung abgedeckt; nach Übernahme der Baseline 100 %', () => {
    const s = configure({});
    const m = regulatoryMatch(s);
    expect(m.category).toBe('ev');
    expect(m.missingInTemplate.map((i) => i.req.id)).toEqual(['REQ-INT-02']);
    expect(structureCoverage(s)).toMatchObject({ covered: m.structural.length - 1, total: m.structural.length });
    const applied = run(s, { type: 'confirm', task: 'matching' });
    expect(structureCoverage(applied)).toMatchObject({ value: '100 %', covered: m.structural.length });
  });

  it('bedingte Anforderungen bleiben „bedingt – ungeklärt“, nie „nicht anwendbar“', () => {
    const m = regulatoryMatch(configure({}));
    const cf = m.items.find((i) => i.req.id === 'REQ-CF-01')!;
    expect(cf.kind).toBe('conditional');
    expect(m.counts.conditional).toBeGreaterThan(0);
    expect(m.items.filter((i) => i.kind === 'notApplicable').every((i) => i.req.status === 'not_applicable')).toBe(true);
  });

  it('Pflicht noch nicht fällig wird getrennt geführt; Funktionen ohne Passfeld zählen nicht als Datenfeld', () => {
    const m = regulatoryMatch(configure({}));
    expect(m.items.find((i) => i.req.id === 'REQ-CIRC-03')?.kind).toBe('notYetDue');
    expect(m.items.find((i) => i.req.id === 'REQ-ACC-01')?.kind).toBe('control');
    expect(m.structural.some((i) => i.kind === 'control')).toBe(false);
  });

  it('„Von Grund auf“: keine Abdeckung vor der Baseline, passt aber immer zur Einstufung', () => {
    const s = configure({ start: 'scratch', templateId: undefined, templateName: undefined, templateCategory: undefined });
    expect(regulatoryMatch(s).coveredBefore).toBe(0);
    expect(structureCoverage(s).value).toBe('0 %');
    expect(templateFit(s).fits).toBe(true);
  });

  it('Kopie eines bestehenden DPP übernimmt nur die Konfiguration, keine Produktbindung', () => {
    const s = configure({ start: 'copy', copyFrom: 'BAT-00200', templateId: undefined, templateName: undefined, templateCategory: undefined });
    expect(effectiveTemplate(s.input.setup)?.id).toBe('tpl-ev-x200');
    expect(s.input.setup?.productId).toBeUndefined();
    expect(s.input.setup?.instanceId).toBeUndefined();
    expect(templateFit(s).fits).toBe(true);
  });
});

describe('04 Data Availability', () => {
  it('Pflicht- und Gesamt-Readiness getrennt; noch nicht fällige Werte separat', () => {
    const r = readiness(initWorkflow('newPassport'));
    expect(r.mandatory.total).toBeGreaterThan(0);
    expect(r.mandatory.ready).toBeLessThanOrEqual(r.mandatory.total);
    expect(r.overall.total).toBeGreaterThanOrEqual(r.mandatory.total);
    expect(r.byClass.available + r.byClass.review + r.byClass.missing).toBe(r.overall.total + r.notYetDue);
  });

  it('nach der Lieferantenantwort steigt die Pflicht-Readiness', () => {
    const before = readiness(initWorkflow('newPassport'));
    const after = readiness(publishedRun('newPassport'));
    expect(after.mandatory.ready).toBeGreaterThan(before.mandatory.ready);
  });
});

describe('08 Publish – keine vorgetäuschte Registrierung', () => {
  it('neuer Pass: Registry und Datenraum „simuliert“, Hosting und QR erreichbar', () => {
    const s = publishedRun('newPassport');
    expect(s.publishing).toMatchObject({ registry: 'simulated', dataspace: 'simulated', hosting: 'success', carrier: 'success' });
    expect(shareVerdict(s).statement).toContain('simuliert');
    expect(statusDimensions(s).map((d) => `${d.label}: ${d.value}`)).toEqual([
      'Workflow: abgeschlossen',
      'Freigabe: freigegeben',
      'Veröffentlichung: simuliert',
      'EU-Registry: simuliert',
    ]);
    expect(s.events.some((e) => /registriert/.test(e.message))).toBe(false);
  });

  it('DPP Readiness (X-200) bleibt unverändert', () => {
    expect(publishedRun('happy').publishing.registry).toBe('success');
  });
});

describe('Fortschritt in neun Schritten', () => {
  const click = (s: CockpitState) => cockpitReducer(s, { type: 'control' });
  const tick = (s: CockpitState) => cockpitReducer(s, { type: 'tick', runId: s.run.runId, seq: s.show.seq });
  function advanceTo(pred: (s: CockpitState) => boolean) {
    let s = initCockpit('newPassport');
    for (let guard = 0; guard < 2000 && !pred(s); guard++) {
      if (s.show.phase === 'awaiting_input') {
        const task = openTask(s)!.userTask;
        s = cockpitReducer(s, { type: 'confirm', task, input: defaultInput(task, s.run) });
      } else if (s.show.phase === 'running') s = tick(s);
      else s = click(s);
    }
    return s;
  }

  it('vor dem Start ist alles ausstehend, am Ende sind alle neun Schritte abgeschlossen', () => {
    expect(dppSteps(initCockpit('newPassport')).map((x) => x.status)).toEqual(DPP_STEPS.map(() => 'pending'));
    const end = advanceTo((s) => s.show.phase === 'completed');
    expect(dppSteps(end).every((x) => x.status === 'completed')).toBe(true);
  });

  it('Schritte erscheinen nacheinander, erst wenn sie beginnen – nicht der ganze Ablauf vorab', () => {
    const visible = (s: CockpitState) => dppSteps(s).filter((x) => x.status !== 'pending').map((x) => x.no);
    expect(visible(advanceTo((x) => openTask(x)?.userTask === 'configure'))).toEqual(['01']);
    // 01 abgeschlossen, 02 noch nicht gestartet („Nächster Schritt“ steht aus) → 02 noch unsichtbar.
    expect(visible(advanceTo((x) => x.run.activeStep === 'binding' && x.show.phase === 'awaiting_next'))).toEqual(['01']);
    expect(visible(advanceTo((x) => openTask(x)?.userTask === 'product'))).toEqual(['01', '02']);
    expect(visible(advanceTo((x) => x.run.activeStep === '01' && x.show.phase === 'awaiting_next'))).toEqual(['01', '02']);
    expect(visible(advanceTo((x) => openTask(x)?.userTask === 'matching'))).toEqual(['01', '02', '03']);
    expect(visible(advanceTo((x) => openTask(x)?.userTask === 'approve'))).toEqual(['01', '02', '03', '04', '05', '06', '07']);
  });

  it('während der Lückenbearbeitung läuft 05; 04 bleibt offen, bis die Daten erneut geprüft sind', () => {
    const s = advanceTo((x) => openTask(x)?.userTask === 'complete');
    const st = Object.fromEntries(dppSteps(s).map((x) => [x.no, x]));
    expect(st['05']).toMatchObject({ status: 'active', running: true });
    expect(st['04'].status).toBe('active');
    expect(st['03'].status).toBe('completed');
  });

  it('06 Erzeugen und 07 Prüfen & freigeben sind getrennte Stufen mit eigenen Aufgaben', () => {
    const atCreate = advanceTo((x) => openTask(x)?.userTask === 'create');
    expect(atCreate.show.stage).toBe('06');
    expect(detailFor(atCreate.run, '06').tasks.some((t) => t.userTask === 'approve')).toBe(false);
    const s = advanceTo((x) => openTask(x)?.userTask === 'approve');
    expect(s.show.stage).toBe('review');
    expect(detailFor(s.run, 'review').tasks.map((t) => t.id)).toEqual(['A01', 'A02', 'A03', 'U08', 'A04']);
    const st = Object.fromEntries(dppSteps(s).map((x) => [x.no, x]));
    expect(st['06'].status).toBe('completed');
    expect(st['07']).toMatchObject({ status: 'active', running: true });
  });

  it('Fazit der Freigabe folgt der Entscheidung', () => {
    const s = advanceTo((x) => openTask(x)?.userTask === 'approve');
    expect(reviewVerdict(s.run).answer).toBe('Noch nicht');
    const changed = cockpitReducer(s, { type: 'decide', decision: 'changes', comment: 'Prüfberichte ergänzen' });
    expect(reviewVerdict(changed.run)).toMatchObject({ answer: 'Änderungen angefordert', light: 'yellow' });
    const approved = cockpitReducer(changed, { type: 'confirm', task: 'approve' });
    expect(reviewVerdict(approved.run)).toMatchObject({ answer: 'Ja', light: 'green' });
    expect(reviewViewsFor(approved.run).A04.summary).toBe('Freigabe protokolliert');
  });
});
