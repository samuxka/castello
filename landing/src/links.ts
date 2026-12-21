export const APP_ORIGIN = 'https://app.erpcastle.com';
const ADMIN_ORIGIN = 'https://admin.erpcastle.com';

export function resolveLegacyRedirect(
  { pathname, search, hash }: Pick<Location, 'pathname' | 'search' | 'hash'>,
  appUrl = APP_ORIGIN,
): string | null {
  if (/^\/superadmin\/?$/.test(pathname)) return ADMIN_ORIGIN + '/';

  const params = new URLSearchParams(search);
  const authOrPortalLink = ['code', 'token_hash', 'error', 'error_description', 'obra', 'modo']
    .some((key) => params.has(key)) ||
    /(?:^#|&)(?:access_token|refresh_token|type|convite|error|error_description)=/.test(hash);

  return pathname !== '/' || authOrPortalLink ? appUrl + pathname + search + hash : null;
}

export const appOrigin = import.meta.env?.VITE_APP_ORIGIN || (import.meta.env?.DEV
  ? 'http://localhost:5173'
  : APP_ORIGIN);
