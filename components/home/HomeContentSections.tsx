import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Facebook, HeartPulse, Rocket, Target } from 'lucide-react';
import { motion } from 'framer-motion';
import type { TeamMember, TeamTabGroup } from '../../types';
import { useSiteData } from '../../hooks/useSiteData';
import { useIsMobileViewport } from '../../hooks/useIsMobileViewport';
import { mobileGridColsClass, mobileItemBudget, type MobileLayoutConfig } from '../../domain/mobileLayout';
import { useAutoplayPermission } from '../gallery/DisplayRuntime';
import { TeamMemberCard } from '../PageContent';
import Button from '../ui/Button';
import Card from '../ui/Card';
import SectionHeader from '../ui/SectionHeader';
import { MobileSwipeCarousel } from '../ui/MobileSwipeCarousel';
import { ScrollableTabStrip } from '../ui/ScrollableTabStrip';

export const HomePillars: React.FC<{ getTxt: (key: string, fallback: string) => string }> = ({ getTxt }) => (
    <div>
        <SectionHeader
            eyebrow="Core Programs"
            title="What we focus on"
            description="Our work combines cultural equity, community participation, and youth-led innovation."
            align="center"
            className="mb-4"
        />
        <div className="grid gap-6 md:grid-cols-3">
            {[
                { icon: <Target size={22} />, title: getTxt('home_pillar1_title', 'Cultural Equity'), desc: getTxt('home_pillar1_desc', 'Ensuring every language and heritage has a voice.') },
                { icon: <HeartPulse size={22} />, title: getTxt('home_pillar2_title', 'Community Soul'), desc: getTxt('home_pillar2_desc', 'Connecting families through arts and festivals.') },
                { icon: <Rocket size={22} />, title: getTxt('home_pillar3_title', 'Youth Innovation'), desc: getTxt('home_pillar3_desc', 'Empowering the next generation of cultural leaders.') },
            ].map((pillar) => (
                <Card key={pillar.title} variant="elevated" className="p-6">
                    <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                        {pillar.icon}
                    </div>
                    <h3 className="text-lg font-bold text-slate-900">{pillar.title}</h3>
                    <p className="mt-2 text-sm text-slate-600">{pillar.desc}</p>
                </Card>
            ))}
        </div>
    </div>
);

