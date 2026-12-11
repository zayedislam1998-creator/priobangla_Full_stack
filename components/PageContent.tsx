import React, { useState } from 'react';
import { ArrowRight, MapPin, Calendar, Heart, Users, Mail, Award, UserPlus, Image as ImageIcon, ExternalLink, Palette, Globe, HandHeart, Check, Send, Phone, Map, FileText, Music, Loader, Clock, Sparkles, BookOpen, Star, Camera, Zap, Ticket, X, Info, ShieldCheck, Languages, Mic, HeartHandshake, Fingerprint, Rocket, Target, HeartPulse, Facebook, Linkedin, Twitter, Instagram, ChevronRight, MessageCircle, Briefcase, GraduationCap, Trophy, Cpu } from 'lucide-react';
import { Page, HeroData, SiteEvent, SiteText, TeamMember } from '../types';
import { contentService } from '../services/contentService';
import { useSiteData } from '../hooks/useSiteData';
import Button from './ui/Button';
import Card from './ui/Card';
import SectionHeader from './ui/SectionHeader';
import PageHero from './ui/PageHero';

import { Sidebar } from './Sidebar';

// Wrapper for standard page content
export const ContentContainer: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = "" }) => (
  <div className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 md:py-6 ${className}`}>
    {children}
  </div>
);

export const SidebarLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 md:py-6 flex flex-col lg:flex-row gap-8 items-start">
    <Sidebar />
    <div className="flex-1 min-w-0 w-full">
      {children}
    </div>
  </div>
);

export const PlaceholderPage: React.FC<{ title: string }> = ({ title }) => (
  <div className="animate-in fade-in duration-500 bg-white">
    <PageBanner title={title} />
    <SidebarLayout>
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="w-20 h-20 bg-brand-50 rounded-full flex items-center justify-center mb-6 shadow-glow">
          <Sparkles className="text-brand-500" size={32} />
        </div>
        <h2 className="text-3xl font-heading font-black text-slate-900 mb-4">{title}</h2>
        <p className="text-slate-500 max-w-md">This section is currently under development. Please check back soon for updates!</p>
      </div>
    </SidebarLayout>
  </div>
);

// --- MODAL: RESUME STYLE PROFILE ---
interface ProfileModalProps {
    member: TeamMember;
    onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({ member, onClose }) => {
    const experience = member.experience?.filter(item => item.title || item.organization || item.description);
    const expertise = member.expertise?.filter(Boolean);
    const education = member.education;
    const achievement = member.achievement;
    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-900/80 backdrop-blur-md animate-in fade-in duration-300">
            <div className="relative w-full max-w-5xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col md:flex-row max-h-[90vh] animate-in zoom-in-95 duration-300">
                {/* Close Button */}
                <button onClick={onClose} className="absolute top-6 right-6 z-50 p-3 bg-white/10 hover:bg-rose-600 text-white md:text-slate-900 md:hover:text-white rounded-full shadow-xl transition-all backdrop-blur-md border border-white/20">
                    <X size={24} />
                </button>

                {/* Left Sidebar: Photo & Quick Contact */}
                <div className="w-full md:w-80 bg-slate-900 text-white p-6 flex flex-col items-center shrink-0">
                    <div className="relative w-48 h-48 mb-8">
                        <div className="absolute inset-0 bg-gradient-to-tr from-orange-500 to-rose-500 rounded-[2.5rem] rotate-6"></div>
                        <img src={member.image} alt={member.name} className="relative w-full h-full object-cover rounded-[2.5rem] border-4 border-slate-900 shadow-2xl" />
                    </div>
                    
                    <h2 className="text-2xl font-black text-center mb-2 tracking-tight leading-tight">{member.name}</h2>
                    <p className="text-orange-400 font-bold uppercase tracking-widest text-[10px] mb-8 bg-white/5 px-4 py-1 rounded-full">{member.role}</p>
                    
                    <div className="w-full space-y-5 border-t border-white/10 pt-8">
                        <a href={member.email ? `mailto:${member.email}` : undefined} className="flex items-center space-x-4 text-slate-400 hover:text-white transition-colors group">
                            <div className="w-10 h-10 bg-white/5 rounded-xl flex items-center justify-center group-hover:bg-orange-600 transition-colors"><Mail size={18}/></div>
                            <span className="text-xs font-medium">{member.email || 'contact@priobangla.org'}</span>
                        </a>
                        <a href={member.linkedin || undefined} target="_blank" rel="noreferrer" className="flex items-center space-x-4 text-slate-400 hover:text-white transition-colors group">
                            <div className="w-10 h-10 bg-white/5 rounded-xl flex items-center justify-center group-hover:bg-blue-600 transition-colors"><Linkedin size={18}/></div>
                            <span className="truncate text-xs font-medium">{member.linkedin || 'LinkedIn profile'}</span>
                        </a>
                        <a href={member.website || undefined} target="_blank" rel="noreferrer" className="flex items-center space-x-4 text-slate-400 hover:text-white transition-colors group">
                            <div className="w-10 h-10 bg-white/5 rounded-xl flex items-center justify-center group-hover:bg-emerald-600 transition-colors"><Globe size={18}/></div>
                            <span className="truncate text-xs font-medium">{member.website || 'Website'}</span>
                        </a>
                    </div>

                    <div className="mt-auto pt-10 flex justify-center space-x-4">
                        {member.facebook && <a href={member.facebook} target="_blank" rel="noreferrer"><Facebook size={18} className="text-slate-500 hover:text-white"/></a>}
                        {member.twitter && <a href={member.twitter} target="_blank" rel="noreferrer"><Twitter size={18} className="text-slate-500 hover:text-white"/></a>}
                        {member.instagram && <a href={member.instagram} target="_blank" rel="noreferrer"><Instagram size={18} className="text-slate-500 hover:text-white"/></a>}
                    </div>
                </div>

                {/* Right Area: Resume Details */}
                <div className="flex-1 overflow-y-auto p-8 sm:p-14 bg-slate-50/50">
                    <div className="space-y-12">
                        {/* Section: Executive Summary */}
                        <section>
                            <h3 className="flex items-center text-slate-900 font-black text-xl uppercase tracking-tighter mb-6 italic">
                                <Sparkles className="mr-3 text-orange-500" size={24}/> Professional Bio
                            </h3>
                            <p className="text-slate-600 leading-relaxed text-lg font-light">
                                {member.about || `Dedicated professional with a passion for preserving cultural heritage. Bringing years of experience in ${member.category} within the Prio Bangla framework.`}
                            </p>
                        </section>

                        {/* Section: Experience & Roles */}
                        <section>
                            <h3 className="flex items-center text-slate-900 font-black text-xl uppercase tracking-tighter mb-6 italic">
                                <Briefcase className="mr-3 text-blue-500" size={24}/> Experience Highlights
                            </h3>
                            <div className="space-y-8">
                                {(experience?.length ? experience : [
                                    { title: `Senior ${member.role}`, organization: 'Prio Bangla Org', period: '2021 - Present', description: `Leading major cultural initiatives and overseeing team collaboration in the ${member.category} division.` },
                                    { title: 'Cultural Coordinator', organization: 'Global Arts Forum', period: '2018 - 2021', description: 'Managed cross-functional teams for international mother language celebrations across the East Coast.' },
                                ]).map((item, index) => (
                                    <div key={`${item.title}-${index}`} className="relative pl-8 border-l-2 border-slate-200">
                                        <div className={`absolute -left-[9px] top-0 w-4 h-4 rounded-full border-4 border-white ${index === 0 ? 'bg-orange-500 shadow-sm' : 'bg-slate-300'}`}></div>
                                        <h4 className="font-black text-slate-800 leading-none mb-1">{item.title}</h4>
                                        <p className={`text-xs font-bold uppercase tracking-widest mb-3 ${index === 0 ? 'text-orange-600' : 'text-slate-400'}`}>{item.organization}{item.period ? ` • ${item.period}` : ''}</p>
                                        <p className="text-slate-500 text-sm leading-relaxed">{item.description}</p>
                                    </div>
                                ))}
                            </div>
                        </section>

                        {/* Skills & Expertise Grid */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                            <section>
                                <h3 className="flex items-center text-slate-900 font-black text-xl uppercase tracking-tighter mb-6 italic">
                                    <Cpu className="mr-3 text-emerald-500" size={24}/> Core Expertise
                                </h3>
                                <div className="flex flex-wrap gap-2">
                                    {(expertise?.length ? expertise : ['Strategic Leadership', 'Heritage Curation', 'Event Management', 'Public Relations', 'Fundraising']).map(skill => (
                                        <span key={skill} className="px-4 py-2 bg-white rounded-xl border border-slate-200 text-[10px] font-black uppercase text-slate-600 shadow-sm">{skill}</span>
                                    ))}
                                </div>
                            </section>
                            <section>
                                <h3 className="flex items-center text-slate-900 font-black text-xl uppercase tracking-tighter mb-6 italic">
                                    <GraduationCap className="mr-3 text-purple-500" size={24}/> Education
                                </h3>
                                <div className="space-y-2">
                                    <p className="font-bold text-slate-800">{education?.degree || 'Master of Cultural Arts'}</p>
                                    <p className="text-xs text-slate-500 font-medium uppercase tracking-widest italic">{education?.institution || 'University of Arlington'}</p>
                                </div>
                            </section>
                        </div>
                        
                        {/* Awards / Achievements */}
                        <section className="p-8 bg-orange-50 rounded-[2.5rem] border border-orange-100 flex items-center justify-between">
                            <div>
                                <h3 className="text-lg font-black text-orange-900 mb-2">{achievement?.title || 'Achievement Milestone'}</h3>
                                <p className="text-orange-700/70 text-sm">{achievement?.text || 'Recipient of the 2023 Cultural Excellence Award for community leadership.'}</p>
                            </div>
                            <Trophy className="text-orange-500 shrink-0 ml-4" size={48} strokeWidth={1}/>
                        </section>
                    </div>
                </div>
            </div>
        </div>
    );
};

// --- REUSABLE PAGE BANNER COMPONENT ---
interface PageBannerProps {
  title: string;
  subtitle?: string;
  bgImage?: string;
  icon?: React.ReactNode;
}

export const PageBanner: React.FC<PageBannerProps> = ({ 
  title, 
  subtitle, 
  bgImage = "/images/prio-bangla-logo-cutout.png",
  icon
}) => {
  return (
    <div className="w-full min-h-[120px] sm:min-h-[160px] md:min-h-[200px] py-6 sm:py-10 relative overflow-hidden bg-slate-900 flex items-center justify-center text-center px-4 group">
      <div className="absolute inset-0">
        <img 
          src={bgImage} 
          alt={title} 
          className="w-full h-full object-cover opacity-40 transform group-hover:scale-110 transition-transform duration-[5s]" 
        />
        <div className="absolute inset-0 bg-gradient-to-b from-slate-900/80 via-slate-900/60 to-slate-900"></div>
        <div className="absolute inset-0 bg-gradient-to-tr from-rose-600/20 to-emerald-600/20 mix-blend-overlay"></div>
      </div>
      
      <div className="relative z-10 max-w-5xl space-y-6 animate-in fade-in slide-in-from-bottom-6 duration-1000">
         {icon && (
           <div className="mx-auto w-16 h-16 bg-white/10 backdrop-blur-xl rounded-3xl flex items-center justify-center text-white border border-white/20 mb-6 shadow-2xl animate-pulse">
             {icon}
           </div>
         )}
         <h1 className="text-2xl sm:text-3xl md:text-4xl font-black text-white tracking-tighter drop-shadow-2xl italic">
           {title}
         </h1>
         {subtitle && (
           <p className="text-sm sm:text-base text-slate-200 font-light max-w-3xl mx-auto leading-relaxed drop-shadow-md">
             {subtitle}
           </p>
         )}
         <div className="flex justify-center items-center space-x-4 pt-4">
            <div className="h-px w-12 bg-rose-500"></div>
            <span className="text-rose-500 font-bold uppercase tracking-[0.3em] text-sm">Arlington • 2026</span>
            <div className="h-px w-12 bg-rose-500"></div>
         </div>
      </div>
    </div>
  );
};

// --- SHARED COMPONENTS ---
export const EventTimeline = () => (
  <section className="bg-slate-900 py-8 md:py-12 text-white overflow-hidden relative">
      <div className="absolute top-0 right-0 w-96 h-96 bg-rose-600/10 rounded-full blur-[120px]"></div>
      <div className="absolute bottom-0 left-0 w-96 h-96 bg-blue-600/10 rounded-full blur-[120px]"></div>
      
      <ContentContainer className="relative z-10">
          <div className="text-center max-w-3xl mx-auto space-y-3 mb-8">
              <h2 className="text-3xl md:text-4xl font-black italic tracking-tighter uppercase">Our Timeline</h2>
              <div className="w-24 h-1.5 bg-gradient-to-r from-rose-600 to-orange-500 mx-auto rounded-full"></div>
              <p className="text-slate-400 text-lg font-light">Celebrating Linguistic Diversity through every hour of the day.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
              {[
                  { time: "09:00 AM", icon: <Fingerprint />, title: "Provat Feri", desc: "A traditional barefoot morning procession to honor the martyrs.", color: "border-rose-500", bg: "bg-rose-500/10" },
                  { time: "11:30 AM", icon: <Palette />, title: "Art & Culture", desc: "Traditional script calligraphy and rickshaw painting workshops.", color: "border-amber-500", bg: "bg-amber-500/10" },
                  { time: "02:00 PM", icon: <Globe />, title: "Global Forum", desc: "Linguistic seminars featuring scholars and community voices.", color: "border-blue-500", bg: "bg-blue-55/10" },
                  { time: "06:00 PM", icon: <Music />, title: "Gala Concert", desc: "Fusion performances and rhythmic dances from Bengal.", color: "border-emerald-500", bg: "bg-emerald-500/10" },
              ].map((item, idx) => (
                  <div key={idx} className={`bg-white/5 backdrop-blur-md p-5 rounded-2xl border-l-4 ${item.color} hover:bg-white/10 transition-all group cursor-pointer border border-white/5 shadow-2xl`}>
                      <div className={`w-12 h-12 ${item.bg} ${item.color.replace('border-','text-')} rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform`}>
                          {item.icon}
                      </div>
                      <div className="text-rose-500 font-black text-xl mb-3 flex items-center tracking-tighter">
                          <Clock size={18} className="mr-2" /> {item.time}
                      </div>
                      <h4 className="text-2xl font-black mb-4 tracking-tight">{item.title}</h4>
                      <p className="text-slate-400 text-sm leading-relaxed font-light">{item.desc}</p>
                  </div>
              ))}
          </div>
      </ContentContainer>
  </section>
);

export const ActionCards = () => (
  <ContentContainer className="py-6 md:py-8">
      <div className="flex flex-col md:flex-row justify-between items-end mb-6 gap-4">
          <div className="max-w-2xl space-y-4">
              <h2 className="text-3xl md:text-4xl font-black text-slate-900 leading-none tracking-tighter">JOIN THE <span className="text-rose-600 italic">TRIBE</span></h2>
              <p className="text-slate-500 text-xl font-light">Be a part of a globally recognized organization.</p>
          </div>
          <button className="px-8 py-4 bg-slate-900 text-white rounded-2xl font-bold hover:shadow-2xl transition-all flex items-center shrink-0">
              Opportunities <ArrowRight className="ml-2" size={18} />
          </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6">
          {[
              { title: "Performers", desc: "Showcase your traditional dance, song, or drama on our international stage.", icon: <Music size={32}/>, color: "text-blue-600", bg: "bg-blue-50", btn: "Apply Now", grad: "from-blue-600 to-cyan-500" },
              { title: "Volunteers", desc: "Support the operations, logistics, and hospitality of the massive crowd.", icon: <HeartHandshake size={32}/>, color: "text-rose-600", bg: "bg-rose-50", btn: "Join Team", grad: "from-rose-600 to-pink-500" },
              { title: "Vendors", desc: "Exhibit your ethnic food, crafts, and books to over 5,000 visitors.", icon: <Zap size={32}/>, color: "text-amber-600", bg: "bg-amber-50", btn: "Stall Booking", grad: "from-amber-600 to-orange-500" },
          ].map((card, i) => (
              <div key={i} className="group relative bg-white p-5 md:p-6 rounded-2xl shadow-card hover:shadow-card-hover transition-all duration-500 border border-slate-50 flex flex-col items-center text-center overflow-hidden">
                  <div className={`absolute -top-24 -right-24 w-48 h-48 ${card.bg} rounded-full opacity-50 group-hover:scale-150 transition-transform duration-700`}></div>
                  <div className={`w-20 h-20 ${card.bg} ${card.color} rounded-3xl flex items-center justify-center mb-8 relative z-10 group-hover:rotate-12 transition-transform shadow-sm`}>
                      {card.icon}
                  </div>
                  <h3 className="text-3xl font-black text-slate-800 mb-4 relative z-10 tracking-tight">{card.title}</h3>
                  <p className="text-slate-500 mb-10 leading-relaxed font-medium relative z-10">{card.desc}</p>
                  <button className={`w-full py-4 bg-gradient-to-r ${card.grad} text-white rounded-2xl font-black shadow-xl hover:shadow-2xl hover:scale-105 transition-all relative z-10`}>
                      {card.btn}
                  </button>
              </div>
          ))}
      </div>
  </ContentContainer>
);

export const StatsRow = () => (
  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      {[
          { label: "Languages", val: "25+", icon: <Languages size={22}/>, color: "bg-blue-600", grad: "from-blue-600 to-indigo-600" },
          { label: "Speakers", val: "10+", icon: <Mic size={22}/>, color: "bg-emerald-600", grad: "from-emerald-600 to-teal-600" },
          { label: "Volunteers", val: "100+", icon: <Users size={22}/>, color: "bg-rose-600", grad: "from-rose-600 to-pink-600" },
          { label: "Performances", val: "15+", icon: <Music size={22}/>, color: "bg-amber-600", grad: "from-amber-600 to-orange-600" },
      ].map((stat, i) => (
          <div key={i} className="bg-white p-4 md:p-5 rounded-2xl shadow-card border border-slate-100 flex flex-col items-center text-center transform hover:scale-105 transition-all group overflow-hidden relative">
              <div className={`absolute top-0 right-0 w-24 h-24 ${stat.color} opacity-5 rounded-full -mr-10 -mt-10 group-hover:scale-125 transition-transform`}></div>
              <div className={`w-12 h-12 bg-gradient-to-br ${stat.grad} text-white rounded-2xl flex items-center justify-center mb-4 shadow-lg group-hover:rotate-6 transition-transform`}>{stat.icon}</div>
              <p className="text-3xl font-black text-slate-900 tracking-tighter">{stat.val}</p>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em] mt-2 leading-none">{stat.label}</p>
          </div>
      ))}
  </div>
);

export const DiversityGallery = () => (
  <ContentContainer className="py-6 md:py-8">
    <div className="text-center mb-6 space-y-2">
      <h2 className="text-3xl md:text-4xl font-black italic tracking-tighter uppercase text-slate-900">Unity in <span className="text-rose-600">Diversity</span></h2>
      <p className="text-slate-400 font-bold uppercase tracking-[0.2em] text-xs">Capturing the vibrant spirit of Arlington</p>
    </div>
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
        <div key={i} className={`relative rounded-[2rem] overflow-hidden group cursor-pointer ${i % 3 === 0 ? 'md:col-span-2 md:row-span-2' : ''}`}>
          <img 
            src={'/images/prio-bangla-logo-cutout.png'} 
            alt="Diversity Heritage" 
            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" 
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-900/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-end p-6">
            <p className="text-white font-black text-sm uppercase tracking-widest">Heritage Moment {i}</p>
          </div>
        </div>
      ))}
    </div>
  </ContentContainer>
);

export const CulturalSpotlight: React.FC<{ onNavigate: (p: Page) => void }> = ({ onNavigate }) => (
  <section className="bg-slate-900 text-white py-8 md:py-12 relative overflow-hidden">
    <div className="absolute -top-20 right-10 w-72 h-72 bg-rose-600/20 rounded-full blur-[120px]"></div>
    <div className="absolute -bottom-20 left-10 w-72 h-72 bg-blue-600/20 rounded-full blur-[120px]"></div>
    <ContentContainer className="relative z-10">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-14 items-center">
        <div className="space-y-6">
          <div className="inline-flex items-center px-4 py-2 bg-white/10 rounded-full text-[10px] font-black uppercase tracking-[0.3em] border border-white/20">
            Monthly Spotlight
          </div>
          <h2 className="text-3xl md:text-4xl font-black italic tracking-tighter">Cultural Spotlight: "Echoes of Ekushey"</h2>
          <p className="text-slate-300 text-lg font-light leading-relaxed">
            A curated month of poetry, calligraphy, and music honoring the legacy of language martyrs. Explore featured artists, rare archives, and live workshops.
          </p>
          <div className="flex flex-wrap gap-4">
            <button onClick={() => onNavigate(Page.GALLERY)} className="px-8 py-4 bg-white text-slate-900 rounded-2xl font-black shadow-xl hover:scale-105 transition-all flex items-center">
              View Archive <BookOpen size={18} className="ml-2" />
            </button>
            <button onClick={() => onNavigate(Page.EVENTS)} className="px-8 py-4 bg-white/10 border border-white/20 rounded-2xl font-black hover:bg-white/20 transition-all flex items-center">
              Workshop Schedule <Calendar size={18} className="ml-2" />
            </button>
          </div>
        </div>
        <div className="relative">
          <div className="absolute -inset-6 bg-white/5 rounded-[3rem] blur-2xl"></div>
          <div className="relative bg-white/10 border border-white/10 rounded-[3rem] overflow-hidden shadow-2xl">
            <img src="/images/prio-bangla-logo-cutout.png" alt="Cultural spotlight" className="w-full h-[420px] object-cover" />
            <div className="absolute bottom-6 left-6 right-6 bg-slate-900/80 backdrop-blur-xl p-5 rounded-2xl border border-white/10">
              <div className="flex items-center gap-3 text-[10px] font-black uppercase tracking-[0.3em] text-orange-400">
                <Sparkles size={14} /> Featured Artist
              </div>
              <div className="text-xl font-black mt-2">Sabrina Ahmed - Visual Calligrapher</div>
            </div>
          </div>
        </div>
      </div>
    </ContentContainer>
  </section>
);

export const ImpactStories = () => (
  <ContentContainer className="py-6 md:py-8">
    <div className="text-center mb-6 space-y-2">
      <p className="text-rose-500 font-black text-xs uppercase tracking-[0.3em]">Impact Stories</p>
      <h2 className="text-3xl md:text-4xl font-black tracking-tighter italic text-slate-900">Lives We Touch</h2>
      <p className="text-slate-400 text-lg font-light max-w-2xl mx-auto">Short, human stories that show the reach of language, art, and community.</p>
    </div>
    <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
      {[
        { title: "Heritage Lab", tag: "Youth", img: "/images/prio-bangla-logo-cutout.png", desc: "Teen creators documenting dialects through film and oral history." },
        { title: "Mothers of 21", tag: "Community", img: "/images/prio-bangla-logo-cutout.png", desc: "A community choir reviving songs from forgotten archives." },
        { title: "Bengal Bazaar", tag: "Arts", img: "/images/prio-bangla-logo-cutout.png", desc: "Local artisans turning tradition into sustainable livelihoods." },
      ].map((story) => (
        <div key={story.title} className="bg-white rounded-[2.5rem] overflow-hidden shadow-xl border border-slate-100 hover:shadow-2xl transition-all group">
          <div className="h-52 overflow-hidden">
            <img src={story.img} alt={story.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700" />
          </div>
          <div className="p-4 md:p-5 space-y-3">
            <div className="inline-flex items-center px-3 py-1 bg-slate-100 text-slate-600 rounded-full text-[10px] font-black uppercase tracking-widest">{story.tag}</div>
            <h3 className="text-2xl font-black text-slate-800 tracking-tight">{story.title}</h3>
            <p className="text-slate-500 text-sm font-light leading-relaxed">{story.desc}</p>
            <button className="text-rose-600 font-black text-xs uppercase tracking-widest flex items-center">
              Read Story <ArrowRight size={16} className="ml-2" />
            </button>
          </div>
        </div>
      ))}
    </div>
  </ContentContainer>
);

export const CommunityVoices = () => (
  <section className="bg-white py-6 md:py-8 border-y border-slate-100">
    <ContentContainer>
      <div className="text-center mb-6 space-y-2">
        <p className="text-blue-600 font-black text-xs uppercase tracking-[0.3em]">Community Voices</p>
        <h2 className="text-3xl md:text-4xl font-black italic tracking-tighter text-slate-900">Words From the Crowd</h2>
        <p className="text-slate-400 text-lg font-light max-w-2xl mx-auto">Real reflections from families, artists, and volunteers.</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        {[
          { name: "Raihan M.", role: "Volunteer", quote: "Prio Bangla gave me a place to serve and celebrate my roots." },
          { name: "Lina S.", role: "Performer", quote: "The audience energy is unreal. It feels like home." },
          { name: "Anika R.", role: "Parent", quote: "My kids finally saw their language celebrated on stage." },
        ].map((voice) => (
          <div key={voice.name} className="bg-white p-5 md:p-6 rounded-2xl shadow-card border border-slate-100">
            <div className="flex items-center gap-1 text-amber-400">
              {[1, 2, 3, 4, 5].map((i) => (
                <Star key={i} size={14} fill="currentColor" />
              ))}
            </div>
            <p className="text-slate-600 text-lg font-light mt-6 leading-relaxed">"{voice.quote}"</p>
            <div className="mt-6 flex items-center justify-between">
              <div>
                <p className="text-slate-900 font-black">{voice.name}</p>
                <p className="text-slate-400 text-xs font-bold uppercase tracking-widest">{voice.role}</p>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center">
                <MessageCircle size={18} className="text-slate-500" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </ContentContainer>
  </section>
);

export const PartnersMarquee = () => (
  <section className="bg-white py-6 md:py-8 border-t border-slate-100 overflow-hidden">
    <ContentContainer>
      <div className="text-center mb-4 space-y-2">
        <p className="text-slate-500 font-black text-xs uppercase tracking-[0.3em]">Partners and Press</p>
        <h3 className="text-3xl font-black text-slate-900 tracking-tighter italic uppercase">Featured Mentions</h3>
      </div>
    </ContentContainer>
    <div className="relative">
      <style>{`
        @keyframes pressMarquee {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
      `}</style>
      <div className="flex gap-6 whitespace-nowrap" style={{ animation: "pressMarquee 28s linear infinite" }}>
        {[...Array(2)].flatMap(() => ([
          { label: "The Arlington Times", badge: "Press" },
          { label: "Global Arts Review", badge: "Press" },
          { label: "UNESCO Arts", badge: "Partner" },
          { label: "Heritage Journal", badge: "Press" },
          { label: "Cultural Vibe", badge: "Partner" },
          { label: "Community Voices", badge: "Press" },
          { label: "Arlington Arts Council", badge: "Partner" },
        ])).map((item, i) => (
          <div key={`${item.label}-${i}`} className="px-6 py-4 bg-slate-50 border border-slate-100 rounded-2xl flex items-center gap-3 shadow-sm">
            <span className="text-[10px] font-black uppercase tracking-widest text-rose-600">{item.badge}</span>
            <span className="text-slate-900 font-black">{item.label}</span>
            <ExternalLink size={14} className="text-slate-400" />
          </div>
        ))}
      </div>
    </div>
  </section>
);

export const FAQSection = () => (
  <ContentContainer className="py-6 md:py-8">
    <div className="text-center mb-6 space-y-2">
      <p className="text-emerald-600 font-black text-xs uppercase tracking-[0.3em]">FAQ</p>
      <h2 className="text-3xl md:text-4xl font-black tracking-tighter italic text-slate-900">Your Questions, Answered</h2>
      <p className="text-slate-400 text-lg font-light max-w-2xl mx-auto">Quick answers for tickets, volunteering, and sponsorship.</p>
    </div>
    <div className="max-w-4xl mx-auto space-y-4">
      {[
        { q: "How do I get tickets for the main event?", a: "Tickets are released in phases. Use the Get Tickets action or visit the Events page for availability." },
        { q: "Can I volunteer if I have no prior experience?", a: "Yes. We provide training and assign roles based on interest and schedule." },
        { q: "How can local businesses sponsor?", a: "We offer tiered sponsorships and custom packages. Use the Sponsor action to start." },
        { q: "Is the festival family friendly?", a: "Absolutely. We have kids zones, cultural exhibits, and accessible seating." },
      ].map((item) => (
        <details key={item.q} className="group bg-white rounded-[2rem] border border-slate-100 shadow-sm p-6">
          <summary className="flex items-center justify-between cursor-pointer text-slate-900 font-black">
            <span>{item.q}</span>
            <ChevronRight size={18} className="text-slate-400 group-open:rotate-90 transition-transform" />
          </summary>
          <p className="text-slate-500 text-sm font-light leading-relaxed mt-4">{item.a}</p>
        </details>
      ))}
    </div>
  </ContentContainer>
);

export const NewsletterStrip = () => (
  <section className="bg-slate-900 text-white py-8 md:py-10 relative overflow-hidden">
    <div className="absolute inset-0 bg-gradient-to-tr from-rose-600/20 to-orange-600/20"></div>
    <ContentContainer className="relative z-10">
      <div className="flex flex-col lg:flex-row items-center justify-between gap-10">
        <div className="space-y-3 text-center lg:text-left">
          <p className="text-orange-300 font-black text-xs uppercase tracking-[0.3em]">Newsletter and SMS</p>
          <h3 className="text-2xl md:text-3xl font-black tracking-tighter italic">Stay in the loop</h3>
          <p className="text-slate-300 text-lg font-light max-w-xl">Event drops, workshops, and volunteer calls delivered to your inbox.</p>
        </div>
        <div className="w-full lg:w-auto">
          <div className="flex flex-col sm:flex-row gap-4">
            <input className="w-full sm:w-80 px-6 py-4 rounded-2xl bg-white/10 border border-white/20 outline-none text-white placeholder-slate-400" placeholder="Email address" />
            <button className="px-8 py-4 bg-white text-slate-900 rounded-2xl font-black shadow-xl flex items-center justify-center">
              Subscribe <Send size={18} className="ml-2" />
            </button>
          </div>
          <p className="text-xs text-slate-400 mt-3">No spam. Unsubscribe anytime.</p>
        </div>
      </div>
    </ContentContainer>
  </section>
);

export const TeamPreviewGrid = () => {
    const allMembers = contentService.getTeams();
    const { teamCardDesign } = useSiteData();
    const [showAll, setShowAll] = useState(false);
    
    // 2 rows logic: 4 members per row on large screens = 8 members
    const initialLimit = 8;
    const displayedMembers = showAll ? allMembers : allMembers.slice(0, initialLimit);

    return (
        <div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
                {displayedMembers.map(member => (
                    <div key={member.id}>
                        <TeamMemberCard member={member} teamCardDesign={teamCardDesign} />
                    </div>
                ))}
            </div>
            
            {allMembers.length > initialLimit && (
                <div className="mt-12 text-center">
                    <button 
                        onClick={() => setShowAll(!showAll)}
                        className="px-8 py-3 border-2 border-orange-500 text-orange-600 hover:bg-orange-500 hover:text-white rounded-2xl font-black uppercase tracking-widest transition-all"
                    >
                        {showAll ? 'Show Fewer Members' : `Show All Members (${allMembers.length})`}
                    </button>
                </div>
            )}
        </div>
    );
};

export const TeamMemberCard: React.FC<{ member: TeamMember; priority?: boolean; teamCardDesign?: 'design1' | 'design2' }> = ({ member, priority = false, teamCardDesign = 'design1' }) => {
  const [showProfile, setShowProfile] = useState(false);

  const formatTitleCase = (str: string) => {
    if (!str) return '';
    // Special handling to lowercase everything first, then capitalize first letter of each word
    return str.toLowerCase().replace(/(?:^|\s|-|\/)\w/g, match => match.toUpperCase());
  };

  if (teamCardDesign === 'design2') {
    const formattedName = formatTitleCase(member.name);
    const formattedRole = formatTitleCase(member.role);
    
    // Dynamic sizing to guarantee one line fits nicely (mobile 2-col compact + desktop)
    const isLongName = formattedName.length > 18;
    const nameSize = isLongName ? 'text-[11.5px] sm:text-[14px]' : 'text-[12.5px] sm:text-[16px]';
    
    const isLongRole = formattedRole.length > 24;
    const roleSize = isLongRole ? 'text-[8px] sm:text-[8.5px]' : 'text-[9px] sm:text-[10px]';

    const bioPreview = member.about ? (member.about.length > 60 ? `${member.about.substring(0, 60)}...` : member.about) : null;

    return (
      <>
        <div className="group relative bg-white rounded-2xl sm:rounded-3xl p-2.5 sm:p-4 shadow-[0_10px_30px_rgba(0,0,0,0.04)] hover:shadow-[0_24px_50px_rgba(249,115,22,0.12)] border border-slate-100 hover:border-orange-200/50 hover:-translate-y-1.5 transition-all duration-500 flex flex-col h-full overflow-hidden">
          
          {/* Portrait Container Wrapper - Handles the overlapping highlighter and keeps the image inset */}
          <div className="relative w-full">
            {/* Image frame has padding (p-1.5) so that the photo stays recessed and does not touch outer frame borders */}
            {/* aspect-[5/6] turns the aspect ratio into a standard, compact portrait shape */}
            <div className="w-full aspect-[5/6] rounded-xl sm:rounded-2xl bg-slate-50 border border-slate-100 p-1 sm:p-1.5 overflow-hidden shadow-inner">
              <div className="w-full h-full rounded-[0.7rem] sm:rounded-[0.9rem] overflow-hidden relative">
                <img 
                  src={member.image} 
                  alt={member.name} 
                  loading={priority ? 'eager' : 'lazy'} 
                  fetchPriority={priority ? 'high' : 'auto'} 
                  decoding="async" 
                  className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" 
                />
              </div>
            </div>

            {/* Overlapping Floating Social Highlighter Pill (Compact on 2-col mobile, full on desktop) */}
            <div className="absolute -bottom-2.5 sm:-bottom-3.5 right-2 sm:right-4 bg-white/95 backdrop-blur-md rounded-full shadow-[0_8px_24px_rgba(0,0,0,0.12)] border border-slate-100/60 py-1 px-2.5 sm:py-2 sm:px-5 flex items-center gap-2 sm:gap-3.5 z-10">
              <a 
                href={member.facebook || '#'} 
                target={member.facebook ? '_blank' : undefined} 
                rel="noreferrer" 
                aria-label="Facebook"
                className="text-[#1877F2] hover:scale-110 transition-transform duration-200"
              >
                <Facebook size={14} />
              </a>
              <a 
                href={member.email ? `mailto:${member.email}` : '#'} 
                aria-label="Email"
                className="text-[#EA4335] hover:scale-110 transition-transform duration-200"
              >
                <Mail size={14} />
              </a>
              <a 
                href={member.instagram || member.linkedin || '#'} 
                target={(member.instagram || member.linkedin) ? '_blank' : undefined} 
                rel="noreferrer" 
                aria-label="Social Link"
                className="text-[#0084FF] hover:scale-110 transition-transform duration-200"
              >
                <MessageCircle size={14} />
              </a>
              <a 
                href={member.website || '#'} 
                target={member.website ? '_blank' : undefined} 
                rel="noreferrer" 
                aria-label="Website"
                className="text-[#25D366] hover:scale-110 transition-transform duration-200"
              >
                <Phone size={14} />
              </a>
            </div>
          </div>
          
          {/* Typography details (Left-aligned as in the example screenshot) */}
          <div className="mt-3.5 sm:mt-5 flex-1 flex flex-col justify-start text-left px-0.5 sm:px-1 min-w-0">
            <h3 
              className={`${nameSize} font-serif font-black text-slate-800 tracking-tight truncate`} 
              title={formattedName}
            >
              {formattedName}
            </h3>
            
            <p 
              className={`mt-0.5 sm:mt-1 ${roleSize} font-bold uppercase tracking-wider text-slate-500 truncate`}
              title={formattedRole}
            >
              {formattedRole}
            </p>

            {/* Truncated Bio Preview */}
            {bioPreview && (
              <p className="hidden sm:block text-slate-400 text-[11px] leading-relaxed line-clamp-2 mt-2 font-normal">
                {bioPreview}
              </p>
            )}
          </div>

          {/* Bottom About Button */}
          <div className="mt-2.5 sm:mt-4 px-0.5 sm:px-1">
            <button 
              onClick={() => setShowProfile(true)}
              className="w-full py-1.5 sm:py-2.5 bg-slate-50 border border-slate-200/80 text-slate-700 hover:bg-orange-600 hover:text-white hover:border-transparent rounded-xl sm:rounded-2xl font-black text-[10px] sm:text-xs uppercase tracking-widest shadow-sm hover:shadow-md transition-all duration-300 flex items-center justify-center gap-1 sm:gap-1.5"
            >
              About <ArrowRight size={12} className="group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>
        </div>

        {showProfile && <ProfileModal member={member} onClose={() => setShowProfile(false)} />}
      </>
    );
  }

  return (
    <>
        <div className="group relative bg-white rounded-2xl p-2.5 sm:p-4 shadow-card hover:shadow-card-hover transition-all duration-500 border border-slate-100 flex flex-col items-center text-center overflow-hidden h-full">
        <div className="absolute top-0 left-0 w-full h-20 sm:h-28 bg-gradient-to-b from-slate-100 to-transparent -z-0 opacity-80 group-hover:opacity-100 transition-opacity"></div>
        
        <div className="relative z-10 w-20 h-20 sm:w-32 sm:h-32 mb-3 sm:mb-5 mt-2 sm:mt-6 group-hover:scale-110 transition-transform duration-500">
            <div className="absolute -inset-2 bg-gradient-to-tr from-orange-400 to-rose-400 rounded-full blur-lg opacity-0 group-hover:opacity-30 transition-opacity"></div>
            <div className="w-full h-full rounded-full border-2 sm:border-4 border-white shadow-xl overflow-hidden relative">
                <img src={member.image} alt={member.name} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : 'auto'} decoding="async" className="w-full h-full object-cover" />
            </div>
        </div>        
        <div className="relative z-10 space-y-0.5 sm:space-y-1 mb-3 sm:mb-6 flex-1 mt-1 sm:mt-2 min-w-0 w-full">
            <h3 className="text-[13px] sm:text-[1.1rem] font-bold text-slate-800 tracking-tight leading-snug px-1 sm:px-2 truncate" title={member.name}>
                {member.name}
            </h3>
            <div className="text-[10px] sm:text-[11.5px] font-medium text-slate-500 mt-0.5 sm:mt-1 px-1 sm:px-2 leading-snug line-clamp-1 sm:line-clamp-2">
                {member.role}
            </div>
        </div>

        <div className="relative z-10 flex space-x-1.5 sm:space-x-3 mb-3.5 sm:mb-8">
            {[
                { href: member.facebook, icon: <Facebook size={14}/>, color: 'hover:bg-[#1877F2]', label: 'Facebook' },
                { href: member.linkedin, icon: <Linkedin size={14}/>, color: 'hover:bg-[#0A66C2]', label: 'LinkedIn' },
                { href: member.twitter, icon: <Twitter size={14}/>, color: 'hover:bg-[#1DA1F2]', label: 'Twitter' },
                { href: member.email ? `mailto:${member.email}` : undefined, icon: <Mail size={14}/>, color: 'hover:bg-[#EA4335]', label: 'Email' },
            ].filter(item => item.href).map(soc => <a key={soc.label} href={soc.href} target={soc.href?.startsWith('mailto:') ? undefined : '_blank'} rel="noreferrer" aria-label={soc.label} className={`w-7 h-7 sm:w-9 sm:h-9 bg-slate-50 text-slate-400 rounded-lg sm:rounded-xl flex items-center justify-center transition-all ${soc.color} hover:text-white shadow-sm hover:shadow-lg hover:-translate-y-1`}>{soc.icon}</a>)}
        </div>

        <button 
            onClick={() => setShowProfile(true)}
            className="relative z-10 w-full py-2 sm:py-3 bg-slate-900 text-white rounded-xl sm:rounded-2xl font-black text-[10px] sm:text-xs uppercase tracking-widest shadow-xl group-hover:bg-orange-600 transition-all flex items-center justify-center overflow-hidden"
        >
            <span className="relative z-10 flex items-center">
                About <ArrowRight size={13} className="ml-1.5 sm:ml-2 group-hover:translate-x-1 transition-transform" />
            </span>
            <div className="absolute inset-0 bg-gradient-to-r from-orange-600 to-rose-600 opacity-0 group-hover:opacity-100 transition-opacity"></div>
        </button>
        </div>

        {showProfile && <ProfileModal member={member} onClose={() => setShowProfile(false)} />}
    </>
  );
};

// --- RE-EXPORTING SEPARATED PAGES ---
export { ImldPage } from './ImldPage';
export { EventsPage } from './EventsPage';
export { TeamsPage } from './TeamsPage';
export { RegistrationPage } from './RegistrationPage';

export { AboutPage } from './AboutPage';
export { ArticlePage } from './ArticlePage';
export { GalleryPage, PhotoGalleryPage, VideoGalleryPage } from './GalleryPage';
export { ContactPage } from './ContactPage';
export { DonatePage } from './DonatePage';
