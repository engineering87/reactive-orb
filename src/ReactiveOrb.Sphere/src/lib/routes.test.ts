import { describe, expect, it } from 'vitest';
import { createDemoEvent } from './orbEvent';
import { initialPorts, MAX_PORTS, normalizeRoute, OTHER_PORT_KEY, portKey, shortRoute } from './routes';
import { recordCall } from '../store/orbStore';
import { placePort, PORT_RADIUS } from '../scene/layout';

describe('routes', () => {
  it.each([
    ['/api/resources/42', '/api/resources/{id}'],
    ['/api/resources/42?expand=true', '/api/resources/{id}'],
    ['/API/Resources/', '/api/resources'],
    ['/orders/3f9b6f0e-2c1e-4d3c-9a57-0c2a6a3f6b21/items/7', '/orders/{id}/items/{id}'],
    ['/', '/'],
  ])('normalises %s to %s', (path, route) => {
    expect(normalizeRoute(path)).toBe(route);
  });

  it('builds port keys and short labels', () => {
    expect(portKey('get', '/api/resources/1')).toBe('GET /api/resources/{id}');
    expect(shortRoute('/api/resources/{id}')).toBe('/resources/{id}');
    expect(shortRoute('/health')).toBe('/health');
  });
});

describe('recordCall', () => {
  it('counts calls on the matching port', () => {
    const ports = recordCall(initialPorts(), createDemoEvent('GET', '/api/resources/5', 404, 1000));
    const port = ports.find((p) => p.key === 'GET /api/resources/{id}');
    expect(port).toMatchObject({ count: 1, lastStatus: 404, lastAt: 1000 });
  });

  it('adds new endpoints, then falls back to a generic port', () => {
    let ports = initialPorts();
    for (let i = 0; i < MAX_PORTS + 5; i++) {
      ports = recordCall(ports, createDemoEvent('GET', `/api/extra-${i}`, 200));
    }
    expect(ports).toHaveLength(MAX_PORTS);
    expect(ports.at(-1)?.key).toBe(OTHER_PORT_KEY);
    expect(ports.at(-1)?.count).toBeGreaterThan(1);

    // Endpoints that already have a port keep counting on it after the overflow.
    const before = ports.find((p) => p.key === portKey('GET', '/api/resources'))?.count ?? 0;
    ports = recordCall(ports, createDemoEvent('GET', '/api/resources', 200));
    expect(ports.find((p) => p.key === portKey('GET', '/api/resources'))?.count).toBe(before + 1);
  });
});

describe('placePort', () => {
  it('starts at the top and goes clockwise on the port ring', () => {
    const top = placePort(0, 4);
    const right = placePort(1, 4);
    expect(top.x).toBeCloseTo(0);
    expect(top.y).toBeCloseTo(PORT_RADIUS);
    expect(right.x).toBeCloseTo(PORT_RADIUS);
    expect(right.y).toBeCloseTo(0);
  });
});
