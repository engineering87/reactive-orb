import { describe, expect, it } from 'vitest';
import { CALL_TIMING, createDynamics, decay, excite, MAX_CALLS, MAX_ENERGY, responseColor } from './dynamics';
import { createDemoEvent } from './orbEvent';

describe('core dynamics', () => {
  it('starts a call trace on the right port and gains load', () => {
    const d = createDynamics();
    excite(d, createDemoEvent('POST', '/api/resources', 201));

    expect(d.energy).toBeGreaterThan(0);
    expect(d.weights.POST).toBeGreaterThan(0);
    expect(d.weights.GET).toBe(0);
    expect(d.glitch).toBe(0);
    expect(d.calls).toHaveLength(1);
    expect(d.calls[0]).toMatchObject({ port: 'POST /api/resources', failed: false, responseColor: responseColor(201) });
  });

  it('maps concrete paths onto their endpoint', () => {
    const d = createDynamics();
    excite(d, createDemoEvent('DELETE', '/api/resources/42', 204));
    expect(d.calls[0]?.port).toBe('DELETE /api/resources/{id}');
  });

  it('flickers on failures, more on server errors', () => {
    const client = createDynamics();
    const server = createDynamics();
    excite(client, createDemoEvent('GET', '/api/resources/9', 404));
    excite(server, createDemoEvent('POST', '/api/resources/chaos', 503));

    expect(client.glitch).toBeGreaterThan(0);
    expect(server.glitch).toBeGreaterThan(client.glitch);
    expect(server.calls[0]?.failed).toBe(true);
    expect(server.calls[0]?.responseColor).toBe('#ef4444');
  });

  it('stays bounded under a flood of calls', () => {
    const d = createDynamics();
    for (let i = 0; i < 500; i++) excite(d, createDemoEvent('DELETE', '/api/resources/1', 500));

    expect(d.energy).toBeLessThanOrEqual(MAX_ENERGY);
    expect(d.weights.DELETE).toBeLessThanOrEqual(1);
    expect(d.glitch).toBeLessThanOrEqual(1);
    expect(d.calls.length).toBeLessThanOrEqual(MAX_CALLS);
  });

  it('calms down over time and drops finished calls', () => {
    const d = createDynamics();
    excite(d, createDemoEvent('PUT', '/api/resources/1', 200));
    const energy = d.energy;

    for (let t = 0; t < CALL_TIMING.lifetime + 0.5; t += 0.05) decay(d, 0.05);

    expect(d.energy).toBeLessThan(energy);
    expect(d.weights.PUT).toBeLessThan(1);
    expect(d.calls).toHaveLength(0);
  });
});
