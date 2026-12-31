do $test$
declare u uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); i int; result text;
begin
 if exists(select 1 from public.cw_profiles) or exists(select 1 from auth.users) then raise exception 'Test requires an empty project'; end if;
 if has_function_privilege('anon','public.cw_setup_gate(text,boolean)','EXECUTE') or has_function_privilege('authenticated','public.cw_setup_claim(uuid,text)','EXECUTE') or has_function_privilege('authenticated','cw_private.first_programmer(uuid,text)','EXECUTE') then raise exception 'Unexpected public access'; end if;
 begin
  if public.cw_setup_gate('status',false)<>'open' then raise exception 'Expected open'; end if;
  for i in 1..8 loop
   if public.cw_setup_gate('invite',false)<>'invalid' then raise exception 'Unexpected attempt result'; end if;
  end loop;
  if public.cw_setup_gate('invite',true)<>'limited' then raise exception 'Rate limit failed'; end if;
  update cw_private.setup_state set window_start=now()-interval '16 minutes' where id=true;
  if public.cw_setup_gate('invite',true)<>'allowed' or public.cw_setup_gate('invite',true)<>'cooldown' then raise exception 'Invite cooldown failed'; end if;
  if public.cw_setup_claim(u,'test@example.invalid')<>'unverified' then raise exception 'Missing user accepted'; end if;
  insert into auth.users(id,email,aud,role,encrypted_password,email_confirmed_at) values
   (u,'test@example.invalid','authenticated','authenticated','test-only-not-a-password-hash',null),
   (v,'second@example.invalid','authenticated','authenticated','test-only-not-a-password-hash',now());
  if public.cw_setup_claim(u,'test@example.invalid')<>'unverified' then raise exception 'Unverified user accepted'; end if;
  update auth.users set email_confirmed_at=now() where id=u;
  if public.cw_setup_claim(u,'wrong@example.invalid')<>'unverified' then raise exception 'Wrong email accepted'; end if;
  if public.cw_setup_claim(u,'test@example.invalid')<>'activated' then raise exception 'Valid claim failed'; end if;
  if public.cw_setup_claim(v,'second@example.invalid')<>'closed' or public.cw_setup_gate('status',false)<>'closed' then raise exception 'Replay or second programmer accepted'; end if;
  delete from public.cw_profiles where user_id=u;
  if public.cw_setup_gate('status',false)<>'closed' then raise exception 'Setup reopened'; end if;
  raise exception using errcode='P1234',message='rollback test fixtures';
 exception when sqlstate 'P1234' then null;
 end;
 if exists(select 1 from auth.users) or exists(select 1 from public.cw_profiles) or (select consumed_at is not null or attempts<>0 from cw_private.setup_state where id=true) then raise exception 'Fixtures not rolled back'; end if;
end $test$;
