import React, { useEffect, useMemo, useState } from 'react';
import { Search, Send } from 'lucide-react';
import type { Ticket } from '../../types';
import { communicationService } from '../../services/communicationService';

export { InboxManagerApi as InboxManager } from './InboxManagerApi';

const LegacyInboxManager: React.FC = () => {
  const [tickets, setTickets] = useState<Ticket[]>([]); const [selected, setSelected] = useState<Ticket | null>(null); const [query, setQuery] = useState(''); const [filter, setFilter] = useState<'all'|'Open'|'In Progress'|'Resolved'>('all'); const [reply, setReply] = useState('');
  useEffect(() => {
    let active = true;
    communicationService.getTickets().then(value => { if (active) setTickets(value); }).catch(console.error);
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!selected) return;
    return communicationService.subscribeToTicket(selected.id, ticket => {
      setSelected(ticket);
      setTickets(current => current.map(item => item.id === ticket.id ? ticket : item));
    });
  }, [selected?.id]);
  const visible = useMemo(() => tickets.filter(ticket => (filter === 'all' || ticket.status === filter) && `${ticket.userName} ${ticket.subject}`.toLowerCase().includes(query.toLowerCase())), [tickets, filter, query]);
  const send = async () => { if (!selected || !reply.trim()) return; const ticket = await communicationService.addTicketMessage(selected.id, reply.trim()); setSelected(ticket); setTickets(await communicationService.getTickets()); setReply(''); };
  return <div className="grid min-h-[calc(100vh-5.5rem)] gap-2 lg:grid-cols-[280px_1fr]"><aside className="overflow-hidden rounded-xl border bg-white"><div className="grid grid-cols-[1fr_110px] gap-1.5 border-b p-2"><label className="relative block"><Search size={14} className="absolute left-2.5 top-2 text-slate-400"/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search tickets" className="w-full rounded-lg border py-1.5 pl-8 pr-2 text-xs"/></label><select value={filter} onChange={event => setFilter(event.target.value as typeof filter)} className="rounded-lg border p-1.5 text-xs"><option value="all">All</option><option>Open</option><option>In Progress</option><option>Resolved</option></select></div><div className="max-h-[calc(100vh-9rem)] overflow-y-auto">{visible.map(ticket => <button key={ticket.id} onClick={() => setSelected(ticket)} className={`w-full border-b p-2.5 text-left ${selected?.id === ticket.id ? 'bg-orange-50' : ''}`}><b className="block truncate text-xs">{ticket.userName}</b><span className="block truncate text-[11px] text-slate-500">{ticket.subject}</span><span className="mt-0.5 inline-block text-[9px] font-bold text-orange-600">{ticket.status}</span></button>)}</div></aside><section className="flex flex-col rounded-xl border bg-white">{selected ? <><header className="border-b p-2.5"><h3 className="text-sm font-black">{selected.subject}</h3><p className="text-[10px] text-slate-500">{selected.userName} · {selected.priority}</p></header><div className="flex-1 space-y-2 overflow-y-auto p-2.5">{selected.messages.map((message,index) => <div key={`${message.date}-${index}`} className={`max-w-[80%] rounded-lg p-2.5 text-xs ${message.sender === 'admin' ? 'ml-auto bg-orange-600 text-white' : 'bg-slate-100'}`}><p>{message.text}</p><span className="mt-1 block text-[9px] opacity-70">{message.date}</span></div>)}</div><div className="flex gap-1.5 border-t p-2.5"><input value={reply} onChange={event => setReply(event.target.value)} onKeyDown={event => event.key === 'Enter' && send()} placeholder="Reply" className="flex-1 rounded-lg border p-2 text-xs"/><button onClick={send} className="rounded-lg bg-orange-600 px-3 text-white"><Send size={15}/></button></div></> : <div className="grid flex-1 place-items-center text-xs text-slate-400">Select a ticket.</div>}</section></div>;
};
