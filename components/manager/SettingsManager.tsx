import React, { useEffect, useMemo, useState } from 'react';
import { Activity, Check, Clock3, Cpu, Edit2, HardDrive, LockKeyhole, Plus, RefreshCw, Search, Server, Settings2, ShieldCheck, Trash2, Users, X } from 'lucide-react';
import type { MembershipPackage, User } from '../../types';
import { authService } from '../../services/authService';
import type { AppRole } from '../../services/authService';
import {
  adminSettingsService,
  defaultPermissionMatrix,
  defaultSiteSettings,
  permissionRows,
  type AdminAuditEntry,
  type PermissionArea,
  type PermissionMatrix,
  type SitePerformanceSnapshot,
  type SiteSettingsDraft,
} from '../../services/adminSettingsService';
import { formatBytes } from './media/formatBytes';
import { effectiveMediaFileLimitMb, mediaUploadLimitMb } from '../../domain/media';
import { PayPalSettings } from './PayPalSettings';

interface Props { notify: (message: string, type?: 'success' | 'info' | 'error') => void }

type SettingsTab = 'site' | 'users' | 'access' | 'membership' | 'audit' | 'performance' | 'payments';


const roleNotes = [
  { role: 'Administrator', access: 'Full dashboard, settings, user roles, site content, packages and deployment-sensitive controls.' },
  { role: 'Manager', access: 'Operational management for content, members, packages and page sections without top-level security ownership.' },
  { role: 'Editor', access: 'Content editing, galleries, page sections and media work with limited account authority.' },
  { role: 'Member', access: 'Frontend account access, profile, registrations, packages and member-only experiences.' },
];

const membershipRules = [
  'Packages define public benefits, price, billing cycle and limits.',
  'User account role controls dashboard access; membership package controls community benefits.',
  'Team Profiles are public website people records and do not grant login permissions.',
];

