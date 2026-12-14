import { beforeEach, describe, expect, it } from 'vitest';
import { createDemoEvent } from '../lib/orbEvent';
import { simulateRequest } from '../lib/traffic';
import { currentRate, FEED_SIZE, TIMELINE_SECONDS, useOrbStore } from './orbStore';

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
    useOrbStore.getState().ingest(createDemoEvent('GET', '/', 200));
    useOrbStore.getState().tick();

    const { timeline } = useOrbStore.getState();
    expect(timeline).toHaveLength(TIMELINE_SECONDS);
    expect(timeline.at(-1)).toBe(0);
    expect(timeline.at(-2)).toBe(1);
  });

  it('stops the traffic generator when the mode changes', () => {
    useOrbStore.getState().setTraffic({ enabled: true, rate: 10 });
    useOrbStore.getState().setMode('demo');
    expect(useOrbStore.getState().traffic.enabled).toBe(false);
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
