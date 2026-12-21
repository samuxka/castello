import test from 'node:test';
import assert from 'node:assert/strict';
import { APP_ORIGIN, resolveLegacyRedirect } from '../../landing/src/links.ts';

test('marketing links stay on the landing', () => {
  assert.equal(resolveLegacyRedirect({ pathname: '/', search: '?utm_source=instagram', hash: '#app' }), null);
});

test('legacy links preserve invitation, portal and recovery data', () => {
  const cases = [
    ['/convite', '', '#convite=abc'],
    ['/', '?code=abc', ''],
    ['/', '?obra=abc', ''],
    ['/', '', '#access_token=abc&type=recovery'],
    ['/redefinir-senha', '', '#type=recovery'],
  ];

  for (const [pathname, search, hash] of cases) {
    assert.equal(resolveLegacyRedirect({ pathname, search, hash }), APP_ORIGIN + pathname + search + hash);
  }
});

test('superadmin remains on its own domain', () => {
  assert.equal(resolveLegacyRedirect({ pathname: '/superadmin', search: '', hash: '' }), 'https://admin.erpcastle.com/');
});
