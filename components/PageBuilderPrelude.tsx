import React, { useEffect, useMemo, useState } from 'react';
import { Page, type PageSection } from '../types';
import { sectionService } from '../services/sectionService';
import { galleryRepository } from '../services/galleryRepository';
import { getHomeGadget, getHomeGadgetByComponent } from '../services/homeGadgetCatalog';
import type { GalleryDisplayRecord } from '../domain/media';
import { normalizeMobileLayout } from '../domain/mobileLayout';
import type { PageSection as GalleryPageSection } from '../services/pageSectionService';
import { useNavigation } from '../lib/NavigationContext';
import { SectionRenderer } from './SectionRenderer';
import { DeferredDisplay, isDisplayAutoplayEnabled } from './gallery/DisplayRuntime';
import { GalleryDisplayRenderer } from './gallery/DisplayRenderer';
import { PageSectionRenderer } from './gallery/PageSectionRenderer';
import { HomeSmartSlider, HomeWideSlider } from './home/HomeVisualSliders';
import { FacebookCommunitySection, HomeManagementTeam } from './home/HomeContentSections';
import SponsorMarquee from './SponsorMarquee';
import { HomePostGrid } from './post/PostGridGadget';
import { HomeActionProject } from './project/ActionProjectGadget';
import { HomeEventShowcase } from './event/EventShowcaseGadget';


import { displayForSection, pageFrames } from '../services/pageFrames';
import { projectGadgetService } from '../services/projectGadgetService';
import type { ProjectGadgetConfig } from '../domain/projectGadgets';
import { contentGadgetService } from '../services/contentGadgetService';
import type { ContentGadgetConfig } from '../domain/contentGadgets';
import { HomeContentGadget } from './content/ContentGadgetRenderer';

const videoSectionForDisplay = (display: GalleryDisplayRecord): GalleryPageSection => {
  const behavior = display.behavior ?? {};
  return {
    id: `page-builder-video-${display.id}`,
    title: display.name,
    type: 'video_gallery',
    page: 'page-builder',
    slot: `page_builder_${display.id}`,
    status: 'active',
    order: 1,
    albumIds: display.sourceAlbumIds,
    fileIds: display.sourceFileIds,
    videoUrls: Array.isArray(behavior.externalUrls) ? behavior.externalUrls.map(String) : [],
    featuredUrls: Array.isArray(behavior.featuredVideoUrls) ? behavior.featuredVideoUrls.map(String) : [],
    style: String(behavior.videoStyle || 'modern-playlist'),
    aspect: String(behavior.aspect || 'wide'),
    maxItems: Math.max(1, Number(behavior.maxItems) || 12),
    mobileLayout: normalizeMobileLayout(
      (behavior.mobile as Record<string, unknown> | undefined) ?? behavior,
      { mode: 'slider', columns: 2, rows: 1 },
      [1, 2],
    ),
    autoplay: isDisplayAutoplayEnabled(display),
    autoPlayTabs: Boolean(behavior.autoTabCycle) && isDisplayAutoplayEnabled(display),
  };
};

