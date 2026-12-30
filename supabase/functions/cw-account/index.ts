import {createClient} from "npm:@supabase/supabase-js@2.121.0";
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Content-Type":"application/json"};
const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers});
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{headers});
 if(req.method!=="POST")return reply(405,{error:"Method not allowed"});
 const url=Deno.env.get("SUPABASE_URL")!, anon=Deno.env.get("SUPABASE_ANON_KEY")!, secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
 const authorization=req.headers.get("Authorization");
 if(!authorization?.startsWith("Bearer "))return reply(401,{error:"Authentication required"});
 const client=createClient(url,anon,{global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false}});
 const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error:authError}=await client.auth.getUser();
 if(authError||!user)return reply(401,{error:"Authentication required"});
 const {data:profile,error:profileError}=await client.from("cw_profiles").select("role,active").eq("user_id",user.id).maybeSingle();
 if(profileError||!profile?.active)return reply(403,{error:"Account not authorized"});
 let body;try{body=await req.json();}catch{return reply(400,{error:"Invalid input"});}
 const {role,email,password,shopId,action,emailLanguage}=body;
 if(action==="invite-owner"){
  if(profile.role!=="programmer")return reply(403,{error:"Only the programmer can invite the owner"});
  const language=emailLanguage===undefined?"ar":emailLanguage;
  if(language!=="ar"&&language!=="tr")return reply(400,{error:"Unsupported email language"});
  const normalized=typeof email==="string"?email.trim().toLowerCase():"";
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normalized)||normalized.length>254)return reply(400,{error:"Invalid owner email"});
  const {data:existing,error:checkError}=await admin.from("cw_profiles").select("user_id").eq("role","owner").eq("active",true).limit(1);
  if(checkError)return reply(500,{error:"Could not verify existing owner"});
  if(existing?.length)return reply(409,{error:"This installation already has an owner account. Review existing records before inviting another owner."});
  const invited=await admin.auth.admin.inviteUserByEmail(normalized,{redirectTo:"https://buruj-dev-car-wash.onrender.com/",data:{email_language:language}});
  if(invited.error||!invited.data.user)return reply(409,{error:invited.error?.message||"Unable to send invitation"});
  const assigned=await admin.from("cw_profiles").insert({user_id:invited.data.user.id,role:"owner",active:true});
  if(assigned.error){await admin.auth.admin.deleteUser(invited.data.user.id);return reply(500,{error:"Unable to assign owner role"});}
  return reply(200,{ok:true,email:normalized});
 }

 const normalized=typeof email==="string"?email.trim().toLowerCase():"";
 if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normalized)||normalized.length>254||typeof password!=="string"||password.length<8||password.length>128)return reply(400,{error:"Enter a valid email and password (minimum 8 characters)"});
 if(!((profile.role==="programmer"&&role==="owner")||(profile.role==="owner"&&role==="worker")))return reply(403,{error:"Permission denied"});
 if(profile.role==="owner"){
  const {data:shops,error}=await client.from("cw_shops").select("id,payload");
  if(error||!shops?.some(s=>s.payload.status==="active"&&(s.payload.licenseMode==="sale"||s.payload.licenseMode==="lifetime"||(/^\d{4}-\d{2}-\d{2}$/.test(s.payload.subscriptionExpiry)&&s.payload.subscriptionExpiry>=new Date().toISOString().slice(0,10)))))return reply(403,{error:"Active subscription required"});
  if(shopId){
   const shop=shops.find(s=>s.id===String(shopId));
   if(!shop)return reply(403,{error:"Branch not authorized"});
   if(shop.payload.workerEmail?.toLowerCase()===normalized)return reply(409,{error:"Use password recovery to reset an existing worker password"});
  }
 }
 const created=await admin.auth.admin.createUser({email:normalized,password,email_confirm:false});
 if(created.error||!created.data.user)return reply(409,{error:"Account could not be created; email may already be registered"});
 const newId=created.data.user.id;
 const assigned=await admin.from("cw_profiles").insert({user_id:newId,role,active:true});
 if(assigned.error){await admin.auth.admin.deleteUser(newId);return reply(500,{error:"Role assignment failed"});}
 // The browser can request a signup confirmation email with the normal Auth API.
 return reply(200,{ok:true});
});
