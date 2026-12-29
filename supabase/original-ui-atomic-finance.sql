begin;
create or replace function public.cw_add_wash(p_shop text,p_wash jsonb,p_debt jsonb) returns void language plpgsql security invoker set search_path='' as $$
begin
 insert into public.cw_records(shop_id,kind,payload) values(p_shop,'transactions',p_wash);
 if p_debt is not null then
   if (p_wash->>'price')::numeric <= 0 or (p_debt->>'amount')::numeric is distinct from (p_wash->>'price')::numeric then raise exception 'invalid debt amount'; end if;
   insert into public.cw_records(shop_id,kind,payload) values(p_shop,'debts',p_debt);
 end if;
end $$;
create or replace function cw_private.settle(p_shop text,p_id text,p_details jsonb) returns void language plpgsql security definer set search_path='' as $$
declare debt jsonb;
begin
 if not cw_private.record_access(p_shop,'read','debts') or cw_private.role() is null then raise exception 'not authorized'; end if;
 delete from public.cw_records where shop_id=p_shop and kind='debts' and id=p_id returning payload into debt;
 if debt is null then raise exception 'debt not found'; end if;
 insert into public.cw_records(shop_id,kind,payload) values(p_shop,'debtRepayments',(p_details - array['debtorName','amount','password','ownerPass','workerPass']) || jsonb_build_object('debtorName',debt->'debtorName','amount',debt->'amount','debtId',p_id));
end $$;
create or replace function public.cw_settle_debt(p_shop text,p_id text,p_details jsonb) returns void language sql security invoker set search_path='' as $$
select cw_private.settle(p_shop,p_id,p_details)
$$;
revoke all on function public.cw_add_wash(text,jsonb,jsonb),public.cw_settle_debt(text,text,jsonb),cw_private.settle(text,text,jsonb) from public,anon;
grant execute on function public.cw_add_wash(text,jsonb,jsonb),public.cw_settle_debt(text,text,jsonb),cw_private.settle(text,text,jsonb) to authenticated;
commit;