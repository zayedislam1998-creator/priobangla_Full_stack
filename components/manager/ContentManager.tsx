import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, Download, Edit2, FileText, FolderOpen, Image, LayoutTemplate, Loader2, Plus, Save, Search, Settings2, Trash2, Upload, Users, X } from 'lucide-react';
import type { HeaderFooterConfig, HeroData, PageConfig, SiteEvent, SiteText, TeamEducation, TeamExperience, TeamMember } from '../../types';
import { contentService } from '../../services/contentService';
import { sectionService } from '../../services/sectionService';
import { mediaService } from '../../services/mediaService';
import { MediaPicker } from '../ui/MediaPicker';
import { PromptModal, type PromptModalState } from '../ui/PromptModal';
import { ConfigManager } from './ConfigManager';
import { SectionManager } from './SectionManager';
import { TeamTabManager } from './TeamTabManager';

type Module = 'hero' | 'events' | 'teams' | 'pages' | 'sections' | 'config';
type MemberEditorTab = 'basic' | 'contact' | 'profile';
type Notice = (message: string, type?: 'success' | 'info' | 'error') => void;
interface Props {
  notify: Notice;
  initialModule?: Module;
  allowedModules?: Module[];
}

const emptyEvent: Omit<SiteEvent, 'id'> = { title: '', date: '', location: '', image: '', description: '' };
const emptyExperience = (): TeamExperience => ({ title: '', organization: '', period: '', description: '' });
const emptyMember: Omit<TeamMember, 'id'> = {
  name: '', role: '', category: 'Management Team', image: '', about: '', email: '', website: '',
  facebook: '', linkedin: '', twitter: '', instagram: '', expertise: [], experience: [emptyExperience(), emptyExperience()],
  education: { degree: '', institution: '' }, achievement: { title: '', text: '' },
};

const csvHeaders = [
  'id', 'name', 'role', 'category', 'image', 'email', 'website', 'facebook', 'linkedin', 'twitter', 'instagram', 'about',
  'expertise', 'experience_title_1', 'experience_org_1', 'experience_period_1', 'experience_description_1',
  'experience_title_2', 'experience_org_2', 'experience_period_2', 'experience_description_2',
  'education_degree', 'education_institution', 'achievement_title', 'achievement_text',
];

const splitList = (value = '') => value.split(/[;\n|]+/).map(item => item.trim()).filter(Boolean);
const serializeList = (items?: string[]) => (items || []).join('; ');
const normalizeExperience = (items?: TeamExperience[]) => {
  const next = [...(items || []), emptyExperience(), emptyExperience()].slice(0, 2);
  return next.map(item => ({ title: item.title || '', organization: item.organization || '', period: item.period || '', description: item.description || '' }));
};
const normalizeMember = (member: Partial<TeamMember>): Omit<TeamMember, 'id'> => ({
  ...emptyMember,
  ...member,
  expertise: Array.isArray(member.expertise) ? member.expertise : splitList(String((member as any).expertise || '')),
  experience: normalizeExperience(member.experience),
  education: { degree: member.education?.degree || '', institution: member.education?.institution || '' },
  achievement: { title: member.achievement?.title || '', text: member.achievement?.text || '' },
});
const csvEscape = (value: unknown) => {
  const text = String(value ?? '');
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};
const parseCsv = (rawText: string) => {
  const text = rawText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i], next = text[i + 1];
    if (quoted && char === '"' && next === '"') { cell += '"'; i += 1; continue; }
    if (char === '"') { quoted = !quoted; continue; }
    if (!quoted && (char === ',' || char === '\t')) { row.push(cell); cell = ''; continue; }
    if (!quoted && (char === '\n' || char === '\r')) {
      if (char === '\r' && next === '\n') i += 1;
      row.push(cell); if (row.some(value => value.trim())) rows.push(row);
      row = []; cell = ''; continue;
    }
    cell += char;
  }
  row.push(cell); if (row.some(value => value.trim())) rows.push(row);
  return rows;
};

