import { VisualPage } from './components/VisualPage';
import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import Layout from './components/Layout';
import { Page, User } from './types';
import { authService } from './services/authService';
import { NavigationContext } from './lib/NavigationContext';
import { pageToPath, pathToRoute } from './lib/routes';
import { markPerformance } from './services/performanceMonitor';
import { contentService } from './services/contentService';
import { sectionService } from './services/sectionService';

const loadUserDashboard = () => import('./components/UserDashboard');
const loadManagerDashboard = () => import('./components/ManagerDashboard');
const loadHomePage = () => import('./components/HomePage');
const AIChatbot = lazy(() => import('./components/AIChatbot'));
const UserDashboard = lazy(loadUserDashboard);
const ManagerDashboard = lazy(loadManagerDashboard);
const LoginPage = lazy(() => import('./components/LoginPage'));
const HomePage = lazy(() => loadHomePage().then(module => ({ default: module.HomePage })));
const RegistrationPage = lazy(() => import('./components/RegistrationPage').then(module => ({ default: module.RegistrationPage })));
const EventsPage = lazy(() => import('./components/EventsPage').then(module => ({ default: module.EventsPage })));
const AboutPage = lazy(() => import('./components/AboutPage').then(module => ({ default: module.AboutPage })));
const TeamsPage = lazy(() => import('./components/TeamsPage').then(module => ({ default: module.TeamsPage })));
const ArticlePage = lazy(() => import('./components/ArticlePage').then(module => ({ default: module.ArticlePage })));
const GalleryPages = () => import('./components/GalleryPage');
const GalleryPage = lazy(() => GalleryPages().then(module => ({ default: module.GalleryPage })));
const PhotoGalleryPage = lazy(() => GalleryPages().then(module => ({ default: module.PhotoGalleryPage })));
const VideoGalleryPage = lazy(() => GalleryPages().then(module => ({ default: module.VideoGalleryPage })));
const ContactPage = lazy(() => import('./components/ContactPage').then(module => ({ default: module.ContactPage })));
const DonatePage = lazy(() => import('./components/DonatePage').then(module => ({ default: module.DonatePage })));
const ImldPage = lazy(() => import('./components/ImldPage').then(module => ({ default: module.ImldPage })));
const ProjectsPage = lazy(() => import('./components/ProjectsPage').then(module => ({ default: module.ProjectsPage })));
const MedicalSupportPage = lazy(() => import('./components/MedicalSupportPage').then(module => ({ default: module.MedicalSupportPage })));
const PageBuilderPrelude = lazy(() => import('./components/PageBuilderPrelude').then(module => ({ default: module.PageBuilderPrelude })));

const preloadPage = (page: Page): void => {
  const loaders: Partial<Record<Page, () => Promise<unknown>>> = {
    [Page.HOME]: loadHomePage, [Page.REGISTRATION]: () => import('./components/RegistrationPage'),
    [Page.EVENTS]: () => import('./components/EventsPage'), [Page.ABOUT_US]: () => import('./components/AboutPage'),
    [Page.OUR_TEAMS]: () => import('./components/TeamsPage'), [Page.ARTICLE]: () => import('./components/ArticlePage'),
    [Page.GALLERY]: GalleryPages, [Page.PHOTO_GALLERY]: GalleryPages, [Page.VIDEO_GALLERY]: GalleryPages,
    [Page.CONTACT]: () => import('./components/ContactPage'), [Page.DONATE]: () => import('./components/DonatePage'),
    [Page.IMLD_2026]: () => import('./components/ImldPage'), [Page.LOGIN]: () => import('./components/LoginPage'),
    [Page.PROJECTS]: () => import('./components/ProjectsPage'),
    [Page.MEDICAL_SUPPORT]: () => import('./components/MedicalSupportPage'),
  };
  void loaders[page]?.();
};

