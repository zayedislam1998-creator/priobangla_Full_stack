import React, { useState, useEffect } from 'react';
import { GripVertical, Plus, Save, Trash2, Users, X, ChevronDown, ChevronUp, Edit2, Settings, LayoutGrid } from 'lucide-react';
import type { TeamMember, TeamTab, TeamTabGroup } from '../../types';
import { contentService, DEFAULT_TEAM_MOBILE_LAYOUT, normalizeTeamTabsAutoplaySpeed } from '../../services/contentService';
import { formatGadgetInstanceCode } from '../../services/homeGadgetCatalog';
import type { MobileLayoutConfig } from '../../domain/mobileLayout';
import { MobileLayoutControls } from './ui/MobileLayoutControls';

interface Props {
  teams: TeamMember[];
  categories: string[];
  notify: (message: string, type?: 'success' | 'info' | 'error') => void;
  onBack: () => void;
}

export const TeamTabManager: React.FC<Props> = ({ teams, categories, notify, onBack }) => {
  const [groups, setGroups] = useState<TeamTabGroup[]>([]);
  const [saving, setSaving] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [expandedTabs, setExpandedTabs] = useState<Record<string, boolean>>({});
  
  const [isAddingGroup, setIsAddingGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  
  const [isAddingTabToGroup, setIsAddingTabToGroup] = useState<string | null>(null);
  const [newTabName, setNewTabName] = useState('');
  
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editingGroupName, setEditingGroupName] = useState('');
  
  const [editingTabId, setEditingTabId] = useState<{groupId: string, tabId: string} | null>(null);
  const [editingTabName, setEditingTabName] = useState('');
  
  // Layout Configs
  const [teamCardDesign, setTeamCardDesign] = useState<'design1' | 'design2'>('design1');
  const [teamGridColumns, setTeamGridColumns] = useState(4);
  const [teamMobileLayout, setTeamMobileLayout] = useState<MobileLayoutConfig>(DEFAULT_TEAM_MOBILE_LAYOUT);
  const [autoplayConfig, setAutoplayConfig] = useState({ autoplay: false, speed: 6 });

  // Drag state
  const [draggedMemberId, setDraggedMemberId] = useState<{groupId: string, tabId: string, memberId: string} | null>(null);

  useEffect(() => {
    setGroups(contentService.getTeamTabGroups());
    setTeamCardDesign(contentService.getTeamCardDesign());
    setTeamGridColumns(contentService.getTeamGridColumns());
    setTeamMobileLayout(contentService.getTeamMobileLayout());
    setAutoplayConfig(contentService.getTeamTabsAutoplay());
  }, []);

  const saveGroups = async (newGroups: TeamTabGroup[]) => {
    setGroups(newGroups);
    setSaving(true);
    try {
      await contentService.updateTeamTabGroups(newGroups);
      notify('Tab Groups saved.');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Failed to save groups.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const saveAutoplay = async (autoplay: boolean, speed: unknown) => {
    const previousConfig = autoplayConfig;
    const nextConfig = { autoplay: autoplay === true, speed: normalizeTeamTabsAutoplaySpeed(speed) };
    setAutoplayConfig(nextConfig);
    try {
      await contentService.updateTeamTabsAutoplay(nextConfig.autoplay, nextConfig.speed);
      notify(nextConfig.autoplay ? 'Automatic team-tab movement enabled.' : 'Automatic team-tab movement disabled.');
    } catch (error) {
      setAutoplayConfig(previousConfig);
      notify(error instanceof Error ? error.message : 'Could not save the team-tab movement setting.', 'error');
    }
  };

  // Group Methods
  const confirmAddGroup = () => {
    if (!newGroupName.trim()) return;
    const highestCode = groups.reduce((highest, group) => {
      const match = group.instanceCode?.match(/^TEAM-TABS-(\d+)$/i);
      return Math.max(highest, match ? Number(match[1]) : 0);
    }, 0);
    const newGroup: TeamTabGroup = { 
      id: `group_${Date.now()}`, 
      instanceCode: formatGadgetInstanceCode('TEAM-TABS', Math.max(highestCode, groups.length) + 1),
      name: newGroupName.trim(), 
      displayLocation: 'none', 
      tabs: [] 
    };
    saveGroups([...groups, newGroup]);
    setExpandedGroups(prev => ({ ...prev, [newGroup.id]: true }));
    setIsAddingGroup(false);
    setNewGroupName('');
  };

  const deleteGroup = (id: string) => {
    saveGroups(groups.filter(g => g.id !== id));
  };

  const startRenameGroup = (id: string, currentName: string) => {
    setEditingGroupId(id);
    setEditingGroupName(currentName);
  };
  
  const confirmRenameGroup = (id: string) => {
    if (!editingGroupName.trim()) {
      setEditingGroupId(null);
      return;
    }
    saveGroups(groups.map(g => g.id === id ? { ...g, name: editingGroupName.trim() } : g));
    setEditingGroupId(null);
  };
  
  const changeGroupLocation = (id: string, loc: 'home' | 'teams' | 'both' | 'none') => {
    saveGroups(groups.map(g => g.id === id ? { ...g, displayLocation: loc } : g));
  };

  const toggleGroupExpand = (id: string) => {
    setExpandedGroups(prev => ({ ...prev, [id]: !prev[id] }));
  };

  // Tab Methods
  const confirmAddTab = (groupId: string) => {
    if (!newTabName.trim()) return;
    const newTab: TeamTab = { id: `tab_${Date.now()}`, name: newTabName.trim(), memberIds: [] };
    saveGroups(groups.map(g => g.id === groupId ? { ...g, tabs: [...g.tabs, newTab] } : g));
    setExpandedTabs(prev => ({ ...prev, [newTab.id]: true }));
    setIsAddingTabToGroup(null);
    setNewTabName('');
  };

  const deleteTab = (groupId: string, tabId: string) => {
    saveGroups(groups.map(g => g.id === groupId ? { ...g, tabs: g.tabs.filter(t => t.id !== tabId) } : g));
  };

  const startRenameTab = (groupId: string, tabId: string, currentName: string) => {
    setEditingTabId({groupId, tabId});
    setEditingTabName(currentName);
  };

  const confirmRenameTab = (groupId: string, tabId: string) => {
    if (!editingTabName.trim()) {
      setEditingTabId(null);
      return;
    }
    saveGroups(groups.map(g => g.id === groupId ? {
      ...g,
      tabs: g.tabs.map(t => t.id === tabId ? { ...t, name: editingTabName.trim() } : t)
    } : g));
    setEditingTabId(null);
  };

  const toggleTabExpand = (tabId: string) => {
    setExpandedTabs(prev => ({ ...prev, [tabId]: !prev[tabId] }));
  };

  const addCategoryToTab = (groupId: string, tabId: string, category: string) => {
    if (!category) return;
    const categoryMembers = teams.filter(t => t.category === category).map(t => t.id);
    if (!categoryMembers.length) {
      notify('No members found in this category.', 'info');
      return;
    }
    
    saveGroups(groups.map(g => {
      if (g.id !== groupId) return g;
      return {
        ...g,
        tabs: g.tabs.map(t => {
          if (t.id !== tabId) return t;
          const newMemberIds = [...t.memberIds];
          let addedCount = 0;
          categoryMembers.forEach(id => {
            if (!newMemberIds.includes(id)) {
              newMemberIds.push(id);
              addedCount++;
            }
          });
          if (addedCount > 0) notify(`Added ${addedCount} members to the tab.`);
          else notify('All members from this category are already in the tab.', 'info');
          return { ...t, memberIds: newMemberIds };
        })
      };
    }));
  };

  const addMemberToTab = (groupId: string, tabId: string, memberId: string) => {
    if (!memberId) return;
    saveGroups(groups.map(g => {
      if (g.id !== groupId) return g;
      return {
        ...g,
        tabs: g.tabs.map(t => {
          if (t.id !== tabId) return t;
          if (t.memberIds.includes(memberId)) {
            notify('Member already in this tab.', 'error');
            return t;
          }
          return { ...t, memberIds: [...t.memberIds, memberId] };
        })
      };
    }));
  };

  const removeMemberFromTab = (groupId: string, tabId: string, memberId: string) => {
    saveGroups(groups.map(g => {
      if (g.id !== groupId) return g;
      return {
        ...g,
        tabs: g.tabs.map(t => t.id === tabId ? { ...t, memberIds: t.memberIds.filter(id => id !== memberId) } : t)
      };
    }));
  };

  // Drag handlers for Members
  const handleMemberDragStart = (e: React.DragEvent, groupId: string, tabId: string, memberId: string) => {
    e.stopPropagation();
    setDraggedMemberId({ groupId, tabId, memberId });
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleMemberDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleMemberDrop = (e: React.DragEvent, targetGroupId: string, targetTabId: string, targetMemberId: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (!draggedMemberId || draggedMemberId.memberId === targetMemberId) return;
    if (draggedMemberId.tabId !== targetTabId || draggedMemberId.groupId !== targetGroupId) return; // Only reorder within same tab
    
    saveGroups(groups.map(g => {
      if (g.id !== targetGroupId) return g;
      return {
        ...g,
        tabs: g.tabs.map(t => {
          if (t.id !== targetTabId) return t;
          const newMemberIds = [...t.memberIds];
          const draggedIdx = newMemberIds.indexOf(draggedMemberId.memberId);
          const targetIdx = newMemberIds.indexOf(targetMemberId);
          const [movedId] = newMemberIds.splice(draggedIdx, 1);
          newMemberIds.splice(targetIdx, 0, movedId);
          return { ...t, memberIds: newMemberIds };
        })
      };
    }));
    setDraggedMemberId(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black">TEAM-TABS · Team Tabs & Layout</h2>
          <p className="text-sm text-slate-500">Configure global layout, tab groups, assign members, and drag-and-drop to reorder.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={onBack} className="rounded-xl border px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-50">Back to Grid</button>
        </div>
      </div>
      
      {/* Configuration Cards */}
      <div className="grid gap-4 md:grid-cols-2">
        {/* Card Layout Design */}
        <div className="flex flex-col justify-center gap-4 bg-slate-50 p-5 rounded-2xl border border-slate-200/80">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-700">
            <LayoutGrid size={18} className="text-orange-600" />
            Select Card Layout Design:
          </div>
          <div className="flex flex-wrap gap-2">
            <button 
              onClick={async () => {
                await contentService.updateTeamCardDesign('design1');
                setTeamCardDesign('design1');
                notify('Card design set to Classic.');
              }} 
              className={`px-4 py-2 rounded-lg text-xs font-black uppercase tracking-wider transition-all duration-200 ${teamCardDesign === 'design1' ? 'bg-orange-600 text-white shadow-md' : 'bg-white border border-slate-200 text-slate-500 hover:bg-slate-50'}`}
            >
              Design 1 (Classic)
            </button>
            <button 
              onClick={async () => {
                await contentService.updateTeamCardDesign('design2');
                setTeamCardDesign('design2');
                notify('Card design set to Modern Premium.');
              }} 
              className={`px-4 py-2 rounded-lg text-xs font-black uppercase tracking-wider transition-all duration-200 ${teamCardDesign === 'design2' ? 'bg-orange-600 text-white shadow-md' : 'bg-white border border-slate-200 text-slate-500 hover:bg-slate-50'}`}
            >
              Design 2 (Modern Premium)
            </button>
          </div>
        </div>

        {/* Grid Columns Setting */}
        <div className="flex flex-col justify-center gap-4 bg-slate-50 p-5 rounded-2xl border border-slate-200/80">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-700">
            <LayoutGrid size={18} className="text-orange-600" />
            Desktop Grid Columns:
          </div>
          <div className="flex flex-wrap gap-2">
            {[3, 4, 5].map(col => (
              <button 
                key={col}
                onClick={async () => {
                  await contentService.updateTeamGridColumns(col);
                  setTeamGridColumns(col);
                  notify(`Grid set to ${col} columns.`);
                }} 
                className={`px-4 py-2 rounded-lg text-xs font-black uppercase tracking-wider transition-all duration-200 ${teamGridColumns === col ? 'bg-orange-600 text-white shadow-md' : 'bg-white border border-slate-200 text-slate-500 hover:bg-slate-50'}`}
              >
                {col} Columns
              </button>
            ))}
          </div>
        </div>

        {/* Dedicated Mobile Layout Controls */}
        <div className="md:col-span-2">
          <MobileLayoutControls
            value={teamMobileLayout}
            onChange={async (next) => {
              setTeamMobileLayout(next);
              await contentService.updateTeamMobileLayout(next);
              notify('Mobile team layout updated live.');
            }}
            columnOptions={[1, 2]}
            rowOptions={[1, 2, 3, 4, 0]}
            label="Mobile Team Layout (< 768px)"
          />
        </div>

        {/* Autoplay Config */}
        <div className="md:col-span-2 flex flex-wrap items-center gap-4 bg-slate-50 p-5 rounded-2xl border border-slate-200/80">
          <div className="space-y-2">
            <span className="block text-sm font-bold text-slate-700">Enable automatic team-tab movement (off by default)</span>
            <div role="group" aria-label="Team-tab automatic movement" className="inline-grid grid-cols-2 rounded-lg border border-slate-200 bg-white p-1">
              <button type="button" aria-pressed={!autoplayConfig.autoplay} onClick={() => { void saveAutoplay(false, autoplayConfig.speed); }} className={`rounded-md px-4 py-2 text-xs font-black transition ${!autoplayConfig.autoplay ? 'bg-slate-800 text-white' : 'text-slate-500 hover:bg-slate-50'}`}>Auto Off</button>
              <button type="button" aria-pressed={autoplayConfig.autoplay} onClick={() => { void saveAutoplay(true, autoplayConfig.speed); }} className={`rounded-md px-4 py-2 text-xs font-black transition ${autoplayConfig.autoplay ? 'bg-emerald-600 text-white' : 'text-slate-500 hover:bg-slate-50'}`}>Auto On</button>
            </div>
            <p className="text-xs font-normal text-slate-500">Pauses when another section owns the screen, or when a visitor hovers or focuses this section.</p>
          </div>
          {autoplayConfig.autoplay && (
            <div className="flex items-center gap-2 ml-auto">
              <span className="text-sm font-bold text-slate-700">Speed (seconds):</span>
              <input 
                type="number" 
                min={2} 
                max={30}
                value={autoplayConfig.speed} 
                onChange={(e) => { void saveAutoplay(autoplayConfig.autoplay, e.target.value); }}
                className="input h-9 w-20 py-1 text-sm" 
              />
            </div>
          )}
        </div>
      </div>

      {/* Tab Groups Manager */}
      <div className="flex items-center justify-between mt-8 border-b pb-4">
        <h3 className="text-lg font-bold">Tab Groups</h3>
        <button onClick={() => setIsAddingGroup(true)} className="btn-primary py-1.5 px-3 text-sm"><Plus size={15}/> Add New Group</button>
      </div>

      {isAddingGroup && (
        <div className="rounded-2xl border border-orange-200 bg-orange-50 p-4 shadow-sm animate-in fade-in slide-in-from-top-2">
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex-1">
              <label className="label">New Group Name:</label>
              <input 
                autoFocus
                type="text" 
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder="e.g. Tab Groups (Home)"
                className="input w-full" 
                onKeyDown={e => e.key === 'Enter' && confirmAddGroup()}
              />
            </div>
            <div className="flex gap-2">
              <button onClick={() => { setIsAddingGroup(false); setNewGroupName(''); }} className="rounded-xl border px-4 py-2 font-bold text-slate-600 hover:bg-white">Cancel</button>
              <button onClick={confirmAddGroup} className="btn-primary">Add Group</button>
            </div>
          </div>
        </div>
      )}

      <div className="space-y-6">
        {groups.length === 0 && (
          <div className="rounded-2xl border border-dashed p-8 text-center text-slate-500">
            <p>No tab groups configured yet.</p>
          </div>
        )}

        {groups.map((group, groupIndex) => {
          const isGroupExpanded = expandedGroups[group.id] ?? true;

          return (
            <div key={group.id} className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
              {/* Group Header */}
              <div className="flex items-center justify-between bg-slate-50 p-4 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <button onClick={() => toggleGroupExpand(group.id)} className="text-slate-400 hover:text-slate-600 transition-colors">
                    {isGroupExpanded ? <ChevronUp size={20}/> : <ChevronDown size={20}/>}
                  </button>
                  <h4 className="font-black text-lg text-slate-800 flex items-center gap-2">
                    <span className="rounded-md bg-slate-900 px-2 py-1 text-[10px] font-black uppercase tracking-wider text-white">
                      {group.instanceCode || formatGadgetInstanceCode('TEAM-TABS', groupIndex + 1)}
                    </span>
                    {editingGroupId === group.id ? (
                      <input
                        autoFocus
                        type="text"
                        value={editingGroupName}
                        onChange={e => setEditingGroupName(e.target.value)}
                        onBlur={() => confirmRenameGroup(group.id)}
                        onKeyDown={e => e.key === 'Enter' && confirmRenameGroup(group.id)}
                        className="input h-8 text-sm"
                      />
                    ) : (
                      group.name
                    )}
                    <span className="text-xs font-normal text-slate-500 bg-slate-200 px-2 py-0.5 rounded-full">{group.tabs.length} tabs</span>
                  </h4>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-500 uppercase">Show On:</span>
                    <select 
                      value={group.displayLocation}
                      onChange={(e) => changeGroupLocation(group.id, e.target.value as 'home' | 'teams' | 'both' | 'none')}
                      className="input h-9 py-1 px-3 text-sm min-w-[140px] font-bold text-slate-700 bg-white"
                    >
                      <option value="none">Don't Show</option>
                      <option value="both">Both Pages</option>
                      <option value="home">Home Page Only</option>
                      <option value="teams">Teams Page Only</option>
                    </select>
                  </div>
                  <button onClick={() => startRenameGroup(group.id, group.name)} className="text-slate-400 hover:text-blue-600" aria-label="Rename Group"><Edit2 size={16}/></button>
                  <button onClick={() => deleteGroup(group.id)} className="text-slate-400 hover:text-red-600" aria-label="Delete Group"><Trash2 size={16}/></button>
                </div>
              </div>

              {/* Group Content (Tabs) */}
              {isGroupExpanded && (
                <div className="p-4 bg-slate-50/50">
                  <div className="mb-4 flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-600">Tabs inside {group.name}</span>
                    <button onClick={() => setIsAddingTabToGroup(group.id)} className="text-orange-600 font-bold text-sm hover:underline flex items-center gap-1"><Plus size={14}/> Add Tab to Group</button>
                  </div>

                  {isAddingTabToGroup === group.id && (
                    <div className="mb-4 rounded-xl border border-orange-200 bg-orange-50 p-4 shadow-sm animate-in fade-in">
                      <div className="flex flex-wrap items-end gap-3">
                        <div className="flex-1">
                          <label className="label">New Tab Name or select from Categories:</label>
                          <div className="flex flex-wrap items-center gap-2">
                            <input 
                              autoFocus
                              type="text" 
                              value={newTabName}
                              onChange={(e) => setNewTabName(e.target.value)}
                              placeholder="e.g. Management Team"
                              className="input flex-1" 
                              onKeyDown={e => e.key === 'Enter' && confirmAddTab(group.id)}
                            />
                            <span className="text-sm font-bold text-slate-400">OR</span>
                            <select 
                              className="input flex-1"
                              onChange={(e) => { setNewTabName(e.target.value); }}
                              value=""
                            >
                              <option value="" disabled>Select category...</option>
                              {categories.map(c => <option key={c} value={c}>{c}</option>)}
                            </select>
                          </div>
                        </div>
                        <div className="flex gap-2 w-full sm:w-auto">
                          <button onClick={() => { setIsAddingTabToGroup(null); setNewTabName(''); }} className="rounded-xl border px-4 py-2 font-bold text-slate-600 hover:bg-white flex-1 sm:flex-none">Cancel</button>
                          <button onClick={() => confirmAddTab(group.id)} className="btn-primary flex-1 sm:flex-none">Add Tab</button>
                        </div>
                      </div>
                    </div>
                  )}

                  {group.tabs.length === 0 ? (
                    <div className="rounded-xl border border-dashed p-6 text-center text-sm text-slate-500">
                      No tabs in this group.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {group.tabs.map((tab) => {
                        const isExpanded = expandedTabs[tab.id] ?? false;
                        const tabMembers = tab.memberIds.map(id => teams.find(m => m.id === id)).filter(Boolean) as TeamMember[];

                        return (
                          <div key={tab.id} className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
                            {/* Tab Header */}
                            <div className="flex items-center justify-between p-3">
                              <div className="flex items-center gap-3">
                                <button onClick={() => toggleTabExpand(tab.id)} className="grid h-7 w-7 place-items-center rounded-lg hover:bg-slate-100 text-slate-500">
                                  {isExpanded ? <ChevronUp size={16}/> : <ChevronDown size={16}/>}
                                </button>
                                <span className="font-bold text-slate-700">
                                  {editingTabId?.tabId === tab.id ? (
                                    <input
                                      autoFocus
                                      type="text"
                                      value={editingTabName}
                                      onChange={e => setEditingTabName(e.target.value)}
                                      onBlur={() => confirmRenameTab(group.id, tab.id)}
                                      onKeyDown={e => e.key === 'Enter' && confirmRenameTab(group.id, tab.id)}
                                      className="input h-7 text-sm py-1"
                                    />
                                  ) : (
                                    tab.name
                                  )}
                                </span>
                                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-500">
                                  {tab.memberIds.length} members
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <button onClick={() => startRenameTab(group.id, tab.id, tab.name)} className="grid h-7 w-7 place-items-center rounded hover:bg-slate-100 text-slate-400" aria-label="Rename Tab"><Edit2 size={15}/></button>
                                <button onClick={() => deleteTab(group.id, tab.id)} className="grid h-7 w-7 place-items-center rounded hover:bg-red-50 text-slate-400 hover:text-red-600" aria-label="Delete Tab"><Trash2 size={15}/></button>
                              </div>
                            </div>

                            {/* Tab Content */}
                            {isExpanded && (
                              <div className="border-t border-slate-100 bg-slate-50/50 p-4">
                                <div className="mb-4 flex flex-wrap items-end gap-3">
                                  <div className="flex-1">
                                    <label className="mb-1 block text-xs font-bold text-slate-500 uppercase tracking-wider">Add individual member</label>
                                    <select 
                                      className="input w-full text-sm py-1.5 h-9"
                                      onChange={(e) => addMemberToTab(group.id, tab.id, e.target.value)}
                                      value=""
                                    >
                                      <option value="" disabled>Select member to add...</option>
                                      {teams.filter(m => !tab.memberIds.includes(m.id)).map(m => (
                                        <option key={m.id} value={m.id}>{m.name} ({m.role})</option>
                                      ))}
                                    </select>
                                  </div>
                                  <div className="flex-1">
                                    <label className="mb-1 block text-xs font-bold text-slate-500 uppercase tracking-wider">Or add entire category</label>
                                    <select 
                                      className="input w-full text-sm py-1.5 h-9"
                                      onChange={(e) => addCategoryToTab(group.id, tab.id, e.target.value)}
                                      value=""
                                    >
                                      <option value="" disabled>Select category to add all...</option>
                                      {categories.map(c => <option key={c} value={c}>{c}</option>)}
                                    </select>
                                  </div>
                                </div>
                                
                                {tabMembers.length > 0 ? (
                                  <div className="flex flex-col gap-2">
                                    {tabMembers.map(member => (
                                      <div 
                                        key={member.id} 
                                        draggable
                                        onDragStart={(e) => handleMemberDragStart(e, group.id, tab.id, member.id)}
                                        onDragOver={handleMemberDragOver}
                                        onDrop={(e) => handleMemberDrop(e, group.id, tab.id, member.id)}
                                        className="group flex cursor-move items-center justify-between rounded-lg border border-slate-200 bg-white p-2 transition-all hover:border-orange-300 hover:shadow-sm"
                                      >
                                        <div className="flex items-center gap-3">
                                          <div className="text-slate-300 group-hover:text-orange-400"><GripVertical size={16} /></div>
                                          <img src={member.image || `/images/prio-bangla-logo-cutout.png`} alt="" className="h-8 w-8 rounded-full object-cover bg-slate-100" />
                                          <div>
                                            <p className="text-sm font-bold text-slate-800 leading-tight">{member.name}</p>
                                            <p className="text-[10px] font-bold uppercase text-slate-400">{member.role}</p>
                                          </div>
                                        </div>
                                        <button onClick={() => removeMemberFromTab(group.id, tab.id, member.id)} className="grid h-7 w-7 place-items-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors">
                                          <X size={15} />
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <div className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-sm text-slate-500">
                                    No members added to this tab yet.
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
