import { NestedNavItem, Page } from '../types';

export const defaultNavItems: NestedNavItem[] = [
  {
    label: 'Home',
    page: Page.HOME
  },
  {
    label: 'Registration',
    page: Page.REGISTRATION,
    children: [
      { label: 'Become A Volunteer', page: Page.BECOME_VOLUNTEER },
      { label: 'Sponsor Reg', page: Page.SPONSOR_REG },
      { label: 'Vendor Reg', page: Page.VENDOR_REG },
      { label: 'Performance Reg', page: Page.PERFORMANCE_REG }
    ]
  },
  {
    label: 'Events',
    page: Page.EVENTS,
    children: [
      { label: 'Upcoming Events', page: Page.UPCOMING_EVENTS },
      {
        label: 'Past Events',
        page: Page.RECENT_EVENTS,
        children: [
          { label: 'IMLD 2026', page: Page.IMLD_2026 }
        ]
      },
      { label: 'Events 2026', page: Page.EVENTS_2026 },
      { label: 'Events 2025', page: Page.EVENTS_2025 },
      { label: 'Events 2024', page: Page.EVENTS_2024 },
      { label: 'Events 2023', page: Page.EVENTS_2023 },
      { label: 'Events 2022', page: Page.EVENTS_2022 }
    ]
  },
  {
    label: 'Gallery',
    page: Page.GALLERY,
    children: [
      { label: 'Photo Gallery', page: Page.PHOTO_GALLERY },
      { label: 'Video Gallery', page: Page.VIDEO_GALLERY }
    ]
  },
  {
    label: 'Projects',
    page: Page.PROJECTS,
    children: [
      { label: 'Book Publications', page: Page.BOOK_PUBLICATIONS },
      { label: 'Medical Support', page: Page.MEDICAL_SUPPORT }
    ]
  },
  {
    label: 'Our Teams',
    page: Page.OUR_TEAMS,
    children: [
      { label: 'Management Team', page: Page.MANAGEMENT_TEAM },
      { label: 'Executive Team', page: Page.EXECUTIVE_TEAM },
      { label: 'Media Executive Team', page: Page.MEDIA_EXECUTIVE_TEAM },
      { label: 'Festival Operation Team', page: Page.FESTIVAL_OPERATION_TEAM },
      { label: 'Technical Team', page: Page.TECHNICAL_TEAM },
      { label: 'Professional Photography Team', page: Page.PROFESSIONAL_PHOTOGRAPHY_TEAM },
      { label: 'Publication Editorial Board', page: Page.PUBLICATION_EDITORIAL_BOARD },
      { label: 'Advisory Members', page: Page.ADVISORY_MEMBERS }
    ]
  },
  {
    label: 'About Us',
    page: Page.ABOUT_US,
    children: [
      { label: 'About PrioBangla', page: Page.ABOUT_PRIOBANGLA },
      { label: 'Our Awards', page: Page.OUR_AWARDS },
      { label: 'Our Partners', page: Page.OUR_PARTNERS },
      { label: 'FAQs', page: Page.FAQS }
    ]
  },
  {
    label: 'Contact',
    page: Page.CONTACT
  }
];

export interface MenuContext {
  parent: NestedNavItem | null;
  activeItem: NestedNavItem | null;
  siblings: NestedNavItem[];
}

export function findActiveMenuContext(
  items: NestedNavItem[],
  targetPage: Page,
  parent: NestedNavItem | null = null
): MenuContext | null {
  for (const item of items) {
    if (item.page === targetPage) {
      return {
        parent,
        activeItem: item,
        siblings: parent?.children || items,
      };
    }
    if (item.children) {
      const found = findActiveMenuContext(item.children, targetPage, item);
      if (found) return found;
    }
  }
  return null;
}
