import { FlaskConical, Radio, WifiOff } from 'lucide-react';
import type { CSSProperties } from 'react';
import { colorForMethod, statusClass } from '../lib/methods';
import { useOrbStore } from '../store/orbStore';

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });

function OfflineNotice() {
  const setMode = useOrbStore((s) => s.setMode);
  const error = useOrbStore((s) => s.connectionError);

  return (
    <div className="notice">
      <WifiOff size={20} aria-hidden />
      <div>
        <p className="notice__title">The API is not reachable</p>
        <p className="notice__text">
          Start it with <code>dotnet run --project src/ReactiveOrb</code>: the orb connects by itself. Or explore it offline.
        </p>
        {error && <p className="notice__detail">{error}</p>}
        <button type="button" className="button button--ghost" onClick={() => setMode('demo')}>
          <FlaskConical size={14} aria-hidden /> Switch to demo mode
        </button>
      </div>
    </div>
  );
}

export function EventFeed() {
  const events = useOrbStore((s) => s.events);
  const connection = useOrbStore((s) => s.connection);
  const mode = useOrbStore((s) => s.mode);

  return (
    <section className="panel feed" aria-label="Live event feed">
      <div className="panel__header">
        <h2 className="panel__title">
          <Radio size={15} aria-hidden /> Event stream
        </h2>
        <span className="panel__meta">{mode === 'live' ? 'WART · SignalR' : 'Simulated'}</span>
      </div>

      {mode === 'live' && connection === 'offline' && events.length === 0 ? (
        <OfflineNotice />
      ) : events.length === 0 ? (
        <p className="feed__empty">
          Waiting for API calls…
          <br />
          Fire one from the dock below, press <kbd>G</kbd>, or call the API from anywhere.
        </p>
      ) : (
        <ol className="feed__list">
          {events.map((event) => {
            const cls = statusClass(event.status);
            return (
              <li key={event.id} className="feed__item" style={{ '--method-color': colorForMethod(event.method) } as CSSProperties}>
                <span className="method-tag">{event.method}</span>
                <span className="feed__path" title={event.path}>
                  {event.path.replace(/^\/api(?=\/)/, '')}
                </span>
                <span className={`status status--${cls}`}>{event.status || '—'}</span>
                <time className="feed__time" dateTime={new Date(event.timestamp).toISOString()}>
                  {timeFormat.format(event.timestamp)}
                </time>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
