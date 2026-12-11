import React, { useEffect, useState } from 'react';
import { PageLayoutRenderer } from './PageLayoutRenderer';
import { Award, Handshake, HelpCircle, Info } from 'lucide-react';
import { contentService } from '../services/contentService';
import { PageBanner } from './PageContent';
import { SectionRenderer } from './SectionRenderer';
import { sectionService } from '../services/sectionService';
import { PageConfig, Page } from '../types';
import { useSiteData } from '../hooks/useSiteData';

type AboutVariant = 'overview' | 'prio' | 'awards' | 'partners' | 'faqs';

const variantCopy: Record<AboutVariant, { title: string; subtitle: string; icon: React.ReactNode; cards: Array<{ title: string; text: string }> }> = {
    overview: { title: 'Our Story', subtitle: 'A legacy of culture and community.', icon: <Info size={28}/>, cards: [
        { title: 'Authentic Value', text: 'We maintain the highest standards of cultural authenticity.' },
        { title: 'Equity for All', text: 'Promoting arts equity across all communities.' },
    ] },
    prio: { title: 'About PrioBangla', subtitle: 'Community arts, heritage programs and civic collaboration rooted in Bangla culture.', icon: <Info size={28}/>, cards: [
        { title: 'Who We Are', text: 'Prio Bangla is a community arts organization connecting families, artists and cultural leaders.' },
        { title: 'What We Do', text: 'We organize cultural events, language celebrations, exhibitions, youth programs and community partnerships.' },
    ] },
    awards: { title: 'Our Awards', subtitle: 'Recognition for cultural service, volunteer leadership and community impact.', icon: <Award size={28}/>, cards: [
        { title: 'Community Excellence', text: 'Celebrating contributors whose service strengthens cultural identity and public engagement.' },
        { title: 'Arts & Heritage', text: 'Honoring programs that preserve language, music, visual arts and intergenerational learning.' },
    ] },
    partners: { title: 'Our Partners', subtitle: 'Organizations and supporters who help us deliver meaningful cultural programs.', icon: <Handshake size={28}/>, cards: [
        { title: 'Civic Partners', text: 'We collaborate with public agencies, schools and community organizations.' },
        { title: 'Creative Partners', text: 'Artists, educators, sponsors and volunteers help bring each program to life.' },
    ] },
    faqs: { title: 'FAQs', subtitle: 'Quick answers about programs, participation, sponsorship and volunteering.', icon: <HelpCircle size={28}/>, cards: [
        { title: 'How can I join?', text: 'Use the registration menu to volunteer, sponsor, perform or support upcoming programs.' },
        { title: 'How do I contact the team?', text: 'Use the contact page for general questions, partnership requests and event inquiries.' },
    ] },
};

export const AboutContent: React.FC<{ variant?: AboutVariant }> = ({ variant = 'overview' }) => {
    const { getTxt } = useSiteData();
    const copy = variantCopy[variant];

    return (
        <div className="bg-white p-4 sm:p-6 md:p-8 rounded-2xl sm:rounded-3xl shadow-soft border border-slate-100 text-center max-w-4xl mx-auto">
            <h2 className="text-2xl sm:text-4xl font-black text-slate-900 mb-3 sm:mb-4 italic uppercase tracking-tighter leading-none">
                {variant === 'overview' ? getTxt('mission_title', 'Mission & Vision') : copy.title}
            </h2>
            <p className="text-base sm:text-2xl text-slate-600 leading-relaxed font-light mb-5 sm:mb-6 italic tracking-tight">
                {variant === 'overview' ? getTxt('mission_desc', 'Prio Bangla is a tax-exempt 501(c)3 non-profit organization based in Arlington, Virginia.') : copy.subtitle}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-6 text-left">
                <div className="p-4 sm:p-6 bg-slate-50 rounded-2xl">
                    <h4 className="font-black text-slate-800 text-base sm:text-xl mb-2 sm:mb-3 tracking-tight">{variant === 'overview' ? getTxt('value1_title', 'Authentic Value') : copy.cards[0].title}</h4>
                    <p className="text-xs sm:text-base text-slate-500 font-medium leading-relaxed">{variant === 'overview' ? getTxt('value1_desc', 'We maintain the highest standards of cultural authenticity.') : copy.cards[0].text}</p>
                </div>
                <div className="p-4 sm:p-6 bg-slate-50 rounded-2xl">
                    <h4 className="font-black text-slate-800 text-base sm:text-xl mb-2 sm:mb-3 tracking-tight">{variant === 'overview' ? getTxt('value2_title', 'Equity for All') : copy.cards[1].title}</h4>
                    <p className="text-xs sm:text-base text-slate-500 font-medium leading-relaxed">{variant === 'overview' ? getTxt('value2_desc', 'Promoting arts equity across all communities.') : copy.cards[1].text}</p>
                </div>
            </div>
        </div>
    );
};

export const AboutPage: React.FC<{ variant?: AboutVariant }> = ({ variant = 'overview' }) => {
    const [pageConfig, setPageConfig] = useState<PageConfig | undefined>(undefined);
    const { getTxt } = useSiteData();

    useEffect(() => {
        const init = async () => {
            await sectionService.initialize();
            setPageConfig(sectionService.getPageConfig(Page.ABOUT_US));
        };
        init();
    }, []);

    if (!pageConfig) return null;

    const renderSection = (componentName: string) => {
        switch (componentName) {
            case 'PageBanner':
                return (
                    <PageBanner 
                        title={variantCopy[variant].title}
                        subtitle={variant === 'overview' ? getTxt('about_subtitle', 'A legacy of culture and community.') : variantCopy[variant].subtitle}
                        bgImage="/images/prio-bangla-logo-cutout.png" 
                        icon={variantCopy[variant].icon}
                    />
                );
            case 'AboutContent':
                return <AboutContent variant={variant} />;
            default:
                return null;
        }
    };

    return (
        <PageLayoutRenderer pageConfig={pageConfig} renderSection={renderSection} />
    );
};
