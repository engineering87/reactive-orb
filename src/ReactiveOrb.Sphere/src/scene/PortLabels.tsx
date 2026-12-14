import { useEffect, useRef, type CSSProperties } from 'react';
import { useFrame } from '@react-three/fiber';
import { Vector3, type Group } from 'three';
import { SERVICE_NAME } from '../lib/config';
import { colorForMethod, statusClass } from '../lib/methods';
import { shortRoute } from '../lib/routes';
import { useOrbStore } from '../store/orbStore';
import { anchors, SERVICE_ANCHOR } from './labelAnchors';
import { CORE_RADIUS, PORT_RADIUS, placePort } from './layout';

const LABEL_OFFSET = 0.22;
const point = new Vector3();

function labelSide(angle: number): 'top' | 'bottom' | 'left' | 'right' {
  const cos = Math.cos(angle);
  if (Math.abs(cos) < 0.3) return Math.sin(angle) > 0 ? 'top' : 'bottom';
  return cos > 0 ? 'right' : 'left';
}

/**
 * Lives inside the canvas, in the same group as the ports: projects where each label
 * belongs onto the screen, every frame.
 */
export function LabelProjector() {
  const ref = useRef<Group>(null);

  useFrame(({ camera, size }) => {
    const group = ref.current;
    if (!group) return;
    const { ports } = useOrbStore.getState();

    const project = (key: string, x: number, y: number) => {
      point.set(x, y, 0).applyMatrix4(group.matrixWorld).project(camera);
      const anchor = anchors.get(key) ?? { x: 0, y: 0 };
      anchor.x = ((point.x + 1) / 2) * size.width;
      anchor.y = ((1 - point.y) / 2) * size.height;
      anchors.set(key, anchor);
    };

    ports.forEach((port, i) => {
      const { angle } = placePort(i, ports.length);
      const r = PORT_RADIUS + LABEL_OFFSET;
      project(port.key, Math.cos(angle) * r, Math.sin(angle) * r);
    });
    project(SERVICE_ANCHOR, 0, -CORE_RADIUS * 0.66);
  });

  return <group ref={ref} />;
}

/** Moves the labels onto their anchors at display rate. */
function useAnchoredElements() {
  const elements = useRef(new Map<string, HTMLElement>());

  useEffect(() => {
    let frame = 0;
    const tick = () => {
      for (const [key, element] of elements.current) {
        const anchor = anchors.get(key);
        if (anchor) element.style.transform = `translate3d(${anchor.x.toFixed(1)}px, ${anchor.y.toFixed(1)}px, 0)`;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (key: string) => (element: HTMLElement | null) => {
    if (element) elements.current.set(key, element);
    else elements.current.delete(key);
  };
}

/**
 * The names of the endpoints next to their ports (with call counts and the last status),
 * and the service name on the core. Plain DOM above the canvas.
 */
export function SceneLabels() {
  const ports = useOrbStore((s) => s.ports);
  const connection = useOrbStore((s) => s.connection);
  const mode = useOrbStore((s) => s.mode);
  const anchorRef = useAnchoredElements();
  const state = mode === 'demo' ? 'simulated' : connection === 'connected' ? 'online' : connection;

  return (
    <div className="scene-labels" aria-hidden>
      {ports.map((port, i) => (
        <div key={port.key} ref={anchorRef(port.key)} className="scene-labels__anchor">
          <div
            className={`port-label port-label--${labelSide(placePort(i, ports.length).angle)}${port.lastAt ? ' is-used' : ''}`}
            style={{ '--method-color': colorForMethod(port.method) } as CSSProperties}
          >
            <span className="port-label__route">{shortRoute(port.route)}</span>
            <span className="port-label__meta">
              <span className="port-label__method">{port.method}</span>
              <span className="port-label__count">{port.count}</span>
              {port.lastStatus > 0 && (
                <span key={port.lastAt} className={`port-label__status status--${statusClass(port.lastStatus)}`}>
                  {port.lastStatus}
                </span>
              )}
            </span>
          </div>
        </div>
      ))}
      <div ref={anchorRef(SERVICE_ANCHOR)} className="scene-labels__anchor">
        <div className={`service-label service-label--${state}`}>
          <span className="service-label__name">{SERVICE_NAME}</span>
          <span className="service-label__state">{state}</span>
        </div>
      </div>
    </div>
  );
}
