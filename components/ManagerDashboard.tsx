import { LibraryProvider } from '../hooks/useMediaLibrary';
import React, { Suspense, useEffect, useRef, useState } from 'react';
import {
  Bell, CalendarDays, ChevronDown, FileText, FolderKanban, FolderOpen, Globe, Home, Image as ImageIcon, Inbox,
  LayoutDashboard, LayoutTemplate, LogOut, Menu, Newspaper, Package, Settings, ShieldCheck, Users, X,
} from 'lucide-react';
import { Page, type User } from '../types';
import { useNavigation } from '../lib/NavigationContext';
import { authService } from '../services/authService';
import { adminSettingsService, type PermissionArea } from '../services/adminSettingsService';
import { syncClient, type SyncStatus } from '../services/syncClient';

const MenuManager = React.lazy(() => import('./manager/MenuManager').then(module => ({ default: module.MenuManager })));
const ProjectsManager = React.lazy(() => import('./manager/ProjectsManager').then(module => ({ default: module.ProjectsManager })));
const EventManager = React.lazy(() => import('./manager/EventManager').then(module => ({ default: module.EventManager })));
const AlbumManager = React.lazy(() => import('./manager/AlbumManager').then(module => ({ default: module.AlbumManager })));
const MediaManager = React.lazy(() => import('./manager/MediaManager').then(module => ({ default: module.MediaManager })));
const GalleryManager = React.lazy(() => import('./manager/GalleryManager').then(module => ({ default: module.GalleryManager })));
const MembersManager = React.lazy(() => import('./manager/MembersManager').then(module => ({ default: module.MembersManager })));
const InboxManager = React.lazy(() => import('./manager/InboxManager').then(module => ({ default: module.InboxManager })));
const SettingsManager = React.lazy(() => import('./manager/SettingsManager').then(module => ({ default: module.SettingsManager })));
const ContentManager = React.lazy(() => import('./manager/ContentManager').then(module => ({ default: module.ContentManager })));
const MembershipManager = React.lazy(() => import('./manager/MembershipManager').then(module => ({ default: module.MembershipManager })));
const VisualStudio = React.lazy(() => import('./manager/VisualStudio'));
const PageSectionManager = React.lazy(() => import('./manager/PageSectionManager').then(module => ({ default: module.PageSectionManager })));
const PostManager = React.lazy(() => import('./manager/PostManager').then(module => ({ default: module.PostManager })));

type Tab = 'overview' | 'menus' | 'projects' | 'events' | 'cms' | 'posts' | 'visual' | 'page-sections' | 'ui-builder' | 'packages' | 'members' | 'inbox' | 'file-manager' | 'photo-gallery' | 'video-gallery' | 'settings';
type Notice = { message: string; type: 'success' | 'info' | 'error' };
interface Props { user: User; onLogout: () => void }

const titles: Record<Tab, string> = {
  overview: 'Control Panel', events: 'Events', projects: 'Projects', menus: 'Navigation Menus', cms: 'Site Content', posts: 'Post Engine', visual: 'Visual Builder', 'page-sections': 'Page Sections CMS', 'ui-builder': 'Legacy UI Builder', packages: 'Membership', members: 'People & Teams', inbox: 'Inbox & Support',
  'file-manager': 'Smart File Manager', 'photo-gallery': 'Photo Gallery',
  'video-gallery': 'Video Gallery', settings: 'Settings',
};

const tabAreas: Record<Tab, PermissionArea> = {
  overview: 'dashboard',
  inbox: 'dashboard',
  cms: 'content',
  events: 'content',
  projects: 'content',
  menus: 'content',
  posts: 'posts',
  visual: 'pageSections', 'page-sections': 'pageSections',
  'ui-builder': 'builder',
  packages: 'packages',
  members: 'people',
  'file-manager': 'builder',
  'photo-gallery': 'builder',
  'video-gallery': 'builder',
  settings: 'settings',
};

const tabOrder: Tab[] = ['overview', 'inbox', 'cms', 'menus', 'events', 'projects', 'posts', 'visual', 'page-sections', 'ui-builder', 'packages', 'members', 'settings', 'file-manager', 'photo-gallery', 'video-gallery'];

