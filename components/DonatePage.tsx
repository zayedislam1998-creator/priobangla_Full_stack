import React, { useState, useEffect } from 'react';
import { PageLayoutRenderer } from './PageLayoutRenderer';
import { Heart, ShieldCheck } from 'lucide-react';
import { contentService } from '../services/contentService';
import { sectionService } from '../services/sectionService';
import { PageConfig, Page } from '../types';
import { PageBanner } from './PageContent';
import { SectionRenderer } from './SectionRenderer';
import { useSiteData } from '../hooks/useSiteData';

export const DonateContent = () => {
    const { getTxt } = useSiteData();
    const [amount, setAmount] = useState('25.00');
    const [checkoutAvailable, setCheckoutAvailable] = useState<boolean | null>(null);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');

    useEffect(() => {
        let active = true;
        fetch('/api/donations/config', { cache: 'no-store' })
            .then(response => response.json())
            .then(result => { if (active) setCheckoutAvailable(result.enabled === true); })
            .catch(() => { if (active) setCheckoutAvailable(false); });
        return () => { active = false; };
    }, []);

    const beginCheckout = async (event: React.FormEvent) => {
        event.preventDefault();
        setMessage('');
        setBusy(true);
        try {
            const response = await fetch('/api/donations/orders', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ amount }),
            });
            const result = await response.json().catch(() => null);
            if (!response.ok || !result?.approvalUrl) throw new Error(result?.error || 'PayPal checkout could not be started.');
            window.location.assign(result.approvalUrl);
        } catch (error) {
            setMessage(error instanceof Error ? error.message : 'PayPal checkout could not be started.');
            setBusy(false);
        }
    };

    return (
        <div className="max-w-5xl mx-auto text-center space-y-8">
            <div className="inline-flex items-center px-6 py-3 bg-emerald-50 text-emerald-600 rounded-full text-xs font-black uppercase tracking-widest border border-emerald-100 shadow-sm">
                <ShieldCheck size={18} className="mr-2" /> {getTxt('donate_tax_info', '501(c)3 Non-Profit')}
            </div>
            <h2 className="text-3xl md:text-5xl font-black text-slate-800 tracking-tighter leading-none italic uppercase">
                {getTxt('donate_main_title_line1', 'Support')} <span className="text-rose-600">{getTxt('donate_main_title_line2', 'Cultural Equity.')}</span>
            </h2>
            
            <div className="grid grid-cols-3 gap-2 sm:gap-6">
                {[25, 100, 500].map(preset => (
                    <button type="button" key={preset} onClick={() => setAmount(preset.toFixed(2))} aria-pressed={amount === preset.toFixed(2)} className={`group p-3 sm:p-6 md:p-8 bg-white rounded-2xl sm:rounded-3xl shadow-card hover:shadow-card-hover transition-all border relative overflow-hidden ${amount === preset.toFixed(2) ? 'border-rose-400 ring-2 ring-rose-100' : 'border-slate-100'}`}>
                        <div className="w-9 h-9 sm:w-14 sm:h-14 bg-slate-50 text-slate-400 rounded-xl sm:rounded-2xl flex items-center justify-center mx-auto mb-2 sm:mb-4 group-hover:bg-rose-600 group-hover:text-white transition-all shadow-inner">
                            <Heart size={20} />
                        </div>
                        <div className="text-xl sm:text-4xl font-black text-slate-800 mb-1 sm:mb-3 group-hover:scale-110 transition-transform">${preset}</div>
                        <p className="text-[8px] sm:text-[10px] font-black text-slate-400 uppercase tracking-wider sm:tracking-widest">Support</p>
                    </button>
                ))}
            </div>

            <div className="bg-slate-900 p-6 md:p-8 rounded-3xl shadow-2xl max-w-2xl mx-auto text-white relative overflow-hidden group">
                <h3 className="text-3xl font-black mb-4 relative z-10 italic uppercase tracking-tighter">
                    {getTxt('donate_contribution_title', 'Contribution')}
                </h3>
                <form onSubmit={beginCheckout} className="relative z-10 space-y-4">
                  <div className="flex flex-col sm:flex-row gap-6">
                    <div className="relative flex-1">
                        <span className="absolute left-8 top-1/2 -translate-y-1/2 text-slate-400 font-black text-xl">$</span>
                        <input type="number" min="1.00" max="10000.00" step="0.01" required value={amount} onChange={event => setAmount(event.target.value)} className="w-full p-6 pl-14 bg-white/10 rounded-[2rem] border-none outline-none focus:ring-4 focus:ring-orange-500/50 text-xl font-bold text-white transition-all" placeholder="0.00" aria-label="Donation amount in US dollars" />
                    </div>
                    <button type="submit" disabled={checkoutAvailable !== true || busy} className="bg-gradient-to-r from-orange-600 to-red-600 text-white px-12 py-6 rounded-[2rem] font-black hover:shadow-2xl transition-all text-lg shadow-xl uppercase tracking-tighter disabled:cursor-not-allowed disabled:opacity-50">{busy ? 'Redirecting…' : 'Give with PayPal'}</button>
                  </div>
                  <p className="text-sm text-slate-300">{checkoutAvailable === false ? 'Online donations are not configured yet. Please contact us to donate.' : 'Payment is completed on PayPal. This site never receives or stores card details.'}</p>
                  {message && <p role="alert" className="text-sm text-rose-200">{message}</p>}
                </form>
            </div>
        </div>
    );
};

export const DonatePage = () => {
    const [pageConfig, setPageConfig] = useState<PageConfig | undefined>(undefined);
    const { getTxt } = useSiteData();

    useEffect(() => {
        const init = async () => {
            await sectionService.initialize();
            setPageConfig(sectionService.getPageConfig(Page.DONATE));
        };
        init();
    }, []);

    if (!pageConfig) return null;

    const renderSection = (componentName: string) => {
        switch (componentName) {
            case 'PageBanner':
                return (
                    <PageBanner 
                        title="Donate" 
                        subtitle={getTxt('donate_subtitle', 'Heritage needs support.')} 
                        bgImage="/images/prio-bangla-logo-cutout.png" 
                        icon={<Heart size={28}/>} 
                    />
                );
            case 'DonateContent':
                return <DonateContent />;
            default:
                return null;
        }
    };

    return (
        <PageLayoutRenderer pageConfig={pageConfig} renderSection={renderSection} />
    );
};