const PageBuilderGadget: React.FC<{
  section: PageSection;
  displays: readonly GalleryDisplayRecord[];
  projects: ProjectGadgetConfig[];
  contents: ContentGadgetConfig[];
}> = ({ section, displays, projects, contents }) => {
  const { onNavigate } = useNavigation();
  const selectedDisplay = displayForSection(section, displays);

  switch (section.componentName) {
    case 'HomeHero':
      return selectedDisplay
        ? <DeferredDisplay display={selectedDisplay} reserveHeight={260}><HomeWideSlider display={selectedDisplay} /></DeferredDisplay>
        : null;
    case 'HomeSmartGallery':
      return selectedDisplay
        ? <DeferredDisplay display={selectedDisplay} reserveHeight={250}><HomeSmartSlider display={selectedDisplay} /></DeferredDisplay>
        : null;
    case 'HomeBannerGallery':
      return selectedDisplay
        ? <DeferredDisplay display={selectedDisplay} reserveHeight={280}><GalleryDisplayRenderer kind="banner" display={selectedDisplay} /></DeferredDisplay>
        : null;
    case 'HomeSocialMagic':
      return selectedDisplay
        ? <DeferredDisplay display={selectedDisplay} reserveHeight={400}><GalleryDisplayRenderer kind="social_magic" display={selectedDisplay} /></DeferredDisplay>
        : null;
    case 'HomePhotoGalleryTabs':
      return selectedDisplay
        ? <DeferredDisplay display={selectedDisplay} reserveHeight={360}><GalleryDisplayRenderer kind="tabs" display={selectedDisplay} /></DeferredDisplay>
        : null;
    case 'HomeGalleryGrid':
      return selectedDisplay
        ? <DeferredDisplay display={selectedDisplay} reserveHeight={360}><GalleryDisplayRenderer kind="grid" display={selectedDisplay} /></DeferredDisplay>
        : null;
    case 'HomeVideoGallery':
      return selectedDisplay
        ? <DeferredDisplay display={selectedDisplay} reserveHeight={420}><PageSectionRenderer section={videoSectionForDisplay(selectedDisplay)} /></DeferredDisplay>
        : null;
    case 'SponsorMarquee':
      return <SponsorMarquee />;
    case 'HomeActionProject':
      return <HomeActionProject config={section.gadgetInstanceId ? projects.find(p => p.id === section.gadgetInstanceId) : projects[0]} onNavigate={onNavigate} />;
    case 'HomeEventShowcase':
      return <HomeEventShowcase instanceId={section.gadgetInstanceId} onNavigate={onNavigate} />;
    case 'HomeTeamGallery':
      return <HomeManagementTeam groupId={section.gadgetInstanceId} />;
    case 'HomeFacebook':
      return <FacebookCommunitySection />;
    case 'HomePostGrid':
      return <HomePostGrid instanceId={section.gadgetInstanceId} />;
    case 'HomeTextSection': {
      const resolved = section.gadgetInstanceId
        ? contents.find(item => item.id === section.gadgetInstanceId)
        : contents.find(item => item.kind === 'text-section');
      return <HomeContentGadget kind="text-section" config={resolved ?? null} instanceId={section.gadgetInstanceId} onNavigate={onNavigate} />;
    }
    case 'HomePageBanner': {
      const resolved = section.gadgetInstanceId
        ? contents.find(item => item.id === section.gadgetInstanceId)
        : contents.find(item => item.kind === 'page-banner');
      return <HomeContentGadget kind="page-banner" config={resolved ?? null} instanceId={section.gadgetInstanceId} onNavigate={onNavigate} />;
    }
    default:
      return null;
  }
};

export const PageBuilderPrelude: React.FC<{ page: Page; position?: 'above' | 'below' | 'all' }> = ({ page, position = 'above' }) => {
  const [version, setVersion] = useState(0);
  const [displays, setDisplays] = useState<GalleryDisplayRecord[]>([]);
  const allSections = useMemo(
    () => sectionService.getPageBuilderSections(page),
    [page, version],
  );
  const pageConfig = sectionService.getPageConfig(page);
  const effectivePosition = pageConfig?.replaceLegacyBody ? 'all' : position;
  const sections = useMemo(
    () => effectivePosition === 'all'
      ? allSections
      : allSections.filter(section => (section.layout?.pagePlacement || 'above') === effectivePosition),
    [allSections, effectivePosition],
  );
  const needsDisplays = sections.some(section => {
    const gadget = getHomeGadget(section.gadgetId) ?? getHomeGadgetByComponent(section.componentName);
    return Boolean(gadget?.displayKind);
  });

  useEffect(() => sectionService.subscribe(() => setVersion(value => value + 1)), []);

  useEffect(() => {
    if (!needsDisplays) return undefined;
    return galleryRepository.subscribeActiveDisplays(
      items => {
        const active = items.filter(item => item.status === 'active');
        setDisplays(active);
      },
      error => console.error('Failed to subscribe page-builder displays', error),
    );
  }, [needsDisplays]);

  const [projects, setProjects] = useState<ProjectGadgetConfig[]>([]);
  const needsProjects = sections.some(s => s.visible && s.componentName === 'HomeActionProject');
  useEffect(() => {
    if (!needsProjects) return;
    return projectGadgetService.subscribePublished(items => setProjects(items.filter(p => p.status === 'active')));
  }, [needsProjects]);

  const [contents, setContents] = useState<ContentGadgetConfig[]>([]);
  const needsContents = sections.some(s => s.visible && (s.componentName === 'HomeTextSection' || s.componentName === 'HomePageBanner'));
  useEffect(() => {
    if (!needsContents) return;
    return contentGadgetService.subscribePublished(items => setContents(items.filter(c => c.status === 'active')));
  }, [needsContents]);

  const frames = pageFrames(sections, displays, projects);
  if (!frames.length) return null;

  return (
    <div data-page-builder-prelude={page} data-prelude-position={effectivePosition}>
      {frames.map(section => (
        <SectionRenderer key={section.id} section={section}>
          <PageBuilderGadget section={section} displays={displays} projects={projects} contents={contents} />
        </SectionRenderer>
      ))}
    </div>
  );
};
