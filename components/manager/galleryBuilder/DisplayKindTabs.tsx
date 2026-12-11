import { Film, Image as ImageIcon, Layers, LayoutGrid, LayoutTemplate, MonitorPlay } from 'lucide-react';
import type { DisplayKind } from '../../../domain/media';
import { getHomeGadgetByDisplayKind } from '../../../services/homeGadgetCatalog';

export function DisplayKindTabs({ displayTab, onSelectTab }: { displayTab: DisplayKind; onSelectTab: (tab: DisplayKind) => void }) {
  return (
        <div className="flex gap-1 overflow-x-auto whitespace-nowrap rounded-xl border border-slate-200/90 bg-white p-1 shadow-xs">
          {(['wide_slider', 'slider', 'banner', 'tabs', 'grid', 'video_gallery'] as DisplayKind[]).map((tab) => {
            const isSelected = displayTab === tab;
            let label = '';
            let typeCode = '';
            let Icon = LayoutTemplate;
            if (tab === 'wide_slider') { label = 'Wide Slider'; Icon = MonitorPlay; }
            else if (tab === 'slider') { label = 'Smart Slider'; Icon = Layers; }
            else if (tab === 'banner') { label = 'Banner Gallery'; Icon = ImageIcon; }
            else if (tab === 'tabs') { label = 'Tabs Gallery'; Icon = LayoutGrid; }
            else if (tab === 'grid') { label = 'Grid Gallery'; Icon = LayoutGrid; }
            else if (tab === 'video_gallery') { label = 'Video Playlist'; Icon = Film; }
            typeCode = getHomeGadgetByDisplayKind(tab)?.codePrefix || tab.toUpperCase();

            return (
              <button
                key={tab}
                type="button"
                onClick={() => onSelectTab(tab)}
                className={`shrink-0 flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs transition ${
                  isSelected
                    ? 'bg-slate-900 font-semibold text-white shadow-xs'
                    : 'font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon size={15} className={isSelected ? 'text-orange-400' : 'text-slate-400'} />
                <span>{label}</span>
                <span className={`text-[9px] font-bold tracking-tight ${isSelected ? 'text-slate-300' : 'text-slate-400'}`}>{typeCode}</span>
              </button>
            );
          })}
        </div>
  );
}
