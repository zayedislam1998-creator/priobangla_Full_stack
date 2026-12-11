import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { LayoutTemplate, Plus, Sparkles } from 'lucide-react';
import {
  pageSectionService,
  type PageSection,
  type SectionInput,
} from '../../services/pageSectionService';
import {
  normalizeSectionLayout,
  normalizeSectionSeparator,
  sectionService,
} from '../../services/sectionService';
import {
  getHomeGadget,
  formatGadgetInstanceCode,
  getDisplayInstanceCode,
  HOME_GADGET_CATALOG,
} from '../../services/homeGadgetCatalog';
import {
  Page,
  type SectionSeparator, type TeamTabGroup,
} from '../../types';
import { galleryRepository } from '../../services/galleryRepository';
import { contentService } from '../../services/contentService';
import type { GalleryDisplayRecord } from '../../domain/media';
import { postGadgetChangeEvent, postGadgetEngine } from '../../services/postGadgetEngine';
import type { PostGadgetConfig } from '../../domain/postGadgets';
import { projectGadgetChangeEvent, projectGadgetService } from '../../services/projectGadgetService';
import type { ProjectGadgetConfig } from '../../domain/projectGadgets';
import { contentGadgetChangeEvent, contentGadgetService } from '../../services/contentGadgetService';
import {
  createContentGadgetConfig,
  LEGACY_PAGE_SEEDS,
  type ContentGadgetConfig,
} from '../../domain/contentGadgets';
import { AfterSectionControl } from './pageSections/AfterSectionControl';
import { buildHomeStructure, type GadgetInstanceOption, type HomeGadgetHealth, type HomeStructureItem } from './pageSections/homeStructure';
import { PAGE_CATEGORIES, PAGE_KIND_LABELS, PAGE_LABELS, PAGE_ROLE_HINTS, PAGE_VALUE_TO_PAGE, type PageCategoryId } from './pageSections/pageSectionConstants';
import { PageGadgetCard } from './pageSections/PageGadgetCard';

// ─────────────────────────────────────────────
// Main Manager
// ─────────────────────────────────────────────

interface Props {
  notify?: (message: string, type?: 'success' | 'info' | 'error') => void;
}

