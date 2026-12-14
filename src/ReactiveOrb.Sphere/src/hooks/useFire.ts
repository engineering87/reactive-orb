import { useCallback } from 'react';
import { sendLiveRequest, simulateRequest, type RequestKind } from '../lib/traffic';
import { useOrbStore } from '../store/orbStore';

/**
 * Returns a function that fires one call: against the real API in live mode
 * (the orb then reacts to the WART event), or simulated locally in demo mode.
 */
const REQUEST_TIMEOUT_MS = 5_000;

export function useFire(): (kind: RequestKind) => void {
  const mode = useOrbStore((s) => s.mode);

  return useCallback(
    (kind: RequestKind) => {
      if (mode === 'demo') {
        useOrbStore.getState().ingest(simulateRequest(kind));
        return;
      }
      // Without the hub nothing would be shown, and the requests would only pile up.
      if (useOrbStore.getState().connection !== 'connected') return;
      sendLiveRequest(kind, AbortSignal.timeout(REQUEST_TIMEOUT_MS)).catch((error: unknown) => {
        // The API is unreachable: the connection badge already tells the story.
        if (import.meta.env.DEV) console.warn('ReactiveOrb: request failed', error);
      });
    },
    [mode],
  );
}
