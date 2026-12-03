import type { MediaAlbumRecord, MediaFileRecord } from './media';

export const medicalProjectSlug = 'medical-support';
export type ProjectKind = 'GENERAL' | 'MEDICAL_SUPPORT';
export type ProjectStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type ApplicationStatus = 'SUBMITTED' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN';

export const applicationStatusLabel: Record<ApplicationStatus, string> = {
  SUBMITTED: 'Submitted', IN_REVIEW: 'In review', APPROVED: 'Approved', REJECTED: 'Declined', WITHDRAWN: 'Withdrawn',
};

export const reviewOptions: Record<ApplicationStatus, readonly ApplicationStatus[]> = {
  SUBMITTED: ['IN_REVIEW', 'APPROVED', 'REJECTED'],
  IN_REVIEW: ['APPROVED', 'REJECTED'],
  APPROVED: [], REJECTED: [], WITHDRAWN: [],
};

export interface ProjectRecord {
  id: string;
  slug: string;
  title: string;
  description: string;
  kind: ProjectKind;
  status: ProjectStatus;
  acceptingApplications: boolean;
  cover: MediaFileRecord | null;
  images: MediaFileRecord[];
  albums: MediaAlbumRecord[];
}

export interface ProjectDraft {
  slug?: string;
  title: string;
  description: string;
  kind: ProjectKind;
  status: ProjectStatus;
  acceptingApplications: boolean;
  coverId: string | null;
  imageIds: string[];
  albumIds: string[];
}

export interface ProjectApplicationInput {
  reference: string;
  name: string;
  email: string;
  phone: string;
  location: string;
  consent: boolean;
}

export interface ProjectApplicationRecord {
  id: string;
  projectTitle: string;
  name: string;
  email: string;
  phone: string;
  location: string;
  status: ApplicationStatus;
  submittedAt: string;
}
