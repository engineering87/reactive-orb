import { beforeEach, describe, expect, it } from 'vitest';
import { orbDynamics } from '../lib/dynamics';
import { createDemoEvent } from '../lib/orbEvent';
import { simulateRequest } from '../lib/traffic';
import { advanceTimeline, currentRate, FEED_SIZE, TIMELINE_SECONDS, useOrbStore } from './orbStore';

describe('orb store', () => {
  beforeEach(() => useOrbStore.getState().reset());

  it('counts calls by method, failures and the current second', () => {
    const { ingest } = useOrbStore.getState();
    ingest(createDemoEvent('GET', '/api/resources', 200));
    ingest(createDemoEvent('GET', '/api/resources/9', 404));
    ingest(createDemoEvent('OPTIONS', '/api/resources', 204));

    const state = useOrbStore.getState();
    expect(state.total).toBe(3);
    expect(state.counts.GET).toBe(2);
    expect(state.counts.OTHER).toBe(1);
    expect(state.failures).toBe(1);
    expect(state.timeline.at(-1)).toBe(3);
    expect(state.events[0]?.method).toBe('OPTIONS');
  });

  it('keeps the feed bounded', () => {
    for (let i = 0; i < FEED_SIZE + 10; i++) useOrbStore.getState().ingest(createDemoEvent('POST', '/api/resources', 201));
    expect(useOrbStore.getState().events).toHaveLength(FEED_SIZE);
  });

  it('shifts the timeline every second', () => {
    const start = useOrbStore.getState().timelineStart;
    useOrbStore.getState().ingest(createDemoEvent('GET', '/', 200), start + 100);
    useOrbStore.getState().tick(start + 1_000);

    const { timeline } = useOrbStore.getState();
    expect(timeline).toHaveLength(TIMELINE_SECONDS);
    expect(timeline.at(-1)).toBe(0);
    expect(timeline.at(-2)).toBe(1);
  });

  it('keeps counting correctly after a long pause of the timers', () => {
    const start = useOrbStore.getState().timelineStart;
    useOrbStore.getState().ingest(createDemoEvent('GET', '/', 200), start);
    // A background tab: no tick for 30 seconds, then a call arrives.
    useOrbStore.getState().ingest(createDemoEvent('GET', '/', 200), start + 30_500);

    const { timeline } = useOrbStore.getState();
    expect(timeline.at(-1)).toBe(1);
    expect(timeline.at(-31)).toBe(1);
    expect(timeline.reduce((a, b) => a + b, 0)).toBe(2);
  });

  it('starts from a clean slate when the source changes, and only then', () => {
    const store = useOrbStore.getState();
    store.setMode('live');
    store.ingest(createDemoEvent('GET', '/api/resources', 200));
    store.setTraffic({ enabled: true, rate: 10 });

    useOrbStore.getState().setMode('live');
    expect(useOrbStore.getState().traffic.enabled).toBe(true);
    expect(useOrbStore.getState().total).toBe(1);

    useOrbStore.getState().setMode('demo');
    const state = useOrbStore.getState();
    expect(state.traffic).toEqual({ enabled: false, rate: 10 });
    expect(state.total).toBe(0);
    expect(state.events).toHaveLength(0);
    expect(orbDynamics.calls).toHaveLength(0);
  });

  it('draws the endpoints of the live service once its catalog is known', () => {
    useOrbStore.getState().setMode('live');
    useOrbStore.getState().ingest(createDemoEvent('GET', '/api/things/7', 200));
    useOrbStore.getState().setCatalog([
      { method: 'POST', route: '/api/things' },
      { method: 'GET', route: '/api/things/{thingId}' },
    ]);

    // The call already counted on a guessed template stays, next to the declared one.
    expect(useOrbStore.getState().ports.map((p) => p.key)).toEqual([
      'POST /api/things',
      'GET /api/things/{thingId}',
      'GET /api/things/{id}',
    ]);

    // After a reset only the declared endpoints remain, and calls land on them.
    useOrbStore.getState().reset();
    useOrbStore.getState().ingest(createDemoEvent('GET', '/api/things/8', 200));
    const ports = useOrbStore.getState().ports;
    expect(ports.map((p) => [p.key, p.count])).toEqual([
      ['POST /api/things', 0],
      ['GET /api/things/{thingId}', 1],
    ]);
    expect(orbDynamics.calls.at(-1)?.port).toBe('GET /api/things/{thingId}');
  });

  it('drops the calls in flight on reset', () => {
    useOrbStore.getState().ingest(createDemoEvent('POST', '/api/resources', 201));
    expect(orbDynamics.calls.length).toBeGreaterThan(0);

    useOrbStore.getState().reset();
    expect(orbDynamics.calls).toHaveLength(0);
    expect(orbDynamics.energy).toBe(0);
  });
});

describe('advanceTimeline', () => {
  it('shifts by whole seconds and clears everything after a full minute', () => {
    const timeline = [1, 2, 3, 4];
    expect(advanceTimeline(timeline, 0, 999)).toEqual({ timeline: [1, 2, 3, 4], timelineStart: 0 });
    expect(advanceTimeline(timeline, 0, 2_500)).toEqual({ timeline: [3, 4, 0, 0], timelineStart: 2_000 });
    expect(advanceTimeline(timeline, 0, 60_000).timeline).toEqual([0, 0, 0, 0]);
  });
});

describe('currentRate', () => {
  it('averages the last complete seconds', () => {
    expect(currentRate([0, 0, 2, 4, 6, 8, 10, 99])).toBe(6);
    expect(currentRate([])).toBe(0);
  });
});

describe('simulateRequest', () => {
  it('produces plausible events for every kind of call', () => {
    expect(simulateRequest('POST')).toMatchObject({ method: 'POST', status: 201, source: 'demo' });
    for (const kind of ['GET', 'PUT', 'PATCH', 'DELETE'] as const) {
      const event = simulateRequest(kind);
      expect(event.method).toBe(kind);
      expect([200, 204, 404]).toContain(event.status);
    }
    expect(simulateRequest('CHAOS').path).toBe('/api/resources/chaos');
  });
});
