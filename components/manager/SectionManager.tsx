import React, { useEffect, useMemo, useState } from 'react';
import { PageConfig } from '../../types';
import { sectionService } from '../../services/sectionService';

interface SectionManagerProps {
    pageConfigs: PageConfig[];
    setPageConfigs: (configs: PageConfig[]) => void;
}

export const SectionManager: React.FC<SectionManagerProps> = ({ pageConfigs, setPageConfigs }) => {
    const [activePageId, setActivePageId] = useState(pageConfigs[0]?.pageId ?? '');
    useEffect(() => {
        if (!pageConfigs.some(config => config.pageId === activePageId)) setActivePageId(pageConfigs[0]?.pageId ?? '');
    }, [activePageId, pageConfigs]);
    const activeConfig = useMemo(
        () => pageConfigs.find(config => config.pageId === activePageId) ?? pageConfigs[0],
        [activePageId, pageConfigs],
    );
    return (
        <div className="space-y-2">
            <div className="space-y-2">
                <div className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 p-1">
                    {pageConfigs.map(config => <button key={config.pageId} onClick={() => setActivePageId(config.pageId)} className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-black capitalize transition ${activeConfig?.pageId === config.pageId ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-white'}`}>{config.pageId.replaceAll('_', ' ')} <span className="ml-1 opacity-60">{config.sections.filter(section => section.visible).length}/{config.sections.length}</span></button>)}
                </div>
                <div className="grid gap-2">
                    {[activeConfig].filter((config): config is PageConfig => Boolean(config)).map(config => (
                        <div key={config.pageId} className="rounded-xl border border-slate-200 bg-slate-50 p-2">
                            <h4 className="mb-2 flex items-center justify-between border-b border-slate-200 pb-2 text-[10px] font-black uppercase tracking-widest text-slate-500">
                                <span className="flex items-center">
                                    <span className="w-2 h-2 rounded-full bg-orange-500 mr-2"></span>
                                    {config.pageId}
                                </span>
                            </h4>
                            <div className="space-y-1.5">
                                {[...config.sections].sort((a,b) => a.order - b.order).map((sec, idx) => (
                                    <div key={sec.id} className="flex items-center justify-between rounded-lg border border-slate-200 bg-white p-2.5 shadow-sm">
                                        <div className="flex items-center gap-2">
                                            <div className="text-slate-400 font-bold w-6">{idx + 1}</div>
                                            <div>
                                                <div className="font-bold text-slate-800 text-sm">{sec.componentName}</div>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <button 
                                                onClick={() => {
                                                    sectionService.updateSection(config.pageId, sec.id, { visible: !sec.visible });
                                                    setPageConfigs([...sectionService.getConfigs()]);
                                                }}
                                                className={`px-3 py-1 text-[10px] font-bold uppercase rounded-full border ${sec.visible ? 'bg-emerald-50 text-emerald-600 border-emerald-200' : 'bg-slate-100 text-slate-400 border-slate-200'}`}
                                            >
                                                {sec.visible ? 'Visible' : 'Hidden'}
                                            </button>
                                            <div className="flex flex-col gap-1">
                                                <button 
                                                    onClick={() => {
                                                        if (idx > 0) {
                                                            const sorted = [...config.sections].sort((a,b) => a.order - b.order);
                                                            const ids = sorted.map(s => s.id);
                                                            const tmp = ids[idx - 1];
                                                            ids[idx - 1] = ids[idx];
                                                            ids[idx] = tmp;
                                                            sectionService.reorderSections(config.pageId, ids);
                                                            setPageConfigs([...sectionService.getConfigs()]);
                                                        }
                                                    }}
                                                    className={`grid h-7 w-7 place-items-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-800 ${idx === 0 ? 'cursor-not-allowed opacity-30' : ''}`}
                                                    disabled={idx === 0}
                                                >
                                                    ▲
                                                </button>
                                                <button 
                                                    onClick={() => {
                                                        if (idx < config.sections.length - 1) {
                                                            const sorted = [...config.sections].sort((a,b) => a.order - b.order);
                                                            const ids = sorted.map(s => s.id);
                                                            const tmp = ids[idx + 1];
                                                            ids[idx + 1] = ids[idx];
                                                            ids[idx] = tmp;
                                                            sectionService.reorderSections(config.pageId, ids);
                                                            setPageConfigs([...sectionService.getConfigs()]);
                                                        }
                                                    }}
                                                    className={`grid h-7 w-7 place-items-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-800 ${idx === config.sections.length - 1 ? 'cursor-not-allowed opacity-30' : ''}`}
                                                    disabled={idx === config.sections.length - 1}
                                                >
                                                    ▼
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};
