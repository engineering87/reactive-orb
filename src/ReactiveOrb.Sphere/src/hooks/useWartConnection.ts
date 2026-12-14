import { useEffect } from 'react';
import { createHubConnection, invalidateToken } from '../lib/hubConnection';
import { parseWartEvent } from '../lib/orbEvent';
import { useOrbStore } from '../store/orbStore';

const START_RETRY_MS = 4_000;

function describe(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

/**
 * Keeps a SignalR connection to the WART hub open while the app is in live mode,
 * and feeds every event it receives into the orb.
 */
export function useWartConnection(): void {
  const mode = useOrbStore((s) => s.mode);

  useEffect(() => {
    const { setConnection, ingest } = useOrbStore.getState();

    if (mode !== 'live') {
      setConnection('disabled');
      return;
    }

    const connection = createHubConnection();
    let disposed = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    connection.on('Send', (payload: unknown) => {
      // stop() is asynchronous: ignore what still arrives after switching to demo.
      if (disposed) return;
      const event = parseWartEvent(payload);
      if (event) ingest(event);
    });
    connection.onreconnecting((error) => setConnection('reconnecting', error ? describe(error) : null));
    connection.onreconnected(() => setConnection('connected'));
    connection.onclose((error) => {
      if (disposed) return;
      setConnection('offline', error ? describe(error) : 'Connection closed');
      invalidateToken();
      retryTimer = setTimeout(start, START_RETRY_MS);
    });

    // The automatic reconnect only covers connections that were established once:
    // the first start is retried here until the API comes up.
    async function start() {
      if (disposed) return;
      // While retrying, stay "offline" instead of flickering through "connecting" every few seconds.
      if (useOrbStore.getState().connection !== 'offline') setConnection('connecting');
      try {
        await connection.start();
        if (!disposed) setConnection('connected');
      } catch (error) {
        if (disposed) return;
        setConnection('offline', describe(error));
        // The API may have restarted with another key: do not retry with a rejected token.
        invalidateToken();
        retryTimer = setTimeout(start, START_RETRY_MS);
      }
    }

    // Deferred by a tick: React StrictMode mounts effects twice in development, and the
    // first connection would otherwise be torn down in the middle of its negotiation.
    retryTimer = setTimeout(start, 0);

    return () => {
      disposed = true;
      clearTimeout(retryTimer);
      void connection.stop();
    };
  }, [mode]);
}
