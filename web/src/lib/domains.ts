export const SITE_ORIGIN = 'https://erpcastle.com';
export const APP_ORIGIN = 'https://app.erpcastle.com';
export const ADMIN_ORIGIN = 'https://admin.erpcastle.com';

export function resolveEntry(location: Pick<Location, 'hostname' | 'pathname' | 'search' | 'hash'>) {
  const { hostname, pathname, search, hash } = location;
  const isSite = hostname === 'erpcastle.com' || hostname === 'www.erpcastle.com';
  const isLocal = hostname === 'localhost' || hostname === '127.0.0.1';
  const params = new URLSearchParams(search);
  const authOrPortalLink = ['code', 'token_hash', 'error', 'error_description', 'obra', 'modo']
    .some(key => params.has(key)) ||
    /(?:^#|&)(?:access_token|refresh_token|type|convite|error|error_description)=/.test(hash);

  if (isSite) {
    if (/^\/superadmin\/?$/.test(pathname)) {
      return { kind: 'redirect' as const, url: ADMIN_ORIGIN + '/' };
    }
    // Preserve old invitation, recovery and public portal links.
    if (pathname !== '/' || authOrPortalLink) {
      return { kind: 'redirect' as const, url: APP_ORIGIN + pathname + search + hash };
    }
    // Both hosts serve the landing until the canonical redirect is configured at Vercel.
    return { kind: 'landing' as const };
  }
  if (isLocal && pathname === '/landing') return { kind: 'landing' as const };
  return { kind: 'app' as const };
}
