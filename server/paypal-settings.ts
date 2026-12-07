import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { getDatabase } from './database.ts';
import { MediaError, text } from './media-http.ts';
import { payPalConfig, testPayPalCredentials, type PayPalCredentials, type PayPalMode } from './paypal.ts';

const settingsKey = 'payments/paypal';

function encryptionKey() {
  const value = process.env.PAYMENT_SETTINGS_KEY?.trim() ?? '';
  if (!/^[a-zA-Z0-9+/]{43}=$/.test(value)) return null;
  const key = Buffer.from(value, 'base64');
  return key.length === 32 && key.toString('base64') === value ? key : null;
}

function seal(credentials: PayPalCredentials, key: Buffer, mode: PayPalMode) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(`${settingsKey}:${mode}:v1`));
  const contents = Buffer.concat([cipher.update(JSON.stringify(credentials)), cipher.final()]);
  return [iv, cipher.getAuthTag(), contents].map(part => part.toString('base64url')).join('.');
}

function unseal(value: string, key: Buffer | null, mode: PayPalMode): PayPalCredentials | null {
  if (!key) return null;
  try {
    const [iv, tag, contents, ...extra] = value.split('.').map(part => Buffer.from(part, 'base64url'));
    if (iv?.length !== 12 || tag?.length !== 16 || !contents?.length || extra.length) return null;
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAAD(Buffer.from(`${settingsKey}:${mode}:v1`));
    decipher.setAuthTag(tag);
    const data = JSON.parse(Buffer.concat([decipher.update(contents), decipher.final()]).toString());
    if (typeof data.clientId !== 'string' || typeof data.clientSecret !== 'string' || typeof data.webhookId !== 'string') return null;
    return data;
  } catch {
    return null;
  }
}

async function readSettings() {
  const row = await getDatabase().siteSetting.findUnique({ where: { key: settingsKey } });
  const key = encryptionKey();
  if (row) {
    const value = row.value as { enabled?: unknown; mode?: unknown; credentials?: unknown } | null;
    const mode: PayPalMode = value?.mode === 'live' ? 'live' : 'sandbox';
    const credentials = typeof value?.credentials === 'string' ? unseal(value.credentials, key, mode) : null;
    return { enabled: value?.enabled === true, mode, credentials, key, updatedAt: row.updatedAt, locked: Boolean(value?.credentials && !credentials) };
  }
  const envMode = process.env.PAYPAL_MODE?.trim() || 'sandbox';
  const mode: PayPalMode = envMode === 'live' ? 'live' : 'sandbox';
  const credentials = {
    clientId: process.env.PAYPAL_CLIENT_ID?.trim() ?? '',
    clientSecret: process.env.PAYPAL_CLIENT_SECRET?.trim() ?? '',
    webhookId: process.env.PAYPAL_WEBHOOK_ID?.trim() ?? '',
  };
  const supportedMode = envMode === 'live' || envMode === 'sandbox';
  const enabled = Boolean(supportedMode && credentials.clientId && credentials.clientSecret);
  return { enabled, mode, credentials: supportedMode ? credentials : null, key, updatedAt: null, locked: false };
}

function settingsView(settings: Awaited<ReturnType<typeof readSettings>>) {
  return {
    enabled: settings.enabled,
    mode: settings.mode,
    revision: settings.updatedAt?.toISOString() ?? null,
    encryptionReady: Boolean(settings.key),
    credentialsStored: Boolean(settings.credentials?.clientId && settings.credentials?.clientSecret),
    webhookConfigured: Boolean(settings.credentials?.webhookId),
    locked: settings.locked,
    source: settings.updatedAt ? 'dashboard' : settings.enabled ? 'environment' : 'none',
  };
}

export async function getPayPalAdminSettings() {
  return settingsView(await readSettings());
}

export async function getPayPalRuntime() {
  const { enabled, mode, credentials } = await readSettings();
  const config = credentials?.clientId && credentials.clientSecret ? payPalConfig(mode, credentials) : null;
  return { enabled: enabled && Boolean(config), mode, config, webhookId: credentials?.webhookId ?? '' };
}

export async function savePayPalSettings(input: Record<string, unknown>, actorId: string) {
  const previous = await readSettings();
  if (input.revision !== (previous.updatedAt?.toISOString() ?? null)) {
    throw new MediaError(409, 'PayPal settings changed. Reload settings before saving.');
  }
  if (typeof input.enabled !== 'boolean' || (input.mode !== 'sandbox' && input.mode !== 'live')) {
    throw new MediaError(400, 'Choose a PayPal mode and checkout status.');
  }
  const { mode, enabled } = input;
  const key = previous.key;
  if (!key) throw new MediaError(503, 'Configure PAYMENT_SETTINGS_KEY on this server before saving PayPal settings.');
  const oldCredentials = previous.mode === mode ? previous.credentials : null;
  const clientId = text(input.clientId ?? '', 512, 'PayPal Client ID', false);
  const clientSecret = text(input.clientSecret ?? '', 512, 'PayPal Client Secret', false);
  const webhookId = text(input.webhookId ?? '', 128, 'PayPal Webhook ID', false);
  if (Boolean(clientId) !== Boolean(clientSecret) || (mode !== previous.mode && (!clientId || !clientSecret))) {
    throw new MediaError(400, 'Enter both the Client ID and Client Secret when changing credentials or mode.');
  }
  if (previous.locked && (!clientId || !clientSecret)) {
    throw new MediaError(503, 'The saved credentials need their original encryption key or a complete replacement.');
  }
  const credentials = {
    clientId: clientId || oldCredentials?.clientId || '',
    clientSecret: clientSecret || oldCredentials?.clientSecret || '',
    webhookId: webhookId || (clientId && clientId !== oldCredentials?.clientId ? '' : oldCredentials?.webhookId) || '',
  };
  if (enabled && (!credentials.clientId || !credentials.clientSecret || (mode === 'live' && !credentials.webhookId))) {
    throw new MediaError(400, 'Enter the PayPal API credentials and the Webhook ID for live checkout.');
  }
  if (enabled) {
    try { await testPayPalCredentials(payPalConfig(mode, credentials)); }
    catch { throw new MediaError(422, 'PayPal could not verify these credentials in the selected mode. Check them and try again.'); }
  }
  const value = { enabled, mode, credentials: seal(credentials, key, mode) };
  const db = getDatabase();
  if (previous.updatedAt) {
    const result = await db.siteSetting.updateMany({ where: { key: settingsKey, updatedAt: previous.updatedAt }, data: { value, updatedBy: actorId } });
    if (!result.count) throw new MediaError(409, 'PayPal settings changed. Reload settings before saving.');
  } else {
    try { await db.siteSetting.create({ data: { key: settingsKey, value, updatedBy: actorId } }); }
    catch (error) {
      if ((error as { code?: string }).code === 'P2002') throw new MediaError(409, 'PayPal settings changed. Reload settings before saving.');
      throw error;
    }
  }
  return getPayPalAdminSettings();
}
