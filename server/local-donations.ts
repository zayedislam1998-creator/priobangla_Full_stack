import { getDatabase } from './database.ts';
import { canUseCredentials, trustedProxyOrigin, verifiedRequestOrigin } from './local-auth.ts';
import { body, json, MediaError, text } from './media-http.ts';
import { rateLimit, requesterKey } from './rate-limit.ts';
import { capturePayPalOrder, createPayPalOrder, verifyPayPalWebhook, type PayPalConfig } from './paypal.ts';
import { getPayPalRuntime } from './paypal-settings.ts';

type PayPalCapture = { id?: string; status?: string; amount?: { currency_code?: string; value?: string } };

function completedCapture(response: {
  status?: string;
  purchase_units?: Array<{ custom_id?: string; reference_id?: string; payments?: { captures?: PayPalCapture[] } }>;
}, donationId: string) {
  if (response.status !== 'COMPLETED') return null;
  for (const unit of response.purchase_units ?? []) {
    if (unit.custom_id !== donationId && unit.reference_id !== donationId) continue;
    const capture = unit.payments?.captures?.find(item => item.status === 'COMPLETED');
    if (capture) return capture;
  }
  return null;
}

function matchesDonation(capture: PayPalCapture, donation: { amount: { toFixed: (digits: number) => string }; currency: string }) {
  return capture.status === 'COMPLETED'
    && capture.amount?.currency_code === donation.currency
    && capture.amount.value === donation.amount.toFixed(2);
}

async function markDonationPaid(donationId: string, captureId: string) {
  return getDatabase().$transaction(async tx => {
    const current = await tx.donation.findUnique({ where: { id: donationId } });
    if (!current) throw new MediaError(404, 'Donation was not found.');
    if (current.status === 'PAID') {
      if (current.paypalCaptureId !== captureId) throw new MediaError(409, 'This donation is already linked to a different verified capture.');
      return current;
    }
    if (current.status !== 'PENDING') throw new MediaError(409, 'This donation is not awaiting payment.');
    const result = await tx.donation.updateMany({
      where: { id: donationId, status: 'PENDING' },
      data: { status: 'PAID', paypalCaptureId: captureId, paidAt: new Date() },
    });
    if (!result.count) throw new MediaError(409, 'Donation payment status changed. Refresh and retry.');
    return tx.donation.findUniqueOrThrow({ where: { id: donationId } });
  });
}

async function captureOrder(orderId: string, config: PayPalConfig | null) {
  const donation = await getDatabase().donation.findUnique({ where: { paypalOrderId: orderId } });
  if (!donation) throw new MediaError(404, 'Donation order was not found.');
  if (donation.status === 'PAID') return { status: 'PAID', amount: donation.amount.toFixed(2), currency: donation.currency };
  if (donation.status !== 'PENDING') throw new MediaError(409, 'This donation is not awaiting payment.');
  if (!config) throw new MediaError(503, 'PayPal checkout is not configured.');
  const response = await capturePayPalOrder(config, orderId, donation.id);
  const capture = completedCapture(response, donation.id);
  if (!capture?.id || !matchesDonation(capture, donation)) throw new MediaError(409, 'PayPal has not confirmed the expected completed payment.');
  const paid = await markDonationPaid(donation.id, capture.id);
  return { status: paid.status, amount: paid.amount.toFixed(2), currency: paid.currency };
}

