
import React from 'react';

const VideoCallModal: React.FC = () => (
  <div className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/70 p-6" role="dialog" aria-modal="true" aria-label="Calls unavailable">
    <div className="w-full max-w-md rounded-2xl bg-white p-6 text-center shadow-2xl">
      <h2 className="text-xl font-black text-slate-900">Voice and video calls are unavailable</h2>
      <p className="mt-2 text-sm text-slate-600">Call signaling is not enabled. Use member messaging or Support Tickets instead.</p>
    </div>
  </div>
);

export default VideoCallModal;
