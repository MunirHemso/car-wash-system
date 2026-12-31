-- New independent installations only. No credentials in SQL.
begin;
create table cw_private.setup_state (
 id boolean primary key default true check(id),
 consumed_at timestamptz,
 window_start timestamptz not null default now(),
 attempts integer not null default 0 check(attempts>=0),
 last_invite timestamptz
);
alter table cw_private.setup_state enable row level security;
revoke all on cw_private.setup_state from public, anon, authenticated;
grant select, update on cw_private.setup_state to service_role;
insert into cw_private.setup_state(id, consumed_at)
values(true, case when exists(select 1 from public.cw_profiles where role='programmer') then now() end);
-- Independent install has at most one programmer; even deleting that account never reopens setup.
create unique index cw_single_programmer on public.cw_profiles(role) where role='programmer';

create function public.cw_setup_gate(p_action text, p_valid boolean)
returns text language plpgsql security invoker set search_path='' as $$
declare s cw_private.setup_state%rowtype; t timestamptz:=clock_timestamp();
begin
 select * into strict s from cw_private.setup_state where id=true for update;
 if s.consumed_at is not null or exists(select 1 from public.cw_profiles where role='programmer') then return 'closed'; end if;
 if p_action='status' then return 'open'; end if;
 if p_action not in ('invite','claim') then return 'invalid'; end if;
 if s.window_start <= t - interval '15 minutes' then
  s.window_start:=t; s.attempts:=0;
 end if;
 if s.attempts>=8 then return 'limited'; end if;
 update cw_private.setup_state set window_start=s.window_start,attempts=s.attempts+1 where id=true;
 if p_valid is distinct from true then return 'invalid'; end if;
 if p_action='invite' then
  if s.last_invite is not null and s.last_invite>t-interval '60 seconds' then return 'cooldown'; end if;
  update cw_private.setup_state set last_invite=t where id=true;
 end if;
 return 'allowed';
end $$;
revoke all on function public.cw_setup_gate(text,boolean) from public,anon,authenticated;
grant execute on function public.cw_setup_gate(text,boolean) to service_role;

-- Private trusted function reads auth.users without exposing it or granting table access.
create function cw_private.first_programmer(p_user uuid,p_email text)
returns text language plpgsql security definer set search_path='' as $$
declare s cw_private.setup_state%rowtype;
begin
 select * into strict s from cw_private.setup_state where id=true for update;
 if s.consumed_at is not null or exists(select 1 from public.cw_profiles where role='programmer') then return 'closed'; end if;
 if not exists(select 1 from auth.users where id=p_user and lower(email)=lower(p_email) and email_confirmed_at is not null and coalesce(encrypted_password,'')<>'') then return 'unverified'; end if;
 if exists(select 1 from public.cw_profiles where user_id=p_user) then return 'conflict'; end if;
 insert into public.cw_profiles(user_id,role,active) values(p_user,'programmer',true);
 update cw_private.setup_state set consumed_at=clock_timestamp() where id=true;
 return 'activated';
end $$;
revoke all on function cw_private.first_programmer(uuid,text) from public,anon,authenticated;
grant execute on function cw_private.first_programmer(uuid,text) to service_role;

create function public.cw_setup_claim(p_user uuid,p_email text)
returns text language sql security invoker set search_path='' as $$
select cw_private.first_programmer(p_user,p_email)
$$;
revoke all on function public.cw_setup_claim(uuid,text) from public,anon,authenticated;
grant execute on function public.cw_setup_claim(uuid,text) to service_role;
commit;
