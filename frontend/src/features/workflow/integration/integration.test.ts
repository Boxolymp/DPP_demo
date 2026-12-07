import { describe, expect, it } from 'vitest';
import { initWorkflow } from '../controller';
import { STEP_DETAIL } from '../fixtures';
import { assessRegulatory } from '../regulatory/model';
import { REG_ASSESSMENT, REG_INPUT } from '../regulatory/mock';
import { DATASET_FULL, datasetFor, integrationInput, integrationInputNew, MANUAL_ATTRIBUTE, SUPPLIER_GAPS, VIEWS_FULL } from './mock';

const DATASET_GAPS = consolidate(integrationInputNew(false));
import { consolidate, countCoverage, COVERAGE_ORDER } from './model';
import { COVERAGE_LIGHT, handoverVerdict, INTEGRATION_BLOCKS } from './view';

const attr = (label: string, d = DATASET_FULL) => d.consolidatedAttributes.find((a) => a.label === label)!;

describe('Stufe 02 – Ablauf und Inhalte', () => {
  const tasks = STEP_DETAIL['02'].tasks;

  it('zwölf To-dos D01–D12 in Reihenfolge', () => {
    expect(tasks.map((t) => t.id)).toEqual(['D01', 'D02', 'D03', 'D04', 'D05', 'D06', 'D07', 'D08', 'D09', 'D10', 'D11', 'D12']);
  });

  it('jedes To-do hat Befunde; Ergebnisblöcke hängen an vorhandenen To-dos', () => {
    for (const t of tasks) expect(VIEWS_FULL[t.id!].findings.length).toBeGreaterThan(0);
    const ids = new Set(tasks.map((t) => t.id));
    for (const b of INTEGRATION_BLOCKS) for (const dep of b.dependsOnTodoIds) expect(ids).toContain(dep);
  });

  it('fünf Quellen, alle nur lesend', () => {
    expect(DATASET_FULL.sourceRegistry.map((s) => s.id)).toEqual(['pdm', 'erp', 'scm', 'excel', 'lca']);
    expect(DATASET_FULL.sourceRegistry.find((s) => s.id === 'pdm')?.system).toBe('CONTACT CDB');
  });

  it('keine Validierungs- oder Compliance-Behauptung in den Befunden', () => {
    expect(JSON.stringify(VIEWS_FULL)).not.toMatch(/\bcompliant\b|rechtskonform|zertifiziert|(?<!nicht )validiert\b/i);
  });
});

describe('Übernahme aus Stufe 01', () => {
  it('Katalog und Kontext ohne Verlust der IDs', () => {
    const d = DATASET_FULL;
    expect(d.assessmentId).toBe(REG_ASSESSMENT.assessmentId);
    expect(d.catalogId).toBe(REG_ASSESSMENT.catalogId);
    expect(d.catalogVersion).toBe(REG_ASSESSMENT.catalogVersion);
    expect(d.companyId).toBe(REG_ASSESSMENT.companyId);
    expect([d.productId, d.productRevision]).toEqual([REG_ASSESSMENT.productId, REG_ASSESSMENT.productRevision]);
  });

  it('jede Datenanforderung verweist auf eine Katalog-Anforderung; Umfang = anwendbar oder bedingt', () => {
    const byId = new Map(REG_ASSESSMENT.requirements.map((r) => [r.id, r]));
    for (const a of DATASET_FULL.consolidatedAttributes) {
      expect(['applicable', 'conditional']).toContain(byId.get(a.catalogRequirementId)?.status);
    }
  });

  it('zukünftige, ungeklärte und Nicht-Datenpflichten werden separat geführt, nicht in der Abdeckung', () => {
    const sep = Object.fromEntries(DATASET_FULL.separate.map((s) => [s.catalogRequirementId, s.reason]));
    expect(sep).toEqual({ 'REQ-ACC-01': 'non_data', 'REQ-INT-01': 'non_data', 'REQ-CIRC-03': 'future', 'REQ-DD-01': 'non_data', 'REQ-DD-02': 'undetermined' });
    const inScope = new Set(DATASET_FULL.consolidatedAttributes.map((a) => a.catalogRequirementId));
    for (const id of Object.keys(sep)) expect(inScope.has(id)).toBe(false);
  });

  it('anderer Kontext aus Stufe 01 → anderer Datenumfang (keine ungeprüfte Wiederverwendung)', () => {
    const other = assessRegulatory({ ...REG_INPUT, company: { ...REG_INPUT.company, placesOnMarketFirst: false } });
    const d = consolidate({ ...integrationInput(), assessment: other });
    expect(d.coverage.total).toBeLessThan(DATASET_FULL.coverage.total);
  });
});

