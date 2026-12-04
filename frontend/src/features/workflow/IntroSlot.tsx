import type { ReactNode } from 'react';
import { Icon, type IconName } from '../../components/ui/Icon';

/** Nummer im Spaltenkopf: macht die Leserichtung Prozess → Agenten → Ergebnisse sichtbar. */
export function PanelNo({ no }: { no: number }) {
  return (
    <span className="wf-panel__no" aria-hidden="true">
      {no}
    </span>
  );
}

/**
 * Zurückhaltender Rahmen einer Spalte vor ihrem ersten Einsatz: zeigt nur Nummer, Titel und
 * einen Satz, damit die Struktur des Bildschirms erkennbar ist, ohne Informationsfülle.
 */
export function IntroSlot({ no, icon, title, children }: { no: number; icon: IconName; title: string; children: ReactNode }) {
  return (
    <section className="wf-panel wf-panel--intro" aria-label={title}>
      <header className="wf-panel__head">
        <PanelNo no={no} />
        <h2>{title}</h2>
      </header>
      <div className="wf-intro">
        <Icon name={icon} size={30} />
        <p>{children}</p>
      </div>
    </section>
  );
}
