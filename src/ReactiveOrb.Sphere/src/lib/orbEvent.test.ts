import { describe, expect, it } from 'vitest';
import { parseWartEvent } from './orbEvent';

const wartJson = JSON.stringify({
  EventId: '3f9b6f0e-2c1e-4d3c-9a57-0c2a6a3f6b21',
  UtcTimeStamp: '2026-12-09T09:15:30.123Z',
  HttpMethod: 'POST',
  HttpPath: '/api/resources',
  HttpStatusCode: 201,
  RemoteAddress: '203.0.113.10',
  JsonRequestPayload: '{"name":"Vega"}',
});

describe('parseWartEvent', () => {
  it('parses the JSON string WART sends on the hub', () => {
    expect(parseWartEvent(wartJson)).toEqual({
      id: '3f9b6f0e-2c1e-4d3c-9a57-0c2a6a3f6b21',
      method: 'POST',
      path: '/api/resources',
      status: 201,
      timestamp: Date.parse('2026-12-09T09:15:30.123Z'),
      remoteAddress: '203.0.113.10',
      source: 'live',
    });
  });

  it('accepts objects with camelCase properties', () => {
    const event = parseWartEvent({ httpMethod: 'delete', httpPath: '/api/resources/4', httpStatusCode: 204 }, () => 42);
    expect(event).toMatchObject({ method: 'DELETE', path: '/api/resources/4', status: 204, timestamp: 42 });
    expect(event?.id).toBeTruthy();
  });

  it('falls back to sensible defaults for missing fields', () => {
    expect(parseWartEvent({ HttpMethod: 'GET' }, () => 7)).toMatchObject({ path: '/', status: 0, timestamp: 7 });
  });

  it.each([['not json'], [null], [42], [[]], [{}], [{ HttpMethod: '' }]])('rejects unusable payload %j', (payload) => {
    expect(parseWartEvent(payload)).toBeNull();
  });
});
