import type { AgentTask } from '../types';

/**
 * Fachliche Sequenz der Stufe 02 (D01–D12): 106 s netto. `agent` → Worker im
 * Hub, `sources` → Datenknoten, `tag` = Quelle bzw. Dienst.
 */
export const INTEGRATION_TODOS: AgentTask[] = [
  { id: 'D01', agent: 'mapping', text: 'Anforderungskatalog übernehmen', tag: 'Stufe 01', tagTone: 'active', sources: ['catalog'], duration: 6000 },
  { id: 'D02', agent: 'mapping', text: 'Datenquellen identifizieren', tag: 'Quellregister', tagTone: 'info', sources: ['catalog'], duration: 10000 },
  { id: 'D03', agent: 'mapping', text: 'Systemzuordnung ermitteln', tag: 'Mapping-Service', tagTone: 'active', sources: ['catalog'], duration: 10000 },
  { id: 'D04', agent: 'connector', text: 'Systemanbindungen überprüfen', tag: 'Source Adapter', tagTone: 'info', sources: ['pdm', 'erp', 'scm', 'excel', 'lca'], duration: 8000 },
  { id: 'D05', agent: 'connector', text: 'PDM-Daten extrahieren', tag: 'PDM / PLM', tagTone: 'info', sources: ['pdm'], duration: 8000 },
  { id: 'D06', agent: 'connector', text: 'ERP-Daten extrahieren', tag: 'ERP', tagTone: 'info', sources: ['erp'], duration: 8000 },
  { id: 'D07', agent: 'gateway', text: 'SCM-Daten extrahieren', tag: 'SCM / SRM', tagTone: 'ok', sources: ['scm'], duration: 8000 },
  { id: 'D08', agent: 'connector', text: 'Excel-Daten importieren', tag: 'Excel', tagTone: 'info', sources: ['excel'], duration: 8000 },
  { id: 'D09', agent: 'pcf', text: 'PCF-Daten erschließen', tag: 'PCF-Provider', tagTone: 'warn', sources: ['lca', 'excel', 'scm'], duration: 12000 },
  { id: 'D10', agent: 'staging', text: 'Daten systemübergreifend zuordnen', tag: 'Konsolidierung', tagTone: 'active', sources: ['pdm', 'erp', 'scm'], duration: 10000 },
  { id: 'D11', agent: 'staging', text: 'Datenabdeckung analysieren', tag: 'Abdeckung', tagTone: 'active', duration: 10000 },
  { id: 'D12', agent: 'staging', text: 'Konsolidierten Datensatz bereitstellen', tag: 'Output', tagTone: 'ok', duration: 8000 },
];
