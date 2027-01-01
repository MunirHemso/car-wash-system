-- Only run on an empty test instance; all simulated identities and state changes roll back.
do $test$
declare u uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); sess uuid:=gen_random_uuid(); stale uuid:=gen_random_uuid(); hash text:=repeat('a',64); email text:='test-recovery@example.invalid'; i int;
begin
 if exists(select 1 from auth.users) or exists(select 1 from public.cw_profiles) then raise exception 'Requires empty test instance'; end if;
 if has_function_privilege('anon','public.cw_programmer_recovery(text,boolean,text,text,uuid,uuid)','EXECUTE') or has_function_privilege('authenticated','public.cw_programmer_recovery(text,boolean,text,text,uuid,uuid)','EXECUTE') or has_function_privilege('authenticated','cw_private.programmer_recovery(text,boolean,text,text,uuid,uuid)','EXECUTE') or not has_function_privilege('service_role','public.cw_programmer_recovery(text,boolean,text,text,uuid,uuid)','EXECUTE') then raise exception 'Incorrect execution privileges'; end if;
 begin
  -- Simulate a previously activated, now missing programmer.
  update cw_private.setup_state set consumed_at=coalesce(consumed_at,now()),recovery_window_start=now(),recovery_attempts=0,recovery_last_invite=null,recovery_invite_digest=null where id=true;
  if public.cw_setup_gate('status',false)<>'closed' or public.cw_programmer_recovery('status',false,null,null,null,null)<>'recoverable' then raise exception 'Setup reopened or recovery unavailable'; end if;
  for i in 1..8 loop
   if public.cw_programmer_recovery('invite',false,null,null,null,null)<>'invalid' then raise exception 'Invalid proof accepted'; end if;
  end loop;
  if public.cw_programmer_recovery('invite',true,hash,email,null,null)<>'limited' then raise exception 'Rate limit failed'; end if;
  update cw_private.setup_state set recovery_window_start=now()-interval '16 minutes' where id=true;
  if public.cw_programmer_recovery('invite',true,hash,email,null,null)<>'allowed' then raise exception 'Recovery request failed'; end if;
  if public.cw_programmer_recovery('invite',true,hash,email,null,null)<>'cooldown' then raise exception 'Cooldown failed'; end if;
  if public.cw_programmer_recovery('prepare',true,hash,email,u,sess)<>'unverified' then raise exception 'Missing auth session accepted'; end if;
  insert into auth.users(id,email,aud,role,encrypted_password,email_confirmed_at) values(u,email,'authenticated','authenticated','fixture-only',null),(v,'other@example.invalid','authenticated','authenticated','fixture-only',now());
  insert into auth.sessions(id,user_id,created_at,updated_at) values(sess,u,clock_timestamp(),clock_timestamp()),(stale,u,now()-interval '2 hours',now());
  if public.cw_programmer_recovery('prepare',true,hash,email,u,sess)<>'unverified' then raise exception 'Unconfirmed email accepted'; end if;
  update auth.users set email_confirmed_at=now() where id=u;
  if public.cw_programmer_recovery('prepare',true,hash,'wrong@example.invalid',u,sess)<>'unverified' then raise exception 'Wrong email accepted'; end if;
  if public.cw_programmer_recovery('prepare',true,hash,email,u,stale)<>'unverified' then raise exception 'Stale session accepted'; end if;
  insert into public.cw_profiles(user_id,role,active) values(u,'owner',true);
  if public.cw_programmer_recovery('prepare',true,hash,email,u,sess)<>'conflict' then raise exception 'Owner escalation allowed'; end if;
  delete from public.cw_profiles where user_id=u;
  update cw_private.setup_state set recovery_attempts=0 where id=true;
  if public.cw_programmer_recovery('prepare',true,hash,email,u,sess)<>'allowed' or public.cw_programmer_recovery('claim',true,hash,email,u,sess)<>'activated' then raise exception 'Valid claim failed'; end if;
  if public.cw_programmer_recovery('status',false,null,null,null,null)<>'closed' or public.cw_programmer_recovery('claim',true,hash,email,u,sess)<>'closed' then raise exception 'Second claim accepted'; end if;
  delete from public.cw_profiles where user_id=u;
  if public.cw_setup_gate('status',false)<>'closed' or public.cw_programmer_recovery('invite',true,hash,email,null,null)<>'code_used' then raise exception 'Reused code or reopened setup'; end if;
  raise exception using errcode='P1234',message='rollback fixtures';
 exception when sqlstate 'P1234' then null;
 end;
 if exists(select 1 from auth.users) or exists(select 1 from public.cw_profiles) then raise exception 'Fixtures not rolled back'; end if;
end $test$;