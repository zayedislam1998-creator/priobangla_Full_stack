import assert from 'node:assert/strict';
import test from 'node:test';
import { handleLocalAuth, sameLocalOrigin } from '../server/local-auth.ts';

const site = 'https://site.example';
function login(origin, base = 'http://internal:3000') {
  const headers = { host: new URL(base).host };
  if (origin) headers.origin = origin;
  return new Request(base + '/api/auth/login', { method: 'POST', headers });
}

test('public HTTPS origin behind a proxy reaches login input validation', async t => {
  const previous = process.env.APP_ORIGIN;
  t.after(() => {
    if (previous === undefined) delete process.env.APP_ORIGIN;
    else process.env.APP_ORIGIN = previous;
  });
  process.env.APP_ORIGIN = site;
  // No JSON body or database access. The next check requires JSON.
  assert.equal((await handleLocalAuth(login(site))).status, 415);
  process.env.APP_ORIGIN = site + '/';
  assert.equal(sameLocalOrigin(login(site)), true);
  for (const origin of [undefined, 'null', 'http://site.example', site + ':8443', 'https://other.example', 'http://internal:3000']) {
    assert.equal((await handleLocalAuth(login(origin))).status, 403);
  }
  for (const value of ['*', site + '/login', 'http://site.example', 'https://user@site.example']) {
    process.env.APP_ORIGIN = value;
    assert.equal(sameLocalOrigin(login(site, site)), false);
  }
  delete process.env.APP_ORIGIN;
  assert.equal(sameLocalOrigin(login(site, site)), true);
  assert.equal(sameLocalOrigin(login(site)), false);
});
