import { handleLocalAuth } from './local-auth.ts';
import { handleMembership } from './local-membership.ts';
import { handleLibrary } from './local-library.ts';
import { handleEvents } from './local-events.ts';
import { handleEventBookingRoute } from './event-booking.ts';
import { handleProjects } from './local-projects.ts';
import { handlePosts } from './local-posts.ts';
import { handleCms } from './local-cms.ts';
import { handleCommunication } from './local-communication.ts';
import { handleSettings } from './local-settings.ts';
import { handleContact } from './local-contact.ts';
import { handleDonations } from './local-donations.ts';
import { handleHealth } from './local-health.ts';
import { handleSyncStream } from './sync-bus.ts';
import { json } from './media-http.ts';

export async function handleLocalApiRequest(request: Request): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (pathname === '/api/health') return handleHealth(request);
  if (pathname === '/api/sync/stream') return handleSyncStream(request);
  if (/^\/api\/auth(?:\/|$)/.test(pathname)) return handleLocalAuth(request);
  if (/^\/api\/membership(?:\/|$)/.test(pathname)) return handleMembership(request);
  if (/^\/api\/library(?:\/|$)/.test(pathname)) return handleLibrary(request);
  if (/^\/api\/geo(?:\/|$)/.test(pathname)) {
    const res = await handleEventBookingRoute(request);
    if (res) return res;
  }
  if (/^\/api\/events(?:\/|$)/.test(pathname)) {
    const bookingRes = await handleEventBookingRoute(request);
    if (bookingRes) return bookingRes;
    return handleEvents(request);
  }
  if (/^\/api\/projects(?:\/|$)/.test(pathname)) return handleProjects(request);
  if (/^\/api\/posts(?:\/|$)/.test(pathname)) return handlePosts(request);
  if (/^\/api\/cms(?:\/|$)/.test(pathname)) return handleCms(request);
  if (/^\/api\/communication(?:\/|$)/.test(pathname)) return handleCommunication(request);
  if (/^\/api\/settings(?:\/|$)/.test(pathname)) return handleSettings(request);
  if (/^\/api\/contact(?:\/|$)/.test(pathname)) return handleContact(request);
  if (/^\/api\/donations(?:\/|$)/.test(pathname)) return handleDonations(request);
  return json(404, { error: 'API route was not found.' });
}