import { HubConnectionBuilder, LogLevel, type HubConnection, type IRetryPolicy } from '@microsoft/signalr';
import { API_URL, HUB_URL } from './config';

interface TokenResponse {
  accessToken: string;
  expiresAt: string;
}

let cachedToken: { value: string; expiresAt: number } | null = null;

/**
 * Gets a viewer token for the JWT-protected WART hub. The demo API hands them out on
 * /auth/token; in a real deployment this is where your identity provider plugs in.
 */
export async function getAccessToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt - Date.now() > 60_000) {
    return cachedToken.value;
  }

  const response = await fetch(`${API_URL}/auth/token`, { method: 'POST' });
  if (!response.ok) {
    throw new Error(`Token request failed with HTTP ${response.status}`);
  }

  const token = (await response.json()) as TokenResponse;
  cachedToken = { value: token.accessToken, expiresAt: Date.parse(token.expiresAt) || Date.now() + 5 * 60_000 };
  return token.accessToken;
}

/** Forgets the cached token, so the next connection attempt asks for a fresh one. */
export function invalidateToken(): void {
  cachedToken = null;
}

/** Retries forever, backing off from immediately up to every 10 seconds. */
const retryForever: IRetryPolicy = {
  nextRetryDelayInMilliseconds: ({ previousRetryCount }) => Math.min(10_000, previousRetryCount === 0 ? 0 : 1_000 * 2 ** Math.min(previousRetryCount, 4)),
};

export function createHubConnection(): HubConnection {
  return new HubConnectionBuilder()
    .withUrl(HUB_URL, { accessTokenFactory: getAccessToken })
    .withAutomaticReconnect(retryForever)
    .configureLogging(import.meta.env.DEV ? LogLevel.Warning : LogLevel.Error)
    .build();
}
