import { useRef, useState } from 'react';
import { applicationStatusLabel, type ApplicationStatus, type ProjectRecord } from '../../domain/projects';
import { projectApplicationService } from '../../services/projectApplicationService';
import { libraryButton, libraryInput, libraryPrimary } from '../ui/MediaPicker';

export function ProjectApplicationForm({ project }: { project: ProjectRecord }) {
  const [receipt, setReceipt] = useState<{id: string; status: ApplicationStatus}>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const reference = useRef(crypto.randomUUID());
  if (!project.acceptingApplications) return <p className="text-sm text-slate-600">Applications are currently closed.</p>;
  if (receipt) return <section className="space-y-2 rounded-xl bg-emerald-50 p-4 text-emerald-900" role="status">
    <h3 className="font-bold">Application received</h3>
    <p className="text-sm">Status: {applicationStatusLabel[receipt.status]}. Keep this reference to check your application using the same email address.</p>
    <code className="block select-all break-all rounded bg-white p-2 text-xs">{receipt.id}</code>
  </section>;

  return <form className="space-y-3" onSubmit={async event => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setBusy(true); setError('');
    try {
      setReceipt(await projectApplicationService.submit(project.slug, {
        reference: reference.current, name: String(values.get('name') ?? ''), email: String(values.get('email') ?? ''),
        phone: String(values.get('phone') ?? ''), location: String(values.get('location') ?? ''), consent: values.get('consent') === 'on',
      }));
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }}>
    <h3 className="text-base font-bold">Apply to this project</h3>
    <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm font-semibold">Full name<input name="name" required maxLength={160} autoComplete="name" className={libraryInput + ' mt-1'}/></label>
      <label className="text-sm font-semibold">Email address<input type="email" name="email" required maxLength={254} autoComplete="email" className={libraryInput + ' mt-1'}/></label>
      <label className="text-sm font-semibold">Phone (optional)<input type="tel" name="phone" maxLength={50} autoComplete="tel" className={libraryInput + ' mt-1'}/></label>
      <label className="text-sm font-semibold">City or area (optional)<input name="location" maxLength={180} autoComplete="address-level2" className={libraryInput + ' mt-1'}/></label>
      <label className="flex items-start gap-2 text-sm text-slate-600 sm:col-span-2"><input name="consent" type="checkbox" required className="mt-1"/>I agree that Prio Bangla may use these details to review and contact me about this application.</label>
    </fieldset>
    {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
    <button type="submit" className={libraryPrimary} disabled={busy}>{busy ? 'Submitting…' : 'Submit application'}</button>
  </form>;
}

export function ProjectStatusForm() {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<ApplicationStatus>();
  const [error, setError] = useState('');
  return <details className="rounded-xl border bg-white p-4">
    <summary className="cursor-pointer font-semibold text-slate-900">Check application status</summary>
    <form className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={async event => {
      event.preventDefault();
      const values = new FormData(event.currentTarget);
      setBusy(true); setStatus(undefined); setError('');
      try { setStatus((await projectApplicationService.status(String(values.get('reference')).trim(), String(values.get('email')))).status); }
      catch (cause) { setError((cause as Error).message); }
      finally { setBusy(false); }
    }}>
      <label className="text-sm font-semibold">Application reference<input name="reference" required maxLength={36} className={libraryInput + ' mt-1'}/></label>
      <label className="text-sm font-semibold">Email address<input name="email" type="email" required maxLength={254} className={libraryInput + ' mt-1'}/></label>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2"><button type="submit" className={libraryButton} disabled={busy}>{busy ? 'Checking…' : 'Check status'}</button>
        {status && <p role="status" className="text-sm font-semibold text-slate-800">{applicationStatusLabel[status]}</p>}
        {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}</div>
    </form>
  </details>;
}
