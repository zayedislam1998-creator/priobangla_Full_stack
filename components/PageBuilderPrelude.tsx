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


import { displayForSection, pageFrames } from '../services/pageFrames';
import { projectGadgetService } from '../services/projectGadgetService';
import type { ProjectGadgetConfig } from '../domain/projectGadgets';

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
}> = ({ section, displays, projects }) => {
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
    case 'HomeTeamGallery':
      return <HomeManagementTeam groupId={section.gadgetInstanceId} />;
    case 'HomeFacebook':
      return <FacebookCommunitySection />;
    case 'HomePostGrid':
      return <HomePostGrid instanceId={section.gadgetInstanceId} />;
    default:
      return null;
  }
};

export const PageBuilderPrelude: React.FC<{ page: Page }> = ({ page }) => {
  const [version, setVersion] = useState(0);
  const [displays, setDisplays] = useState<GalleryDisplayRecord[]>([]);
  const sections = useMemo(
    () => sectionService.getPageBuilderSections(page),
    [page, version],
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

  const frames = pageFrames(sections, displays, projects);
  if (!frames.length) return null;

  return (
    <div data-page-builder-prelude={page}>
      {frames.map(section => (
        <SectionRenderer key={section.id} section={section}>
          <PageBuilderGadget section={section} displays={displays} projects={projects} />
        </SectionRenderer>
      ))}
    </div>
  );
};
