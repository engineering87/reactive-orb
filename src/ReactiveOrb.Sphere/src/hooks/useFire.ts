import { useCallback } from 'react';
import { sendLiveRequest, simulateRequest, type RequestKind } from '../lib/traffic';
import { useOrbStore } from '../store/orbStore';

/**
 * Returns a function that fires one call: against the real API in live mode
 * (the orb then reacts to the WART event), or simulated locally in demo mode.
 */
export function useFire(): (kind: RequestKind) => void {
  const mode = useOrbStore((s) => s.mode);

  return useCallback(
    (kind: RequestKind) => {
      if (mode === 'demo') {
        useOrbStore.getState().ingest(simulateRequest(kind));
        return;
      }
      sendLiveRequest(kind).catch((error: unknown) => {
        // The API is unreachable: the connection badge already tells the story.
        if (import.meta.env.DEV) console.warn('ReactiveOrb: request failed', error);
      });
    },
    [mode],
  );
}
