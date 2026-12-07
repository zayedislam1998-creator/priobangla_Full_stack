import assert from 'node:assert/strict';
import test from 'node:test';
import { handleLocalAuth, sameLocalOrigin } from '../server/local-auth.ts';

const site = 'https://site.example';
function login(origin, base = 'http://internal:3000', host = new URL(base).host) {
  const headers = { host };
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
    assert.equal(sameLocalOrigin(login(site)), false);
    assert.equal(sameLocalOrigin(login(site, site)), true);
  }
  delete process.env.APP_ORIGIN;
  assert.equal(sameLocalOrigin(login(site, site)), true);
  assert.equal(sameLocalOrigin(login(site)), false);
});

test('loopback aliases keep browser Host, protocol, and port checks', async t => {
  const previous = { APP_ORIGIN: process.env.APP_ORIGIN, NODE_ENV: process.env.NODE_ENV };
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  delete process.env.APP_ORIGIN;
  process.env.NODE_ENV = 'development';

  const local = 'http://localhost:3000';
  const loopback = 'http://127.0.0.1:3000';
  const loopbackRequest = login(loopback, local, '127.0.0.1:3000');
  assert.equal((await handleLocalAuth(loopbackRequest)).status, 415);
  for (const request of [
    login(loopback, local),
    login('http://127.0.0.1:3001', local, '127.0.0.1:3001'),
    login('https://127.0.0.1:3000', local, '127.0.0.1:3000'),
    login(loopback, 'http://proxy.example:3000', '127.0.0.1:3000'),
    login('http://other.example:3000', local),
  ]) assert.equal(sameLocalOrigin(request), false);

  process.env.APP_ORIGIN = site;
  assert.equal(sameLocalOrigin(loopbackRequest), true);
  delete process.env.APP_ORIGIN;
  process.env.NODE_ENV = 'production';
  assert.equal((await handleLocalAuth(loopbackRequest)).status, 415);
});

test('the verified proxy Host can move to another HTTPS domain without replacing APP_ORIGIN', async t => {
  const earlier = process.env.APP_ORIGIN;
  t.after(() => {
    if (earlier === undefined) delete process.env.APP_ORIGIN;
    else process.env.APP_ORIGIN = earlier;
  });
  process.env.APP_ORIGIN = site;
  const subdomain = 'https://portal.other.example';
  assert.equal((await handleLocalAuth(login(subdomain, 'https://internal:3000', 'portal.other.example'))).status, 415);
  assert.equal((await handleLocalAuth(login(subdomain, 'https://internal:3000', 'portal.other.example:443'))).status, 415);
  assert.equal((await handleLocalAuth(login(site, subdomain))).status, 403);
  const insecure = await handleLocalAuth(login('http://portal.other.example', 'http://portal.other.example'));
  assert.equal(insecure.status, 403);
  assert.match((await insecure.json()).error, /HTTPS/);
});

test('forwarded origin is accepted only when the trusted proxy is enabled and headers match', t => {
  const before = process.env.TRUST_PROXY_HEADERS;
  t.after(() => {
    if (before === undefined) delete process.env.TRUST_PROXY_HEADERS;
    else process.env.TRUST_PROXY_HEADERS = before;
  });
  const proxied = (origin, host) => new Request('http://internal:3000/api/auth/login', { method: 'POST', headers: {
    host: 'internal:3000', origin, 'x-forwarded-host': host, 'x-forwarded-proto': 'https',
  } });
  delete process.env.TRUST_PROXY_HEADERS;
  assert.equal(sameLocalOrigin(proxied('https://portal.example.invalid', 'portal.example.invalid')), false);
  process.env.TRUST_PROXY_HEADERS = '1';
  assert.equal(sameLocalOrigin(proxied('https://portal.example.invalid', 'portal.example.invalid')), true);
  assert.equal(sameLocalOrigin(proxied('https://old.example.invalid', 'portal.example.invalid')), false);
  assert.equal(sameLocalOrigin(proxied('https://portal.example.invalid', 'portal.example.invalid, old.example.invalid')), false);
});
