import os from 'node:os';
import v8 from 'node:v8';
import type { Prisma } from './generated/prisma/client.ts';
import { getDatabase } from './database.ts';
import { hashPassword } from './passwords.ts';
import { accountView, memberFields } from './member-account.ts';
import { administratorRole } from './bootstrap-admin.ts';
import { canUseCredentials, localPermissionAreas, localPermissionsForAccount, readLocalUser, requireLocalPermission, verifiedRequestOrigin } from './local-auth.ts';
import { body, id, json, MediaError, text } from './media-http.ts';
import { getPayPalAdminSettings, savePayPalSettings } from './paypal-settings.ts';
import { effectiveMediaFileLimitMb, mediaUploadLimitMb } from '../domain/media.ts';

const appRoles = ['administrator', 'manager', 'editor', 'member'] as const;
type AppRole = typeof appRoles[number];
type PermissionMatrix = Record<typeof localPermissionAreas[number], Record<AppRole, boolean>>;

const defaultSiteSettings = {
  contentDensity: 'compact' as const,
  defaultPublishState: 'published' as const,
  notificationMode: 'standard' as const,
  accentTheme: 'orange' as const,
  mediaMaxFileSizeMb: mediaUploadLimitMb,
  mediaChunkSizeMb: 8,
  mediaDefaultOptimizeQuality: 82,
};
type SiteSettings = {
  contentDensity: 'compact' | 'comfortable';
  defaultPublishState: 'draft' | 'published';
  notificationMode: 'quiet' | 'standard' | 'priority';
  accentTheme: 'orange' | 'blue' | 'emerald';
  mediaMaxFileSizeMb?: number;
  mediaChunkSizeMb?: number;
  mediaDefaultOptimizeQuality?: number;
};


function validateSettings(value: unknown): SiteSettings {
  const settings = value as Record<string, unknown> | null;
  if (!settings
    || !['compact', 'comfortable'].includes(String(settings.contentDensity))
    || !['draft', 'published'].includes(String(settings.defaultPublishState))
    || !['quiet', 'standard', 'priority'].includes(String(settings.notificationMode))
    || !['orange', 'blue', 'emerald'].includes(String(settings.accentTheme))) {
    throw new MediaError(400, 'Choose valid site settings.');
  }
  const hasMaxSize = settings.mediaMaxFileSizeMb !== undefined;
  const hasChunk = settings.mediaChunkSizeMb !== undefined;
  const hasQuality = settings.mediaDefaultOptimizeQuality !== undefined;
  const maxMb = hasMaxSize ? Number(settings.mediaMaxFileSizeMb) : 0;
  const chunkMb = hasChunk ? Number(settings.mediaChunkSizeMb) : 8;
  const quality = hasQuality ? Number(settings.mediaDefaultOptimizeQuality) : 82;
  if (!Number.isInteger(maxMb) || maxMb < 0 || maxMb > 102400) {
    throw new MediaError(400, 'Max file size must be 0 (unlimited) or up to 102400 MB.');
  }
  if (!Number.isInteger(chunkMb) || chunkMb < 1 || chunkMb > 50) {
    throw new MediaError(400, 'Upload chunk size must be between 1 and 50 MB.');
  }
  if (!Number.isInteger(quality) || quality < 10 || quality > 100) {
    throw new MediaError(400, 'Default optimization quality must be between 10 and 100.');
  }
  return {
    contentDensity: settings.contentDensity as SiteSettings['contentDensity'],
    defaultPublishState: settings.defaultPublishState as SiteSettings['defaultPublishState'],
    notificationMode: settings.notificationMode as SiteSettings['notificationMode'],
    accentTheme: settings.accentTheme as SiteSettings['accentTheme'],
    ...(hasMaxSize && { mediaMaxFileSizeMb: effectiveMediaFileLimitMb(maxMb) }),
    ...(hasChunk && { mediaChunkSizeMb: chunkMb }),
    ...(hasQuality && { mediaDefaultOptimizeQuality: quality }),
  };
}

function validateMatrix(value: unknown): PermissionMatrix {
  if (!value || typeof value !== 'object') throw new MediaError(400, 'Choose a valid permission matrix.');
  const source = value as Record<string, Record<string, unknown>>;
  const matrix = {} as PermissionMatrix;
  for (const area of localPermissionAreas) {
    const row = source[area];
    if (!row || typeof row !== 'object') throw new MediaError(400, 'Every permission area is required.');
    matrix[area] = {} as PermissionMatrix[typeof area];
    for (const role of appRoles) {
      if (typeof row[role] !== 'boolean') throw new MediaError(400, 'Every role permission must be true or false.');
      matrix[area][role] = row[role] as boolean;
    }
    if (!matrix[area].administrator) throw new MediaError(409, 'Administrator access cannot be removed.');
  }
  if (matrix.settings.manager || matrix.settings.editor || matrix.settings.member) throw new MediaError(409, 'Settings administration cannot be delegated to non-administrator roles.');
  return matrix;
}

