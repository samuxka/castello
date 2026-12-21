import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
const isSuperAdminRoute = /^\/superadmin\/?$/.test(location.pathname);

if (isSuperAdminRoute) {
  location.replace('https://admin.erpcastle.com/');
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
