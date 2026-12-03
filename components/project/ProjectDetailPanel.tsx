import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ProjectGadgetCard, ProjectDetailColumn } from '../../domain/projectGadgets';
import { SandboxedSectionCode } from '../SandboxedSectionCode';

const ImageColumn: React.FC<{ column: ProjectDetailColumn }> = ({ column }) => {
  const [index, setIndex] = useState(0);
  const images = column.imageUrls;
  useEffect(() => setIndex(0), [column.id, images.join('|')]);
  if (!images.length) return null;
  const move = (amount: number) => setIndex(current => (current + amount + images.length) % images.length);

  return (
    <div className="relative h-full min-h-0 overflow-hidden bg-white">
      <img src={images[index]} alt="" className="h-full w-full object-contain" />
      {images.length > 1 && (
        <>
          <button type="button" aria-label="Previous image" onClick={() => move(-1)} className="absolute left-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full bg-slate-950/65 text-white">
            <ChevronLeft size={16} />
          </button>
          <button type="button" aria-label="Next image" onClick={() => move(1)} className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full bg-slate-950/65 text-white">
            <ChevronRight size={16} />
          </button>
          <div className="absolute inset-x-0 bottom-2 flex justify-center gap-1">
            {images.length <= 6
              ? images.map((_, dot) => <button key={dot} type="button" aria-label={`Show image ${dot + 1}`} onClick={() => setIndex(dot)} className={`h-1.5 rounded-full ${dot === index ? 'w-4 bg-orange-500' : 'w-1.5 bg-slate-400/70'}`} />)
              : <span className="rounded-full bg-slate-950/65 px-2 py-0.5 text-[9px] font-black text-white">{index + 1} / {images.length}</span>}
          </div>
        </>
      )}
    </div>
  );
};

export const ProjectDetailPanel: React.FC<{ card: ProjectGadgetCard }> = ({ card }) => {
  const detail = card.detail;
  const items = detail.items.slice(0, detail.columns);
  const hasContent = items.some(item => item.kind === 'html' ? item.html.trim() : item.imageUrls.length);
  if (detail.height === 0 || !hasContent) return null;

  return (
    <div
      data-project-detail-panel
      className="grid min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
      style={{
        height: detail.height,
        gridTemplateColumns: `repeat(${detail.columns}, minmax(0, 1fr))`,
      }}
    >
      {items.map((item, index) => (
        <div key={item.id} className={`min-h-0 min-w-0 overflow-auto ${index ? 'border-l border-slate-100' : ''}`}>
          {item.kind === 'html'
            ? item.html.trim() && <SandboxedSectionCode html={item.html} customCss="" />
            : <ImageColumn column={item} />}
        </div>
      ))}
    </div>
  );
};
