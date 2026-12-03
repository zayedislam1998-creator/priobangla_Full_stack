import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';


test('member registration and profile changes use the local server', () => {
  const source = readFileSync(new URL('../services/authService.ts', import.meta.url), 'utf8');
  assert.match(source, /authRequest<User>\('register'/);
  assert.match(source, /\/api\/membership\/me', 'PATCH'/);
});

test('browser connections, frames and forms stay on the application origin', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const policy = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/i)?.[1];
  assert.ok(policy);
  const directives = policy.split(';').map(rule => rule.trim());
  for (const rule of ["connect-src 'self'", "frame-src 'self' blob:", "form-action 'self'"]) {
    assert.ok(directives.includes(rule), rule);
  }
});
