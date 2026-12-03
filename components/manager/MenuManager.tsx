import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import { Page, type MenuItem, type MenusConfig } from '../../types';
import { contentService } from '../../services/contentService';
import { libraryButton, libraryInput, libraryPrimary } from '../ui/MediaPicker';

type Notify = (message: string, type?: 'success' | 'error' | 'info') => void;
const availablePages = Object.values(Page).filter(page => page !== Page.DASHBOARD);
const blank = (): MenuItem => ({ label: '', page: Page.HOME, children: [] });

export function MenuManager({ notify }: { notify: Notify }) {
  const [config, setConfig] = useState(() => contentService.getMenus());
  const [selected, setSelected] = useState(config.activeHeaderMenu);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    contentService.initialize().then(() => {
      if (!live) return;
      const current = contentService.getMenus();
      setConfig(current); setSelected(current.activeHeaderMenu); setReady(true);
    }).catch(cause => { if (live) notify(cause.message, 'error'); });
    return () => { live = false; };
  }, []);

  const menu = config.menusList.find(item => item.menuId === selected);
  const edit = (patch: Partial<MenusConfig['menusList'][number]>) => setConfig(current => ({
    ...current, menusList: current.menusList.map(item => item.menuId === selected ? { ...item, ...patch } : item),
  }));
  const save = async () => {
    setBusy(true);
    try { await contentService.updateMenus(config); notify('Navigation published.'); }
    catch (cause) { notify((cause as Error).message, 'error'); }
    finally { setBusy(false); }
  };
  return <section className="space-y-4 rounded-2xl border bg-white p-5">
    <h2 className="text-lg font-bold">Navigation menus</h2>
    {!ready ? <p role="status" className="text-sm text-slate-600">Loading navigation…</p> : <fieldset disabled={busy} className="space-y-4">
      <div className="grid gap-3 md:grid-cols-3">
        <label className="text-sm font-semibold">Edit menu<select className={libraryInput} value={selected} onChange={e => setSelected(e.target.value)}>{config.menusList.map(item => <option key={item.menuId} value={item.menuId}>{item.menuName}</option>)}</select></label>
        <label className="text-sm font-semibold">Header menu<select className={libraryInput} value={config.activeHeaderMenu} onChange={e => setConfig(current => ({...current,activeHeaderMenu:e.target.value}))}>{config.menusList.map(item => <option key={item.menuId} value={item.menuId}>{item.menuName}</option>)}</select></label>
        <label className="text-sm font-semibold">Footer menu<select className={libraryInput} value={config.activeFooterMenu} onChange={e => setConfig(current => ({...current,activeFooterMenu:e.target.value}))}>{config.menusList.map(item => <option key={item.menuId} value={item.menuId}>{item.menuName}</option>)}</select></label>
      </div>
      {menu && <><label className="block text-sm font-semibold">Menu name<input className={libraryInput} value={menu.menuName} maxLength={100} onChange={e => edit({menuName:e.target.value})}/></label>
        <MenuItems items={menu.items} depth={0} onChange={items => edit({items})}/></>}
      <div className="flex flex-wrap gap-2"><button className={libraryButton} type="button" onClick={() => {
        const menuId = crypto.randomUUID();
        setConfig(current => ({...current, menusList:[...current.menusList,{menuId,menuName:'New menu',items:[]}]}));
        setSelected(menuId);
      }}><Plus size={16}/> New menu</button>
      <button className={libraryPrimary} type="button" onClick={() => void save()}>{busy ? 'Publishing…' : 'Publish navigation'}</button></div>
    </fieldset>}
  </section>;
}

function MenuItems({ items, depth, onChange }: {items: MenuItem[]; depth: number; onChange: (items: MenuItem[]) => void}) {
  const change = (index: number, value: Partial<MenuItem>) => onChange(items.map((item,i) => i===index ? {...item,...value} : item));
  const move = (index: number, offset: number) => {
    const next = [...items]; const other = index + offset;
    [next[index], next[other]] = [next[other], next[index]];
    onChange(next);
  };
  return <div className={'space-y-2 ' + (depth ? 'border-l pl-3' : '')}>
    {items.map((item,index) => <div key={index} className="space-y-2 rounded-lg border bg-white p-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-36 flex-1 text-xs font-semibold">Label<input className={libraryInput} maxLength={100} value={item.label} onChange={e=>change(index,{label:e.target.value})}/></label>
        <label className="min-w-36 flex-1 text-xs font-semibold">Destination<select className={libraryInput} value={item.url ? '__url' : item.page ?? ''} onChange={e=>change(index,e.target.value==='__url'?{url:'https://',page:undefined}:{page:(e.target.value || undefined) as Page | undefined,url:undefined})}>
          <option value="">Group only</option>{availablePages.map(page=><option key={page} value={page}>{page}</option>)}<option value="__url">External URL</option></select></label>
        <button type="button" aria-label="Move item up" className={libraryButton} disabled={!index} onClick={()=>move(index,-1)}><ChevronUp size={15}/></button>
        <button type="button" aria-label="Move item down" className={libraryButton} disabled={index===items.length-1} onClick={()=>move(index,1)}><ChevronDown size={15}/></button>
        <button type="button" aria-label="Remove menu item" className={libraryButton} onClick={()=>onChange(items.filter((_,i)=>i!==index))}><Trash2 size={15}/></button>
      </div>
      {item.url !== undefined && <label className="block text-xs font-semibold">Link URL<input className={libraryInput} value={item.url} onChange={e=>change(index,{url:e.target.value})}/></label>}
      {depth < 5 && <MenuItems depth={depth+1} items={item.children ?? []} onChange={children=>change(index,{children})}/>}
    </div>)}
    <button type="button" className={libraryButton} onClick={()=>onChange([...items,blank()])}><Plus size={14}/>{depth?'Add submenu item':'Add menu item'}</button>
  </div>;
}
