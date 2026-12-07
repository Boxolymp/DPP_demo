import type { CockpitTone, Finding, Highlight, Light } from '../types';
import {
  APPLICABILITY_LABEL,
  APPLICABILITY_ORDER,
  CATEGORY_LABEL,
  CHANGE_KIND_LABEL,
  countByStatus,
  fmtDate,
  LEGAL_STATUS_LABEL,
  ROLE_LABEL,
  SOURCE_KIND_LABEL,
  type Applicability,
  type Assessment,
  type Obligation,
  type SourceCheck,
} from './model';

/**
 * Darstellung der Bewertung: Befunde je To-do (Mitte, nacheinander
 * eingeblendet) und Ergebnisblöcke (rechts). Beide lesen dasselbe
 * Assessment, damit Mitte und rechte Spalte nie auseinanderlaufen.
 */

export const STATUS_TONE: Record<Applicability, CockpitTone> = {
  applicable: 'active',
  future: 'info',
  conditional: 'warn',
  not_applicable: 'neutral',
  undetermined: 'open',
};

/**
 * Ampel der Betroffenheit (Ergebnisspalte, Kundensicht): Rot = Pflicht mit Handlungsbedarf,
 * Gelb = bedingt oder ungeklärt (Klärung nötig), Grau = gilt erst später, Grün = nicht betroffen.
 * Eine Aussage über die Erfüllung ist damit nicht verbunden.
 */
export const LIGHT_ORDER: readonly Light[] = ['red', 'yellow', 'grey', 'green'];
export const LIGHT: Record<Applicability, Light> = {
  applicable: 'red',
  conditional: 'yellow',
  undetermined: 'yellow',
  future: 'grey',
  not_applicable: 'green',
};
export const LIGHT_LABEL: Record<Light, string> = {
  red: 'Pflicht – Handlungsbedarf',
  yellow: 'Klärung nötig',
  grey: 'gilt später',
  green: 'nicht betroffen',
};

export const lightCounts = (items: readonly { status: Applicability }[]): Record<Light, number> =>
  items.reduce<Record<Light, number>>((acc, i) => ({ ...acc, [LIGHT[i.status]]: acc[LIGHT[i.status]] + 1 }), { red: 0, yellow: 0, grey: 0, green: 0 });

export type PassAnswer = 'Ja' | 'Nein' | 'Unter Bedingungen';

export interface PassVerdict {
  answer: PassAnswer;
  light: Light;
  /** Eine klare Aussage in einem Satz. */
  statement: string;
  obligation: Obligation;
  /** Pflichten, die mit dem Pass zusammen gelten (gleiches Datum, anwendbar). */
  together: Obligation[];
  /** Zu beachtende Punkte (bedingt oder ungeklärt) – nicht Teil der Passpflicht selbst. */
  caveats: Obligation[];
}

/** Fazit: Ist ein Batteriepass Pflicht? Abgeleitet aus der Regel R-PASS-EV, nie aus Texten. */
export function passVerdict(a: Assessment): PassVerdict | undefined {
  const pass = a.obligations.find((o) => o.ruleId === 'R-PASS-EV');
  if (!pass) return undefined;
  const answer: PassAnswer = pass.status === 'applicable' ? 'Ja' : pass.status === 'not_applicable' ? 'Nein' : 'Unter Bedingungen';
  const from = pass.applicableFrom ? ` ab ${fmtDate(pass.applicableFrom)}` : '';
  const placement = a.plannedPlacementDate ? ` – zum geplanten Inverkehrbringen am ${fmtDate(a.plannedPlacementDate)}` : '';
  const product = a.productContext.name;
  const statement =
    answer === 'Ja'
      ? `Für die ${product} ist${from} ein Batteriepass Pflicht${placement}.`
      : answer === 'Nein'
        ? `Für die ${product} ist kein Batteriepass vorgeschrieben.`
        : `Ein Batteriepass für die ${product} ist nur unter Bedingungen Pflicht: ${pass.reason}`;
  return {
    answer,
    light: answer === 'Ja' ? 'red' : answer === 'Nein' ? 'green' : 'yellow',
    statement,
    obligation: pass,
    together: a.obligations.filter((o) => o !== pass && o.status === 'applicable' && o.applicableFrom === pass.applicableFrom),
    caveats: a.obligations.filter((o) => LIGHT[o.status] === 'yellow'),
  };
}

export function countsText(counts: Record<Applicability, number>): string {
  return APPLICABILITY_ORDER.filter((s) => counts[s] > 0)
    .map((s) => `${counts[s]} ${APPLICABILITY_LABEL[s]}`)
    .join(' · ');
}

