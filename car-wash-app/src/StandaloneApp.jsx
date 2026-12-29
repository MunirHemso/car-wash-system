import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Car, LayoutDashboard, Wallet, CircleDollarSign, ListChecks,
  Users, Bell, Settings, BarChart3, LogOut, RefreshCw, Menu, X, Droplets } from 'lucide-react';
import { translations } from './standaloneI18n.js';
import { client, getProfile, loadShop, insert, updateRow, saveSettings, recordWash, repayDebt } from './standaloneApi.js';

const languages = { ar:'العربية', tr:'Türkçe', en:'English' };
const moneyCodes = ['TRY','USD','EUR','SYP'];
const methods = ['cash','bank','card','debt'];
const emptyShop = {settings:null,transactions:[],expenses:[],debts:[],debt_repayments:[],services:[],customers:[],announcements:[]};
const getLocale = lang => ({ar:'ar',tr:'tr-TR',en:'en-US'})[lang];
const cents = value => Math.round(Number(value || 0) * 100);
const sum = (rows, key) => rows.reduce((n,r) => n+cents(r[key]),0)/100;
const text = (data,key) => String(data.get(key) || '').trim();
const num = (data,key) => Number(data.get(key));
const today = (timezone = 'Europe/Istanbul') => {
  const parts = new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:timezone}).formatToParts(new Date());
  const val = name => parts.find(p => p.type === name)?.value;
  return [val('year'),val('month'),val('day')].join('-');
};
const firstLang = () => {
  try { return localStorage.getItem('buruj-lang') in languages ? localStorage.getItem('buruj-lang') : 'ar'; } catch { return 'ar'; }
};
const getClient = () => {
  try { return client(); } catch { return null; }
};

function Field({label,children,...rest}) {
  return <label className="field"><span>{label}</span>{children || <input {...rest}/>}</label>;
}
function Box({title,children,className=''}) {
  return <section className={'panel '+className}><h2>{title}</h2>{children}</section>;
}
function Table({head,rows,empty}) {
  if (!rows.length) return <div className="empty">{empty}</div>;
  return <div className="table-scroll"><table><thead><tr>{head.map((h,i)=><th key={i}>{h}</th>)}</tr></thead>
    <tbody>{rows.map(({id,cells})=><tr key={id}>{cells.map((c,i)=><td key={i}>{c}</td>)}</tr>)}</tbody></table></div>;
}
function Method({t,allowDebt=false, onChange, value}) {
  return <select name="method" required defaultValue={value ? undefined : 'cash'} value={value} onChange={onChange}>{methods.filter(m=>allowDebt||m!=='debt').map(m=><option key={m} value={m}>{t[m]}</option>)}</select>;
}
function LanguagePicker({lang,setLang,t}) {
  return <select aria-label={t.language} className="language-select" value={lang} onChange={e=>setLang(e.target.value)}>
    {Object.entries(languages).map(([key,value])=><option value={key} key={key}>{value}</option>)}
  </select>;
}

function AuthScreen({sb,lang,setLang,t,recovery}) {
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const [reset,setReset]=useState(false);
  async function submit(e) {
    e.preventDefault(); if (!sb || busy) return;
    const d=new FormData(e.currentTarget);
    setBusy(true);setMessage('');setError('');
    try {
      if(recovery) {
        const {error}=await sb.auth.updateUser({password:String(d.get('password'))});
        if(error) throw error;
        setMessage(t.passwordUpdated);
        await sb.auth.signOut();
      } else if(reset) {
        const {error}=await sb.auth.resetPasswordForEmail(text(d,'email'), { redirectTo:window.location.origin });
        if(error) throw error;
        setMessage(t.resetSent);setReset(false);
      } else {
        const {error}=await sb.auth.signInWithPassword({email:text(d,'email'),password:String(d.get('password'))});
        if(error) throw error;
      }
    } catch(e) {setError(e.message || t.error);}
    finally {setBusy(false);}
  }
  return <div className="login-layout">
    <div className="login-brand"><div className="brand-mark"><Car size={34}/><Droplets size={16}/></div>
      <div><div className="brand-word">BURUJ<span>DEV</span></div><p>CAR WASH</p></div>
      <h1>{t.subtitle}</h1>
    </div>
    <div className="login-card">
      <div className="login-top"><LanguagePicker lang={lang} setLang={setLang} t={t}/></div>
      <h2>{recovery?t.newPassword:reset?t.reset:t.login}</h2>
      {!sb ? <div role="alert" className="notice error">{t.configHelp}</div> : <form onSubmit={submit} className="login-form">
        {!recovery&&<Field label={t.email} name="email" type="email" autoComplete="email" required/>}
        {(!reset||recovery)&&<Field label={recovery?t.newPassword:t.password} name="password" type="password" autoComplete={recovery?'new-password':'current-password'} minLength={recovery?8:undefined} required/>}
        {error&&<div className="notice error" role="alert">{error}</div>}
        {message&&<div className="notice success" role="status">{message}</div>}
        <button className="primary" type="submit" disabled={busy}>{busy?t.loading:recovery?t.save:reset?t.confirm:t.login}</button>
        {!recovery&&<button type="button" className="link-btn" onClick={()=>{setReset(!reset);setError('')}}>{reset?t.login:t.reset}</button>}
      </form>}
      <small>Developed by Buruj Dev</small>
    </div>
  </div>;
}

