import React, { useEffect, useState } from 'react';
import { Package, Pencil, Plus, Trash2 } from 'lucide-react';
import type { MembershipPackage } from '../../types';
import { authService } from '../../services/authService';

interface Props { notify: (message: string, type?: 'success' | 'info' | 'error') => void }
const blank: Omit<MembershipPackage, 'id' | 'features'> & {features: string} = { name:'',price:0,billingCycle:'Yearly',maxEvents:10,features:'',colorTheme:'orange' };

export const PackagesManager: React.FC<Props> = ({ notify }) => {
  const [packages, setPackages] = useState<MembershipPackage[]>([]);
  const [draft, setDraft] = useState(blank);
  const [editingId, setEditingId] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [busy, setBusy] = useState('');
  useEffect(() => { authService.getPackages().then(setPackages).catch(() => notify('Packages could not be loaded.', 'error')); }, []);

  const create = async () => {
    if (!draft.name.trim()) return notify('Package name is required.', 'error');
    setBusy('create');
    try {
      const item: MembershipPackage = { id: editingId, name: draft.name.trim(), price: Number(draft.price), billingCycle: draft.billingCycle, maxEvents: Number(draft.maxEvents), features: draft.features.split('\n').map(value => value.trim()).filter(Boolean), colorTheme: draft.colorTheme };
      if (editingId) await authService.updatePackage(item); else await authService.createPackage(item);
      setPackages(await authService.getPackages()); setDraft(blank); setShowCreate(false); notify(editingId ? 'Package updated.' : 'Package created.'); setEditingId('');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Package could not be created.', 'error');
    } finally { setBusy(''); }
  };

  const removePackage = async (item: MembershipPackage) => {
    if (!window.confirm(`Retire package "${item.name}"?`)) return;
    setBusy(item.id);
    try { await authService.deletePackage(item.id); setPackages(await authService.getPackages()); notify('Package retired.', 'info'); }
    catch (error) { notify(error instanceof Error ? error.message : 'Package could not be deleted.', 'error'); }
    finally { setBusy(''); }
  };
  return <div className="space-y-2">
    <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
      <h2 className="px-3 text-sm font-bold">Packages</h2>
      <button onClick={() => { setShowCreate(value => !value); setEditingId(''); setDraft(blank); }} className="btn-primary shrink-0"><Plus size={15}/>{showCreate ? 'Close form' : 'New package'}</button>
    </div>
    {showCreate && <div className="grid gap-2 rounded-xl border bg-white p-3 md:grid-cols-2 xl:grid-cols-4">
      <label><span className="label">Name</span><input className="input" value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
      <label><span className="label">Price</span><input className="input" type="number" min="0" value={draft.price} onChange={e=>setDraft({...draft,price:Number(e.target.value)})}/></label>
      <label><span className="label">Billing cycle</span><select className="input" value={draft.billingCycle} onChange={e=>setDraft({...draft,billingCycle:e.target.value as typeof draft.billingCycle})}><option>Monthly</option><option>Yearly</option><option>One-time</option></select></label>
      <label><span className="label">Maximum events</span><input className="input" type="number" min="0" value={draft.maxEvents} onChange={e=>setDraft({...draft,maxEvents:Number(e.target.value)})}/></label>
      <label className="md:col-span-2 xl:col-span-4"><span className="label">Features (one per line)</span><textarea className="input" rows={3} value={draft.features} onChange={e=>setDraft({...draft,features:e.target.value})}/></label>
      <button disabled={busy === 'create'} className="btn-primary md:col-span-2 xl:col-span-4 disabled:opacity-50" onClick={create}><Plus size={17}/>{busy === 'create' ? 'Creating…' : 'Create Package'}</button>
    </div>}
    <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
      {packages.map(item=><article key={item.id} className="flex items-start gap-3 rounded-xl border bg-white p-3 shadow-sm"><Package className="mt-0.5 shrink-0 text-orange-600" size={19}/><div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-2"><div><h3 className="text-sm font-black">{item.name}</h3><p className="text-base font-black text-orange-600">${item.price}<span className="text-[10px] font-medium text-slate-400"> / {item.billingCycle}</span></p></div><div className="flex gap-1"><button type="button" disabled={Boolean(busy)} className="rounded border p-1" aria-label={`Edit ${item.name}`} onClick={() => { setEditingId(item.id); setDraft({...item, features:item.features.join('\n')}); setShowCreate(true); }}><Pencil size={15}/></button><button disabled={busy === item.id} className="icon-danger" aria-label={`Retire ${item.name}`} onClick={() => void removePackage(item)}><Trash2 size={16}/></button></div></div><p className="mt-1 text-[10px] font-bold text-slate-400">{item.features.length} benefits · {item.maxEvents} event limit</p><ul className="mt-1 line-clamp-3 space-y-0.5 text-xs text-slate-600">{item.features.map(feature=><li key={feature}>• {feature}</li>)}</ul></div></article>)}
      {!packages.length && <div className="col-span-full rounded-xl border border-dashed bg-white p-8 text-center text-xs font-bold text-slate-400">No packages yet. Use New package to create one.</div>}
    </div>
  </div>;
};
