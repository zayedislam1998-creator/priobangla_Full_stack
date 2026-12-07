import { useEffect, useState, type FormEvent } from 'react';
import { adminSettingsService, type PayPalSettingsView } from '../../services/adminSettingsService';

const field = 'mt-1.5 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-sm text-slate-900';

export function PayPalSettings() {
  const [settings, setSettings] = useState<PayPalSettingsView | null>(null);
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [webhookId, setWebhookId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  async function load() {
    setError('');
    try { setSettings(await adminSettingsService.getPayPalSettings()); }
    catch (cause) { setError((cause as Error).message); }
  }

  useEffect(() => { void load(); }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!settings || saving) return;
    setSaving(true);
    setSaved(false);
    setError('');
    try {
      const { enabled, mode, revision } = settings;
      setSettings(await adminSettingsService.savePayPalSettings({ enabled, mode, revision, clientId, clientSecret, webhookId }));
      setClientId('');
      setClientSecret('');
      setWebhookId('');
      setSaved(true);
    } catch (cause) {
      setError((cause as Error).message);
    } finally { setSaving(false); }
  }

  return <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
    <h2 className="text-lg font-black text-slate-900">PayPal checkout</h2>
    {error && <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    {!settings ? (error ? <button type="button" onClick={() => void load()} className="mt-3 font-semibold text-orange-800">Retry</button> : <p role="status" className="mt-3 text-sm text-slate-500">Loading PayPal settings…</p>) : (
      <form onSubmit={submit} className="mt-3 space-y-3">
        {!settings.encryptionReady && <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Configure the server’s PAYMENT_SETTINGS_KEY to save credentials.</p>}
        {settings.locked && <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Restore the original encryption key or enter a complete replacement.</p>}
        {settings.source === 'environment' && <p className="text-sm text-slate-600">Checkout currently uses credentials from the server environment.</p>}
        <fieldset disabled={saving || !settings.encryptionReady} className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold">Mode
            <select value={settings.mode} className={field} onChange={event => {
              setSettings({ ...settings, mode: event.target.value as PayPalSettingsView['mode'] });
              setClientId(''); setClientSecret(''); setWebhookId(''); setSaved(false);
            }}><option value="sandbox">Sandbox</option><option value="live">Live</option></select>
          </label>
          <label className="flex gap-2 self-end rounded-lg border border-slate-200 p-2.5 text-sm font-semibold">
            <input type="checkbox" checked={settings.enabled} onChange={event => {
              setSettings({ ...settings, enabled: event.target.checked }); setSaved(false);
            }} /> Enable checkout
          </label>
          <label className="text-sm font-semibold">Client ID
            <input value={clientId} onChange={event => { setClientId(event.target.value); setSaved(false); }} maxLength={512} autoComplete="off" className={field} placeholder={settings.credentialsStored ? 'Saved · enter both fields to replace' : 'PayPal REST app Client ID'} />
          </label>
          <label className="text-sm font-semibold">Client Secret
            <input type="password" value={clientSecret} onChange={event => { setClientSecret(event.target.value); setSaved(false); }} maxLength={512} autoComplete="new-password" className={field} placeholder={settings.credentialsStored ? 'Saved · enter both fields to replace' : 'PayPal REST app Client Secret'} />
          </label>
          <label className="text-sm font-semibold">Webhook ID
            <input value={webhookId} onChange={event => { setWebhookId(event.target.value); setSaved(false); }} maxLength={128} autoComplete="off" className={field} placeholder={settings.webhookConfigured ? 'Saved' : 'Required in Live mode'} />
          </label>
          <label className="text-sm font-semibold">Webhook endpoint
            <input readOnly value={window.location.origin + '/api/donations/webhook'} onFocus={event => event.target.select()} className={`${field} bg-slate-50 font-normal`} />
          </label>
        </fieldset>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={saving || !settings.encryptionReady} className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-black text-white disabled:opacity-50">
            {saving ? 'Saving…' : 'Save PayPal settings'}
          </button>
          {saved && <p role="status" className="text-sm font-semibold text-emerald-700">PayPal settings saved.</p>}
        </div>
      </form>
    )}
  </section>;
}
