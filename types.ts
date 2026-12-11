import React from 'react';

export enum Page {
  ARTICLE = 'Article',

  SPONSORSHIP = 'Sponsorship',
  HOME = 'Home',
  REGISTRATION = 'Registration',
  BECOME_VOLUNTEER = 'Become A Volunteer',
  SPONSOR_REG = 'Sponsor Reg',
  VENDOR_REG = 'Vendor Reg',
  PERFORMANCE_REG = 'Performance Reg',
  EVENTS = 'Events',
  UPCOMING_EVENTS = 'Upcoming Events',
  RECENT_EVENTS = 'Recent Events',
  IMLD_2026 = 'IMLD 2026',
  EVENTS_2026 = 'Events 2026',
  EVENTS_2025 = 'Events 2025',
  EVENTS_2024 = 'Events 2024',
  EVENTS_2023 = 'Events 2023',
  EVENTS_2022 = 'Events 2022',
  GALLERY = 'Gallery',
  PHOTO_GALLERY = 'Photo Gallery',
  VIDEO_GALLERY = 'Video Gallery',
  PROJECTS = 'Projects',
  BOOK_PUBLICATIONS = 'Book Publications',
  MEDICAL_SUPPORT = 'Medical Support',
  OUR_TEAMS = 'Our Teams',
  MANAGEMENT_TEAM = 'Management Team',
  EXECUTIVE_TEAM = 'Executive Team',
  MEDIA_EXECUTIVE_TEAM = 'Media Executive Team',
  FESTIVAL_OPERATION_TEAM = 'Festival Operation Team',
  TECHNICAL_TEAM = 'Technical Team',
  PROFESSIONAL_PHOTOGRAPHY_TEAM = 'Professional Photography Team',
  PUBLICATION_EDITORIAL_BOARD = 'Publication Editorial Board',
  ADVISORY_MEMBERS = 'Advisory Members',
  ABOUT_US = 'About Us',
  ABOUT_PRIOBANGLA = 'About PrioBangla',
  OUR_AWARDS = 'Our Awards',
  OUR_PARTNERS = 'Our Partners',
  FAQS = 'FAQs',
  CONTACT = 'Contact',
  DONATE = 'Donate',
  DASHBOARD = 'Dashboard',
  LOGIN = 'Login'
}

// --- SECTION CONTROL TYPES ---
export type SectionPadding = 'none' | 'compact' | 'normal' | 'spacious';
export type SectionBackground = 'white' | 'light' | 'dark' | 'brand' | string;
export type SectionLayoutMode = 'section-width' | 'gadget-full-width';
export type SectionDeviceVisibility = 'all' | 'desktop' | 'mobile';
export type SectionPagePlacement = 'above' | 'below';

export interface SectionLayout {
  /** Section frame controls width, or the gadget renders with its own full-width geometry. */
  mode: SectionLayoutMode;
  /** Desktop section width as a viewport percentage. Mobile and tablet remain full width. */
  widthPercent: number;
  /** Shared visual breathing room between the viewport edge and section content. */
  gutterX: number;
  /** Explicit frame spacing in pixels. All values default to zero. */
  paddingX: number;
  paddingTop: number;
  paddingBottom: number;
  /** Optional mobile-specific frame spacing in pixels (< 768px). */
  mobilePaddingX?: number;
  mobilePaddingY?: number;
  /** Show on all devices, desktop only (>= 768px), or mobile only (< 768px). */
  deviceVisibility?: SectionDeviceVisibility;
  /** On non-Home pages, render this CMS section above or below the built-in page content. */
  pagePlacement?: SectionPagePlacement;
  /** Space after this section before the next section. */
  gapAfter: number;
  /** Content should normally expand naturally; a minimum can be configured when needed. */
  minHeight: string;
  overflow: 'visible' | 'hidden' | 'auto';
}

export type SectionSeparatorKind = 'space' | 'divider' | 'code';
export type SectionDividerStyle = 'solid' | 'dashed' | 'dotted';
export type SectionCodeColumnCount = 1 | 2 | 3 | 4;

export interface SectionCodeColumn {
  id: string;
  html: string;
  customCss: string;
}

export interface SectionSeparator {
  id: string;
  enabled: boolean;
  kind: SectionSeparatorKind;
  /** Space height in pixels. Code and divider use their natural/fixed height. */
  size: number;
  /** Divider-only controls. */
  thickness: number;
  color: string;
  style: SectionDividerStyle;
  widthPercent: number;
  /** Code-only content. Each column runs in its own isolated sandbox. */
  columns: SectionCodeColumnCount;
  codeColumns: SectionCodeColumn[];
  /** First-column compatibility mirrors for older saved documents. */
  html: string;
  customCss: string;
}

