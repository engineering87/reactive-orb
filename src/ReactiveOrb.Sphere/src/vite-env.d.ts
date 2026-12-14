/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the API when it is not proxied by the dev server. Empty: same origin. */
  readonly VITE_API_URL?: string;
  /** Path of the WART SignalR hub. */
  readonly VITE_HUB_PATH?: string;
  /** Name shown under the core. */
  readonly VITE_SERVICE_NAME?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
