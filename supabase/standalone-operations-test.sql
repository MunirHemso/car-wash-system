-- Development database only; all data is rolled back. Requires an active owner.
begin;
select set_config('request.jwt.claim.sub',
  (select id::text from public.profiles where role='owner' and active order by created_at limit 1),true);
set local role authenticated;
do $$
declare s uuid; w uuid; d uuid; p uuid;
begin
  if app_private.active_role() is distinct from 'owner' then
    raise exception 'Owner role unavailable';
  end if;
  insert into public.services(name,price) values ('TEMP SQL TEST',100) returning id into s;
  w := public.record_wash('TEMP-TEST','car','',s,100,0,'debt',current_date,'TEST ONLY','','');
  select id into d from public.debts where transaction_id=w;
  if d is null then raise exception 'Atomic debt missing'; end if;
  p := public.repay_debt(d,40,'cash',current_date,'TEMP');
  if p is null or (select sum(amount) from public.debt_repayments where debt_id=d) <> 40
  then raise exception 'Repayment missing'; end if;
  begin
    perform public.repay_debt(d,61,'cash',current_date,'TEMP');
    raise exception 'Overpayment was allowed';
  exception when sqlstate '22023' then null;
  end;
  if has_table_privilege('authenticated','public.transactions','insert') then
    raise exception 'Direct finance write allowed';
  end if;
  if has_function_privilege('anon','public.record_wash(text,text,text,uuid,numeric,numeric,text,date,text,text,text)','execute') then
    raise exception 'Anonymous record_wash permission';
  end if;
end $$;
reset role;
rollback;
