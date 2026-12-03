import React from 'react';
import { HeaderFooterConfig } from '../../types';
import { Save } from 'lucide-react';

interface ConfigManagerProps {
    hfData: HeaderFooterConfig;
    setHfData: (data: HeaderFooterConfig) => void;
    handleSaveHeaderFooter: () => void;
}

export const ConfigManager: React.FC<ConfigManagerProps> = ({ hfData, setHfData, handleSaveHeaderFooter }) => {
    return (
        <div className="space-y-2">
            <div className="sticky top-12 z-10 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white/95 p-2 shadow-sm backdrop-blur">
                <div><h3 className="text-sm font-black text-slate-800">Header & Footer</h3><p className="text-[10px] text-slate-500">Brand presentation and social destinations.</p></div>
                <button onClick={handleSaveHeaderFooter} className="btn-primary shrink-0">
                    <Save size={15} /> Save Settings
                </button>
            </div>
            
            <div className="bg-slate-50 p-6 rounded-xl border border-slate-200 space-y-4">
                <h4 className="font-bold text-slate-800 text-sm uppercase tracking-wide border-b pb-2">Site Identity & Announcement</h4>
                <div className="grid gap-4 md:grid-cols-2">
                    <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Site Name</label>
                        <input
                            value={hfData.siteName}
                            onChange={e => setHfData({ ...hfData, siteName: e.target.value })}
                            className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 outline-none transition-all bg-white font-medium text-slate-700"
                            placeholder="Prio Bangla Inc."
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Site Tagline</label>
                        <input
                            value={hfData.siteTagline}
                            onChange={e => setHfData({ ...hfData, siteTagline: e.target.value })}
                            className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 outline-none transition-all bg-white font-medium text-slate-700"
                            placeholder="Arts, Culture and Humanity"
                        />
                    </div>
                    <div className="md:col-span-2">
                        <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Announcement Text</label>
                        <input
                            value={hfData.announcementText}
                            onChange={e => setHfData({ ...hfData, announcementText: e.target.value })}
                            className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 outline-none transition-all bg-white font-medium text-slate-700"
                            placeholder="This site is under development"
                        />
                    </div>
                    <label className="flex items-center gap-3 text-sm font-bold text-slate-700 md:col-span-2">
                        <input
                            type="checkbox"
                            checked={hfData.announcementEnabled}
                            onChange={e => setHfData({ ...hfData, announcementEnabled: e.target.checked })}
                            className="h-4 w-4 rounded border-slate-300 text-orange-600 focus:ring-orange-500"
                        />
                        Show announcement bar above the header
                    </label>
                </div>
            </div>

            <div className="bg-slate-50 p-6 rounded-xl border border-slate-200 space-y-4">
                <h4 className="font-bold text-slate-800 text-sm uppercase tracking-wide border-b pb-2">Header Design</h4>
                <div className="max-w-xs">
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Active Style</label>
                    <select
                        value={hfData.headerStyle}
                        onChange={e => setHfData({ ...hfData, headerStyle: e.target.value })}
                        className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 outline-none transition-all bg-white font-semibold text-slate-700"
                    >
                        <option value="classic">Classic Topbar + Navigation</option>
                        <option value="glassmorphism">Glassmorphism Sticky Blur</option>
                        <option value="minimal">Minimal Floating Pill</option>
                    </select>
                </div>
            </div>

            <div className="bg-slate-50 p-6 rounded-xl border border-slate-200 space-y-4">
                <h4 className="font-bold text-slate-800 text-sm uppercase tracking-wide border-b pb-2">Footer Options</h4>
                <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Copyright Note / Footer Text</label>
                    <input
                        value={hfData.footerText}
                        onChange={e => setHfData({ ...hfData, footerText: e.target.value })}
                        className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 outline-none transition-all bg-white font-medium text-slate-700"
                    />
                </div>
            </div>

            <details className="group rounded-xl border border-slate-200 bg-slate-50 p-3">
                <summary className="cursor-pointer list-none text-xs font-black uppercase tracking-wide text-slate-700">Social profiles <span className="ml-2 text-[10px] font-medium normal-case text-slate-400">Optional · expand to edit</span></summary>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Facebook Page URL</label>
                        <input
                            value={hfData.socialLinks.facebook}
                            onChange={e => setHfData({ ...hfData, socialLinks: { ...hfData.socialLinks, facebook: e.target.value } })}
                            className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 outline-none transition-all bg-white font-medium text-slate-700"
                            placeholder="https://facebook.com/..."
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Twitter Profile URL</label>
                        <input
                            value={hfData.socialLinks.twitter}
                            onChange={e => setHfData({ ...hfData, socialLinks: { ...hfData.socialLinks, twitter: e.target.value } })}
                            className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 outline-none transition-all bg-white font-medium text-slate-700"
                            placeholder="https://twitter.com/..."
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Instagram Profile URL</label>
                        <input
                            value={hfData.socialLinks.instagram}
                            onChange={e => setHfData({ ...hfData, socialLinks: { ...hfData.socialLinks, instagram: e.target.value } })}
                            className="w-full p-3 border border-slate-200 rounded-lg focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 outline-none transition-all bg-white font-medium text-slate-700"
                            placeholder="https://instagram.com/..."
                        />
                    </div>
                </div>
            </details>
        </div>
    );
};
