import {createClient} from "npm:@supabase/supabase-js@2.121.0";
const encoder=new TextEncoder();
async function equal(a:string,b:string){
 const [x,y]=await Promise.all([a,b].map(v=>crypto.subtle.digest("SHA-256",encoder.encode(v))));
 const l=new Uint8Array(x),r=new Uint8Array(y);let diff=0;
 for(let i=0;i<l.length;i++)diff|=l[i]^r[i];return diff===0;
}
Deno.serve(async req=>{
 const site=Deno.env.get("CW_SITE_URL")||"";
 const configured=/^https:\/\/[a-z0-9-]+\.onrender\.com\/$/.test(site);
 const origin=configured?new URL(site).origin:(/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(req.headers.get("origin")||"")?req.headers.get("origin")!:"");
 const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin","Cache-Control":"no-store","Content-Type":"application/json"};
 const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers});
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply(405,{status:"method"});
 // No credentials or request body are logged. CORS is not an authentication control.
 const code=Deno.env.get("CW_SETUP_CODE")||"";
 const expected=(Deno.env.get("CW_SETUP_EMAIL")||"").trim().toLowerCase();
 const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
 const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
 try{
  if(Number(req.headers.get("content-length")||0)>4096)return reply(413,{status:"invalid"});
  const raw=await req.text();if(raw.length>4096)return reply(413,{status:"invalid"});
  const body=JSON.parse(raw);if(!body||typeof body!=="object")return reply(400,{status:"invalid"});
  if(body.action==="status"){
   const g=await admin.rpc("cw_setup_gate",{p_action:"status",p_valid:false});
   if(g.error)return reply(503,{status:"unavailable"});
   if(g.data==="closed")return reply(200,{status:"closed"});
   return reply(200,{status:configured&&code.length>=32&&/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(expected)?"open":"unconfigured"});
  }
  if(!configured||code.length<32||!expected)return reply(503,{status:"unconfigured"});
  if(req.headers.get("origin") && req.headers.get("origin")!==origin)return reply(403,{status:"invalid"});
  const action=body.action;if(action!=="invite"&&action!=="claim")return reply(400,{status:"invalid"});
  const email=typeof body.email==="string"?body.email.trim().toLowerCase():"";
  const input=typeof body.code==="string"&&body.code.length<=512?body.code:"";
  const valid=(await equal(input,code))&&email===expected;
  const g=await admin.rpc("cw_setup_gate",{p_action:action,p_valid:valid});
  if(g.error)return reply(503,{status:"unavailable"});
  if(g.data!=="allowed")return reply(g.data==="closed"?409:["limited","cooldown"].includes(g.data)?429:403,{status:g.data});
  if(action==="invite"){
   const redirectTo=new URL("setup/",site).href;
   const invite=await admin.auth.admin.inviteUserByEmail(expected,{redirectTo});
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
