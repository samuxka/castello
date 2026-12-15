import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { AccessGate } from './pages/AccessGate';
import './index.css';
import { LanguageProvider } from './context/LanguageContext';
import { initPerformanceTelemetry } from './lib/telemetry';

const isSuperAdminRoute = /^\/superadmin\/?$/.test(location.pathname);

if (isSuperAdminRoute) {
  location.replace('https://admin.erpcastle.com/');
} else {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <LanguageProvider><AccessGate><App /></AccessGate></LanguageProvider>
    </React.StrictMode>
  );
}

// Inicializa telemetria de Web Vitals e requisições >500ms fora do caminho crítico de renderização
if (typeof window !== 'undefined') {
  const schedule = (window as any).requestIdleCallback || ((cb: () => void) => setTimeout(cb, 0));
  schedule(() => initPerformanceTelemetry());
}