const TeamTabGroupSection: React.FC<{ group: TeamTabGroup, teams: TeamMember[], autoplayConfig: any, gridColsClass: string, teamMobileLayout: MobileLayoutConfig, teamCardDesign: 'design1' | 'design2', showGroupName: boolean }> = ({ group, teams, autoplayConfig, gridColsClass, teamMobileLayout, teamCardDesign, showGroupName }) => {
    const categories = useMemo(() => group?.tabs?.map(tab => tab.name) || [], [group?.tabs]);
    const isMobile = useIsMobileViewport();
        
    const [activeCat, setActiveCat] = useState(categories[0] || '');
    const [hoveredCat, setHoveredCat] = useState<string | null>(null);
    const defaultMobileBudget = mobileItemBudget(teamMobileLayout.columns, teamMobileLayout.rows, 999);
    const [visibleCount, setVisibleCount] = useState(() => isMobile ? Math.min(defaultMobileBudget, 8) : 8);
    const [isUserInteracted, setIsUserInteracted] = useState(false);
    const sectionRef = useRef<HTMLElement | null>(null);
    const autoplaySpeed = Math.min(30, Math.max(2, Number(autoplayConfig?.speed) || 6));
    const autoplayAllowed = useAutoplayPermission(autoplayConfig?.autoplay === true, sectionRef, 0.35);
    
    let filteredTeams: TeamMember[] = [];
    const activeTab = group?.tabs?.find(t => t.name === activeCat);
    if (activeTab) {
        filteredTeams = activeTab.memberIds.map(id => teams.find(t => t.id === id)).filter(Boolean) as TeamMember[];
    }

    const baseVisibleBudget = isMobile
        ? mobileItemBudget(teamMobileLayout.columns, teamMobileLayout.rows, filteredTeams.length || 8)
        : 8;

    useEffect(() => {
        setVisibleCount(baseVisibleBudget);
    }, [baseVisibleBudget, activeCat, isMobile]);

    useEffect(() => {
        setActiveCat(current => categories.includes(current) ? current : categories[0] || '');
    }, [categories]);

    useEffect(() => {
        if (!autoplayAllowed || isUserInteracted || categories.length <= 1) return;

        const interval = setInterval(() => {
            setActiveCat((current) => {
                const currentIndex = categories.indexOf(current);
                const nextIndex = (currentIndex + 1) % categories.length;
                return categories[nextIndex] || categories[0];
            });
            setVisibleCount(baseVisibleBudget);
        }, autoplaySpeed * 1000);

        return () => clearInterval(interval);
    }, [autoplayAllowed, autoplaySpeed, categories, isUserInteracted, baseVisibleBudget]);

    const handleCategoryChange = (cat: string) => {
        setActiveCat(cat);
        setVisibleCount(baseVisibleBudget);
        setIsUserInteracted(true);
    };
    
    const displayedTeams = filteredTeams.slice(0, visibleCount);
    const useMobileSlider = isMobile && teamMobileLayout.mode === 'slider' && filteredTeams.length > 1;
    const mobColsClass = mobileGridColsClass(teamMobileLayout.columns);

    if (categories.length === 0) return null;

    return (
        <section ref={sectionRef} className="mx-auto w-full max-w-7xl px-3 sm:px-4 font-sans">
            {showGroupName && (
                <div className="flex items-center gap-2 mb-5 sm:mb-8 px-1 sm:px-2">
                    <div className="h-6 sm:h-7 w-1.5 sm:w-2 rounded-full bg-red-650"></div>
                    <h3 className="text-lg sm:text-2xl font-bold text-slate-900">{group.name}</h3>
                </div>
            )}

            {/* Tabs — single-line horizontal touch-scrollable strip with right/left swipe indicators */}
            <ScrollableTabStrip
                activeKey={activeCat}
                ariaLabel={`${group.name || 'Team'} categories`}
                desktopAlign="center"
                fadeTone="white"
                className="mb-3.5 sm:mb-7"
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
                                    layoutId={`hoverTabTeamHome-${group.id}`}
                                    className="absolute inset-0 bg-gradient-to-r from-orange-400 to-orange-500 rounded-full shadow-[0_4px_12px_rgba(249,115,22,0.4)] border border-orange-400/50 -z-20"
                                    transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                                />
                            )}
                            {isActive && (
                                <motion.div
                                    layoutId={`activeTabTeamHome-${group.id}`}
                                    className="absolute inset-0 bg-gradient-to-r from-red-600 to-red-500 rounded-full shadow-[0_4px_12px_rgba(220,38,38,0.4)] border border-red-500/50 -z-10"
                                    transition={{ type: "spring", bounce: 0.25, duration: 0.5 }}
                                />
                            )}
                            {cat}
                        </button>
                    );
                })}
            </ScrollableTabStrip>

            {/* Grid or Mobile Swipe Slider */}
            {useMobileSlider ? (
                <MobileSwipeCarousel columns={teamMobileLayout.columns} gapClass="gap-2.5" ariaLabel={`${group.name} members`}>
                    {filteredTeams.map((member, index) => (
                        <div key={member.id} className="h-full">
                            <TeamMemberCard member={member} priority={index < 4} teamCardDesign={teamCardDesign} />
                        </div>
                    ))}
                </MobileSwipeCarousel>
            ) : (
                <>
                    <div className={`grid ${mobColsClass} gap-2.5 sm:gap-4 sm:grid-cols-2 ${gridColsClass}`}>
                        {displayedTeams.map((member, index) => (
                            <div key={member.id}>
                                <TeamMemberCard member={member} priority={index < 4} teamCardDesign={teamCardDesign} />
                            </div>
                        ))}
                    </div>

                    {/* Load More */}
                    {visibleCount < filteredTeams.length && (
                        <div className="mt-6 sm:mt-10 flex justify-center">
                            <Button 
                                onClick={() => setVisibleCount(prev => prev + (isMobile ? Math.max(2, teamMobileLayout.columns * 2) : 8))}
                                className="rounded-full px-6 sm:px-8 text-xs sm:text-sm bg-slate-900 text-white hover:bg-slate-800 shadow-[0_4px_14px_0_rgb(0,0,0,0.39)] hover:shadow-[0_6px_20px_rgba(0,0,0,0.23)] hover:-translate-y-0.5 transition-all duration-300"
                            >
                                Load More ({filteredTeams.length - visibleCount} more)
                            </Button>
                        </div>
                    )}
                </>
            )}

            {filteredTeams.length === 0 && (
                <Card className="mt-8 p-10 text-center">
                    <p className="text-sm text-slate-500">No members found in this tab.</p>
                </Card>
            )}
        </section>
    );
};

