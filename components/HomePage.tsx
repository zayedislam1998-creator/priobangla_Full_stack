import React, { useEffect, useState } from 'react';
import { Page } from '../types';
import { sectionService } from '../services/sectionService';
import { galleryRepository } from '../services/galleryRepository';
import { GalleryDisplayRenderer } from './gallery/DisplayRenderer';
import { PageSectionRenderer } from './gallery/PageSectionRenderer';
import { DeferredDisplay, isDisplayAutoplayEnabled } from './gallery/DisplayRuntime';
import { SectionRenderer } from './SectionRenderer';
import { PageScrollSpy } from './PageScrollSpy';
import type { GalleryDisplayRecord } from '../domain/media';
import { normalizeMobileLayout } from '../domain/mobileLayout';
import { pageSectionService, type PageSection } from '../services/pageSectionService';
import SponsorMarquee from './SponsorMarquee';
import { HomeSmartSlider, HomeWideSlider } from './home/HomeVisualSliders';
import { FacebookCommunitySection, HomeManagementTeam } from './home/HomeContentSections';
import { displayForSection, pageFrames } from '../services/pageFrames';
import { HomePostGrid } from './post/PostGridGadget';
import { HomeActionProject } from './project/ActionProjectGadget';
import type { ProjectGadgetConfig } from '../domain/projectGadgets';
import { projectGadgetService } from '../services/projectGadgetService';
import type { ContentGadgetConfig } from '../domain/contentGadgets';
import { contentGadgetService } from '../services/contentGadgetService';
import { HomeContentGadget } from './content/ContentGadgetRenderer';
import type { EventGadgetConfig } from '../domain/eventGadgets';
import { eventGadgetService } from '../services/eventGadgetService';
import { HomeEventShowcase } from './event/EventShowcaseGadget';


