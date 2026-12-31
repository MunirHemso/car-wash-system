-- Fresh installation only. Schema derived from the running cw_* application; no account or shop data.
begin;
create schema cw_private;
revoke all on schema cw_private from public, anon, authenticated;
grant usage on schema cw_private to authenticated, service_role;
create table public.cw_profiles (
  user_id uuid not null,
  role text not null,
  active boolean default true not null,
  constraint cw_profiles_pkey PRIMARY KEY (user_id),
  constraint cw_profiles_role_check CHECK ((role = ANY (ARRAY['programmer'::text, 'owner'::text]))),
  constraint cw_profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);
alter table public.cw_profiles enable row level security;
revoke all on public.cw_profiles from public, anon, authenticated;
grant select, insert, update, delete on public.cw_profiles to service_role;
grant select on public.cw_profiles to authenticated;
create table public.cw_plans (
  id text not null,
  payload jsonb not null,
  constraint cw_plans_payload_check CHECK ((jsonb_typeof(payload) = 'object'::text)),
  constraint cw_plans_pkey PRIMARY KEY (id)
);
alter table public.cw_plans enable row level security;
revoke all on public.cw_plans from public, anon, authenticated;
grant select, insert, update, delete on public.cw_plans to service_role;
grant select, insert, delete on public.cw_plans to authenticated;
grant update(payload) on public.cw_plans to authenticated;
create table public.cw_shops (
  id text not null,
  payload jsonb not null,
  owner_email text generated always as (lower((payload ->> 'ownerEmail'::text))) stored not null,
  worker_email text generated always as (lower(NULLIF((payload ->> 'workerEmail'::text), ''::text))) stored,
  constraint cw_shops_owner_email_check CHECK ((length(owner_email) > 3)),
  constraint cw_shops_payload_check CHECK (((jsonb_typeof(payload) = 'object'::text) AND (NOT (payload ?| ARRAY['ownerPass'::text, 'workerPass'::text, 'password'::text])))),
  constraint cw_shops_pkey PRIMARY KEY (id)
);
alter table public.cw_shops enable row level security;
revoke all on public.cw_shops from public, anon, authenticated;
grant select, insert, update, delete on public.cw_shops to service_role;
grant select, insert, delete on public.cw_shops to authenticated;
grant update(payload) on public.cw_shops to authenticated;
create table public.cw_records (
  shop_id text not null,
  kind text not null,
  id text default (gen_random_uuid())::text not null,
  payload jsonb not null,
  constraint cw_records_kind_check CHECK ((kind = ANY (ARRAY['transactions'::text, 'expenses'::text, 'debts'::text, 'debtRepayments'::text, 'announcements'::text, 'washing'::text]))),
  constraint cw_records_payload_check CHECK ((jsonb_typeof(payload) = 'object'::text)),
  constraint cw_records_pkey PRIMARY KEY (shop_id, kind, id),
  constraint cw_records_shop_id_fkey FOREIGN KEY (shop_id) REFERENCES public.cw_shops(id) ON DELETE RESTRICT
);
alter table public.cw_records enable row level security;
revoke all on public.cw_records from public, anon, authenticated;
grant select, insert, update, delete on public.cw_records to service_role;
grant select, insert, delete on public.cw_records to authenticated;
grant update(payload) on public.cw_records to authenticated;
CREATE UNIQUE INDEX cw_one_active_plate ON public.cw_records USING btree (shop_id, upper(regexp_replace((payload ->> 'plate'::text), '[[:space:]-]'::text, ''::text, 'g'::text))) WHERE (kind = 'washing'::text);
CREATE INDEX cw_shops_owner_idx ON public.cw_shops USING btree (owner_email);
CREATE UNIQUE INDEX cw_shops_worker_idx ON public.cw_shops USING btree (worker_email) WHERE (worker_email IS NOT NULL);
create unique index cw_single_owner on public.cw_profiles ((role)) where role='owner';
create unique index cw_single_shop on public.cw_shops ((true));
CREATE OR REPLACE FUNCTION cw_private.role()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
select role from public.cw_profiles where user_id=(select auth.uid()) and active
$function$;
revoke all on function cw_private.role() from public, anon, authenticated;
grant execute on function cw_private.role() to authenticated;
CREATE OR REPLACE FUNCTION cw_private.email()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
select lower(coalesce((select email from auth.users where id=auth.uid()),''))
$function$;
revoke all on function cw_private.email() from public, anon, authenticated;
grant execute on function cw_private.email() to authenticated;
create function cw_private.active_shop(p jsonb) returns boolean language sql stable set search_path='' as $body$
select coalesce(p->>'status','')='active' and (coalesce(p->>'licenseMode','') in ('sale','lifetime') or (coalesce(p->>'subscriptionExpiry','') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' and p->>'subscriptionExpiry' >= to_char((now() at time zone 'Europe/Istanbul')::date,'YYYY-MM-DD')))
$body$;
revoke all on function cw_private.active_shop(p jsonb) from public, anon, authenticated;
CREATE OR REPLACE FUNCTION cw_private.record_access(sid text, operation text, k text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
select exists(select 1 from public.cw_shops s where s.id=sid AND (
 cw_private.role()='programmer' or
 (cw_private.active_shop(s.payload) and (
 (cw_private.role()='owner' and s.owner_email=cw_private.email()) or
 (cw_private.role()='worker' and s.worker_email=cw_private.email() and (operation='read' or (operation='insert' and k in ('transactions','expenses','debts'))))
 ))))
$function$;
revoke all on function cw_private.record_access(sid text, operation text, k text) from public, anon, authenticated;
grant execute on function cw_private.record_access(sid text, operation text, k text) to authenticated;
CREATE OR REPLACE FUNCTION cw_private.settle(p_shop text, p_id text, p_details jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare debt jsonb;
begin
 if not cw_private.record_access(p_shop,'read','debts') or cw_private.role() is null then raise exception 'not authorized'; end if;
 delete from public.cw_records where shop_id=p_shop and kind='debts' and id=p_id returning payload into debt;
 if debt is null then raise exception 'debt not found'; end if;
 insert into public.cw_records(shop_id,kind,payload) values(p_shop,'debtRepayments',(p_details - array['debtorName','amount','password','ownerPass','workerPass']) || jsonb_build_object('debtorName',debt->'debtorName','amount',debt->'amount','debtId',p_id));
end $function$;
revoke all on function cw_private.settle(p_shop text, p_id text, p_details jsonb) from public, anon, authenticated;
grant execute on function cw_private.settle(p_shop text, p_id text, p_details jsonb) to authenticated;
create function cw_private.shop_guard() returns trigger language plpgsql security definer set search_path='' as $body$
begin
 if auth.jwt()->>'role'='service_role' or cw_private.role()='programmer' then return new; end if;
 if cw_private.role() is distinct from 'owner' or lower(new.payload->>'ownerEmail') is distinct from cw_private.email() then raise exception 'not authorized'; end if;
 if tg_op <> 'UPDATE' then raise exception 'only the programmer may create the shop'; end if;
 if new.id<>old.id or (new.payload - array['name','owner','taxNumber','phone','address']) is distinct from (old.payload - array['name','owner','taxNumber','phone','address']) then raise exception 'only profile details may be updated'; end if;
 return new;
end $body$;
revoke all on function cw_private.shop_guard() from public, anon, authenticated;
create policy cw_plan_read on public.cw_plans for SELECT to authenticated using ((( SELECT cw_private.role() AS role) IS NOT NULL));
create policy cw_plan_write on public.cw_plans for ALL to authenticated using ((( SELECT cw_private.role() AS role) = 'programmer'::text)) with check ((( SELECT cw_private.role() AS role) = 'programmer'::text));
create policy cw_profile_self on public.cw_profiles for SELECT to authenticated using (((user_id = ( SELECT auth.uid() AS uid)) AND active));
create policy cw_records_delete on public.cw_records for DELETE to authenticated using (cw_private.record_access(shop_id, 'delete'::text, kind));
create policy cw_records_insert on public.cw_records for INSERT to authenticated with check (cw_private.record_access(shop_id, 'insert'::text, kind));
create policy cw_records_read on public.cw_records for SELECT to authenticated using (cw_private.record_access(shop_id, 'read'::text, kind));
create policy cw_records_update on public.cw_records for UPDATE to authenticated using (cw_private.record_access(shop_id, 'update'::text, kind)) with check (cw_private.record_access(shop_id, 'update'::text, kind));
create policy cw_shop_change on public.cw_shops for UPDATE to authenticated using (((( SELECT cw_private.role() AS role) = 'programmer'::text) OR ((( SELECT cw_private.role() AS role) = 'owner'::text) AND (owner_email = ( SELECT cw_private.email() AS email))))) with check (((( SELECT cw_private.role() AS role) = 'programmer'::text) OR ((( SELECT cw_private.role() AS role) = 'owner'::text) AND (owner_email = ( SELECT cw_private.email() AS email)))));
create policy cw_shop_create on public.cw_shops for INSERT to authenticated with check ((select cw_private.role())='programmer');
create policy cw_shop_delete on public.cw_shops for DELETE to authenticated using ((select cw_private.role())='programmer');
create policy cw_shop_read on public.cw_shops for SELECT to authenticated using (((( SELECT cw_private.role() AS role) = 'programmer'::text) OR ((( SELECT cw_private.role() AS role) = 'owner'::text) AND (owner_email = ( SELECT cw_private.email() AS email))) OR ((( SELECT cw_private.role() AS role) = 'worker'::text) AND (worker_email = ( SELECT cw_private.email() AS email)))));
CREATE TRIGGER cw_shop_guard BEFORE INSERT OR UPDATE ON public.cw_shops FOR EACH ROW EXECUTE FUNCTION cw_private.shop_guard();
CREATE OR REPLACE FUNCTION public.cw_add_wash(p_shop text, p_wash jsonb, p_debt jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 insert into public.cw_records(shop_id,kind,payload) values(p_shop,'transactions',p_wash);
 if p_debt is not null then
   if (p_wash->>'price')::numeric <= 0 or (p_debt->>'amount')::numeric is distinct from (p_wash->>'price')::numeric then raise exception 'invalid debt amount'; end if;
   insert into public.cw_records(shop_id,kind,payload) values(p_shop,'debts',p_debt);
 end if;
end $function$;
revoke all on function public.cw_add_wash(p_shop text, p_wash jsonb, p_debt jsonb) from public, anon, authenticated;
grant execute on function public.cw_add_wash(p_shop text, p_wash jsonb, p_debt jsonb) to authenticated, service_role;
CREATE OR REPLACE FUNCTION public.cw_finish_wash(p_shop text, p_id text, p_finish jsonb, p_debt jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare intake jsonb; amount numeric := (p_finish->>'price')::numeric;
method text := p_finish->>'method';
begin
 if amount is null or amount<=0 or method is null or method not in ('كاش','بنك','دين')
 or coalesce(p_finish->>'afterPhoto','') !~ '^data:image/(webp|jpeg);base64,'
 or length(p_finish->>'afterPhoto')>11000
 or (method='دين') is distinct from (p_debt is not null)
 or (method='دين' and coalesce(trim(p_debt->>'debtorName'),'')='') then
   raise exception 'Invalid checkout';
 end if;
 delete from public.cw_records where shop_id=p_shop and kind='washing' and id=p_id returning payload into intake;
 if not found then raise exception 'WASH_CLOSED'; end if;
 insert into public.cw_records(shop_id,kind,id,payload)
 values(p_shop,'transactions',p_id,intake||jsonb_build_object(
 'method',method,'price',amount,'paid',case when method='دين' then 0 else amount end,
 'date',p_finish->>'date','endDate',p_finish->>'date','endTime',p_finish->>'endTime',
 'finishedAt',now(),'recordedAt',p_finish->>'endTime','afterPhoto',p_finish->>'afterPhoto','notes',p_finish->>'notes'));
 if method='دين' then
 insert into public.cw_records(shop_id,kind,payload) values(p_shop,'debts',
 jsonb_build_object('washId',p_id,'amount',amount,'date',p_finish->>'date','service',intake->>'service',
 'debtorName',p_debt->>'debtorName','phone',p_debt->>'phone','addedBy',p_debt->>'addedBy'));
 end if;
end $function$;
revoke all on function public.cw_finish_wash(p_shop text, p_id text, p_finish jsonb, p_debt jsonb) from public, anon, authenticated;
grant execute on function public.cw_finish_wash(p_shop text, p_id text, p_finish jsonb, p_debt jsonb) to authenticated, service_role;
CREATE OR REPLACE FUNCTION public.cw_programmer_reset_financial(p_owner_email text, p_confirmation text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_email text := lower(trim(p_owner_email)); v_ids text[]; v_deleted integer; v_total integer := 0; v_kind text; v_counts jsonb := '{}'::jsonb;
begin
 if auth.uid() is null or not exists(select 1 from public.cw_profiles where user_id=auth.uid() and role='programmer' and active=true) then raise exception 'Not authorized'; end if;
 if coalesce(v_email,'')='' or p_confirmation is distinct from v_email then raise exception 'Confirmation does not match owner email'; end if;
 if not exists(select 1 from public.cw_shops where owner_email=v_email) then raise exception 'Owner account not found'; end if;
 select array_agg(id) into v_ids from public.cw_shops where lower(coalesce(owner_email,payload->>'ownerEmail',''))=v_email;
 if coalesce(array_length(v_ids,1),0)=0 then raise exception 'No shops linked to owner'; end if;
 foreach v_kind in array array['transactions','expenses','debts','debtRepayments','washing'] loop
  delete from public.cw_records where shop_id=any(v_ids) and kind=v_kind;
  get diagnostics v_deleted=row_count;
  v_counts:=v_counts||jsonb_build_object(v_kind,v_deleted); v_total:=v_total+v_deleted;
 end loop;
 return jsonb_build_object('ok',true,'deleted',v_total,'counts',v_counts,'shops',array_length(v_ids,1));
end $function$;
revoke all on function public.cw_programmer_reset_financial(p_owner_email text, p_confirmation text) from public, anon, authenticated;
grant execute on function public.cw_programmer_reset_financial(p_owner_email text, p_confirmation text) to authenticated, service_role;
CREATE OR REPLACE FUNCTION public.cw_settle_debt(p_shop text, p_id text, p_details jsonb)
 RETURNS void
 LANGUAGE sql
 SET search_path TO ''
AS $function$
select cw_private.settle(p_shop,p_id,p_details)
$function$;
revoke all on function public.cw_settle_debt(p_shop text, p_id text, p_details jsonb) from public, anon, authenticated;
grant execute on function public.cw_settle_debt(p_shop text, p_id text, p_details jsonb) to authenticated, service_role;
commit;
