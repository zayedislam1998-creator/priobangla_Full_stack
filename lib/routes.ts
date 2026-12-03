import { Page } from '../types.ts';
import { medicalProjectSlug } from '../domain/projects.ts';

const staticRoutes: Array<[Page, string]> = [
  [Page.HOME, '/'],
  [Page.DASHBOARD, '/dashboard'],
  [Page.LOGIN, '/login'],
  [Page.REGISTRATION, '/registration'],
  [Page.BECOME_VOLUNTEER, '/registration/volunteer'],
  [Page.SPONSOR_REG, '/registration/sponsor'],
  [Page.SPONSORSHIP, '/sponsorship'],
  [Page.VENDOR_REG, '/registration/vendor'],
  [Page.PERFORMANCE_REG, '/registration/performance'],
  [Page.EVENTS, '/events'],
  [Page.UPCOMING_EVENTS, '/events/upcoming'],
  [Page.RECENT_EVENTS, '/events/past'],
  [Page.IMLD_2026, '/events/imld-2026'],
  [Page.EVENTS_2026, '/events/2026'],
  [Page.EVENTS_2025, '/events/2025'],
  [Page.EVENTS_2024, '/events/2024'],
  [Page.EVENTS_2023, '/events/2023'],
  [Page.EVENTS_2022, '/events/2022'],
  [Page.GALLERY, '/gallery'],
  [Page.PHOTO_GALLERY, '/gallery/photos'],
  [Page.VIDEO_GALLERY, '/gallery/videos'],
  [Page.PROJECTS, '/projects'],
  [Page.BOOK_PUBLICATIONS, '/publications'],
  [Page.MEDICAL_SUPPORT, `/projects/${medicalProjectSlug}`],
  [Page.OUR_TEAMS, '/teams'],
  [Page.MANAGEMENT_TEAM, '/teams/management'],
  [Page.EXECUTIVE_TEAM, '/teams/executive'],
  [Page.MEDIA_EXECUTIVE_TEAM, '/teams/media-executive'],
  [Page.FESTIVAL_OPERATION_TEAM, '/teams/festival-operation'],
  [Page.TECHNICAL_TEAM, '/teams/technical'],
  [Page.PROFESSIONAL_PHOTOGRAPHY_TEAM, '/teams/photography'],
  [Page.PUBLICATION_EDITORIAL_BOARD, '/teams/editorial-board'],
  [Page.ADVISORY_MEMBERS, '/teams/advisory'],
  [Page.ABOUT_US, '/about'],
  [Page.ABOUT_PRIOBANGLA, '/about/prio-bangla'],
  [Page.OUR_AWARDS, '/about/awards'],
  [Page.OUR_PARTNERS, '/about/partners'],
  [Page.FAQS, '/about/faqs'],
  [Page.ARTICLE, '/articles'],
  [Page.CONTACT, '/contact'],
  [Page.DONATE, '/donate'],
];

const pageMap = new Map<Page, string>(staticRoutes);
const pathMap = new Map<string, Page>(staticRoutes.map(([page, path]) => [path, page]));

export interface ResolvedRoute {
  page: Page;
  projectSlug: string | null;
  articleSlug: string | null;
}

export function pageToPath(page: Page, params?: { projectSlug?: string | null; articleSlug?: string | null }): string {
  if (page === Page.PROJECTS && params?.projectSlug) {
    return `/projects/${encodeURIComponent(params.projectSlug)}`;
  }
  if (page === Page.ARTICLE && params?.articleSlug) {
    return `/articles/${encodeURIComponent(params.articleSlug)}`;
  }
  return pageMap.get(page) ?? '/';
}

export function pathToRoute(rawPathname: string): ResolvedRoute {
  const clean = (rawPathname || '/').replace(/\/+$/, '') || '/';
  if (clean === '/medical-support') {
    return { page: Page.MEDICAL_SUPPORT, projectSlug: null, articleSlug: null };
  }
  const projectMatch = clean.match(/^\/projects\/([^/]+)$/);
  if (projectMatch) {
    const slug = decodeURIComponent(projectMatch[1]);
    if (slug === medicalProjectSlug) {
      return { page: Page.MEDICAL_SUPPORT, projectSlug: null, articleSlug: null };
    }
    return { page: Page.PROJECTS, projectSlug: slug, articleSlug: null };
  }
  const articleMatch = clean.match(/^\/articles\/([^/]+)$/);
  if (articleMatch) {
    return { page: Page.ARTICLE, projectSlug: null, articleSlug: decodeURIComponent(articleMatch[1]) };
  }
  const matchedPage = pathMap.get(clean);
  if (matchedPage) {
    return { page: matchedPage, projectSlug: null, articleSlug: null };
  }
  return { page: Page.HOME, projectSlug: null, articleSlug: null };
}