export const SettingsManager: React.FC<Props> = ({ notify }) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('site');
  const [users, setUsers] = useState<User[]>([]);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<User | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'member' as AppRole });
  const [packages, setPackages] = useState<MembershipPackage[]>([]);
  const [siteSettings, setSiteSettings] = useState<SiteSettingsDraft>(defaultSiteSettings);
  const [permissionMatrix, setPermissionMatrix] = useState<PermissionMatrix>(defaultPermissionMatrix);
  const [auditLog, setAuditLog] = useState<AdminAuditEntry[]>([]);
  const [performance, setPerformance] = useState<SitePerformanceSnapshot | null>(null);
  const [performanceLoading, setPerformanceLoading] = useState(false);

  const load = async () => setUsers(await authService.getManagedUsers());

  const loadPerformance = async () => {
    setPerformanceLoading(true);
    try {
      setPerformance(await adminSettingsService.getPerformance());
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Performance metrics could not be loaded.', 'error');
    } finally {
      setPerformanceLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'performance' && !performance && !performanceLoading) {
      void loadPerformance();
    }
  }, [activeTab]);

  useEffect(() => {
    let active = true;
    Promise.all([
      authService.getManagedUsers(),
      authService.getPackages(),
      adminSettingsService.getSiteSettings(),
      adminSettingsService.getPermissionMatrix(),
      adminSettingsService.getAuditLog(),
    ]).then(([userRows, packageRows, settings, matrix, audit]) => {
      if (!active) return;
      setUsers(userRows);
      setPackages(packageRows);
      setSiteSettings(settings);
      setPermissionMatrix(matrix);
      setAuditLog(audit);
    }).catch(error => { if (active) notify(error instanceof Error ? error.message : 'Settings could not be loaded.', 'error'); });
    return () => { active = false; };
  }, []);

  const visible = useMemo(() => users.filter(user => `${user.name} ${user.email} ${user.membershipId} ${user.role}`.toLowerCase().includes(query.toLowerCase())), [users, query]);

  const save = async () => {
    if (!editing) return;
    try {
      await authService.adminUpdateUser(editing);
      setEditing(null);
      await Promise.all([load(), adminSettingsService.getAuditLog().then(setAuditLog)]);
      notify('User profile and role updated.');
    } catch (error) { notify(error instanceof Error ? error.message : 'User could not be updated.', 'error'); }
  };

  const create = async () => {
    if (!form.name.trim() || !form.email.trim() || form.password.length < 12) {
      notify('Name, email and a 12+ character temporary password are required.', 'error');
      return;
    }
    try {
      await authService.createAdminUser(form.email.trim(), form.password, form.name.trim(), form.role);
      setForm({ name: '', email: '', password: '', role: 'member' });
      setCreating(false);
      await Promise.all([load(), adminSettingsService.getAuditLog().then(setAuditLog)]);
      notify('User account created.');
    } catch (error) { notify(error instanceof Error ? error.message : 'User account could not be created.', 'error'); }
  };

  const remove = async (user: User) => {
    if (!window.confirm(`Disable account for "${user.name}" and revoke their sessions? Existing records will be retained.`)) return;
    try {
      await authService.deleteUser(user.id);
      await Promise.all([load(), adminSettingsService.getAuditLog().then(setAuditLog)]);
      notify('User account disabled and sessions revoked.', 'info');
    } catch (error) { notify(error instanceof Error ? error.message : 'User account could not be disabled.', 'error'); }
  };

  const tabClass = (tab: SettingsTab) => `flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-black transition ${activeTab === tab ? 'bg-slate-950 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900'}`;
  const roleCounts = useMemo(() => users.reduce<Record<string, number>>((acc, user) => ({ ...acc, [user.role]: (acc[user.role] || 0) + 1 }), {}), [users]);
  const packageStats = useMemo(() => ({
    count: packages.length,
    yearly: packages.filter(item => item.billingCycle === 'Yearly').length,
    maxEvents: packages.reduce((total, item) => total + Number(item.maxEvents || 0), 0),
    lowestPrice: packages.length ? Math.min(...packages.map(item => Number(item.price || 0))) : 0,
  }), [packages]);

  const saveSiteSettings = async () => {
    try {
      setSiteSettings(await adminSettingsService.saveSiteSettings(siteSettings));
      setAuditLog(await adminSettingsService.getAuditLog());
      notify('Site settings saved.');
    } catch (error) { notify(error instanceof Error ? error.message : 'Site settings could not be saved.', 'error'); }
  };

  const togglePermission = (key: PermissionArea, role: AppRole) => {
    setPermissionMatrix(current => ({
      ...current,
      [key]: { ...current[key], [role]: !current[key][role] },
    }));
  };

  const savePermissionMatrix = async () => {
    try {
      setPermissionMatrix(await adminSettingsService.savePermissionMatrix(permissionMatrix));
      setAuditLog(await adminSettingsService.getAuditLog());
      notify('Access rule matrix saved.');
    } catch (error) { notify(error instanceof Error ? error.message : 'Access rules could not be saved.', 'error'); }
  };

  return <div className="space-y-2">
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
      <div className="flex min-w-max gap-1">
        <button onClick={() => setActiveTab('site')} className={tabClass('site')}><Settings2 size={17}/>Site Settings</button>
        <button onClick={() => setActiveTab('users')} className={tabClass('users')}><Users size={17}/>Users & Roles</button>
        <button onClick={() => setActiveTab('access')} className={tabClass('access')}><ShieldCheck size={17}/>Access Rules</button>
        <button onClick={() => setActiveTab('membership')} className={tabClass('membership')}><LockKeyhole size={17}/>Membership Rules</button>
        <button onClick={() => setActiveTab('audit')} className={tabClass('audit')}><Clock3 size={17}/>Audit Log</button>
        <button onClick={() => setActiveTab('payments')} className={tabClass('payments')}>Payments</button>
        <button onClick={() => setActiveTab('performance')} className={tabClass('performance')}><Activity size={17}/>Site Performance and Usages</button>
      </div>
    </div>

    {activeTab === 'site' && <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-lg font-black">Site Settings</h2><p className="text-sm text-slate-500">Global admin behavior. Content editing stays in Site Content.</p></div>
        <button onClick={saveSiteSettings} className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-black text-white">Save Settings</button>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <label className="rounded-xl border border-slate-200 bg-slate-50 p-3"><span className="text-xs font-black uppercase tracking-wide text-slate-400">Admin Density</span><select value={siteSettings.contentDensity} onChange={event => setSiteSettings(current => ({ ...current, contentDensity: event.target.value as SiteSettingsDraft['contentDensity'] }))} className="mt-2 w-full rounded-lg border border-slate-200 bg-white p-2 text-sm font-bold"><option value="compact">Compact</option><option value="comfortable">Comfortable</option></select></label>
        <label className="rounded-xl border border-slate-200 bg-slate-50 p-3"><span className="text-xs font-black uppercase tracking-wide text-slate-400">Default Publish</span><select value={siteSettings.defaultPublishState} onChange={event => setSiteSettings(current => ({ ...current, defaultPublishState: event.target.value as SiteSettingsDraft['defaultPublishState'] }))} className="mt-2 w-full rounded-lg border border-slate-200 bg-white p-2 text-sm font-bold"><option value="published">Published</option><option value="draft">Draft</option></select></label>
        <label className="rounded-xl border border-slate-200 bg-slate-50 p-3"><span className="text-xs font-black uppercase tracking-wide text-slate-400">Notifications</span><select value={siteSettings.notificationMode} onChange={event => setSiteSettings(current => ({ ...current, notificationMode: event.target.value as SiteSettingsDraft['notificationMode'] }))} className="mt-2 w-full rounded-lg border border-slate-200 bg-white p-2 text-sm font-bold"><option value="quiet">Quiet</option><option value="standard">Standard</option><option value="priority">Priority</option></select></label>
        <label className="rounded-xl border border-slate-200 bg-slate-50 p-3"><span className="text-xs font-black uppercase tracking-wide text-slate-400">Accent Theme</span><select value={siteSettings.accentTheme} onChange={event => setSiteSettings(current => ({ ...current, accentTheme: event.target.value as SiteSettingsDraft['accentTheme'] }))} className="mt-2 w-full rounded-lg border border-slate-200 bg-white p-2 text-sm font-bold"><option value="orange">Orange</option><option value="blue">Blue</option><option value="emerald">Emerald</option></select></label>
      </div>
      <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-slate-900">Smart File Manager Policy</h3>
            <p className="text-xs text-slate-500">Each upload batch can contain up to {mediaUploadLimitMb} MB. Set a lower limit for individual files if needed.</p>
          </div>
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          <label className="rounded-xl border border-slate-200 bg-white p-3">
            <span className="text-xs font-black uppercase tracking-wide text-slate-400">Max File Size (MB)</span>
            <input type="number" min={1} max={mediaUploadLimitMb} value={siteSettings.mediaMaxFileSizeMb ?? mediaUploadLimitMb} onChange={event => setSiteSettings(current => ({ ...current, mediaMaxFileSizeMb: effectiveMediaFileLimitMb(event.target.value) }))} className="mt-2 w-full rounded-lg border border-slate-200 bg-slate-50 p-2 text-sm font-bold" />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[100, 250, mediaUploadLimitMb].map(limit => (
                <button key={limit} type="button" onClick={() => setSiteSettings(current => ({ ...current, mediaMaxFileSizeMb: limit }))} className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${effectiveMediaFileLimitMb(siteSettings.mediaMaxFileSizeMb) === limit ? 'bg-orange-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>{limit} MB</button>
              ))}
            </div>
          </label>
          <label className="rounded-xl border border-slate-200 bg-white p-3">
            <span className="text-xs font-black uppercase tracking-wide text-slate-400">Upload Chunk Size (MB)</span>
            <input type="number" min={1} max={50} value={siteSettings.mediaChunkSizeMb ?? 8} onChange={event => setSiteSettings(current => ({ ...current, mediaChunkSizeMb: Math.max(1, Math.min(50, Math.round(Number(event.target.value) || 8))) }))} className="mt-2 w-full rounded-lg border border-slate-200 bg-slate-50 p-2 text-sm font-bold" />
            <p className="mt-1.5 text-[11px] text-slate-500">Starting chunk size for large uploads (1–50 MB).</p>
          </label>
          <label className="rounded-xl border border-slate-200 bg-white p-3">
            <span className="text-xs font-black uppercase tracking-wide text-slate-400">Default Optimizer Quality (%)</span>
            <input type="number" min={10} max={100} value={siteSettings.mediaDefaultOptimizeQuality ?? 82} onChange={event => setSiteSettings(current => ({ ...current, mediaDefaultOptimizeQuality: Math.max(10, Math.min(100, Math.round(Number(event.target.value) || 82))) }))} className="mt-2 w-full rounded-lg border border-slate-200 bg-slate-50 p-2 text-sm font-bold" />
            <p className="mt-1.5 text-[11px] text-slate-500">Default compression quality for Smart Optimizer.</p>
          </label>
        </div>
      </div>
    </section>}

    {activeTab === 'payments' && <PayPalSettings />}

    {activeTab === 'users' && <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-xl font-black">Users & Roles</h2><p className="text-sm text-slate-500">{users.length} account profiles.</p></div>
        <button onClick={() => setCreating(true)} className="flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-black text-white shadow-md shadow-orange-600/20"><Plus size={16}/>Create User</button>
      </div>
      <label className="relative block"><Search size={15} className="absolute left-3 top-3 text-slate-400"/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search users, email, role or membership ID" className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-orange-400"/></label>
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500"><tr><th className="p-4">User</th><th className="p-4">Role</th><th className="p-4">Status</th><th className="p-4">Actions</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{visible.map(user => <tr key={user.id} className="hover:bg-slate-50/70">
            <td className="p-4"><b className="block text-slate-900">{user.name}</b><span className="text-xs text-slate-500">{user.email} · {user.membershipId}</span></td>
            <td className="p-4"><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-black text-slate-700">{user.role}</span></td>
            <td className="p-4"><span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-black text-emerald-700">{user.status}</span></td>
            <td className="p-4"><button aria-label={`Edit ${user.name}`} onClick={() => setEditing({ ...user })} className="mr-2 rounded-lg p-2 text-blue-600 hover:bg-blue-50"><Edit2 size={15}/></button><button aria-label={`Remove ${user.name}`} onClick={() => remove(user)} className="rounded-lg p-2 text-rose-600 hover:bg-rose-50"><Trash2 size={15}/></button></td>
          </tr>)}</tbody>
        </table>
      </div>
    </section>}

    {activeTab === 'access' && <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-lg font-black">Access Rules</h2><p className="text-sm text-slate-500">Compact permission matrix for dashboard areas.</p></div>
        <button onClick={savePermissionMatrix} className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-black text-white">Save Matrix</button>
      </div>
      <div className="grid gap-3 md:grid-cols-4">{roleNotes.map(item => <div key={item.role} className="rounded-xl border border-slate-200 bg-white p-3"><div className="flex items-center justify-between gap-2"><p className="font-black text-slate-900">{item.role}</p><span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-black text-slate-500">{roleCounts[item.role] || 0}</span></div><p className="mt-1 line-clamp-2 text-xs text-slate-500">{item.access}</p></div>)}</div>
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="p-3">Area</th><th className="p-3 text-center">Admin</th><th className="p-3 text-center">Manager</th><th className="p-3 text-center">Editor</th><th className="p-3 text-center">Member</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{permissionRows.map(row => <tr key={row.key}><td className="p-3"><p className="font-black text-slate-900">{row.label}</p><p className="text-xs text-slate-500">{row.detail}</p></td>{(['administrator', 'manager', 'editor', 'member'] as AppRole[]).map(role => <td key={role} className="p-3 text-center"><button disabled={role === 'administrator' || row.key === 'settings'} onClick={() => togglePermission(row.key, role)} className={`mx-auto grid h-8 w-8 place-items-center rounded-lg border transition disabled:cursor-not-allowed disabled:opacity-70 ${permissionMatrix[row.key][role] ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-slate-50 text-slate-300'}`} aria-label={`${row.label} ${role} access`}>{permissionMatrix[row.key][role] ? <Check size={16}/> : <X size={15}/>}</button></td>)}</tr>)}</tbody>
        </table>
      </div>
    </section>}

    {activeTab === 'membership' && <section className="space-y-4">
      <div><h2 className="text-lg font-black">Membership Rules</h2><p className="text-sm text-slate-500">Package benefits stay separate from dashboard access roles.</p></div>
      <div className="grid gap-3 md:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3"><p className="text-xs font-black uppercase tracking-wide text-slate-400">Packages</p><p className="mt-1 text-2xl font-black text-slate-900">{packageStats.count}</p></div>
        <div className="rounded-xl border border-slate-200 bg-white p-3"><p className="text-xs font-black uppercase tracking-wide text-slate-400">Yearly</p><p className="mt-1 text-2xl font-black text-slate-900">{packageStats.yearly}</p></div>
        <div className="rounded-xl border border-slate-200 bg-white p-3"><p className="text-xs font-black uppercase tracking-wide text-slate-400">Lowest Price</p><p className="mt-1 text-2xl font-black text-slate-900">${packageStats.lowestPrice}</p></div>
        <div className="rounded-xl border border-slate-200 bg-white p-3"><p className="text-xs font-black uppercase tracking-wide text-slate-400">Event Capacity</p><p className="mt-1 text-2xl font-black text-slate-900">{packageStats.maxEvents}</p></div>
      </div>
      <div className="grid gap-3 lg:grid-cols-[1fr_1.4fr]">
        <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4">
          {membershipRules.map((item, index) => <div key={item} className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-white text-xs font-black text-orange-600">{index + 1}</span><p className="text-sm font-semibold text-slate-600">{item}</p></div>)}
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="mb-3 text-sm font-black text-slate-900">Current Package Map</p>
          <div className="grid gap-2">{packages.map(item => <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3"><div><p className="font-black text-slate-900">{item.name}</p><p className="text-xs text-slate-500">{item.features.length} benefits · {item.maxEvents} event limit</p></div><span className="rounded-full bg-white px-3 py-1 text-xs font-black text-orange-700">${item.price} / {item.billingCycle}</span></div>)}</div>
        </div>
      </div>
    </section>}

    {activeTab === 'audit' && <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-lg font-black">Audit Log</h2><p className="text-sm text-slate-500">Persisted account and settings action trail.</p></div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-black text-slate-600">{auditLog.length} entries</span>
      </div>
      <div className="mt-4 grid gap-2">
        {auditLog.length === 0 ? <div className="rounded-xl bg-slate-50 p-4 text-sm font-bold text-slate-500">No persisted admin actions recorded yet.</div> : auditLog.slice(0, 20).map(item => <div key={item.id} className="grid gap-1 rounded-xl border border-slate-200 bg-slate-50 p-3 md:grid-cols-[180px_1fr_180px] md:items-center">
          <span className="text-xs font-black uppercase tracking-wide text-orange-600">{item.action.replaceAll('_', ' ')}</span>
          <span className="text-sm font-bold text-slate-700">{item.detail}</span>
          <span className="text-xs text-slate-400 md:text-right">{item.createdAt}</span>
        </div>)}
      </div>
    </section>}

    {activeTab === 'performance' && <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-slate-900">Site Performance and Usages</h2>
          <p className="text-sm text-slate-500">Live site process memory, server RAM, and CPU usage.</p>
        </div>
        <button
          type="button"
          disabled={performanceLoading}
          onClick={() => void loadPerformance()}
          className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2 text-sm font-black text-white shadow-sm hover:bg-orange-500 disabled:opacity-60"
        >
          <RefreshCw size={15} className={performanceLoading ? 'animate-spin' : ''} />
          {performanceLoading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      {!performance ? (
        <div className="rounded-xl bg-slate-50 p-6 text-center text-sm font-bold text-slate-500">
          {performanceLoading ? 'Measuring live memory, RAM, and CPU usage…' : 'Click Refresh to load live metrics.'}
        </div>
      ) : (
        <>
          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wide text-slate-500">Site Memory (Node.js)</span>
                <HardDrive size={17} className="text-orange-600" />
              </div>
              <p className="mt-2 text-2xl font-black text-slate-900">{formatBytes(performance.memory.rssBytes)}</p>
              <p className="mt-1 text-xs font-semibold text-slate-600">
                Heap: {formatBytes(performance.memory.heapUsedBytes)} / {formatBytes(performance.memory.heapTotalBytes)}
              </p>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-orange-500 transition-all"
                  style={{ width: `${Math.min(100, Math.round((performance.memory.heapUsedBytes / Math.max(1, performance.memory.heapLimitBytes)) * 100))}%` }}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">
                Heap Limit: {formatBytes(performance.memory.heapLimitBytes)} · External: {formatBytes(performance.memory.externalBytes)}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wide text-slate-500">Server RAM Usage</span>
                <Server size={17} className="text-blue-600" />
              </div>
              <p className="mt-2 text-2xl font-black text-slate-900">
                {formatBytes(performance.ram.usedBytes)} <span className="text-sm font-bold text-slate-500">({performance.ram.usedPercent}%)</span>
              </p>
              <p className="mt-1 text-xs font-semibold text-slate-600">
                Total: {formatBytes(performance.ram.totalBytes)} · Free: {formatBytes(performance.ram.freeBytes)}
              </p>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-blue-600 transition-all"
                  style={{ width: `${Math.min(100, performance.ram.usedPercent)}%` }}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">
                Platform: {performance.platform} · Node {performance.nodeVersion}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wide text-slate-500">CPU Usage</span>
                <Cpu size={17} className="text-emerald-600" />
              </div>
              <p className="mt-2 text-2xl font-black text-slate-900">
                {performance.cpu.systemPercent}% <span className="text-sm font-bold text-slate-500">Server</span>
              </p>
              <p className="mt-1 text-xs font-semibold text-slate-600">
                Site Process: {performance.cpu.processPercent}% · Cores: {performance.cpu.cores}
              </p>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all"
                  style={{ width: `${Math.min(100, performance.cpu.systemPercent)}%` }}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">
                Load Avg (1m/5m/15m): {performance.cpu.loadAvg1m} / {performance.cpu.loadAvg5m} / {performance.cpu.loadAvg15m}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-500">
            <span>Process Uptime: <strong className="text-slate-700">{Math.floor(performance.uptimeSeconds / 3600)}h {Math.floor((performance.uptimeSeconds % 3600) / 60)}m {performance.uptimeSeconds % 60}s</strong></span>
            <span>Last Refreshed: <strong className="text-slate-700">{new Date(performance.sampledAt).toLocaleString()}</strong></span>
          </div>
        </>
      )}
    </section>}

    {(editing || creating) && <div className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/50 p-4">
      <div className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between"><h3 className="font-black">{editing ? 'Edit User' : 'Create User Account'}</h3><button onClick={() => { setEditing(null); setCreating(false); }} className="rounded-lg p-1 hover:bg-slate-100"><X size={18}/></button></div>
        {editing ? <>
          <input value={editing.name} onChange={event => setEditing({ ...editing, name: event.target.value })} className="w-full rounded-lg border border-slate-200 p-3" placeholder="Name"/>
          <input value={editing.email} onChange={event => setEditing({ ...editing, email: event.target.value })} className="w-full rounded-lg border border-slate-200 p-3" placeholder="Email"/>
          <select value={editing.role === 'Administrator' ? 'administrator' : editing.role === 'Manager' ? 'manager' : editing.role === 'Editor' ? 'editor' : 'member'} onChange={event => { const role = event.target.value as AppRole; setEditing({ ...editing, role: role === 'administrator' ? 'Administrator' : role === 'manager' ? 'Manager' : role === 'editor' ? 'Editor' : 'Member' }); }} className="w-full rounded-lg border border-slate-200 p-3">{(['member', 'editor', 'manager', 'administrator'] as AppRole[]).map(role => <option key={role} value={role}>{role.charAt(0).toUpperCase() + role.slice(1)}</option>)}</select>
          <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">Account status: {editing.status}. Use Disable Account to block access while preserving its records.</p>
          <button onClick={save} className="w-full rounded-lg bg-orange-600 p-3 font-black text-white">Save User</button>
        </> : <>
          <input value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} placeholder="Name" className="w-full rounded-lg border border-slate-200 p-3"/>
          <input value={form.email} onChange={event => setForm({ ...form, email: event.target.value })} placeholder="Email" className="w-full rounded-lg border border-slate-200 p-3"/>
          <input type="password" value={form.password} onChange={event => setForm({ ...form, password: event.target.value })} placeholder="Temporary password" className="w-full rounded-lg border border-slate-200 p-3"/>
          <select value={form.role} onChange={event => setForm({ ...form, role: event.target.value as AppRole })} className="w-full rounded-lg border border-slate-200 p-3">{(['member', 'editor', 'manager', 'administrator'] as AppRole[]).map(role => <option key={role} value={role}>{role.charAt(0).toUpperCase() + role.slice(1)}</option>)}</select>
          <button onClick={create} className="w-full rounded-lg bg-orange-600 p-3 font-black text-white">Create Account</button>
        </>}
      </div>
    </div>}
  </div>;
};