const RETRIEVAL_LABEL: Record<SourceCheck['retrieval'], string> = {
  retrieved: 'abgerufen',
  unavailable: 'nicht verfügbar',
  missing: 'nicht im Register',
};

export function sourceTone(c: SourceCheck): CockpitTone {
  if (c.retrieval !== 'retrieved') return 'open';
  if (c.source?.legalStatus === 'draft') return 'warn';
  return c.source?.binding ? 'info' : 'neutral';
}

export function sourceText(c: SourceCheck): string {
  if (!c.source) return RETRIEVAL_LABEL[c.retrieval];
  const s = c.source;
  return [LEGAL_STATUS_LABEL[s.legalStatus], s.version, RETRIEVAL_LABEL[c.retrieval], s.binding ? '' : 'nicht rechtsverbindlich']
    .filter(Boolean)
    .join(' · ');
}

/** Rechtsakte, die als Kandidaten in Frage kommen (Regelbasis + Änderungen), in Reihenfolge. */
export function candidateActs(a: Assessment): SourceCheck[] {
  const ids = [...new Set([...a.obligations.map((o) => o.actId), ...a.changeImpacts.map((c) => c.change.sourceId)])];
  return ids.map((id) => a.sourceChecks.find((c) => c.id === id) ?? { id, retrieval: 'missing', checkedAt: a.assessmentDate });
}

/** "Art. 7, 8 · Anhang IV" aus Rechtsverweisen. */
export function refList(refs: string[], exclude: string[] = []): string {
  const arts = new Set<number>();
  const annexes = new Set<string>();
  for (const r of refs) {
    for (const m of r.matchAll(/Art\. (\d+)/g)) if (!exclude.includes(m[0])) arts.add(Number(m[1]));
    for (const m of r.matchAll(/Anhang ([IVX]+)/g)) if (!exclude.includes(m[0])) annexes.add(m[1]);
  }
  const a = [...arts].sort((x, y) => x - y);
  return [a.length ? `Art. ${a.join(', ')}` : '', annexes.size ? `Anhang ${[...annexes].join(', ')}` : ''].filter(Boolean).join(' · ');
}

const PASS_RULE = 'R-PASS-EV';
/** Kernbestimmungen des Batteriepasses; Querverweise werden ohne sie aufgeführt. */
const CORE_REFS = ['Art. 77', 'Art. 78', 'Anhang XIII'];

export interface TodoView {
  findings: Finding[];
  summary: string;
}

