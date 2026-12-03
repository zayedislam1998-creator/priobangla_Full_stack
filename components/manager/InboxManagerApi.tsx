import React, { useEffect, useMemo, useState } from 'react';
import { Mail, RefreshCw, Search, Send } from 'lucide-react';
import type { ContactSubmission, Ticket } from '../../types';
import { communicationService } from '../../services/communicationService';
import { contactService } from '../../services/contactService';

type TicketFilter = 'all' | Ticket['status'];

export const InboxManagerApi: React.FC = () => {
  const [inboxMode, setInboxMode] = useState<'tickets' | 'contacts'>('tickets');
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selected, setSelected] = useState<Ticket | null>(null);
  const [contacts, setContacts] = useState<ContactSubmission[]>([]);
  const [selectedContact, setSelectedContact] = useState<ContactSubmission | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<TicketFilter>('all');
  const [reply, setReply] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    setBusy(true);
    setError('');
    try {
      if (inboxMode === 'contacts') {
        const current = await contactService.getSubmissions();
        setContacts(current);
        setSelectedContact(previous => previous ? current.find(item => item.id === previous.id) ?? null : previous);
        return;
      }
      const current = await communicationService.getTickets();
      setTickets(current);
      setSelected(previous => previous ? current.find(ticket => ticket.id === previous.id) ?? null : previous);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The inbox could not be refreshed.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    let active = true;
    communicationService.getTickets().then(value => { if (active) setTickets(value); }).catch(reason => {
      if (active) setError(reason instanceof Error ? reason.message : 'The inbox could not be loaded.');
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (inboxMode !== 'contacts') return;
    let active = true;
    contactService.getSubmissions().then(value => { if (active) setContacts(value); }).catch(reason => {
      if (active) setError(reason instanceof Error ? reason.message : 'Contact messages could not be loaded.');
    });
    return () => { active = false; };
  }, [inboxMode]);

  useEffect(() => {
    if (inboxMode !== 'tickets') return;
    if (!selected) return;
    return communicationService.subscribeToTicket(selected.id, ticket => {
      setSelected(ticket);
      setTickets(current => current.map(item => item.id === ticket.id ? ticket : item));
    });
  }, [inboxMode, selected?.id]);

  const visible = useMemo(() => tickets.filter(ticket =>
    (filter === 'all' || ticket.status === filter)
      && `${ticket.userName} ${ticket.subject}`.toLowerCase().includes(query.toLowerCase()),
  ), [tickets, filter, query]);

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selected || !reply.trim()) return;
    setBusy(true);
    setError('');
    try {
      const updated = await communicationService.addTicketMessage(selected.id, reply.trim());
      setSelected(updated);
      setReply('');
      setTickets(await communicationService.getTickets());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The reply could not be sent.');
    } finally {
      setBusy(false);
    }
  };

  const updateStatus = async (status: Ticket['status']) => {
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      const updated = await communicationService.setTicketStatus(selected.id, status);
      setSelected(updated);
      setTickets(await communicationService.getTickets());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The ticket status could not be updated.');
    } finally {
      setBusy(false);
    }
  };

  const updateContactStatus = async (status: ContactSubmission['status']) => {
    if (!selectedContact) return;
    setBusy(true);
    setError('');
    try {
      setSelectedContact(await contactService.updateStatus(selectedContact.id, status));
      setContacts(await contactService.getSubmissions());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Contact status could not be updated.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex gap-2" role="tablist" aria-label="Inbox type">
        <button type="button" role="tab" aria-selected={inboxMode === 'tickets'} onClick={() => setInboxMode('tickets')} className={`rounded-lg px-4 py-2 text-sm font-bold ${inboxMode === 'tickets' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600'}`}>Support tickets</button>
        <button type="button" role="tab" aria-selected={inboxMode === 'contacts'} onClick={() => setInboxMode('contacts')} className={`rounded-lg px-4 py-2 text-sm font-bold ${inboxMode === 'contacts' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600'}`}><Mail size={15} className="mr-2 inline"/>Contact messages</button>
      </div>
      {inboxMode === 'tickets' ? <div className="grid min-h-[calc(100vh-5.5rem)] gap-3 lg:grid-cols-[300px_minmax(0,1fr)]">
      <aside className="overflow-hidden rounded-xl border bg-white">
        <div className="space-y-2 border-b p-3">
          <div className="flex gap-2">
            <label className="relative min-w-0 flex-1">
              <Search size={14} className="absolute left-2.5 top-2.5 text-slate-400" />
              <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search tickets" className="w-full rounded-lg border py-2 pl-8 pr-2 text-sm" />
            </label>
            <button type="button" onClick={() => void refresh()} disabled={busy} className="rounded-lg border p-2 text-slate-500 hover:bg-slate-50 disabled:opacity-50" aria-label="Refresh inbox" title="Refresh inbox"><RefreshCw size={16}/></button>
          </div>
          <select value={filter} onChange={event => setFilter(event.target.value as TicketFilter)} className="w-full rounded-lg border p-2 text-sm">
            <option value="all">All statuses</option>
            <option value="Open">Open</option>
            <option value="In Progress">In Progress</option>
            <option value="Resolved">Resolved</option>
          </select>
          <p className="text-xs text-slate-500">Ticket list refreshes on demand; an open ticket updates while this tab is visible.</p>
        </div>
        <div className="max-h-[70vh] overflow-y-auto">
          {visible.map(ticket => (
            <button key={ticket.id} type="button" onClick={() => setSelected(ticket)} aria-current={selected?.id === ticket.id ? 'true' : undefined} className={`w-full border-b p-3 text-left hover:bg-slate-50 ${selected?.id === ticket.id ? 'bg-orange-50' : ''}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-xs font-bold text-slate-800">{ticket.userName}</span>
                <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">{ticket.status}</span>
              </div>
              <p className="mt-1 truncate text-sm font-semibold text-slate-700">{ticket.subject}</p>
              <p className="mt-1 truncate text-xs text-slate-400">{ticket.messages.at(-1)?.text}</p>
            </button>
          ))}
          {!visible.length && <p className="p-4 text-sm text-slate-500">No matching tickets.</p>}
        </div>
      </aside>

      <section className="flex min-h-[420px] flex-col overflow-hidden rounded-xl border bg-white">
        {error && <p role="alert" className="border-b border-rose-100 bg-rose-50 px-4 py-2 text-sm text-rose-800">{error}</p>}
        {selected ? <>
          <header className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
            <div className="min-w-0">
              <h2 className="truncate font-bold text-slate-900">{selected.subject}</h2>
              <p className="mt-1 text-xs text-slate-500">{selected.userName} · {selected.id} · {new Date(selected.lastUpdate).toLocaleString()}</p>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
              Status
              <select value={selected.status} disabled={busy} onChange={event => void updateStatus(event.target.value as Ticket['status'])} className="rounded-lg border p-2 text-sm">
                <option value="Open">Open</option>
                <option value="In Progress">In Progress</option>
                <option value="Resolved">Resolved</option>
              </select>
            </label>
          </header>
          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4">
            {selected.messages.map((message, index) => (
              <article key={`${selected.id}-${index}`} className={`flex ${message.sender === 'admin' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] rounded-xl p-3 text-sm ${message.sender === 'admin' ? 'bg-blue-100 text-blue-950' : 'border bg-white text-slate-800'}`}>
                  <p className="mb-1 text-[10px] font-bold uppercase text-slate-500">{message.sender === 'admin' ? 'Staff' : selected.userName} · {new Date(message.date).toLocaleString()}</p>
                  {message.text}
                </div>
              </article>
            ))}
          </div>
          {selected.status !== 'Resolved' && <form onSubmit={send} className="flex gap-2 border-t p-3">
            <input value={reply} onChange={event => setReply(event.target.value)} maxLength={4000} placeholder="Reply to member..." className="min-w-0 flex-1 rounded-lg border p-2.5 text-sm" />
            <button type="submit" disabled={busy || !reply.trim()} className="rounded-lg bg-slate-900 px-4 text-white disabled:opacity-50" aria-label="Send reply"><Send size={17}/></button>
          </form>}
        </> : <div className="grid flex-1 place-items-center p-8 text-center text-sm text-slate-500">Select a ticket to review and reply.</div>}
      </section></div> : <div className="grid min-h-[420px] gap-3 lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="overflow-hidden rounded-xl border bg-white">
          <div className="flex items-center justify-between border-b p-3">
            <div><h2 className="font-bold text-slate-900">Contact messages</h2><p className="text-xs text-slate-500">Refresh to check for new submissions.</p></div>
            <button type="button" onClick={() => void refresh()} disabled={busy} className="rounded-lg border p-2 text-slate-500 disabled:opacity-50" aria-label="Refresh contact messages"><RefreshCw size={16}/></button>
          </div>
          <div className="max-h-[70vh] overflow-y-auto">
            {contacts.map(contact => <button key={contact.id} type="button" onClick={() => setSelectedContact(contact)} aria-current={selectedContact?.id === contact.id ? 'true' : undefined} className={`w-full border-b p-3 text-left hover:bg-slate-50 ${selectedContact?.id === contact.id ? 'bg-orange-50' : ''}`}>
              <div className="flex items-center justify-between gap-2"><span className="truncate text-xs font-bold">{contact.name}</span><span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px]">{contact.status}</span></div>
              <p className="mt-1 truncate text-sm font-semibold text-slate-700">{contact.email}</p>
              <p className="mt-1 truncate text-xs text-slate-400">{contact.message}</p>
            </button>)}
            {!contacts.length && <p className="p-4 text-sm text-slate-500">No contact messages.</p>}
          </div>
        </aside>
        <section className="flex min-h-[420px] flex-col overflow-hidden rounded-xl border bg-white">
          {error && <p role="alert" className="border-b border-rose-100 bg-rose-50 px-4 py-2 text-sm text-rose-800">{error}</p>}
          {selectedContact ? <>
            <header className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
              <div><h2 className="font-bold text-slate-900">{selectedContact.name}</h2><a href={`mailto:${selectedContact.email}`} className="text-sm text-blue-700 underline">{selectedContact.email}</a><p className="mt-1 text-xs text-slate-500">Received {new Date(selectedContact.createdAt).toLocaleString()}</p></div>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">Status<select value={selectedContact.status} disabled={busy} onChange={event => void updateContactStatus(event.target.value as ContactSubmission['status'])} className="rounded-lg border p-2 text-sm"><option>New</option><option>Reviewed</option><option>Resolved</option></select></label>
            </header>
            <div className="flex-1 whitespace-pre-wrap p-5 text-sm text-slate-800">{selectedContact.message}</div>
          </> : <div className="grid flex-1 place-items-center p-8 text-center text-sm text-slate-500">Select a contact message to review.</div>}
        </section>
      </div>}
    </div>
  );
};