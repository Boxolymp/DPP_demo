import { useCallback, useEffect, useReducer, useRef } from 'react';
import { cockpitReducer, delayOf, initCockpit } from './presentation';
import type { PublishingMode, Scenario, StageId, TaskInput, UserTaskId } from './types';

/**
 * Bindet Präsentationssteuerung und Prozesslogik an React. Es ist immer
 * höchstens ein Timer geplant (der nächste Takt); er wird bei jedem Takt,
 * Pause, Reset und Unmount (Navigation) abgebrochen. Im Leerlauf, in der
 * Pause und beim Warten auf den nächsten Klick läuft kein Timer.
 *
 * Pause: Die Restzeit des angehaltenen Takts wird festgehalten und nach dem
 * Fortsetzen genau ab dort weitergezählt.
 */
export function useWorkflow(scenario: Scenario = 'happy') {
  const [state, dispatch] = useReducer(cockpitReducer, scenario, initCockpit);
  const delay = delayOf(state);
  const runId = state.run.runId;
  const seq = state.show.seq;
  const paused = state.show.paused;
  const beat = useRef({ key: '', remaining: 0 });

  useEffect(() => {
    if (delay === null) return undefined;
    const key = `${runId}:${seq}`;
    if (beat.current.key !== key) beat.current = { key, remaining: delay };
    if (paused) return undefined;
    const startedAt = performance.now();
    const timer = setTimeout(() => dispatch({ type: 'tick', runId, seq }), beat.current.remaining);
    return () => {
      clearTimeout(timer);
      beat.current.remaining = Math.max(0, beat.current.remaining - (performance.now() - startedAt));
    };
  }, [delay, runId, seq, paused]);

  const control = useCallback(() => dispatch({ type: 'control' }), []);
  const togglePause = useCallback(() => dispatch({ type: 'togglePause' }), []);
  const skip = useCallback(() => dispatch({ type: 'skip' }), []);
  const select = useCallback((stage: StageId) => dispatch({ type: 'select', stage }), []);
  const setMode = useCallback((mode: PublishingMode) => dispatch({ type: 'setMode', mode }), []);
  const reset = useCallback((next?: Scenario) => dispatch({ type: 'reset', scenario: next }), []);
  const confirm = useCallback((task: UserTaskId, input?: TaskInput) => dispatch({ type: 'confirm', task, input }), []);

  const decide = useCallback(
    (decision: 'changes' | 'reject', comment: string) => dispatch({ type: 'decide', decision, comment }),
    [],
  );

  return { state, control, togglePause, skip, select, setMode, reset, confirm, decide };
}
