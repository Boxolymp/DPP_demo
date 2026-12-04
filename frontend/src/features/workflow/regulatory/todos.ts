import type { AgentTask } from '../types';

/**
 * Fachliche Sequenz der Stufe 01 (R01–R09); Präsentationsdauer einheitlich (siehe timing.ts).
 * `agent` → Worker im Hub, `sources` → Datenknoten, `tag` = Quelle/Funktion.
 */
export const REG_TODOS: AgentTask[] = [
  { id: 'R01', agent: 'product', text: 'Produktstammdaten abrufen', tag: 'PDM', tagTone: 'info', sources: ['pdm'] },
  { id: 'R02', agent: 'product', text: 'Regulatorischen Produktkontext bestimmen', tag: 'Produktprofil', tagTone: 'info', sources: ['pdm'] },
  { id: 'R03', agent: 'company', text: 'Unternehmenskontext bestimmen', tag: 'Unternehmensprofil', tagTone: 'ok', sources: ['company'] },
  { id: 'R04', agent: 'regulatory', text: 'Relevante Rechtsgrundlagen ermitteln', tag: 'Policy Engine', tagTone: 'active', sources: ['rules', 'law'] },
  { id: 'R05', agent: 'regulatory', text: 'Rechtsstand und Aktualität überprüfen', tag: 'Rechtsquellen', tagTone: 'warn', sources: ['law'] },
  { id: 'R06', agent: 'regulatory', text: 'Regulatorische Änderungen bewerten', tag: 'Impact Analysis', tagTone: 'active', sources: ['law', 'rules'] },
  { id: 'R07', agent: 'regulatory', text: 'Anwendbarkeit und Fristen prüfen', tag: 'Policy Engine', tagTone: 'active', sources: ['rules', 'company', 'pdm'] },
  { id: 'R08', agent: 'regulatory', text: 'DPP-Anforderungen ableiten', tag: 'Rule Engine', tagTone: 'active', sources: ['rules'] },
  { id: 'R09', agent: 'regulatory', text: 'Unternehmens- und produktspezifischen Anforderungskatalog erstellen', tag: 'Output', tagTone: 'ok' },
];