export function todoViews(a: Assessment): Record<string, TodoView> {
  const p = a.productContext;
  const c = a.companyContext;
  const missing = (v: string | undefined, label = 'fehlt'): Finding['value'] => v ?? label;
  const drafts = a.sourceChecks.filter((s) => s.retrieval === 'retrieved' && s.source?.legalStatus === 'draft').length;
  const unavailable = a.coverage.expected - a.coverage.retrieved;
  const oblCounts = countByStatus(a.obligations);
  const categories = [...new Set(a.requirements.map((r) => r.category))];
  const pass = a.obligations.find((o) => o.ruleId === PASS_RULE);
  const passRefs = pass ? refList(CORE_REFS) : '';
  const otherRefs = refList(a.obligations.flatMap((o) => [o.legalRef, ...o.crossRefs]), CORE_REFS);
  const companyOpen = [c.legalEntity, c.dueDiligenceSize].filter((v) => v === undefined).length;

  return {
    R01: {
      findings: [
        { label: 'Produkt', value: p.name },
        { label: 'Produkt-ID', value: p.productId },
        { label: 'Objekttyp (PDM)', value: p.objectType },
        { label: 'Revision', value: p.revision },
        { label: 'Herkunft', value: `${p.sourceSystem} · Datenstand ${fmtDate(p.dataAsOf)}`, tone: 'info' },
      ],
      summary: `${p.name} · ${p.productId} · ${p.revision} (${p.sourceSystem})`,
    },
    R02: {
      findings: [
        { label: 'PDM-Klasse', value: `${p.pdmClass} – keine Rechtskategorie`, tone: 'info' },
        { label: 'Verwendungszweck', value: missing(p.intendedUseLabel), tone: p.intendedUseLabel ? undefined : 'warn' },
        {
          label: 'Rechtliche Kategorie',
          value: p.category ? `${CATEGORY_LABEL[p.category]} (abgeleitet aus Verwendungszweck)` : 'nicht bestimmbar',
          tone: p.category ? 'active' : 'warn',
        },
        { label: 'Nennkapazität', value: p.capacityKWh !== undefined ? `${p.capacityKWh} kWh` : 'fehlt', tone: p.capacityKWh !== undefined ? undefined : 'warn' },
        { label: 'Chemie', value: missing(p.chemistry) },
        { label: 'Zustand', value: missing(p.condition) },
        { label: 'Lebenszyklus', value: missing(p.lifecycle) },
        {
          label: 'Geplantes Inverkehrbringen',
          value: p.plannedPlacementDate ? fmtDate(p.plannedPlacementDate) : 'fehlt',
          tone: p.plannedPlacementDate ? undefined : 'warn',
        },
      ],
      summary: `${p.category ? CATEGORY_LABEL[p.category] : 'Kategorie offen'} (abgeleitet) · Inverkehrbringen ${
        p.plannedPlacementDate ? `geplant ${fmtDate(p.plannedPlacementDate)}` : 'offen'
      }`,
    },
    R03: {
      findings: [
        { label: 'Geschäftsbeschreibung', value: `${c.businessDescription} – keine rechtliche Rolle`, tone: 'info' },
        { label: 'Tätigkeit', value: c.activityLabel },
        { label: 'Verantwortliche Gesellschaft', value: missing(c.legalEntity, 'nicht angegeben'), tone: c.legalEntity ? undefined : 'warn' },
        { label: 'Zielmarkt', value: c.targetMarkets.join(', ') },
        {
          label: 'Wirtschaftsakteursrolle',
          value: `${ROLE_LABEL[c.role]}${c.roleConfirmed ? ' (im Szenario bestätigt)' : ' (unbestätigt)'}`,
          tone: 'active',
        },
        {
          label: 'Größen-/Umsatzkriterium',
          value: c.dueDiligenceSize ? (c.dueDiligenceSize === 'met' ? 'erfüllt' : 'nicht erfüllt') : 'nicht angegeben – nur für Art. 48 benötigt',
          tone: c.dueDiligenceSize ? undefined : 'warn',
        },
      ],
      summary: `${ROLE_LABEL[c.role]} · ${a.marketContext.market}${companyOpen ? ` · ${companyOpen} Angabe offen` : ''}`,
    },
    R04: {
      findings: [
        {
          label: 'Prüfumfang',
          value: `Regelbasis Batteriepass ${a.ruleSetVersion} · ${a.obligations.length} Regeln – keine Aussage zu sonstiger Unternehmensregulatorik`,
          tone: 'info',
        },
        ...candidateActs(a).map((s) => ({
          label: `Kandidat ${s.source?.short ?? s.id}`,
          value: s.source?.kind === 'amending' ? `${SOURCE_KIND_LABEL.amending} zu Art. 48` : `Batteriepass: ${passRefs}`,
          tone: 'active' as const,
        })),
        { label: 'Querverweise aufgelöst', value: otherRefs },
        { label: 'Status', value: 'Kandidaten – Anwendbarkeit wird regelweise in R07 geprüft', tone: 'neutral' },
      ],
      summary: `${candidateActs(a).length} Rechtsakte als Kandidaten · ${a.obligations.length} Regeln im Prüfumfang`,
    },
    R05: {
      findings: [
        ...a.sourceChecks.map((s) => ({
          label: s.source ? `${SOURCE_KIND_LABEL[s.source.kind]}: ${s.source.short}` : s.id,
          value: sourceText(s),
          tone: sourceTone(s),
        })),
        {
          label: 'Quellenabdeckung',
          value: `${a.coverage.retrieved} von ${a.coverage.expected} erwarteten Quellen abgerufen (relativ zum Prüfumfang)`,
          tone: unavailable ? 'open' : 'info',
        },
        {
          label: 'Aktualität',
          value: `Abgleich zum ${fmtDate(a.assessmentDate)}${drafts ? ` · ${drafts} Rechtsakt im Entwurf` : ''}`,
          tone: drafts ? 'warn' : 'info',
        },
      ],
      summary: `${a.coverage.retrieved}/${a.coverage.expected} Quellen abgeglichen${drafts ? ` · ${drafts} im Entwurf` : ''}${
        unavailable ? ` · ${unavailable} nicht verfügbar` : ''
      }`,
    },
    R06: {
      findings:
        a.changeImpacts.length === 0
          ? [{ label: 'Änderungen', value: 'keine im Prüfumfang erkannt' }]
          : a.changeImpacts.flatMap(({ change, affectedRequirementIds, unaffectedRequirementCount, activated }) => [
              { label: 'Änderung erkannt', value: `${a.sourceChecks.find((s) => s.id === change.sourceId)?.source?.short ?? change.sourceId} · ${change.ref}`, tone: 'active' as const },
              { label: 'Änderungsart', value: `${CHANGE_KIND_LABEL[change.kind]}: ${change.subject}` },
              { label: 'Alt → Neu', value: `${change.before} → ${change.after}`, tone: 'warn' as const },
              { label: 'Betroffene Regel', value: `${change.ruleId} · ${change.ruleVersionBefore} → ${change.ruleVersionAfter}` },
              { label: 'Abhängige Anforderungen', value: affectedRequirementIds.join(', ') || 'keine' },
              { label: 'Nicht betroffen', value: `${unaffectedRequirementCount} weitere Anforderungen – keine pauschale Verschiebung der Batteriepasspflichten`, tone: 'neutral' as const },
              {
                label: 'Freigabe',
                value: activated
                  ? `Regelversion ${change.ruleVersionAfter} fachlich freigegeben – Neubewertung in R07`
                  : 'Freigabe bzw. Quellenbeleg ausstehend',
                tone: activated ? ('info' as const) : ('open' as const),
              },
            ]),
      summary: a.changeImpacts
        .map(({ change, affectedRequirementIds }) => `${change.ref}: ${change.before} → ${change.after} · ${affectedRequirementIds.length} Anforderungen betroffen`)
        .join('; ') || 'keine Änderungen',
    },
    R07: {
      findings: [
        ...a.obligations.map((o) => ({
          label: `${o.title} (${o.legalRef})`,
          value: `${APPLICABILITY_LABEL[o.status]}${o.applicableFrom && o.status !== 'not_applicable' ? ` · ab ${fmtDate(o.applicableFrom)}` : ''}`,
          tone: STATUS_TONE[o.status],
        })),
        {
          label: 'Stichtage getrennt',
          value: `Bewertung ${fmtDate(a.assessmentDate)} · Inverkehrbringen ${a.plannedPlacementDate ? fmtDate(a.plannedPlacementDate) : 'offen'}`,
          tone: 'neutral',
        },
      ],
      summary: countsText(oblCounts),
    },
    R08: {
      findings: [
        ...categories.map((cat) => {
          const items = a.requirements.filter((r) => r.category === cat);
          return { label: cat, value: `${items.length} · ${countsText(countByStatus(items))}` };
        }),
        { label: 'Gesamt', value: `${a.requirements.length} Anforderungen · ${countsText(a.counts)}`, tone: 'active' },
        { label: 'Hinweis', value: 'Datenverfügbarkeit und Erfüllung werden hier nicht bewertet', tone: 'neutral' },
      ],
      summary: `${a.requirements.length} Anforderungen in ${categories.length} Kategorien`,
    },
    R09: {
      findings: [
        { label: 'Katalog', value: `${a.catalogId} · ${a.catalogVersion}`, tone: 'active' },
        { label: 'Kontextbindung', value: `${a.productId} ${a.productRevision} · ${a.companyId} · ${a.marketContext.market}` },
        { label: 'Bewertungsstichtag', value: fmtDate(a.assessmentDate) },
        { label: 'Regelbasis', value: `Batteriepass ${a.ruleSetVersion}` },
        { label: 'Statussummen', value: countsText(a.counts) },
        { label: 'Offene Klärungspunkte', value: String(a.openIssues.length), tone: a.openIssues.length ? 'warn' : 'info' },
        { label: 'Übergabe', value: 'an Schritt 02 – Datenbeschaffung' },
      ],
      summary: `Katalog ${a.catalogVersion} · ${a.requirements.length} Anforderungen · ${a.openIssues.length} offene Punkte`,
    },
  };
}