describe('Konsolidierung', () => {
  it('Abdeckung aus eindeutigen Einzelobjekten, Statusgruppen disjunkt', () => {
    const c = DATASET_FULL.coverage;
    expect(c).toEqual(countCoverage(DATASET_FULL.consolidatedAttributes));
    expect(COVERAGE_ORDER.reduce((n, s) => n + c[s], 0)).toBe(c.total);
    expect(c).toMatchObject({ available: 17, calculation_required: 3, external_request: 3, conflicting: 2, not_found: 2, total: 27 });
    expect(c.percentAvailable).toBe(63);
    expect(new Set(DATASET_FULL.consolidatedAttributes.map((a) => a.requirementId)).size).toBe(c.total);
  });

  it('Mehrfachquelle wird einmal gezählt und harmonisiert; Rohwert bleibt erhalten', () => {
    const mass = attr('Batteriemasse');
    expect(mass).toMatchObject({ status: 'available', value: 480, unit: 'kg', sourceId: 'pdm' });
    expect(mass.alternatives).toHaveLength(2);
    expect(mass.transformation).toContain('g → kg');
    expect(DATASET_FULL.rawRecords.find((r) => r.sourceId === 'erp' && r.field === 'netWeight')).toMatchObject({ value: 480000, unit: 'g' });
  });

  it('widersprüchlicher Wert wird gekennzeichnet, nicht still aufgelöst', () => {
    const housing = attr('Gehäusemasse (Massenabgleich)');
    expect(housing.status).toBe('conflicting');
    expect(housing.value).toBeNull();
    expect(housing.alternatives.map((a) => [a.sourceId, a.value])).toEqual([['pdm', 40], ['scm', 42]]);
  });

  it('fehlende Werte bleiben null (nie 0) und erhalten einen Owner', () => {
    for (const a of DATASET_FULL.consolidatedAttributes.filter((x) => x.status !== 'available' && x.status !== 'conflicting')) {
      expect(a.value).toBeNull();
      expect(a.owner).not.toBe('');
    }
    expect(attr('SoH-Erstwert je Batterie').note).toContain('BMS');
  });

  it('nicht verfügbare Quelle → betroffene Attribute nicht gefunden, Übergabe blockiert', () => {
    const base = integrationInput();
    const d = consolidate({ ...base, sources: base.sources.map((s) => (s.id === 'scm' ? { ...s, availability: 'unavailable' as const } : s)) });
    expect(d.sourceRuns.find((r) => r.sourceId === 'scm')?.status).toBe('unavailable');
    expect(attr('Kritische Rohstoffe', d).status).toBe('not_found');
    expect(attr('Gehäusemasse (Massenabgleich)', d).status).toBe('available'); // nur noch PDM
    expect(d.openIssues.some((i) => i.id === 'src-scm' && i.blocking)).toBe(true);
    expect(d.handover).toBe('blocked');
  });
});

