import React from 'react';
import { Check, ChevronDown, ChevronUp, Copy, Edit3, Trash2 } from 'lucide-react';
import { SECTION_TYPE_META, type PageSection, type SectionType } from '../../../services/pageSectionService';
import { PAGE_LABELS, TYPE_ICONS } from './pageSectionConstants';

// ─────────────────────────────────────────────
// Sub-components
// ─────────────────────────────────────────────

const Badge: React.FC<{ active: boolean }> = ({ active }) => (
  <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase tracking-widest ${
    active ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' : 'bg-slate-100 text-slate-400'
  }`}>
    {active ? <Check size={9} /> : null}{active ? 'Active' : 'Draft'}
  </span>
);

const TypeTag: React.FC<{ type: SectionType }> = ({ type }) => (
  <span className="inline-flex items-center gap-1.5 rounded-lg bg-orange-50 px-2.5 py-1 text-xs font-bold text-orange-700 ring-1 ring-orange-100">
    {TYPE_ICONS[type]}
    {SECTION_TYPE_META[type].label}
  </span>
);

// ─────────────────────────────────────────────
// Section Card (list item)
// ─────────────────────────────────────────────

export const SectionCard: React.FC<{
  section: PageSection;
  onEdit: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
}> = ({ section, onEdit, onDelete, onDuplicate, onMoveUp, onMoveDown }) => (
  <article className="group relative flex flex-col sm:flex-row items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:shadow-md transition-all duration-200">
    {/* Left accent bar */}
    <div className={`absolute left-0 top-0 bottom-0 w-1.5 rounded-l-2xl ${section.status === 'active' ? 'bg-orange-500' : 'bg-slate-200'}`} />

    {/* Icon */}
    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600 ml-2">
      {TYPE_ICONS[section.type]}
    </div>

    {/* Info */}
    <div className="flex-1 min-w-0">
      <div className="flex flex-wrap items-center gap-2 mb-1">
        <h3 className="text-base font-black text-slate-900 truncate">{section.title}</h3>
        <Badge active={section.status === 'active'} />
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <TypeTag type={section.type} />
        <span className="text-slate-300">·</span>
        <span className="font-bold text-slate-600">{PAGE_LABELS[section.page] ?? section.page}</span>
        <span className="text-slate-300">·</span>
        <span className="font-mono text-slate-400">slot: {section.slot}</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-2 text-[10px] font-bold text-slate-400">
        {section.albumIds.length > 0 && <span className="rounded bg-slate-100 px-2 py-0.5">{section.albumIds.length} album{section.albumIds.length > 1 ? 's' : ''}</span>}
        {section.videoUrls.length > 0 && <span className="rounded bg-slate-100 px-2 py-0.5">{section.videoUrls.length} URL{section.videoUrls.length > 1 ? 's' : ''}</span>}
        {section.fileIds.length > 0 && <span className="rounded bg-slate-100 px-2 py-0.5">{section.fileIds.length} file{section.fileIds.length > 1 ? 's' : ''}</span>}
        {section.style && <span className="rounded bg-orange-50 px-2 py-0.5 text-orange-600">{section.style}</span>}
      </div>
    </div>

    {/* Actions */}
    <div className="flex items-center gap-1">
      <div className="flex flex-col gap-0.5 mr-1">
        <button onClick={onMoveUp} disabled={!onMoveUp} className="rounded p-1 text-slate-300 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-0 transition-colors">
          <ChevronUp size={14} />
        </button>
        <button onClick={onMoveDown} disabled={!onMoveDown} className="rounded p-1 text-slate-300 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-0 transition-colors">
          <ChevronDown size={14} />
        </button>
      </div>
      <button onClick={onEdit} className="rounded-lg border border-transparent p-2.5 text-slate-400 hover:border-orange-100 hover:bg-orange-50 hover:text-orange-600 transition-colors" title="Edit">
        <Edit3 size={16} />
      </button>
      <button onClick={onDuplicate} className="rounded-lg border border-transparent p-2.5 text-slate-400 hover:border-indigo-100 hover:bg-indigo-50 hover:text-indigo-600 transition-colors" title="Duplicate">
        <Copy size={16} />
      </button>
      <button onClick={onDelete} className="rounded-lg border border-transparent p-2.5 text-slate-400 hover:border-rose-100 hover:bg-rose-50 hover:text-rose-600 transition-colors" title="Delete">
        <Trash2 size={16} />
      </button>
    </div>
  </article>
);