const FeatureLoading = () => <div className="grid min-h-[360px] place-items-center rounded-2xl border bg-white"><div className="text-center"><div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-orange-100 border-t-orange-600"/><p className="mt-3 text-sm font-bold text-slate-400">Loading feature…</p></div></div>;
const AccessDenied = () => <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5"><h2 className="text-lg font-black text-amber-900">Access restricted</h2><p className="mt-1 text-sm font-semibold text-amber-700">Your current dashboard role does not have permission to open this workspace.</p></div>;

const ManagerDashboard: React.FC<Props> = ({ user, onLogout }) => {
  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(true);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [counts, setCounts] = useState({ members: 0, packages: 0 });
  const [permissions, setPermissions] = useState<PermissionArea[]>([]);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() => syncClient.getStatus());

  useEffect(() => syncClient.subscribeStatus(setSyncStatus), []);

  const { onNavigate } = useNavigation();
  const noticeTimerRef = useRef<number | undefined>(undefined);
  const notify = (message: string, type: Notice['type'] = 'success') => {
    window.clearTimeout(noticeTimerRef.current);
    setNotice({ message, type });
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 3500);
  };
  useEffect(() => () => window.clearTimeout(noticeTimerRef.current), []);

  useEffect(() => {
    const showCmsError = (event: Event) => notify((event as CustomEvent<string>).detail, 'error');
    window.addEventListener('prio-cms-error', showCmsError);
    return () => window.removeEventListener('prio-cms-error', showCmsError);
  }, []);

  const canOpenTab = (tab: Tab) => adminSettingsService.canAccess(permissions, user.role, tabAreas[tab]);
  const firstAllowedTab = () => tabOrder.find(canOpenTab) || 'overview';

  const loadTabData = async (tab: Tab) => {
    if (!canOpenTab(tab)) return;
    if (tab === 'overview') {
      const [members, packages] = await Promise.all([
        canOpenTab('members') ? authService.getAllUsers() : Promise.resolve([]),
        canOpenTab('packages') ? authService.getPackages() : Promise.resolve([]),
      ]);
      setCounts({ members: members.length, packages: packages.length });
      return;
    }
    // Every feature owns its reads; opening CMS only mounts ContentManager.
    if (tab !== 'cms') return;
    return;
  };

  useEffect(() => { loadTabData(activeTab).catch(error => notify(error instanceof Error ? error.message : 'Feature loading failed', 'error')); }, [activeTab, permissions]);
  useEffect(() => {
    let active = true;
    const refreshPermissions = () => { void adminSettingsService.getMyPermissions().then(value => { if (active) setPermissions(value); }).catch(() => { if (active) setPermissions([]); }); };
    refreshPermissions();
    const onPolicyChange = () => refreshPermissions();
    window.addEventListener(adminSettingsService.changeEvent, onPolicyChange);
    return () => { active = false; window.removeEventListener(adminSettingsService.changeEvent, onPolicyChange); };
  }, []);
  useEffect(() => {
    if (canOpenTab(activeTab)) return;
    const nextTab = firstAllowedTab();
    if (nextTab !== activeTab) setActiveTab(nextTab);
  }, [activeTab, permissions, user.role]);
  useEffect(() => {
    if (['photo-gallery', 'video-gallery'].includes(activeTab)) setGalleryOpen(true);
  }, [activeTab]);

  const selectTab = (tab: Tab) => {
    if (activeTab === 'visual' && tab !== activeTab && !window.dispatchEvent(new Event('visual-leave', { cancelable: true }))) return;
    if (!canOpenTab(tab)) {
      notify('This role does not have access to that workspace.', 'error');
      return;
    }
    setActiveTab(tab); setMobileOpen(false);
  };
  const navButton = (tab: Tab, label: string, icon: React.ReactNode) => {
    if (!canOpenTab(tab)) return null;
    const active = activeTab === tab;
    return <button key={tab} onClick={() => selectTab(tab)} className={`group relative flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium transition ${active ? 'bg-white/10 font-semibold text-white' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}>
      {active && <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-orange-500" />}
      <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-md transition [&>svg]:h-4 [&>svg]:w-4 ${active ? 'bg-orange-500/20 text-orange-400' : 'bg-white/5 text-slate-400 group-hover:text-slate-200'}`}>{icon}</span>
      <span className="truncate">{label}</span>
    </button>;
  };
  const navGroupLabel = (label: string, first = false) => <p className={`flex items-center gap-2 px-2.5 pb-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500 ${first ? 'pt-1' : 'pt-4'}`}>{label}<span className="h-px flex-1 bg-white/5" /></p>;

  const renderTab = () => {
    if (!canOpenTab(activeTab)) return <AccessDenied/>;
    switch (activeTab) {
      case 'menus': return <MenuManager notify={notify}/>;
      case 'projects': return <ProjectsManager notify={notify}/>;
      case 'events': return <EventManager notify={notify}/>;
      case 'file-manager': return <MediaManager notify={notify}/>;
      case 'photo-gallery': return <AlbumManager key="photo" type="photo" notify={notify}/>;
      case 'video-gallery': return <AlbumManager key="video" type="video" notify={notify}/>;
      case 'ui-builder': return <GalleryManager notify={notify}/>;
      case 'visual': return <VisualStudio canPublish={canOpenTab('cms')}/>;
      case 'page-sections': return <PageSectionManager notify={notify}/>;
      case 'members': return <MembersManager notify={notify}/>;
      case 'inbox': return <InboxManager/>;
      case 'settings': return <SettingsManager notify={notify}/>;
      case 'cms': return <ContentManager notify={notify} allowedModules={['hero', 'pages', 'sections', 'config']}/>;
      case 'posts': return <PostManager user={user} notify={notify}/>;
      case 'packages': return <MembershipManager notify={notify}/>;
      default: return <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
        {canOpenTab('members') && <button onClick={() => selectTab('members')} className="group flex items-center gap-3 rounded-xl border bg-white p-3 text-left transition hover:border-orange-200 hover:shadow-sm"><Users className="text-orange-600" size={20}/><div className="flex-1"><p className="text-xl font-black leading-none">{counts.members}</p><p className="mt-1 text-xs text-slate-500">Member profiles</p></div><span className="text-xs font-black text-slate-300 group-hover:text-orange-600">Open →</span></button>}
        {canOpenTab('packages') && <button onClick={() => selectTab('packages')} className="group flex items-center gap-3 rounded-xl border bg-white p-3 text-left transition hover:border-emerald-200 hover:shadow-sm"><ShieldCheck className="text-emerald-600" size={20}/><div className="flex-1"><p className="text-xl font-black leading-none">{counts.packages}</p><p className="mt-1 text-xs text-slate-500">Membership packages</p></div><span className="text-xs font-black text-slate-300 group-hover:text-emerald-600">Open →</span></button>}
        <div className="flex items-center gap-3 rounded-xl bg-slate-900 p-3 text-white"><LayoutDashboard className="text-orange-400" size={20}/><div><h2 className="text-sm font-black">Smart workspace</h2><p className="mt-1 text-xs text-slate-400">Open only the feature needed for the current task.</p></div></div>
      </div>;
    }
  };

  const showGalleryNav = ['photo-gallery', 'video-gallery'].some(tab => canOpenTab(tab as Tab));
  const sidebar = <aside className="flex h-full flex-col border-r border-white/5 bg-gradient-to-b from-slate-950 via-slate-950 to-slate-900 text-white">
    <div className="flex items-center justify-between gap-2 border-b border-white/5 px-4 py-4"><div className="flex min-w-0 items-center gap-2.5"><div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-orange-500 to-rose-600 text-sm font-black shadow-lg shadow-orange-500/25">{user.name?.[0] || 'A'}</div><div className="min-w-0"><p className="truncate text-sm font-bold leading-tight">{user.name}</p><p className="mt-0.5 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">Control Panel</p></div></div><button className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden" onClick={() => setMobileOpen(false)} aria-label="Close menu"><X size={18}/></button></div>
    <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3 [scrollbar-width:thin]">
      {navGroupLabel('Core', true)}
      {navButton('overview','Overview',<LayoutDashboard size={20}/>)}
      {navButton('inbox','Inbox & Support',<Inbox size={20}/>)}
      {navGroupLabel('Content')}
      {navButton('cms','Site Content',<Globe size={20}/>)}
      {navButton('menus','Navigation Menus',<Menu size={20}/>)}
      {navButton('events','Events',<CalendarDays size={20}/>)}
      {navButton('projects','Projects',<FolderKanban size={20}/>)}
      {navButton('posts','Post Engine',<Newspaper size={20}/>)}
      {navButton('visual','Visual Builder',<LayoutTemplate size={20}/>)}
      {navButton('page-sections','Page Sections CMS',<LayoutTemplate size={20}/>)}
      {navButton('ui-builder','Legacy UI Builder',<Settings size={20}/>)}
      {navButton('file-manager','Smart File Manager',<FileText size={20}/>)}
      {showGalleryNav && <div><button onClick={() => setGalleryOpen(value => !value)} aria-expanded={galleryOpen} className={`group flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[13px] font-medium transition ${['photo-gallery','video-gallery'].includes(activeTab) ? 'font-semibold text-orange-300' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}><span className="flex items-center gap-2.5"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-white/5 text-slate-400 transition group-hover:text-slate-200 [&>svg]:h-4 [&>svg]:w-4"><ImageIcon size={20}/></span>Gallery</span><ChevronDown size={16} className={`transition-transform ${galleryOpen ? 'rotate-180' : ''}`}/></button>{galleryOpen && <div className="ml-5 mt-0.5 space-y-0.5 border-l border-white/10 pl-2">{navButton('photo-gallery','Photo Gallery',<FolderOpen size={20}/>)}{navButton('video-gallery','Video Gallery',<ImageIcon size={20}/>)}</div>}</div>}
      {navGroupLabel('Community')}
      {navButton('members','People & Teams',<Users size={20}/>)}
      {navButton('packages','Membership',<Package size={20}/>)}
      {navGroupLabel('System')}
      {navButton('settings','Settings',<Settings size={20}/>)}
    </nav>
    <div className="border-t border-white/5 p-3"><button onClick={onLogout} className="group flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-rose-300/80 transition hover:bg-rose-500/10 hover:text-rose-200"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-rose-500/10 text-rose-400 [&>svg]:h-4 [&>svg]:w-4"><LogOut size={20}/></span>Sign Out</button></div>
  </aside>;

  return <div className="dashboard-compact min-h-screen bg-slate-50"><div className="fixed bottom-0 left-0 top-0 z-40 hidden w-60 lg:block">{sidebar}</div>{mobileOpen && <div className="fixed inset-0 z-50 bg-slate-950/50 lg:hidden"><div className="h-full w-[84%] max-w-sm">{sidebar}</div></div>}<main className="min-h-screen lg:ml-60"><header className={`sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b bg-white/90 px-3 backdrop-blur lg:px-5 ${activeTab === 'file-manager' ? 'lg:hidden' : ''}`}><div className="flex min-w-0 items-center gap-3"><button className="rounded-xl border p-2 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Menu size={20}/></button><h1 className="truncate text-[15px] font-bold text-slate-900">{titles[activeTab]}</h1><span className="hidden rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500 sm:inline">{user.role}</span></div><div className="flex shrink-0 items-center gap-2">{syncStatus === 'disconnected' && <button type="button" onClick={() => syncClient.reconnect()} className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-100">Live sync paused · Reconnect</button>}<button onClick={() => onNavigate(Page.HOME)} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[13px] font-semibold text-slate-700 shadow-sm transition hover:border-orange-300 hover:text-orange-600" title="View website"><Home size={15}/><span className="hidden sm:inline">View website</span></button><button onClick={() => selectTab('inbox')} disabled={!canOpenTab('inbox')} className="grid h-9 w-9 place-items-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-40" aria-label="Open inbox" title="Inbox & Support"><Bell size={18}/></button></div></header><div className="dashboard-workspace p-2.5 lg:p-3"><Suspense fallback={<FeatureLoading/>}>{renderTab()}</Suspense></div></main>{notice && <div className={`fixed bottom-4 right-4 z-[100] max-w-sm rounded-lg px-3 py-2 text-xs font-bold text-white shadow-xl ${notice.type === 'error' ? 'bg-rose-600' : notice.type === 'info' ? 'bg-blue-600' : 'bg-emerald-600'}`}>{notice.message}</div>}</div>;
};

export default function Dashboard(props: Props) {
  return <LibraryProvider key={props.user.id}><ManagerDashboard {...props}/></LibraryProvider>;
}

