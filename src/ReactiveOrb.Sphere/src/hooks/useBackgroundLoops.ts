import { useEffect, useRef } from 'react';
import { randomRequestKind, type RequestKind } from '../lib/traffic';
import { METHOD_INFO, METHODS } from '../lib/methods';
import { useOrbStore } from '../store/orbStore';
import { useFire } from './useFire';

/** Advances the requests-per-second timeline every second. */
export function useTimelineTicker(): void {
  useEffect(() => {
    const timer = setInterval(() => useOrbStore.getState().tick(), 1_000);
    return () => clearInterval(timer);
  }, []);
}

/** Fires random calls at the configured rate while the traffic generator is on. */
export function useTrafficGenerator(): void {
  // In live mode the generator pauses while the hub is down, and resumes with it.
  const enabled = useOrbStore((s) => s.traffic.enabled && (s.mode === 'demo' || s.connection === 'connected'));
  const rate = useOrbStore((s) => s.traffic.rate);
  const fire = useFire();
  const fireRef = useRef(fire);

  useEffect(() => {
    fireRef.current = fire;
  }, [fire]);

  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout>;

    const schedule = () => {
      // Exponential gaps feel like real traffic: calm moments and small bursts.
      const gap = (-Math.log(1 - Math.random()) / rate) * 1_000;
      timer = setTimeout(() => {
        fireRef.current(randomRequestKind());
        schedule();
      }, Math.min(gap, 4_000));
    };

    schedule();
    return () => clearTimeout(timer);
  }, [enabled, rate]);
}

const KEY_TO_KIND = new Map<string, RequestKind>([
  ...METHODS.map((m) => [METHOD_INFO[m].key.toLowerCase(), m] as const),
  ['x', 'CHAOS'],
]);

/** Keyboard shortcuts: G/P/U/A/D fire a method, X chaos, T traffic, M mode. */
export function useKeyboardShortcuts(): void {
  const fire = useFire();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;

      const key = event.key.toLowerCase();
      const kind = KEY_TO_KIND.get(key);
      const store = useOrbStore.getState();

      if (kind) {
        fire(kind);
      } else if (key === 't') {
        store.setTraffic({ enabled: !store.traffic.enabled });
      } else if (key === 'm') {
        store.setMode(store.mode === 'live' ? 'demo' : 'live');
      } else {
        return;
      }
      event.preventDefault();
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fire]);
}