const PageShell = () => <div className="min-h-[65vh] bg-white" aria-busy="true"><div className="h-64 animate-pulse bg-slate-100"/><div className="mx-auto grid max-w-7xl gap-5 px-4 py-8 md:grid-cols-3">{[0,1,2].map(item => <div key={item} className="h-48 animate-pulse rounded-2xl bg-slate-100"/>)}</div></div>;
const InfoLandingPage: React.FC<{ title: string; subtitle: string; items: Array<{ title: string; text: string }> }> = ({ title, subtitle, items }) => <section className="min-h-[65vh] bg-white"><div className="bg-slate-900 px-4 py-8 sm:py-16 text-center text-white"><h1 className="text-2xl sm:text-4xl font-black">{title}</h1><p className="mx-auto mt-2.5 sm:mt-4 max-w-2xl text-xs sm:text-base text-slate-300">{subtitle}</p></div><div className="mx-auto grid max-w-6xl grid-cols-2 gap-2.5 sm:gap-5 px-3 sm:px-4 py-6 sm:py-10 md:grid-cols-3">{items.map(item => <article key={item.title} className="rounded-xl sm:rounded-2xl border bg-white p-3.5 sm:p-6 shadow-sm"><h2 className="text-sm sm:text-xl font-black leading-snug text-slate-900">{item.title}</h2><p className="mt-1.5 sm:mt-3 text-xs sm:text-sm leading-relaxed text-slate-600">{item.text}</p></article>)}</div></section>;

const teamCategoryForPage: Partial<Record<Page, string>> = {
  [Page.MANAGEMENT_TEAM]: 'Management Team',
  [Page.EXECUTIVE_TEAM]: 'Executive Team',
  [Page.MEDIA_EXECUTIVE_TEAM]: 'Media Executive Team',
  [Page.FESTIVAL_OPERATION_TEAM]: 'Festival Operation Team',
  [Page.TECHNICAL_TEAM]: 'Technical Team',
  [Page.PROFESSIONAL_PHOTOGRAPHY_TEAM]: 'Professional Photography Team',
  [Page.PUBLICATION_EDITORIAL_BOARD]: 'Publication Editorial Board',
  [Page.ADVISORY_MEMBERS]: 'Advisory Members',
};

const DashboardShell = () => (
  <div className="min-h-[70vh] bg-slate-50 p-4 sm:p-6" aria-busy="true" aria-label="Preparing dashboard">
    <div className="mx-auto grid max-w-7xl gap-4 lg:grid-cols-[240px_1fr]">
      <div className="hidden rounded-2xl bg-slate-900 lg:block" />
      <div className="space-y-4">
        <div className="h-20 animate-pulse rounded-2xl bg-white shadow-sm" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map(item => <div key={item} className="h-28 animate-pulse rounded-2xl bg-white shadow-sm" />)}
        </div>
        <div className="h-72 animate-pulse rounded-2xl bg-white shadow-sm" />
      </div>
    </div>
  </div>
);

const dashboardPath = '/dashboard';
const isDashboardPath = (path: string) => path === dashboardPath || path === dashboardPath + '/';

