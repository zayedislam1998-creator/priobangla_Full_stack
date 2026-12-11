import React, { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  Facebook,
  Heart,
  Home,
  Image,
  Info,
  Instagram,
  Languages,
  LayoutDashboard,
  List,
  LogIn,
  Mail,
  Menu,
  Search,
  Send,
  Twitter,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { Page, User, MenuItem } from '../types';

import Button from './ui/Button';
import NavMenu from './NavMenu';
import { defaultNavItems } from '../lib/navConfig';
import { useNavigation } from '../lib/NavigationContext';
import { contentService } from '../services/contentService';
import { eventRepository } from '../services/eventRepository';
import { postEngine } from '../services/postEngine';
import { projectRepository } from '../services/projectRepository';
import { useSiteData } from '../hooks/useSiteData';

interface LayoutProps {
  children: React.ReactNode;
  currentPage: Page;
  onNavigate: (page: Page) => void;
  user?: User | null;
  authStatus: 'booting' | 'anonymous' | 'authenticated';
  onDashboardIntent: () => void;
  onPageIntent: (page: Page) => void;
  onLogin: (user: User) => void;
  onLogout: () => void;
}

const Layout: React.FC<LayoutProps> = ({
  children,
  currentPage,
  onNavigate,
  user,
  authStatus,
  onDashboardIntent,
  onPageIntent,
  onLogin,
  onLogout,
}) => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const [isAnnouncementVisible, setIsAnnouncementVisible] = useState(true);
  const [isScrolled, setIsScrolled] = useState(false);
  const [email, setEmail] = useState('');
  const [newsletterStatus, setNewsletterStatus] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<Array<{ id: string; title: string; kind: string; path?: string; page?: Page }>>([]);

  const { onNavigatePath } = useNavigation();
  const { menus, headerFooter, teams } = useSiteData();
  const teamsRef = useRef(teams);
  teamsRef.current = teams;
  const isDashboard = currentPage === Page.DASHBOARD;
  
  const activeHeaderMenu = menus.menusList.find(m => m.menuId === menus.activeHeaderMenu) || menus.menusList[0];
  const headerNavItems = activeHeaderMenu ? activeHeaderMenu.items : [];

  const activeFooterMenu = menus.menusList.find(m => m.menuId === menus.activeFooterMenu) || menus.menusList[1] || menus.menusList[0];
  const footerNavItems = activeFooterMenu ? activeFooterMenu.items : [];

  useEffect(() => {
    const handleScroll = () => {
      const next = window.scrollY > 20;
      setIsScrolled(current => current === next ? current : next);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleNavClick = (page: Page) => {
    onNavigate(page);
    setIsMobileMenuOpen(false);
    // Route rendering already starts at the top; keep navigation immediate so
    // it does not compete with the next page's media and layout work.
    window.scrollTo(0, 0);
  };

  const handleNewsletterSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setEmail('');
    setNewsletterStatus('Thanks for subscribing.');
  };

  useEffect(() => {
    const term = searchQuery.trim().toLowerCase();
    if (term.length < 2) {
      setSearchResults(current => (current.length ? [] : current));
      setSearching(current => (current ? false : current));
      return;
    }
    let active = true;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const [projectsPage, eventsPage, posts] = await Promise.all([
          projectRepository.list().catch(() => ({ items: [] })),
          eventRepository.list({ mode: 'all', limit: 24 }).catch(() => ({ items: [] })),
          postEngine.listPublic(30).catch(() => []),
        ]);
        if (!active) return;
        const matches: Array<{ id: string; title: string; kind: string; path?: string; page?: Page }> = [];
        for (const p of projectsPage.items) {
          if (`${p.title} ${p.description}`.toLowerCase().includes(term)) {
            matches.push({
              id: 'prj-' + p.id,
              title: p.title,
              kind: 'Project',
              path: p.kind === 'MEDICAL_SUPPORT' ? '/projects/medical-support' : `/projects/${p.slug}`,
            });
          }
        }
        for (const ev of eventsPage.items) {
          if (`${ev.title} ${ev.location} ${ev.description}`.toLowerCase().includes(term)) {
            matches.push({ id: 'evt-' + ev.id, title: ev.title, kind: 'Event', page: Page.EVENTS });
          }
        }
        for (const post of posts) {
          if (`${post.title} ${post.excerpt}`.toLowerCase().includes(term)) {
            matches.push({ id: 'post-' + post.id, title: post.title, kind: 'Article', path: `/articles/${post.slug}` });
          }
        }
        for (const member of teamsRef.current) {
          if (`${member.name} ${member.role} ${member.category}`.toLowerCase().includes(term)) {
            matches.push({ id: 'team-' + member.id, title: `${member.name} · ${member.role}`, kind: 'Team', page: Page.OUR_TEAMS });
          }
        }
        setSearchResults(matches.slice(0, 10));
      } finally {
        if (active) setSearching(false);
      }
    }, 220);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [searchQuery]);

  const handleSearchSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setSearchOpen(true);
    if (searchResults[0]) {
      const first = searchResults[0];
      setSearchOpen(false);
      if (first.path) onNavigatePath(first.path);
      else if (first.page) handleNavClick(first.page);
    }
  };

  return (
    <div className="app-shell pb-20 md:pb-0">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[120] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-slate-900"
      >
        Skip to main content
      </a>

      {!isDashboard && headerFooter.announcementEnabled && (
        <div className="announcement-bar relative overflow-hidden bg-slate-900 border-b border-brand-500/30 px-4 py-2.5 text-xs text-white">
          <div className="absolute inset-0 bg-gradient-to-r from-brand-900/40 via-brand-600/20 to-brand-900/40 opacity-50"></div>
          
          <div className="container relative flex items-center justify-center">
            <div className="flex items-center gap-3">
              <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-brand-500"></span>
              </span>
              <p className="font-bold tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-white to-amber-200 uppercase text-sm drop-shadow-sm">
                {headerFooter.announcementText}
              </p>
              <span className="relative flex h-3 w-3 hidden sm:flex">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-brand-500"></span>
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 1. TOP BAR (Non-Sticky, Branding & Actions) */}
      {!isDashboard && (
        <div className="hidden xl:block w-full bg-slate-50 border-b border-slate-200/60">
          <div className="public-page-inset w-full">
            <div className="flex h-20 items-center justify-between gap-6">
              
              {/* Logo & Branding */}
              <div className="flex items-center gap-4">
                <button onClick={() => handleNavClick(Page.HOME)} className="group flex items-center gap-3.5 focus-visible:outline-none">
                  {/* Grand White Rounded Emblem Background with Prominent Logo */}
                  <div className="relative z-10 flex shrink-0 items-center justify-center -mt-7 pt-1.5 px-1 pb-1 w-[70px] rounded-t-[34px] rounded-b-lg bg-white shadow-[0_6px_20px_rgba(0,0,0,0.18)] border border-slate-200/80 border-t-white transition-all duration-300 group-hover:scale-[1.03]">
                    <span className="flex h-[98px] w-[66px] items-center justify-center">
                      <img
                        src="/images/prio-bangla-logo-cutout.png"
                        alt="Prio Bangla"
                        className="h-full w-full object-contain"
                      />
                    </span>
                  </div>
                  <div className="hidden translate-y-1 text-left xl:block">
                    <p className="font-heading text-2xl font-bold leading-none text-slate-900">{headerFooter.siteName}</p>
                    <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.13em] text-brand-600">
                      {headerFooter.siteTagline}
                    </p>
                  </div>
                </button>
              </div>

              {/* Search Bar */}
              <div className="relative min-w-0 flex-1 max-w-3xl">
                <form
                  onSubmit={handleSearchSubmit}
                  className="relative flex items-center w-full h-11 rounded-full bg-white border border-slate-200 shadow-inner overflow-hidden focus-within:ring-2 focus-within:ring-brand-500/20 focus-within:border-brand-500 transition-all"
                >
                  <div className="pl-4 pr-2 text-slate-400">
                    <Search size={18} />
                  </div>
                  <input 
                    type="search"
                    value={searchQuery}
                    onFocus={() => setSearchOpen(true)}
                    onBlur={() => window.setTimeout(() => setSearchOpen(false), 180)}
                    onChange={event => {
                      setSearchQuery(event.target.value);
                      setSearchOpen(true);
                    }}
                    placeholder="Search for events, projects, teams, articles..." 
                    className="min-w-0 flex-1 h-full bg-transparent outline-none text-sm text-slate-700 placeholder:text-slate-400"
                  />
                  <button type="submit" className="h-full px-6 bg-brand-50 text-brand-700 font-semibold text-sm hover:bg-brand-100 transition-colors border-l border-slate-200">
                    Search
                  </button>
                </form>
                {searchOpen && searchQuery.trim().length >= 2 && (
                  <div className="absolute left-0 right-0 top-12 z-[120] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
                    {searching ? (
                      <p className="px-4 py-3 text-xs font-semibold text-slate-500">Searching…</p>
                    ) : searchResults.length === 0 ? (
                      <p className="px-4 py-3 text-xs font-semibold text-slate-500">No matching projects, events, articles, or team members.</p>
                    ) : (
                      <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                        {searchResults.map(item => (
                          <li key={item.id}>
                            <button
                              type="button"
                              onMouseDown={event => {
                                event.preventDefault();
                                setSearchOpen(false);
                                setSearchQuery('');
                                if (item.path) onNavigatePath(item.path);
                                else if (item.page) handleNavClick(item.page);
                              }}
                              className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-orange-50"
                            >
                              <span className="truncate text-sm font-bold text-slate-800">{item.title}</span>
                              <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-slate-600">
                                {item.kind}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              {/* Social Icons & Actions */}
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2 border-r border-slate-200 pr-4">
                  <a href="https://www.facebook.com/priobangla" target="_blank" rel="noopener noreferrer" aria-label="Visit Prio Bangla on Facebook" className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1877F2]/10 text-[#1877F2] hover:bg-[#1877F2] hover:text-white transition-colors shadow-sm"><Facebook size={16} /></a>
                  <a href={headerFooter.socialLinks.twitter || "#"} target="_blank" rel="noopener noreferrer" className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1DA1F2]/10 text-[#1DA1F2] hover:bg-[#1DA1F2] hover:text-white transition-colors shadow-sm"><Twitter size={16} /></a>
                  <a href={headerFooter.socialLinks.instagram || "#"} target="_blank" rel="noopener noreferrer" className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E1306C]/10 text-[#E1306C] hover:bg-[#E1306C] hover:text-white transition-colors shadow-sm"><Instagram size={16} /></a>
                </div>

                {authStatus === 'booting' ? (
                  <div className="hidden h-9 w-24 animate-pulse rounded-xl bg-slate-200 sm:block" aria-label="Restoring session" />
                ) : !user ? (
                  <Button variant="primary" size="sm" className="hidden sm:inline-flex bg-gradient-to-r from-red-600 to-red-500 text-white border-none shadow-[0_4px_14px_rgba(220,38,38,0.35)] hover:shadow-[0_6px_20px_rgba(220,38,38,0.45)] transition-all hover:-translate-y-0.5 rounded-xl" onClick={() => handleNavClick(Page.LOGIN)}>
                    <LogIn size={16} className="mr-1.5" /> Login
                  </Button>
                ) : (
                  <Button variant="primary" size="sm" className="hidden sm:inline-flex bg-gradient-to-r from-red-600 to-red-500 text-white border-none shadow-[0_4px_14px_rgba(220,38,38,0.35)] hover:shadow-[0_6px_20px_rgba(220,38,38,0.45)] transition-all hover:-translate-y-0.5 rounded-xl" onPointerEnter={onDashboardIntent} onFocus={onDashboardIntent} onTouchStart={onDashboardIntent} onClick={() => handleNavClick(Page.DASHBOARD)}>
                    <LayoutDashboard size={16} className="mr-1.5" /> Profile
                  </Button>
                )}
              </div>

            </div>
          </div>
        </div>
      )}

      {/* 2. BOTTOM BAR (Sticky Menu) — public navigation only; hidden inside the dashboard */}
      {!isDashboard && (
      <div className={`sticky z-50 w-full transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${isScrolled ? 'top-4 px-4 sm:px-6' : 'top-0 bg-white shadow-sm'}`}>
        <div className={`mx-auto w-full transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            isScrolled 
              ? 'bg-white/95 backdrop-blur-md shadow-[0_8px_30px_rgb(0,0,0,0.08)] border border-slate-200/60 rounded-full px-4 sm:px-6 lg:px-6' 
              : 'public-page-inset'
          }`}>
          <div className={`flex items-center justify-between transition-all duration-500 ${isScrolled ? 'h-14 lg:h-16' : 'h-[3.5rem] lg:h-14'}`}>
            
            {/* Mobile Branding (only visible on mobile) */}
            <div className="flex min-w-0 xl:hidden items-center">
              <button onClick={() => handleNavClick(Page.HOME)} className="flex items-center gap-2">
                <span className="relative z-10 flex h-16 w-10 shrink-0 items-center justify-center">
                  <img
                    src="/images/prio-bangla-logo-cutout.png"
                    alt="Prio Bangla"
                    className="h-full w-full object-contain drop-shadow-[0_5px_6px_rgba(15,23,42,0.18)]"
                  />
                </span>
                <span className="translate-y-0.5 text-left">
                  <span className="block font-heading text-sm font-bold leading-none text-slate-900">{headerFooter.siteName}</span>
                  <span className="mt-1 block text-[8px] font-bold uppercase leading-none tracking-[0.08em] text-brand-600">{headerFooter.siteTagline}</span>
                </span>
              </button>
            </div>

            {/* Categories & Main Nav */}
            <div className="hidden xl:grid xl:grid-cols-[1fr_auto_1fr] items-center gap-4 w-full">
              
              {/* Categories Dropdown Button */}
              <div className="relative group justify-self-start">
                <button className="flex items-center gap-2 bg-slate-100 group-hover:bg-slate-200 text-slate-800 px-3 py-2 rounded-full font-heading font-bold text-sm transition-colors border-none flex-shrink-0 outline-none">
                  <List size={18} />
                  Categories
                  <ChevronDown size={14} className="ml-1 text-slate-500" />
                </button>
                <div className="absolute top-full left-0 mt-2 min-w-[240px] bg-white rounded-xl shadow-xl border border-slate-100 py-2 opacity-0 invisible translate-y-2 group-hover:opacity-100 group-hover:visible group-hover:translate-y-0 transition-all duration-200 ease-out z-[100]">
                  {headerNavItems.map((item, idx) => (
                    <NavMenu
                      key={idx}
                      item={item}
                      currentPage={currentPage}
                      onNavigate={onNavigate}
                      onIntent={onPageIntent}
                      depth={1}
                    />
                  ))}
                </div>
              </div>

              {/* Centered Main Navigation Links */}
              <nav className="flex items-center justify-center gap-0.5 xl:gap-1 z-[90] justify-self-center">
                {headerNavItems.map((item, idx) => (
                  <NavMenu
                    key={idx}
                    item={item}
                    currentPage={currentPage}
                    onNavigate={onNavigate}
                    onIntent={onPageIntent}
                    depth={0}
                  />
                ))}
              </nav>

              {/* Donate Button in Bottom Row */}
              <Button variant="primary" className="justify-self-end hidden lg:inline-flex bg-gradient-to-r from-orange-500 to-orange-400 text-white border-none shadow-[0_4px_14px_rgba(249,115,22,0.35)] hover:shadow-[0_8px_25px_rgba(249,115,22,0.5)] transition-all duration-300 hover:-translate-y-1 hover:scale-105 font-bold rounded-full px-5 h-10 flex-shrink-0" onClick={() => handleNavClick(Page.DONATE)}>
                <Heart size={16} className="mr-2" /> Donate Now
              </Button>
            </div>

            {/* Mobile Search, Donate & Menu Buttons */}
            <div className="flex shrink-0 xl:hidden items-center gap-1.5 pl-2">
              <Button
                variant="outline"
                size="icon"
                onClick={() => setMobileSearchOpen(prev => !prev)}
                aria-label="Toggle mobile search"
                className="border-slate-200 text-slate-700 bg-white"
              >
                {mobileSearchOpen ? <X size={18} /> : <Search size={18} />}
              </Button>
              <Button variant="primary" size="sm" className="bg-gradient-to-r from-orange-500 to-orange-400 text-white border-none shadow-[0_4px_10px_rgba(249,115,22,0.3)] px-3" onClick={() => handleNavClick(Page.DONATE)}>
                <Heart size={14} />
              </Button>
              <Button variant="outline" size="icon" onClick={() => setIsMobileMenuOpen((prev) => !prev)} aria-label="Open menu" className="border-slate-200 text-slate-700 bg-white">
                {isMobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
              </Button>
            </div>

          </div>

          {/* Mobile App-Style Live Search Bar Drawer */}
          {mobileSearchOpen && (
            <div className="border-t border-slate-100 pb-3 pt-2.5 xl:hidden">
              <form
                onSubmit={event => {
                  handleSearchSubmit(event);
                  setMobileSearchOpen(false);
                }}
                className="relative flex h-10 w-full items-center overflow-hidden rounded-full border border-slate-200 bg-slate-50 focus-within:border-brand-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-brand-500/20"
              >
                <div className="pl-3.5 pr-2 text-slate-400">
                  <Search size={16} />
                </div>
                <input
                  type="search"
                  autoFocus
                  value={searchQuery}
                  onChange={event => {
                    setSearchQuery(event.target.value);
                    setSearchOpen(true);
                  }}
                  placeholder="Search events, projects, teams, articles..."
                  className="h-full min-w-0 flex-1 bg-transparent text-xs font-medium text-slate-800 outline-none placeholder:text-slate-400"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="px-2.5 text-slate-400 hover:text-slate-600"
                  >
                    <X size={14} />
                  </button>
                )}
              </form>
              {searchQuery.trim().length >= 2 && (
                <div className="mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">
                  {searching ? (
                    <p className="px-3.5 py-2.5 text-xs font-semibold text-slate-500">Searching…</p>
                  ) : searchResults.length === 0 ? (
                    <p className="px-3.5 py-2.5 text-xs font-semibold text-slate-500">No matching results found.</p>
                  ) : (
                    <ul className="max-h-60 divide-y divide-slate-100 overflow-y-auto">
                      {searchResults.map(item => (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setMobileSearchOpen(false);
                              setSearchOpen(false);
                              setSearchQuery('');
                              if (item.path) onNavigatePath(item.path);
                              else if (item.page) handleNavClick(item.page);
                            }}
                            className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left hover:bg-orange-50"
                          >
                            <span className="truncate text-xs font-bold text-slate-800">{item.title}</span>
                            <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-slate-600">
                              {item.kind}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      )}

      {!isDashboard && isMobileMenuOpen && (
        <div className="fixed inset-0 z-[70] xl:hidden">
          <button
            className="absolute inset-0 bg-slate-900/55 backdrop-blur-sm"
            onClick={() => setIsMobileMenuOpen(false)}
            aria-label="Close menu"
          />
          <div className="absolute inset-y-0 right-0 flex w-full max-w-[320px] flex-col bg-white shadow-2xl animate-fade-in-soft">
            <div className="flex h-16 items-center justify-between border-b border-slate-100 px-4">
              <p className="font-heading text-base font-bold text-slate-900">Navigation</p>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setIsMobileMenuOpen(false)}
                aria-label="Close menu"
              >
                <X size={18} />
              </Button>
            </div>

            <div className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain p-4">
              {authStatus === 'booting' ? (
                <div className="mb-2 h-10 w-full animate-pulse rounded-xl bg-slate-100" aria-label="Restoring session" />
              ) : user ? (
                <Button
                  className="mb-2 w-full justify-start"
                  variant="primary"
                  size="md"
                  onPointerEnter={onDashboardIntent}
                  onFocus={onDashboardIntent}
                  onTouchStart={onDashboardIntent}
                  onClick={() => handleNavClick(Page.DASHBOARD)}
                >
                  <LayoutDashboard size={17} className="mr-2" />
                  Dashboard
                </Button>
              ) : (
                <Button
                  className="mb-2 w-full justify-start"
                  variant="outline"
                  size="md"
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    handleNavClick(Page.LOGIN);
                  }}
                >
                  <LogIn size={17} className="mr-2" />
                  Login / Register
                </Button>
              )}

              {headerNavItems.map((item) => {
                const isActive = item.page && currentPage === item.page;
                return (
                  <button
                    key={item.label}
                    onClick={() => {
                      if (item.page) handleNavClick(item.page);
                      else if (item.url && /^https?:\/\//i.test(item.url)) window.location.assign(item.url);
                    }}
                    className={`flex w-full items-center rounded-xl px-4 py-3 text-sm font-semibold ${
                      isActive
                        ? 'bg-brand-50 text-brand-700'
                        : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}

              {user && (
                <Button
                  variant="ghost"
                  size="md"
                  className="mt-3 w-full justify-start text-danger hover:bg-red-50 hover:text-danger"
                  onClick={onLogout}
                >
                  Logout
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      <main id="main-content" className="w-full flex-1">{children}</main>

      {!isDashboard && (
        <>
          <div className="fixed bottom-0 left-0 right-0 z-50 border-t border-slate-200 bg-white/95 backdrop-blur md:hidden">
            <div className="grid h-[4.5rem] grid-cols-5 items-center px-1">
              {[
                { page: Page.HOME, icon: <Home size={20} />, label: 'Home' },
                { page: Page.EVENTS, icon: <Calendar size={20} />, label: 'Events' },
              ].map((item) => (
                <button
                  key={item.label}
                  onClick={() => handleNavClick(item.page)}
                  className={`flex flex-col items-center justify-center text-[10px] font-semibold ${
                    currentPage === item.page ? 'text-brand-700' : 'text-slate-500'
                  }`}
                >
                  {item.icon}
                  {item.label}
                </button>
              ))}

              <div className="relative flex justify-center">
                <button
                  onClick={() => handleNavClick(user ? Page.DASHBOARD : Page.DONATE)}
                  onPointerEnter={user ? onDashboardIntent : undefined}
                  onFocus={user ? onDashboardIntent : undefined}
                  onTouchStart={user ? onDashboardIntent : undefined}
                  disabled={authStatus === 'booting'}
                  className="fab-ring absolute -top-7 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-glow-lg"
                >
                  {user ? <LayoutDashboard size={22} /> : <Heart size={22} fill="currentColor" />}
                </button>
              </div>

              <button
                onClick={() => handleNavClick(Page.GALLERY)}
                className={`flex flex-col items-center justify-center text-[10px] font-semibold ${
                  currentPage === Page.GALLERY ? 'text-brand-700' : 'text-slate-500'
                }`}
              >
                <Image size={20} />
                Gallery
              </button>

              <button
                onClick={() => setIsMobileMenuOpen(true)}
                className="flex flex-col items-center justify-center text-[10px] font-semibold text-slate-500"
              >
                <Menu size={20} />
                Menu
              </button>
            </div>
          </div>

          <footer className="relative mt-auto overflow-hidden bg-slate-900 text-white">
            {/* Background decoration */}
            <div className="absolute inset-0 bg-slate-500 opacity-5"></div>
            <div className="absolute -top-[20%] -left-[10%] h-[500px] w-[500px] rounded-full bg-brand-500/20 blur-[100px] pointer-events-none"></div>
            <div className="absolute -bottom-[20%] -right-[10%] h-[400px] w-[400px] rounded-full bg-blue-500/20 blur-[100px] pointer-events-none"></div>

            <div className="public-page-inset relative z-10 py-6 md:py-12">
              <div className="grid gap-6 md:grid-cols-12 md:gap-8 lg:gap-12">
                <div className="space-y-4 md:col-span-4 lg:col-span-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-600 text-sm font-black text-white shadow-lg shadow-brand-500/30">
                      PB
                    </div>
                    <div>
                      <p className="font-heading text-xl font-bold leading-none text-white">Prio Bangla</p>
                      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-brand-300">
                        Community Arts
                      </p>
                    </div>
                  </div>
                  <p className="mt-4 text-sm leading-relaxed text-slate-300">
                    A non-profit 501(c)3 based in Arlington, Virginia preserving cultural heritage through arts, music, and community events.
                  </p>
                  
                  <div className="pt-4">
                    <Button variant="primary" onClick={() => handleNavClick(Page.DONATE)} className="shadow-lg shadow-brand-500/20">
                      <Heart size={16} className="mr-2" /> Support Us
                    </Button>
                  </div>
                </div>

                <div className="md:col-span-4 lg:col-span-4 grid grid-cols-2 gap-6">
                  <div>
                    <h3 className="mb-4 text-xs font-bold uppercase tracking-[0.15em] text-white">Explore</h3>
                    <ul className="space-y-3 text-sm text-slate-400">
                      {footerNavItems.map((item, idx) => (
                        <li key={idx}>
                          <button onClick={() => {
                      if (item.page) handleNavClick(item.page);
                      else if (item.url && /^https?:\/\//i.test(item.url)) window.location.assign(item.url);
                    }} className="transition-colors hover:text-brand-300">
                            {item.label}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="mb-4 text-xs font-bold uppercase tracking-[0.15em] text-white">Contact</h3>
                    <ul className="space-y-3 text-sm text-slate-400">
                      <li>Arlington, VA 22204</li>
                      <li>
                        <a href="mailto:info@priobangla.org" className="transition-colors hover:text-brand-300">
                          info@priobangla.org
                        </a>
                      </li>
                      <li>
                        <button onClick={() => handleNavClick(Page.CONTACT)} className="transition-colors hover:text-brand-300">
                          Contact Form
                        </button>
                      </li>
                    </ul>
                  </div>
                </div>

                <div className="md:col-span-4 lg:col-span-4">
                  <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-white/5 p-6 shadow-2xl backdrop-blur-md transition-transform duration-300 hover:-translate-y-1 hover:border-white/20 hover:bg-white/10">
                    <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-brand-500/20 blur-[30px] pointer-events-none"></div>
                    <div className="relative z-10">
                      <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.15em] text-white">
                        <Mail size={16} className="text-brand-400" /> Newsletter
                      </h3>
                      <p className="mt-2 text-xs leading-relaxed text-slate-300">
                        Join our community to stay updated on events, workshops, and cultural celebrations.
                      </p>
                      <form onSubmit={handleNewsletterSubmit} className="mt-4 space-y-3">
                        <div className="relative">
                          <input
                            type="email"
                            value={email}
                            onChange={(event) => setEmail(event.target.value)}
                            placeholder="Your email address"
                            required
                            className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 pl-4 pr-12 text-sm text-white placeholder:text-slate-500 outline-none transition-all focus:border-brand-500 focus:bg-black/40 focus:ring-1 focus:ring-brand-500"
                          />
                          <button
                            type="submit"
                            className="absolute right-1 top-1 bottom-1 flex w-10 items-center justify-center rounded-lg bg-brand-600 text-white transition-colors hover:bg-brand-500"
                          >
                            <Send size={14} />
                          </button>
                        </div>
                        {newsletterStatus && (
                          <p aria-live="polite" className="text-xs font-medium text-emerald-400">
                            {newsletterStatus}
                          </p>
                        )}
                      </form>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-8 md:mt-12 flex flex-col items-center justify-between border-t border-white/10 pt-5 md:pt-6 text-center text-xs text-slate-500 md:flex-row md:text-left">
                <p>{headerFooter.footerText}</p>
                <div className="mt-4 flex gap-4 md:mt-0">
                  <a href="#" className="transition-colors hover:text-white">Privacy Policy</a>
                  <a href="#" className="transition-colors hover:text-white">Terms of Service</a>
                </div>
              </div>
            </div>
          </footer>
        </>
      )}
    </div>
  );
};

export default Layout;
