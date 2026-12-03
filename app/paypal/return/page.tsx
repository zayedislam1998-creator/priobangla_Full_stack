'use client';

import React, { useEffect, useState } from 'react';

export default function PayPalReturnPage() {
  const [message, setMessage] = useState('Checking payment status with PayPal…');
  const [complete, setComplete] = useState(false);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const orderId = params.get('token');
    if (params.get('cancelled') === '1') {
      setMessage('Checkout was cancelled. No payment has been recorded.');
      setComplete(true);
      return () => { active = false; };
    }
    if (!orderId) {
      setMessage('No PayPal order was returned. No payment has been recorded.');
      setComplete(true);
      return () => { active = false; };
    }
    fetch('/api/donations/capture', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId }),
    }).then(async response => {
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error || 'PayPal could not verify the payment.');
      if (active) setMessage(`PayPal confirmed your $${result.amount} ${result.currency} donation. Thank you.`);
    }).catch(error => {
      if (active) setMessage(error instanceof Error ? error.message : 'Payment status could not be verified. No paid status was recorded.');
    }).finally(() => {
      if (active) setComplete(true);
      window.history.replaceState({}, '', '/paypal/return');
    });
    return () => { active = false; };
  }, []);

  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 p-6">
      <section className="w-full max-w-lg rounded-2xl border bg-white p-8 text-center shadow-sm">
        <h1 className="text-2xl font-black text-slate-900">PayPal donation</h1>
        <p role={complete ? 'status' : 'status'} aria-live="polite" className="mt-4 text-slate-600">{message}</p>
        {!complete && <div className="mx-auto mt-5 h-7 w-7 animate-spin rounded-full border-4 border-orange-100 border-t-orange-600" />}
        <a href="/" className="mt-6 inline-flex rounded-xl bg-slate-900 px-5 py-3 font-bold text-white">Return to Prio Bangla</a>
      </section>
    </main>
  );
}