import { API_URL, OPENAPI_PATH } from './config';
import { isKnownMethod } from './methods';
import type { Endpoint } from './routes';

/** Set to `true` by the ReactiveOrb API on the operations WART broadcasts. */
export const WART_EXTENSION = 'x-wart';

type Operation = Record<string, unknown> | undefined;

/**
 * Reads the endpoints of a service from its OpenAPI document, in document order.
 * When some operations carry `x-wart: true`, only those are kept: the others are never
 * broadcast, so their ports would stay dark. Without the extension, every operation is kept.
 */
export function endpointsFromOpenApi(document: unknown): Endpoint[] {
  const paths = (document as { paths?: Record<string, Record<string, unknown>> } | null)?.paths;
  if (!paths || typeof paths !== 'object') return [];

  const all: (Endpoint & { wart: boolean })[] = [];
  for (const [route, item] of Object.entries(paths)) {
    if (!item || typeof item !== 'object') continue;
    for (const [key, value] of Object.entries(item)) {
      const method = key.toUpperCase();
      if (!isKnownMethod(method)) continue;
      all.push({ method, route, wart: (value as Operation)?.[WART_EXTENSION] === true });
    }
  }

  const marked = all.filter((e) => e.wart);
  return (marked.length > 0 ? marked : all).map(({ method, route }) => ({ method, route }));
}

/**
 * Fetches the service's OpenAPI document. Resolves to `null` when the service does not
 * publish one (ASP.NET Core maps it in Development only, by default).
 */
export async function fetchCatalog(signal?: AbortSignal): Promise<Endpoint[] | null> {
  const response = await fetch(`${API_URL}${OPENAPI_PATH}`, { signal });
  if (!response.ok) return null;
  const endpoints = endpointsFromOpenApi(await response.json());
  return endpoints.length > 0 ? endpoints : null;
}
