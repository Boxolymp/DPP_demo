import { lastApproval, manifestHash, MATCH_LABEL, readiness, READINESS_LABEL, regulatoryMatch, statusDimensions, structureCoverage } from './dppPath';
import { Meter } from './parts';
import type { StageView } from './presentation';
import { Chip, KV } from './ResultColumn';
import type { StageId, WorkflowDemoState } from './types';

/**
 * Kennzahlen des DPP-Pfads oben in der Ergebnisspalte („Neuen Produktpass anlegen“): je Schritt
 * die Messgrößen der Spezifikation – getrennt voneinander, nie als Konformitätsnachweis.
 * Prozessfortschritt, Strukturabdeckung und Data Readiness werden nicht vermischt.
 */
export function DppFacts({ stage, run, view }: { stage: StageId; run: WorkflowDemoState; view: StageView }) {
  if (run.scenario !== 'newPassport' || view.mode === 'preview') return null;

  if (stage === '01') {
    const m = regulatoryMatch(run);
    const sc = structureCoverage(run);
    return (
      <section className="wf-facts" aria-label="Regulatorischer Abgleich">
        <Meter label="Strukturabdeckung (Pflichtfelder)" value={sc.covered} max={sc.total} text={`${sc.value} · ${sc.covered} von ${sc.total}`} />
        <KV
          rows={[
            { label: MATCH_LABEL.mandatory, value: String(m.counts.mandatory) },
            { label: MATCH_LABEL.notYetDue, value: String(m.counts.notYetDue) },
            { label: 'Offene Anwendbarkeit', value: m.counts.conditional ? <Chip tone="warn">{`${m.counts.conditional} in Klärung`}</Chip> : 'keine' },
            { label: 'Funktionen / Nachweise', value: String(m.counts.control) },
            { label: 'Granularität', value: m.granularity },
          ]}
        />
      </section>
    );
  }

  if (stage === '02' || stage === '03' || stage === '04') {
    const r = readiness(run);
    const sc = structureCoverage(run);
    return (
      <section className="wf-facts" aria-label="Datenbereitschaft">
        <Meter label="Strukturabdeckung" value={sc.covered} max={sc.total} text={sc.value} />
        <Meter label="Pflichtdaten verfügbar" value={r.mandatory.ready} max={r.mandatory.total} text={`${r.mandatory.ready} von ${r.mandatory.total}`} />
        <Meter label="Alle fälligen Daten verfügbar" value={r.overall.ready} max={r.overall.total} text={`${r.overall.ready} von ${r.overall.total}`} />
        <p className="wf-facts__note">
          {(Object.keys(READINESS_LABEL) as (keyof typeof READINESS_LABEL)[]).map((k) => `${READINESS_LABEL[k]} ${r.byClass[k]}`).join(' · ')} · noch nicht fällig {r.notYetDue}. Kein
          Konformitätsnachweis.
        </p>
      </section>
    );
  }

  if (stage === '06') {
    const created = run.input.confirmed.includes('create');
    return (
      <section className="wf-facts" aria-label="Erzeugte Version">
        <KV
          rows={[
            { label: 'Version', value: created ? '1.0 (Kandidat)' : 'noch nicht erzeugt' },
            { label: 'Prüfsumme', value: created ? manifestHash(run) : '–' },
            { label: 'Status', value: <Chip tone={created ? 'info' : 'neutral'}>{created ? 'bereit zur Prüfung' : 'Entwurf'}</Chip> },
          ]}
        />
      </section>
    );
  }

  if (stage === 'review') {
    const last = lastApproval(run);
    const approval = statusDimensions(run).find((d) => d.label === 'Freigabe')!;
    return (
      <section className="wf-facts" aria-label="Freigabe">
        <KV
          rows={[
            { label: 'Geprüfte Version', value: `1.0 · ${manifestHash(run)}` },
            { label: 'Freigabe', value: <Chip tone={approval.tone}>{approval.value}</Chip> },
            ...(last && last.decision !== 'approve' ? [{ label: 'Letzter Kommentar', value: last.comment }] : []),
          ]}
        />
      </section>
    );
  }

  if (stage === 'sharing') {
    return (
      <section className="wf-facts" aria-label="Teilen">
        <KV
          rows={[
            { label: 'Veröffentlichung', value: <Chip tone="info">simuliert</Chip> },
            { label: 'Geteilt über', value: run.input.confirmed.includes('share') ? run.input.shares.join(', ') || 'keine zusätzlichen Kanäle' : 'noch offen' },
          ]}
        />
      </section>
    );
  }

  if (stage === '07') {
    const dims = statusDimensions(run).filter((d) => d.label === 'Veröffentlichung' || d.label === 'EU-Registry');
    return (
      <section className="wf-facts" aria-label="Veröffentlichung">
        <KV
          rows={[
            ...dims.map((d) => ({ label: d.label, value: <Chip tone={d.tone}>{d.value}</Chip> })),
            { label: 'Kennzeichnung am Produkt', value: <Chip tone="warn">eigene Produktionsaufgabe – offen</Chip> },
          ]}
        />
      </section>
    );
  }

  return null;
}
