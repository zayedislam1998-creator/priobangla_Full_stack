import type { CommunityContact, DirectMessage, Ticket } from '../types';
import { syncClient } from './syncClient.ts';

async function request<T>(path: string, method = 'GET', body?: object): Promise<T> {
  const response = await fetch(path, {
    cache: 'no-store',
    ...(body && { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) {
    throw new Error(result?.error || 'The communication service is unavailable.');
  }
  return result as T;
}

function subscribeByPush<T>(
  prefixes: string[],
  load: () => Promise<T>,
  callback: (value: T) => void,
) {
  let active = true;
  let requestSeq = 0;

  const refresh = async () => {
    if (!active) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    const seq = ++requestSeq;
    const value = await load();
    if (active && seq === requestSeq) callback(value);
  };

  void refresh().catch(console.error);

  const unsubPush = syncClient.subscribePrefix(prefixes, () => refresh());

  const onVisible = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      void refresh().catch(console.error);
    }
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisible);
  }

  return () => {
    active = false;
    unsubPush();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisible);
    }
  };
}

export const communicationService = {
  getContacts: () => request<CommunityContact[]>('/api/communication/contacts'),
  getTickets: () => request<Ticket[]>('/api/communication/tickets'),
  getTicket: (ticketId: string) => request<Ticket>('/api/communication/tickets/' + encodeURIComponent(ticketId)),
  createTicket: (ticket: { subject: string; message: string }) => request<Ticket>('/api/communication/tickets', 'POST', ticket),
  addTicketMessage: (ticketId: string, text: string) => request<Ticket>('/api/communication/tickets/' + encodeURIComponent(ticketId) + '/messages', 'POST', { text }),
  setTicketStatus: (ticketId: string, status: Ticket['status']) => request<Ticket>('/api/communication/tickets/' + encodeURIComponent(ticketId), 'PATCH', { status }),
  getMessages: (otherUserId: string) => request<DirectMessage[]>('/api/communication/messages?with=' + encodeURIComponent(otherUserId)),
  sendMessage: (toId: string, text: string) => request<DirectMessage>('/api/communication/messages', 'POST', { toId, text }),

  subscribeToTickets: (callback: (tickets: Ticket[]) => void) =>
    subscribeByPush(['tickets:staff', 'ticket:user:'], () => communicationService.getTickets(), callback),

  subscribeToTicket: (ticketId: string, callback: (ticket: Ticket) => void) =>
    subscribeByPush(['tickets:staff', 'ticket:user:'], () => communicationService.getTicket(ticketId), callback),

  subscribeToMessages: (otherUserId: string, callback: (messages: DirectMessage[]) => void) =>
    subscribeByPush(['dm:user:'], () => communicationService.getMessages(otherUserId), callback),
};
