import { useEffect, useSyncExternalStore } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';

/** Whether the user asked for reduced motion. Read inside `useFrame`, kept current by {@link useReducedMotion}. */
export const motionState = { reduced: false };

function subscribe(onChange: () => void): () => void {
  const media = window.matchMedia?.(QUERY);
  media?.addEventListener('change', onChange);
  return () => media?.removeEventListener('change', onChange);
}

const getSnapshot = () => window.matchMedia?.(QUERY).matches ?? false;

/** Follows the reduced-motion preference, also when it changes while the page is open. */
export function useReducedMotion(): boolean {
  const reduced = useSyncExternalStore(subscribe, getSnapshot, () => false);
  useEffect(() => {
    motionState.reduced = reduced;
  }, [reduced]);
  return reduced;
}
