import { defineConfig } from 'vitest/config';
import { loadEnv, type ProxyOptions } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Impresión compartida: cualquier equipo (tablet, celular, PC) imprime en `/print-service/...` del mismo sitio
 * y este servidor lo reenvía al print-service de la PC con la impresora. Así no hay contenido mixto (https → http)
 * ni CORS, aunque el POS se abra por ngrok. PRINT_SERVICE_TARGET no lleva prefijo VITE_: no llega al navegador.
 */
function printProxy(target: string): Record<string, ProxyOptions> {
  return {
    '/print-service': {
      target,
      changeOrigin: true,
      rewrite: (path) => path.replace(/^\/print-service/, '') || '/',
      // El origen de la página (URL de ngrok, IP de la LAN) cambia; el servicio valida con X-Print-Token.
      configure: (proxy) => { proxy.on('proxyReq', (req) => req.removeHeader('origin')); }
    }
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const proxy = printProxy(env.PRINT_SERVICE_TARGET || 'http://127.0.0.1:4888');
  return {
    plugins: [react()],
    test: { environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}'], setupFiles: ['src/test-setup.ts'], env: { VITE_PRINT_MODE: 'mock', VITE_VENDER_SIN_EXISTENCIA: 'false' } },
    server: {
      allowedHosts: ['.ngrok-free.app'], // el punto inicial permite todos los subdominios
      proxy
    },
    preview: { allowedHosts: ['.ngrok-free.app'], proxy }
  };
});
