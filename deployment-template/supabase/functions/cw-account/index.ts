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
 if(!body||typeof body!=="object")return reply(400,{error:"Invalid input"});
 const {email,action,emailLanguage}=body;
 const site=Deno.env.get("CW_SITE_URL");
 if(!site||!/^https:\/\/[a-z0-9-]+\.onrender\.com\/$/.test(site))return reply(503,{error:"Invalid deployment site configuration"});
 if(action==="invite-owner"){
  if(profile.role!=="programmer")return reply(403,{error:"Only the programmer can invite the owner"});
  const language=emailLanguage===undefined?"ar":emailLanguage;
  if(language!=="ar"&&language!=="tr")return reply(400,{error:"Unsupported email language"});
  const normalized=typeof email==="string"?email.trim().toLowerCase():"";
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normalized)||normalized.length>254)return reply(400,{error:"Invalid owner email"});
  const {data:existing,error:checkError}=await admin.from("cw_profiles").select("user_id").eq("role","owner").eq("active",true).limit(1);
  if(checkError)return reply(500,{error:"Could not verify existing owner"});
  if(existing?.length)return reply(409,{error:"This installation already has an owner account. Review existing records before inviting another owner."});
  const {count:shopCount,error:shopCheck}=await admin.from("cw_shops").select("id",{count:"exact",head:true});
  if(shopCheck||shopCount!==0)return reply(409,{error:"Existing shop requires manual review"});
  const invited=await admin.auth.admin.inviteUserByEmail(normalized,{redirectTo:site,data:{email_language:language}});
  if(invited.error||!invited.data.user)return reply(409,{error:invited.error?.message||"Unable to send invitation"});
  const assigned=await admin.from("cw_profiles").insert({user_id:invited.data.user.id,role:"owner",active:true});
  if(assigned.error){await admin.auth.admin.deleteUser(invited.data.user.id);return reply(500,{error:"Unable to assign owner role"});}
  return reply(200,{ok:true,email:normalized});
 }


 if(["get-owner","update-owner","delete-owner"].includes(action)){
  if(profile.role!=="programmer")return reply(403,{error:"Programmer only"});
  const oldEmail=typeof body.currentEmail==="string"?body.currentEmail.trim().toLowerCase():"";
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(oldEmail))return reply(400,{error:"Invalid owner email"});
  const {data:owners,error:ownersError}=await admin.from("cw_profiles").select("user_id").eq("role","owner").eq("active",true);
  if(ownersError)return reply(500,{error:"Owner lookup failed"});
  let ownerUser=null;
  for(const o of owners||[]){const found=await admin.auth.admin.getUserById(o.user_id);if(!found.error&&found.data.user?.email?.toLowerCase()===oldEmail){ownerUser=found.data.user;break;}}
  if(!ownerUser||ownerUser.id===user.id)return reply(404,{error:"Owner account not found"});
  const {data:shops,error:shopsError}=await admin.from("cw_shops").select("id,payload,owner_email").eq("owner_email",oldEmail);
  if(shopsError)return reply(500,{error:"Shop lookup failed"});
  const related=shops||[];
  if(action==="get-owner")return reply(200,{ok:true,email:oldEmail,emailLanguage:["ar","tr"].includes(ownerUser.user_metadata?.email_language)?ownerUser.user_metadata.email_language:"ar"});
  if(action==="update-owner"){
   const newEmail=typeof body.newEmail==="string"?body.newEmail.trim().toLowerCase():"";
   const language=body.emailLanguage;
   if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(newEmail)||newEmail.length>254||!["ar","tr"].includes(language))return reply(400,{error:"Invalid email or language"});
   if(newEmail!==oldEmail){
    const changed=await admin.auth.admin.updateUserById(ownerUser.id,{email:newEmail});
    if(changed.error)return reply(409,{error:changed.error.message});
   }
   const previousLanguage=ownerUser.user_metadata?.email_language;
   const updated=await admin.auth.admin.updateUserById(ownerUser.id,{user_metadata:{...ownerUser.user_metadata,email_language:language}});
   if(updated.error){if(newEmail!==oldEmail)await admin.auth.admin.updateUserById(ownerUser.id,{email:oldEmail});return reply(500,{error:"Language update failed"});}
   for(const shop of related){
    const next={...shop.payload,ownerEmail:newEmail};
    const saved=await admin.from("cw_shops").update({payload:next}).eq("id",shop.id);
    if(saved.error){return reply(500,{error:"Account updated but shop sync failed; contact support before retrying"});}
   }
   return reply(200,{ok:true,email:newEmail,emailLanguage:language,previousLanguage});
  }
  if(body.confirmEmail!==oldEmail)return reply(400,{error:"Email confirmation required"});
  for(const shop of related){const records=await admin.from("cw_records").select("id",{count:"exact",head:true}).eq("shop_id",shop.id);if(records.error)return reply(500,{error:"Could not verify shop records"});if((records.count??0)>0)return reply(409,{error:"Shop contains records; deletion blocked to preserve data"});}
  // Only empty shops can be removed with the login.
  const deleted=await admin.auth.admin.deleteUser(ownerUser.id);
  if(deleted.error)return reply(500,{error:deleted.error.message});
  await admin.from("cw_profiles").delete().eq("user_id",ownerUser.id).eq("role","owner");
  for(const shop of related){const removed=await admin.from("cw_shops").delete().eq("id",shop.id);if(removed.error)return reply(500,{error:"Login deleted but empty shop cleanup failed"});}
  return reply(200,{ok:true});
 }
 return reply(400,{error:"Use the owner invitation flow"});
});
