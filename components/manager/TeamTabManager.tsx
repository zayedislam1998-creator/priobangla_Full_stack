import React, { useState, useEffect } from 'react';
import { GripVertical, Plus, Save, Trash2, Users, X, ChevronDown, ChevronUp, Edit2, Settings, LayoutGrid } from 'lucide-react';
import type { TeamMember, TeamTab, TeamTabGroup } from '../../types';
import { contentService, DEFAULT_TEAM_MOBILE_LAYOUT, normalizeTeamTabsAutoplaySpeed } from '../../services/contentService';
import { formatGadgetInstanceCode } from '../../services/homeGadgetCatalog';
import type { MobileLayoutConfig } from '../../domain/mobileLayout';
import { CompactThemeDropdown } from './ui/CompactThemeDropdown';
import { TEAM_CARD_PRESETS } from './galleryBuilder/ThemePresetPicker';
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

  const moveMemberInTab = (groupId: string, tabId: string, memberId: string, dir: -1 | 1) => {
    saveGroups(groups.map(g => {
      if (g.id !== groupId) return g;
      return {
        ...g,
        tabs: g.tabs.map(t => {
          if (t.id !== tabId) return t;
          const idx = t.memberIds.indexOf(memberId);
          const target = idx + dir;
          if (idx < 0 || target < 0 || target >= t.memberIds.length) return t;
          const next = [...t.memberIds];
          [next[idx], next[target]] = [next[target], next[idx]];
          return { ...t, memberIds: next };
        }),
      };
    }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 pb-2.5">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            Team Tabs &amp; Layout
            <span className="rounded bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white">TEAM-TABS</span>
          </h2>
          <p className="text-xs text-slate-500">Configure layout, tab groups, members, and mobile swipe/grid settings.</p>
        </div>
        <button onClick={onBack} className="h-9 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
          Back to Grid
        </button>
      </div>

      {/* Compact Configuration Bar */}
      <section className="space-y-2.5 rounded-xl border border-slate-200/90 bg-slate-50/60 p-3">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.2fr)_160px_auto_110px] lg:items-end">
          <CompactThemeDropdown
            label="Card Layout Design"
            value={teamCardDesign}
            options={TEAM_CARD_PRESETS}
            onChange={async (next) => {
              const mode = next === 'design2' ? 'design2' : 'design1';
              await contentService.updateTeamCardDesign(mode);
              setTeamCardDesign(mode);
              notify(mode === 'design2' ? 'Card design set to Modern Premium.' : 'Card design set to Classic.');
            }}
          />
          <label className="block min-w-0">
            <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Desktop Columns</span>
            <select
              value={teamGridColumns}
              onChange={async (e) => {
                const col = Number(e.target.value);
                await contentService.updateTeamGridColumns(col);
                setTeamGridColumns(col);
                notify(`Grid set to ${col} columns.`);
              }}
              className="h-9 w-full rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900"
            >
              <option value="3">3 Columns</option>
              <option value="4">4 Columns</option>
              <option value="5">5 Columns</option>
            </select>
          </label>
          <div>
            <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Enable automatic team-tab movement (off by default)</span>
            <div role="group" aria-label="Team-tab automatic movement" className="inline-grid h-9 grid-cols-2 rounded-lg border border-slate-200/90 bg-white p-0.5">
              <button type="button" aria-pressed={!autoplayConfig.autoplay} onClick={() => { void saveAutoplay(false, autoplayConfig.speed); }} className={`rounded-md px-3 text-[11px] font-bold transition ${!autoplayConfig.autoplay ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>Auto Off</button>
              <button type="button" aria-pressed={autoplayConfig.autoplay} onClick={() => { void saveAutoplay(true, autoplayConfig.speed); }} className={`rounded-md px-3 text-[11px] font-bold transition ${autoplayConfig.autoplay ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>Auto On</button>
            </div>
          </div>
          <label className="block min-w-0">
            <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Speed (sec)</span>
            <input
              type="number"
              min={2}
              max={30}
              disabled={!autoplayConfig.autoplay}
              value={autoplayConfig.speed}
              onChange={(e) => { void saveAutoplay(autoplayConfig.autoplay, e.target.value); }}
              className="h-9 w-full rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none disabled:opacity-50 focus:border-slate-900"
            />
          </label>
        </div>

        <MobileLayoutControls
          compact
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
      </section>

      {/* Tab Groups Manager */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
        <h3 className="text-sm font-bold text-slate-900">Tab Groups ({groups.length})</h3>
        <button onClick={() => setIsAddingGroup(true)} className="inline-flex h-8 items-center gap-1 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800"><Plus size={14}/> Add New Group</button>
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
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 bg-slate-50 p-3">
                <div className="flex min-w-0 items-center gap-2">
                  <button onClick={() => toggleGroupExpand(group.id)} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-white">
                    {isGroupExpanded ? <ChevronUp size={18}/> : <ChevronDown size={18}/>}
                  </button>
                  <h4 className="flex flex-wrap items-center gap-2 text-sm font-bold text-slate-900 sm:text-base">
                    <span className="rounded bg-slate-900 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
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
                        className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold"
                      />
                    ) : (
                      <span>{group.name}</span>
                    )}
                    <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600">{group.tabs.length} tabs</span>
                  </h4>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Group display page"
                    value={group.displayLocation}
                    onChange={(e) => changeGroupLocation(group.id, e.target.value as 'home' | 'teams' | 'both' | 'none')}
                    className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700"
                  >
                    <option value="none">Don't Show</option>
                    <option value="both">Both Pages</option>
                    <option value="home">Home Page Only</option>
                    <option value="teams">Teams Page Only</option>
                  </select>
                  <button onClick={() => startRenameGroup(group.id, group.name)} className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-900" aria-label="Rename Group"><Edit2 size={14}/></button>
                  <button onClick={() => deleteGroup(group.id)} className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 bg-white text-rose-500 hover:bg-rose-50" aria-label="Delete Group"><Trash2 size={14}/></button>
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
                                    {tabMembers.map((member, memberIdx) => (
                                      <div
                                        key={member.id}
                                        draggable
                                        onDragStart={(e) => handleMemberDragStart(e, group.id, tab.id, member.id)}
                                        onDragOver={handleMemberDragOver}
                                        onDrop={(e) => handleMemberDrop(e, group.id, tab.id, member.id)}
                                        className="group flex cursor-move items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-2 transition hover:border-slate-300"
                                      >
                                        <div className="flex min-w-0 items-center gap-2.5">
                                          <div className="hidden text-slate-300 group-hover:text-slate-500 sm:block"><GripVertical size={16} /></div>
                                          <img src={member.image || `/images/prio-bangla-logo-cutout.png`} alt="" className="h-8 w-8 shrink-0 rounded-full bg-slate-100 object-cover" />
                                          <div className="min-w-0">
                                            <p className="truncate text-xs font-bold text-slate-800 sm:text-sm">{member.name}</p>
                                            <p className="truncate text-[10.5px] font-medium text-slate-500">{member.role}</p>
                                          </div>
                                        </div>
                                        <div className="flex shrink-0 items-center gap-1">
                                          <button type="button" disabled={memberIdx === 0} onClick={() => moveMemberInTab(group.id, tab.id, member.id, -1)} className="grid h-7 w-7 place-items-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-30" aria-label="Move member up">
                                            <ChevronUp size={14} />
                                          </button>
                                          <button type="button" disabled={memberIdx === tabMembers.length - 1} onClick={() => moveMemberInTab(group.id, tab.id, member.id, 1)} className="grid h-7 w-7 place-items-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-30" aria-label="Move member down">
                                            <ChevronDown size={14} />
                                          </button>
                                          <button type="button" onClick={() => removeMemberFromTab(group.id, tab.id, member.id)} className="grid h-7 w-7 place-items-center rounded-md text-rose-500 transition hover:bg-rose-50" aria-label="Remove member">
                                            <X size={15} />
                                          </button>
                                        </div>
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
