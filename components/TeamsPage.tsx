import React, { useState, useEffect, useMemo, useRef } from 'react';
import { PageLayoutRenderer } from './PageLayoutRenderer';
import { Users } from 'lucide-react';
import { sectionService } from '../services/sectionService';
import { PageConfig, Page, TeamMember, TeamTabGroup } from '../types';
import { useSiteData } from '../hooks/useSiteData';
import { useIsMobileViewport } from '../hooks/useIsMobileViewport';
import { mobileGridColsClass, mobileItemBudget, type MobileLayoutConfig } from '../domain/mobileLayout';
import Button from './ui/Button';
import Card from './ui/Card';
import SectionHeader from './ui/SectionHeader';
import { MobileSwipeCarousel } from './ui/MobileSwipeCarousel';
import { ScrollableTabStrip } from './ui/ScrollableTabStrip';
import { PageBanner, TeamMemberCard } from './PageContent';
import { SectionRenderer } from './SectionRenderer';
import { motion, AnimatePresence } from 'framer-motion';
import { PageScrollSpy } from './PageScrollSpy';
import { useAutoplayPermission } from './gallery/DisplayRuntime';

const CategorySpy = ({ categories, activeCat, onChange }: { categories: string[], activeCat: string, onChange: (c: string) => void }) => {
    const [isHovered, setIsHovered] = useState(false);
    return (
      <div 
        className="fixed left-2 top-1/3 z-[100] hidden -translate-y-1/2 xl:block"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        <motion.div layout className={`flex flex-col gap-3 rounded-2xl border border-white/60 bg-white/70 p-3 shadow-[0_8px_32px_rgba(0,0,0,0.1)] backdrop-blur-xl transition-all duration-500 ease-out ${isHovered ? 'w-[220px] items-start' : 'w-10 items-center'}`}>
          {categories.map((cat) => {
            const isActive = activeCat === cat;
            return (
              <button
                key={cat}
                onClick={() => onChange(cat)}
                className="group relative flex w-full items-center justify-start"
              >
                <motion.div
                  layout
                  className={`h-2 rounded-full transition-all duration-300 ${
                    isActive
                      ? 'bg-red-500 shadow-md shadow-red-500/50'
                      : 'bg-slate-300 group-hover:bg-orange-400'
                  } ${isHovered ? 'w-2 flex-shrink-0' : isActive ? 'w-full' : 'w-2'}`}
                />
                <AnimatePresence>
                  {isHovered && (
                    <motion.span
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -10 }}
                      className={`ml-3 whitespace-nowrap text-[10px] font-bold tracking-wider uppercase transition-colors duration-200 ${
                        isActive ? 'text-red-600 drop-shadow-sm' : 'text-slate-600 group-hover:text-orange-500'
                      }`}
                    >
                      {cat}
                    </motion.span>
                  )}
                </AnimatePresence>
              </button>
            );
          })}
        </motion.div>
      </div>
    );
};