export interface PageSection {
  id: string;
  /** Page-scoped semantic identity, independent from the selected gadget. */
  sectionCode?: string;
  pageId: Page;
  sectionType: string;        // Component name: 'hero', 'stats', 'timeline', 'gallery', etc.
  title: string;              // Human-readable name for admin UI
  order: number;              // Display order (1, 2, 3...)
  visible: boolean;           // Show/hide toggle
  height: string;             // 'auto' | '200px' | '50vh' | etc.
  maxWidth: string;           // 'full' | '1280px' | '1024px' | '768px'
  padding: SectionPadding;    // Predefined padding preset
  backgroundColor: SectionBackground;
  componentName: string;      // Exact React component to render
  contentKeys: string[];      // Which SiteText keys belong to this section
  /** Stable catalog selection; componentName remains as a compatibility mirror. */
  gadgetId?: string;
  /** Selected saved gadget instance; omitted values use the legacy slot fallback. */
  gadgetInstanceId?: string;
  /** Optional layout frame for this section. */
  layout?: SectionLayout;
  /** Optional spacer/divider rendered immediately after this section. */
  separator?: SectionSeparator;
  /** Ordered repeatable sub-sections rendered immediately after this section. */
  subSections?: SectionSeparator[];
  /** Page-builder slot; legacy page content remains untouched when this is absent. */
  builderManaged?: boolean;
  /** Unsaved section-property draft. Draft sections remain hidden until their first manual save. */
  builderDraft?: boolean;
}

export interface PageConfig {
  pageId: Page;
  pageName: string;
  /** When true on a non-Home Visual Page with active CMS sections, CMS gadgets replace the legacy hardcoded body. */
  replaceLegacyBody?: boolean;
  sections: PageSection[];
}

export interface SiteMainConfig {
  hero?: HeroData;
  headerFooter?: HeaderFooterConfig;
  quickActions?: QuickActionCard[];
  menus?: MenusConfig;
  pages?: PageConfig[];
  /** Legacy field retained while existing site configs upgrade to the explicit switch below. */
  teamTabsAutoplay?: boolean;
  /** Automatic Team-tab movement is opt-in; absent configs stay manual. */
  teamTabsAutoplayEnabled?: boolean;
  teamTabsAutoplaySpeed?: number;
}

export interface GalleryDisplayConfig {
  bannerSliders: BannerSlider[];
  sliderAlbums: SliderAlbum[];
  tabGalleries: TabGallery[];
  wideSliders: WideSlider[];
}

export interface MediaLibraryAlbum {
  id: string;
  name: string;
  category: string;
  subcategory: string;
  coverMedia: string; // URL for photo or video
  type: 'photo' | 'video';
  itemCount: number; // to show without loading array
}

export interface MediaLibraryData {
  id: string; // albumId
  items: string[]; // actual photos or videos
}

export interface NavItem {
  label: string;
  page: Page;
  icon?: React.ReactNode;
}

export interface NestedNavItem {
  label: string;
  page?: Page;
  url?: string;
  icon?: React.ReactNode;
  children?: NestedNavItem[];
}

export interface ChatMessage {
  role: 'user' | 'model';
  text: string;
  isThinking?: boolean;
  groundingMetadata?: any;
}

export interface EventItem {
  id: string;
  title: string;
  date: string;
  location: string;
  description: string;
  image: string;
}

export interface TeamMember {
  id: string;
  name: string;
  role: string;
  category: string;
  image: string;
  about?: string;
  email?: string;
  website?: string;
  facebook?: string;
  linkedin?: string;
  twitter?: string;
  instagram?: string;
  expertise?: string[];
  experience?: TeamExperience[];
  education?: TeamEducation;
  achievement?: TeamAchievement;
}

export interface TeamTabGroup {
  id: string;
  /** Human-readable type-scoped identity such as TEAM-TABS-001. */
  instanceCode?: string;
  name: string;
  displayLocation: 'home' | 'teams' | 'both' | 'none';
  tabs: TeamTab[];
}

export interface TeamTab {
  id: string;
  name: string;
  memberIds: string[];
}


export interface TeamExperience {
  title: string;
  organization: string;
  period: string;
  description: string;
}

export interface TeamEducation {
  degree: string;
  institution: string;
}

export interface TeamAchievement {
  title: string;
  text: string;
}

// Content Service Types
export interface HeroData {
  titleLine1: string;
  titleLine2: string;
  subtitle: string;
  bgImage: string;
}

export interface SiteEvent {
  id: string;
  title: string;
  date: string;
  location: string;
  image: string;
  description?: string;
}

