import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Facebook, HeartPulse, Rocket, Target } from 'lucide-react';
import { motion } from 'framer-motion';
import type { TeamMember, TeamTabGroup } from '../../types';
import { useSiteData } from '../../hooks/useSiteData';
import { useAutoplayPermission } from '../gallery/DisplayRuntime';
import { TeamMemberCard } from '../PageContent';
import Button from '../ui/Button';
import Card from '../ui/Card';
import SectionHeader from '../ui/SectionHeader';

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

const TeamTabGroupSection: React.FC<{ group: TeamTabGroup, teams: TeamMember[], autoplayConfig: any, gridColsClass: string, teamCardDesign: 'design1' | 'design2', showGroupName: boolean }> = ({ group, teams, autoplayConfig, gridColsClass, teamCardDesign, showGroupName }) => {
    const categories = useMemo(() => group?.tabs?.map(tab => tab.name) || [], [group?.tabs]);
        
    const [activeCat, setActiveCat] = useState(categories[0] || '');
    const [hoveredCat, setHoveredCat] = useState<string | null>(null);
    const [visibleCount, setVisibleCount] = useState(8);
    const [isUserInteracted, setIsUserInteracted] = useState(false);
    const sectionRef = useRef<HTMLElement | null>(null);
    const autoplaySpeed = Math.min(30, Math.max(2, Number(autoplayConfig?.speed) || 6));
    const autoplayAllowed = useAutoplayPermission(autoplayConfig?.autoplay === true, sectionRef, 0.35);
    
    let filteredTeams: TeamMember[] = [];
    const activeTab = group?.tabs?.find(t => t.name === activeCat);
    if (activeTab) {
        filteredTeams = activeTab.memberIds.map(id => teams.find(t => t.id === id)).filter(Boolean) as TeamMember[];
    }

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
            setVisibleCount(8);
        }, autoplaySpeed * 1000);

        return () => clearInterval(interval);
    }, [autoplayAllowed, autoplaySpeed, categories, isUserInteracted]);

    const handleCategoryChange = (cat: string) => {
        setActiveCat(cat);
        setVisibleCount(8);
        setIsUserInteracted(true);
    };
    
    const displayedTeams = filteredTeams.slice(0, visibleCount);

    if (categories.length === 0) return null;

    return (
        <section ref={sectionRef} className="mx-auto w-full max-w-7xl font-sans">
            {showGroupName && (
                <div className="flex items-center gap-2 mb-8 px-2">
                    <div className="h-7 w-2 rounded-full bg-red-650"></div>
                    <h3 className="text-2xl font-bold text-slate-900">{group.name}</h3>
                </div>
            )}

            {/* Tabs */}
            <div className="mb-8 flex justify-center">
                <div className="flex flex-wrap justify-center gap-1.5 p-1.5 bg-white/60 backdrop-blur-xl rounded-[2rem] border border-slate-200/60 shadow-[0_4px_20px_rgba(0,0,0,0.03)] hover:shadow-[0_8px_30px_rgba(0,0,0,0.06)] transition-shadow duration-500">
                    {categories.map((cat) => (
                        <button
                            key={cat}
                            onClick={() => handleCategoryChange(cat)}
                            onMouseEnter={() => setHoveredCat(cat)}
                            onMouseLeave={() => setHoveredCat(null)}
                            className={`relative px-5 py-2.5 text-sm font-bold tracking-wide rounded-full transition-all duration-300 z-10 ${
                                activeCat === cat || (hoveredCat === cat && activeCat !== cat) ? 'text-white drop-shadow-md' : 'text-slate-500 shadow-sm'
                            }`}
                        >
                            {hoveredCat === cat && activeCat !== cat && (
                                <motion.div
                                    layoutId={`hoverTabTeamHome-${group.id}`}
                                    className="absolute inset-0 bg-gradient-to-r from-orange-400 to-orange-500 rounded-full shadow-[0_4px_12px_rgba(249,115,22,0.4)] border border-orange-400/50 -z-20"
                                    transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                                />
                            )}
                            {activeCat === cat && (
                                <motion.div
                                    layoutId={`activeTabTeamHome-${group.id}`}
                                    className="absolute inset-0 bg-gradient-to-r from-red-600 to-red-500 rounded-full shadow-[0_4px_12px_rgba(220,38,38,0.4)] border border-red-500/50 -z-10"
                                    transition={{ type: "spring", bounce: 0.25, duration: 0.5 }}
                                />
                            )}
                            {cat}
                        </button>
                    ))}
                </div>
            </div>

            {/* Grid */}
            <div className={`grid grid-cols-1 gap-4 sm:grid-cols-2 ${gridColsClass}`}>
                {displayedTeams.map((member, index) => (
                    <div key={member.id}>
                        <TeamMemberCard member={member} priority={index < 4} teamCardDesign={teamCardDesign} />
                    </div>
                ))}
            </div>

            {/* Load More */}
            {visibleCount < filteredTeams.length && (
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
        </section>
    );
};

export const HomeManagementTeam: React.FC<{ groupId?: string }> = ({ groupId }) => {
    const { teams, teamTabGroups, teamTabsAutoplayConfig, teamGridColumns, teamCardDesign } = useSiteData();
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
        <div className="w-full">
            <SectionHeader
                eyebrow="Meet the people"
                title="Our Team"
                description="The community leaders, advisors and program teams behind Prio Bangla."
                align="center"
                className="mb-2"
            />
            {activeGroups.map(group => (
                <TeamTabGroupSection
                    key={group.id}
                    group={group}
                    teams={teams}
                    autoplayConfig={teamTabsAutoplayConfig}
                    gridColsClass={gridColsClass}
                    teamCardDesign={teamCardDesign}
                    showGroupName={activeGroups.length > 1}
                />
            ))}
        </div>
    );
};

const FACEBOOK_PAGE_URL = 'https://www.facebook.com/priobangla';

export const FacebookCommunitySection: React.FC = () => (
    <div className="public-page-inset w-full border-y border-slate-200 bg-white">
        <div className="grid items-start gap-6 rounded-[1.75rem] border border-slate-200 bg-slate-50/70 p-5 shadow-[0_12px_35px_rgba(15,23,42,0.07)] sm:p-7 md:gap-8">
            <div className="max-w-md md:pt-2">
                <span className="inline-flex items-center gap-2 rounded-full border border-[#1877F2]/20 bg-[#1877F2]/10 px-3 py-1.5 text-[11px] font-black uppercase tracking-[0.13em] text-[#1877F2]">
                    <Facebook size={15} /> Facebook Community
                </span>
                <h2 className="mt-3 font-heading text-2xl font-black leading-tight text-slate-900 sm:text-3xl">Prio Bangla on Facebook</h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">See our latest events, community stories and live updates in one place.</p>
                <a href={FACEBOOK_PAGE_URL} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#1877F2] px-5 py-2.5 text-xs font-black text-white shadow-[0_8px_20px_rgba(24,119,242,0.24)] transition hover:-translate-y-0.5 hover:bg-[#1264d8]">
                    Visit Facebook Page <ExternalLink size={16} />
                </a>
            </div>
        </div>
    </div>
);
