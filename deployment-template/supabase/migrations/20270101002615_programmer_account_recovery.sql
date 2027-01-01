-- Break-glass programmer recovery: never clears consumed_at; no public execution.
alter table cw_private.setup_state
 add column if not exists recovery_window_start timestamptz not null default now(),
 add column if not exists recovery_attempts integer not null default 0,
 add column if not exists recovery_last_invite timestamptz,
 add column if not exists recovery_invite_digest text,
 add column if not exists recovery_last_success timestamptz;
create table if not exists cw_private.recovery_used_codes (
 digest text primary key check (digest ~ '^[0-9a-f]{64}$'),
 used_at timestamptz not null default now()
);
alter table cw_private.recovery_used_codes enable row level security;
revoke all on cw_private.recovery_used_codes from public, anon, authenticated;
-- Internal privileged code needs read access to Auth users/sessions, not exposed to clients.
create or replace function cw_private.programmer_recovery(p_action text,p_valid boolean,p_digest text,p_email text,p_user uuid,p_session uuid)
returns text language plpgsql security definer set search_path='' as $$
declare s cw_private.setup_state%rowtype; t timestamptz:=clock_timestamp();
begin
 select * into strict s from cw_private.setup_state where id=true for update;
 if s.consumed_at is null or exists(select 1 from public.cw_profiles where role='programmer') then return 'closed'; end if;
 if p_action='status' then return 'recoverable'; end if;
 if p_action not in ('invite','prepare','claim') then return 'invalid'; end if;
 if p_action<>'claim' then
  if s.recovery_window_start<=t-interval '15 minutes' then s.recovery_window_start:=t; s.recovery_attempts:=0; end if;
  if s.recovery_attempts>=8 then return 'limited'; end if;
  update cw_private.setup_state set recovery_window_start=s.recovery_window_start,recovery_attempts=s.recovery_attempts+1 where id=true;
 end if;
 if p_valid is distinct from true or p_digest is null or p_digest !~ '^[0-9a-f]{64}$' or p_email is null then return 'invalid'; end if;
 if exists(select 1 from cw_private.recovery_used_codes where digest=p_digest) then return 'code_used'; end if;
 -- An existing shop profile is never converted into a programmer.
 if exists(select 1 from public.cw_profiles p join auth.users u on u.id=p.user_id where lower(u.email)=lower(p_email)) then return 'conflict'; end if;
 if p_action='invite' then
  if s.recovery_last_invite is not null and s.recovery_last_invite>t-interval '60 seconds' then return 'cooldown'; end if;
  update cw_private.setup_state set recovery_last_invite=t,recovery_invite_digest=p_digest where id=true;
  return 'allowed';
 end if;
 if s.recovery_invite_digest is distinct from p_digest or s.recovery_last_invite is null or s.recovery_last_invite<t-interval '1 hour' then return 'invite_required'; end if;
 if not exists(select 1 from auth.users u join auth.sessions sess on sess.user_id=u.id
   where u.id=p_user and lower(u.email)=lower(p_email) and u.email_confirmed_at is not null
   and sess.id=p_session and sess.created_at>=s.recovery_last_invite and coalesce(sess.not_after,'infinity'::timestamptz)>t) then return 'unverified'; end if;
 if exists(select 1 from public.cw_profiles where user_id=p_user) then return 'conflict'; end if;
 if p_action='prepare' then return 'allowed'; end if;
 if not exists(select 1 from auth.users where id=p_user and coalesce(encrypted_password,'')<>'') then return 'unverified'; end if;
 insert into public.cw_profiles(user_id,role,active) values(p_user,'programmer',true);
 insert into cw_private.recovery_used_codes(digest) values(p_digest);
 update cw_private.setup_state set recovery_last_success=t,recovery_invite_digest=null,recovery_last_invite=null,recovery_attempts=0 where id=true;
 return 'activated';
end $$;
revoke all on function cw_private.programmer_recovery(text,boolean,text,text,uuid,uuid) from public,anon,authenticated;
grant execute on function cw_private.programmer_recovery(text,boolean,text,text,uuid,uuid) to service_role;
create or replace function public.cw_programmer_recovery(p_action text,p_valid boolean,p_digest text,p_email text,p_user uuid,p_session uuid)
returns text language sql security invoker set search_path='' as $$
 select cw_private.programmer_recovery(p_action,p_valid,p_digest,p_email,p_user,p_session)
$$;
revoke all on function public.cw_programmer_recovery(text,boolean,text,text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.cw_programmer_recovery(text,boolean,text,text,uuid,uuid) to service_role;
