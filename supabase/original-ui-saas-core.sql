-- New SaaS backend; does not read or modify Firebase or earlier standalone tables.
begin;
create schema if not exists cw_private;
revoke all on schema cw_private from public;
grant usage on schema cw_private to authenticated;
create table public.cw_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('programmer','owner','worker')),
  active boolean not null default true
);
create table public.cw_shops (
  id text primary key,
  payload jsonb not null check (jsonb_typeof(payload)='object' and not (payload ?| array['ownerPass','workerPass','password'])),
  owner_email text generated always as (lower(payload->>'ownerEmail')) stored not null,
  worker_email text generated always as (lower(nullif(payload->>'workerEmail',''))) stored,
  check (length(owner_email)>3)
);
create index cw_shops_owner_idx on public.cw_shops(owner_email);
create unique index cw_shops_worker_idx on public.cw_shops(worker_email) where worker_email is not null;
create table public.cw_plans (
  id text primary key,
  payload jsonb not null check (jsonb_typeof(payload)='object')
);
create table public.cw_records (
  shop_id text not null references public.cw_shops(id) on delete cascade,
  kind text not null check (kind in ('transactions','expenses','debts','debtRepayments','announcements')),
  id text not null default gen_random_uuid()::text,
  payload jsonb not null check (jsonb_typeof(payload)='object'),
  primary key(shop_id,kind,id)
);
create or replace function cw_private.role() returns text language sql stable security definer set search_path='' as $$
select role from public.cw_profiles where user_id=(select auth.uid()) and active
$$;
create or replace function cw_private.email() returns text language sql stable set search_path='' as $$
select lower(coalesce(auth.jwt()->>'email',''))
$$;
create or replace function cw_private.active_shop(p jsonb) returns boolean language sql stable set search_path='' as $$
select coalesce(p->>'status','')='active' and (
coalesce(p->>'licenseMode','') in ('sale','lifetime') or
case when coalesce(p->>'subscriptionExpiry','') ~ '^\d{4}-\d{2}-\d{2}$' then (p->>'subscriptionExpiry') >= to_char(current_date,'YYYY-MM-DD') else false end)
$$;
-- All direct reads are restricted to the authenticated user's scope.
alter table public.cw_profiles enable row level security;
alter table public.cw_shops enable row level security;
alter table public.cw_plans enable row level security;
alter table public.cw_records enable row level security;
revoke all on public.cw_profiles,public.cw_shops,public.cw_plans,public.cw_records from anon,authenticated;
grant select on public.cw_profiles to authenticated;
grant select,insert,delete on public.cw_shops,public.cw_plans,public.cw_records to authenticated;
grant update(payload) on public.cw_shops, public.cw_plans, public.cw_records to authenticated;
create policy cw_profile_self on public.cw_profiles for select to authenticated using(user_id=(select auth.uid()) and active);
create policy cw_shop_read on public.cw_shops for select to authenticated using(
 (select cw_private.role())='programmer' or
 ((select cw_private.role())='owner' and owner_email=(select cw_private.email())) or
 ((select cw_private.role())='worker' and worker_email=(select cw_private.email()))
);
create policy cw_shop_create on public.cw_shops for insert to authenticated with check(
 (select cw_private.role())='programmer' or ((select cw_private.role())='owner' and owner_email=(select cw_private.email()))
);
create policy cw_shop_change on public.cw_shops for update to authenticated using(
 (select cw_private.role())='programmer' or ((select cw_private.role())='owner' and owner_email=(select cw_private.email()))
) with check(
 (select cw_private.role())='programmer' or ((select cw_private.role())='owner' and owner_email=(select cw_private.email()))
);
create policy cw_shop_delete on public.cw_shops for delete to authenticated using(
 (select cw_private.role())='programmer' or ((select cw_private.role())='owner' and owner_email=(select cw_private.email()))
);
create policy cw_plan_read on public.cw_plans for select to authenticated using((select cw_private.role()) is not null);
create policy cw_plan_write on public.cw_plans for all to authenticated using((select cw_private.role())='programmer') with check((select cw_private.role())='programmer');
-- Protect licensing, ownership, and branch limits on the server, not only in React.
create or replace function cw_private.shop_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare r text:=cw_private.role(); e text:=cw_private.email(); master jsonb; n integer; lim integer; key text;
begin
 if r='programmer' then return new; end if;
 if r is distinct from 'owner' or lower(new.payload->>'ownerEmail') is distinct from e then raise exception 'not authorized'; end if;
 if tg_op='UPDATE' then
   if new.id<>old.id or (new.payload - array['name','owner','taxNumber','phone','address','workerEmail']) is distinct from (old.payload - array['name','owner','taxNumber','phone','address','workerEmail']) then
     raise exception 'only profile and branch details may be updated';
   end if;
   return new;
 end if;
 perform pg_advisory_xact_lock(hashtext(e)::bigint);
 select payload into master from public.cw_shops where owner_email=e and cw_private.active_shop(payload) order by coalesce((payload->>'isProfileOnly')::boolean,false) desc limit 1;
 if master is null then raise exception 'no active license'; end if;
 select count(*) into n from public.cw_shops where owner_email=e and coalesce((payload->>'isProfileOnly')::boolean,false)=false;
 lim:=coalesce((master->>'maxAllowedShops')::int,1);
 if n>=lim or coalesce((new.payload->>'isProfileOnly')::boolean,false) then raise exception 'branch limit reached'; end if;
 foreach key in array array['status','subscriptionType','subscriptionExpiry','maxAllowedShops','discountPercent','licenseMode','planPrice','suspendedAt','gracePeriodExpiry'] loop
   new.payload:=jsonb_set(new.payload,array[key],coalesce(master->key,'null'::jsonb),true);
 end loop;
 return new;
