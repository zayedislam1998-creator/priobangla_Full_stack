import { MembershipPanel } from './MembershipPanel';

import React, { useState, useEffect, useRef } from 'react';
import { User as UserType, Application, PaymentRecord, MembershipPackage, Notification, Ticket, DirectMessage, CommunityContact } from '../types';
import { 
  User, Settings, FileText, Bell, LogOut, LayoutDashboard, 
  Calendar, Award, Clock, AlertCircle, Edit, Save, Camera,
  CreditCard, Download, ExternalLink, ShieldCheck, QrCode, Crown, Check, X,
  MessageSquare, Phone, Video, Send, Plus, Search, ChevronRight
} from 'lucide-react';
import { communicationService } from '../services/communicationService';

interface UserDashboardProps {
  user: UserType;
  onLogout: () => void;
}

const UserDashboard: React.FC<UserDashboardProps> = ({ user, onLogout }) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'id_card' | 'plan' | 'community' | 'support' | 'settings' | 'documents' | 'applications'>('overview');
  const [currentUser, setCurrentUser] = useState(user);
  const [showNotifications, setShowNotifications] = useState(false);
  const [liveNotifications, setLiveNotifications] = useState<Notification[]>(user.notifications || []);
  
  const unreadCount = liveNotifications.filter(item => !item.read).length;

  // Community State
  const [onlineUsers, setOnlineUsers] = useState<CommunityContact[]>([]);
  const [selectedChatUser, setSelectedChatUser] = useState<CommunityContact | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const chatEndRef = useRef<HTMLDivElement>(null);
  
  // Support State
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [newTicket, setNewTicket] = useState({ subject: '', message: '' });
  const [ticketReply, setTicketReply] = useState('');
  const [isCreatingTicket, setIsCreatingTicket] = useState(false);
  const [communicationError, setCommunicationError] = useState('');
  const [savingCommunication, setSavingCommunication] = useState(false);

  // Community members are only needed after the Community workspace is opened.
  useEffect(() => {
    if (activeTab !== 'community') return;
    let live = true;
    communicationService.getContacts().then(contacts => {
      if (live) setOnlineUsers(contacts);
    }).catch(console.error);
    return () => { live = false; };
  }, [activeTab, user.id]);

  // The ticket list is fetched on demand when support is opened.
  useEffect(() => {
    if (activeTab !== 'support') return;
    let live = true;
    communicationService.getTickets().then(value => {
      if (live) {
        setTickets(value);
        setSelectedTicket(current => current ? value.find(ticket => ticket.id === current.id) ?? null : null);
      }
    }).catch(error => { if (live) setCommunicationError(error.message); });
    return () => { live = false; };
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== 'support' || !selectedTicket) return;
    return communicationService.subscribeToTicket(selectedTicket.id, ticket => {
      setSelectedTicket(ticket);
      setTickets(current => current.map(item => item.id === ticket.id ? ticket : item));
    });
  }, [activeTab, selectedTicket?.id]);

  // Chat Subscription (Only when user selected)
  useEffect(() => {
      if (activeTab === 'community' && selectedChatUser) {
          setMessages([]);
          const unsubscribeChat = communicationService.subscribeToMessages(selectedChatUser.id, (msgs) => {
              setMessages(msgs);
          });
          return () => unsubscribeChat();
      }
  }, [activeTab, selectedChatUser, user.id]);

  useEffect(() => {
      if (activeTab === 'community') chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeTab, messages]);

  const handleLogout = () => {
    onLogout();
  };

  const handleUpgrade = async (pkgId: string) => {
      setCommunicationError(`Online checkout for package "${pkgId}" is not enabled yet.`);
  };

  // Chat Functions
  const handleSendMessage = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!chatInput.trim() || !selectedChatUser) return;
      setSavingCommunication(true);
      setCommunicationError('');
      try {
          const otherUserId = selectedChatUser.id;
          await communicationService.sendMessage(otherUserId, chatInput.trim());
          setChatInput('');
          setMessages(await communicationService.getMessages(otherUserId));
      } catch (error) {
          setCommunicationError(error instanceof Error ? error.message : 'Message could not be sent.');
      } finally {
          setSavingCommunication(false);
      }
  };

  // Support Functions
  const handleCreateTicket = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!newTicket.subject.trim() || !newTicket.message.trim()) return;
      setSavingCommunication(true);
      setCommunicationError('');
      try {
          const ticket = await communicationService.createTicket({ subject: newTicket.subject.trim(), message: newTicket.message.trim() });
          setTickets(current => [ticket, ...current]);
          setSelectedTicket(ticket);
          setNewTicket({ subject: '', message: '' });
          setIsCreatingTicket(false);
      } catch (error) {
          setCommunicationError(error instanceof Error ? error.message : 'Ticket could not be created.');
      } finally {
          setSavingCommunication(false);
      }
  };

  const handleTicketReply = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!selectedTicket || !ticketReply.trim()) return;
      setSavingCommunication(true);
      setCommunicationError('');
      try {
          const updated = await communicationService.addTicketMessage(selectedTicket.id, ticketReply.trim());
          setSelectedTicket(updated);
          setTickets(current => current.map(ticket => ticket.id === updated.id ? updated : ticket));
          setTicketReply('');
      } catch (error) {
          setCommunicationError(error instanceof Error ? error.message : 'Reply could not be sent.');
      } finally {
          setSavingCommunication(false);
      }
  };

  const renderContent = () => {
    if (['overview', 'id_card', 'plan', 'documents', 'applications', 'settings'].includes(activeTab)) return <MembershipPanel user={user} view={activeTab} onProfile={setCurrentUser}/>;
    switch (activeTab) {
      case 'community':
          return (
              <div className="h-[600px] bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden flex animate-in fade-in">
                  {/* Sidebar List */}
                  <div className={`w-full md:w-80 border-r border-slate-100 flex flex-col ${selectedChatUser ? 'hidden md:flex' : 'flex'}`}>
                      <div className="p-4 border-b border-slate-100 bg-slate-50">
                          <h3 className="font-bold text-slate-800 mb-2">Community Members</h3>
                          <div className="relative">
                              <Search className="absolute left-3 top-2.5 text-slate-400" size={14}/>
                              <input placeholder="Search..." className="w-full pl-9 py-2 bg-white border border-slate-200 rounded-lg text-sm" />
                          </div>
                      </div>
                      <div className="flex-1 overflow-y-auto">
                          {onlineUsers.map(u => (
                              <div 
                                key={u.id} 
                                onClick={() => setSelectedChatUser(u)}
                                className={`p-4 flex items-center cursor-pointer hover:bg-slate-50 transition-colors ${selectedChatUser?.id === u.id ? 'bg-slate-50 border-r-4 border-orange-500' : ''}`}
                              >
                                  <div className="relative mr-3">
                                      <img src={u.avatar} className="w-10 h-10 rounded-full" alt="" />
                                      {/* Simplified Online Status for now */}
                                      <span className="absolute bottom-0 right-0 w-3 h-3 bg-green-500 border-2 border-white rounded-full"></span>
                                  </div>
                                  <div>
                                      <h4 className="font-bold text-sm text-slate-800">{u.name}</h4>
                                      <p className="text-xs text-slate-500 truncate">{u.role}</p>
                                  </div>
                              </div>
                          ))}
                      </div>
                  </div>

                  {/* Chat Area */}
                  <div className={`flex-1 flex flex-col bg-slate-50 ${!selectedChatUser ? 'hidden md:flex' : 'flex'}`}>
                      {selectedChatUser ? (
                          <>
                              <div className="p-4 bg-white border-b border-slate-200 flex justify-between items-center shadow-sm">
                                  <div className="flex items-center">
                                      <button onClick={() => setSelectedChatUser(null)} className="md:hidden mr-3"><ChevronRight className="rotate-180"/></button>
                                      <img src={selectedChatUser.avatar} className="w-10 h-10 rounded-full mr-3" alt="" />
                                      <div>
                                          <h3 className="font-bold text-slate-800">{selectedChatUser.name}</h3>
                                          <span className="text-xs text-green-600 font-bold flex items-center"><span className="w-1.5 h-1.5 bg-green-500 rounded-full mr-1"></span> Online</span>
                                      </div>
                                  </div>
                                  <div className="flex items-center gap-2">
                                      <span className="text-xs text-slate-500">Calls unavailable</span>
                                      <button type="button" disabled aria-label="Voice calls unavailable" title="Voice calls are unavailable." className="p-2 rounded-full text-slate-400 disabled:cursor-not-allowed"><Phone size={20}/></button>
                                      <button type="button" disabled aria-label="Video calls unavailable" title="Video calls are unavailable." className="p-2 rounded-full text-slate-400 disabled:cursor-not-allowed"><Video size={20}/></button>
                                  </div>
                              </div>

                              {communicationError && <p role="alert" className="px-4 pt-3 text-sm text-rose-700">{communicationError}</p>}
                              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                                  {messages.map(m => {
                                      const isMe = m.fromId === user.id;
                                      return (
                                          <div key={m.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                                              <div className={`max-w-[70%] p-3 rounded-2xl text-sm ${isMe ? 'bg-orange-600 text-white rounded-br-none' : 'bg-white text-slate-800 border border-slate-200 rounded-bl-none shadow-sm'}`}>
                                                  {m.text}
                                              </div>
                                          </div>
                                      )
                                  })}
                                  <div ref={chatEndRef} />
                              </div>

                              <form onSubmit={handleSendMessage} className="p-4 bg-white border-t border-slate-200 flex gap-2">
                                  <input 
                                    value={chatInput} 
                                    onChange={e => setChatInput(e.target.value)} 
                                    maxLength={4000}
                                    placeholder="Type a message..." 
                                    className="flex-1 p-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/50"
                                  />
                                  <button type="submit" disabled={savingCommunication || !chatInput.trim()} className="p-3 bg-orange-600 text-white rounded-xl hover:bg-orange-700 transition-colors disabled:opacity-50"><Send size={20}/></button>
                              </form>
                          </>
                      ) : (
                          <div className="flex-1 flex flex-col items-center justify-center text-slate-400">
                              <MessageSquare size={48} className="mb-4 opacity-20" />
                              <p>Select a member to start chatting</p>
                          </div>
                      )}
                  </div>
              </div>
          );

      case 'support':
          return (
              <div className="space-y-6 animate-in fade-in">
                  <div className="flex justify-between items-center">
                      <h2 className="text-2xl font-bold text-slate-800">Support Tickets</h2>
                      <button onClick={() => setIsCreatingTicket(true)} className="bg-slate-900 text-white px-4 py-2 rounded-xl font-bold text-sm flex items-center">
                          <Plus size={16} className="mr-2"/> New Ticket
                      </button>
                  </div>

                  {isCreatingTicket && (
                      <div className="bg-orange-50 border border-orange-100 p-6 rounded-2xl animate-in slide-in-from-top-2">
                          <h3 className="font-bold text-lg mb-4">Create New Ticket</h3>
                          <form onSubmit={handleCreateTicket} className="space-y-4">
                              <input 
                                placeholder="Subject" 
                                className="w-full p-3 rounded-xl border-none shadow-sm"
                                maxLength={160}
                                value={newTicket.subject}
                                onChange={e => setNewTicket({...newTicket, subject: e.target.value})}
                              />
                              <textarea 
                                placeholder="Describe your issue..." 
                                rows={4} 
                                className="w-full p-3 rounded-xl border-none shadow-sm"
                                maxLength={4000}
                                value={newTicket.message}
                                onChange={e => setNewTicket({...newTicket, message: e.target.value})}
                              />
                              <div className="flex gap-2">
                                  <button type="submit" disabled={savingCommunication} className="bg-orange-600 text-white px-6 py-2 rounded-lg font-bold disabled:opacity-50">Submit</button>
                                  <button type="button" onClick={() => setIsCreatingTicket(false)} className="bg-white text-slate-600 px-6 py-2 rounded-lg font-bold border border-slate-200">Cancel</button>
                              </div>
                          </form>
                      </div>
                  )}

                  {communicationError && <p role="alert" className="text-sm text-rose-700">{communicationError}</p>}
                  <div className="grid gap-4 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
                      <div className="space-y-3">
                          {tickets.length === 0 && <p className="rounded-2xl bg-white p-6 text-slate-500">No tickets found.</p>}
                          {tickets.map(ticket => (
                              <button key={ticket.id} type="button" onClick={() => setSelectedTicket(ticket)} aria-current={selectedTicket?.id === ticket.id ? 'true' : undefined} className={`w-full rounded-2xl border bg-white p-5 text-left shadow-sm transition-colors ${selectedTicket?.id === ticket.id ? 'border-orange-400 ring-2 ring-orange-100' : 'border-slate-100 hover:border-slate-300'}`}>
                                  <div className="mb-2 flex items-center justify-between gap-2">
                                      <span className={`rounded px-2 py-0.5 text-xs font-bold uppercase ${ticket.status === 'Open' ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-600'}`}>{ticket.status}</span>
                                      <span className="text-xs text-slate-400">{new Date(ticket.lastUpdate).toLocaleString()}</span>
                                  </div>
                                  <h3 className="font-bold text-slate-800">{ticket.subject}</h3>
                                  <p className="mt-1 truncate text-xs text-slate-400">{ticket.messages.at(-1)?.text}</p>
                              </button>
                          ))}
                      </div>
                      {selectedTicket ? (
                          <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm" aria-label="Selected support ticket">
                              <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
                                  <div>
                                      <h3 className="text-lg font-bold text-slate-800">{selectedTicket.subject}</h3>
                                      <p className="text-xs text-slate-400">{selectedTicket.id} · Updated {new Date(selectedTicket.lastUpdate).toLocaleString()}</p>
                                  </div>
                                  <span className="rounded bg-slate-100 px-2 py-1 text-xs font-bold text-slate-600">{selectedTicket.status}</span>
                              </div>
                              <div className="mb-4 max-h-80 space-y-3 overflow-y-auto rounded-xl bg-slate-50 p-4">
                                  {selectedTicket.messages.map((message, index) => (
                                      <div key={`${selectedTicket.id}-${index}`} className={`flex ${message.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                                          <div className={`max-w-[85%] rounded-xl p-3 text-sm ${message.sender === 'user' ? 'border border-slate-200 bg-white text-slate-800' : 'bg-blue-50 text-blue-800'}`}>
                                              <p className="mb-1 text-xs font-bold opacity-60">{message.sender === 'user' ? 'You' : 'Support'} · {new Date(message.date).toLocaleString()}</p>
                                              {message.text}
                                          </div>
                                      </div>
                                  ))}
                              </div>
                              {selectedTicket.status === 'Resolved' ? <p className="text-sm text-slate-500">This ticket is resolved. Contact support if you need it reopened.</p> : (
                                  <form onSubmit={handleTicketReply} className="flex gap-2">
                                      <input value={ticketReply} onChange={event => setTicketReply(event.target.value)} maxLength={4000} placeholder="Reply to support..." className="min-w-0 flex-1 rounded-xl border border-slate-200 p-3 text-sm" />
                                      <button type="submit" disabled={savingCommunication || !ticketReply.trim()} className="rounded-xl bg-slate-900 px-4 text-white disabled:opacity-50"><Send size={18}/></button>
                                  </form>
                              )}
                          </section>
                      ) : <div className="grid min-h-48 place-items-center rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-sm text-slate-400">Select a ticket to read and reply.</div>}
                  </div>
              </div>
          );

      default: return null;
    }
  }

  return (
    <>
        <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="flex flex-col lg:flex-row gap-8">
            
            {/* Sidebar */}
            <div className="w-full lg:w-72 shrink-0 space-y-6">
            {/* User Mini Card */}
            <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 text-center">
                <div className="w-20 h-20 mx-auto rounded-full p-1 bg-gradient-to-tr from-orange-400 to-red-500 mb-3">
                    {currentUser.avatar ? <img src={currentUser.avatar} alt="" className="w-full h-full rounded-full object-cover border-2 border-white"/> : <span className="grid h-full place-items-center rounded-full bg-white font-black text-orange-700">{currentUser.name.slice(0,1).toUpperCase()}</span>}
                </div>
                <h2 className="font-black text-slate-800 text-xl">{currentUser.name}</h2>
                <p className="text-slate-500 text-sm mb-3">{currentUser.email}</p>
                <span className="px-3 py-1 bg-slate-100 text-slate-600 rounded-full text-xs font-bold">{currentUser.role}</span>
            </div>

            {/* Navigation */}
            <nav className="bg-white p-4 rounded-3xl shadow-sm border border-slate-100 space-y-2">
                {[
                { id: 'overview', label: 'Overview', icon: <LayoutDashboard size={18}/> },
                { id: 'community', label: 'Community & Chat', icon: <MessageSquare size={18}/> },
                { id: 'support', label: 'Support Tickets', icon: <Phone size={18}/> },
                { id: 'plan', label: 'My Plan', icon: <Crown size={18}/> },
                { id: 'id_card', label: 'Membership Card', icon: <CreditCard size={18}/> },
                { id: 'applications', label: 'Applications', icon: <FileText size={18}/> },
                { id: 'documents', label: 'Documents', icon: <FileText size={18}/> },
                { id: 'settings', label: 'Settings', icon: <Settings size={18}/> },
                ].map(item => (
                <button 
                    key={item.id}
                    onClick={() => setActiveTab(item.id as any)}
                    className={`w-full flex items-center p-3 rounded-xl font-bold text-sm transition-all ${
                    activeTab === item.id 
                    ? 'bg-slate-900 text-white shadow-lg' 
                    : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                >
                    <span className="mr-3">{item.icon}</span> {item.label}
                </button>
                ))}
                
                <div className="pt-4 mt-4 border-t border-slate-100">
                <button 
                    onClick={handleLogout}
                    className="w-full flex items-center p-3 rounded-xl font-bold text-sm text-red-500 hover:bg-red-50 transition-colors"
                >
                    <LogOut size={18} className="mr-3" /> Sign Out
                </button>
                </div>
            </nav>
            </div>

            {/* Main Content */}
            <div className="flex-1">
            <div className="mb-8 flex justify-between items-end">
                <div>
                    <h1 className="text-3xl font-black text-slate-900 capitalize">{activeTab.replace('_', ' ')}</h1>
                    <p className="text-slate-500">Welcome back, {currentUser.name}</p>
                </div>
                <div className="relative">
                    <button onClick={() => setShowNotifications(!showNotifications)} className="relative p-2 rounded-full hover:bg-slate-100 transition-colors">
                        <Bell className="text-slate-400 hover:text-primary" />
                        {unreadCount > 0 && <span className="absolute top-0 right-0 w-3 h-3 bg-red-500 rounded-full border-2 border-slate-100"></span>}
                    </button>
                    
                    {/* Notification Dropdown */}
                    {showNotifications && (
                        <div className="absolute right-0 top-12 w-80 bg-white rounded-2xl shadow-2xl border border-slate-100 z-50 overflow-hidden animate-in fade-in zoom-in-95">
                            <div className="p-4 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
                                <h4 className="font-bold text-slate-800">Notifications</h4>
                                <button onClick={() => setShowNotifications(false)}><X size={16} className="text-slate-400"/></button>
                            </div>
                            <div className="max-h-80 overflow-y-auto">
                                {liveNotifications.length === 0 && <p className="p-4 text-center text-sm text-slate-400">No notifications.</p>}
                                {liveNotifications.map(n => (
                                    <div key={n.id} className="p-4 border-b border-slate-50 hover:bg-slate-50 transition-colors">
                                        <p className="text-sm font-bold text-slate-800">{n.title}</p>
                                        <p className="text-xs text-slate-500 mt-1">{n.message}</p>
                                        <p className="text-[10px] text-slate-400 mt-2 text-right">{n.date}</p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>
            {renderContent()}
            </div>

        </div>
        </div>
    </>
  );
};

export default UserDashboard;
