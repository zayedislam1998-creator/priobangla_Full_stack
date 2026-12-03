
import type { CommunityContact, DirectMessage, Ticket } from '../types';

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

function subscribeToVisible<T>(load: () => Promise<T>, callback: (value: T) => void) {
  let active = true;
  let interval: number | undefined;
  const refresh = async () => {
    if (!active || document.visibilityState !== 'visible') return;
    try {
      callback(await load());
    } catch (error) {
      if (active) console.error(error);
    }
  };
  const updateVisibility = () => {
    if (document.visibilityState === 'visible') {
      if (interval === undefined) interval = window.setInterval(refresh, 5000);
      void refresh();
    } else if (interval !== undefined) {
      window.clearInterval(interval);
      interval = undefined;
    }
  };
  document.addEventListener('visibilitychange', updateVisibility);
  updateVisibility();
  return () => {
    active = false;
    if (interval !== undefined) window.clearInterval(interval);
    document.removeEventListener('visibilitychange', updateVisibility);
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

  subscribeToTickets: (callback: (tickets: Ticket[]) => void) => {
    let active = true;
    void communicationService.getTickets().then(tickets => { if (active) callback(tickets); }).catch(console.error);
    return () => { active = false; };
  },

  subscribeToTicket: (ticketId: string, callback: (ticket: Ticket) => void) =>
    subscribeToVisible(() => communicationService.getTicket(ticketId), callback),

  subscribeToMessages: (otherUserId: string, callback: (messages: DirectMessage[]) => void) =>
    subscribeToVisible(() => communicationService.getMessages(otherUserId), callback),
};
