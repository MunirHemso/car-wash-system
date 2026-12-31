-- READ ONLY assertions for a fresh disposable project; do not run against existing shops.
do $$
declare n integer;
begin
 select count(*) into n from pg_class c join pg_namespace s on s.oid=c.relnamespace where s.nspname='public' and c.relname in ('cw_profiles','cw_plans','cw_shops','cw_records') and c.relrowsecurity;
 if n<>4 then raise exception 'RLS missing'; end if;
 if has_table_privilege('anon','public.cw_records','SELECT') or has_table_privilege('anon','public.cw_shops','SELECT') or has_table_privilege('authenticated','public.cw_profiles','INSERT') or has_table_privilege('authenticated','public.cw_profiles','UPDATE') then raise exception 'Unexpected access'; end if;
 if has_function_privilege('anon','public.cw_programmer_reset_financial(text,text)','EXECUTE') then raise exception 'Anonymous reset access'; end if;
 if not has_column_privilege('authenticated','public.cw_records','payload','UPDATE') then raise exception 'Missing payload grant'; end if;
 if exists(select 1 from public.cw_profiles) or exists(select 1 from public.cw_shops) or exists(select 1 from public.cw_records) or exists(select 1 from public.cw_plans) then raise exception 'Not a fresh installation'; end if;
 if not exists(select 1 from pg_indexes where schemaname='public' and indexname='cw_single_owner') or not exists(select 1 from pg_indexes where schemaname='public' and indexname='cw_single_shop') then raise exception 'Single shop constraint missing'; end if;
 raise notice 'Fresh schema checks passed';
end $$;