export const ContentManager: React.FC<Props> = ({ notify, initialModule = 'hero', allowedModules }) => {
  const [module, setModule] = useState<Module>(initialModule);
  const [hero, setHero] = useState<HeroData>(contentService.getHero());
  const [events, setEvents] = useState<SiteEvent[]>(contentService.getEvents());
  const [teams, setTeams] = useState<TeamMember[]>(contentService.getTeams());
  const [roles, setRoles] = useState<string[]>(contentService.getTeamRoles());
  const [categories, setCategories] = useState<string[]>(contentService.getTeamCategories());
  const [texts, setTexts] = useState<SiteText[]>(contentService.getTexts());
  const [hfData, setHfData] = useState<HeaderFooterConfig>(contentService.getHeaderFooter());
  const [pageConfigs, setPageConfigs] = useState<PageConfig[]>(sectionService.getConfigs());
  const [eventDraft, setEventDraft] = useState(emptyEvent);
  const [memberDraft, setMemberDraft] = useState<Omit<TeamMember, 'id'>>(emptyMember);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [memberEditorTab, setMemberEditorTab] = useState<MemberEditorTab>('basic');
  const [saving, setSaving] = useState(false);
  const [newRole, setNewRole] = useState('');
  const [newCategory, setNewCategory] = useState('');
  type MediaPickerTarget = 'member' | 'hero' | 'event';
  const [mediaPickerTarget, setMediaPickerTarget] = useState<MediaPickerTarget>('member');
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [teamCardDesign, setTeamCardDesign] = useState<'design1' | 'design2'>('design1');
  const [promptModal, setPromptModal] = useState<PromptModalState | null>(null);
  const [teamViewMode, setTeamViewMode] = useState<'members' | 'tabs'>('members');
  const importRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    Promise.all([contentService.initialize(), sectionService.initialize()]).then(() => {
      setHero(contentService.getHero()); setEvents(contentService.getEvents()); setTeams(contentService.getTeams());
      setRoles(contentService.getTeamRoles()); setCategories(contentService.getTeamCategories());
      setTeamCardDesign(contentService.getTeamCardDesign());
      setTexts(contentService.getTexts()); setHfData(contentService.getHeaderFooter()); setPageConfigs(sectionService.getConfigs());
    }).catch(error => notify(error instanceof Error ? error.message : 'Content could not be loaded.', 'error'));
  }, []);

  const modules: Array<{ id: Module; label: string; icon: React.ReactNode }> = [
    { id: 'hero', label: 'Hero Section', icon: <Image size={17}/> },
    { id: 'events', label: 'Events', icon: <Calendar size={17}/> },
    { id: 'teams', label: 'Team Members', icon: <Users size={17}/> },
    { id: 'pages', label: 'Page Content', icon: <FileText size={17}/> },
    { id: 'sections', label: 'Page Layout', icon: <LayoutTemplate size={17}/> },
    { id: 'config', label: 'Header & Footer', icon: <Settings2 size={17}/> },
  ];
  const visibleModules = useMemo(() => modules.filter(item => !allowedModules || allowedModules.includes(item.id)), [allowedModules]);

  useEffect(() => {
    if (!visibleModules.some(item => item.id === module) && visibleModules[0]) {
      setModule(visibleModules[0].id);
    }
  }, [module, visibleModules]);


  const saveHero = async () => { try { await contentService.updateHero(hero); notify('Homepage hero published.'); } catch (error) { notify((error as Error).message, 'error'); } };
  const saveEvent = async () => {
    if (!eventDraft.title.trim()) return notify('Event title is required.', 'error');
    setSaving(true);
    try {
      if (editingEventId) await contentService.updateEvent({ ...eventDraft, id: editingEventId });
      else await contentService.addEvent(eventDraft);
      setEvents(contentService.getEvents()); setEventDraft(emptyEvent); setEditingEventId(null); notify(editingEventId ? 'Event updated.' : 'Event created.');
    } catch (error) { notify(error instanceof Error ? error.message : 'Event could not be saved.', 'error'); }
    finally { setSaving(false); }
  };
  const openMemberModal = (member?: TeamMember) => {
    setEditingMemberId(member?.id || null);
    setMemberDraft(normalizeMember(member || emptyMember));
    setMemberEditorTab('basic');
    setMemberModalOpen(true);
  };
  const closeMemberModal = () => {
    setEditingMemberId(null); setMemberDraft(emptyMember); setMemberModalOpen(false); setMediaPickerOpen(false);
  };
  const saveMember = async () => {
    if (!memberDraft.name.trim() || !memberDraft.role.trim() || !memberDraft.category.trim()) return notify('Name, role and category are required.', 'error');
    setSaving(true);
    try {
      if (editingMemberId) await contentService.updateTeamMember({ ...memberDraft, id: editingMemberId });
      else await contentService.addTeamMember(memberDraft);
      setTeams(contentService.getTeams()); setRoles(contentService.getTeamRoles()); setCategories(contentService.getTeamCategories());
      notify(editingMemberId ? 'Team member updated.' : 'Team member created.'); closeMemberModal();
    } catch (error) { notify(error instanceof Error ? error.message : 'Team member could not be saved.', 'error'); }
    finally { setSaving(false); }
  };
  const addRole = async () => {
    if (!newRole.trim()) return;
    await contentService.addTeamRole(newRole.trim());
    setRoles(contentService.getTeamRoles()); setMemberDraft(current => ({ ...current, role: newRole.trim() })); setNewRole('');
  };
  const renameRole = (oldRole: string) => {
    setPromptModal({
      title: `Rename role "${oldRole}" globally`,
      label: 'Role name',
      initialValue: oldRole,
      submitLabel: 'Rename',
      onSubmit: async newName => {
        if (newName === oldRole) return;
        await contentService.renameTeamRole(oldRole, newName);
        setRoles(contentService.getTeamRoles()); setTeams(contentService.getTeams());
        if (memberDraft.role === oldRole) setMemberDraft(current => ({ ...current, role: newName }));
        notify(`Role renamed to ${newName}`);
      },
    });
  };
  const addCategory = async () => {
    if (!newCategory.trim()) return;
    await contentService.addTeamCategory(newCategory.trim());
    setCategories(contentService.getTeamCategories()); setMemberDraft(current => ({ ...current, category: newCategory.trim() })); setNewCategory('');
  };
  const renameCategory = (oldCategory: string) => {
    setPromptModal({
      title: `Rename team category "${oldCategory}" globally`,
      label: 'Team category name',
      initialValue: oldCategory,
      submitLabel: 'Rename',
      onSubmit: async newName => {
        if (newName === oldCategory) return;
        await contentService.renameTeamCategory(oldCategory, newName);
        setCategories(contentService.getTeamCategories()); setTeams(contentService.getTeams());
        if (memberDraft.category === oldCategory) setMemberDraft(current => ({ ...current, category: newName }));
        notify(`Category renamed to ${newName}`);
      },
    });
  };
  const loadMediaPicker = (target: MediaPickerTarget = 'member') => {
    setMediaPickerTarget(target);
    setMediaPickerOpen(true);
  };
  const applySelectedPhoto = (url: string) => {
    if (mediaPickerTarget === 'hero') {
      setHero(current => ({ ...current, bgImage: url }));
    } else if (mediaPickerTarget === 'event') {
      setEventDraft(current => ({ ...current, image: url }));
    } else {
      setMemberDraft(current => ({ ...current, image: url }));
    }
    setMediaPickerOpen(false);
  };
  const exportMembers = () => {
    const rows = teams.map(member => {
      const exp = normalizeExperience(member.experience);
      return [
        member.id, member.name, member.role, member.category, member.image, member.email, member.website, member.facebook, member.linkedin, member.twitter, member.instagram, member.about,
        serializeList(member.expertise), exp[0].title, exp[0].organization, exp[0].period, exp[0].description, exp[1].title, exp[1].organization, exp[1].period, exp[1].description,
        member.education?.degree, member.education?.institution, member.achievement?.title, member.achievement?.text,
      ];
    });
    const csv = [csvHeaders, ...rows].map(row => row.map(csvEscape).join(',')).join('\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    link.download = `prio-bangla-team-members-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click(); URL.revokeObjectURL(link.href);
  };
  const importMembers = async (file: File) => {
    const rows = parseCsv(await file.text());
    const header = rows.shift()?.map(value => value.trim().toLowerCase()) || [];
    const imported = rows.map((row, index): TeamMember => {
      const value = (name: string) => row[header.indexOf(name)] || '';
      return {
        id: value('id') || `tm_${Date.now()}_${index}`,
        name: value('name'), role: value('role'), category: value('category') || 'Management Team', image: value('image'),
        email: value('email'), website: value('website'), facebook: value('facebook'), linkedin: value('linkedin'), twitter: value('twitter'), instagram: value('instagram'), about: value('about'),
        expertise: splitList(value('expertise')),
        experience: [
          { title: value('experience_title_1'), organization: value('experience_org_1'), period: value('experience_period_1'), description: value('experience_description_1') },
          { title: value('experience_title_2'), organization: value('experience_org_2'), period: value('experience_period_2'), description: value('experience_description_2') },
        ],
        education: { degree: value('education_degree'), institution: value('education_institution') },
        achievement: { title: value('achievement_title'), text: value('achievement_text') },
      };
    }).filter(member => member.name && member.role);
    if (!imported.length) return notify('No valid team members found in the file.', 'error');
    setSaving(true);
    try {
      const externalUrls = Array.from(
        new Set(
          imported
            .map(m => m.image.trim())
            .filter(url => /^https?:\/\//i.test(url) && !/^https?:\/\/ui-avatars\.com\//i.test(url)),
        ),
      );
      let savedPhotos = 0;
      let failedPhotos = 0;

      if (externalUrls.length > 0) {
        notify(`Importing ${imported.length} member(s) and downloading ${externalUrls.length} photo(s) into Smart File Manager...`, 'info');
        let folderId: string | null = null;
        try {
          const folders = await mediaService.allFolders();
          const existing = folders.find(f => !f.parentId && f.name.toLowerCase() === 'team members');
          folderId = existing ? existing.id : (await mediaService.addFolder('Team Members', null)).id;
        } catch {
          folderId = null;
        }

        const resolvedMap = new Map<string, string>();
        let nextIdx = 0;
        const workerCount = Math.min(4, externalUrls.length);
        await Promise.all(
          Array.from({ length: workerCount }, async () => {
            while (true) {
              const idx = nextIdx++;
              if (idx >= externalUrls.length) break;
              const url = externalUrls[idx];
              try {
                const { file: saved } = await mediaService.importImage(url, folderId, undefined, idx === externalUrls.length - 1);
                resolvedMap.set(url, saved.url);
                savedPhotos += 1;
              } catch {
                failedPhotos += 1;
              }
            }
          }),
        );

        for (const member of imported) {
          const localUrl = resolvedMap.get(member.image.trim());
          if (localUrl) member.image = localUrl;
        }
      }

      await contentService.replaceTeamMembers(imported);
      setTeams(contentService.getTeams()); setRoles(contentService.getTeamRoles()); setCategories(contentService.getTeamCategories());
      const photoSummary = externalUrls.length > 0
        ? ` (${savedPhotos} photo${savedPhotos === 1 ? '' : 's'} saved to Smart File Manager${failedPhotos ? `, ${failedPhotos} failed` : ''})`
        : '';
      notify(`${imported.length} team member(s) imported${photoSummary}.`, 'success');
    } catch (error) { notify(error instanceof Error ? error.message : 'Import failed.', 'error'); }
    finally { setSaving(false); if (importRef.current) importRef.current.value = ''; }
  };

  return <div className="space-y-2">
    {visibleModules.length > 1 && <nav className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1 shadow-sm" aria-label="Site content modules">
      {visibleModules.map(item => <button key={item.id} onClick={() => setModule(item.id)} className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${module === item.id ? 'bg-orange-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'}`}>{item.icon}{item.label}</button>)}
    </nav>}

    <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      {module === 'hero' && <div className="space-y-5"><div><h2 className="text-xl font-black">Homepage Hero</h2><p className="text-sm text-slate-500">Main homepage headline, background and introduction.</p></div><div className="grid gap-4 md:grid-cols-2">
        <Field label="Title line 1" value={hero.titleLine1} onChange={value => setHero({...hero, titleLine1:value})}/><Field label="Title line 2" value={hero.titleLine2} onChange={value => setHero({...hero, titleLine2:value})}/>
        <div className="md:col-span-2 space-y-1">
          <span className="label">Background Image URL</span>
          <div className="flex gap-2">
            <input value={hero.bgImage} onChange={e => setHero({...hero, bgImage: e.target.value})} className="input flex-1" />
            <button type="button" onClick={() => loadMediaPicker('hero')} className="shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-bold text-xs text-slate-700 hover:bg-slate-100 flex items-center gap-1.5 transition-colors">
              <FolderOpen size={15} className="text-orange-500" /> Choose from Gallery
            </button>
          </div>
        </div>
        <label className="md:col-span-2"><span className="label">Subtitle</span><textarea rows={4} value={hero.subtitle} onChange={e => setHero({...hero, subtitle:e.target.value})} className="input"/></label>
      </div><SaveButton onClick={saveHero} label="Save Hero"/></div>}

      {module === 'events' && <div className="space-y-6"><div><h2 className="text-xl font-black">Events</h2><p className="text-sm text-slate-500">Create and maintain events shown across the website.</p></div><div className="grid gap-3 rounded-2xl bg-slate-50 p-4 md:grid-cols-2"><Field label="Title" value={eventDraft.title} onChange={value=>setEventDraft({...eventDraft,title:value})}/><Field label="Date" value={eventDraft.date} onChange={value=>setEventDraft({...eventDraft,date:value})}/><Field label="Location" value={eventDraft.location} onChange={value=>setEventDraft({...eventDraft,location:value})}/>
        <div className="space-y-1">
          <span className="label">Image URL</span>
          <div className="flex gap-2">
            <input value={eventDraft.image} onChange={e => setEventDraft({...eventDraft, image: e.target.value})} className="input flex-1" />
            <button type="button" onClick={() => loadMediaPicker('event')} className="shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-bold text-xs text-slate-700 hover:bg-slate-100 flex items-center gap-1 transition-colors">
              <FolderOpen size={15} className="text-orange-500" /> Pick
            </button>
          </div>
        </div>
        <div className="flex gap-2 md:col-span-2"><button disabled={saving} onClick={saveEvent} className="btn-primary flex-1">{editingEventId?<Save size={17}/>:<Plus size={17}/>} {editingEventId?'Update Event':'Add Event'}</button>{editingEventId&&<button onClick={()=>{setEditingEventId(null);setEventDraft(emptyEvent);}} className="rounded-xl border px-4"><X size={17}/></button>}</div></div><div className="grid gap-3">{events.map(event=><div key={event.id} className="flex items-center justify-between rounded-xl border p-4"><div><p className="font-bold">{event.title}</p><p className="text-xs text-slate-500">{event.date} · {event.location}</p></div><div className="flex"><button aria-label={`Edit ${event.title}`} onClick={()=>{setEditingEventId(event.id);setEventDraft({title:event.title,date:event.date,location:event.location,image:event.image,description:event.description||''});}} className="grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-blue-50 hover:text-blue-600"><Edit2 size={17}/></button><button aria-label={`Delete ${event.title}`} onClick={async()=>{try{await contentService.deleteEvent(event.id);setEvents(contentService.getEvents());notify('Event deleted.','info');}catch(error){notify(error instanceof Error?error.message:'Delete failed.','error');}}} className="icon-danger"><Trash2 size={17}/></button></div></div>)}</div></div>}

      {module === 'teams' && <div className="space-y-6">
        {teamViewMode === 'members' ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-black">Team Members</h2><p className="text-sm text-slate-500">Professional team profiles, role/category libraries, media photos and bulk CSV import/export.</p></div><div className="flex flex-wrap gap-2"><button onClick={() => setTeamViewMode('tabs')} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-50">Manage Tabs</button><button onClick={exportMembers} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-50"><Download className="mr-2 inline" size={16}/>Export CSV</button><button onClick={()=>importRef.current?.click()} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-50"><Upload className="mr-2 inline" size={16}/>Import CSV/Excel</button><button onClick={()=>openMemberModal()} className="btn-primary"><Plus size={17}/>Add Member</button><input ref={importRef} type="file" accept=".csv,.txt,.tsv,.xls" className="hidden" onChange={event=>{const file=event.target.files?.[0]; if(file) importMembers(file);}}/></div></div>
        
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{teams.map(member => <div key={member.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex gap-3"><img src={member.image || `/images/prio-bangla-logo-cutout.png`} alt="" className="h-16 w-16 rounded-2xl bg-slate-100 object-cover"/><div className="min-w-0 flex-1"><p className="truncate font-black text-slate-900">{member.name}</p><p className="truncate text-sm font-bold text-orange-600">{member.role}</p><p className="truncate text-xs text-slate-500">{member.category}</p></div></div>
          <div className="mt-4 flex items-center justify-between border-t pt-3"><span className="text-xs font-bold text-slate-400">{member.expertise?.length || 0} expertise · {member.experience?.filter(item=>item.title).length || 0} experience</span><div className="flex"><button aria-label={`Edit ${member.name}`} onClick={()=>openMemberModal(member)} className="grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-blue-50 hover:text-blue-600"><Edit2 size={17}/></button><button aria-label={`Delete ${member.name}`} onClick={async()=>{try{await contentService.deleteTeamMember(member.id);setTeams(contentService.getTeams());notify('Team member deleted.','info');}catch(error){notify(error instanceof Error?error.message:'Delete failed.','error');}}} className="icon-danger"><Trash2 size={17}/></button></div></div>
        </div>)}</div>
          </>
        ) : (
          <TeamTabManager teams={teams} categories={categories} notify={notify} onBack={() => setTeamViewMode('members')} />
        )}
      </div>}

      {module === 'pages' && <div className="space-y-5"><div><h2 className="text-xl font-black">Page Content</h2><p className="text-sm text-slate-500">Edit reusable text blocks without changing source code.</p></div>{texts.map(text=><label key={text.id} className="block"><span className="label">{text.label} · {text.section}</span><textarea rows={3} value={text.content} onChange={e=>setTexts(current=>current.map(item=>item.id===text.id?{...item,content:e.target.value}:item))} onBlur={()=>{void contentService.updateText(text.key,text.content).then(()=>notify(`${text.label} published.`)).catch(error=>notify(error.message,'error'));}} className="input"/></label>)}</div>}
      {module === 'sections' && <SectionManager pageConfigs={pageConfigs} setPageConfigs={configs=>{void sectionService.saveConfigs(configs).then(()=>setPageConfigs(configs)).catch(error=>notify(error.message,'error'));}}/>}
      {module === 'config' && <ConfigManager hfData={hfData} setHfData={setHfData} handleSaveHeaderFooter={async()=>{
        try {
          await contentService.updateHeaderFooter(hfData);
          notify('Header and footer saved.');
        } catch (error) {
          notify(error instanceof Error ? error.message : 'Header and footer save failed.', 'error');
        }
      }}/>}
    </section>

    {memberModalOpen && <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm">
      <div className="max-h-[88vh] w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b px-4 py-3"><div><h3 className="text-lg font-black">{editingMemberId ? 'Edit Team Member' : 'Add Team Member'}</h3><p className="text-xs text-slate-500">Compact profile editor for card and About popup.</p></div><button onClick={closeMemberModal} className="rounded-xl border p-2"><X size={17}/></button></div>
        <div className="border-b bg-slate-50 px-3 py-2"><div className="flex gap-2 overflow-x-auto rounded-xl bg-white p-1">
          {(['basic','contact','profile'] as MemberEditorTab[]).map(tab => <button key={tab} onClick={() => setMemberEditorTab(tab)} className={`shrink-0 rounded-lg px-3 py-2 text-xs font-black uppercase tracking-wide ${memberEditorTab === tab ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-50'}`}>{tab === 'basic' ? 'Basic' : tab === 'contact' ? 'Contact' : 'Profile'}</button>)}
        </div></div>
        <div className="max-h-[calc(88vh-150px)] overflow-y-auto p-4"><MemberFields activeTab={memberEditorTab} value={memberDraft} onChange={setMemberDraft} roles={roles} categories={categories} newRole={newRole} setNewRole={setNewRole} addRole={addRole} renameRole={renameRole} newCategory={newCategory} setNewCategory={setNewCategory} addCategory={addCategory} renameCategory={renameCategory} onPickMedia={() => loadMediaPicker('member')} notify={notify}/></div>
        <div className="flex justify-end gap-2 border-t bg-slate-50 p-3"><button onClick={closeMemberModal} className="rounded-xl border px-4 py-2 text-sm font-bold text-slate-600">Cancel</button><button disabled={saving} onClick={saveMember} className="btn-primary px-4 py-2 text-sm"><Save size={16}/>{editingMemberId ? 'Update' : 'Create'}</button></div>
      </div>
    </div>}
    {mediaPickerOpen && <MediaPicker kind="photo" onClose={() => setMediaPickerOpen(false)} onPick={files => applySelectedPhoto(files[0].url)}/>}
    <PromptModal prompt={promptModal} onClose={() => setPromptModal(null)} />
  </div>;
};

const Field = ({label,value,onChange,wide=false}:{label:string;value:string;onChange:(value:string)=>void;wide?:boolean}) => <label className={wide?'md:col-span-2':''}><span className="label">{label}</span><input value={value} onChange={e=>onChange(e.target.value)} className="input"/></label>;
const SaveButton = ({onClick,label}:{onClick:()=>void;label:string}) => <button onClick={onClick} className="btn-primary"><Save size={17}/>{label}</button>;
const SelectWithCreate = ({ label, value, options, onChange, newValue, setNewValue, onAdd, onEdit }: { label: string; value: string; options: string[]; onChange: (value: string) => void; newValue: string; setNewValue: (value: string) => void; onAdd: () => void; onEdit?: (oldValue: string) => void }) => <label><span className="label flex items-center justify-between">{label} {onEdit && value && <button type="button" onClick={() => onEdit(value)} className="text-xs text-orange-600 hover:underline flex items-center gap-1"><Edit2 size={12}/> Edit</button>}</span><select value={value} onChange={e=>onChange(e.target.value)} className="input"><option value="">Select {label.toLowerCase()}</option>{options.map(option=><option key={option} value={option}>{option}</option>)}</select><div className="mt-2 flex gap-2"><input value={newValue} onChange={e=>setNewValue(e.target.value)} className="input h-10 text-sm" placeholder={`Create new ${label.toLowerCase()}`}/><button type="button" onClick={onAdd} className="rounded-xl bg-slate-900 px-3 text-sm font-bold text-white"><Plus size={15}/></button></div></label>;

const MemberFields = ({
  activeTab,
  value,
  onChange,
  roles,
  categories,
  newRole,
  setNewRole,
  addRole,
  renameRole,
  newCategory,
  setNewCategory,
  addCategory,
  renameCategory,
  onPickMedia,
  notify,
}: {
  activeTab: MemberEditorTab;
  value: Omit<TeamMember, 'id'>;
  onChange: (value: Omit<TeamMember, 'id'>) => void;
  roles: string[];
  categories: string[];
  newRole: string;
  setNewRole: (value: string) => void;
  addRole: () => void;
  renameRole?: (oldValue: string) => void;
  newCategory: string;
  setNewCategory: (value: string) => void;
  addCategory: () => void;
  renameCategory?: (oldValue: string) => void;
  onPickMedia: () => void;
  notify?: Notice;
}) => {
  const [uploadingDirect, setUploadingDirect] = useState(false);
  const directInputRef = useRef<HTMLInputElement>(null);

  const handleDirectPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setUploadingDirect(true);
    try {
      const uploaded = await mediaService.uploadFile(file, 'priobanglateam');
      onChange({ ...value, image: uploaded.url });
      notify?.('Photo uploaded and applied successfully!', 'success');
    } catch (err) {
      notify?.(err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      setUploadingDirect(false);
    }
  };

  const experience = normalizeExperience(value.experience);
  const updateExperience = (index: number, patch: Partial<TeamExperience>) => onChange({ ...value, experience: experience.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item) });
  const education: TeamEducation = value.education || { degree: '', institution: '' };

  return (
    <div className="space-y-4">
      {activeTab === 'basic' && (
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Name" value={value.name} onChange={name => onChange({ ...value, name })} />
          <SelectWithCreate label="Role" value={value.role} options={roles} onChange={role => onChange({ ...value, role })} newValue={newRole} setNewValue={setNewRole} onAdd={addRole} onEdit={renameRole} />
          <SelectWithCreate label="Team Category" value={value.category} options={categories} onChange={category => onChange({ ...value, category })} newValue={newCategory} setNewValue={setNewCategory} onAdd={addCategory} onEdit={renameCategory} />
          
          <div className="md:col-span-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600">Member Photo</span>
              {value.image && (
                <button
                  type="button"
                  onClick={() => onChange({ ...value, image: '' })}
                  className="text-xs text-rose-600 hover:text-rose-800 font-semibold"
                >
                  Remove Photo
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* Photo Thumbnail */}
              <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
                {value.image ? (
                  <img src={value.image} alt={value.name || 'Preview'} className="h-full w-full object-cover" />
                ) : (
                  <div className="grid h-full w-full place-items-center text-slate-300">
                    <Image size={24} />
                  </div>
                )}
                {uploadingDirect && (
                  <div className="absolute inset-0 grid place-items-center bg-black/40 text-white">
                    <Loader2 size={18} className="animate-spin" />
                  </div>
                )}
              </div>

              {/* Action buttons & URL */}
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap gap-2">
                  <input
                    ref={directInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleDirectPhoto}
                  />
                  <button
                    type="button"
                    disabled={uploadingDirect}
                    onClick={() => directInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-orange-700 disabled:opacity-40 transition-colors shadow-xs"
                  >
                    {uploadingDirect ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
                    {uploadingDirect ? 'Uploading…' : 'Upload Photo'}
                  </button>
                  <button
                    type="button"
                    onClick={onPickMedia}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors shadow-xs"
                  >
                    <FolderOpen size={13} className="text-orange-500" />
                    Pick Photo from Smart File Manager
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    value={value.image}
                    onChange={e => onChange({ ...value, image: e.target.value })}
                    placeholder="Or paste photo URL directly (https://...)"
                    className="input h-9 text-xs flex-1"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {activeTab === 'contact' && (
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Email" value={value.email || ''} onChange={email => onChange({ ...value, email })} />
          <Field label="Website" value={value.website || ''} onChange={website => onChange({ ...value, website })} />
          <Field label="Facebook URL" value={value.facebook || ''} onChange={facebook => onChange({ ...value, facebook })} />
          <Field label="LinkedIn URL" value={value.linkedin || ''} onChange={linkedin => onChange({ ...value, linkedin })} />
          <Field label="Twitter / X URL" value={value.twitter || ''} onChange={twitter => onChange({ ...value, twitter })} />
          <Field label="Instagram URL" value={value.instagram || ''} onChange={instagram => onChange({ ...value, instagram })} />
        </div>
      )}
      {activeTab === 'profile' && (
        <>
          <div className="grid gap-3">
            <label className="md:col-span-2"><span className="label">Professional Bio</span><textarea rows={4} value={value.about || ''} onChange={e => onChange({ ...value, about: e.target.value })} className="input" placeholder="Shown inside the About popup" /></label>
            <label className="md:col-span-2"><span className="label">Core Expertise</span><textarea rows={3} value={serializeList(value.expertise)} onChange={e => onChange({ ...value, expertise: splitList(e.target.value) })} className="input" placeholder="Strategic Leadership; Heritage Curation; Event Management" /></label>
          </div>
          <div className="grid gap-3 md:grid-cols-2">{experience.map((item, index) => <div key={index} className="rounded-2xl border bg-slate-50 p-3"><p className="mb-2 text-xs font-black uppercase tracking-wide text-slate-500">Experience {index + 1}</p><div className="grid gap-2"><Field label="Title" value={item.title} onChange={title => updateExperience(index, { title })} /><Field label="Organization" value={item.organization} onChange={organization => updateExperience(index, { organization })} /><Field label="Period" value={item.period} onChange={period => updateExperience(index, { period })} /><label><span className="label">Description</span><textarea rows={2} value={item.description} onChange={e => updateExperience(index, { description: e.target.value })} className="input" /></label></div></div>)}</div>
          <div className="grid gap-3 md:grid-cols-2"><Field label="Education Degree" value={education.degree} onChange={degree => onChange({ ...value, education: { ...education, degree } })} /><Field label="Education Institution" value={education.institution} onChange={institution => onChange({ ...value, education: { ...education, institution } })} /><Field label="Achievement Title" value={value.achievement?.title || ''} onChange={title => onChange({ ...value, achievement: { ...(value.achievement || { text: '' }), title } })} /><Field label="Achievement Text" value={value.achievement?.text || ''} onChange={text => onChange({ ...value, achievement: { ...(value.achievement || { title: '' }), text } })} /></div>
        </>
      )}
    </div>
  );
};
