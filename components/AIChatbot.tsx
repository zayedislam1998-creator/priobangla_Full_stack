import React, { useState } from 'react';
import { X, Sparkles, Headphones } from 'lucide-react';

const AIChatbot: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className={`fixed bottom-20 right-6 z-50 transition-all duration-300 md:bottom-6 ${
          isOpen ? 'pointer-events-none scale-75 opacity-0' : 'scale-100 opacity-100'
        }`}
        aria-label="Open help options"
      >
        <div className="fab-ring relative flex items-center space-x-2 rounded-full bg-gradient-to-r from-orange-600 to-red-500 px-4 py-2.5 text-white shadow-glow-lg transition-all hover:-translate-y-0.5 hover:from-orange-500 hover:to-red-400 hover:shadow-glow">
          <Sparkles size={16} className="shrink-0" />
          <span className="text-xs font-black tracking-wide">Help</span>
        </div>
      </button>

      <div
        className={`fixed bottom-20 right-6 z-50 flex h-[500px] w-full max-w-[340px] origin-bottom-right flex-col transition-all duration-300 sm:w-[360px] md:bottom-6 ${
          isOpen ? 'scale-100 opacity-100' : 'pointer-events-none scale-90 opacity-0'
        }`}
        role="dialog"
        aria-label="Prio Bangla help and availability"
      >
        <div
          className="flex h-full flex-col overflow-hidden rounded-2xl border border-white/60"
          style={{
            background: 'rgba(255,255,255,0.85)',
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
            boxShadow: '0 30px 80px -10px rgba(0,0,0,0.2)',
          }}
        >
          <div className="flex items-center justify-between bg-gradient-to-r from-orange-600 to-red-500 p-3 text-white shadow-md">
            <div className="flex items-center space-x-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm"><Headphones size={16}/></div>
              <div><h3 className="text-sm font-black leading-none">Help options</h3><p className="mt-0.5 text-[10px] text-white/70">AI and live chat unavailable</p></div>
            </div>
            <div className="flex items-center space-x-2">
              <span className="rounded-lg bg-white/20 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider">AI unavailable</span>
              <button
                onClick={() => setIsOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-xl transition-colors hover:bg-white/20"
                aria-label="Close chat"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          <div
            className="no-scrollbar flex-1 space-y-3 overflow-y-auto p-3"
            style={{ background: 'rgba(248,250,252,0.5)' }}
            aria-live="polite"
          >
            <div className="mt-6 px-4 text-center text-sm text-slate-600">
              <Sparkles size={30} className="mx-auto mb-3 text-slate-300" />
              <p className="font-bold text-slate-800">AI chat and live chat are not available.</p>
              <p className="mt-2 text-xs leading-relaxed text-slate-500">For general inquiries, use the Contact page. Signed-in members can submit and track a request in Support Tickets in their dashboard.</p>
            </div>
          </div>

          <div className="rounded-b-2xl border-t border-slate-100 bg-white/80 p-3 text-center text-xs text-slate-500 backdrop-blur-sm">
            No chat message has been sent.
          </div>
        </div>
      </div>
    </>
  );
};

export default AIChatbot;
