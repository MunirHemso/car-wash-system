-- Apply after standalone-bootstrap.sql on a single-shop installation.
-- Finance writes are atomic; authentication role is always resolved server-side.
begin;

-- Workers can see only the financial records they created. Owners see all.
alter policy active_staff_read on public.transactions to authenticated
using ((select app_private.active_role()) = 'owner' or
  ((select app_private.active_role()) = 'worker' and created_by = (select auth.uid())));
alter policy active_staff_read on public.expenses to authenticated
using ((select app_private.active_role()) = 'owner' or
  ((select app_private.active_role()) = 'worker' and created_by = (select auth.uid())));
alter policy active_staff_read on public.debts to authenticated
using ((select app_private.active_role()) = 'owner' or
  ((select app_private.active_role()) = 'worker' and created_by = (select auth.uid())));
alter policy active_staff_read on public.debt_repayments to authenticated
using ((select app_private.active_role()) = 'owner' or
  ((select app_private.active_role()) = 'worker' and exists (
     select 1 from public.debts d where d.id = debt_id and d.created_by = (select auth.uid())
  )));

-- Owners manage shop settings, customer records, services and notices. Staff
-- cannot create or grant themselves roles or modify financial history.
grant insert, update on public.business_settings, public.customers, public.services to authenticated;
do $$
declare t text;
begin
  foreach t in array array['business_settings','customers','services'] loop
    execute format('create policy owner_insert on public.%I for insert to authenticated with check ((select app_private.active_role()) = ''owner'')',t);
    execute format('create policy owner_update on public.%I for update to authenticated using ((select app_private.active_role()) = ''owner'') with check ((select app_private.active_role()) = ''owner'')',t);
  end loop;
end $$;
grant insert, delete on public.announcements to authenticated;
create policy owner_insert on public.announcements for insert to authenticated
with check ((select app_private.active_role()) = 'owner' and created_by = (select auth.uid()));
create policy owner_delete on public.announcements for delete to authenticated
using ((select app_private.active_role()) = 'owner');

grant insert on public.expenses to authenticated;
create policy staff_insert on public.expenses for insert to authenticated
with check ((select app_private.active_role()) in ('owner','worker')
 and created_by = (select auth.uid()));

-- The private functions are not exposed by PostgREST. Their public wrappers
-- run as invoker. The private helpers validate identity and role and do not
-- accept a caller-selected created_by. No direct insert permission is granted
-- on transactions, debts or debt_repayments.
create function app_private.record_wash(
  p_plate text, p_vehicle_category text, p_car_model text, p_service_id uuid,
  p_price numeric, p_paid numeric, p_method text, p_date date,
  p_debtor_name text, p_phone text, p_notes text
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  role_name text := app_private.active_role();
  service_name text;
  wash_id uuid;
begin
  if uid is null or role_name is null or role_name not in ('owner','worker') then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_plate is null or btrim(p_plate) = '' or
     p_vehicle_category is null or btrim(p_vehicle_category) = '' or
     p_service_id is null or p_date is null or
     p_price is null or p_paid is null or p_price < 0 or p_paid < 0 or p_paid > p_price or
     p_price <> round(p_price,2) or p_paid <> round(p_paid,2) or
     p_method is null or p_method not in ('cash','bank','card','debt') then
    raise exception 'Invalid wash details' using errcode = '22023';
  end if;
  if p_method = 'debt' then
    if p_paid <> 0 or p_price <= 0 or p_debtor_name is null or btrim(p_debtor_name) = '' then
      raise exception 'Debt requires an unpaid wash and debtor name' using errcode = '22023';
    end if;
  elsif p_paid <> p_price then
    raise exception 'Non-debt wash must be fully paid' using errcode = '22023';
  end if;
  select s.name into service_name from public.services s where s.id = p_service_id and s.active;
  if service_name is null then raise exception 'Service unavailable' using errcode = '22023'; end if;
  insert into public.transactions (
    plate, vehicle_category, car_model, service_id, service, price, paid, method, date, notes, created_by
  ) values (
    upper(btrim(p_plate)), p_vehicle_category, nullif(btrim(p_car_model),''), p_service_id,
    service_name, p_price, p_paid, p_method, p_date, p_notes, uid
  ) returning id into wash_id;
  if p_method = 'debt' then
    insert into public.debts (transaction_id, debtor_name, phone, service, amount, date, created_by)
    values (wash_id, btrim(p_debtor_name), nullif(btrim(p_phone),''), service_name, p_price, p_date, uid);
  end if;
  return wash_id;
end;
$$;
revoke all on function app_private.record_wash(text,text,text,uuid,numeric,numeric,text,date,text,text,text) from public, anon, authenticated;
grant execute on function app_private.record_wash(text,text,text,uuid,numeric,numeric,text,date,text,text,text) to authenticated;
create function public.record_wash(
  p_plate text, p_vehicle_category text, p_car_model text, p_service_id uuid,
  p_price numeric, p_paid numeric, p_method text, p_date date,
  p_debtor_name text, p_phone text, p_notes text
) returns uuid language sql security invoker set search_path = ''
as $$ select app_private.record_wash(p_plate,p_vehicle_category,p_car_model,p_service_id,p_price,p_paid,p_method,p_date,p_debtor_name,p_phone,p_notes); $$;
revoke all on function public.record_wash(text,text,text,uuid,numeric,numeric,text,date,text,text,text) from public, anon, authenticated;
grant execute on function public.record_wash(text,text,text,uuid,numeric,numeric,text,date,text,text,text) to authenticated;

create function app_private.repay_debt(
  p_debt_id uuid, p_amount numeric, p_method text, p_date date, p_notes text
) returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  total numeric;
  already_paid numeric;
  repayment_id uuid;
begin
  if uid is null or app_private.active_role() is distinct from 'owner' then
    raise exception 'Owner access required' using errcode = '42501';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount <> round(p_amount,2)
      or p_date is null or p_method is null or p_method not in ('cash','bank','card') then
    raise exception 'Invalid repayment' using errcode = '22023';
  end if;
  -- Serialize simultaneous repayments on the same debt.
  select d.amount into total from public.debts d where d.id = p_debt_id for update;
  if total is null then raise exception 'Debt not found' using errcode = '22023'; end if;
  select coalesce(sum(r.amount),0) into already_paid from public.debt_repayments r where r.debt_id = p_debt_id;
  if p_amount > total - already_paid then
    raise exception 'Repayment exceeds outstanding balance' using errcode = '22023';
  end if;
  insert into public.debt_repayments (debt_id,amount,method,date,notes,created_by)
  values (p_debt_id,p_amount,p_method,p_date,p_notes,uid) returning id into repayment_id;
  return repayment_id;
end;
$$;
revoke all on function app_private.repay_debt(uuid,numeric,text,date,text) from public, anon, authenticated;
grant execute on function app_private.repay_debt(uuid,numeric,text,date,text) to authenticated;
create function public.repay_debt(p_debt_id uuid,p_amount numeric,p_method text,p_date date,p_notes text)
returns uuid language sql security invoker set search_path = ''
as $$ select app_private.repay_debt(p_debt_id,p_amount,p_method,p_date,p_notes); $$;
revoke all on function public.repay_debt(uuid,numeric,text,date,text) from public, anon, authenticated;
grant execute on function public.repay_debt(uuid,numeric,text,date,text) to authenticated;
commit;