export interface SiteText {
  id: string;
  section: string;
  key: string;
  label: string;
  content: string;
}

// User & Dashboard Types
export interface MembershipPackage {
  id: string;
  name: string;
  price: number;
  billingCycle: 'Monthly' | 'Yearly' | 'One-time';
  features: string[];
  maxEvents: number; // Limit example
  colorTheme: string;
}

export interface Notification {
  id: string;
  title: string;
  message: string;
  date: string;
  read: boolean;
  type: 'info' | 'success' | 'warning' | 'alert';
}

export interface User {
  id: string;
  membershipId: string; 
  name: string;
  email: string;
  role: 'Member' | 'Membership Manager' | 'Volunteer' | 'Lifetime Member' | 'Administrator' | 'Manager' | 'Editor';
  packageId?: string; // Links to MembershipPackage
  avatar?: string;
  joinDate: string;
  status: 'Active' | 'Pending' | 'Expired' | 'Disabled';
  renewalDate: string;
  lastPaymentDate?: string;
  phone?: string;
  address?: string;
  notifications?: Notification[];
}

export interface Application {
  id: string;
  type: 'Volunteer' | 'Vendor' | 'Performer';
  status: 'Pending' | 'In Review' | 'Approved' | 'Rejected';
  date: string;
  progress: number; // 0-100
}

export interface PaymentRecord {
  id: string;
  date: string;
  amount: number;
  description: string;
  status: 'Paid' | 'Pending';
  invoiceUrl?: string;
}

// --- COMMUNICATION TYPES ---

export interface Ticket {
  id: string;
  userId: string;
  userName: string;
  subject: string;
  status: 'Open' | 'In Progress' | 'Resolved';
  priority: 'Low' | 'Medium' | 'High';
  messages: { sender: 'user'|'admin', text: string, date: string }[];
  createdAt: string;
  lastUpdate: string;
}

export interface CommunityContact {
  id: string;
  name: string;
  role: 'Member';
  avatar?: string;
}

export interface ContactSubmission {
  id: string;
  name: string;
  email: string;
  message: string;
  status: 'New' | 'Reviewed' | 'Resolved';
  createdAt: string;
  reviewedAt: string | null;
}

export interface DirectMessage {
  id: string;
  fromId: string;
  toId: string;
  text: string;
  timestamp: string;
  read: boolean;
}

export interface Album {
  id: string;
  name: string;
  category: string;
  subcategory: string;
  coverPhoto: string;
  photos: string[];
}

export interface VideoAlbum {
  id: string;
  name: string;
  category: string;
  subcategory: string;
  coverVideo: string;
  videos: string[];
}

export type { MediaFile } from './services/mediaService';

export interface SliderAlbum {
  id: string;
  name: string;
  photos: string[];
  isActive: boolean;
  createdAt: string;
  columns?: 4 | 5 | 6;
  designStyle?: 'classic' | 'glassmorphism' | 'modern-card';
}

export interface BannerSlider {
  id: string;
  name: string;
  photos: string[];
  isActive: boolean;
  createdAt: string;
}

export interface WideSlider {
  id: string;
  name: string;
  photos: string[];
  isActive: boolean;
  createdAt: string;
  transitionEffect: 'slide' | 'fade' | 'cards';
  speed: number; // e.g. 5000ms
}

export interface TabGalleryTab {
  id: string;
  title: string;
  items: string[];
  layoutStyle: 'grid' | 'masonry' | 'polaroid' | 'accordion' | 'circular' | 'bento' | 'reel';
}

export interface TabGallery {
  id: string;
  name: string;
  type: 'photo' | 'video';
  tabs: TabGalleryTab[];
  isActive: boolean;
  autoplay: boolean;
  autoplayInterval: number; // in seconds
  pauseDuration: number; // in seconds
  tabHeaderStyle?: 'glass-pills' | 'modern-underline' | 'floating-card' | 'segmented' | 'neon-glow';
  createdAt: string;
}

export interface HeaderFooterConfig {
  headerStyle: string;
  siteName: string;
  siteTagline: string;
  announcementEnabled: boolean;
  announcementText: string;
  footerText: string;
  socialLinks: {
    facebook: string;
    twitter: string;
    instagram: string;
  };
}

export interface QuickActionCard {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  page: Page;
  enabled: boolean;
}

export interface MenuItem {
  label: string;
  page?: Page;
  url?: string;
  children?: MenuItem[];
}

export interface NavigationMenu {
  menuId: string;
  menuName: string;
  items: MenuItem[];
}

export interface MenusConfig {
  activeHeaderMenu: string;
  activeFooterMenu: string;
  menusList: NavigationMenu[];
}
