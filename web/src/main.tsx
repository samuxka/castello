import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import { resolveEntry, ADMIN_ORIGIN } from './lib/domains';

const entry = resolveEntry(window.location);
const isSuperAdminRoute = /^\/superadmin\/?$/.test(location.pathname);

if (entry.kind === 'redirect') {
  location.replace(entry.url);
} else if (isSuperAdminRoute) {
  location.replace(ADMIN_ORIGIN + '/');
} else if (entry.kind === 'landing') {
  void import('./pages/LandingPage').then(({ LandingPage }) => {
    ReactDOM.createRoot(document.getElementById('root')!).render(<LandingPage />);
  });
} else {
  void Promise.all([
    import('./App'),
    import('./pages/AccessGate'),
    import('./context/LanguageContext'),
    import('./lib/telemetry'),
  ]).then(([{ default: App }, { AccessGate }, { LanguageProvider }, { initPerformanceTelemetry }]) => {
    ReactDOM.createRoot(document.getElementById('root')!).render(
      <React.StrictMode>
        <LanguageProvider><AccessGate><App /></AccessGate></LanguageProvider>
      </React.StrictMode>
    );
    const schedule = (window as any).requestIdleCallback || ((cb: () => void) => setTimeout(cb, 0));
    schedule(() => initPerformanceTelemetry());
  });
}