const App: React.FC<{ initialDashboard?: boolean }> = ({ initialDashboard = false }) => {
  const [routeState, setRouteState] = useState<{ page: Page; projectSlug: string | null; articleSlug: string | null }>({
    page: initialDashboard ? Page.DASHBOARD : Page.HOME,
    projectSlug: null,
    articleSlug: null,
  });
  const currentPage = routeState.page;
  const projectSlug = routeState.projectSlug;
  const articleSlug = routeState.articleSlug;

  function applyHistory(nextPath: string, replace = false) {
    const url = new URL(window.location.href);
    if (url.pathname !== nextPath || url.hash) {
      url.pathname = nextPath;
      url.hash = '';
      if (replace) window.history.replaceState(null, '', url);
      else window.history.pushState(null, '', url);
    }
  }

  function setCurrentPage(page: Page) {
    const nextPath = pageToPath(page);
    applyHistory(nextPath);
    setRouteState({ page, projectSlug: null, articleSlug: null });
  }

  function navigateToPath(path: string) {
    const resolved = pathToRoute(path);
    const nextPath = pageToPath(resolved.page, {
      projectSlug: resolved.projectSlug,
      articleSlug: resolved.articleSlug,
    });
    applyHistory(nextPath);
    setRouteState(resolved);
  }

  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authStatus, setAuthStatus] = useState<'booting' | 'anonymous' | 'authenticated'>('booting');
  const [authorizationReady, setAuthorizationReady] = useState(false);
  const signedInDuringRestore = useRef(false);
  const [showChatbot, setShowChatbot] = useState(false);
  const [, setSectionLayoutTick] = useState(0);

  useEffect(() => sectionService.subscribe(() => setSectionLayoutTick(v => v + 1)), []);

  useEffect(() => {
    const syncRoute = () => {
      const url = new URL(window.location.href);
      if (url.hash === '#dashboard') {
        applyHistory(dashboardPath, true);
        setRouteState({ page: Page.DASHBOARD, projectSlug: null, articleSlug: null });
        return;
      }
      if (isDashboardPath(url.pathname)) {
        setRouteState({ page: Page.DASHBOARD, projectSlug: null, articleSlug: null });
        return;
      }
      setRouteState(pathToRoute(url.pathname));
    };
    syncRoute();
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  // Initialize Auth on Load
  useEffect(() => {
    authService.init();
    void Promise.all([contentService.initializeCritical(), sectionService.initialize()]).catch(error => console.error(error));
    const unsubscribe = authService.listenToAuthState((sessionUser, roleReady) => {
        if (signedInDuringRestore.current) return;
        setCurrentUser(sessionUser);
        setAuthStatus(sessionUser ? 'authenticated' : 'anonymous');
        setAuthorizationReady(roleReady);
        markPerformance(roleReady ? 'auth-ready' : 'session-restored');
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (currentPage === Page.DASHBOARD) {
      setShowChatbot(false);
      return;
    }
    const idleWindow = window as Window & { requestIdleCallback?: (callback: IdleRequestCallback, options?: IdleRequestOptions) => number; cancelIdleCallback?: (id: number) => void };
    if (idleWindow.requestIdleCallback) { const id = idleWindow.requestIdleCallback(() => setShowChatbot(true), { timeout: 5000 }); return () => idleWindow.cancelIdleCallback?.(id); }
    const id = window.setTimeout(() => setShowChatbot(true), 3500); return () => window.clearTimeout(id);
  }, [currentPage]);

  // Handle scroll restoration and page change scroll to top
  useEffect(() => {
    if ('scrollRestoration' in history) {
      history.scrollRestoration = 'manual';
    }
    window.scrollTo(0, 0);
    markPerformance(`route:${currentPage}`);
  }, [currentPage]);

  const handleLogin = (user: User) => {
    signedInDuringRestore.current = true;
    setCurrentUser(user);
    setAuthStatus('authenticated');
    setAuthorizationReady(true);
    setCurrentPage(Page.DASHBOARD);
  };

  const handleLogout = async () => {
    try {
      await authService.logout();
    } catch {
      console.error('Sign-out failed. Clearing local session state.');
    }
    setCurrentUser(null);
    setAuthStatus('anonymous');
    setAuthorizationReady(false);
    if (currentPage === Page.DASHBOARD) {
      setCurrentPage(Page.HOME);
    }
  };

  const renderPage = () => {
    switch (currentPage) {
      case Page.HOME: return <HomePage onNavigate={setCurrentPage} />;
      case Page.REGISTRATION: return <RegistrationPage onRegistered={handleLogin} />;
      case Page.BECOME_VOLUNTEER: return <InfoLandingPage title="Volunteer Registration" subtitle="Join Prio Bangla as a volunteer and support community programs." items={[{ title: 'Event Support', text: 'Help with guest services, staging, registration and cultural programs.' }, { title: 'Creative Teams', text: 'Support media, photography, content and outreach.' }, { title: 'Community Service', text: 'Stay connected with future volunteer opportunities.' }]} />;
      case Page.SPONSORSHIP:
      case Page.SPONSOR_REG: return <InfoLandingPage title="Sponsor Registration" subtitle="Partner with Prio Bangla to support arts, culture and community impact." items={[{ title: 'Program Sponsorship', text: 'Support cultural events, exhibitions and education programs.' }, { title: 'Community Visibility', text: 'Connect your organization with a vibrant community audience.' }, { title: 'Partnership Path', text: 'Sponsor forms and package details can be connected here.' }]} />;
      case Page.VENDOR_REG: return <InfoLandingPage title="Vendor Registration" subtitle="Register interest for cultural fairs, food stalls and community marketplaces." items={[{ title: 'Vendor Booths', text: 'Share food, crafts, services or cultural products.' }, { title: 'Event Coordination', text: 'Prepare booth details and participation requirements.' }, { title: 'Future CMS Ready', text: 'This route is valid for a full vendor registration workflow.' }]} />;
      case Page.PERFORMANCE_REG: return <InfoLandingPage title="Performance Registration" subtitle="Artists and performers can prepare to participate in future cultural programs." items={[{ title: 'Music & Dance', text: 'Register performances for community stages and cultural showcases.' }, { title: 'Spoken Word', text: 'Support poetry, storytelling and language celebration.' }, { title: 'Program Review', text: 'Future forms can connect performer details directly to the CMS.' }]} />;
      
      case Page.EVENTS: return <EventsPage />;
      case Page.UPCOMING_EVENTS: return <EventsPage mode="upcoming" pageTitle="Upcoming Events" subtitle="Upcoming programs and cultural gatherings." />;
      case Page.RECENT_EVENTS: return <EventsPage mode="recent" pageTitle="Past Events" subtitle="Recently completed community events and highlights." />;
      case Page.IMLD_2026: return <ImldPage />;
      case Page.EVENTS_2026: return <EventsPage mode="year" year="2026" pageTitle="Events 2026" subtitle="Event galleries and programs from 2026." />;
      case Page.EVENTS_2025: return <EventsPage mode="year" year="2025" pageTitle="Events 2025" subtitle="Event galleries and programs from 2025." />;
      case Page.EVENTS_2024: return <EventsPage mode="year" year="2024" pageTitle="Events 2024" subtitle="Event galleries and programs from 2024." />;
      case Page.EVENTS_2023: return <EventsPage mode="year" year="2023" pageTitle="Events 2023" subtitle="Event galleries and programs from 2023." />;
      case Page.EVENTS_2022: return <EventsPage mode="year" year="2022" pageTitle="Events 2022" subtitle="Event galleries and programs from 2022." />;

      case Page.GALLERY: return <GalleryPage />;
      case Page.PHOTO_GALLERY: return <PhotoGalleryPage />;
      case Page.VIDEO_GALLERY: return <VideoGalleryPage />;

      case Page.PROJECTS: return (
        <ProjectsPage
          onNavigate={setCurrentPage}
          projectSlug={projectSlug}
          onOpenProject={slug => navigateToPath(pageToPath(Page.PROJECTS, { projectSlug: slug }))}
        />
      );
      case Page.BOOK_PUBLICATIONS: return <InfoLandingPage title="Book Publications" subtitle="Publication projects, cultural writing and learning materials." items={[{ title: 'Editorial Work', text: 'Organize publications, contributors and release information.' }, { title: 'Community Stories', text: 'Feature heritage stories and creative writing from the community.' }, { title: 'Archive Ready', text: 'This page is valid and ready for future project data.' }]} />;
      case Page.MEDICAL_SUPPORT: return <MedicalSupportPage onNavigate={setCurrentPage} />;

      case Page.OUR_TEAMS: return <TeamsPage />;
      case Page.MANAGEMENT_TEAM:
      case Page.EXECUTIVE_TEAM:
      case Page.MEDIA_EXECUTIVE_TEAM:
      case Page.FESTIVAL_OPERATION_TEAM:
      case Page.TECHNICAL_TEAM:
      case Page.PROFESSIONAL_PHOTOGRAPHY_TEAM:
      case Page.PUBLICATION_EDITORIAL_BOARD:
      case Page.ADVISORY_MEMBERS: return <TeamsPage category={teamCategoryForPage[currentPage] || 'All'} title={teamCategoryForPage[currentPage] || 'Our Team'} />;

      case Page.ABOUT_US: return <AboutPage />;
      case Page.ABOUT_PRIOBANGLA: return <AboutPage variant="prio" />;
      case Page.OUR_AWARDS: return <AboutPage variant="awards" />;
      case Page.OUR_PARTNERS: return <AboutPage variant="partners" />;
      case Page.FAQS: return <AboutPage variant="faqs" />;

      case Page.ARTICLE: return (
        <ArticlePage
          articleSlug={articleSlug}
          onOpenArticle={slug => navigateToPath(pageToPath(Page.ARTICLE, { articleSlug: slug }))}
        />
      );
      case Page.CONTACT: return <ContactPage />;
      case Page.DONATE: return <DonatePage />;
      case Page.DASHBOARD: 
        // Protected Route with Role Switch
        if (authStatus === 'booting') return <DashboardShell />;
        if (!currentUser) return <LoginPage onLogin={handleLogin} onNavigate={setCurrentPage} />;
        if (!authorizationReady) return <DashboardShell />;
        if (
          currentUser.role === 'Administrator' || 
          currentUser.role === 'Manager' || 
          currentUser.role === 'Editor' || 
          currentUser.role === 'Membership Manager'
        ) {
          return (
            <Suspense fallback={<DashboardShell />}>
              <ManagerDashboard user={currentUser} onLogout={handleLogout} />
            </Suspense>
          );
        }
        return (
          <Suspense fallback={<DashboardShell />}>
            <UserDashboard user={currentUser} onLogout={handleLogout} />
          </Suspense>
        );
      case Page.LOGIN:
        return (
          <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading login...</div>}>
            <LoginPage onLogin={handleLogin} onNavigate={setCurrentPage} />
          </Suspense>
        );
      default: return <HomePage onNavigate={setCurrentPage} />;
    }
  };

  const showPageBuilderPrelude = ![
    Page.HOME,
    Page.DASHBOARD,
    Page.LOGIN,
  ].includes(currentPage) && !projectSlug && !articleSlug;

  const activePageConfig = showPageBuilderPrelude ? sectionService.getPageConfig(currentPage) : undefined;
  const replaceLegacyBody = Boolean(
    showPageBuilderPrelude
    && activePageConfig?.replaceLegacyBody
    && sectionService.getPageBuilderSections(currentPage).some(section => section.visible && !section.builderDraft),
  );

  const isDetailView = Boolean(projectSlug || articleSlug);

  return (
    <NavigationContext.Provider value={{ currentPage, projectSlug, articleSlug, onNavigate: setCurrentPage, onNavigatePath: navigateToPath }}>
      <Layout 
        currentPage={currentPage} 
        onNavigate={setCurrentPage}
        user={currentUser}
        authStatus={authStatus}
        onDashboardIntent={() => {
          if (!currentUser || !authorizationReady) return;
          const isManager = ['Administrator', 'Manager', 'Editor', 'Membership Manager'].includes(currentUser.role);
          void (isManager ? loadManagerDashboard() : loadUserDashboard());
        }}
        onPageIntent={preloadPage}
        onLogin={handleLogin}
        onLogout={handleLogout}
      >
        <Suspense fallback={<PageShell />}>
          {isDetailView ? (
            renderPage()
          ) : (
            <VisualPage key={currentPage} page={currentPage}>
            {showPageBuilderPrelude && (
              <Suspense fallback={null}>
                <PageBuilderPrelude page={currentPage} />
              </Suspense>
            )}
            {replaceLegacyBody ? null : <>{renderPage()}</>}
            {showPageBuilderPrelude && !replaceLegacyBody && (
              <Suspense fallback={null}>
                <PageBuilderPrelude page={currentPage} position="below" />
              </Suspense>
            )}
            </VisualPage>
          )}
        </Suspense>
        {showChatbot && <Suspense fallback={null}><AIChatbot /></Suspense>}
    </Layout>
    </NavigationContext.Provider>
  );
};

export default App;