/**
 * Ergebnisblöcke der rechten Spalte – geordnet nach den Fragen eines Kunden zur Regulatorik,
 * mit ihren fachlichen Voraussetzungen. Das Fazit zur Passpflicht steht am Ende.
 */
export const RESULT_BLOCKS = [
  { id: 'context', title: 'Um welches Produkt und welche Rolle geht es?', dependsOnTodoIds: ['R01', 'R02', 'R03'] },
  { id: 'legal', title: 'Welche Vorschriften gelten?', dependsOnTodoIds: ['R04', 'R05', 'R06'] },
  { id: 'obligations', title: 'Welche Pflichten treffen Sie?', dependsOnTodoIds: ['R07'] },
  { id: 'deadlines', title: 'Bis wann?', dependsOnTodoIds: ['R07'] },
  { id: 'requirements', title: 'Was muss in den Batteriepass?', dependsOnTodoIds: ['R08', 'R09'] },
  { id: 'open', title: 'Was ist noch zu klären?', dependsOnTodoIds: ['R09'] },
  { id: 'verdict', title: 'Fazit: Batteriepass-Pflicht', dependsOnTodoIds: ['R07', 'R09'] },
] as const;

export type ResultBlockId = (typeof RESULT_BLOCKS)[number]['id'];

/** Fristen aus den Regeln und dem Kontext berechnet, chronologisch. */
export interface Deadline {
  date: string;
  label: string;
  /** Weitere Pflichten mit derselben Frist (z. B. Gestaltung und QR-Code am Tag der Passpflicht). */
  more: number;
  tone: CockpitTone;
  /** Ampel der zugehörigen Pflicht; Kontextdaten (Stichtag, Inverkehrbringen) haben keine. */
  light?: Light;
}

