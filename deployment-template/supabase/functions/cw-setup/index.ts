import {createClient} from "npm:@supabase/supabase-js@2.121.0";
Deno.serve(async req=>{
 const site=Deno.env.get("CW_SITE_URL")||"";
 const configured=/^https:\/\/[a-z0-9-]+\.onrender\.com\/$/.test(site);
 const origin=configured?new URL(site).origin:(/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(req.headers.get("origin")||"")?req.headers.get("origin")!:"");
 const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin","Cache-Control":"no-store","Content-Type":"application/json"};
 const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply(405,{status:"method"});
 // No credentials or request body are logged. CORS is not an authentication control.
 // First-time registration is restricted to the preapproved mailbox; no setup code is exposed or required.
 const expected=(Deno.env.get("CW_SETUP_EMAIL")||"").trim().toLowerCase();
 // Recovery is disabled unless a separate high-entropy server secret is configured.
 const recoveryCode=Deno.env.get("CW_RECOVERY_CODE")||"";
 const recoveryConfigured=/^[A-Za-z0-9_-]{32,128}$/.test(recoveryCode);
 const sha=async (value:string)=>new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value)));
 const same=(a:Uint8Array,b:Uint8Array)=>{let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0;};
 const hex=(a:Uint8Array)=>Array.from(a,b=>b.toString(16).padStart(2,"0")).join("");
 const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
 const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
 try{
  if(Number(req.headers.get("content-length")||0)>4096)return reply(413,{status:"invalid"});
  const raw=await req.text();if(raw.length>4096)return reply(413,{status:"invalid"});
  const body=JSON.parse(raw);if(!body||typeof body!=="object")return reply(400,{status:"invalid"});
  if(body.action==="status"){
   const g=await admin.rpc("cw_setup_gate",{p_action:"status",p_valid:false});
   if(g.error)return reply(503,{status:"unavailable"});
   if(g.data==="closed"){
    const r=await admin.rpc("cw_programmer_recovery",{p_action:"status",p_valid:false,p_digest:null,p_email:null,p_user:null,p_session:null});
    if(r.error)return reply(503,{status:"unavailable"});
    return reply(200,{status:r.data==="recoverable"?"recoverable":"closed"});
   }
   return reply(200,{status:configured&&/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(expected)?"open":"unconfigured"});
  }
  if(!configured||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(expected))return reply(503,{status:"unconfigured"});
  if(req.headers.get("origin") && req.headers.get("origin")!==origin)return reply(403,{status:"invalid"});
  const action=body.action;
  if(action==="recover_invite"||action==="recover_claim"){
   if(!recoveryConfigured)return reply(503,{status:"recovery_unconfigured"});
   const email=typeof body.email==="string"?body.email.trim().toLowerCase():"";
   const entered=typeof body.code==="string"?body.code:"";
   const digest=await sha(recoveryCode), enteredDigest=await sha(entered);
   const valid=email===expected&&same(digest,enteredDigest);
   const codeDigest=valid?hex(digest):null;
   const authorization=req.headers.get("authorization")||"";
   let uid:string|null=null, sid:string|null=null;
   // Only getUser on the Auth server can establish identity; session_id is then
   // extracted from that same verified token and checked against auth.sessions by SQL.
   if(valid&&action==="recover_claim"&&authorization.startsWith("Bearer ")){
    const token=authorization.slice(7);
    const found=await admin.auth.getUser(token);
    if(!found.error&&found.data.user?.email?.toLowerCase()===expected&&found.data.user.email_confirmed_at){
     const segment=token.split(".")[1]||"";
     try{
      const raw=JSON.parse(atob(segment.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(segment.length/4)*4,"=")));
      const freshEmailProof=Array.isArray(raw.amr)&&raw.amr.some((a:{method?:string;timestamp?:number})=>
       (["invite","recovery","magiclink"].includes(a.method||"")||(a.method==="otp"&&!found.data.user?.phone))&&typeof a.timestamp==="number"&&a.timestamp>=Date.now()/1000-3600);
      if(freshEmailProof&&raw.sub===found.data.user.id&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw.session_id||"")){uid=found.data.user.id;sid=raw.session_id;}
     }catch{/* fail closed */}
    }
   }
   const args={p_valid:valid,p_digest:codeDigest,p_email:valid?expected:null,p_user:uid,p_session:sid};
   const g=await admin.rpc("cw_programmer_recovery",{p_action:action==="recover_invite"?"invite":"prepare",...args});
   if(g.error)return reply(503,{status:"unavailable"});
   if(g.data!=="allowed")return reply(["limited","cooldown"].includes(g.data)?429:g.data==="closed"?409:403,{status:g.data});
   const redirectTo=new URL("setup/",site).href;
   if(action==="recover_invite"){
    const invite=await admin.auth.admin.inviteUserByEmail(expected,{redirectTo,data:{email_kind:"programmer_setup",email_language:"ar"}});
    if(!invite.error&&invite.data.user)return reply(200,{status:"sent"});
    if(!["user_already_exists","email_exists"].includes(invite.error?.code||""))return reply(502,{status:"mail_failed"});
    const recovery=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
    const retry=await recovery.auth.resetPasswordForEmail(expected,{redirectTo});
    return reply(retry.error?502:200,{status:retry.error?"mail_failed":"sent"});
   }
   if(typeof body.password!=="string"||body.password.length<12||body.password.length>128)return reply(400,{status:"password"});
   // Update only the authenticated user's own password, never the owner or an arbitrary ID.
   if(!uid||!sid)return reply(401,{status:"unverified"});
   const updated=await fetch(new URL("/auth/v1/user",url),{method:"PUT",headers:{apikey:anon,Authorization:authorization,"Content-Type":"application/json"},body:JSON.stringify({password:body.password})});
   if(!updated.ok)return reply(400,{status:"password"});
   const c=await admin.rpc("cw_programmer_recovery",{p_action:"claim",...args});
   if(c.error)return reply(503,{status:"unavailable"});
   return reply(c.data==="activated"?200:409,{status:c.data});
  }
  if(action!=="invite"&&action!=="claim")return reply(400,{status:"invalid"});
  const email=typeof body.email==="string"?body.email.trim().toLowerCase():"";
  const valid=email===expected;
  const g=await admin.rpc("cw_setup_gate",{p_action:action,p_valid:valid});
  if(g.error)return reply(503,{status:"unavailable"});
  if(g.data!=="allowed")return reply(g.data==="closed"?409:["limited","cooldown"].includes(g.data)?429:403,{status:g.data});
  if(action==="invite"){
   const redirectTo=new URL("setup/",site).href;
   const invite=await admin.auth.admin.inviteUserByEmail(expected,{redirectTo,data:{email_kind:"programmer_setup",email_language:"ar"}});
   if(!invite.error&&invite.data.user)return reply(200,{status:"sent"});
   // If a previous invitation created an account, allow a fresh recovery link,
   // still only to the fixed mailbox and after the validated setup code.
   if(!["user_already_exists","email_exists"].includes(invite.error?.code||""))return reply(502,{status:"mail_failed"});
   const recovery=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
   const retry=await recovery.auth.resetPasswordForEmail(expected,{redirectTo});
   if(retry.error)return reply(502,{status:"mail_failed"});
   return reply(200,{status:"sent"});
  }
  const auth=req.headers.get("authorization")||"";
  if(!auth.startsWith("Bearer "))return reply(401,{status:"unverified"});
  const found=await admin.auth.getUser(auth.slice(7));
  const user=found.data.user;
  if(found.error||!user||user.email?.toLowerCase()!==expected||!user.email_confirmed_at)return reply(401,{status:"unverified"});
  // Password was selected by the verified user via Auth; SQL checks it exists.
  const c=await admin.rpc("cw_setup_claim",{p_user:user.id,p_email:expected});
  if(c.error)return reply(503,{status:"unavailable"});
  return reply(c.data==="activated"?200:409,{status:c.data});
 }catch{return reply(400,{status:"invalid"});}
});