async function permissionMatrix(): Promise<PermissionMatrix> {
  const matrix = Object.fromEntries(localPermissionAreas.map(area => [area, {
    administrator: true, manager: false, editor: false, member: false,
  }])) as PermissionMatrix;
  const links = await getDatabase().rolePermission.findMany({
    where: { role: { key: { in: [...appRoles] } }, permission: { key: { in: [...localPermissionAreas] } } },
    select: { role: { select: { key: true } }, permission: { select: { key: true } } },
  });
  for (const link of links) {
    matrix[link.permission.key as keyof PermissionMatrix][link.role.key as AppRole] = true;
  }
  for (const area of localPermissionAreas) matrix[area].administrator = true;
  return matrix;
}

async function audit(tx: Prisma.TransactionClient, actorId: string, action: string, targetType: string, targetId: string | null, summary: string, details: Record<string, unknown> = {}) {
  await tx.auditEvent.create({
    data: {
      actorId,
      action,
      targetType,
      targetId,
      details: { summary, ...details } as Prisma.InputJsonValue,
    },
  });
}

type CpuSnapshot = {
  atNs: bigint;
  procCpu: NodeJS.CpuUsage;
  sys: { idle: number; total: number };
};
let lastCpuSample: CpuSnapshot | null = null;

function readSystemCpuTotals() {
  let idle = 0;
  let total = 0;
  for (const core of os.cpus()) {
    idle += core.times.idle;
    total += core.times.user + core.times.nice + core.times.sys + core.times.idle + core.times.irq;
  }
  return { idle, total };
}

async function samplePerformance() {
  if (!lastCpuSample) {
    lastCpuSample = { atNs: process.hrtime.bigint(), procCpu: process.cpuUsage(), sys: readSystemCpuTotals() };
    await new Promise(resolve => setTimeout(resolve, 120));
  }
  const nowNs = process.hrtime.bigint();
  const procNow = process.cpuUsage();
  const sysNow = readSystemCpuTotals();
  const elapsedUs = Math.max(1, Number(nowNs - lastCpuSample.atNs) / 1000);
  const cores = Math.max(1, os.cpus().length);
  const procUsedUs = (procNow.user - lastCpuSample.procCpu.user) + (procNow.system - lastCpuSample.procCpu.system);
  const processCpuPercent = Math.min(100, Math.max(0, Number(((procUsedUs / (elapsedUs * cores)) * 100).toFixed(1))));

  const sysTotalDelta = sysNow.total - lastCpuSample.sys.total;
  const sysIdleDelta = sysNow.idle - lastCpuSample.sys.idle;
  const systemCpuPercent = sysTotalDelta > 0
    ? Math.min(100, Math.max(0, Number((((sysTotalDelta - sysIdleDelta) / sysTotalDelta) * 100).toFixed(1))))
    : 0;

  lastCpuSample = { atNs: nowNs, procCpu: procNow, sys: sysNow };

  const mem = process.memoryUsage();
  const heapStats = v8.getHeapStatistics();
  const ramTotalBytes = os.totalmem();
  const ramFreeBytes = os.freemem();
  const ramUsedBytes = Math.max(0, ramTotalBytes - ramFreeBytes);
  const [load1m, load5m, load15m] = os.loadavg();

  return {
    sampledAt: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    nodeVersion: process.version,
    platform: `${process.platform} (${process.arch})`,
    memory: {
      rssBytes: mem.rss,
      heapUsedBytes: mem.heapUsed,
      heapTotalBytes: mem.heapTotal,
      heapLimitBytes: heapStats.heap_size_limit,
      externalBytes: mem.external,
    },
    ram: {
      totalBytes: ramTotalBytes,
      usedBytes: ramUsedBytes,
      freeBytes: ramFreeBytes,
      usedPercent: ramTotalBytes > 0 ? Number(((ramUsedBytes / ramTotalBytes) * 100).toFixed(1)) : 0,
    },
    cpu: {
      cores,
      processPercent: processCpuPercent,
      systemPercent: systemCpuPercent,
      loadAvg1m: Number(load1m.toFixed(2)),
      loadAvg5m: Number(load5m.toFixed(2)),
      loadAvg15m: Number(load15m.toFixed(2)),
    },
  };
}

