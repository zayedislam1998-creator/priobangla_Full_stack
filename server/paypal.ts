import { Buffer } from 'node:buffer';

export interface PayPalConfig {
  clientId: string;
  clientSecret: string;
  apiBase: string;
  siteOrigin: string;
}

let cachedToken: { clientId: string; token: string; expiresAt: number } | null = null;

export function payPalConfig(): PayPalConfig | null {
  const clientId = process.env.PAYPAL_CLIENT_ID?.trim();
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET?.trim();
  const mode = process.env.PAYPAL_MODE?.trim() || 'sandbox';
  const siteUrl = process.env.PAYPAL_SITE_URL?.trim();
  if (!clientId || !clientSecret || !siteUrl || !['sandbox', 'live'].includes(mode)) return null;
  try {
    const parsed = new URL(siteUrl);
    if (parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) return null;
    if ((mode === 'live' || process.env.NODE_ENV === 'production') && parsed.protocol !== 'https:') return null;
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    return {
      clientId,
      clientSecret,
      apiBase: mode === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com',
      siteOrigin: parsed.origin,
    };
  } catch {
    return null;
  }
}

async function accessToken(config: PayPalConfig, fetcher: typeof fetch) {
  if (cachedToken?.clientId === config.clientId && cachedToken.expiresAt > Date.now() + 30_000) return cachedToken.token;
  const response = await fetcher(config.apiBase + '/v1/oauth2/token', {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + Buffer.from(config.clientId + ':' + config.clientSecret).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('PayPal authentication failed with status ' + response.status + '.');
  const result = await response.json() as { access_token?: string; expires_in?: number };
  if (!result.access_token) throw new Error('PayPal authentication response was incomplete.');
  cachedToken = {
    clientId: config.clientId,
    token: result.access_token,
    expiresAt: Date.now() + Math.max(60, result.expires_in ?? 300) * 1000,
  };
  return cachedToken.token;
}

export async function payPalRequest<T>(config: PayPalConfig, path: string, payload: unknown, requestId: string, fetcher: typeof fetch = fetch): Promise<T> {
  const token = await accessToken(config, fetcher);
  const response = await fetcher(config.apiBase + path, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
      'PayPal-Request-Id': requestId,
    },
    body: JSON.stringify(payload),
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('PayPal request failed with status ' + response.status + '.');
  return await response.json() as T;
}

export async function createPayPalOrder(config: PayPalConfig, donationId: string, amount: string, fetcher: typeof fetch = fetch) {
  return payPalRequest<{ id?: string; links?: Array<{ rel: string; href: string }> }>(config, '/v2/checkout/orders', {
    intent: 'CAPTURE',
    purchase_units: [{
      reference_id: donationId,
      custom_id: donationId,
      amount: { currency_code: 'USD', value: amount },
      description: 'Prio Bangla community arts donation',
    }],
    application_context: {
      brand_name: 'Prio Bangla',
      user_action: 'PAY_NOW',
      return_url: config.siteOrigin + '/paypal/return',
      cancel_url: config.siteOrigin + '/paypal/return?cancelled=1',
    },
  }, donationId, fetcher);
}

export async function capturePayPalOrder(config: PayPalConfig, orderId: string, donationId: string, fetcher: typeof fetch = fetch) {
  return payPalRequest<{
    status?: string;
    purchase_units?: Array<{ custom_id?: string; reference_id?: string; payments?: { captures?: Array<{ id?: string; status?: string; amount?: { currency_code?: string; value?: string } }> } }>;
  }>(config, '/v2/checkout/orders/' + encodeURIComponent(orderId) + '/capture', {}, 'capture-' + donationId, fetcher);
}

export async function verifyPayPalWebhook(config: PayPalConfig, webhookId: string, request: Request, event: Record<string, unknown>, fetcher: typeof fetch = fetch) {
  const authAlgo = request.headers.get('paypal-auth-algo');
  const certUrl = request.headers.get('paypal-cert-url');
  const transmissionId = request.headers.get('paypal-transmission-id');
  const transmissionSig = request.headers.get('paypal-transmission-sig');
  const transmissionTime = request.headers.get('paypal-transmission-time');
  if (!authAlgo || !certUrl || !transmissionId || !transmissionSig || !transmissionTime) return false;
  try {
    const certificate = new URL(certUrl);
    if (certificate.protocol !== 'https:' || !['api.paypal.com', 'api-m.paypal.com', 'api.sandbox.paypal.com', 'api-m.sandbox.paypal.com'].includes(certificate.hostname)) return false;
  } catch {
    return false;
  }
  if (authAlgo !== 'SHA256withRSA') return false;
  const result = await payPalRequest<{ verification_status?: string }>(config, '/v1/notifications/verify-webhook-signature', {
    auth_algo: authAlgo,
    cert_url: certUrl,
    transmission_id: transmissionId,
    transmission_sig: transmissionSig,
    transmission_time: transmissionTime,
    webhook_id: webhookId,
    webhook_event: event,
  }, transmissionId, fetcher);
  return result.verification_status === 'SUCCESS';
}