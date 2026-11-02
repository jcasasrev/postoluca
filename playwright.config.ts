import { defineConfig } from '@playwright/test';

// Puerto propio y modo mock forzado: las e2e nunca dependen del backend ni del .env.local del desarrollador.
export default defineConfig({
  testDir: 'e2e',
  use: { baseURL: 'http://localhost:5190' },
  webServer: {
    command: 'npm run dev -- --port 5190 --strictPort',
    url: 'http://localhost:5190',
    env: { VITE_API_MODE: 'mock' },
    reuseExistingServer: false
  }
});
