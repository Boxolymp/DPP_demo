import { describe, expect, it } from 'vitest';
import { REG_ASSESSMENT, REG_INPUT, REG_TODO_VIEWS } from './mock';
import { APPLICABILITY_ORDER, assessRegulatory, countByStatus, type Applicability, type Assessment, type RegulatoryInput } from './model';
import { countsText, deadlines, lightCounts, passVerdict, todoViews } from './view';

const obligation = (a: Assessment, ruleId: string) => a.obligations.find((o) => o.ruleId === ruleId)!;

function variant(patch: (i: RegulatoryInput) => RegulatoryInput): Assessment {
  return assessRegulatory(patch(structuredClone(REG_INPUT)));
}

describe('Bewertung des Demo-Szenarios', () => {
  const a = REG_ASSESSMENT;

  it('Statussummen werden aus den Einzelanforderungen aggregiert (disjunkt)', () => {
    expect(a.counts).toEqual(countByStatus(a.requirements));
    expect(APPLICABILITY_ORDER.reduce((n, s) => n + a.counts[s], 0)).toBe(a.requirements.length);
    expect(a.counts).toEqual({ applicable: 13, future: 1, conditional: 1, not_applicable: 3, undetermined: 2 });
  });

  it('Batteriepass zum geplanten Inverkehrbringen erforderlich; Bewertungs- und Marktdatum getrennt', () => {
    const pass = obligation(a, 'R-PASS-EV');
    expect(pass.status).toBe('applicable');
    expect(pass.reason).toContain('18.02.2027');
    expect(pass.reason).toContain('01.03.2027');
    expect(a.assessmentDate).toBe('2026-12-01');
    expect(a.assessmentDate < pass.applicableFrom!).toBe(true);
    expect(pass.responsible).toContain('inverkehrbringender Wirtschaftsakteur');
  });

  it('die Grenze > 2 kWh gilt nur für Industriebatterien, nicht als EV-Voraussetzung', () => {
    expect(obligation(a, 'R-PASS-IND').status).toBe('not_applicable');
    const small = variant((i) => ({ ...i, product: { ...i.product, capacityKWh: 1.5 } }));
    expect(obligation(small, 'R-PASS-EV').status).toBe('applicable');
  });

  it('Art. 48 ohne Größenkriterium ungeklärt – keine pauschale Ableitung aus Datum oder OEM-Bezeichnung', () => {
    const dd = obligation(a, 'R-DD');
    expect(dd.status).toBe('undetermined');
    expect(dd.reason).toContain('18.08.2027');
    expect(a.openIssues.some((i) => i.id === 'ctx-size')).toBe(true);
    const met = variant((i) => ({ ...i, company: { ...i.company, dueDiligenceSize: 'met' } }));
    expect(obligation(met, 'R-DD').status).toBe('future');
    const notMet = variant((i) => ({ ...i, company: { ...i.company, dueDiligenceSize: 'not_met' } }));
    expect(obligation(notMet, 'R-DD').status).toBe('not_applicable');
  });

  it('Änderung (EU) 2025/1561 betrifft nur die über Art. 48 verknüpften Anforderungen', () => {
    const [impact] = a.changeImpacts;
    expect(impact.change.before).toBe('18.08.2025');
    expect(impact.change.after).toBe('18.08.2027');
    expect(impact.affectedRequirementIds).toEqual(['REQ-DD-01', 'REQ-DD-02']);
    expect(impact.unaffectedRequirementCount).toBe(a.requirements.length - 2);
    expect(impact.activated).toBe(true);
    // Passpflichten bleiben beim 18.02.2027.
    expect(obligation(a, 'R-PASS-EV').applicableFrom).toBe('2027-02-18');
  });

  it('CO₂-Fußabdruck bedingt, solange der delegierte Rechtsakt Entwurf ist', () => {
    expect(obligation(a, 'R-CF').status).toBe('conditional');
    expect(a.openIssues.some((i) => i.id === 'src-S-DA-CF')).toBe(true);
  });

  it('Fristen werden aus den Regeln berechnet und chronologisch sortiert', () => {
    const d = deadlines(a);
    expect(d.map((x) => x.date)).toEqual(['2026-12-01', '2027-02-18', '2027-03-01', '2027-08-18', '2028-08-18']);
    expect(d[1].more).toBe(2); // Gestaltung und QR-Code mit gleicher Frist wie der Pass
  });

  it('Katalog an Produkt, Revision, Unternehmen, Markt und Stichtag gebunden; Zahlen stimmen', () => {
    expect(a.catalogId).toBe('KAT-BAT-00200-R03-ORG-0001-EU');
    expect(a.contextKey).toContain('ORG-0001');
    expect(a.contextKey).toContain('2026-12-01');
    expect(REG_TODO_VIEWS.R09.summary).toContain(`${a.requirements.length} Anforderungen`);
    expect(REG_TODO_VIEWS.R09.summary).toContain(`${a.openIssues.length} offene Punkte`);
    expect(REG_TODO_VIEWS.R07.summary).toBe(countsText(countByStatus(a.obligations)));
  });
});

