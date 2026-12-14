import { describe, expect, it } from 'vitest';
import { createDemoEvent } from './orbEvent';
import { endpointsFromOpenApi } from './catalog';
import { createPort, DEMO_ENDPOINTS, findPort, MAX_PORTS, normalizeRoute, OTHER_PORT_KEY, portKey, portsFor, shortRoute } from './routes';
import { mergePorts, recordCall, routeCall } from '../store/orbStore';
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
    const ports = recordCall(portsFor(DEMO_ENDPOINTS), createDemoEvent('GET', '/api/resources/5', 404, 1000));
    const port = ports.find((p) => p.key === 'GET /api/resources/{id}');
    expect(port).toMatchObject({ count: 1, lastStatus: 404, lastAt: 1000 });
  });

  it('adds new endpoints, then falls back to a generic port', () => {
    let ports = portsFor(DEMO_ENDPOINTS);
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

describe('findPort', () => {
  const ports = portsFor([
    { method: 'GET', route: '/api/orders/{orderId}' },
    { method: 'GET', route: '/api/orders/latest' },
    { method: 'GET', route: '/users/{userName}/repos' },
    { method: 'POST', route: '/api/orders' },
  ]);
  const keyOf = (method: string, path: string) => ports[findPort(ports, method, path)]?.key;

  it('matches concrete paths to declared templates, whatever the parameter', () => {
    expect(keyOf('GET', '/api/orders/42')).toBe('GET /api/orders/{orderId}');
    expect(keyOf('get', '/users/alice/repos')).toBe('GET /users/{userName}/repos');
  });

  it('prefers the most literal template', () => {
    expect(keyOf('GET', '/api/orders/latest')).toBe('GET /api/orders/latest');
  });

  it('ignores query strings, trailing slashes and case, but not the method', () => {
    expect(keyOf('POST', '/API/Orders/?dryRun=true')).toBe('POST /api/orders');
    expect(findPort(ports, 'DELETE', '/api/orders/42')).toBe(-1);
    expect(findPort(ports, 'GET', '/api/orders/42/items')).toBe(-1);
  });
});

describe('routeCall', () => {
  it('counts a call on the declared endpoint, and returns its key', () => {
    const declared = portsFor([{ method: 'GET', route: '/users/{userName}' }]);
    const { ports, key } = routeCall(declared, createDemoEvent('GET', '/users/alice', 200, 5));
    expect(key).toBe('GET /users/{userName}');
    expect(ports).toHaveLength(1);
    expect(ports[0]).toMatchObject({ count: 1, lastStatus: 200, lastAt: 5 });
  });

  it('adds a port for an endpoint nobody declared', () => {
    const { ports, key } = routeCall([], createDemoEvent('DELETE', '/api/carts/9', 204));
    expect(key).toBe('DELETE /api/carts/{id}');
    expect(ports).toHaveLength(1);
  });
});

describe('endpointsFromOpenApi', () => {
  const document = {
    openapi: '3.1.1',
    paths: {
      '/health': { get: {} },
      '/api/items': { summary: 'not an operation', parameters: [], get: { 'x-wart': true }, post: { 'x-wart': true } },
      '/api/items/{itemId}': { delete: { 'x-wart': true }, head: { 'x-wart': true } },
    },
  };

  it('keeps only the operations marked as broadcast by WART', () => {
    expect(endpointsFromOpenApi(document)).toEqual([
      { method: 'GET', route: '/api/items' },
      { method: 'POST', route: '/api/items' },
      { method: 'DELETE', route: '/api/items/{itemId}' },
    ]);
  });

  it('keeps every operation when none is marked', () => {
    const plain = { paths: { '/health': { get: {} }, '/api/items': { post: {} } } };
    expect(endpointsFromOpenApi(plain)).toEqual([
      { method: 'GET', route: '/health' },
      { method: 'POST', route: '/api/items' },
    ]);
  });

  it('survives documents that are not OpenAPI', () => {
    expect(endpointsFromOpenApi(null)).toEqual([]);
    expect(endpointsFromOpenApi({ paths: 'nope' })).toEqual([]);
  });
});

describe('mergePorts', () => {
  it('lays out the catalog, keeping counts and the ports discovered from traffic', () => {
    const seen = [{ ...createPort('GET', '/api/items'), count: 3 }, { ...createPort('GET', '/legacy'), count: 1 }];
    const merged = mergePorts(portsFor([{ method: 'POST', route: '/api/items' }, { method: 'GET', route: '/api/items' }]), seen);
    expect(merged.map((p) => [p.key, p.count])).toEqual([
      ['POST /api/items', 0],
      ['GET /api/items', 3],
      ['GET /legacy', 1],
    ]);
  });

  it('never lays out more ports than the ring holds', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ method: 'GET', route: `/r${i}` }));
    expect(portsFor(many)).toHaveLength(MAX_PORTS - 1);
  });
});
