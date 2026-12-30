alter table public.cw_records drop constraint cw_records_kind_check,
 add constraint cw_records_kind_check check (kind in ('transactions','expenses','debts','debtRepayments','announcements','washing'));
create unique index cw_one_active_plate on public.cw_records(shop_id,upper(regexp_replace(payload->>'plate','[[:space:]-]','','g'))) where kind='washing';

-- Only one checkout can consume this intake. Any error rolls back the delete.
create or replace function public.cw_finish_wash(p_shop text,p_id text,p_finish jsonb,p_debt jsonb)
returns void language plpgsql security invoker set search_path='' as $$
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
end $$;
revoke execute on function public.cw_finish_wash(text,text,jsonb,jsonb) from public,anon;
grant execute on function public.cw_finish_wash(text,text,jsonb,jsonb) to authenticated;