async function requireAdministrator(request: Request) {
  const actor = await readLocalUser(request);
  if (!actor) throw new MediaError(401, 'Sign in as an administrator.');
  if (actor.role !== 'Administrator') throw new MediaError(403, 'Administrator permission is required.');
  return actor;
}

async function assignRole(tx: Prisma.TransactionClient, accountId: string, roleKey: AppRole) {
  const role = await tx.role.findUnique({ where: { key: roleKey }, select: { id: true } });
  if (!role) throw new MediaError(500, 'The account role catalog is unavailable.');
  const managedRoles = await tx.role.findMany({ where: { key: { in: [...appRoles] } }, select: { id: true } });
  await tx.accountRole.deleteMany({ where: { accountId, roleId: { in: managedRoles.map(item => item.id) } } });
  await tx.accountRole.create({ data: { accountId, roleId: role.id } });
}

async function lockAdministratorRole(tx: Prisma.TransactionClient) {
  await tx.$queryRaw`SELECT "id" FROM "Role" WHERE "key" = ${administratorRole} FOR UPDATE`;
}

async function protectLastAdministrator(tx: Prisma.TransactionClient, target: { id: string; status: string; roles: Array<{ role: { key: string } }> }, newRole?: AppRole, disable = false) {
  const isActiveAdministrator = target.status === 'ACTIVE' && target.roles.some(item => item.role.key === administratorRole);
  if (!isActiveAdministrator || (!disable && newRole === administratorRole)) return;
  await lockAdministratorRole(tx);
  const activeAdministrators = await tx.account.count({
    where: { status: 'ACTIVE', roles: { some: { role: { key: administratorRole } } } },
  });
  if (activeAdministrators <= 1) throw new MediaError(409, 'The last active administrator cannot be demoted or disabled.');
}

async function accountRecord(accountId: string) {
  const account = await getDatabase().account.findUnique({ where: { id: accountId }, select: memberFields });
  if (!account) throw new MediaError(404, 'User account was not found.');
  return accountView(account);
}

function auditEntry(row: {
  id: string; action: string; targetType: string; targetId: string | null; occurredAt: Date;
  details: Prisma.JsonValue | null; actor: { profile: { displayName: string } | null } | null;
}) {
  const details = row.details && typeof row.details === 'object' && !Array.isArray(row.details) ? row.details as Record<string, unknown> : {};
  return {
    id: row.id,
    action: row.action,
    actor: row.actor?.profile?.displayName || 'Former account',
    detail: typeof details.summary === 'string' ? details.summary : `${row.targetType} record updated.`,
    createdAt: row.occurredAt.toISOString(),
  };
}

