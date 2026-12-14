import type { CSSProperties } from 'react';
import { colorForMethod, isFailure } from '../lib/methods';
import { useOrbStore } from '../store/orbStore';

/** A large readout under the orb that flashes the latest call. */
export function LastEvent() {
  const event = useOrbStore((s) => s.events[0]);
  if (!event) return null;

  const failed = isFailure(event.status);

  return (
    <div
      key={event.id}
      className={`last-event${failed ? ' last-event--error' : ''}`}
      style={{ '--method-color': colorForMethod(event.method) } as CSSProperties}
      aria-hidden
    >
      <span className="last-event__method">{event.method}</span>
      <span className="last-event__path">{event.path}</span>
      <span className="last-event__status">{event.status || ''}</span>
    </div>
  );
}