export async function handleDonations(req: Request): Promise<Response> {
  try {
    const url = new URL(req.url);
    const segments = url.pathname.slice('/api/donations/'.length).split('/');
    const [section, extra] = segments;
    if (extra !== undefined || !section) throw new MediaError(404, 'Donation route was not found.');

    if (section === 'config' && req.method === 'GET') {
      const { enabled, mode } = await getPayPalRuntime();
      const transport = trustedProxyOrigin(req) ?? url;
      return json(200, { enabled: enabled && (transport.protocol === 'https:' || mode === 'sandbox' && canUseCredentials(transport)) });
    }

    if (section === 'webhook' && req.method === 'POST') {
      const { config, webhookId } = await getPayPalRuntime();
      if (!config || !webhookId) throw new MediaError(503, 'PayPal webhook verification is not configured.');
      const event = await body(req, 1024 * 1024);
      if (!await verifyPayPalWebhook(config, webhookId, req, event)) throw new MediaError(403, 'PayPal webhook signature is invalid.');
      if (event.event_type !== 'PAYMENT.CAPTURE.COMPLETED') return json(200, { received: true });

      const resource = event.resource as {
        id?: string; status?: string; custom_id?: string;
        amount?: { currency_code?: string; value?: string };
        supplementary_data?: { related_ids?: { order_id?: string } };
      } | undefined;
      const orderId = resource?.supplementary_data?.related_ids?.order_id;
      if (!resource?.id || resource.status !== 'COMPLETED' || !resource.amount || !orderId) {
        throw new MediaError(400, 'PayPal capture event is incomplete.');
      }
      const donation = await getDatabase().donation.findUnique({ where: { paypalOrderId: orderId } });
      if (!donation) return json(200, { received: true });
      if (!matchesDonation({ status: resource.status, amount: resource.amount }, donation)) throw new MediaError(409, 'PayPal capture does not match the donation order.');
      const paid = await markDonationPaid(donation.id, resource.id);
      return json(200, { received: true, status: paid.status });
    }

    if (req.method !== 'POST' || !['orders', 'capture'].includes(section)) throw new MediaError(404, 'Donation operation was not found.');
    const origin = verifiedRequestOrigin(req);
    if (url.pathname !== '/api/donations/' + section || !origin) {
      throw new MediaError(403, 'Request origin is not allowed.');
    }
    const { config, enabled, mode } = await getPayPalRuntime();
    if (!canUseCredentials(origin) || (mode === 'live' && origin.protocol !== 'https:')) {
      throw new MediaError(403, 'Open the HTTPS address to use PayPal checkout.');
    }

    if (section === 'orders') {
      if (!enabled || !config) throw new MediaError(503, 'PayPal checkout is not configured.');
      rateLimit('donation-ip:' + requesterKey(req), 8, 60 * 60 * 1000);
      const input = await body(req);
      const amountValue = input.amount;
      if ((typeof amountValue !== 'number' && typeof amountValue !== 'string') || !String(amountValue).trim()) throw new MediaError(400, 'Enter a donation amount.');
      const amount = Number(amountValue);
      const cents = Math.round(amount * 100);
      if (!Number.isFinite(amount) || cents < 100 || cents > 1_000_000 || Math.abs(amount * 100 - cents) > 0.000001) {
        throw new MediaError(400, 'Donation amounts must be between $1.00 and $10,000.00 with at most two decimals.');
      }
      const amountText = (cents / 100).toFixed(2);
      const donation = await getDatabase().donation.create({ data: { amount: amountText, currency: 'USD' } });
      try {
        const order = await createPayPalOrder(config, origin.origin, donation.id, amountText);
        const approvalUrl = order.links?.find(link => link.rel === 'approve')?.href;
        if (!order.id || !approvalUrl || !/^https:\/\//.test(approvalUrl)) throw new Error('PayPal order response was incomplete.');
        await getDatabase().donation.update({ where: { id: donation.id }, data: { paypalOrderId: order.id } });
        return json(201, { orderId: order.id, approvalUrl });
      } catch (error) {
        await getDatabase().donation.updateMany({ where: { id: donation.id, status: 'PENDING' }, data: { status: 'FAILED' } });
        console.error('PayPal order creation failed', (error as Error)?.name);
        return json(502, { error: 'PayPal could not start checkout. Please try again later.' });
      }
    }

    const input = await body(req);
    const orderId = text(input.orderId, 128, 'PayPal order ID');
    if (!/^[A-Za-z0-9-]{8,128}$/.test(orderId)) throw new MediaError(400, 'PayPal order ID is invalid.');
    return json(200, await captureOrder(orderId, config));
  } catch (error) {
    if (error instanceof MediaError) return json(error.status, { error: error.message });
    const code = (error as { code?: string })?.code;
    if (code === 'P2002') return json(409, { error: 'This PayPal payment capture was already applied.' });
    console.error('Donation request failed', code ?? (error as Error)?.name);
    return json(502, { error: 'The donation service could not complete this request.' });
  }
}
