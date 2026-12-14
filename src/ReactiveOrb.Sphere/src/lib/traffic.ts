import { API_URL } from './config';
import { METHODS, type Method } from './methods';
import { createDemoEvent, type OrbEvent } from './orbEvent';

/** What the control dock can fire: one of the HTTP methods, or a call with a random outcome. */
export type RequestKind = Method | 'CHAOS';

interface PlannedRequest {
  readonly method: Method;
  readonly path: string;
  readonly body?: unknown;
}

const NAMES = ['Aurora', 'Nebula', 'Quasar', 'Pulsar', 'Vega', 'Rigel', 'Lyra', 'Orion', 'Sirius', 'Nova', 'Halo', 'Zenith'];
const MOODS = ['calm', 'curious', 'excited', 'playful', 'dreamy'];

/** Ids the client believes exist, kept roughly in sync with the API responses. */
const knownIds = new Set<number>([1, 2, 3]);
let nextDemoId = 4;

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)] as T;
}

function randomKnownId(): number {
  // Now and then aim at a missing id, so 404s show up too.
  if (knownIds.size === 0 || Math.random() < 0.12) return 900 + Math.floor(Math.random() * 99);
  return pick([...knownIds]);
}

function resourceBody() {
  return { name: pick(NAMES), mood: pick(MOODS), energy: Math.floor(Math.random() * 101) };
}

function plan(kind: Exclude<RequestKind, 'CHAOS'>): PlannedRequest {
  switch (kind) {
    case 'GET':
      return Math.random() < 0.4 ? { method: 'GET', path: '/api/resources' } : { method: 'GET', path: `/api/resources/${randomKnownId()}` };
    case 'POST':
      return { method: 'POST', path: '/api/resources', body: resourceBody() };
    case 'PUT':
      return { method: 'PUT', path: `/api/resources/${randomKnownId()}`, body: resourceBody() };
    case 'PATCH':
      return { method: 'PATCH', path: `/api/resources/${randomKnownId()}`, body: { energy: Math.floor(Math.random() * 101) } };
    case 'DELETE':
      return { method: 'DELETE', path: `/api/resources/${randomKnownId()}` };
  }
}

function idFromPath(path: string): number | null {
  const match = /\/(\d+)$/.exec(path);
  return match ? Number(match[1]) : null;
}

/** Keeps {@link knownIds} in sync with what a call did. */
function track(request: PlannedRequest, status: number, createdId?: number): void {
  const id = idFromPath(request.path);
  if (request.method === 'POST' && createdId !== undefined) knownIds.add(createdId);
  if (id === null) return;
  if (request.method === 'DELETE' && status < 300) knownIds.delete(id);
  if (status === 404) knownIds.delete(id);
}

/**
 * Calls the real API. The orb does not react to the response: it reacts to the event
 * WART broadcasts on the hub, exactly as it would for a call made by anyone else.
 * Returns the HTTP status code.
 */
export async function sendLiveRequest(kind: RequestKind, signal?: AbortSignal): Promise<number> {
  const request: PlannedRequest = kind === 'CHAOS' ? { method: 'POST', path: '/api/resources/chaos' } : plan(kind);

  const response = await fetch(`${API_URL}${request.path}`, {
    method: request.method,
    headers: request.body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: request.body === undefined ? undefined : JSON.stringify(request.body),
    signal,
  });

  let createdId: number | undefined;
  if (request.method === 'POST' && response.status === 201) {
    const created = (await response.json().catch(() => null)) as { id?: number } | null;
    createdId = typeof created?.id === 'number' ? created.id : undefined;
  } else if (request.method === 'GET' && request.path === '/api/resources' && response.ok) {
    const list = (await response.json().catch(() => null)) as { id: number }[] | null;
    if (Array.isArray(list)) {
      knownIds.clear();
      list.forEach((r) => knownIds.add(r.id));
    }
  }

  track(request, response.status, createdId);
  return response.status;
}

const CHAOS_STATUSES = [200, 202, 400, 404, 409, 429, 500, 503] as const;

/** Simulates a call and its outcome, for the offline demo mode. */
export function simulateRequest(kind: RequestKind): OrbEvent {
  if (kind === 'CHAOS') {
    return createDemoEvent('POST', '/api/resources/chaos', pick(CHAOS_STATUSES));
  }

  const request = plan(kind);
  const id = idFromPath(request.path);
  const exists = id !== null && knownIds.has(id);
  let status: number;
  let createdId: number | undefined;

  switch (request.method) {
    case 'GET':
      status = id === null || exists ? 200 : 404;
      break;
    case 'POST':
      status = 201;
      createdId = nextDemoId++;
      break;
    case 'PUT':
    case 'PATCH':
      status = exists ? 200 : 404;
      break;
    case 'DELETE':
      status = exists ? 204 : 404;
      break;
  }

  track(request, status, createdId);
  return createDemoEvent(request.method, request.path, status);
}

/** A plausible mix of calls for the traffic generator: mostly reads, a few writes, rare chaos. */
export function randomRequestKind(): RequestKind {
  const roll = Math.random();
  if (roll < 0.42) return 'GET';
  if (roll < 0.62) return 'POST';
  if (roll < 0.74) return 'PATCH';
  if (roll < 0.85) return 'PUT';
  if (roll < 0.95) return 'DELETE';
  return 'CHAOS';
}

export const REQUEST_KINDS: readonly RequestKind[] = [...METHODS, 'CHAOS'];