end $$;
create trigger cw_shop_guard before insert or update on public.cw_shops for each row execute function cw_private.shop_guard();
create or replace function cw_private.record_access(sid text, operation text, k text) returns boolean language sql stable security definer set search_path='' as $$
select exists(select 1 from public.cw_shops s where s.id=sid AND (
 cw_private.role()='programmer' or
 (cw_private.active_shop(s.payload) and (
 (cw_private.role()='owner' and s.owner_email=cw_private.email()) or
 (cw_private.role()='worker' and s.worker_email=cw_private.email() and (operation='read' or (operation='insert' and k in ('transactions','expenses','debts'))))
 ))))
$$;
create policy cw_records_read on public.cw_records for select to authenticated using(cw_private.record_access(shop_id,'read',kind));
create policy cw_records_insert on public.cw_records for insert to authenticated with check(cw_private.record_access(shop_id,'insert',kind));
create policy cw_records_update on public.cw_records for update to authenticated using(cw_private.record_access(shop_id,'update',kind)) with check(cw_private.record_access(shop_id,'update',kind));
create policy cw_records_delete on public.cw_records for delete to authenticated using(cw_private.record_access(shop_id,'delete',kind));
-- Explicitly revoke default public EXECUTE. Helpers remain in a non-exposed schema.
revoke all on all functions in schema cw_private from public,anon;
grant execute on function cw_private.role(),cw_private.email(),cw_private.record_access(text,text,text) to authenticated;
-- Default catalogue matches the original, without customer or transaction data.
insert into public.cw_plans(id,payload) values
('plan_1','{"id":"plan_1","name":"باقة شهرية (فرع واحد)","type":"monthly","durationDays":30,"price":500,"maxShops":1}'),
('plan_2','{"id":"plan_2","name":"باقة سنوية (5 فروع)","type":"yearly","durationDays":365,"price":5000,"maxShops":5}'),
('plan_3','{"id":"plan_3","name":"باقة مفتوحة مدى الحياة","type":"lifetime","durationDays":99999,"price":15000,"maxShops":10}');
commit;