function WashForm({t,data,runAction,date,busy}) {
  const [serviceId,setServiceId]=useState('');
  const [price,setPrice]=useState('');
  const [method,setMethod]=useState('cash');
  const active=data.services.filter(s=>s.active);
  const onSubmit=e=>{
    e.preventDefault(); const form=e.currentTarget, d=new FormData(form);
    runAction(()=>recordWash({
      p_plate:text(d,'plate'),p_vehicle_category:text(d,'vehicle'),p_car_model:text(d,'carModel'),p_service_id:serviceId,
      p_price:num(d,'price'),p_paid:method==='debt'?0:num(d,'price'),p_method:method,p_date:text(d,'date'),
      p_debtor_name:text(d,'debtor'),p_phone:text(d,'phone'),p_notes:text(d,'notes')
    }),()=>{form.reset();setServiceId('');setPrice('');setMethod('cash')});
  };
  return <Box title={t.addWash}>
    {!active.length?<p className="notice">{t.noServices}</p>:<form onSubmit={onSubmit} className="form-grid">
      <Field label={t.plate} name="plate" maxLength={40} required/>
      <Field label={t.vehicle}><select name="vehicle"><option value="car">{t.car}</option><option value="motorcycle">{t.motorcycle}</option></select></Field>
      <Field label={t.carModel} name="carModel" maxLength={80}/>
      <Field label={t.service}><select name="service" required value={serviceId} onChange={e=>{
        const s=active.find(x=>x.id===e.target.value);setServiceId(e.target.value);setPrice(s?String(s.price):'');
      }}><option value="">{t.choose}</option>{active.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
      <Field label={t.price}><input name="price" type="number" min="0" max="9999999999.99" step=".01" required value={price} onChange={e=>setPrice(e.target.value)}/></Field>
      <Field label={t.method}><Method t={t} allowDebt value={method} onChange={e=>setMethod(e.target.value)}/></Field>
      {method==='debt'&&<><Field label={t.debtor} name="debtor" required maxLength={120}/><Field label={t.phone} name="phone" type="tel" maxLength={50}/></>}
      <Field label={t.date} name="date" type="date" defaultValue={date} required/>
      <Field label={t.notes} name="notes" maxLength={1000}/>
      <div className="form-actions"><button className="primary" disabled={busy}>{t.save}</button></div>
    </form>}
  </Box>;
}

function ExpenseForm({t,runAction,date,busy,profile}) {
  return <Box title={t.addExpense}><form className="form-grid" onSubmit={e=>{
    e.preventDefault();const f=e.currentTarget,d=new FormData(f);
    runAction(()=>insert('expenses',{category:text(d,'category'),title:text(d,'title'),amount:num(d,'amount'),notes:text(d,'notes'),date:text(d,'date'),created_by:profile.id}),()=>f.reset());
  }}>
    <Field label={t.category} name="category" required maxLength={100}/>
    <Field label={t.title} name="title" required maxLength={150}/>
    <Field label={t.amount} name="amount" type="number" step=".01" min=".01" max="9999999999.99" required/>
    <Field label={t.date} name="date" type="date" defaultValue={date} required/>
    <Field label={t.notes} name="notes" maxLength={1000}/>
    <div className="form-actions"><button className="primary" disabled={busy}>{t.save}</button></div>
  </form></Box>;
}

function Services({t,data,runAction,busy,fmt,owner}) {
  const [edit,setEdit]=useState(null);
  return <>{owner&&<Box title={edit?t.edit:t.addService}><form key={edit?.id||'new'} className="form-grid" onSubmit={e=>{
    e.preventDefault();const f=e.currentTarget,d=new FormData(f);
    const values={name:text(d,'name'),price:num(d,'price'),active:d.get('active')==='on'};
    runAction(()=>edit?updateRow('services',edit.id,values):insert('services',values),()=>{setEdit(null);f.reset()});
  }}>
    <Field label={t.name} name="name" maxLength={120} required defaultValue={edit?.name||''}/>
    <Field label={t.price} name="price" type="number" step=".01" min="0" max="9999999999.99" required defaultValue={edit?.price??''}/>
    <label className="check"><input type="checkbox" name="active" defaultChecked={edit?.active??true}/>{t.active}</label>
    <div className="form-actions"><button className="primary" disabled={busy}>{t.save}</button>
      {edit&&<button className="secondary" type="button" onClick={()=>setEdit(null)}>{t.cancel}</button>}</div>
  </form></Box>}
  <Box title={t.services}><Table empty={t.empty} head={[t.name,t.price,t.active,...(owner?[t.edit]:[])]} rows={data.services.map(s=>({id:s.id,cells:[s.name,fmt(s.price),s.active?t.active:t.inactive,...(owner?[<button className="link-btn" onClick={()=>setEdit(s)}>{t.edit}</button>]:[])]}))}/></Box></>;
}

function Customers({t,data,runAction,busy,owner}) {
  const [edit,setEdit]=useState(null);
  return <>{owner&&<Box title={edit?t.edit:t.addCustomer}><form key={edit?.id||'new'} className="form-grid" onSubmit={e=>{
    e.preventDefault();const f=e.currentTarget,d=new FormData(f);const values={name:text(d,'name'),phone:text(d,'phone'),vehicle_plate:text(d,'plate'),notes:text(d,'notes')};
    runAction(()=>edit?updateRow('customers',edit.id,values):insert('customers',values),()=>{setEdit(null);f.reset()});
  }}>
    <Field label={t.name} name="name" required defaultValue={edit?.name||''} maxLength={120}/>
    <Field label={t.phone} name="phone" type="tel" defaultValue={edit?.phone||''} maxLength={50}/>
    <Field label={t.plate} name="plate" defaultValue={edit?.vehicle_plate||''} maxLength={40}/>
    <Field label={t.notes} name="notes" defaultValue={edit?.notes||''} maxLength={1000}/>
    <div className="form-actions"><button className="primary" disabled={busy}>{t.save}</button>
      {edit&&<button className="secondary" type="button" onClick={()=>setEdit(null)}>{t.cancel}</button>}</div>
  </form></Box>}
  <Box title={t.customers}><Table empty={t.empty} head={[t.name,t.phone,t.plate,t.notes,...(owner?[t.edit]:[])]}
    rows={data.customers.map(c=>({id:c.id,cells:[c.name,c.phone||'—',c.vehicle_plate||'—',c.notes||'—',...(owner?[<button className="link-btn" onClick={()=>setEdit(c)}>{t.edit}</button>]:[])]}))}/></Box></>;
}

function Debts({t,data,runAction,busy,fmt,owner,date,balances}) {
  const [selected,setSelected]=useState(null);
  const remaining=selected?balances.get(selected.id)||0:0;
  return <>{selected&&owner&&<Box title={t.repayment+' — '+selected.debtor_name}><form className="form-grid" key={selected.id} onSubmit={e=>{
    e.preventDefault();const f=e.currentTarget,d=new FormData(f);
    runAction(()=>repayDebt({p_debt_id:selected.id,p_amount:num(d,'amount'),p_method:text(d,'method'),p_date:text(d,'date'),p_notes:text(d,'notes')}),()=>setSelected(null));
  }}>
    <Field label={t.amount} name="amount" type="number" min=".01" max={remaining} step=".01" defaultValue={remaining} required/>
    <Field label={t.method}><Method t={t}/></Field><Field label={t.date} name="date" type="date" defaultValue={date} required/><Field label={t.notes} name="notes"/>
    <div className="form-actions"><button className="primary" disabled={busy||remaining<=0}>{t.save}</button>
      <button type="button" className="secondary" onClick={()=>setSelected(null)}>{t.cancel}</button></div>
  </form></Box>}
  <Box title={t.debts}><Table empty={t.empty} head={[t.debtor,t.service,t.amount,t.remaining,t.date,...(owner?[t.repayment]:[])]}
    rows={data.debts.map(d=>({id:d.id,cells:[d.debtor_name,d.service,fmt(d.amount),fmt(balances.get(d.id)||0),d.date,...(owner?[(balances.get(d.id)||0)>0?<button className="secondary small" onClick={()=>setSelected(d)}>{t.repayment}</button>:t.settled]:[])]}))}/></Box>
  <Box title={t.repayments}><Table empty={t.empty} head={[t.debtor,t.amount,t.method,t.date]} rows={data.debt_repayments.map(r=>({id:r.id,cells:[data.debts.find(d=>d.id===r.debt_id)?.debtor_name||'—',fmt(r.amount),t[r.method],r.date]}))}/></Box></>;
}

function Notices({t,data,runAction,busy,profile,owner,date}) {
  return <>{owner&&<Box title={t.addNotice}><form className="form-grid" onSubmit={e=>{
    e.preventDefault();const f=e.currentTarget,d=new FormData(f);
    runAction(()=>insert('announcements',{title:text(d,'title'),body:text(d,'body'),date,created_by:profile.id}),()=>f.reset());
  }}>
    <Field label={t.title} name="title" required maxLength={180}/><Field label={t.body}><textarea name="body" required maxLength={2000}/></Field>
    <div className="form-actions"><button className="primary" disabled={busy}>{t.save}</button></div>
  </form></Box>}
  <Box title={t.notices}>{data.announcements.length?data.announcements.map(n=><article className="announcement" key={n.id}><h3>{n.title}</h3><p>{n.body}</p><small>{n.date}</small></article>):<div className="empty">{t.empty}</div>}</Box></>;
}

function SettingsForm({t,data,runAction,busy}) {
  return <Box title={t.settings}><form className="form-grid" key={data.settings?.created_at||'new'} onSubmit={e=>{
    e.preventDefault();const d=new FormData(e.currentTarget);
    runAction(()=>saveSettings({name:text(d,'name'),phone:text(d,'phone'),address:text(d,'address'),tax_number:text(d,'tax'),currency:text(d,'currency'),language:text(d,'language')}));
  }}>
    <Field label={t.shopName} name="name" required defaultValue={data.settings?.name||''} maxLength={150}/>
    <Field label={t.phone} name="phone" type="tel" defaultValue={data.settings?.phone||''} maxLength={50}/>
    <Field label={t.address} name="address" defaultValue={data.settings?.address||''} maxLength={250}/>
    <Field label={t.tax} name="tax" defaultValue={data.settings?.tax_number||''} maxLength={50}/>
    <Field label={t.currency}><select name="currency" defaultValue={data.settings?.currency?.trim()||'TRY'}>{moneyCodes.map(c=><option key={c}>{c}</option>)}</select></Field>
    <Field label={t.language}><select name="language" defaultValue={data.settings?.language||'ar'}>{Object.entries(languages).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></Field>
    <div className="form-actions"><button className="primary" disabled={busy}>{t.save}</button></div>
  </form></Box>;
}

function Summary({t,data,fmt,balances,date,period,setPeriod}) {
  const included=r=>period==='all'||(period==='today'?r.date===date:r.date?.slice(0,7)===date.slice(0,7));
  const wash=data.transactions.filter(included),expenses=data.expenses.filter(included),repayments=data.debt_repayments.filter(included);
  const collected=sum(wash,'paid')+sum(repayments,'amount');
  const exp=sum(expenses,'amount');
  return <><div className="summary-header"><h2>{t.statistics}</h2><select aria-label={t.reportPeriod} value={period} onChange={e=>setPeriod(e.target.value)}><option value="today">{t.today}</option><option value="month">{t.month}</option><option value="all">{t.all}</option></select></div>
    <div className="metrics">
      {[[Car,t.washCount,wash.length],[CircleDollarSign,t.revenue,fmt(collected)],[Wallet,t.expenses,fmt(exp)],[BarChart3,t.profit,fmt(collected-exp)]].map(([Icon,label,value])=>
        <section className="metric" key={label}><Icon size={20}/><p>{label}</p><strong>{value}</strong></section>)}
    </div>
    <Box title={t.debtBalance}><strong className="balance">{fmt([...balances.values()].reduce((n,b)=>n+cents(b),0)/100)}</strong></Box>
    <Box title={t.washes}><Table empty={t.empty} head={[t.date,t.plate,t.service,t.price,t.paid,t.method]}
      rows={wash.slice(0,20).map(w=>({id:w.id,cells:[w.date,w.plate,w.service,fmt(w.price),fmt(w.paid),t[w.method]]}))}/></Box>
  </>;
}

export default function StandaloneApp() {
  const [sb]=useState(getClient);
  const [lang,setLang]=useState(firstLang);
  const t=translations[lang]||translations.ar;
  const [session,setSession]=useState(undefined),[profile,setProfile]=useState(null),[recovery,setRecovery]=useState(false);
  const currentUserRef=useRef(null);
  const [authError,setAuthError]=useState(''),[pendingProfile,setPendingProfile]=useState(true);
  const [data,setData]=useState(emptyShop),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
  const [error,setError]=useState(''),[message,setMessage]=useState(''),[page,setPage]=useState('dashboard'),[period,setPeriod]=useState('today'),[menu,setMenu]=useState(false);
  useEffect(()=>{document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';try{localStorage.setItem('buruj-lang',lang)}catch{}},[lang]);
  useEffect(()=>{
    if(!sb){setSession(null);setPendingProfile(false);return}
    let live=true;
    const {data:{subscription}}=sb.auth.onAuthStateChange((event,next)=>{
      if(!live)return;
      if(event==='PASSWORD_RECOVERY')setRecovery(true);
      if(event==='SIGNED_OUT')setRecovery(false);
      currentUserRef.current=next?.user?.id||null;
      setSession(next);
    });
    sb.auth.getSession().then(({data,error})=>{if(live){if(error)setAuthError(error.message);currentUserRef.current=data?.session?.user?.id||null;setSession(data?.session||null)}}).catch(e=>{if(live){setAuthError(e.message);currentUserRef.current=null;setSession(null)}});
    return()=>{live=false;subscription.unsubscribe()};
  },[sb]);
  const userId=session?.user?.id;
  useEffect(()=>{
    let live=true;setProfile(null);setData(emptyShop);setError('');setMessage('');setBusy(false);
    if(!userId||recovery){setPendingProfile(false);setLoading(false);return}
    setPendingProfile(true);setLoading(true);setAuthError('');
    getProfile(userId).then(p=>{
      if(!live)return;
      if(!p?.active||!['owner','worker'].includes(p.role)){setAuthError(t.noProfile);setPendingProfile(false);sb.auth.signOut();return}
      setProfile(p);setPage('dashboard');setPendingProfile(false);
    }).catch(e=>{if(live){setAuthError(e.message||t.noProfile);setPendingProfile(false);sb.auth.signOut()}});
    return()=>{live=false};
  },[userId,recovery,sb]);
  useEffect(()=>{
    if(!profile)return;
    let live=true;setLoading(true);
    // Avoid reusing records from a previous user.
    loadShop().then(d=>{if(live)setData(d)}).catch(e=>{if(live)setError(e.message||t.error)}).finally(()=>{if(live)setLoading(false)});
    return()=>{live=false};
  },[profile]);
  const owner=profile?.role==='owner';
  const fmt=value=>new Intl.NumberFormat(getLocale(lang),{style:'currency',currency:data.settings?.currency?.trim()||'TRY',maximumFractionDigits:2}).format(Number(value||0));
  const date=today(data.settings?.timezone||'Europe/Istanbul');
  const balances=useMemo(()=>{
    const paid=new Map();for(const r of data.debt_repayments)paid.set(r.debt_id,(paid.get(r.debt_id)||0)+cents(r.amount));
    return new Map(data.debts.map(d=>[d.id,Math.max(0,cents(d.amount)-(paid.get(d.id)||0))/100]));
  },[data.debts,data.debt_repayments]);
  async function refresh() {
    const requestedUser=userId;
    setLoading(true);setError('');
    try{
      const p=await getProfile(requestedUser);
      if(currentUserRef.current!==requestedUser)return;
      if(!p?.active||p.role!==profile.role){await signOut();return}
      const d=await loadShop();
      if(currentUserRef.current===requestedUser)setData(d);
    }catch(e){if(currentUserRef.current===requestedUser)setError(e.message||t.error)}
    finally{if(currentUserRef.current===requestedUser)setLoading(false)}
  }
  async function runAction(action,after) {
    if(busy)return;setBusy(true);setError('');setMessage('');
    const requestedUser=userId;
    try{await action();if(currentUserRef.current!==requestedUser)return;after?.();setMessage(t.saved)}
    catch(e){if(currentUserRef.current===requestedUser){setError(e.message||t.error);setBusy(false)}return}
    try{const d=await loadShop();if(currentUserRef.current===requestedUser)setData(d)}
    catch(e){if(currentUserRef.current===requestedUser)setError(e.message||t.error)}
    finally{if(currentUserRef.current===requestedUser)setBusy(false)}
  }
  async function signOut() {
    setError('');
    try{const {error}=await sb.auth.signOut();if(error)throw error;currentUserRef.current=null;setData(emptyShop);setProfile(null)}
    catch(e){setError(e.message||t.error)}
  }
  if(session===undefined||pendingProfile&&!recovery)return <div className="center-status">{t.loading}</div>;
  if(!session||!profile||recovery)return <><AuthScreen sb={sb} recovery={recovery} lang={lang} setLang={setLang} t={t}/>{authError&&<div className="auth-status notice error" role="alert">{authError}</div>}</>;

  const navigation=[['dashboard',LayoutDashboard],['washes',Car],['expenses',Wallet],['debts',CircleDollarSign],['services',ListChecks],['customers',Users],['notices',Bell],...(owner?[['reports',BarChart3],['settings',Settings]]:[])];
  const contentProps={t,data,runAction,busy,fmt,owner,date,profile,balances};
  return <div className="app-shell">
    <aside className={'sidebar '+(menu?'open':'')}>
      <div className="side-brand"><div className="brand-mark"><Car size={26}/></div><div><b>BURUJ<span>DEV</span></b><small>CAR WASH</small></div></div>
      <div className="shop-title">{data.settings?.name||'Buruj Dev Car Wash'}</div>
      <nav>{navigation.map(([key,Icon])=><button key={key} type="button" onClick={()=>{setPage(key);setMenu(false);setMessage('');setError('')}} className={page===key?'selected':''}><Icon size={19}/><span>{t[key]}</span></button>)}</nav>
      <div className="side-footer"><span>{profile.display_name}</span><small>{t[profile.role]}</small><button onClick={signOut}><LogOut size={17}/>{t.signOut}</button></div>
    </aside>
    {menu&&<button aria-label={t.close} className="backdrop" onClick={()=>setMenu(false)}/>}
    <main>
      <header className="topbar"><div className="topbar-title"><button className="mobile-menu icon-btn" aria-label={menu?t.close:t.dashboard} onClick={()=>setMenu(!menu)}>{menu?<X/>:<Menu/>}</button><div><h1>{t[page]}</h1><p>{data.settings?.name||'Buruj Dev Car Wash'}</p></div></div>
        <div className="topbar-actions"><LanguagePicker lang={lang} setLang={setLang} t={t}/><button className="secondary icon-btn" aria-label={t.refresh} disabled={loading||busy} onClick={refresh}><RefreshCw size={18}/></button></div></header>
      <div className="content">
        {error&&<div role="alert" className="notice error">{error}</div>}{message&&<div role="status" className="notice success">{message}</div>}
        {loading?<div className="empty">{t.loading}</div>:<>
          {(page==='dashboard'||page==='reports')&&<Summary {...contentProps} period={period} setPeriod={setPeriod}/>}
          {page==='washes'&&<><WashForm {...contentProps}/><Box title={t.washes}><Table empty={t.empty} head={[t.date,t.plate,t.vehicle,t.service,t.price,t.paid,t.method]}
            rows={data.transactions.map(w=>({id:w.id,cells:[w.date,w.plate,t[w.vehicle_category]||w.vehicle_category,w.service,fmt(w.price),fmt(w.paid),t[w.method]]}))}/></Box></>}
          {page==='expenses'&&<><ExpenseForm {...contentProps}/><Box title={t.expenses}><Table empty={t.empty} head={[t.date,t.category,t.title,t.amount,t.notes]}
            rows={data.expenses.map(e=>({id:e.id,cells:[e.date,e.category,e.title,fmt(e.amount),e.notes||'—']}))}/></Box></>}
          {page==='debts'&&<Debts {...contentProps}/>}
          {page==='services'&&<Services {...contentProps}/>}
          {page==='customers'&&<Customers {...contentProps}/>}
          {page==='notices'&&<Notices {...contentProps}/>}
          {page==='settings'&&owner&&<SettingsForm {...contentProps}/>}
        </>}
        <footer>Developed by Buruj Dev</footer>
      </div>
    </main>
  </div>;
}
