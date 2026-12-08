import type { ReactNode } from 'react';
import { detailFor } from './fixtures';
import type { StageView } from './presentation';
import { ACCESS, CHANNELS, channelText, MODE_LABEL } from './publishing';
import { Amp, doneChecker, Findings, KV, Lead, Question, ResultColumn, Verdict } from './ResultColumn';
import { channelLight, shareHighlights, shareVerdict, shareViewsFor } from './share';
import type { PublishingMode, WorkflowDemoState } from './types';

/**
 * Rechte Spalte des Kapitels Share (Stufe 07, DPP bereitstellen), geordnet nach den Fragen
 * eines Kunden: Bereitstellung → Registrierung → Zugang für Kunden → Datenraum → Fazit
 * „Produktpass veröffentlicht?“. Sichtbar ist je Frage die Kurzantwort; Details auf Wunsch.
 * Ampel = Kanalstatus (Grün bestätigt, Gelb Bestätigung steht aus, Rot fehlgeschlagen,
 * Grau nicht konfiguriert). Erfolg erst nach Bestätigung, nie mit dem To-do allein.
 */

const BLOCKS = [
  { id: 'mode', title: 'Wo wird der Pass bereitgestellt?', dependsOnTodoIds: ['S01'] },
  { id: 'registry', title: 'Ist der Pass registriert?', dependsOnTodoIds: ['S02', 'S03'] },
  { id: 'access', title: 'Wie erreichen Kunden den Pass?', dependsOnTodoIds: ['S04'] },
  { id: 'dataspace', title: 'Ist der Pass im Datenraum verfügbar?', dependsOnTodoIds: ['S05'] },
  { id: 'verdict', title: 'Fazit: Ist der Produktpass veröffentlicht?', dependsOnTodoIds: ['S06'] },
] as const;

const MODE_TEXT: Record<PublishingMode, string> = {
  buy: 'BUY – DPP-Provider (Lizenz, gehostet)',
  make: 'MAKE – Open Source (self-hosted)',
};

const EMPTY_TEXT: Record<StageView['mode'], string> = {
  preview: 'Dieser Schritt wurde in diesem Run noch nicht erreicht.',
  ready: 'Bereitstellungsoption wählen – die Ergebnisse erscheinen, sobald der Pass bereitgestellt wird.',
  live: 'Die Bereitstellung startet – erste Ergebnisse folgen nach der Übergabe an die Bereitstellungslösung.',
  done: '',
};

/** Auswahl der Bereitstellungsoption; nur vor dem Start von Share änderbar. */
export function ModeChoice({
  run,
  open,
  onMode,
  legend = 'Bereitstellungsoption',
}: {
  run: WorkflowDemoState;
  open: boolean;
  onMode: (m: PublishingMode) => void;
  legend?: string;
}) {
  return (
    <fieldset className="wf-mode" disabled={!open}>
      <legend>{legend}</legend>
      {(['buy', 'make'] as PublishingMode[]).map((m) => (
        <label key={m} className={`wf-mode__opt${run.publishing.mode === m ? ' is-active' : ''}`}>
          <input type="radio" name="wf-mode" checked={run.publishing.mode === m} onChange={() => onMode(m)} />
          {MODE_TEXT[m]}
        </label>
      ))}
    </fieldset>
  );
}

