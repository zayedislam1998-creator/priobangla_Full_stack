import { useEffect, useState } from 'react';
import type { MembershipPackage, User } from '../types';
import { authService } from '../services/authService';
import { membershipService, type MemberDocument, type MembershipRequest } from '../services/membershipService';
import { libraryButton, libraryInput, libraryPrimary } from './ui/MediaPicker';

export function MembershipPanel({ user, view, onProfile }: { user: User; view: string; onProfile: (user: User) => void }) {
  const [member, setMember] = useState(user);
  const [requests, setRequests] = useState<MembershipRequest[]>([]);
  const [plans, setPlans] = useState<MembershipPackage[]>([]);
  const [planId, setPlanId] = useState('');
  const [docs, setDocs] = useState<MemberDocument[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, reload] = useState(0);

  useEffect(() => {
    let active = true;
    setError(''); setNotice('');
    membershipService.current().then(result => {
      if (active) { setMember(result.member); setRequests(result.requests); }
    }).catch(cause => { if (active) setError(cause.message); });
    if (view === 'plan' || view === 'overview') authService.getPackages().then(items => {
      if (active) setPlans(items);
    }).catch(cause => { if (active) setError(cause.message); });
    if (view === 'documents') membershipService.documents().then(items => { if (active) setDocs(items); }).catch(cause => { if (active) setError(cause.message); });
    return () => { active = false; };
  }, [view, revision]);

  async function run(operation: () => Promise<unknown>, success: string) {
    setBusy(true); setError(''); setNotice('');
    try {
      await operation();
      setNotice(success);
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }

  const pending = requests.some(item => item.status === 'SUBMITTED' || item.status === 'IN_REVIEW');
  const term = member.renewalDate ? new Date(member.renewalDate).toLocaleDateString() : member.membershipId ? 'No expiry' : 'Available after approval';
  const requestsList = <ul className="space-y-2">{requests.map(item => <li className="rounded-lg border p-3 text-sm" key={item.id}><strong>{item.plan.name}</strong> · {item.kind === 'RENEWAL' ? 'Renewal' : 'New membership'} · {item.status.replace('_', ' ').toLowerCase()}</li>)}</ul>;
  return <section className="space-y-4 rounded-2xl border bg-white p-5">
    {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
    {notice && <p role="status" className="text-sm text-emerald-800">{notice}</p>}
    {view === 'settings' ? <form key={member.id} className="grid max-w-xl gap-3" onSubmit={event => {
      event.preventDefault(); const fields = new FormData(event.currentTarget);
      void run(async () => {
        const updated = await authService.updateProfile({ ...member, name: String(fields.get('name')), phone: String(fields.get('phone')), address: String(fields.get('address')) });
        setMember(updated); onProfile(updated);
      }, 'Profile saved.');
    }}>
      <h2 className="text-lg font-bold">Profile</h2><p className="text-sm text-slate-600">{member.email}</p>
      <label className="text-sm font-semibold">Name<input key={member.name} className={libraryInput} required name="name" maxLength={160} defaultValue={member.name}/></label>
      <label className="text-sm font-semibold">Phone<input key={member.phone ?? 'phone'} className={libraryInput} type="tel" name="phone" maxLength={50} defaultValue={member.phone ?? ''}/></label>
      <label className="text-sm font-semibold">Address<input key={member.address ?? 'address'} className={libraryInput} name="address" maxLength={300} defaultValue={member.address ?? ''}/></label>
      <button className={libraryPrimary} disabled={busy} type="submit">Save profile</button>
    </form> : view === 'documents' ? <div className="space-y-3">
      <h2 className="text-lg font-bold">Private documents</h2><p className="text-sm text-slate-600">PDF, JPEG or PNG, up to 20 MB.</p>
      <input aria-label="Upload private document" type="file" accept=".pdf,.jpg,.jpeg,.png" disabled={busy} onChange={event => {
        const file = event.currentTarget.files?.[0]; event.currentTarget.value = '';
        if (file) void run(async () => { const item = await membershipService.upload(file); setDocs(current => [item, ...current]); }, 'Document uploaded.');
      }}/>
      {docs.length ? <ul className="space-y-2">{docs.map(doc => <li className="rounded-lg border p-2" key={doc.id}><a className="break-all text-sm font-semibold text-orange-800" href={doc.url} download>{doc.name}</a></li>)}</ul> : <p className="text-sm text-slate-500">No documents yet.</p>}
    </div> : view === 'applications' ? <div className="space-y-3"><h2 className="text-lg font-bold">Membership applications</h2>{requests.length ? requestsList : <p className="text-sm text-slate-500">No applications yet.</p>}<button type="button" className={libraryButton} onClick={() => reload(value => value + 1)}>Refresh status</button></div>
    : <div className="space-y-4">
      <h2 className="text-lg font-bold">{view === 'id_card' ? 'Membership ID' : 'Membership'}</h2>
      <p className="text-sm">Status: <strong>{member.status}</strong></p>
      <p className="text-sm">Member ID: <strong>{member.membershipId || 'Available after approval'}</strong></p>
      <p className="text-sm">Valid until: <strong>{term}</strong></p>
      {view !== 'id_card' && (pending ? <p className="text-sm text-slate-600">Your request is awaiting review.</p> : member.membershipId && !member.renewalDate ? null : plans.length ?
        <form className="grid max-w-lg gap-2" onSubmit={event => {
          event.preventDefault();
          void run(async () => { await membershipService.apply(planId); setRequests((await membershipService.current()).requests); }, 'Request submitted.');
        }}>
          <label className="text-sm font-semibold">Membership package<select className={libraryInput} required value={planId} onChange={event => setPlanId(event.target.value)}><option value="">Choose a package</option>{plans.map(plan => <option key={plan.id} value={plan.id}>{plan.name} · {plan.price.toFixed(2)} · {plan.billingCycle}</option>)}</select></label>
          <label className="flex gap-2 text-sm"><input required type="checkbox"/> I agree to submit my details for membership review.</label>
          <button type="submit" className={libraryPrimary} disabled={busy || !planId}>{member.membershipId ? 'Request renewal' : 'Apply for membership'}</button>
        </form> : <p className="text-sm text-slate-500">Membership packages are currently unavailable.</p>)}
    </div>}
  </section>;
}
