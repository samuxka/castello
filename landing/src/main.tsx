import { createRoot } from 'react-dom/client';
import { LandingPage } from './LandingPage';
import { appOrigin, resolveLegacyRedirect } from './links';

const redirect = resolveLegacyRedirect(window.location);

if (redirect) {
  window.location.replace(redirect);
} else {
  createRoot(document.getElementById('root')!).render(<LandingPage appUrl={appOrigin} />);
}