export function deadlines(a: Assessment): Deadline[] {
  const items: Deadline[] = [{ date: a.assessmentDate, label: 'Bewertungsstichtag', more: 0, tone: 'neutral' }];
  if (a.plannedPlacementDate) items.push({ date: a.plannedPlacementDate, label: 'Geplantes Inverkehrbringen', more: 0, tone: 'info' });
  for (const o of a.obligations) {
    if (!o.applicableFrom || o.status === 'not_applicable' || o.applicableFrom < a.assessmentDate) continue;
    const cond = o.status === 'undetermined' ? ', sofern anwendbar' : '';
    items.push({ date: o.applicableFrom, label: `${o.title} (${o.legalRef})${cond}`, more: 0, tone: STATUS_TONE[o.status], light: LIGHT[o.status] });
  }
  const out: Deadline[] = [];
  for (const it of items.sort((x, y) => x.date.localeCompare(y.date))) {
    const prev = out[out.length - 1];
    if (prev && prev.date === it.date && prev.tone === it.tone) prev.more += 1;
    else out.push({ ...it });
  }
  return out;
}

export interface LegalBasis {
  check: SourceCheck;
  /** Kernbestimmungen bzw. geänderte Vorschrift. */
  refs: string;
  /** Aufgelöste Querverweise (nur Basisrechtsakt). */
  crossRefs?: string;
  /** Ergebnis der Anwendbarkeitsprüfung (R07) für diesen Rechtsakt. */
  relevance: string;
  tone: CockpitTone;
}

/** Rechtsgrundlagen je Rechtsakt mit Relevanz aus den Pflichten bzw. Änderungen. */
export function legalBasis(a: Assessment): LegalBasis[] {
  return candidateActs(a).map((check) => {
    const obligations = a.obligations.filter((o) => o.actId === check.id);
    if (obligations.length > 0) {
      const counts = countByStatus(obligations);
      return {
        check,
        refs: refList(CORE_REFS),
        crossRefs: refList(obligations.flatMap((o) => [o.legalRef, ...o.crossRefs]), CORE_REFS),
        relevance: `einschlägig: ${countsText(counts)}`,
        tone: counts.applicable > 0 ? 'active' : 'neutral',
      };
    }
    const impacts = a.changeImpacts.filter((c) => c.change.sourceId === check.id);
    const target = a.obligations.find((o) => impacts.some((c) => c.change.ruleId === o.ruleId));
    return {
      check,
      refs: impacts.map((c) => `Änderung ${c.change.ref}`).join(', '),
      relevance: target
        ? `wirkt auf ${target.legalRef} · Pflicht ${APPLICABILITY_LABEL[target.status]}`
        : 'keine betroffene Regel im Prüfumfang',
      tone: target ? STATUS_TONE[target.status] : 'neutral',
    };
  });
}

/** Mehrwert von Understand auf einen Blick: Pflichten mit Handlungsbedarf, Passinhalt, nächste Frist. */
export function regHighlights(a: Assessment): Highlight[] {
  const obligations = lightCounts(a.obligations);
  const requirements = lightCounts(a.requirements);
  const next = deadlines(a).find((d) => d.light === 'red' && d.date >= a.assessmentDate);
  return [
    {
      value: String(obligations.red),
      label: obligations.red === 1 ? 'Pflicht mit Handlungsbedarf' : 'Pflichten mit Handlungsbedarf',
      light: obligations.red ? 'red' : 'green',
    },
    { value: `${requirements.red} von ${a.requirements.length}`, label: 'Anforderungen für den Batteriepass' },
    { value: next ? fmtDate(next.date) : '–', label: next ? 'nächste Pflichtfrist' : 'keine Pflichtfrist offen' },
  ];
}