describe('PCF', () => {
  const p = DATASET_FULL.pcfAssessment;

  it('kein unberechneter PCF-Wert, kein CCF als Ersatz', () => {
    expect(p.resultValue).toBeNull();
    expect(p.ccfUsed).toBe(false);
    expect(attr('CO₂-Fußabdruck gesamt')).toMatchObject({ status: 'calculation_required', value: null });
    expect(DATASET_FULL.consolidatedAttributes.some((a) => /ccf/i.test(a.targetAttribute))).toBe(false);
  });

  it('fehlende PCF-Eingangsgröße mit konkreter Lücke und zuständiger Rolle', () => {
    expect(p.calculationStatus).toBe('inputs_missing');
    expect(p.inputGaps).toHaveLength(1);
    expect(p.inputGaps[0]).toMatchObject({ label: 'Werkbezogener Energieverbrauch 2026', responsible: 'Produktion / Energiemanagement' });
    expect(DATASET_FULL.openIssues.some((i) => i.id.startsWith('pcf-'))).toBe(true);
  });
});

describe('Szenario „Neuen Produktpass anlegen“ (Battery X-300)', () => {
  const full = consolidate(integrationInputNew(true, { [MANUAL_ATTRIBUTE]: 'SI-0300' }));

  it('dieselben Datenanforderungen und Mappings wie die X-200 (DPP-Readiness), eigene Werte', () => {
    expect(full.coverage.total).toBe(DATASET_FULL.coverage.total);
    expect(full.productId).toBe('BAT-00300');
    expect(attr('Batteriemasse', full)).toMatchObject({ value: 395, unit: 'kg', status: 'available' });
  });

  it('vor der Nachforderung fehlen genau die Lieferungen von S-21; die Übergabe ist blockiert', () => {
    for (const t of SUPPLIER_GAPS) expect(DATASET_GAPS.consolidatedAttributes.find((a) => a.targetAttribute === t)?.status).toBe('not_found');
    expect(DATASET_GAPS.openIssues.filter((i) => i.blocking).map((i) => i.text)).toEqual([expect.stringContaining('Zellchemie-Nachweis')]);
    expect(DATASET_GAPS.handover).toBe('blocked');
  });

  it('nach Antwort und manueller Erfassung bereit zur Validierung; Herkunft „Manuelle Erfassung“', () => {
    expect(full.handover).toBe('ready_for_validation');
    expect(attr('Sicherheitshinweise', full)).toMatchObject({ value: 'SI-0300', sourceId: 'manual', status: 'available' });
    expect(attr('Gehäusemasse (Massenabgleich)', full).status).toBe('available'); // PDM und S-07 stimmen überein
  });

  it('der Run wählt den Datenstand: vor der Antwort Lücken, danach vollständig', () => {
    const run = initWorkflow('newPassport');
    expect(datasetFor(run).handover).toBe('blocked');
    expect(datasetFor({ ...run, openGaps: 0 }).handover).toBe('ready_for_validation');
    expect(datasetFor(run).runId).toBe(run.runId);
    expect(datasetFor(initWorkflow('happy')).productId).toBe('BAT-00200');
  });
});

describe('Ergebnisspalte Connect – Fazit zur Übergabe', () => {
  it('vollständiger Datenstand: Ja, offene Punkte werden mitgegeben, keiner blockiert', () => {
    const v = handoverVerdict(DATASET_FULL);
    expect(v).toMatchObject({ answer: 'Ja', light: 'green', blocking: [] });
    expect(v.open).toBe(DATASET_FULL.openIssues.length);
    expect(v.statement).toContain(DATASET_FULL.datasetVersion);
  });

  it('X-300 vor der Nachforderung: Nein mit den blockierenden Angaben', () => {
    const v = handoverVerdict(DATASET_GAPS);
    expect(v).toMatchObject({ answer: 'Nein', light: 'red' });
    expect(v.blocking.length).toBe(DATASET_GAPS.openIssues.filter((i) => i.blocking).length);
    expect(v.blocking.length).toBeGreaterThan(0);
  });

  it('Datenstatus-Ampel: vorhanden grün, nicht gefunden rot', () => {
    expect(COVERAGE_LIGHT).toMatchObject({ available: 'green', not_found: 'red', conflicting: 'yellow', external_request: 'yellow', calculation_required: 'grey' });
  });
});
