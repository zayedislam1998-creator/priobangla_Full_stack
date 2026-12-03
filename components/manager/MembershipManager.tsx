import { useEffect, useState } from 'react';
import { authService } from '../../services/authService';
import type { User } from '../../types';
import { membershipService, type MemberDocument, type MembershipRequest } from '../../services/membershipService';
import { libraryButton, libraryInput } from '../ui/MediaPicker';
import { PackagesManager } from './PackagesManager';

export function MembershipManager({ notify }: { notify: (message: string, type?: 'success' | 'error' | 'info') => void }) {
  const [view, setView] = useState<'requests' | 'packages' | 'members'>('requests');
  const [requests, setRequests] = useState<MembershipRequest[]>([]);
  const [docs, setDocs] = useState<MemberDocument[]>([]);
  const [account, setAccount] = useState('');
  const [cursor, setCursor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    membershipService.listRequests().then(page => { if (active) { setRequests(page.items); setCursor(page.cursor); } })
      .catch(cause => { if (active) setError(cause.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function run(operation: () => Promise<void>) {
    setBusy(true); setError('');
    try { await operation(); } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }

  return <section className="space-y-4 rounded-2xl border bg-white p-5">
    <div className="flex gap-2"><button type="button" className={libraryButton} aria-pressed={view === 'requests'} onClick={() => setView('requests')}>Applications and renewals</button><button type="button" className={libraryButton} aria-pressed={view === 'members'} onClick={() => setView('members')}>Members</button><button type="button" className={libraryButton} aria-pressed={view === 'packages'} onClick={() => setView('packages')}>Packages</button></div>
    {view === 'packages' ? <PackagesManager notify={notify}/> : view === 'members' ? <MembersDirectory/> : <>
      {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
      {loading ? <p className="text-sm text-slate-500">Loading membership requests…</p> : !requests.length && !error ? <p className="text-sm text-slate-500">No membership requests yet.</p> : null}
      <div className="space-y-2">{requests.map(request => <article key={request.id} className="space-y-2 rounded-lg border p-3">
        <p className="font-bold">{request.account?.profile?.displayName || request.account?.email}</p>
        <p className="break-all text-sm">{request.account?.email} · {request.plan.name} · {request.kind === 'RENEWAL' ? 'Renewal' : 'New membership'} · {request.status.replace('_', ' ').toLowerCase()}</p>
        <div className="flex flex-wrap gap-1">
          <button className={libraryButton} disabled={busy} type="button" onClick={() => void run(async () => { setDocs(await membershipService.documents(request.accountId)); setAccount(request.accountId); })}>Private documents</button>
          {['SUBMITTED', 'IN_REVIEW'].includes(request.status) && (['APPROVED', 'REJECTED'] as const).map(decision => <button key={decision} className={libraryButton} disabled={busy} type="button" onClick={() => void run(async () => {
            const updated = await membershipService.decide(request.id, decision);
            setRequests(current => current.map(item => item.id === request.id ? updated : item));
            notify(decision === 'APPROVED' ? 'Membership request approved.' : 'Membership request declined.');
          })}>{decision === 'APPROVED' ? 'Approve' : 'Decline'}</button>)}
        </div>
        {account === request.accountId && <div className="space-y-1">{docs.length ? docs.map(doc => <a key={doc.id} href={doc.url} download className="block break-all text-sm text-orange-800">{doc.name}</a>) : <p className="text-sm">No private documents.</p>}</div>}
      </article>)}</div>
      {cursor && <button type="button" disabled={busy} className={libraryButton} onClick={() => void run(async () => { const page = await membershipService.listRequests(cursor); setRequests(current => [...current, ...page.items]); setCursor(page.cursor); })}>Load more requests</button>}
    </>}
  </section>;
}


function MembersDirectory() {
  const [members, setMembers] = useState<User[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    authService.getAllUsers().then(rows => { if (live) setMembers(rows); })
      .catch(cause => { if (live) setError(cause.message); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, []);
  const term = query.trim().toLowerCase();
  const matches = members.filter(member => [member.name, member.email, member.membershipId].some(field => field.toLowerCase().includes(term)));
  return <div className="space-y-3">
    <label className="block max-w-sm text-sm font-semibold">Find a member<input type="search" className={libraryInput} value={query} onChange={event => setQuery(event.target.value)}/></label>
    {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
    {loading && <p role="status" className="text-sm text-slate-600">Loading members…</p>}
    {!loading && !error && !matches.length && <p className="text-sm text-slate-600">No matching members.</p>}
    <ul className="grid gap-2 md:grid-cols-2">{matches.map(member => <li key={member.id} className="min-w-0 rounded-lg border p-3">
      <p className="font-bold">{member.name}</p><p className="break-all text-sm text-slate-600">{member.email}</p>
      <p className="text-sm text-slate-700">{member.status}{member.membershipId && ' · ' + member.membershipId}</p>
      {member.renewalDate && <p className="text-xs text-slate-500">Valid until {new Date(member.renewalDate).toLocaleDateString()}</p>}
    </li>)}</ul>
  </div>;
}