export const PageSectionManager: React.FC<Props> = ({ notify }) => {
  const send = notify ?? ((m: string) => console.log(m));

  const [sections, setSections] = useState<PageSection[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<PageSection | null>(null);
  const [busy, setBusy] = useState(false);
  const [pageCategory, setPageCategory] = useState<PageCategoryId>('visual');
  const [filterPage, setFilterPage] = useState<string>('home');
  const [error, setError] = useState<string | null>(null);
  const [pageStructure, setPageStructure] = useState<HomeStructureItem[]>(() => (
    buildHomeStructure(sectionService.getPageBuilderSections(Page.HOME))
  ));
  const [expandedSlotId, setExpandedSlotId] = useState<string | null>(null);
  const [expandedSubSectionId, setExpandedSubSectionId] = useState<string | null>(null);
  const [gadgetDisplays, setGadgetDisplays] = useState<GalleryDisplayRecord[] | null>(null);
  const [teamGadgetGroups, setTeamGadgetGroups] = useState<TeamTabGroup[] | null>(null);
  const [postGadgetInstances, setPostGadgetInstances] = useState<PostGadgetConfig[] | null>(null);
  const [projectGadgetInstances, setProjectGadgetInstances] = useState<ProjectGadgetConfig[] | null>(null);
  const [contentGadgetInstances, setContentGadgetInstances] = useState<ContentGadgetConfig[] | null>(null);
  const [importingLegacy, setImportingLegacy] = useState(false);
  const activePageCategory = PAGE_CATEGORIES.find(category => category.id === pageCategory) ?? PAGE_CATEGORIES[0];
  const activePageId = PAGE_VALUE_TO_PAGE[filterPage] ?? Page.HOME;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const all = await pageSectionService.listAll();
      setSections(all);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to load sections';
      setError(msg);
      send(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    const refresh = () => {
      if (!mounted) return;
      setPageStructure(buildHomeStructure(sectionService.getPageBuilderSections(activePageId)));
    };
    sectionService.initialize().then(() => {
      refresh();
    }).catch(() => undefined);
    const unsubscribe = sectionService.subscribe(refresh);
    return () => { mounted = false; unsubscribe(); };
  }, [activePageId]);

  useEffect(() => {
    const refreshProjectGadgets = () => {
      projectGadgetService.list().then(setProjectGadgetInstances).catch(() => setProjectGadgetInstances([]));
    };
    void refreshProjectGadgets();
    window.addEventListener(projectGadgetChangeEvent, refreshProjectGadgets);
    return () => window.removeEventListener(projectGadgetChangeEvent, refreshProjectGadgets);
  }, []);

  useEffect(() => {
    const refreshPostGadgets = () => {
      postGadgetEngine.list().then(setPostGadgetInstances).catch(() => setPostGadgetInstances([]));
    };
    refreshPostGadgets();
    window.addEventListener(postGadgetChangeEvent, refreshPostGadgets);
    return () => window.removeEventListener(postGadgetChangeEvent, refreshPostGadgets);
  }, []);

  useEffect(() => {
    const refreshContentGadgets = () => {
      contentGadgetService.list().then(setContentGadgetInstances).catch(() => setContentGadgetInstances([]));
    };
    void refreshContentGadgets();
    window.addEventListener(contentGadgetChangeEvent, refreshContentGadgets);
    return () => window.removeEventListener(contentGadgetChangeEvent, refreshContentGadgets);
  }, []);

  useEffect(() => {
    const refreshTeamHealth = () => {
      setTeamGadgetGroups(contentService.getTeamTabGroups());
    };

    contentService.initialize().then(refreshTeamHealth).catch(() => setTeamGadgetGroups([]));
    const unsubscribeContent = contentService.subscribe(refreshTeamHealth);
    const unsubscribeDisplays = galleryRepository.subscribeDisplays(
      displays => setGadgetDisplays(displays),
      () => setGadgetDisplays([]),
    );

    return () => {
      unsubscribeContent();
      unsubscribeDisplays();
    };
  }, []);

  const getHomeGadgetInstances = (slot: HomeStructureItem): GadgetInstanceOption[] => {
    const gadget = getHomeGadget(slot.gadgetId);
    if (!gadget) return [];
    if (gadget.displayKind) {
      const displays = gadgetDisplays ?? [];
      return displays
        .filter(display => display.kind === gadget.displayKind)
        .sort((a, b) => getDisplayInstanceCode(a, displays).localeCompare(getDisplayInstanceCode(b, displays)))
        .map(display => ({
          id: display.id,
          code: getDisplayInstanceCode(display, displays),
          name: display.name,
          status: display.status,
        }));
    }
    if (gadget.id === 'our-team') {
      const groups = [...(teamGadgetGroups ?? [])].sort((a, b) => a.id.localeCompare(b.id));
      return groups.map((group, index) => ({
        id: group.id,
        code: group.instanceCode || formatGadgetInstanceCode(gadget.codePrefix, index + 1),
        name: group.name,
        status: group.displayLocation === 'none' ? 'inactive' : 'active',
      }));
    }
    if (gadget.id === 'post-grid') {
      return [...(postGadgetInstances ?? [])]
        .sort((a, b) => a.instanceCode.localeCompare(b.instanceCode))
        .map(item => ({ id: item.id, code: item.instanceCode, name: item.name, status: item.status }));
    }
    if (gadget.id === 'action-project') {
      return [...(projectGadgetInstances ?? [])]
        .sort((a, b) => a.instanceCode.localeCompare(b.instanceCode))
        .map(item => ({ id: item.id, code: item.instanceCode, name: item.name, status: item.status }));
    }
    if (gadget.id === 'text-content' || gadget.id === 'page-banner') {
      const targetKind = gadget.id === 'page-banner' ? 'page-banner' : 'text-section';
      return [...(contentGadgetInstances ?? [])]
        .filter(item => item.kind === targetKind)
        .sort((a, b) => a.instanceCode.localeCompare(b.instanceCode))
        .map(item => ({ id: item.id, code: item.instanceCode, name: item.name, status: item.status }));
    }
    return [];
  };

  const getHomeGadgetHealth = (slot: HomeStructureItem): HomeGadgetHealth => {
    const gadget = getHomeGadget(slot.gadgetId);
    if (gadget?.displayKind) {
      if (!gadgetDisplays) return { state: 'checking', label: 'Checking' };
      const display = slot.gadgetInstanceId
        ? gadgetDisplays.find(item => item.id === slot.gadgetInstanceId && item.kind === gadget.displayKind)
        : gadgetDisplays.find(item => item.placement === slot.placement && item.kind === gadget.displayKind && item.status === 'active');
      if (!display) return { state: 'missing', label: 'No instance' };
      return display.status === 'active'
        ? { state: 'ready', label: 'Published' }
        : { state: 'missing', label: 'Draft' };
    }
    if (slot.gadgetId === 'our-team') {
      if (teamGadgetGroups === null) return { state: 'checking', label: 'Checking' };
      const groups = slot.gadgetInstanceId
        ? teamGadgetGroups.filter(group => group.id === slot.gadgetInstanceId)
        : teamGadgetGroups.filter(group => group.displayLocation === 'home' || group.displayLocation === 'both');
      return groups.some(group => group.tabs.some(tab => tab.memberIds.length > 0))
        ? { state: 'ready', label: 'Configured' }
        : { state: 'missing', label: 'Needs team tabs' };
    }
    if (slot.gadgetId === 'post-grid') {
      if (postGadgetInstances === null) return { state: 'checking', label: 'Checking' };
      const instance = slot.gadgetInstanceId
        ? postGadgetInstances.find(item => item.id === slot.gadgetInstanceId)
        : postGadgetInstances.find(item => item.status === 'active');
      if (!instance) return { state: 'missing', label: 'No instance' };
      return instance.status === 'active'
        ? { state: 'ready', label: 'Session ready' }
        : { state: 'missing', label: 'Inactive' };
    }
    if (slot.gadgetId === 'action-project') {
      if (projectGadgetInstances === null) return { state: 'checking', label: 'Checking' };
      const instance = slot.gadgetInstanceId
        ? projectGadgetInstances.find(item => item.id === slot.gadgetInstanceId)
        : projectGadgetInstances.find(item => item.status === 'active');
      if (!instance) return { state: 'missing', label: 'No instance' };
      return instance.status === 'active'
        ? { state: 'ready', label: 'Published' }
        : { state: 'missing', label: 'Inactive' };
    }
    if (slot.gadgetId === 'text-content' || slot.gadgetId === 'page-banner') {
      if (contentGadgetInstances === null) return { state: 'checking', label: 'Checking' };
      const targetKind = slot.gadgetId === 'page-banner' ? 'page-banner' : 'text-section';
      const instance = slot.gadgetInstanceId
        ? contentGadgetInstances.find(item => item.id === slot.gadgetInstanceId && item.kind === targetKind)
        : contentGadgetInstances.find(item => item.kind === targetKind && item.status === 'active');
      if (!instance) return { state: 'missing', label: 'No instance' };
      return instance.status === 'active'
        ? { state: 'ready', label: 'Published' }
        : { state: 'missing', label: 'Inactive' };
    }
    return { state: 'ready', label: 'Built-in' };
  };

  const createPageSectionIdentity = () => {
    const token = crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase();
    const pageToken = filterPage.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'page';
    return {
      id: `${pageToken}-section-${token.toLowerCase()}`,
      sectionCode: `${pageToken.toUpperCase()}-SECTION-${token}`,
    };
  };

  const handleAddPageSection = (afterSectionId?: string) => {
    const identity = createPageSectionIdentity();
    const gadget = HOME_GADGET_CATALOG[0];
    const pageConfig = sectionService.getPageConfig(activePageId);
    const order = (pageConfig?.sections.reduce((highest, section) => Math.max(highest, section.order), 0) ?? 0) + 1;
    const sectionNumber = afterSectionId
      ? pageStructure.findIndex(section => section.id === afterSectionId) + 2
      : pageStructure.length + 1;
    sectionService.addSection(activePageId, {
      ...identity,
      pageId: activePageId,
      sectionType: gadget.sectionType,
      title: `Section ${sectionNumber}`,
      order,
      visible: false,
      height: 'auto',
      maxWidth: 'full',
      padding: 'none',
      backgroundColor: 'white',
      componentName: gadget.componentName,
      contentKeys: [],
      gadgetId: gadget.id,
      builderManaged: true,
      builderDraft: true,
      layout: normalizeSectionLayout(),
      separator: normalizeSectionSeparator(),
      subSections: [],
    });
    if (afterSectionId) {
      const nextIds = pageStructure.map(section => section.id);
      const afterIndex = nextIds.indexOf(afterSectionId);
      nextIds.splice(afterIndex >= 0 ? afterIndex + 1 : nextIds.length, 0, identity.id);
      sectionService.reorderPageBuilderSections(activePageId, nextIds);
    }
    setExpandedSlotId(identity.id);
    send(`Section ${sectionNumber} added.`, 'success');
  };

  const handleImportLegacyContent = async () => {
    const seed = LEGACY_PAGE_SEEDS[filterPage];
    if (!seed || importingLegacy) return;
    setImportingLegacy(true);
    try {
      const existing = await contentGadgetService.list();
      const bannerSeq = existing.filter(item => item.kind === 'page-banner').length + 1;
      const textSeq = existing.filter(item => item.kind === 'text-section').length + 1;
      const pageLabel = PAGE_LABELS[filterPage] ?? filterPage;

      const bannerGadget = createContentGadgetConfig('page-banner', bannerSeq, {
        name: `${pageLabel} · Banner`,
        theme: 'dark',
        align: 'center',
        eyebrow: seed.banner.eyebrow || '',
        title: seed.banner.title,
        subtitle: seed.banner.subtitle,
      });
      const textGadget = createContentGadgetConfig('text-section', textSeq, {
        name: `${pageLabel} · Content`,
        theme: 'white',
        align: 'center',
        eyebrow: seed.content.eyebrow || '',
        title: seed.content.title,
        subtitle: seed.content.subtitle || '',
        body: seed.content.body || '',
        columns: seed.content.columns,
        cards: seed.content.cards.map((card, idx) => ({
          id: `${filterPage}-card-${idx + 1}`,
          badge: card.badge || '',
          title: card.title,
          text: card.text,
          ctaLabel: '',
          ctaLink: '',
        })),
      });

      await contentGadgetService.save(bannerGadget);
      await contentGadgetService.save(textGadget);

      const pageConfig = sectionService.getPageConfig(activePageId);
      const baseOrder = (pageConfig?.sections.reduce((highest, section) => Math.max(highest, section.order), 0) ?? 0);
      const bannerIdentity = createPageSectionIdentity();
      const textIdentity = createPageSectionIdentity();
      const isVisualCategory = activePageCategory.id === 'visual';

      await sectionService.addSectionsAndConfigure(
        activePageId,
        [
          {
            ...bannerIdentity,
            pageId: activePageId,
            sectionType: 'page-banner',
            title: `Section ${pageStructure.length + 1}`,
            order: baseOrder + 1,
            visible: true,
            height: 'auto',
            maxWidth: 'full',
            padding: 'none',
            backgroundColor: 'white',
            gadgetId: 'page-banner',
            gadgetInstanceId: bannerGadget.id,
            componentName: 'HomePageBanner',
            contentKeys: [],
            layout: normalizeSectionLayout({ mode: 'gadget-full-width', gapAfter: 0 }),
            builderManaged: true,
            builderDraft: false,
          },
          {
            ...textIdentity,
            pageId: activePageId,
            sectionType: 'text-content',
            title: `Section ${pageStructure.length + 2}`,
            order: baseOrder + 2,
            visible: true,
            height: 'auto',
            maxWidth: 'full',
            padding: 'none',
            backgroundColor: 'white',
            gadgetId: 'text-content',
            gadgetInstanceId: textGadget.id,
            componentName: 'HomeTextSection',
            contentKeys: [],
            layout: normalizeSectionLayout({ mode: 'gadget-full-width', gapAfter: 0 }),
            builderManaged: true,
            builderDraft: false,
          },
        ],
        isVisualCategory ? true : undefined,
      );

      setPageStructure(buildHomeStructure(sectionService.getPageBuilderSections(activePageId)));
      send(`Imported ${pageLabel} into live Page Banner & Text Content gadgets.`, 'success');
    } catch (err) {
      send(err instanceof Error ? err.message : 'Could not import legacy content.', 'error');
    } finally {
      setImportingLegacy(false);
    }
  };

  const handleDuplicatePageSection = (id: string) => {
    const source = sectionService.getPageConfig(activePageId)?.sections.find(section => section.id === id);
    if (!source) return;
    const identity = createPageSectionIdentity();
    const pageConfig = sectionService.getPageConfig(activePageId);
    const order = (pageConfig?.sections.reduce((highest, section) => Math.max(highest, section.order), 0) ?? 0) + 1;
    sectionService.addSection(activePageId, {
      ...source,
      ...identity,
      title: `${source.title} Copy`,
      order,
      builderManaged: true,
      builderDraft: true,
      visible: false,
    });
    setExpandedSlotId(identity.id);
    send('Gadget section duplicated.', 'success');
  };

  const handlePageMove = (id: string, direction: -1 | 1) => {
    const index = pageStructure.findIndex(section => section.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= pageStructure.length) return;
    const next = [...pageStructure];
    [next[index], next[target]] = [next[target], next[index]];
    sectionService.reorderPageBuilderSections(activePageId, next.map(section => section.id));
    send('Gadget order updated.', 'success');
  };

  const handleCommitPageSection = async (draft: HomeStructureItem): Promise<HomeStructureItem | null> => {
    const gadget = getHomeGadget(draft.gadgetId);
    if (!gadget) {
      send('Select a valid gadget before saving.', 'error');
      return null;
    }
    const wasDraft = draft.builderDraft;
    const layout = normalizeSectionLayout({ ...draft.layout, gapAfter: 0 });
    try {
      const savedSection = await sectionService.updateSectionAndWait(activePageId, draft.id, {
        visible: draft.visible,
        height: draft.height,
        maxWidth: layout.mode === 'gadget-full-width' ? 'full' : draft.maxWidth,
        padding: 'none',
        backgroundColor: draft.backgroundColor,
        gadgetId: gadget.id,
        gadgetInstanceId: draft.gadgetInstanceId || undefined,
        componentName: gadget.componentName,
        sectionType: gadget.sectionType,
        layout,
        builderManaged: true,
        builderDraft: false,
      });
      if (!savedSection) {
        send('Section could not be found. Reload and try again.', 'error');
        return null;
      }
      const nextStructure = buildHomeStructure(sectionService.getPageBuilderSections(activePageId));
      setPageStructure(nextStructure);
      const saved = nextStructure.find(section => section.id === draft.id) ?? null;
      send(wasDraft ? 'Section saved.' : 'Section updated.', 'success');
      return saved;
    } catch (error) {
      console.error('Section save failed:', error);
      send('Section was not saved. Please try again.', 'error');
      return null;
    }
  };

  const handleAddPageSubSection = (sectionId: string) => {
    const current = sectionService.getPageConfig(activePageId)?.sections.find(section => section.id === sectionId);
    if (!current) return;
    const existing = Array.isArray(current.subSections)
      ? current.subSections.map(normalizeSectionSeparator)
      : current.separator?.enabled ? [normalizeSectionSeparator(current.separator)] : [];
    const token = crypto.randomUUID().replace(/-/g, '').slice(0, 6).toLowerCase();
    const created = normalizeSectionSeparator({ id: `subsection-${token}` });
    const subSections = [...existing, created];
    sectionService.updateSection(activePageId, sectionId, {
      subSections,
      separator: subSections[0],
      layout: normalizeSectionLayout({ ...current.layout, gapAfter: 0 }),
    });
    setExpandedSubSectionId(`${sectionId}:${created.id}`);
    send('Sub-section added.', 'success');
  };

  const handlePageSubSectionUpdate = (sectionId: string, subSectionId: string, updates: Partial<SectionSeparator>) => {
    const current = sectionService.getPageConfig(activePageId)?.sections.find(section => section.id === sectionId);
    if (!current) return;
    const existing = Array.isArray(current.subSections)
      ? current.subSections.map(normalizeSectionSeparator)
      : current.separator?.enabled ? [normalizeSectionSeparator(current.separator)] : [];
    const subSections = existing.map(item => (
      item.id === subSectionId ? normalizeSectionSeparator({ ...item, ...updates, id: item.id }) : item
    ));
    sectionService.updateSection(activePageId, sectionId, {
      subSections,
      separator: subSections[0] ?? normalizeSectionSeparator(),
      layout: normalizeSectionLayout({ ...current.layout, gapAfter: 0 }),
    });
    send('Sub-section updated.', 'success');
  };

  const handleRemovePageSubSection = (sectionId: string, subSectionId: string) => {
    const current = sectionService.getPageConfig(activePageId)?.sections.find(section => section.id === sectionId);
    if (!current) return;
    const subSections = (current.subSections ?? [])
      .map(normalizeSectionSeparator)
      .filter(item => item.id !== subSectionId);
    sectionService.updateSection(activePageId, sectionId, {
      subSections,
      separator: subSections[0] ?? normalizeSectionSeparator(),
    });
    setExpandedSubSectionId(null);
    send('Sub-section removed.', 'info');
  };

  const handleSave = async (input: SectionInput) => {
    setBusy(true);
    try {
      await Promise.race([
        pageSectionService.save(input),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error('Save timed out')), 12000)),
      ]);
      send(input.id ? 'Section updated.' : 'Section created.', 'success');
      setShowForm(false);
      setEditing(null);
      await load();
    } catch (e) {
      const code = (e as { code?: string }).code ?? '';
      const base = e instanceof Error ? e.message : 'Unknown error';
      const msg = code.includes('permission-denied')
        ? 'Permission denied — check your account role (editor or above required).'
        : base;
      send(`Section was not saved: ${msg}`, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string, _title: string) => {
    try {
      await pageSectionService.remove(id);
      send('Section deleted.', 'info');
      await load();
    } catch (e) {
      send('Delete failed — check your permissions.', 'error');
    }
  };

  const handleDuplicate = async (sec: PageSection) => {
    const input: SectionInput = {
      ...sec,
      id: undefined,
      title: `${sec.title} (Copy)`,
      status: 'draft',
      order: sec.order + 1,
    };
    await handleSave(input);
  };

  const handleMove = async (id: string, direction: -1 | 1) => {
    const idx = sections.findIndex(s => s.id === id);
    if (idx < 0) return;
    const next = [...sections];
    const target = idx + direction;
    if (target < 0 || target >= next.length) return;
    [next[idx].order, next[target].order] = [next[target].order, next[idx].order];
    // Save both
    await Promise.all([
      pageSectionService.save({ ...next[idx] }),
      pageSectionService.save({ ...next[target] }),
    ]).catch(() => send('Reorder failed', 'error'));
    await load();
  };

  // ── Filtered / sorted view ──
  const displayed = useMemo(() => {
    const filtered = sections.filter(s => s.page === filterPage);
    return [...filtered].sort((a, b) => a.order - b.order);
  }, [sections, filterPage]);

  // ── Group by page for overview ──
  const grouped = useMemo(() => {
    const map: Record<string, PageSection[]> = {};
    for (const s of displayed) {
      (map[s.page] ??= []).push(s);
    }
    return map;
  }, [displayed]);

  const openNew = () => { setEditing(null); setShowForm(true); };
  const openEdit = (sec: PageSection) => { setEditing(sec); setShowForm(true); };
  const closeForm = () => { setShowForm(false); setEditing(null); };

  return (
    <div className="space-y-1">
      {/* ── Compact category and page selector ── */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-white p-1.5 shadow-sm">
        <select
          aria-label="Page category"
          value={pageCategory}
          onChange={event => {
            const category = PAGE_CATEGORIES.find(item => item.id === event.target.value) ?? PAGE_CATEGORIES[0];
            setPageCategory(category.id);
            setFilterPage(category.pages[0]);
            setExpandedSlotId(null);
            setExpandedSubSectionId(null);
          }}
          className="h-7 w-36 rounded-md border border-slate-200 bg-slate-50 px-2 text-[10px] font-black text-slate-800 outline-none focus:border-orange-400 sm:w-40"
        >
          {PAGE_CATEGORIES.map(category => <option key={category.id} value={category.id}>{category.label} ({category.pages.length})</option>)}
        </select>
        <select
          aria-label="Page"
          value={filterPage}
          onChange={event => {
            setFilterPage(event.target.value);
            setExpandedSlotId(null);
            setExpandedSubSectionId(null);
          }}
          className="h-7 min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-2 text-[10px] font-bold text-slate-700 outline-none focus:border-orange-400 sm:max-w-xs"
        >
          {activePageCategory.pages.map(page => {
            const pageId = PAGE_VALUE_TO_PAGE[page];
            const count = pageId ? sectionService.getPageBuilderSections(pageId).length : 0;
            return (
              <option key={page} value={page}>
                {PAGE_LABELS[page] ?? page} ({PAGE_KIND_LABELS[page] ?? 'Page'}) · {count}
              </option>
            );
          })}
        </select>
        <button
          onClick={() => handleAddPageSection()}
          className="ml-auto flex h-7 shrink-0 items-center gap-1 rounded-md bg-orange-600 px-2.5 text-[10px] font-black text-white transition hover:bg-orange-700"
        >
          <Plus size={13} />
          Add section
        </button>
      </div>

      {/* ── Page Type & Live Status Banner ── */}
      {(() => {
        const hint = PAGE_ROLE_HINTS[activePageCategory.id];
        const activeConfig = sectionService.getPageConfig(activePageId);
        const replaceLegacy = Boolean(activeConfig?.replaceLegacyBody);
        const legacyCount = activePageId !== Page.HOME
          ? (activeConfig?.sections.filter(s => !s.builderManaged).length ?? 0)
          : 0;
        const hasLegacySeed = Boolean(LEGACY_PAGE_SEEDS[filterPage]);
        const isHome = activePageId === Page.HOME;
        return (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200/80 bg-slate-50/80 px-2.5 py-1.5 text-[10px] text-slate-600">
            <span className={`rounded border px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide ${hint.tone}`}>
              {isHome || replaceLegacy ? 'Full CMS Page' : hint.badge}
            </span>
            <span className="min-w-0 flex-1 leading-snug">
              {isHome
                ? `All ${pageStructure.length} sections on Home Page are live-controlled here (changes sync instantly across all open tabs).`
                : replaceLegacy
                  ? `Full CMS Mode active — this page renders 100% from its ${pageStructure.length} CMS gadget sections below.`
                  : activePageCategory.description}
              {!isHome && !replaceLegacy && legacyCount > 0 && (
                <span className="ml-1.5 font-bold text-amber-700">
                  · {legacyCount} built-in legacy block{legacyCount === 1 ? '' : 's'} currently active on this route.
                </span>
              )}
            </span>
            {!isHome && hasLegacySeed && pageStructure.length === 0 && (
              <button
                type="button"
                disabled={importingLegacy}
                onClick={() => void handleImportLegacyContent()}
                className="inline-flex h-6 shrink-0 items-center gap-1 rounded-md bg-slate-900 px-2 text-[9px] font-black text-white transition hover:bg-orange-600 disabled:opacity-50"
              >
                <Sparkles size={10} />
                {importingLegacy ? 'Importing…' : 'Import Legacy → CMS Gadgets'}
              </button>
            )}
            {!isHome && activePageCategory.id === 'visual' && pageStructure.length > 0 && (
              <label className="inline-flex h-6 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 text-[9px] font-black text-slate-700">
                <input
                  type="checkbox"
                  checked={replaceLegacy}
                  onChange={async event => {
                    await sectionService.setPageReplaceLegacyBody(activePageId, event.target.checked);
                    send(event.target.checked ? 'Switched to Full CMS Mode (replaces legacy body).' : 'Restored built-in page body alongside CMS sections.', 'info');
                  }}
                  className="h-3 w-3 accent-orange-600"
                />
                Full CMS Mode
              </label>
            )}
          </div>
        );
      })()}

      <section className="rounded-lg border border-orange-100 bg-orange-50/20 p-1">
        {pageStructure.length === 0 ? (
          <div className="flex h-9 items-center gap-2 px-2 text-[10px] font-bold text-slate-400">
            <LayoutTemplate size={14} className="text-orange-300" />
            Blank page · add the first section
          </div>
        ) : pageStructure.map((item, index) => (
          <React.Fragment key={item.id}>
            <PageGadgetCard
              slot={item}
              sectionNumber={index + 1}
              showPlacementControl={activePageId !== Page.HOME}
              expanded={expandedSlotId === item.id}
              onToggle={() => setExpandedSlotId(current => current === item.id ? null : item.id)}
              getInstances={getHomeGadgetInstances}
              getHealth={getHomeGadgetHealth}
              onCommit={handleCommitPageSection}
              onMoveUp={index > 0 ? () => handlePageMove(item.id, -1) : undefined}
              onMoveDown={index < pageStructure.length - 1 ? () => handlePageMove(item.id, 1) : undefined}
              onDuplicate={() => handleDuplicatePageSection(item.id)}
            />
            {item.subSections.map((subSection, subSectionIndex) => {
              const controlId = `${item.id}:${subSection.id}`;
              return (
                <AfterSectionControl
                  key={subSection.id}
                  sectionTitle={`Section ${index + 1}`}
                  subSectionNumber={subSectionIndex + 1}
                  separator={subSection}
                  expanded={expandedSubSectionId === controlId}
                  onToggle={() => setExpandedSubSectionId(current => current === controlId ? null : controlId)}
                  onUpdate={updates => handlePageSubSectionUpdate(item.id, subSection.id, updates)}
                  onRemove={() => handleRemovePageSubSection(item.id, subSection.id)}
                />
              );
            })}
            <div className="flex h-5 items-center gap-1">
              <span className="h-px flex-1 bg-slate-200" />
              <button type="button" onClick={() => handleAddPageSubSection(item.id)} className="h-5 rounded-full border border-slate-200 bg-white px-2 text-[7px] font-black uppercase text-slate-500 hover:border-orange-200 hover:text-orange-600">
                + Add sub-section
              </button>
              <button type="button" onClick={() => handleAddPageSection(item.id)} className="h-5 rounded-full border border-orange-200 bg-orange-50 px-2 text-[7px] font-black uppercase text-orange-700 hover:bg-orange-100">
                + Add section
              </button>
              <span className="h-px flex-1 bg-slate-200" />
            </div>
          </React.Fragment>
        ))}
      </section>
    </div>
  );
};
