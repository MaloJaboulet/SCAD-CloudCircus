import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// In dev, /api/* is proxied to the Google API Gateway and the key is added
// from .env.local (never shipped to the browser). In production the nginx
// container does the same job, with the key coming from Secret Manager.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react()],
    server: {
      proxy: env.GATEWAY_URL
        ? {
            '/api': {
              target: env.GATEWAY_URL,
              changeOrigin: true,
              secure: true,
              rewrite: (p) => p.replace(/^\/api/, ''),
              headers: env.API_KEY ? { 'X-API-Key': env.API_KEY } : {},
            },
          }
        : {},
    },
  };
});
