import { useEffect } from 'react';
import { fetchCatalog } from '../lib/catalog';
import { useOrbStore } from '../store/orbStore';

/**
 * Reads the endpoints of the live service from its OpenAPI document once the hub is
 * connected, so the ring shows the real service instead of a fixed list. A service that
 * publishes no document keeps the ports discovered from its traffic.
 */
export function useServiceCatalog(): void {
  const ready = useOrbStore((s) => s.mode === 'live' && s.connection === 'connected' && s.catalog === null);

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    fetchCatalog(controller.signal)
      .then((catalog) => {
        if (catalog) useOrbStore.getState().setCatalog(catalog);
      })
      .catch((error: unknown) => {
        if (import.meta.env.DEV && !controller.signal.aborted) console.warn('ReactiveOrb: no OpenAPI document', error);
      });
    return () => controller.abort();
  }, [ready]);
}