export const HomeManagementTeam: React.FC<{ groupId?: string }> = ({ groupId }) => {
    const { teams, teamTabGroups, teamTabsAutoplayConfig, teamGridColumns, teamMobileLayout, teamCardDesign } = useSiteData();
    const activeGroups = teamTabGroups
        ? teamTabGroups.filter(g => (
            groupId ? g.id === groupId : g.displayLocation === 'home' || g.displayLocation === 'both'
        ))
        : [];
    
    const gridColsClass = {
        3: 'lg:grid-cols-3',
        4: 'lg:grid-cols-4',
        5: 'lg:grid-cols-5'
    }[teamGridColumns] || 'lg:grid-cols-4';

    if (activeGroups.length === 0) return null;

    return (
        <div className="w-full py-1.5 sm:py-2">
            <SectionHeader
                eyebrow="Meet the people"
                title="Our Team"
                description="The community leaders, advisors and program teams behind Prio Bangla."
                align="center"
                compactMobile
                className="mb-2.5 sm:mb-4 px-3"
            />
            {activeGroups.map(group => (
                <TeamTabGroupSection
                    key={group.id}
                    group={group}
                    teams={teams}
                    autoplayConfig={teamTabsAutoplayConfig}
                    gridColsClass={gridColsClass}
                    teamMobileLayout={teamMobileLayout}
                    teamCardDesign={teamCardDesign}
                    showGroupName={activeGroups.length > 1}
                />
            ))}
        </div>
    );
};

const FACEBOOK_PAGE_URL = 'https://www.facebook.com/priobangla';
const FACEBOOK_GROUP_URL = 'https://www.facebook.com/groups/priobangla/';
const FACEBOOK_PLUGIN_URL = `https://www.facebook.com/plugins/page.php?href=${encodeURIComponent(FACEBOOK_PAGE_URL)}&tabs=timeline&width=340&height=360&small_header=false&adapt_container_width=true&hide_cover=false&show_facepile=true`;

export const FacebookCommunitySection: React.FC = () => (
    <div className="public-page-inset w-full border-y border-slate-200 bg-white py-5 md:py-8">
        <div className="mx-auto grid max-w-5xl items-center gap-5 sm:gap-6 rounded-2xl sm:rounded-[1.75rem] border border-slate-200/90 bg-slate-50/60 px-4 py-5 shadow-[0_10px_30px_rgba(15,23,42,0.05)] sm:px-9 sm:py-7 md:grid-cols-[minmax(0,1fr)_auto] md:gap-10">
            <div className="max-w-md">
                <span className="inline-flex items-center gap-2 rounded-full border border-[#1877F2]/20 bg-[#1877F2]/10 px-3 py-1 sm:py-1.5 text-[10px] sm:text-[11px] font-black uppercase tracking-[0.13em] text-[#1877F2]">
                    <Facebook size={14} /> Facebook Community
                </span>
                <h2 className="mt-2.5 sm:mt-3 font-heading text-xl sm:text-3xl font-black leading-tight text-slate-900">Prio Bangla on Facebook</h2>
                <p className="mt-1.5 sm:mt-2 text-xs sm:text-sm leading-relaxed text-slate-600">See our latest events, community stories and live updates in one place.</p>
                <div className="mt-4 sm:mt-5 flex flex-wrap items-center gap-2">
                    <a href={FACEBOOK_PAGE_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 sm:gap-2 rounded-full bg-[#1877F2] px-4 py-2 sm:px-5 sm:py-2.5 text-[11px] sm:text-xs font-black text-white shadow-[0_8px_20px_rgba(24,119,242,0.28)] transition hover:-translate-y-0.5 hover:bg-[#1264d8]">
                        Visit Facebook Page <ExternalLink size={14} />
                    </a>
                    <a href={FACEBOOK_GROUP_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 sm:gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-2 sm:px-4 sm:py-2.5 text-[11px] sm:text-xs font-black text-slate-700 shadow-sm transition hover:-translate-y-0.5 hover:border-[#1877F2]/40 hover:text-[#1877F2]">
                        Join Group <ExternalLink size={13} />
                    </a>
                </div>
            </div>
            <div className="w-full max-w-[340px] justify-self-center overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_20px_50px_rgba(15,23,42,0.14)] md:-my-10 md:mr-2 md:justify-self-end">
                <iframe
                    title="Prio Bangla Facebook Page"
                    src={FACEBOOK_PLUGIN_URL}
                    width={340}
                    height={360}
                    className="block w-full border-0"
                    loading="lazy"
                    allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
                />
            </div>
        </div>
    </div>
);
