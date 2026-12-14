import { Pause, Play } from 'lucide-react';
import type { CSSProperties } from 'react';
import { useFire } from '../hooks/useFire';
import { METHOD_INFO, METHODS, ERROR_COLOR } from '../lib/methods';
import { useOrbStore } from '../store/orbStore';
import { REQUEST_ICONS } from './icons';

export function ControlDock() {
  const fire = useFire();
  const traffic = useOrbStore((s) => s.traffic);
  const setTraffic = useOrbStore((s) => s.setTraffic);
  const mode = useOrbStore((s) => s.mode);
  const connection = useOrbStore((s) => s.connection);
  const disabled = mode === 'live' && connection !== 'connected';
  const ChaosIcon = REQUEST_ICONS.CHAOS;

  return (
    <div className="dock" role="toolbar" aria-label="Send API calls">
      <div className="dock__group">
        {METHODS.map((method) => {
          const info = METHOD_INFO[method];
          const Icon = REQUEST_ICONS[method];
          return (
            <button
              key={method}
              type="button"
              className="fire-button"
              style={{ '--method-color': info.color } as CSSProperties}
              onClick={() => fire(method)}
              disabled={disabled}
              title={`Send a ${method} call: ${info.effect.toLowerCase()} (${info.key})`}
            >
              <Icon size={16} aria-hidden />
              <span className="fire-button__label">{method}</span>
              <kbd>{info.key}</kbd>
            </button>
          );
        })}
        <button
          type="button"
          className="fire-button fire-button--chaos"
          style={{ '--method-color': ERROR_COLOR } as CSSProperties}
          onClick={() => fire('CHAOS')}
          disabled={disabled}
          title="Call an endpoint that answers with a random status code, often an error (X)"
        >
          <ChaosIcon size={16} aria-hidden />
          <span className="fire-button__label">Chaos</span>
          <kbd>X</kbd>
        </button>
      </div>

      <div className="dock__divider" aria-hidden />

      <div className="dock__group dock__traffic">
        <button
          type="button"
          className={`toggle${traffic.enabled ? ' is-on' : ''}`}
          aria-pressed={traffic.enabled}
          onClick={() => setTraffic({ enabled: !traffic.enabled })}
          disabled={disabled}
          title="Generate random traffic (T)"
        >
          {traffic.enabled ? <Pause size={15} aria-hidden /> : <Play size={15} aria-hidden />}
          <span>Traffic</span>
          <kbd>T</kbd>
        </button>
        <label className="rate">
          <span className="rate__value">{traffic.rate}/s</span>
          <input
            type="range"
            min={1}
            max={25}
            step={1}
            value={traffic.rate}
            onChange={(e) => setTraffic({ rate: Number(e.target.value) })}
            aria-label="Calls per second"
          />
        </label>
      </div>
    </div>
  );
}
