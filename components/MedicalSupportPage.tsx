import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CreditCard,
  X,
} from 'lucide-react';
import { Page } from '../types';
import {
  pageSectionService,
  type MedicalProjectConfig,
  type PageSection,
} from '../services/pageSectionService';
import { medicalProjectSlug, type ProjectRecord } from '../domain/projects';
import { projectRepository } from '../services/projectRepository';
import { ProjectApplicationForm, ProjectStatusForm } from './project/ProjectApplicationForm';
import {
  projectGadgetChangeEvent,
  projectGadgetService,
} from '../services/projectGadgetService';
import type { ProjectGadgetCard } from '../domain/projectGadgets';
import { ProjectDetailPanel } from './project/ProjectDetailPanel';

interface Props {
  onNavigate: (page: Page) => void;
}

const DEFAULT_CARD_IMAGE =
  '/images/projects/medical-discount-card/modern-prio-bangla-concept-v1.png';

const fallbackProject: MedicalProjectConfig = {
  eyebrow: 'Community Assistance Program',
  summary:
    'A free community health initiative with a prescription discount card and bilingual instructions for families.',
  organizationTitle: 'Free Prescription Drug Discount Card',
  organizationDescription:
    'Prio Bangla connects community members with healthcare savings, an application process, and clear card-use instructions.',
  benefits: [
    'Up to 80% savings on prescription medications',
    'Pre-activated with Rx BIN, PCN, and Group details',
    '100% free with zero enrollment or membership fees',
    'Bilingual patient and pharmacist instructions (English & বাংলা)',
    'Printable dual-sided wallet and digital smartphone format',
    'Accepted at participating pharmacies nationwide',
  ],
  coverImageUrl: DEFAULT_CARD_IMAGE,
  cardFrontUrl: '',
  cardBackUrl: '',
  downloadUrl: DEFAULT_CARD_IMAGE,
  requestButtonLabel: 'Request Card',
  approvalMode: 'manual',
};

