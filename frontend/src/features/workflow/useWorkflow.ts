import { useCallback, useEffect, useReducer, useRef } from 'react';
import { canAdvance, initWorkflow, workflowReducer } from './controller';
import type { PublishingMode, Scenario, StageId } from './types';

/** Simulierte Verarbeitungsdauer je Hauptaktion (ms). */
const SIM_DELAY = 480;

/**
 * Bindet den Workflow-Controller an React. Die Hauptaktion läuft asynchron
 * (Busy-Zustand), ohne echte Netzwerk-Nebenwirkungen; ein laufender Timer wird
 * bei Unmount/Reset abgebrochen (kein Dauer-Timer).
 */
export function useWorkflow(scenario: Scenario = 'happy') {
  const [state, dispatch] = useReducer(workflowReducer, scenario, initWorkflow);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  const clear = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = undefined;
    }
  }, []);

  useEffect(() => clear, [clear]);

  const advance = useCallback(() => {
    if (!canAdvance(state) || timer.current) return;
    dispatch({ type: 'busy', value: true });
    timer.current = setTimeout(() => {
      timer.current = undefined;
      dispatch({ type: 'advance' });
    }, SIM_DELAY);
  }, [state]);

  const select = useCallback((stage: StageId) => dispatch({ type: 'select', stage }), []);
  const setMode = useCallback((mode: PublishingMode) => dispatch({ type: 'setMode', mode }), []);
  const reset = useCallback(
    (next?: Scenario) => {
      clear();
      dispatch({ type: 'reset', scenario: next });
    },
    [clear],
  );

  return { state, advance, select, setMode, reset, canAdvance: canAdvance(state) };
}
