/** A call to the API, as the orb sees it. */
export interface OrbEvent {
  readonly id: string;
  readonly method: string;
  readonly path: string;
  readonly status: number;
  /** Epoch milliseconds. */
  readonly timestamp: number;
  readonly remoteAddress?: string;
  /** Where the event came from: the live WART hub or the local simulator. */
  readonly source: 'live' | 'demo';
}

let fallbackId = 0;

function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  fallbackId += 1;
  return `evt-${Date.now()}-${fallbackId}`;
}

function readString(record: Record<string, unknown>, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.length > 0) return value;
  }
  return undefined;
}

function readNumber(record: Record<string, unknown>, ...keys: string[]): number | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
  }
  return undefined;
}

/**
 * Turns the payload WART pushes on the hub's `Send` method into an {@link OrbEvent}.
 * WART sends the event serialised as a JSON string (PascalCase properties), but plain
 * objects and camelCase properties are accepted too. Returns `null` for anything unusable.
 */
export function parseWartEvent(payload: unknown, now: () => number = Date.now): OrbEvent | null {
  let data: unknown = payload;

  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch {
      return null;
    }
  }

  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    return null;
  }

  const record = data as Record<string, unknown>;
  const method = readString(record, 'HttpMethod', 'httpMethod')?.toUpperCase();
  if (!method) return null;

  const timestamp = Date.parse(readString(record, 'UtcTimeStamp', 'utcTimeStamp') ?? '');

  return {
    id: readString(record, 'EventId', 'eventId') ?? newId(),
    method,
    path: readString(record, 'HttpPath', 'httpPath') ?? '/',
    status: readNumber(record, 'HttpStatusCode', 'httpStatusCode') ?? 0,
    timestamp: Number.isNaN(timestamp) ? now() : timestamp,
    remoteAddress: readString(record, 'RemoteAddress', 'remoteAddress'),
    source: 'live',
  };
}

export function createDemoEvent(method: string, path: string, status: number, now: number = Date.now()): OrbEvent {
  return { id: newId(), method, path, status, timestamp: now, source: 'demo' };
}
