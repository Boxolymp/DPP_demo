import { defineConfig, type ProxyOptions } from 'vite';
import react from '@vitejs/plugin-react';
import { dashboardProxy } from './dashboard-proxy.js';

/**
 * Quellsysteme → PDM → Direkt-Import: genau die freigegebene CONTACT-REST-Schnittstelle (GET/POST) wird vom
 * eigenen Origin an CONTACT (127.0.0.1:8080) durchgereicht; alle anderen Pfade nicht. Präfix und Pfad müssen
 * zu `src/lib/contact/cdbRest.ts` passen. Same-Origin: kein CORS, das CONTACT-Login-Cookie (Host 127.0.0.1) gilt.
 */
const contactRest: Record<string, ProxyOptions> = {
  '^/contact-rest/internal/uisupport/form/operation/class/CDB_ShowObject/cust_batteryinstance(\\?.*)?$': {
    target: 'http://127.0.0.1:8080',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/contact-rest/, ''),
  },
};

/**
 * Host 127.0.0.1, damit Demo und Dashboard-Proxy (127.0.0.1:8081) dieselbe Site sind: Sonst sendet der
 * Browser im eingebetteten Dashboard das Login-Cookie nicht mit.
 */
export default defineConfig({
  plugins: [react(), dashboardProxy()],
  server: { host: '127.0.0.1', proxy: contactRest },
  preview: { host: '127.0.0.1', proxy: contactRest },
});
