/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // Where the ASP.NET Core API runs during development. The dev server proxies to it,
  // so the browser talks to a single origin and needs neither CORS nor a trusted certificate.
  const apiTarget = env.REACTIVE_ORB_API || 'http://localhost:5031';
  const hubPath = env.VITE_HUB_PATH || '/ReactiveOrbHub';
  const openApiPath = env.VITE_OPENAPI_PATH || '/openapi/v1.json';

  return {
    plugins: [react()],
    server: {
      port: 50893,
      proxy: {
        '/api': { target: apiTarget, changeOrigin: true },
        '/auth': { target: apiTarget, changeOrigin: true },
        '/health': { target: apiTarget, changeOrigin: true },
        [openApiPath]: { target: apiTarget, changeOrigin: true },
        [hubPath]: { target: apiTarget, changeOrigin: true, ws: true },
      },
    },
    build: {
      chunkSizeWarningLimit: 1600,
      rolldownOptions: {
        output: {
          advancedChunks: {
            groups: [
              { name: 'three', test: /node_modules[\\/](three|postprocessing|@react-three)/ },
              { name: 'signalr', test: /node_modules[\\/]@microsoft[\\/]signalr/ },
            ],
          },
        },
      },
    },
    test: {
      environment: 'node',
      include: ['src/**/*.test.ts'],
    },
  };
});