export async function handleSettings(req: Request): Promise<Response> {
  try {
    const url = new URL(req.url);
    const segments = url.pathname.slice('/api/settings/'.length).split('/');
    const [section, key, action, extra] = segments;
    if (!section || extra !== undefined) throw new MediaError(404, 'Settings route was not found.');
    const origin = req.method === 'GET' ? null : verifiedRequestOrigin(req);
    if (req.method !== 'GET' && !origin) throw new MediaError(403, 'Request origin is not allowed.');
    const db = getDatabase();

    if (section === 'paypal' && key === undefined) {
      const actor = await requireAdministrator(req);
      if (req.method === 'GET') return json(200, await getPayPalAdminSettings());
      if (req.method === 'PUT') {
        if (!origin || !canUseCredentials(origin)) throw new MediaError(403, 'Open the HTTPS address to save payment credentials.');
        return json(200, await savePayPalSettings(await body(req, 4096), actor.id));
      }
    }

    if (section === 'access' && req.method === 'GET') {
      const actor = await readLocalUser(req);
      if (!actor) throw new MediaError(401, 'Sign in to access the dashboard.');
      const permissions = await localPermissionsForAccount(actor.id, actor.role);
      return json(200, localPermissionAreas.filter(area => permissions.has(area)));
    }

    if (section === 'site') {
      const actor = await requireLocalPermission(req, ['settings']);
      if (req.method === 'GET') {
        const row = await db.siteSetting.findUnique({ where: { key: 'admin' } });
        return json(200, row ? validateSettings(row.value) : defaultSiteSettings);
      }
      if (req.method === 'PUT') {
        const settings = validateSettings(await body(req));
        const previous = await db.siteSetting.findUnique({ where: { key: 'admin' }, select: { value: true } });
        const changedKeys = previous?.value
          ? (Object.keys(settings) as Array<keyof SiteSettings>).filter(key => (previous.value as SiteSettings)[key] !== settings[key])
          : Object.keys(settings);
        await db.$transaction(async tx => {
          await tx.siteSetting.upsert({
            where: { key: 'admin' },
            create: { key: 'admin', value: settings, updatedBy: actor.id },
            update: { value: settings, updatedBy: actor.id },
          });
          await audit(tx, actor.id, 'settings_saved', 'site_settings', 'admin', 'Shared site settings updated.', { changedKeys });
        });
        return json(200, settings);
      }
    }

    if (section === 'permissions') {
      if (req.method === 'GET') {
        await requireAdministrator(req);
        return json(200, await permissionMatrix());
      }
      if (req.method === 'PUT') {
        const actor = await requireAdministrator(req);
        const matrix = validateMatrix(await body(req));
        await db.$transaction(async tx => {
          const roles = await tx.role.findMany({ where: { key: { in: [...appRoles.filter(role => role !== 'administrator')] } }, select: { id: true, key: true } });
          const permissions = await tx.permission.findMany({ where: { key: { in: [...localPermissionAreas] } }, select: { id: true, key: true } });
          if (roles.length !== 3 || permissions.length !== localPermissionAreas.length) throw new MediaError(500, 'The role permission catalog is incomplete.');
          await tx.rolePermission.deleteMany({ where: { roleId: { in: roles.map(role => role.id) } } });
          const roleIds = new Map(roles.map(role => [role.key, role.id]));
          const permissionIds = new Map(permissions.map(permission => [permission.key, permission.id]));
          const grants = roles.flatMap(role => localPermissionAreas
            .filter(area => matrix[area][role.key as AppRole])
            .map(area => ({ roleId: role.id, permissionId: permissionIds.get(area)! })));
          if (grants.length) await tx.rolePermission.createMany({ data: grants });
          await audit(tx, actor.id, 'permissions_saved', 'role_permissions', null, 'Role permissions updated.', {
            rolesChanged: roles.map(role => role.key),
            grantedAreas: Object.fromEntries(roles.map(role => [role.key, localPermissionAreas.filter(area => matrix[area][role.key as AppRole])])),
          });
        });
        return json(200, await permissionMatrix());
      }
    }

    if (section === 'audit' && req.method === 'GET') {
      await requireLocalPermission(req, ['settings']);
      const records = await db.auditEvent.findMany({
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        take: 80,
        include: { actor: { select: { profile: { select: { displayName: true } } } } },
      });
      return json(200, records.map(auditEntry));
    }

    if (section === 'performance' && req.method === 'GET') {
      await requireLocalPermission(req, ['settings']);
      return json(200, await samplePerformance());
    }

    if (section === 'users') {
      const actor = await requireAdministrator(req);
      if (req.method === 'POST' && (!origin || !canUseCredentials(origin))) {
        throw new MediaError(403, 'Open the HTTPS address to create accounts.');
      }
      if (req.method === 'GET' && !key) {
        const accounts = await db.account.findMany({ select: memberFields, orderBy: { createdAt: 'desc' }, take: 500 });
        return json(200, accounts.map(accountView));
      }
      if (req.method === 'POST' && !key) {
        const input = await body(req);
        const name = text(input.name, 160, 'name');
        const email = text(input.email, 254, 'email address').toLowerCase();
        const password = input.password;
        const roleKey = input.role;
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof password !== 'string' || password.length < 12 || password.length > 256 || typeof roleKey !== 'string' || !appRoles.includes(roleKey as AppRole)) {
          throw new MediaError(400, 'Enter a valid email address, name, 12+ character password, and account role.');
        }
        const passwordHash = await hashPassword(password);
        const account = await db.$transaction(async tx => {
          const role = await tx.role.findUnique({ where: { key: roleKey }, select: { id: true } });
          if (!role) throw new MediaError(500, 'The account role catalog is unavailable.');
          const created = await tx.account.create({ data: { email, passwordHash }, select: { id: true } });
          await tx.profile.create({ data: { accountId: created.id, displayName: name } });
          await tx.accountRole.create({ data: { accountId: created.id, roleId: role.id } });
          await audit(tx, actor.id, 'user_created', 'account', created.id, 'Account created.', { role: roleKey });
          return created;
        });
        return json(201, await accountRecord(account.id));
      }

      if (key && req.method === 'PATCH' && !action) {
        const accountId = id(key);
        const input = await body(req);
        const name = text(input.name, 160, 'name');
        const email = text(input.email, 254, 'email address').toLowerCase();
        const roleKey = input.role;
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof roleKey !== 'string' || !appRoles.includes(roleKey as AppRole)) {
          throw new MediaError(400, 'Enter a valid email address, name, and account role.');
        }
        const updated = await db.$transaction(async tx => {
          await lockAdministratorRole(tx);
          const target = await tx.account.findUnique({ where: { id: accountId }, select: { id: true, email: true, status: true, roles: { select: { role: { select: { key: true } } } } } });
          if (!target) throw new MediaError(404, 'User account was not found.');
          const currentRole = target.roles.some(item => item.role.key === administratorRole) ? 'administrator' : target.roles.some(item => item.role.key === 'manager') ? 'manager' : target.roles.some(item => item.role.key === 'editor') ? 'editor' : 'member';
          if (target.id === actor.id && currentRole !== roleKey) throw new MediaError(409, 'Use another administrator account to change your own role.');
          await protectLastAdministrator(tx, target, roleKey as AppRole);
          await tx.account.update({ where: { id: accountId }, data: { email } });
          await tx.profile.upsert({ where: { accountId }, create: { accountId, displayName: name }, update: { displayName: name } });
          if (currentRole !== roleKey) await assignRole(tx, accountId, roleKey as AppRole);
          await audit(tx, actor.id, 'user_updated', 'account', accountId, 'Account profile and role updated.', { previousRole: currentRole, role: roleKey });
          return tx.account.findUniqueOrThrow({ where: { id: accountId }, select: memberFields });
        });
        return json(200, accountView(updated));
      }

      if (key && req.method === 'PATCH' && action === 'role') {
        const accountId = id(key);
        const input = await body(req);
        const roleKey = input.role;
        if (typeof roleKey !== 'string' || !appRoles.includes(roleKey as AppRole)) throw new MediaError(400, 'Choose a valid account role.');
        const updated = await db.$transaction(async tx => {
          await lockAdministratorRole(tx);
          const target = await tx.account.findUnique({ where: { id: accountId }, select: { id: true, status: true, roles: { select: { role: { select: { key: true } } } } } });
          if (!target) throw new MediaError(404, 'User account was not found.');
          const currentRole = target.roles.some(item => item.role.key === administratorRole) ? 'administrator' : target.roles.some(item => item.role.key === 'manager') ? 'manager' : target.roles.some(item => item.role.key === 'editor') ? 'editor' : 'member';
          if (target.id === actor.id && currentRole !== roleKey) throw new MediaError(409, 'Use another administrator account to change your own role.');
          await protectLastAdministrator(tx, target, roleKey as AppRole);
          await assignRole(tx, accountId, roleKey as AppRole);
          await audit(tx, actor.id, 'user_role_changed', 'account', accountId, 'Account role updated.', { previousRole: currentRole, role: roleKey });
          return tx.account.findUniqueOrThrow({ where: { id: accountId }, select: memberFields });
        });
        return json(200, accountView(updated));
      }

      if (key && req.method === 'DELETE' && !action) {
        const accountId = id(key);
        await db.$transaction(async tx => {
          await lockAdministratorRole(tx);
          const target = await tx.account.findUnique({ where: { id: accountId }, select: { id: true, status: true, roles: { select: { role: { select: { key: true } } } } } });
          if (!target) throw new MediaError(404, 'User account was not found.');
          if (target.id === actor.id) throw new MediaError(409, 'You cannot disable your own administrator account.');
          await protectLastAdministrator(tx, target, undefined, true);
          await tx.account.update({ where: { id: accountId }, data: { status: 'DISABLED' } });
          await tx.session.updateMany({ where: { accountId, revokedAt: null }, data: { revokedAt: new Date() } });
          await audit(tx, actor.id, 'user_removed', 'account', accountId, 'Account disabled and sessions revoked.');
        });
        return json(200, null);
      }
    }

    throw new MediaError(404, 'Settings operation was not found.');
  } catch (error) {
    if (error instanceof MediaError) return json(error.status, { error: error.message });
    const code = (error as { code?: string })?.code;
    if (code === 'P2002') return json(409, { error: 'A record with this email or key already exists.' });
    if (code === 'P2025') return json(404, { error: 'The requested settings record was not found.' });
    console.error('Settings request failed', code ?? (error as Error)?.name);
    return json(500, { error: 'The settings service could not complete this request.' });
  }
}