export const MedicalSupportPage: React.FC<Props> = ({ onNavigate }) => {
  const [section, setSection] = useState<PageSection | null>(
    () =>
      pageSectionService
        .readCache('medical-support')
        .find(item => item.type === 'medical_support_project') ?? null
  );
  const requestDialog = useRef<HTMLDialogElement>(null);
  const [published, setPublished] = useState<ProjectRecord | null>(null);
  const [availability, setAvailability] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    const abort = new AbortController();
    projectRepository.get(medicalProjectSlug, abort.signal).then(record => {
      if (!abort.signal.aborted) { setPublished(record); setAvailability('ready'); }
    }).catch(() => { if (!abort.signal.aborted) setAvailability('error'); });
    return () => abort.abort();
  }, []);

  const [linkedProjectCard, setLinkedProjectCard] =
    useState<ProjectGadgetCard | null>(null);

  useEffect(() => {
    pageSectionService
      .listByPage('medical-support')
      .then(items =>
        setSection(
          items.find(item => item.type === 'medical_support_project') ?? null
        )
      )
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let mounted = true;
    const load = () =>
      projectGadgetService
        .getCardByDestination(Page.MEDICAL_SUPPORT)
        .then(card => {
          if (mounted) setLinkedProjectCard(card);
        })
        .catch(() => undefined);
    void load();
    window.addEventListener(projectGadgetChangeEvent, load);
    return () => {
      mounted = false;
      window.removeEventListener(projectGadgetChangeEvent, load);
    };
  }, []);

  const project: MedicalProjectConfig = {
    ...fallbackProject,
    ...section?.project,
    benefits: Array.isArray(section?.project?.benefits)
      ? section.project.benefits
      : fallbackProject.benefits,
  };

  const title = published?.title || section?.title || project.organizationTitle;
  const activeCardUrl =
    project.cardFrontUrl || project.coverImageUrl || DEFAULT_CARD_IMAGE;

  const hasDestinationPanel = Boolean(
    linkedProjectCard?.detail.height &&
      linkedProjectCard.detail.items
        .slice(0, linkedProjectCard.detail.columns)
        .some(item =>
          item.kind === 'html' ? item.html.trim() : item.imageUrls.length
        )
  );

  return (
    <main className="bg-gradient-to-b from-slate-50 to-slate-100 text-slate-900 min-h-[calc(100vh-80px)] flex flex-col">
      {hasDestinationPanel && linkedProjectCard && (
        <section data-project-destination-section className="px-4 sm:px-6 shrink-0">
          <div className="mx-auto max-w-6xl">
            <ProjectDetailPanel card={linkedProjectCard} />
          </div>
        </section>
      )}

      {/* Centered card showcase — single column, compact */}
      <section className="flex-1 px-4 py-6 sm:px-6 flex flex-col items-center justify-center min-h-0">
        <div className="w-full max-w-3xl flex flex-col items-center">

          {/* Breadcrumb + title */}
          <div className="shrink-0 text-center mb-6">
            <nav className="flex items-center justify-center gap-2 text-xs font-semibold text-slate-400 mb-2">
              <button
                onClick={() => onNavigate(Page.HOME)}
                className="hover:text-orange-600 transition-colors"
              >
                Home
              </button>
              <span>/</span>
              <span className="text-slate-600">Projects</span>
              <span>/</span>
              <span className="text-orange-600 font-bold">{title}</span>
            </nav>
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 border border-emerald-200/80 px-3 py-1 text-[10px] font-bold text-emerald-700 mb-2">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>{project.eyebrow}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-950 leading-tight">
              {title}
            </h1>
          </div>

          {/* 3D Card presentation */}
          <div
            className="relative w-full max-w-[480px] mb-6"
            style={{
              perspective: '1200px',
            }}
          >
            {/* Card shadow layer */}
            <div
              className="absolute inset-0 rounded-2xl blur-2xl opacity-30"
              style={{
                background: 'linear-gradient(135deg, #ea580c, #d97706, #ea580c)',
                transform: 'translateY(20px) scale(0.95)',
              }}
            />
            {/* Card body with 3D tilt */}
            <div
              className="relative rounded-2xl overflow-hidden transition-transform duration-500 hover:rotate-y-2 hover:rotate-x-2"
              style={{
                transform: 'rotateX(2deg) rotateY(-2deg)',
                transformStyle: 'preserve-3d',
                boxShadow:
                  '0 25px 60px -12px rgba(0,0,0,0.35), 0 15px 30px -8px rgba(0,0,0,0.2), inset 0 1px 0 rgba(255,255,255,0.1)',
              }}
            >
              <div className="bg-white">
                {project.cardFrontUrl && project.cardBackUrl ? (
                  <div className="flex flex-col">
                    <img
                      src={project.cardFrontUrl}
                      alt="Card Front"
                      className="w-full h-auto object-contain"
                    />
                    <img
                      src={project.cardBackUrl}
                      alt="Card Back"
                      className="w-full h-auto object-contain"
                    />
                  </div>
                ) : (
                  <img
                    src={activeCardUrl}
                    alt="Prescription Drug Discount Card"
                    className="w-full h-auto object-contain"
                  />
                )}
              </div>
            </div>
          </div>

          {/* Request Card button */}
          <button
            type="button"
            onClick={() => requestDialog.current?.showModal()}
            disabled={!published?.acceptingApplications}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-700 hover:to-amber-700 px-8 py-3.5 text-sm font-bold text-white shadow-lg shadow-orange-600/30 transition-all hover:shadow-orange-600/40 hover:-translate-y-0.5 active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <CreditCard size={18} />
            <span>Request Card</span>
            <ArrowRight size={16} />
          </button>
          {!published?.acceptingApplications && <p className="mt-3 text-xs text-slate-600" role="status">
            {availability === 'loading' ? 'Checking application availability…' : availability === 'error' ? 'Application availability could not be loaded.' : 'Card requests are currently closed.'}
          </p>}
        </div>
      </section>

      <section className="mx-auto w-full max-w-xl px-4 pb-6"><ProjectStatusForm/></section>
      {published?.acceptingApplications && <dialog ref={requestDialog} aria-labelledby="medical-request-title" className="max-h-[90vh] w-[min(94vw,560px)] overflow-auto rounded-2xl border bg-white p-5 shadow-2xl backdrop:bg-slate-950/60">
        <header className="mb-4 flex items-center justify-between gap-2 border-b pb-3">
          <h2 id="medical-request-title" className="text-lg font-bold">{title}</h2>
          <button type="button" className="rounded-lg border p-2" aria-label="Close application" onClick={() => requestDialog.current?.close()}><X size={16}/></button>
        </header>
        <ProjectApplicationForm key={published.id} project={published}/>
      </dialog>}
    </main>
  );
};
