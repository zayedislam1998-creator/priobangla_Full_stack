import type { User } from '../types';
import type { AppRole } from './authService';
import { requireCredentialTransport } from './authService';
import { emitCmsSync } from './cmsApi';
import { mediaUploadLimitMb } from '../domain/media';

export type SiteSettingsDraft = {
  contentDensity: 'compact' | 'comfortable';
  defaultPublishState: 'draft' | 'published';
  notificationMode: 'quiet' | 'standard' | 'priority';
  accentTheme: 'orange' | 'blue' | 'emerald';
  mediaMaxFileSizeMb?: number;
  mediaChunkSizeMb?: number;
  mediaDefaultOptimizeQuality?: number;
};

export type PermissionArea = 'dashboard' | 'content' | 'posts' | 'builder' | 'pageSections' | 'packages' | 'people' | 'settings';
export type PermissionMatrix = Record<PermissionArea, Record<AppRole, boolean>>;
export type AuditAction = string;

export interface PayPalSettingsView {
  enabled: boolean;
  mode: 'sandbox' | 'live';
  revision: string | null;
  encryptionReady: boolean;
  credentialsStored: boolean;
  webhookConfigured: boolean;
  locked: boolean;
  source: 'dashboard' | 'environment' | 'none';
}

export interface AdminAuditEntry {
  id: string;
  action: AuditAction;
  actor: string;
  detail: string;
  createdAt: string;
}

export interface SitePerformanceSnapshot {
  sampledAt: string;
  uptimeSeconds: number;
  nodeVersion: string;
  platform: string;
  memory: {
    rssBytes: number;
    heapUsedBytes: number;
    heapTotalBytes: number;
    heapLimitBytes: number;
    externalBytes: number;
  };
  ram: {
    totalBytes: number;
    usedBytes: number;
    freeBytes: number;
    usedPercent: number;
  };
  cpu: {
    cores: number;
    processPercent: number;
    systemPercent: number;
    loadAvg1m: number;
    loadAvg5m: number;
    loadAvg15m: number;
  };
}

const CHANGE_EVENT = 'pb-admin-settings-updated';

export const defaultSiteSettings: SiteSettingsDraft = {
  contentDensity: 'compact',
  defaultPublishState: 'published',
  notificationMode: 'standard',
  accentTheme: 'orange',
  mediaMaxFileSizeMb: mediaUploadLimitMb,
  mediaChunkSizeMb: 8,
  mediaDefaultOptimizeQuality: 82,
};

export const permissionRows: Array<{ key: PermissionArea; label: string; detail: string }> = [
  { key: 'dashboard', label: 'Dashboard overview', detail: 'Statistics, notices and control panel entry.' },
  { key: 'content', label: 'Site content', detail: 'Hero, events, page text, layout and header/footer content.' },
  { key: 'posts', label: 'Post engine', detail: 'Post authoring, editorial workflow, taxonomies, SEO and revisions.' },
  { key: 'builder', label: 'Legacy UI builder', detail: 'Reusable sliders, galleries, social magic and visual displays.' },
  { key: 'pageSections', label: 'Page sections CMS', detail: 'Page slot, element mapping and future layout controls.' },
  { key: 'packages', label: 'Packages', detail: 'Membership packages and medical support request cards.' },
  { key: 'people', label: 'People & teams', detail: 'Public team profile content and display groups.' },
  { key: 'settings', label: 'Settings', detail: 'Users, roles, permissions and global settings.' },
];

export const defaultPermissionMatrix: PermissionMatrix = {
  dashboard: { administrator: true, manager: true, editor: true, member: false },
  content: { administrator: true, manager: true, editor: true, member: false },
  posts: { administrator: true, manager: true, editor: true, member: false },
  builder: { administrator: true, manager: true, editor: true, member: false },
  pageSections: { administrator: true, manager: true, editor: true, member: false },
  packages: { administrator: true, manager: true, editor: false, member: false },
  people: { administrator: true, manager: true, editor: true, member: false },
  settings: { administrator: true, manager: false, editor: false, member: false },
};

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method,
    cache: 'no-store',
    ...(body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) {
    throw new Error(result?.error || 'The settings service is unavailable.');
  }
  return result as T;
}

const notifyPermissionChange = () => {
  emitCmsSync(CHANGE_EVENT);
};

export const roleLabelToAppRole = (role: User['role'] | string): AppRole => {
  switch (role) {
    case 'Administrator': return 'administrator';
    case 'Manager': return 'manager';
    case 'Editor': return 'editor';
    case 'Membership Manager': return 'manager';
    case 'Volunteer': return 'editor';
    default: return 'member';
  }
};

export const adminSettingsService = {
  changeEvent: CHANGE_EVENT,
  getMyPermissions: () => request<PermissionArea[]>('/api/settings/access'),
  getSiteSettings: () => request<SiteSettingsDraft>('/api/settings/site'),
  saveSiteSettings: (settings: SiteSettingsDraft) => request<SiteSettingsDraft>('/api/settings/site', 'PUT', settings),
  getPayPalSettings: () => request<PayPalSettingsView>('/api/settings/paypal'),
  savePayPalSettings: async (settings: Pick<PayPalSettingsView, 'enabled' | 'mode' | 'revision'> & { clientId: string; clientSecret: string; webhookId: string }) => {
    requireCredentialTransport();
    return request<PayPalSettingsView>('/api/settings/paypal', 'PUT', settings);
  },
  getPermissionMatrix: () => request<PermissionMatrix>('/api/settings/permissions'),
  savePermissionMatrix: async (matrix: PermissionMatrix) => {
    const saved = await request<PermissionMatrix>('/api/settings/permissions', 'PUT', matrix);
    notifyPermissionChange();
    return saved;
  },
  canAccess: (permissions: PermissionArea[], _role: User['role'] | string, area: PermissionArea) => permissions.includes(area),
  getAuditLog: () => request<AdminAuditEntry[]>('/api/settings/audit'),
  getPerformance: () => request<SitePerformanceSnapshot>('/api/settings/performance'),
};