const TeamTabGroupDirectorySection: React.FC<{ group: TeamTabGroup, teams: TeamMember[], autoplayConfig: any, gridColsClass: string, teamMobileLayout: MobileLayoutConfig, teamCardDesign: 'design1' | 'design2', initialCategory?: string }> = ({ group, teams, autoplayConfig, gridColsClass, teamMobileLayout, teamCardDesign, initialCategory }) => {
    const categories = useMemo(() => group?.tabs?.map(tab => tab.name) || [], [group?.tabs]);
    const isMobile = useIsMobileViewport();
        
    const initCat = initialCategory && categories.includes(initialCategory) ? initialCategory : categories[0] || '';
    const [activeCat, setActiveCat] = useState(initCat);
    const [hoveredCat, setHoveredCat] = useState<string | null>(null);
    const [visibleCount, setVisibleCount] = useState(8);
    const [isUserInteracted, setIsUserInteracted] = useState(false);
    const sectionRef = useRef<HTMLDivElement>(null);
    const autoplaySpeed = Math.min(30, Math.max(2, Number(autoplayConfig?.speed) || 6));
    const autoplayAllowed = useAutoplayPermission(autoplayConfig?.autoplay === true, sectionRef, 0.35);
    
    let filteredTeams: TeamMember[] = [];
    const activeTab = group?.tabs?.find(t => t.name === activeCat);
    if (activeTab) {
        filteredTeams = activeTab.memberIds.map(id => teams.find(t => t.id === id)).filter(Boolean) as TeamMember[];
    }

    useEffect(() => {
        setActiveCat(categories.includes(initialCategory || '') ? initialCategory || '' : categories[0] || '');
    }, [categories, initialCategory]);

    // Autoplay category switching effect
    useEffect(() => {
        if (!autoplayAllowed || isUserInteracted || categories.length <= 1) return;

        const interval = setInterval(() => {
            setActiveCat((current) => {
                const currentIndex = categories.indexOf(current);
                const nextIndex = (currentIndex + 1) % categories.length;
                return categories[nextIndex] || categories[0];
            });
            setVisibleCount(8); // Reset visible items on auto-switch
        }, autoplaySpeed * 1000); // Cycle based on config speed

        return () => clearInterval(interval);
    }, [autoplayAllowed, autoplaySpeed, categories, isUserInteracted]);

    const handleCategoryChange = (cat: string) => {
        setActiveCat(cat);
        setVisibleCount(8); // Reset to 8 when category changes
        setIsUserInteracted(true); // Permanently disable autoplay once user manually selects a category
    }
    
    const displayedTeams = filteredTeams.slice(0, visibleCount);
    const useMobileSlider = isMobile && teamMobileLayout.mode === 'slider' && filteredTeams.length > 1;
    const mobColsClass = mobileGridColsClass(teamMobileLayout.columns);
    const mobileBudget = mobileItemBudget(teamMobileLayout.columns, teamMobileLayout.rows, filteredTeams.length || 8);

    useEffect(() => {
        if (isMobile) setVisibleCount(mobileBudget);
        else setVisibleCount(8);
    }, [isMobile, mobileBudget, activeCat]);

    if (categories.length === 0) return null;

    return (
        <div ref={sectionRef} className="mb-12 sm:mb-24">
            <CategorySpy categories={categories} activeCat={activeCat} onChange={handleCategoryChange} />
            
            <div className="mb-3 sm:mb-5 text-center sm:-translate-y-4">
                <p className="hidden sm:block text-xs font-bold uppercase tracking-[0.3em] text-red-500 mb-2 drop-shadow-sm">{group.name}</p>
                <h2 className="text-xl sm:font-serif sm:italic sm:text-4xl font-black tracking-tight sm:tracking-tighter text-slate-900 sm:bg-clip-text sm:text-transparent sm:bg-gradient-to-r sm:from-slate-900 sm:to-slate-700 mb-1 sm:mb-3">
                    {group.name || 'Our Team'}
                </h2>
                <p className="text-slate-500 max-w-2xl mx-auto text-xs sm:text-lg font-normal sm:font-light truncate sm:whitespace-normal px-2">
                    Filter by team focus and explore member profiles.
                </p>
            </div>

            <ScrollableTabStrip
                activeKey={activeCat}
                ariaLabel={`${group.name || 'Team'} categories`}
                desktopAlign="center"
                fadeTone="white"
                className="mb-4 sm:mb-8 sm:-translate-y-2"
                surfaceClassName="rounded-full sm:rounded-[2rem] border border-slate-200/80 bg-white/90 p-1 sm:p-1.5 shadow-[0_4px_20px_rgba(0,0,0,0.04)] backdrop-blur-xl"
                trackClassName="gap-1 sm:gap-1.5"
            >
                {categories.map((cat) => {
                    const isActive = activeCat === cat;
                    return (
                        <button
                            key={cat}
                            role="tab"
                            aria-selected={isActive}
                            data-tab-active={isActive ? 'true' : undefined}
                            onClick={() => handleCategoryChange(cat)}
                            onMouseEnter={() => setHoveredCat(cat)}
                            onMouseLeave={() => setHoveredCat(null)}
                            className={`relative shrink-0 whitespace-nowrap px-3.5 py-1.5 sm:px-5 sm:py-2.5 text-xs sm:text-sm font-bold tracking-wide rounded-full transition-all duration-300 z-10 ${
                                isActive || (hoveredCat === cat && !isActive) ? 'text-white drop-shadow-md' : 'text-slate-600'
                            }`}
                        >
                            {hoveredCat === cat && !isActive && (
                                <motion.div
                                    layoutId={`hoverTabTeam-${group.id}`}
                                    className="absolute inset-0 bg-gradient-to-r from-orange-400 to-orange-500 rounded-full shadow-[0_4px_12px_rgba(249,115,22,0.4)] border border-orange-400/50 -z-20"
                                    transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                                />
                            )}
                            {isActive && (
                                <motion.div
                                    layoutId={`activeTabTeam-${group.id}`}
                                    className="absolute inset-0 bg-gradient-to-r from-red-600 to-red-500 rounded-full shadow-[0_4px_12px_rgba(220,38,38,0.4)] border border-red-500/50 -z-10"
                                    transition={{ type: "spring", bounce: 0.25, duration: 0.5 }}
                                />
                            )}
                            {cat}
                        </button>
                    );
                })}
            </ScrollableTabStrip>

            {useMobileSlider ? (
                <MobileSwipeCarousel columns={teamMobileLayout.columns} gapClass="gap-2.5" ariaLabel={`${group.name} members`}>
                    {filteredTeams.map(member => (
                        <div key={member.id} className="h-full">
                            <TeamMemberCard member={member} teamCardDesign={teamCardDesign} />
                        </div>
                    ))}
                </MobileSwipeCarousel>
            ) : (
            <div className={`grid ${mobColsClass} gap-2.5 sm:gap-4 sm:grid-cols-2 ${gridColsClass}`}>
                {displayedTeams.map(member => (
                    <div key={member.id} className="h-full">
                        <TeamMemberCard member={member} teamCardDesign={teamCardDesign} />
                    </div>
                ))}
            </div>
            )}

            {!useMobileSlider && visibleCount < filteredTeams.length && (
                <div className="mt-10 flex justify-center">
                    <Button 
                        onClick={() => setVisibleCount(prev => prev + 8)}
                        className="rounded-full px-8 bg-slate-900 text-white hover:bg-slate-800 shadow-[0_4px_14px_0_rgb(0,0,0,0.39)] hover:shadow-[0_6px_20px_rgba(0,0,0,0.23)] hover:-translate-y-0.5 transition-all duration-300"
                    >
                        Load More
                    </Button>
                </div>
            )}

            {filteredTeams.length === 0 && (
                <Card className="mt-8 p-10 text-center">
                    <p className="text-sm text-slate-500">No members found in this tab.</p>
                </Card>
            )}
        </div>
    );
};

