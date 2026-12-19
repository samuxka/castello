import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveEntry, APP_ORIGIN, SITE_ORIGIN, ADMIN_ORIGIN } from '../../web/src/lib/domains.ts';

const entry = (hostname, pathname = '/', search = '', hash = '') =>
  resolveEntry({ hostname, pathname, search, hash });

test('landing and canonical www', () => {
  assert.equal(entry('erpcastle.com').kind, 'landing');
  assert.equal(entry('erpcastle.com', '/', '?utm_source=instagram', '#recursos').kind, 'landing');
  assert.equal(entry('www.erpcastle.com').kind, 'landing');
});
test('legacy links preserve invitation and recovery data', () => {
  assert.equal(entry('erpcastle.com', '/convite', '', '#convite=abc').url, APP_ORIGIN + '/convite#convite=abc');
  assert.equal(entry('erpcastle.com', '/', '?code=abc').url, APP_ORIGIN + '/?code=abc');
  assert.equal(entry('erpcastle.com', '/', '?obra=abc').url, APP_ORIGIN + '/?obra=abc');
  assert.equal(entry('erpcastle.com', '/', '', '#access_token=abc&type=recovery').url, APP_ORIGIN + '/#access_token=abc&type=recovery');
});
test('system, local preview and superadmin', () => {
  assert.equal(entry('app.erpcastle.com').kind, 'app');
  assert.equal(entry('localhost', '/landing').kind, 'landing');
  assert.equal(entry('localhost').kind, 'app');
  assert.equal(entry('erpcastle.com', '/superadmin').url, ADMIN_ORIGIN + '/');
});
