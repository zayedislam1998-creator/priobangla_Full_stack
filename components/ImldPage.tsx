import React, { useState, useEffect } from 'react';
import { PageLayoutRenderer } from './PageLayoutRenderer';
import { Globe, MapPin, ArrowRight, Loader, Check, ShieldCheck } from 'lucide-react';
import { Page, SiteEvent } from '../types';
import { sectionService } from '../services/sectionService';
import { useSiteData } from '../hooks/useSiteData';
import { 
  PageBanner, StatsRow, EventTimeline, ActionCards, DiversityGallery 
} from './PageContent';
import { SectionRenderer } from './SectionRenderer';

export const ImldSpotlight: React.FC<{ getTxt: (key: string, fallback: string) => string, currentEvent: SiteEvent | null }> = ({ getTxt, currentEvent }) => (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6 items-center">
        <div className="relative group perspective-1000">
            <div className="absolute -inset-10 bg-gradient-to-tr from-rose-500/10 via-orange-500/5 to-blue-500/10 rounded-full blur-[100px] animate-pulse"></div>
            
            {currentEvent ? (
                <div className="relative animate-in zoom-in-95 fade-in duration-700">
                    <div className="bg-white rounded-2xl overflow-hidden shadow-[0_50px_100px_rgba(0,0,0,0.08)] border border-slate-100 group-hover:shadow-[0_80px_150px_rgba(0,0,0,0.12)] transition-all duration-700 transform group-hover:-translate-y-2">
                        <div className="h-48 md:h-60 relative overflow-hidden">
                            <img src={currentEvent.image} className="w-full h-full object-cover transition-transform duration-[3s] group-hover:scale-110" alt={currentEvent.title} />
                            <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-slate-900/20 to-transparent"></div>
                            <div className="absolute top-6 left-6 flex items-center gap-2 px-4 py-2 bg-white/20 backdrop-blur-xl rounded-full border border-white/30 text-white font-black text-[10px] uppercase tracking-[0.2em] shadow-lg">
                                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse"></span>
                                Live Spotlight
                            </div>
                            <div className="absolute bottom-6 left-6 bg-white p-4 rounded-3xl shadow-2xl flex flex-col items-center justify-center min-w-[70px]">
                                <span className="text-rose-600 font-black text-xl leading-none">{currentEvent.date.split(' ')[1]?.replace(',', '') || ''}</span>
                                <span className="text-slate-400 text-[9px] font-bold uppercase tracking-widest mt-1">{currentEvent.date.split(' ')[0] || ''}</span>
                            </div>
                        </div>
                        <div className="p-4 md:p-6 space-y-3">
                            <div className="space-y-2">
                                <h3 className="text-3xl font-black text-slate-900 leading-tight group-hover:text-rose-600 transition-colors tracking-tight">{currentEvent.title}</h3>
                                <div className="flex items-center text-slate-400 font-bold text-xs uppercase tracking-widest">
                                    <MapPin size={14} className="mr-2 text-rose-500" /> {currentEvent.location}
                                </div>
                            </div>
                            <p className="text-slate-500 leading-relaxed font-medium line-clamp-3">
                                {currentEvent.description || "Join us for this special cultural showcase. A key event of IMLD 2026 highlighting linguistic diversity."}
                            </p>
                            <div className="pt-4 border-t border-slate-50 flex items-center justify-between">
                                <button className="flex items-center text-slate-900 font-black text-sm group/btn uppercase tracking-tighter">
                                    View Details <ArrowRight size={18} className="ml-2 group-hover/btn:translate-x-2 transition-transform" />
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            ) : (
                <div className="bg-white rounded-2xl h-[300px] flex items-center justify-center border border-slate-100 shadow-xl">
                    <Loader className="animate-spin text-rose-500" size={32} />
                </div>
            )}
        </div>

        <div className="space-y-8 lg:pt-4">
            <div className="inline-flex items-center px-4 py-2 bg-rose-50 text-rose-600 rounded-full text-xs font-bold uppercase tracking-widest border border-rose-100">
                <ShieldCheck size={14} className="mr-2" /> Global Heritage
            </div>
            <h2 className="text-3xl md:text-4xl font-black text-slate-900 leading-tight italic tracking-tighter">
              {getTxt('imld_history_title', 'Preserving the Soul of Humanity.')}
            </h2>
            <p className="text-xl text-slate-600 leading-relaxed font-light">
              {getTxt('imld_history_desc', 'International Mother Language Day honors the sacrifice made by students in Bangladesh in 1952, who gave their lives for the right to speak their mother tongue.')}
            </p>
            <div className="space-y-4">
                {[
                    "Promoting multilingual education worldwide.",
                    "Supporting endangered and indigenous languages.",
                    "Building bridges across diverse cultural communities."
                ].map((text, i) => (
                    <div key={i} className="flex items-center space-x-3 text-slate-700 font-medium bg-white p-5 rounded-[2rem] shadow-sm border border-slate-50">
                        <Check className="text-emerald-500 shrink-0" size={20} />
                        <span>{text}</span>
                    </div>
                ))}
            </div>
        </div>
    </div>
);

export const ImldPage = () => {
    const { events: liveEvents, getTxt } = useSiteData();
    const [currentIndex, setCurrentIndex] = useState(0);
    const [dbInitialized, setDbInitialized] = useState(false);
    
    const config = sectionService.getPageConfig(Page.IMLD_2026);

    useEffect(() => {
        const init = async () => {
            await sectionService.initialize();
            setDbInitialized(true);
        };
        init();

        const intervalCycle = setInterval(() => {
            setCurrentIndex(prev => (liveEvents.length > 0 ? (prev + 1) % liveEvents.length : 0));
        }, 4000);

        return () => {
            clearInterval(intervalCycle);
        };
    }, [liveEvents.length]);

    if (!config) return <div className="min-h-[65vh] animate-pulse bg-slate-50" aria-busy="true" />;

    const sections = [...config.sections].sort((a, b) => a.order - b.order);
    const currentEvent = liveEvents[currentIndex] || null;

    const renderSection = (componentName: string) => {
        switch (componentName) {
            case 'PageBanner':
                return (
                    <PageBanner 
                        title="IMLD 2026" 
                        subtitle={getTxt('imld_subtitle', 'Celebrating the 21st February: International Mother Language Day.')}
                        bgImage="/images/prio-bangla-logo-cutout.png"
                        icon={<Globe size={32} />}
                    />
                );
            case 'StatsRow':
                return <StatsRow />;
            case 'ImldSpotlight':
                return <ImldSpotlight getTxt={getTxt} currentEvent={currentEvent} />;
            case 'EventTimeline':
                return <EventTimeline />;
            case 'ActionCards':
                return <ActionCards />;
            case 'DiversityGallery':
                return <DiversityGallery />;
            default:
                return null;
        }
    };

    return (
        <div className="animate-in fade-in duration-1000 bg-white flex flex-col min-h-screen">
            <PageLayoutRenderer pageConfig={config} renderSection={renderSection} />
        </div>
    );
};