export function ShareResult({
  run,
  view,
  modeOpen,
  onMode,
}: {
  run: WorkflowDemoState;
  view: StageView;
  modeOpen: boolean;
  onMode: (m: PublishingMode) => void;
}) {
  const tasks = detailFor(run, '07').tasks;
  const done = doneChecker(tasks, view);
  const views = shareViewsFor(run);
  const p = run.publishing;
  const v = shareVerdict(run);
  const confirmed = (s: (typeof p)['registry']) => s === 'success';

  const content: Record<(typeof BLOCKS)[number]['id'], ReactNode> = {
    mode: (
      <Question
        summary={
          <Lead light="green">
            Bereitstellung über <strong>{MODE_LABEL[p.mode]}</strong>; Pflichtkanäle EU Registry, DPP Service und QR-Code, Datenraum optional.
          </Lead>
        }
      >
        <Findings views={views} ids={['S01']} tasks={tasks} />
      </Question>
    ),
    registry: (
      <Question
        summary={
          <Lead light={channelLight(p.registry)}>
            {confirmed(p.registry) ? (
              <>
                Kennung <strong>{run.product.id}</strong> bei der EU DPP Registry registriert; AAS-Struktur geprüft.
              </>
            ) : p.registry === 'simulated' ? (
              <>
                EU-Registry-Anmeldung <strong>simuliert</strong> – keine echte Registrierung, kein Produktivstatus; AAS-Struktur geprüft.
              </>
            ) : run.scenario === 'newPassport' ? (
              <>
                Die EU-Registry-Anmeldung wird im Pilot <strong>simuliert</strong> – es entsteht keine echte Registrierung.
              </>
            ) : (
              <>
                Registrierung bei der EU DPP Registry läuft – <strong>Bestätigung steht aus</strong>.
              </>
            )}
          </Lead>
        }
      >
        <Findings views={views} ids={['S02', 'S03'].filter(done)} tasks={tasks} />
      </Question>
    ),
    access: (
      <Question
        summary={
          <Lead light={confirmed(p.hosting) && confirmed(p.carrier) ? 'green' : channelLight(p.hosting)}>
            {confirmed(p.hosting) && confirmed(p.carrier) ? (
              <>
                <strong>Öffentliche DPP-URL und QR-Code aktiv</strong> – Kunden öffnen den Pass mit dem Smartphone.
              </>
            ) : (
              <>
                URL und QR-Code sind erzeugt – <strong>Bestätigung steht aus</strong>.
              </>
            )}
          </Lead>
        }
      >
        <ul className="wf-reg__list">
          {ACCESS.map((a) => {
            const status = a.channel ? p[a.channel] : undefined;
            const def = a.channel ? CHANNELS.find((c) => c.key === a.channel) : undefined;
            return (
              <li key={a.label} className="wf-reg__item">
                <div className="wf-reg__line">
                  <span>
                    <strong>{a.label}</strong> <small>{a.text}</small>
                  </span>
                  {def && status && <Amp light={channelLight(status)}>{channelText(def, status)}</Amp>}
                </div>
              </li>
            );
          })}
        </ul>
        <Findings views={views} ids={['S04']} tasks={tasks} />
      </Question>
    ),
    dataspace: (
      <Question
        summary={
          <Lead light={channelLight(p.dataspace)}>
            {confirmed(p.dataspace) ? (
              <>
                <strong>Catena-X verbunden</strong> – Partner erhalten den Pass im B2B-Datenraum (optional).
              </>
            ) : (
              <>
                Datenraumanbindung (optional) – <strong>{channelText(CHANNELS[3], p.dataspace)}</strong>.
              </>
            )}
          </Lead>
        }
      >
        <Findings views={views} ids={['S05']} tasks={tasks} />
      </Question>
    ),
    verdict: (
      <Verdict light={v.light} question="Ist der Produktpass veröffentlicht?" answer={v.answer} statement={v.statement}>
        <KV
          rows={[
            ...CHANNELS.map((c) => ({ label: c.row, value: <Amp light={channelLight(p[c.key])}>{channelText(c, p[c.key])}</Amp> })),
          ]}
        />
        <Findings views={views} ids={['S06']} tasks={tasks} />
      </Verdict>
    ),
  };
  return (
    <ResultColumn
      blocks={BLOCKS}
      content={content}
      done={done}
      view={view}
      emptyIcon="globe"
      emptyText={EMPTY_TEXT}
      highlights={shareHighlights(run)}
      intro={<ModeChoice run={run} open={modeOpen} onMode={onMode} />}
    />
  );
}
