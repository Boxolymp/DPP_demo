import type { AgentTask } from '../types';

/**
 * Fachliche Sequenz der Stufe 01 (R01–R09) mit Präsentationsdauer je To-do.
 * Netto 90 s; mit Einstieg, Übergängen und Abschluss rund 95 s (siehe timing.ts).
 * `agent` → Worker im Hub, `sources` → Datenknoten, `tag` = Quelle/Funktion.
 */
export const REG_TODOS: AgentTask[] = [
  { id: 'R01', agent: 'product', text: 'Produktstammdaten abrufen', tag: 'PDM', tagTone: 'info', sources: ['pdm'], duration: 5000 },
  { id: 'R02', agent: 'product', text: 'Regulatorischen Produktkontext bestimmen', tag: 'Produktprofil', tagTone: 'info', sources: ['pdm'], duration: 10000 },
  { id: 'R03', agent: 'company', text: 'Unternehmenskontext bestimmen', tag: 'Unternehmensprofil', tagTone: 'ok', sources: ['company'], duration: 10000 },
  { id: 'R04', agent: 'regulatory', text: 'Relevante Rechtsgrundlagen ermitteln', tag: 'Policy Engine', tagTone: 'active', sources: ['rules', 'law'], duration: 8000 },
  { id: 'R05', agent: 'regulatory', text: 'Rechtsstand und Aktualität überprüfen', tag: 'Rechtsquellen (Mock)', tagTone: 'warn', sources: ['law'], duration: 12000 },
  { id: 'R06', agent: 'regulatory', text: 'Regulatorische Änderungen bewerten', tag: 'Impact Analysis', tagTone: 'active', sources: ['law', 'rules'], duration: 15000 },
  { id: 'R07', agent: 'regulatory', text: 'Anwendbarkeit und Fristen prüfen', tag: 'Policy Engine', tagTone: 'active', sources: ['rules', 'company', 'pdm'], duration: 12000 },
  { id: 'R08', agent: 'regulatory', text: 'DPP-Anforderungen ableiten', tag: 'Rule Engine', tagTone: 'active', sources: ['rules'], duration: 10000 },
  { id: 'R09', agent: 'regulatory', text: 'Unternehmens- und produktspezifischen Anforderungskatalog erstellen', tag: 'Output', tagTone: 'ok', duration: 8000 },
];
