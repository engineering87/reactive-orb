/** Base URL of the API. Empty means "same origin" (the Vite dev proxy in development). */
export const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');

/** Path of the WART SignalR hub. */
export const HUB_PATH = import.meta.env.VITE_HUB_PATH || '/ReactiveOrbHub';

export const HUB_URL = `${API_URL}${HUB_PATH}`;

/** Name of the monitored service, shown under the core. */
export const SERVICE_NAME = import.meta.env.VITE_SERVICE_NAME || 'resource-service';
