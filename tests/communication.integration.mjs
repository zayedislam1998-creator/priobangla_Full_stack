import assert from 'node:assert/strict';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { loadEnvFile } from 'node:process';
import sharp from 'sharp';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
if (existsSync(path.join(root, '.env.local'))) loadEnvFile(path.join(root, '.env.local'));

const { databaseUrls } = await import('../server/database-env.ts');
const configured = databaseUrls();
const shadowUrl = configured.shadowDatabaseUrl;
const shadowName = shadowUrl ? decodeURIComponent(new URL(shadowUrl).pathname.split('/').pop() || '') : '';

if (!shadowUrl || !/shadow/i.test(shadowName) || shadowUrl === configured.url) {
  test('communication API persistence and authorization (dedicated shadow database required)', { skip: 'Set SHADOW_DATABASE_URL to a dedicated database whose name contains “shadow”.' }, () => {});
} else {
  process.env.DATABASE_URL = shadowUrl;
  delete process.env.SHADOW_DATABASE_URL;

  let db;
  let handleLocalApiRequest;
  let temporaryStorage;
  const accounts = {};
  const createdRoleIds = [];
  const createdContactIds = [];
  const createdDonationIds = [];
  const createdPostIds = [];
  const createdAssetIds = [];
  const defaultSettings = { contentDensity: 'compact', defaultPublishState: 'published', notificationMode: 'standard', accentTheme: 'orange' };
  const defaultPermissions = {
    dashboard: { administrator: true, manager: true, editor: true, member: false },
    content: { administrator: true, manager: true, editor: true, member: false },
    posts: { administrator: true, manager: true, editor: true, member: false },
    builder: { administrator: true, manager: true, editor: true, member: false },
    pageSections: { administrator: true, manager: true, editor: true, member: false },
    packages: { administrator: true, manager: true, editor: false, member: false },
    people: { administrator: true, manager: true, editor: true, member: false },
    settings: { administrator: true, manager: false, editor: false, member: false },
  };

  const runMigrationDeploy = () => {
    // Override the local shadow setting when deploying migrations to that database.
    const childEnv = { ...process.env, DATABASE_URL: shadowUrl, SHADOW_DATABASE_URL: '' };
    const prismaCli = path.join(root, 'node_modules', 'prisma', 'build', 'index.js');
    const result = spawnSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
      cwd: root,
      env: childEnv,
      encoding: 'utf8',
    });
    if (result.status !== 0) {
      const output = `${result.stdout || ''}${result.stderr || ''}`.replaceAll(shadowUrl, '[shadow database URL redacted]');
      throw new Error(`Could not prepare the dedicated shadow schema. ${output}`);
    }
  };

  async function createAccount(name, roleKey) {
    let role = await db.role.findUnique({ where: { key: roleKey } });
    if (!role) {
      role = await db.role.create({ data: { key: roleKey, label: roleKey === 'administrator' ? 'Administrator' : 'Member' } });
      createdRoleIds.push(role.id);
    }
    const account = await db.account.create({ data: { email: `communication-${randomUUID()}@example.invalid`, passwordHash: 'integration-only' } });
    await db.profile.create({ data: { accountId: account.id, displayName: name } });
    await db.accountRole.create({ data: { accountId: account.id, roleId: role.id } });
    accounts[name] = account;
    const token = randomBytes(32).toString('base64url');
    await db.session.create({
      data: {
        accountId: account.id,
        tokenHash: createHash('sha256').update(token).digest('hex'),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });
    accounts[name].cookie = `priobangla_session=${token}`;
    return account;
  }

  function requestAs(accountName, route, method = 'GET', body, base = '/api/communication', origin = 'http://127.0.0.1') {
    const headers = new Headers({ host: new URL(origin).host });
    if (accountName) headers.set('cookie', accounts[accountName].cookie);
    const init = { method, headers };
    if (method !== 'GET' && method !== 'HEAD') headers.set('origin', origin);
    if (body !== undefined) {
      headers.set('content-type', 'application/json');
      init.body = JSON.stringify(body);
    }
    return new Request(`${origin}${base}${route}`, init);
  }

  async function callApi(accountName, base, route, method = 'GET', body, origin) {
    const response = await handleLocalApiRequest(requestAs(accountName, route, method, body, base, origin));
    return { status: response.status, data: await response.json(), headers: response.headers };
  }

  const call = (accountName, route, method = 'GET', body) => callApi(accountName, '/api/communication', route, method, body);
  const callSettings = (accountName, route, method = 'GET', body) => callApi(accountName, '/api/settings', route, method, body);
  const callEvents = (accountName, route, method = 'GET', body) => callApi(accountName, '/api/events', route, method, body);
  const callPosts = (accountName, route, method = 'GET', body) => callApi(accountName, '/api/posts', route, method, body);
  const callMembership = (accountName, route, method = 'GET', body) => callApi(accountName, '/api/membership', route, method, body);
  const callContact = (accountName, route, method = 'GET', body) => callApi(accountName, '/api/contact', route, method, body);
  const callDonations = (accountName, route, method = 'GET', body) => callApi(accountName, '/api/donations', route, method, body);
  const callAuth = (accountName, route, method = 'GET', body, origin = 'https://portal.example.invalid') => callApi(accountName, '/api/auth', route, method, body, origin);

  function mediaRequestAs(accountName, route, method = 'GET', bytes, contentType = 'application/octet-stream') {
    const headers = new Headers({ host: '127.0.0.1' });
    if (accountName) headers.set('cookie', accounts[accountName].cookie);
    if (method !== 'GET' && method !== 'HEAD') headers.set('origin', 'http://127.0.0.1');
    if (bytes) {
      headers.set('content-type', contentType);
      headers.set('content-length', String(bytes.byteLength));
    }
    return new Request('http://127.0.0.1' + route, { method, headers, ...(bytes && { body: bytes }) });
  }

  before(async () => {
    temporaryStorage = await mkdtemp(path.join(tmpdir(), 'prio-communication-'));
    process.env.MEDIA_STORAGE_DIR = temporaryStorage;
    runMigrationDeploy();
    const database = await import('../server/database.ts');
    db = database.getDatabase();
    ({ handleLocalApiRequest } = await import('../server/local-api.ts'));
    await createAccount('memberOne', 'member');
    await createAccount('memberTwo', 'member');
    await createAccount('memberThree', 'member');
    await createAccount('loginAccount', 'member');
    await createAccount('managerOne', 'manager');
    await createAccount('editorOne', 'editor');
    await createAccount('administrator', 'administrator');
    assert.equal((await callSettings('administrator', '/site', 'PUT', defaultSettings)).status, 200);
    assert.equal((await callSettings('administrator', '/permissions', 'PUT', defaultPermissions)).status, 200);
  });

  after(async () => {
    if (db) {
      try {
        if (accounts.administrator && handleLocalApiRequest) {
          await callSettings('administrator', '/site', 'PUT', defaultSettings);
          await callSettings('administrator', '/permissions', 'PUT', defaultPermissions);
        }
      } finally {
        if (createdContactIds.length) await db.contactSubmission.deleteMany({ where: { id: { in: createdContactIds } } });
        if (createdDonationIds.length) await db.donation.deleteMany({ where: { id: { in: createdDonationIds } } });
        if (createdPostIds.length) await db.post.deleteMany({ where: { id: { in: createdPostIds } } });
        if (createdAssetIds.length) await db.mediaAsset.deleteMany({ where: { id: { in: createdAssetIds } } });
        const accountIds = Object.values(accounts).map(account => account.id);
        if (accountIds.length) await db.account.deleteMany({ where: { id: { in: accountIds } } });
        if (createdRoleIds.length) await db.role.deleteMany({ where: { id: { in: createdRoleIds } } });
        await db.$disconnect();
      }
    }
    if (temporaryStorage) await rm(temporaryStorage, { recursive: true, force: true });
  });

  test('tickets and direct messages persist while ownership and participants stay server-enforced', async () => {
    const { memberOne, memberTwo, memberThree } = accounts;

    const created = await call('memberOne', '/tickets', 'POST', {
      subject: 'Integration support request',
      message: 'A member-owned ticket.',
      ownerId: memberTwo.id,
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.userId, memberOne.id);
    assert.equal(created.data.messages[0].sender, 'user');

    assert.equal((await call('memberTwo', `/tickets/${created.data.id}`)).status, 404);
    assert.equal((await call('memberTwo', `/tickets/${created.data.id}/messages`, 'POST', { text: 'Not my ticket.' })).status, 404);
    const memberList = await call('memberTwo', '/tickets');
    assert.ok(memberList.data.every(ticket => ticket.userId !== memberOne.id));
    assert.equal((await call('memberOne', `/tickets/${created.data.id}`, 'PATCH', { status: 'Resolved' })).status, 403);
    assert.equal((await call(null, '/tickets')).status, 401);

    const staffList = await call('administrator', '/tickets');
    assert.equal(staffList.status, 200);
    assert.ok(staffList.data.some(ticket => ticket.id === created.data.id));
    const resolved = await call('administrator', `/tickets/${created.data.id}`, 'PATCH', { status: 'Resolved' });
    assert.equal(resolved.data.status, 'Resolved');
    assert.equal((await call('memberOne', `/tickets/${created.data.id}/messages`, 'POST', { text: 'Reply after resolution.' })).status, 409);
    assert.equal((await call('administrator', `/tickets/${created.data.id}`, 'PATCH', { status: 'In Progress' })).status, 200);
    const reply = await call('memberOne', `/tickets/${created.data.id}/messages`, 'POST', { text: 'Follow-up from the owner.' });
    assert.equal(reply.status, 201);
    assert.equal(reply.data.messages.at(-1).sender, 'user');

    const sent = await call('memberOne', '/messages', 'POST', {
      toId: memberTwo.id,
      fromId: memberThree.id,
      text: 'A participant-scoped message.',
    });
    assert.equal(sent.status, 201);
    assert.equal(sent.data.fromId, memberOne.id);
    const received = await call('memberTwo', `/messages?with=${memberOne.id}`);
    assert.equal(received.status, 200);
    assert.equal(received.data.length, 1);
    assert.equal(received.data[0].text, 'A participant-scoped message.');
    const unrelated = await call('memberThree', `/messages?with=${memberTwo.id}`);
    assert.deepEqual(unrelated.data, []);
    assert.equal((await call('administrator', `/messages?with=${memberTwo.id}`)).status, 403);

    const contacts = await call('memberOne', '/contacts');
    assert.equal(contacts.status, 200);
    assert.ok(contacts.data.some(contact => contact.id === memberTwo.id));
    assert.ok(contacts.data.every(contact => !Object.hasOwn(contact, 'email')));
  });

  test('registration creates a secure production session', async () => {
    const email = `auth-${randomUUID()}@example.invalid`;
    const originalNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const registration = await callAuth(null, '/register', 'POST', { name: 'Shadow Member', email, password: 'shadow-integration-password' });
      assert.equal(registration.status, 200);
      assert.equal(registration.data.role, 'Member');
      assert.match(registration.headers.get('set-cookie'), /; Secure/);
      const sessionCookie = registration.headers.get('set-cookie')?.split(';')[0];
      assert.ok(sessionCookie);
      accounts.registered = { id: registration.data.id, cookie: sessionCookie };
      assert.equal((await callAuth('registered', '/session')).data.id, registration.data.id);
      assert.equal((await callAuth(null, '/register', 'POST', { name: 'Weak', email: `weak-${randomUUID()}@example.invalid`, password: 'short' })).status, 400);
    } finally {
      if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = originalNodeEnv;
    }
  });

  test('login verifies passwords and logout revokes the secure session', async () => {
    const account = accounts.loginAccount;
    const password = 'shadow-login-temporary-password';
    const { hashPassword } = await import('../server/passwords.ts');
    await db.account.update({ where: { id: account.id }, data: { passwordHash: await hashPassword(password) } });
    const originalNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      assert.equal((await callAuth(null, '/login', 'POST', { email: account.email, password: 'wrong-password' })).status, 401);
      const login = await callAuth(null, '/login', 'POST', { email: account.email, password });
      assert.equal(login.status, 200);
      assert.match(login.headers.get('set-cookie'), /; Secure/);
      account.cookie = login.headers.get('set-cookie').split(';')[0];
      assert.equal((await callAuth('loginAccount', '/session')).data.id, account.id);
      assert.equal((await callAuth('loginAccount', '/logout', 'POST', {})).status, 200);
      assert.equal((await callAuth('loginAccount', '/session')).data, null);
      const local = await callAuth(null, '/login', 'POST', { email: account.email, password }, 'http://127.0.0.1:3000');
      assert.equal(local.status, 200);
      assert.doesNotMatch(local.headers.get('set-cookie'), /; Secure|; Domain=/);
    } finally {
      if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = originalNodeEnv;
    }
  });

  test('publishing and media uploads use the shared authenticated handlers', async () => {
    const slug = 'shadow-post-' + randomUUID().replaceAll('-', '');
    const draft = {
      title: 'Shadow integration post', slug, excerpt: 'A controlled publishing fixture.',
      format: 'article', status: 'draft', blocks: [{ id: 'intro', type: 'paragraph', text: 'Controlled shadow content.', items: [], ordered: false, url: '', alt: '', caption: '', mediaId: '' }], tags: [], publishAt: null,
      featuredImageUrl: '', featuredMediaId: '', featuredImageAlt: '',
    };
    assert.equal((await callPosts('memberOne', '/manage', 'POST', draft)).status, 403);
    const createdPost = await callPosts('editorOne', '/manage', 'POST', draft);
    assert.equal(createdPost.status, 200, JSON.stringify(createdPost.data));
    createdPostIds.push(createdPost.data);
    assert.equal((await callPosts(null, `/published/${slug}`)).data, null);
    const publishAt = new Date(Date.now() - 10_000).toISOString();
    assert.equal((await callPosts('editorOne', `/manage/${createdPost.data}`, 'PUT', { ...draft, status: 'published', publishAt })).status, 200);
    const published = await callPosts(null, `/published/${slug}`);
    assert.equal(published.data.status, 'published');
    assert.equal(published.data.title, draft.title);

    const beforeAssets = await db.mediaAsset.count({ where: { ownerId: accounts.administrator.id } });
    const png = await sharp({ create: { width: 2, height: 2, channels: 4, background: { r: 220, g: 80, b: 90, alpha: 1 } } }).png().toBuffer();
    const upload = await handleLocalApiRequest(mediaRequestAs('administrator', '/api/library/files?name=shadow-integration.png', 'POST', png, 'image/png'));
    assert.equal(upload.status, 201);
    const asset = await upload.json();
    createdAssetIds.push(asset.id);
    assert.equal((await handleLocalApiRequest(mediaRequestAs(null, `/api/library/files/${asset.id}/content`))).status, 404);
    const downloaded = await handleLocalApiRequest(mediaRequestAs('administrator', `/api/library/files/${asset.id}/content`));
    assert.equal(downloaded.status, 200);
    assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()), png);

    const invalidUpload = await handleLocalApiRequest(mediaRequestAs('administrator', '/api/library/files?name=invalid.png', 'POST', Buffer.from('not an image'), 'image/png'));
    assert.equal(invalidUpload.status, 415);
    assert.equal(await db.mediaAsset.count({ where: { ownerId: accounts.administrator.id } }), beforeAssets + 1);
    const trashed = await handleLocalApiRequest(new Request(`http://127.0.0.1/api/library/files/${asset.id}`, {
      method: 'PATCH',
      headers: { host: '127.0.0.1', origin: 'http://127.0.0.1', cookie: accounts.administrator.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'trash' }),
    }));
    assert.equal(trashed.status, 200);
    const removed = await handleLocalApiRequest(mediaRequestAs('administrator', `/api/library/files/${asset.id}`, 'DELETE'));
    assert.equal(removed.status, 200);
    assert.equal((await handleLocalApiRequest(mediaRequestAs(null, `/api/library/files/${asset.id}/content`))).status, 404);
    assert.equal(await db.mediaAsset.count({ where: { ownerId: accounts.administrator.id } }), beforeAssets);
  });

  test('health route exposes only availability and checks PostgreSQL', async () => {
    const response = await handleLocalApiRequest(new Request('http://127.0.0.1/api/health'));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: 'ok' });
    const methodNotAllowed = await handleLocalApiRequest(new Request('http://127.0.0.1/api/health', { method: 'POST' }));
    assert.equal(methodNotAllowed.status, 405);
    assert.deepEqual(await methodNotAllowed.json(), { status: 'unavailable' });
  });

  test('settings, permissions, audit and account administration stay server-authoritative', async () => {
    const { memberOne, managerOne, editorOne, administrator } = accounts;

    assert.deepEqual((await callSettings('memberOne', '/access')).data, []);
    const managerAccess = await callSettings('managerOne', '/access');
    assert.equal(managerAccess.status, 200);
    assert.ok(managerAccess.data.includes('content'));
    assert.ok(managerAccess.data.includes('packages'));
    assert.ok(!managerAccess.data.includes('settings'));
    assert.equal((await callSettings('editorOne', '/access')).data.includes('packages'), false);
    assert.equal((await callEvents('managerOne', '/manage')).status, 200);
    assert.equal((await callPosts('editorOne', '/manage')).status, 200);
    assert.equal((await callEvents('memberOne', '/manage')).status, 403);
    assert.equal((await callMembership('editorOne', '/requests')).status, 403);

    assert.equal((await callSettings('managerOne', '/site')).status, 403);
    assert.equal((await callSettings('managerOne', '/permissions')).status, 403);
    const settings = { contentDensity: 'comfortable', defaultPublishState: 'draft', notificationMode: 'quiet', accentTheme: 'blue' };
    assert.equal((await callSettings('administrator', '/site', 'PUT', settings)).status, 200);
    assert.deepEqual((await callSettings('administrator', '/site')).data, settings);
    assert.equal((await callSettings('administrator', '/site', 'PUT', { ...settings, accentTheme: 'not-a-theme' })).status, 400);

    const permissions = await callSettings('administrator', '/permissions');
    assert.equal(permissions.status, 200);
    assert.equal(permissions.data.content.manager, true);
    assert.equal(permissions.data.packages.editor, false);
    assert.equal((await callSettings('managerOne', '/permissions', 'PUT', permissions.data)).status, 403);
    const changed = structuredClone(permissions.data);
    changed.packages.editor = true;
    changed.posts.manager = false;
    assert.equal((await callSettings('administrator', '/permissions', 'PUT', changed)).status, 200);
    assert.equal((await callMembership('editorOne', '/requests')).status, 200);
    assert.equal((await callPosts('managerOne', '/manage')).status, 403);
    const unsafe = structuredClone(changed);
    unsafe.dashboard.administrator = false;
    assert.equal((await callSettings('administrator', '/permissions', 'PUT', unsafe)).status, 409);

    assert.equal((await callSettings('managerOne', '/users', 'POST', { name: 'No', email: 'no@example.invalid', password: 'a-long-password', role: 'administrator' })).status, 403);
    assert.equal((await callSettings('administrator', '/users', 'POST', { name: 'Too Short', email: 'short@example.invalid', password: 'short', role: 'member' })).status, 400);
    const created = await callSettings('administrator', '/users', 'POST', {
      name: 'Integration Account',
      email: `settings-${randomUUID()}@example.invalid`,
      password: 'integration-temporary-password',
      role: 'editor',
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.role, 'Editor');
    accounts.createdAccount = { id: created.data.id, cookie: '' };
    const createdAudit = await db.auditEvent.findFirst({ where: { action: 'user_created', targetId: created.data.id } });
    assert.equal(createdAudit.details.email, undefined);
    assert.equal(createdAudit.details.password, undefined);
    assert.equal((await callSettings('administrator', `/users/${created.data.id}`, 'DELETE')).status, 200);
    const disabled = await db.account.findUnique({ where: { id: created.data.id }, select: { status: true } });
    assert.equal(disabled.status, 'DISABLED');

    assert.equal((await callSettings('administrator', `/users/${administrator.id}`, 'PATCH', { name: administrator.email, email: administrator.email, role: 'member' })).status, 409);
    assert.equal((await callSettings('administrator', `/users/${administrator.id}`, 'DELETE')).status, 409);
    const audit = await callSettings('administrator', '/audit');
    assert.equal(audit.status, 200);
    assert.ok(audit.data.some(entry => entry.action === 'settings_saved'));
    assert.ok(audit.data.some(entry => entry.action === 'permissions_saved'));
    assert.ok(audit.data.some(entry => entry.action === 'user_created'));
    assert.ok(audit.data.every(entry => !Object.hasOwn(entry, 'email') && !Object.hasOwn(entry, 'password')));

    const member = await db.account.findUnique({ where: { id: memberOne.id }, select: { status: true } });
    assert.equal(member.status, 'ACTIVE');
    assert.ok(managerOne.id && editorOne.id);
  });

  test('contact intake is rate-limited and staff-only; PayPal paid status requires verified provider data', async () => {
    const submission = await callContact(null, '', 'POST', {
      name: 'Integration Contact',
      email: `contact-${randomUUID()}@example.invalid`,
      message: 'A controlled shadow-database contact message.',
    });
    assert.equal(submission.status, 201);
    createdContactIds.push(submission.data.id);
    assert.equal((await callContact('memberOne', '/manage')).status, 403);
    const managerInbox = await callContact('managerOne', '/manage');
    assert.equal(managerInbox.status, 200);
    assert.ok(managerInbox.data.some(item => item.id === submission.data.id));
    const reviewed = await callContact('managerOne', `/manage/${submission.data.id}`, 'PATCH', { status: 'Reviewed' });
    assert.equal(reviewed.status, 200);
    assert.equal(reviewed.data.status, 'Reviewed');
    assert.equal((await callContact(null, '', 'POST', { name: 'Bad', email: 'not-an-email', message: 'Invalid address.' })).status, 400);
    assert.equal((await callContact(null, '', 'POST', { name: 'Spam', email: 'spam@example.invalid', message: 'Hidden.', website: 'filled honeypot' })).status, 202);
    for (let attempt = 0; attempt < 3; attempt++) {
      assert.equal((await callContact(null, '', 'POST', { name: 'Spam', email: 'spam@example.invalid', message: 'Hidden.', website: 'filled honeypot' })).status, 202);
    }
    assert.equal((await callContact(null, '', 'POST', { name: 'Spam', email: 'spam@example.invalid', message: 'Rate limited.' })).status, 429);

    const oldEnv = Object.fromEntries(['PAYPAL_CLIENT_ID', 'PAYPAL_CLIENT_SECRET', 'PAYPAL_MODE', 'PAYPAL_SITE_URL', 'PAYPAL_WEBHOOK_ID'].map(key => [key, process.env[key]]));
    const oldFetch = globalThis.fetch;
    let orderId = '';
    let donationId = '';
    let amount = '';
    let captureCalls = 0;
    let verificationStatus = 'SUCCESS';
    let failOrder = false;
    let checkoutOrigin = 'http://127.0.0.1';
    process.env.PAYPAL_CLIENT_ID = 'shadow-test-client';
    process.env.PAYPAL_CLIENT_SECRET = 'shadow-test-secret';
    process.env.PAYPAL_MODE = 'sandbox';
    process.env.PAYPAL_SITE_URL = 'https://prio.example.invalid';
    process.env.PAYPAL_WEBHOOK_ID = 'shadow-test-webhook';
    globalThis.fetch = async (input, init = {}) => {
      const requestUrl = new URL(typeof input === 'string' ? input : input.url);
      if (requestUrl.pathname === '/v1/oauth2/token') {
        assert.ok(new Headers(init.headers).get('authorization')?.startsWith('Basic '));
        return Response.json({ access_token: 'shadow-test-token', expires_in: 300 });
      }
      if (requestUrl.pathname === '/v2/checkout/orders') {
        const order = JSON.parse(init.body);
        assert.equal(order.application_context.return_url, checkoutOrigin + '/paypal/return');
        assert.equal(order.application_context.cancel_url, checkoutOrigin + '/paypal/return?cancelled=1');
        donationId = order.purchase_units[0].custom_id;
        amount = order.purchase_units[0].amount.value;
        createdDonationIds.push(donationId);
        orderId = `ORDER-${randomUUID().replaceAll('-', '')}`;
        if (failOrder) return new Response('{}', { status: 502 });
        return Response.json({ id: orderId, links: [{ rel: 'approve', href: `https://www.sandbox.paypal.com/checkoutnow?token=${orderId}` }] }, { status: 201 });
      }
      if (requestUrl.pathname.endsWith('/capture')) {
        captureCalls++;
        return Response.json({
          status: 'COMPLETED',
          purchase_units: [{ custom_id: donationId, payments: { captures: [{ id: `CAP-${orderId}`, status: 'COMPLETED', amount: { currency_code: 'USD', value: amount } }] } }],
        });
      }
      if (requestUrl.pathname === '/v1/notifications/verify-webhook-signature') {
        assert.equal(JSON.parse(init.body).webhook_id, 'shadow-test-webhook');
        return Response.json({ verification_status: verificationStatus });
      }
      throw new Error('Unexpected mocked PayPal request: ' + requestUrl.pathname);
    };

    const webhookRequest = event => new Request('https://payments.example.invalid/api/donations/webhook', {
      method: 'POST',
      headers: {
        host: 'payments.example.invalid',
        'content-type': 'application/json',
        'paypal-auth-algo': 'SHA256withRSA',
        'paypal-cert-url': 'https://api-m.sandbox.paypal.com/v1/notifications/certs/shadow-test',
        'paypal-transmission-id': 'shadow-transmission-id',
        'paypal-transmission-sig': 'shadow-signature',
        'paypal-transmission-time': '2026-12-01T00:00:00Z',
      },
      body: JSON.stringify(event),
    });

    try {
      assert.equal((await callDonations(null, '/config')).data.enabled, true);
      assert.equal((await callDonations(null, '/orders', 'POST', { amount: 0.99 })).status, 400);
      const created = await callDonations(null, '/orders', 'POST', { amount: '25.00' });
      assert.equal(created.status, 201);
      const paid = await callDonations(null, '/capture', 'POST', { orderId });
      assert.equal(paid.status, 200);
      assert.equal(paid.data.status, 'PAID');
      assert.equal(captureCalls, 1);
      assert.equal((await callDonations(null, '/capture', 'POST', { orderId })).data.status, 'PAID');
      assert.equal(captureCalls, 1);

      const event = {
        id: 'shadow-capture-event',
        event_type: 'PAYMENT.CAPTURE.COMPLETED',
        resource: {
          id: `CAP-${orderId}`,
          status: 'COMPLETED',
          amount: { currency_code: 'USD', value: '25.00' },
          supplementary_data: { related_ids: { order_id: orderId } },
        },
      };
      const replay = await handleLocalApiRequest(webhookRequest(event));
      assert.equal(replay.status, 200);
      assert.equal((await db.donation.findUnique({ where: { id: donationId } })).status, 'PAID');

      checkoutOrigin = 'https://donate.other.example.invalid';
      const pendingOrder = await callApi(null, '/api/donations', '/orders', 'POST', { amount: 50 }, checkoutOrigin);
      assert.equal(pendingOrder.status, 201);
      const pendingDonationId = donationId;
      verificationStatus = 'FAILURE';
      const invalidWebhook = await handleLocalApiRequest(webhookRequest({
        ...event,
        resource: { ...event.resource, id: 'CAP-INVALID', amount: { currency_code: 'USD', value: '50.00' }, supplementary_data: { related_ids: { order_id: orderId } } },
      }));
      assert.equal(invalidWebhook.status, 403);
      assert.equal((await db.donation.findUnique({ where: { id: pendingDonationId } })).status, 'PENDING');

      verificationStatus = 'SUCCESS';
      failOrder = true;
      checkoutOrigin = 'http://127.0.0.1';
      assert.equal((await callDonations(null, '/orders', 'POST', { amount: 10 })).status, 502);
      assert.equal((await db.donation.findUnique({ where: { id: donationId } })).status, 'FAILED');
    } finally {
      globalThis.fetch = oldFetch;
      for (const [key, value] of Object.entries(oldEnv)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });

  test('PayPal dashboard settings require an administrator and store encrypted credentials', async () => {
    const oldKey = process.env.PAYMENT_SETTINGS_KEY;
    const savedSettings = await db.siteSetting.findUnique({ where: { key: 'payments/paypal' } });
    const originalFetch = globalThis.fetch;
    const key = randomBytes(32).toString('base64');
    process.env.PAYMENT_SETTINGS_KEY = key;
    const credentials = { clientId: 'dashboard-test-id', clientSecret: 'dashboard-test-secret', webhookId: 'dashboard-test-hook' };
    globalThis.fetch = async (input, init) => {
      assert.equal(input, 'https://api-m.sandbox.paypal.com/v1/oauth2/token');
      assert.equal(new Headers(init.headers).get('authorization'), 'Basic ' + Buffer.from(`${credentials.clientId}:${credentials.clientSecret}`).toString('base64'));
      return Response.json({ access_token: 'dashboard-test-token', expires_in: 300 });
    };
    try {
      assert.equal((await callSettings(null, '/paypal')).status, 401);
      assert.equal((await callSettings('managerOne', '/paypal')).status, 403);
      const before = await callSettings('administrator', '/paypal');
      assert.equal(before.status, 200);
      assert.equal(before.data.encryptionReady, true);
      const input = { revision: before.data.revision, enabled: true, mode: 'sandbox', ...credentials };
      assert.equal((await callSettings('managerOne', '/paypal', 'PUT', input)).status, 403);
      const saved = await callSettings('administrator', '/paypal', 'PUT', input);
      assert.equal(saved.status, 200);
      assert.equal(saved.data.credentialsStored, true);
      assert.equal(saved.data.webhookConfigured, true);
      assert.equal((await callDonations(null, '/config')).data.enabled, true);
      const row = await db.siteSetting.findUniqueOrThrow({ where: { key: 'payments/paypal' } });
      for (const credential of Object.values(credentials)) {
        assert.ok(!JSON.stringify(row.value).includes(credential));
        assert.ok(!JSON.stringify(saved.data).includes(credential));
      }
      assert.equal((await callSettings('administrator', '/paypal', 'PUT', input)).status, 409);
      process.env.PAYMENT_SETTINGS_KEY = randomBytes(32).toString('base64');
      assert.equal((await callSettings('administrator', '/paypal')).data.locked, true);
      assert.equal((await callDonations(null, '/config')).data.enabled, false);
      process.env.PAYMENT_SETTINGS_KEY = key;
      const disabled = await callSettings('administrator', '/paypal', 'PUT', { revision: saved.data.revision, enabled: false, mode: 'sandbox' });
      assert.equal(disabled.status, 200);
      assert.equal(disabled.data.credentialsStored, true);
      assert.equal((await callDonations(null, '/config')).data.enabled, false);
    } finally {
      globalThis.fetch = originalFetch;
      if (oldKey === undefined) delete process.env.PAYMENT_SETTINGS_KEY;
      else process.env.PAYMENT_SETTINGS_KEY = oldKey;
      if (savedSettings) {
        await db.siteSetting.upsert({ where: { key: savedSettings.key }, create: savedSettings, update: savedSettings });
      } else {
        await db.siteSetting.deleteMany({ where: { key: 'payments/paypal' } });
      }
    }
  });
  test('visual drafts stay private and publication is isolated and reversible', async () => {
    const keys = ['visual:events', 'visual:gallery'];
    assert.equal(await db.cmsEntry.count({ where: { key: { in: keys } } }), 0, 'Use empty shadow page slots');
    const callVisual = (user, page, body) => callApi(user, '/api/cms/visual/', page, body ? 'PUT' : 'GET', body);
    const write = (action, revision, text) => ({ action, revision, canvas: { content: [
      { type: 'Text', props: { id: 'Text-test', text, size: '16', align: 'left' } },
    ] } });
    const read = async () => (await callVisual(null, 'events')).data.content[0].props.text;
    try {
      assert.equal((await callVisual('memberOne', 'events?manage=1')).status, 403);
      assert.equal((await callVisual('memberOne', 'events', write('publish', 0, 'bad'))).status, 403);
      assert.equal((await callVisual('administrator', 'gallery', write('save', 0, 'private'))).status, 200);
      assert.equal((await callVisual('administrator', 'events', write('publish', 0, 'First'))).status, 200);
      assert.equal((await callVisual('editorOne', 'events', write('save', 1, 'Draft'))).status, 200);
      assert.equal(await read(), 'First');
      assert.equal((await callVisual('administrator', 'events', write('publish', 1, 'stale'))).status, 409);
      assert.equal((await callVisual('administrator', 'events', write('publish', 2, 'Second'))).status, 200);
      assert.equal(await read(), 'Second');
      assert.equal((await callVisual('administrator', 'events', { action:'restore', revision:3 })).status, 200);
      assert.equal(await read(), 'First');
      assert.equal((await callVisual(null, 'gallery')).data, null);
      assert.equal((await callVisual('administrator', 'events', { action:'disable', revision:4 })).status, 200);
      assert.equal((await callVisual(null, 'events')).data, null);
    } finally {
      await db.cmsEntry.deleteMany({ where: { key: { in: keys } } });
    }
  });
}
