import { Film, Image as ImageIcon, Layers, LayoutGrid, LayoutTemplate, MonitorPlay } from 'lucide-react';
import type { DisplayKind } from '../../../domain/media';
import { getHomeGadgetByDisplayKind } from '../../../services/homeGadgetCatalog';

export function DisplayKindTabs({ displayTab, onSelectTab }: { displayTab: DisplayKind; onSelectTab: (tab: DisplayKind) => void }) {
  return (
        <div className="flex gap-0.5 overflow-x-auto whitespace-nowrap rounded-xl border bg-white p-1">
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
                onClick={() => onSelectTab(tab)}
                className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs transition-all ${
                  isSelected 
                    ? 'bg-orange-50 text-orange-700 shadow-sm font-bold border border-orange-100' 
                    : 'text-slate-600 hover:bg-slate-50 font-medium border border-transparent'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <Icon size={16} className={isSelected ? 'text-orange-600' : 'text-slate-400'} />
                  {label}
                  <span className="text-[8px] font-black tracking-tight opacity-50">{typeCode}</span>
                </div>
              </button>
            );
          })}
        </div>
  );
}