export const TeamDirectory: React.FC<{ initialCategory?: string }> = ({ initialCategory }) => {
    const { teams, teamTabGroups, teamTabsAutoplayConfig, teamGridColumns, teamMobileLayout, teamCardDesign } = useSiteData();
    const activeGroups = teamTabGroups ? teamTabGroups.filter(g => g.displayLocation === 'teams' || g.displayLocation === 'both') : [];
    
    const gridColsClass = {
        3: 'lg:grid-cols-3 xl:grid-cols-3',
        4: 'lg:grid-cols-3 xl:grid-cols-4',
        5: 'lg:grid-cols-4 xl:grid-cols-5'
    }[teamGridColumns] || 'lg:grid-cols-3 xl:grid-cols-4';

    if (activeGroups.length === 0) return null;

    return (
        <>
            {activeGroups.map(group => (
                <TeamTabGroupDirectorySection 
                    key={group.id} 
                    group={group} 
                    teams={teams} 
                    autoplayConfig={teamTabsAutoplayConfig} 
                    gridColsClass={gridColsClass} 
                    teamMobileLayout={teamMobileLayout}
                    teamCardDesign={teamCardDesign}
                    initialCategory={initialCategory} 
                />
            ))}
        </>
    );
};

export const JoinLeadership = () => {
    const { getTxt } = useSiteData();

    return (
        <div className="mx-auto max-w-3xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-300">Join Leadership</p>
            <h3 className="mt-3 font-heading text-4xl font-bold">
                {getTxt('join_leadership_title', 'Want to join our executive team?')}
            </h3>
            <p className="mt-3 text-sm text-slate-300">
                {getTxt('join_leadership_desc', 'We are looking for organizers, creatives, and community leaders.')}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Button>Apply Now</Button>
                <Button variant="outline" className="border-white/25 bg-white/10 text-white hover:bg-white/20">
                    View Requirements
                </Button>
            </div>
        </div>
    );
};

export const TeamsPage: React.FC<{ category?: string; title?: string }> = ({ category = 'All', title = 'Our Team' }) => {
    const [pageConfig, setPageConfig] = useState<PageConfig | undefined>(undefined);
    const { getTxt } = useSiteData();

    useEffect(() => {
        const init = async () => {
            await sectionService.initialize();
            setPageConfig(sectionService.getPageConfig(Page.OUR_TEAMS));
        };
        init();
    }, []);

    if (!pageConfig) return null;

    const renderSection = (componentName: string) => {
        switch (componentName) {
            case 'PageBanner':
                return (
                    <PageBanner
                        title={title}
                        subtitle={getTxt('teams_subtitle', 'Passionately preserving global heritage through art and community action.')}
                        bgImage="/images/prio-bangla-logo-cutout.png"
                        icon={<Users size={28} />}
                    />
                );
            case 'TeamDirectory':
                return <TeamDirectory initialCategory={category} />;
            case 'JoinLeadership':
                return <JoinLeadership />;
            default:
                return null;
        }
    };

    return (
        <div className="min-h-screen bg-white relative">
            <PageScrollSpy sections={pageConfig.sections} position="right" />
            <PageLayoutRenderer pageConfig={pageConfig} renderSection={renderSection} />
        </div>
    );
};