export const HomePage: React.FC<{ onNavigate: (p: Page) => void }> = ({ onNavigate }) => {
    const [, setSectionVersion] = useState(0);
    const [homepageDisplays, setHomepageDisplays] = useState<GalleryDisplayRecord[]>([]);
    const [projectConfigs, setProjectConfigs] = useState<ProjectGadgetConfig[]>([]);
    const [contentConfigs, setContentConfigs] = useState<ContentGadgetConfig[]>([]);
    const [eventConfigs, setEventConfigs] = useState<EventGadgetConfig[]>([]);
    // Live page sections for video galleries and future managed sections.
    const [homepageSections, setHomepageSections] = useState<PageSection[]>(
        () => pageSectionService.readCache('home')
    );
    const config = sectionService.getPageConfig(Page.HOME);

    useEffect(() => {
        const init = async () => {
            await sectionService.initialize();
            setSectionVersion(value => value + 1);
        };
        init();
        return sectionService.subscribe(() => {
            setSectionVersion(value => value + 1);
        });
    }, []);

    // Published Visual Builder displays. These are the authoritative visual components for homepage slots.
    useEffect(() => {
        return galleryRepository.subscribeActiveDisplays(
            items => {
                const active = items.filter(item => item.status === 'active');
                setHomepageDisplays(active);
            },
            error => console.error('Failed to subscribe homepage displays', error),
        );
    }, []);

    // Live page_sections (video gallery, image grid, etc.)
    useEffect(() => {
        return pageSectionService.subscribeByPage(
            'home',
            all => setHomepageSections(all.filter(s => s.status === 'active')),
            err => console.error('Failed to subscribe home page sections', err),
        );
    }, []);

    // Live published Project Visualizers
    useEffect(() => {
        return projectGadgetService.subscribePublished(
            items => setProjectConfigs(items.filter(item => item.status === 'active')),
            err => console.error('Failed to subscribe project visualizers', err),
        );
    }, []);

    // Live published Text & Banner Gadgets
    useEffect(() => {
        return contentGadgetService.subscribePublished(
            items => setContentConfigs(items.filter(item => item.status === 'active')),
            err => console.error('Failed to subscribe content gadgets', err),
        );
    }, []);

    // Live published Event Showcases
    useEffect(() => {
        return eventGadgetService.subscribePublished(
            items => setEventConfigs(items.filter(item => item.status === 'active')),
            err => console.error('Failed to subscribe event showcases', err),
        );
    }, []);

    // Resolve a managed page section by its stable slot key.
    const inSection = (slot: string) =>
        homepageSections.find(s => s.slot === slot) ?? null;

    if (!config) return <div className="min-h-[65vh] animate-pulse bg-slate-50" aria-busy="true" />;

    const sections = [...config.sections].sort((a, b) => a.order - b.order);
    const videoSection = inSection('home_video_gallery');
    const projectConfigForSection = (section: (typeof sections)[number]): ProjectGadgetConfig | null => {
        if (section.gadgetInstanceId) {
            return projectConfigs.find(item => item.id === section.gadgetInstanceId) ?? null;
        }
        return projectConfigs[0] ?? null;
    };
    const videoSectionFor = (videoDisplay: GalleryDisplayRecord | null): PageSection | null => {
      const videoBehavior = videoDisplay?.behavior ?? {};
      return videoDisplay
        ? {
            ...(videoSection ?? {
                id: `display-section-${videoDisplay.id}`,
                title: videoDisplay.name,
                type: 'video_gallery' as const,
                page: 'home',
                slot: 'home_video_gallery',
                status: 'active' as const,
                order: 11,
                albumIds: [],
                fileIds: [],
                videoUrls: [],
                style: 'modern-playlist',
                maxItems: 12,
            }),
            title: videoDisplay.name,
            albumIds: videoDisplay.sourceAlbumIds,
            fileIds: videoDisplay.sourceFileIds,
            videoUrls: Array.isArray(videoBehavior.externalUrls) ? videoBehavior.externalUrls.map(String) : [],
            featuredUrls: Array.isArray(videoBehavior.featuredVideoUrls) ? videoBehavior.featuredVideoUrls.map(String) : [],
            style: String(videoBehavior.videoStyle || 'modern-playlist'),
            aspect: String(videoBehavior.aspect || 'wide'),
            maxItems: Math.max(1, Number(videoBehavior.maxItems) || 12),
            mobileLayout: normalizeMobileLayout(
              (videoBehavior.mobile as Record<string, unknown> | undefined) ?? videoBehavior,
              { mode: 'slider', columns: 2, rows: 1 },
              [1, 2],
            ),
            autoplay: isDisplayAutoplayEnabled(videoDisplay),
            autoPlayTabs: Boolean(videoBehavior.autoTabCycle) && isDisplayAutoplayEnabled(videoDisplay),
        }
        : videoSection;
    };
    const renderedSections = pageFrames(sections, homepageDisplays, projectConfigs, Boolean(videoSection));
    const scrollSpySections = renderedSections.map(section => ({ id: section.id, title: section.title }));

    return (
        <div className="bg-white flex flex-col min-h-screen relative">
            <PageScrollSpy sections={scrollSpySections} />
            {renderedSections.map(section => {
                let component: React.ReactNode = null;
                const selectedDisplay = displayForSection(section, homepageDisplays);

                switch (section.componentName) {
                    case 'HomeHero':
                        component = selectedDisplay
                            ? <DeferredDisplay display={selectedDisplay} reserveHeight={260}><HomeWideSlider display={selectedDisplay} fluid /></DeferredDisplay>
                            : null;
                        break;
                    case 'SponsorMarquee':
                        component = <SponsorMarquee />;
                        break;
                    case 'HomeActionProject': {
                        const resolvedProject = projectConfigForSection(section);
                        component = resolvedProject
                            ? <HomeActionProject config={resolvedProject} instanceId={section.gadgetInstanceId} onNavigate={onNavigate} />
                            : null;
                        break;
                    }
                    case 'HomeSmartGallery':
                        component = selectedDisplay
                            ? <DeferredDisplay display={selectedDisplay} reserveHeight={250}><HomeSmartSlider display={selectedDisplay} /></DeferredDisplay>
                            : null;
                        break;
                    case 'HomeBannerGallery':
                        component = selectedDisplay
                            ? <DeferredDisplay display={selectedDisplay} reserveHeight={280}><GalleryDisplayRenderer kind="banner" display={selectedDisplay} /></DeferredDisplay>
                            : null;
                        break;
                    case 'HomeTeamGallery':
                        component = <HomeManagementTeam groupId={section.gadgetInstanceId} />;
                        break;
                    case 'HomeSocialMagic':
                        component = selectedDisplay
                            ? <DeferredDisplay display={selectedDisplay} reserveHeight={400}><GalleryDisplayRenderer kind="social_magic" display={selectedDisplay} /></DeferredDisplay>
                            : null;
                        break;
                    case 'HomePhotoGalleryTabs':
                        component = selectedDisplay
                            ? <DeferredDisplay display={selectedDisplay} reserveHeight={360}><GalleryDisplayRenderer kind="tabs" display={selectedDisplay} /></DeferredDisplay>
                            : null;
                        break;
                    case 'HomeGalleryGrid':
                        component = selectedDisplay
                            ? <DeferredDisplay display={selectedDisplay} reserveHeight={360}><GalleryDisplayRenderer kind="grid" display={selectedDisplay} /></DeferredDisplay>
                            : null;
                        break;
                    case 'HomeFacebook':
                        component = <FacebookCommunitySection />;
                        break;
                    case 'HomeEventShowcase': {
                        const resolvedEvent = section.gadgetInstanceId
                            ? eventConfigs.find(item => item.id === section.gadgetInstanceId) ?? null
                            : eventConfigs[0] ?? null;
                        component = <HomeEventShowcase config={resolvedEvent} instanceId={section.gadgetInstanceId} onNavigate={onNavigate} />;
                        break;
                    }
                    case 'HomePostGrid':
                        component = <HomePostGrid instanceId={section.gadgetInstanceId} />;
                        break;
                    case 'HomeTextSection': {
                        const resolved = section.gadgetInstanceId
                            ? contentConfigs.find(item => item.id === section.gadgetInstanceId)
                            : contentConfigs.find(item => item.kind === 'text-section');
                        component = <HomeContentGadget kind="text-section" config={resolved ?? null} instanceId={section.gadgetInstanceId} onNavigate={onNavigate} />;
                        break;
                    }
                    case 'HomePageBanner': {
                        const resolved = section.gadgetInstanceId
                            ? contentConfigs.find(item => item.id === section.gadgetInstanceId)
                            : contentConfigs.find(item => item.kind === 'page-banner');
                        component = <HomeContentGadget kind="page-banner" config={resolved ?? null} instanceId={section.gadgetInstanceId} onNavigate={onNavigate} />;
                        break;
                    }
                    case 'HomeVideoGallery':
                        {
                          const selectedVideoSection = videoSectionFor(selectedDisplay);
                          component = selectedVideoSection
                            ? <DeferredDisplay display={selectedDisplay} loadStrategy={selectedDisplay ? undefined : selectedVideoSection.loadStrategy} reserveHeight={420}><PageSectionRenderer section={selectedVideoSection} /></DeferredDisplay>
                            : null;
                        }
                        break;
                    default:
                        return null;
                }

                return (
                    <SectionRenderer key={section.id} section={section}>
                        {component}
                    </SectionRenderer>
                );
            })}
        </div>
    );
};
