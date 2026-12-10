import { createHash, randomBytes } from 'node:crypto';
import { memberFields, accountView } from './member-account.ts';
import { body, json, MediaError, text } from './media-http.ts';
import { administratorRole } from './bootstrap-admin.ts';
import { getDatabase } from './database.ts';
import { hashPassword, verifyPassword } from './passwords.ts';

const cookieName = 'priobangla_session';
const sessionSeconds = 8 * 60 * 60;
const loopbackHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
const adminFilter = { status: 'ACTIVE' as const, roles: { some: { role: { key: administratorRole } } } };
const accountFilter = { status: 'ACTIVE' as const, roles: { some: { role: { key: { in: [administratorRole, 'manager', 'editor', 'member'] } } } } };
export const localPermissionAreas = ['dashboard', 'content', 'posts', 'builder', 'pageSections', 'packages', 'people', 'settings'] as const;
export type LocalPermissionArea = typeof localPermissionAreas[number];
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

function readToken(req: Request) {
  const value = req.headers.get('cookie')?.split(';').map(cookie => cookie.trim()).find(cookie => cookie.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
  return value && /^[A-Za-z0-9_-]{43}$/.test(value) ? value : null;
}

function reply(status: number, responseBody: unknown, headers?: Record<string, string>) {
  return json(status, responseBody, headers);
}

function sessionCookie(token: string, maxAge: number, origin: URL) {
  return cookieName + '=' + token + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + maxAge
    + (origin.protocol === 'https:' ? '; Secure' : '');
}

async function readCredentials(req: Request) {
  try {
    const input = await body(req, 4096);
    if (typeof input.email !== 'string' || typeof input.password !== 'string') return null;
    const email = input.email.trim().toLowerCase();
    if (!email || email.length > 254 || !input.password || input.password.length > 256) return null;
    return { email, password: input.password };
  } catch {
    return null;
  }
}

let loginWindow = 0;
let attempts = 0;
let activeChecks = 0;

async function signIn(req: Request, oldToken: string | null, origin: URL, register = false) {
  const input = register ? await body(req) : null;
  const credentials = input ? { email: text(input.email, 254, 'email address').toLowerCase(), password: input.password } : await readCredentials(req);
  if (!credentials || typeof credentials.password !== 'string' || !credentials.password || credentials.password.length > 256) return reply(400, { error: 'Enter a valid email address and password.' });
  const password = credentials.password;
  if (register && (password.length < 12 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(credentials.email))) {
    return reply(400, { error: 'Use a valid email address and a password of at least 12 characters.' });
  }

  const now = Date.now();
  if (now >= loginWindow) {
    loginWindow = now + 60_000;
    attempts = 0;
  }
  if (attempts >= 10 || activeChecks >= 2) {
    return reply(429, { error: 'Too many sign-in attempts. Please try again shortly.' }, { 'Retry-After': String(attempts >= 10 ? Math.ceil((loginWindow - now) / 1000) : 1) });
  }

  attempts++;
  activeChecks++;
  try {
    const db = getDatabase();
    const passwordHash = input ? await hashPassword(password) : '';
    const memberRole = input ? await db.role.findUnique({ where: { key: 'member' }, select: { id: true } }) : null;
    if (input && !memberRole) return reply(503, { error: 'The member account role is not configured.' });
    const record = input ? await db.$transaction(async tx => {
      if (!memberRole) throw new Error('The member account role is not configured.');
      const name = text(input.name, 160, 'name');
      const created = await tx.account.create({ data: { email: credentials.email, passwordHash }, select: { id: true } });
      await tx.profile.create({ data: { accountId: created.id, displayName: name } });
      await tx.accountRole.create({ data: { accountId: created.id, roleId: memberRole.id } });
      return created.id;
    }) : null;
    const account = input && record
      ? await db.account.findUnique({ where: { id: record }, select: { ...memberFields, passwordHash: true } })
      : await db.account.findFirst({ where: { email: credentials.email, ...accountFilter }, select: { ...memberFields, passwordHash: true } });
    if ((!input && !await verifyPassword(password, account?.passwordHash)) || !account) return reply(401, { error: 'Invalid email or password.' });

    const token = randomBytes(32).toString('base64url');
    await db.$transaction(async transaction => {
      if (oldToken) {
        await transaction.session.updateMany({
          where: { tokenHash: hashToken(oldToken), revokedAt: null }, data: { revokedAt: new Date() },
        });
      }
      await transaction.session.create({
        data: { tokenHash: hashToken(token), accountId: account.id, expiresAt: new Date(Date.now() + sessionSeconds * 1000) },
      });
    });
    return reply(200, accountView(account), { 'Set-Cookie': sessionCookie(token, sessionSeconds, origin) });
  } finally {
    activeChecks--;
  }
}

export async function readLocalUser(req: Request, administratorOnly = false) {
  const token = readToken(req);
  if (!token) return null;
  const session = await getDatabase().session.findFirst({
    where: { tokenHash: hashToken(token), revokedAt: null, expiresAt: { gt: new Date() }, account: administratorOnly ? adminFilter : accountFilter },
    select: { account: { select: memberFields } },
  });
  return session ? accountView(session.account) : null;
}

export const readLocalAdministrator = (req: Request) => readLocalUser(req, true);

export async function localPermissionsForAccount(accountId: string, role?: string) {
  if (role === 'Administrator') return new Set<string>(localPermissionAreas);
  const roles = await getDatabase().accountRole.findMany({
    where: { accountId },
    select: { role: { select: { permissions: { select: { permission: { select: { key: true } } } } } } },
  });
  return new Set(roles.flatMap(item => item.role.permissions.map(link => link.permission.key)).filter(key => localPermissionAreas.includes(key as LocalPermissionArea)));
}

export async function requireLocalPermission(req: Request, areas: readonly LocalPermissionArea[]) {
  const actor = await readLocalUser(req);
  if (!actor) throw new MediaError(401, 'Sign in to access this workspace.');
  const permissions = await localPermissionsForAccount(actor.id, actor.role);
  if (!areas.some(area => permissions.has(area))) throw new MediaError(403, 'Your role does not have permission for this operation.');
  return actor;
}

function originFromHost(host: string | null, protocol: string): URL | null {
  if (!host || !['http:', 'https:'].includes(protocol) || /[\s,\\/?#@]/.test(host)) return null;
  const url = URL.parse(`${protocol}//${host}`);
  return url?.hostname ? url : null;
}

export function trustedProxyOrigin(req: Request): URL | null {
  if (process.env.TRUST_PROXY_HEADERS !== '1') return null;
  return originFromHost(req.headers.get('x-forwarded-host'), `${req.headers.get('x-forwarded-proto')}:`);
}

export function verifiedRequestOrigin(req: Request): URL | null {
  const origin = req.headers.get('origin');
  const host = req.headers.get('host');
  if (!origin || !host) return null;
  try {
    const site = new URL(origin);
    if (origin !== site.origin || !['http:', 'https:'].includes(site.protocol)) return null;
    if (process.env.TRUST_PROXY_HEADERS === '1') return site.origin === trustedProxyOrigin(req)?.origin ? site : null;
    const requestUrl = new URL(req.url);
    const hostMatches = site.origin === originFromHost(host, site.protocol)?.origin;
    // The proxy must preserve the incoming Host and protocol. Next can normalize the URL host internally.
    if (hostMatches && site.protocol === requestUrl.protocol
      && (!loopbackHosts.has(site.hostname) || loopbackHosts.has(requestUrl.hostname) && site.port === requestUrl.port)) return site;

    // Compatibility for an existing proxy that replaces the public Host or terminates TLS.
    const configured = process.env.APP_ORIGIN?.trim();
    const internalHost = requestUrl.origin === originFromHost(host, requestUrl.protocol)?.origin
      && (loopbackHosts.has(requestUrl.hostname) || !requestUrl.hostname.includes('.'));
    return site.protocol === 'https:' && (configured === site.origin || configured === site.origin + '/')
      && (hostMatches || internalHost) ? site : null;
  } catch {
    return null;
  }
}

export function sameLocalOrigin(req: Request) {
  return Boolean(verifiedRequestOrigin(req));
}

export function canUseCredentials(origin: URL) {
  return origin.protocol === 'https:' || (origin.protocol === 'http:' && loopbackHosts.has(origin.hostname));
}

export async function handleLocalAuth(req: Request): Promise<Response> {
  const route = new URL(req.url).pathname;
  const token = readToken(req);
  try {
    if (route === '/api/auth/session' && req.method === 'GET') {
      return reply(200, await readLocalUser(req));
    }
    if ((route === '/api/auth/login' || route === '/api/auth/register' || route === '/api/auth/logout') && req.method === 'POST') {
      const origin = verifiedRequestOrigin(req);
      if (!origin) {
        return reply(403, { error: 'Request origin is not allowed.' });
      }
      if (!canUseCredentials(origin)) return reply(403, { error: 'Open the HTTPS address to sign in or manage your session.' });
      if (req.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
        return reply(415, { error: 'Expected a JSON request.' });
      }
      if (route === '/api/auth/login' || route === '/api/auth/register') return await signIn(req, token, origin, route.endsWith('/register'));

      if (token) {
        await getDatabase().session.updateMany({
          where: { tokenHash: hashToken(token), revokedAt: null }, data: { revokedAt: new Date() },
        });
      }
      return reply(200, null, { 'Set-Cookie': sessionCookie('', 0, origin) });
    }
    return reply(404, { error: 'Authentication route not found.' });
  } catch (error) {
    if (error instanceof MediaError) return reply(error.status, { error: error.message });
    if ((error as {code?: string})?.code === 'P2002') return reply(409, { error: 'This email is already registered. Sign in to continue.' });
    return reply(503, { error: 'Sign-in service is unavailable. Please try again later.' });
  }
}
