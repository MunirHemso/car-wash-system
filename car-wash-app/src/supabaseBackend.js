import {createClient} from '@supabase/supabase-js';
const url=import.meta.env.VITE_SUPABASE_URL;
const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
if(!url||!key) throw new Error('Supabase configuration missing');
export const initialAuthLinkType=new URLSearchParams(window.location.hash.slice(1)).get('type');
export const supabase=createClient(url,key);
export const db=supabase;
const listeners=new Set();
const clean=p=>JSON.parse(JSON.stringify(p, (k,v)=>['ownerPass','workerPass','password'].includes(k)?undefined:v));
function checked(r){if(r.error) throw r.error;return r.data;}
export function collection(_db,...parts){
 if(parts.length===1&&parts[0]==='platformShops')return{table:'cw_shops'};
 if(parts.length===1&&parts[0]==='platformPricingPlans')return{table:'cw_plans'};
 if(parts.length===3&&parts[0]==='shops'&&['transactions','expenses','debts','debtRepayments','announcements','washing'].includes(parts[2]))return{table:'cw_records',shop_id:String(parts[1]),kind:parts[2]};
 throw new Error('Unknown collection');
}
export function doc(_db,...parts){const id=String(parts.pop());return{...collection(_db,...parts),id};}
function scoped(q,r){for(const k of ['shop_id','kind','id'])if(r[k]!==undefined)q=q.eq(k,r[k]);return q;}
function row(ref,payload){const x={payload:clean(payload)};for(const k of ['shop_id','kind','id'])if(ref[k]!==undefined)x[k]=ref[k];return x;}
export async function readCollection(ref){let records=[],from=0;for(;;){const page=checked(await scoped(supabase.from(ref.table).select('id,payload'),ref).order('id').range(from,from+499));records.push(...page);if(page.length<500)break;from+=500;}return records.map(x=>({id:x.id,...x.payload}));}
export function changed(){for(const f of listeners)f();}
export function onSnapshot(ref,callback){let active=true,busy=false,last='';const refresh=async()=>{if(!active||busy)return;busy=true;try{const data=await readCollection(ref);const next=JSON.stringify(data);if(active&&last!==next){last=next;callback({empty:!data.length,docs:data.map(x=>({id:String(x.id),data:()=>x}))});}}catch(e){console.error('Data refresh failed',e.message);}finally{busy=false;}};listeners.add(refresh);const timer=setInterval(refresh,4000);refresh();return()=>{active=false;clearInterval(timer);listeners.delete(refresh);};}
supabase.auth.onAuthStateChange(()=>{setTimeout(changed,0)});
export async function addDoc(ref,payload){const out=checked(await supabase.from(ref.table).insert(row(ref,payload)).select('id').single());changed();return out;}
export async function setDoc(ref,payload){const existing=await readCollection(ref);if(existing.length){checked(await scoped(supabase.from(ref.table).update({payload:clean(payload)}),ref).select('id').single());}else{checked(await supabase.from(ref.table).insert(row(ref,payload)).select('id').single());}changed();}
export async function updateDoc(ref,patch){const existing=await readCollection(ref);if(!existing.length)throw new Error('Record not accessible');checked(await scoped(supabase.from(ref.table).update({payload:clean({...existing[0],...patch})}),ref).select('id').single());changed();}
export async function deleteDoc(ref){checked(await scoped(supabase.from(ref.table).delete(),ref).select('id').single());changed();}
export async function login(email,password){return checked(await supabase.auth.signInWithPassword({email,password}));}
export async function logout(){checked(await supabase.auth.signOut());}
export async function loadIdentity(){const result=await supabase.auth.getUser();if(result.error||!result.data.user)return null;const user=result.data.user;const profile=checked(await supabase.from('cw_profiles').select('role,active').eq('user_id',user.id).maybeSingle());if(!profile?.active)return null;const shops=await readCollection(collection(db,'platformShops'));const email=user.email.toLowerCase();if(profile.role==='programmer')return{user:{email,role:'programmer',name:'المبرمج (المدير العام)'},shops};const owned=shops.filter(s=>s.ownerEmail?.toLowerCase()===email);const active=owned.find(s=>s.status==='active');if(!active)return null;return{user:{email,role:'owner',emailLanguage:['ar','tr'].includes(user.user_metadata?.email_language)?user.user_metadata.email_language:null,ownerName:active.owner,taxNumber:active.taxNumber,ownedShops:owned.filter(s=>!s.isProfileOnly)},shops};}
const AUTH_REDIRECT_URL = 'https://buruj-dev-car-wash.onrender.com/';
export async function requestReset(email){checked(await supabase.auth.resetPasswordForEmail(email,{redirectTo:AUTH_REDIRECT_URL}));}
export async function resendVerification(email){checked(await supabase.auth.resend({type:'signup',email,options:{emailRedirectTo:AUTH_REDIRECT_URL}}));}
export async function provisionAccount(role,email,password,shopId){const {data,error}=await supabase.functions.invoke('cw-account',{body:{role,email,password,shopId}});if(error)throw Error(data?.error||error.message);if(data?.error)throw Error(data.error);return data;}
