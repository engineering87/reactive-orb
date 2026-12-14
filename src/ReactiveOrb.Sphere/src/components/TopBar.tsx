import { FlaskConical, LoaderCircle, Radio, Wifi, WifiOff } from 'lucide-react';
import { useOrbStore, type ConnectionState, type Mode } from '../store/orbStore';

const CONNECTION_LABEL: Record<ConnectionState, string> = {
  connecting: 'Connecting…',
  connected: 'Live',
  reconnecting: 'Reconnecting…',
  offline: 'API offline',
  disabled: 'Simulated',
};

function ConnectionBadge() {
  const connection = useOrbStore((s) => s.connection);
  const error = useOrbStore((s) => s.connectionError);

  const Icon =
    connection === 'connected' ? Wifi
    : connection === 'offline' ? WifiOff
    : connection === 'disabled' ? FlaskConical
    : LoaderCircle;

  return (
    <div className={`badge badge--${connection}`} role="status" title={error ?? undefined}>
      <span className="badge__dot" aria-hidden />
      <Icon size={14} className={connection === 'connecting' || connection === 'reconnecting' ? 'spin' : undefined} aria-hidden />
      <span>{CONNECTION_LABEL[connection]}</span>
    </div>
  );
}

function ModeSwitch() {
  const mode = useOrbStore((s) => s.mode);
  const setMode = useOrbStore((s) => s.setMode);

  const option = (value: Mode, label: string, Icon: typeof Radio, hint: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={mode === value}
      className={`segmented__option${mode === value ? ' is-active' : ''}`}
      onClick={() => setMode(value)}
      title={hint}
    >
      <Icon size={14} aria-hidden />
      {label}
    </button>
  );

  return (
    <div className="segmented" role="radiogroup" aria-label="Event source">
      {option('live', 'Live API', Radio, 'React to the real API through the WART SignalR hub (M)')}
      {option('demo', 'Demo', FlaskConical, 'Simulate API traffic locally, no backend needed (M)')}
    </div>
  );
}

export function TopBar() {
  return (
    <header className="topbar">
      <div className="brand">
        <div className="brand__mark" aria-hidden />
        <div>
          <h1 className="brand__title">Reactive Orb</h1>
          <p className="brand__subtitle">Live microservice telemetry · WART + SignalR</p>
        </div>
      </div>
      <div className="topbar__actions">
        <ModeSwitch />
        <ConnectionBadge />
      </div>
    </header>
  );
}
