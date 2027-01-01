import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {createClient} from '@supabase/supabase-js';
import {ShieldCheck,Mail,KeyRound,Lock,ArrowLeft,CheckCircle2} from 'lucide-react';
import './setup.css';
const client=createClient(import.meta.env.VITE_SUPABASE_URL,import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);
const messages={recovery_unconfigured:'الاستعادة محمية. اضبط رمز الطوارئ CW_RECOVERY_CODE في Supabase Secrets أولاً.',code_used:'هذا الرمز استُخدم سابقاً. أنشئ رمز طوارئ جديداً في Supabase.',invite_required:'اطلب رابط استعادة جديداً ثم افتحه من بريدك خلال ساعة.',invalid:'تعذر التحقق من بيانات المبرمج أو رمز الاستعادة.',limited:'تم بلوغ حد المحاولات. حاول مجدداً بعد 15 دقيقة.',cooldown:'انتظر دقيقة قبل إعادة طلب الرسالة.',closed:'هذه النسخة مفعّلة بالفعل. استخدم صفحة الدخول.',unconfigured:'لم يتم تحديد بريد المبرمج المسموح به ورابط الموقع في إعدادات Supabase بعد.',unavailable:'الخدمة غير متاحة حالياً. حاول لاحقاً.',mail_failed:'تعذر قبول إرسال البريد. راجع إعدادات البريد في Supabase.',unverified:'افتح رابط التحقق من بريدك الإلكتروني أولاً.',conflict:'الحساب مرتبط بصلاحية موجودة. راجع المبرمج.',password:'تعذر حفظ كلمة المرور. اختر كلمة قوية مختلفة.'};
async function call(body){
 const {data,error}=await client.functions.invoke('cw-setup',{body});
 if(!error)return data?.status||'unavailable';
 try{return (await error.context.json()).status||'unavailable';}catch{return 'unavailable';}
}
function Setup(){
 const [status,setStatus]=useState('loading'),[user,setUser]=useState(null),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[sent,setSent]=useState(false),[code,setCode]=useState('');
 const recovering=status==='recoverable';
 useEffect(()=>{let live=true;const refresh=async()=>{const {data}=await client.auth.getUser();if(live){setUser(data.user?.email_confirmed_at?data.user:null);if(data.user?.email)setEmail(data.user.email);}};refresh();call({action:'status'}).then(s=>{if(live)setStatus(s)});const {data:{subscription}}=client.auth.onAuthStateChange(()=>{setTimeout(refresh,0)});return()=>{live=false;subscription.unsubscribe()};},[]);
 const submit=async ev=>{ev.preventDefault();if(busy)return;setNotice('');if(user&&(password!==confirm||password.length<12)){setNotice('كلمة المرور 12 حرفاً على الأقل ويجب أن تتطابق.');return;}setBusy(true);try{
  if(user&&!recovering){const changed=await client.auth.updateUser({password});if(changed.error){setNotice(messages.password);return;}}
  const result=await call(recovering?{action:user?'recover_claim':'recover_invite',email,code,...(user?{password}:{})}:{action:user?'claim':'invite',email});
  if(result==='sent'){setSent(true);setCode('');setNotice('تم قبول طلب إرسال الرابط. افتح بريدك الوارد أو غير المرغوب فيه. لم يتم التحقق من وصول الرسالة بعد.');}
  else if(result==='activated'){setStatus('activated');setPassword('');setConfirm('');setCode('');}
  else {if(result==='closed'||result==='unconfigured')setStatus(result);setNotice(messages[result]||messages.unavailable);if(recovering)setCode('');}
 }catch{setNotice(messages.unavailable);}finally{setBusy(false);}};
 const open=status==='open'||recovering;
 return <main className="setup-page" dir="rtl"><section className="setup-card"><header><div className="setup-logo"><ShieldCheck size={37}/></div><div className="setup-brand" dir="ltr">BURUJ DEV <small>CAR WASH</small></div><h1>{recovering?'استعادة حساب المبرمج':'تفعيل النظام لأول مرة'}</h1><p>{recovering?'استعادة محمية للبريد المصرح به ورمز الطوارئ':'إعداد حساب المبرمج لهذه النسخة فقط'}</p></header>
 <div className="setup-steps"><span className={!user?'active':''}>طلب الدعوة</span><span className={user?'active':''}>تأكيد البريد</span><span className={status==='activated'?'active':''}>التفعيل</span></div>
 {status==='loading'?<p role="status">جارٍ التحقق من حالة النظام…</p>:status==='activated'||status==='closed'?<div className="setup-state"><CheckCircle2 size={34}/><h2>{status==='activated'?'تم تفعيل حساب المبرمج':'تم إغلاق التفعيل الأولي'}</h2><p>انتقل إلى صفحة الدخول لإدارة المغسلة.</p></div>:!open?<p role="alert">{messages[status]||messages.unavailable}</p>:<form onSubmit={submit}>
 <label><Mail size={17}/> البريد الإلكتروني للمبرمج<input type="email" dir="ltr" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} readOnly={!!user} required/></label>
 {recovering&&<label><KeyRound size={17}/> رمز الطوارئ<input type="password" dir="ltr" autoComplete="off" value={code} onChange={e=>setCode(e.target.value)} minLength={32} maxLength={128} required/></label>}
 {user?<><p className="setup-hint">تم التحقق من البريد. اختر كلمة مرور جديدة لإكمال التفعيل.</p><label><Lock size={17}/> كلمة المرور الجديدة<input type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} minLength={12} maxLength={128} required/></label><label>تأكيد كلمة المرور<input type="password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} required/></label></>:null}
 <button disabled={busy} type="submit">{busy?'جارٍ التنفيذ…':user?(recovering?'استعادة حساب المبرمج':'تفعيل حساب المبرمج'):sent?'إعادة إرسال الرابط':'إرسال رابط التحقق'}</button>
 {user&&<button type="button" onClick={async()=>{await client.auth.signOut({scope:'local'});setUser(null);setEmail('');setPassword('');setConfirm('');setCode('');}} className="setup-back">استخدام بريد آخر / طلب رابط جديد</button>}
 </form>}
 {notice&&<p className="setup-note" role="status" aria-live="polite">{notice}</p>}
 <a className="setup-back" href="/"><ArrowLeft size={17}/> العودة إلى تسجيل الدخول</a>
 <footer><Lock size={14}/> لا تشارك رمز الطوارئ أو كلمة المرور مع أحد.</footer></section></main>
}
createRoot(document.getElementById('root')).render(<Setup/>);
