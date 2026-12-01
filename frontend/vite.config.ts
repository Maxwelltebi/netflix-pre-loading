import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the backend runs on :8000; the dev server forwards /ws to it.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/ws': {
        target: 'ws://localhost:8000',
        ws: true,
        // The simulation uses no cookies. Browsers often hold many cookies for localhost from other
        // projects, and forwarding them can exceed the backend's header limit (HTTP 431).
        configure: (proxy) => {
          proxy.on('proxyReqWs', (proxyReq) => proxyReq.removeHeader('cookie'));
        },
      },
    },
  },
});