describe('Fehlerfälle und Neubewertung', () => {
  it('fehlende Kontextinformation (Inverkehrbringen) → ungeklärt statt grüner Haken', () => {
    const a = variant((i) => ({ ...i, product: { ...i.product, plannedPlacementDate: undefined } }));
    expect(obligation(a, 'R-PASS-EV').status).toBe('undetermined');
    expect(a.counts.applicable).toBe(0);
    expect(a.openIssues.some((i) => i.id === 'ctx-placement')).toBe(true);
    expect(todoViews(a).R02.findings.find((f) => f.label === 'Geplantes Inverkehrbringen')).toMatchObject({ value: 'fehlt', tone: 'warn' });
  });

  it('nicht verfügbare Quelle → Abdeckung unvollständig, betroffene Regel ungeklärt, Änderung nicht aktiviert', () => {
    const a = variant((i) => ({
      ...i,
      sources: i.sources.map((s) => (s.id === 'S-1561' ? { ...s, fetch: 'unavailable' as const } : s)),
    }));
    expect(a.coverage).toEqual({ expected: 6, retrieved: 5 });
    expect(obligation(a, 'R-DD').status).toBe('undetermined');
    expect(obligation(a, 'R-DD').reason).toContain('Quelle nicht verfügbar');
    expect(a.changeImpacts[0].activated).toBe(false);
    expect(a.openIssues.some((i) => i.kind === 'source' && i.text.includes('nicht verfügbar'))).toBe(true);
    // Andere Regeln bleiben unberührt.
    expect(obligation(a, 'R-PASS-EV').status).toBe('applicable');
  });

  it('nicht im Register vorhandene Quelle wird als offener Punkt geführt', () => {
    const a = variant((i) => ({ ...i, expectedSourceIds: [...i.expectedSourceIds, 'S-UNBEKANNT'] }));
    expect(a.coverage).toEqual({ expected: 7, retrieved: 6 });
    expect(a.openIssues.some((i) => i.id === 'src-S-UNBEKANNT')).toBe(true);
  });

  it('geänderter Unternehmenskontext löst eine neue Bewertung mit anderem Ergebnis aus', () => {
    const a = variant((i) => ({ ...i, company: { ...i.company, placesOnMarketFirst: false } }));
    expect(a.contextKey).not.toBe(REG_ASSESSMENT.contextKey);
    expect(obligation(a, 'R-PASS-EV').status).toBe('not_applicable');
    expect(obligation(a, 'R-PASS-EV').responsible).toContain('nicht dieses Unternehmen');
  });

  it('PDM-Klasse wird nicht als Rechtskategorie übernommen: ohne Verwendungszweck keine Kategorie', () => {
    const a = variant((i) => ({ ...i, product: { ...i.product, intendedUse: undefined } }));
    expect(a.productContext.category).toBeUndefined();
    expect(a.obligations.every((o) => o.status === 'undetermined')).toBe(true);
  });
});

describe('Ergebnisspalte Understand – Ampel und Fazit', () => {
  const a = REG_ASSESSMENT;

  it('Ampel der Betroffenheit über alle Pflichten', () => {
    expect(lightCounts(a.obligations)).toEqual({ red: 5, yellow: 2, grey: 1, green: 3 });
  });

  it('Fazit: Batteriepass Pflicht – Ja, mit Datum, zugehörigen Pflichten und zu beachtenden Punkten', () => {
    const v = passVerdict(a)!;
    expect(v).toMatchObject({ answer: 'Ja', light: 'red' });
    expect(v.statement).toContain('18.02.2027');
    expect(v.statement).toContain('01.03.2027');
    expect(v.together.map((o) => o.ruleId)).toEqual(expect.arrayContaining(['R-PASS-DESIGN', 'R-QR']));
    expect(v.caveats.map((o) => o.ruleId).sort()).toEqual(['R-CF', 'R-DD']);
  });

  it('Fazit folgt allein dem Status der Passregel: nicht anwendbar → Nein, bedingt → Unter Bedingungen', () => {
    const withPass = (status: Applicability) => ({
      ...a,
      obligations: a.obligations.map((o) => (o.ruleId === 'R-PASS-EV' ? { ...o, status } : o)),
    });
    expect(passVerdict(withPass('not_applicable'))).toMatchObject({ answer: 'Nein', light: 'green' });
    expect(passVerdict(withPass('conditional'))).toMatchObject({ answer: 'Unter Bedingungen', light: 'yellow' });
    expect(passVerdict(withPass('undetermined'))?.answer).toBe('Unter Bedingungen');
  });
});
