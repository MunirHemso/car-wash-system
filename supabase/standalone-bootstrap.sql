-- Buroj Dev Car Wash: blank single-business installation.
-- Initial schema, intended for a NEW, empty Supabase project only.
-- Browser writes are deliberately denied until audited mutation routes are added.
begin;

create schema app_private;
revoke all on schema app_private from public, anon, authenticated;
grant usage on schema app_private to authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete restrict,
  display_name text not null check (char_length(btrim(display_name)) > 0),
  role text not null check (role in ('owner', 'worker')),
  active boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.business_settings (
  id boolean primary key default true check (id = true),
  name text not null check (char_length(btrim(name)) > 0),
  phone text,
  address text,
  tax_number text,
  currency char(3) not null default 'TRY',
  language text not null default 'ar' check (language in ('ar','tr','en')),
  timezone text not null default 'Europe/Istanbul',
  created_at timestamptz not null default now()
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) > 0),
  phone text,
  vehicle_plate text,
  notes text,
  created_at timestamptz not null default now()
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) > 0),
  price numeric(12,2) not null check (price >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.customers(id) on delete restrict,
  service_id uuid references public.services(id) on delete restrict,
  vehicle_category text not null,
  car_model text,
  plate text not null check (char_length(btrim(plate)) > 0),
  service text not null,
  price numeric(12,2) not null check (price >= 0),
  paid numeric(12,2) not null default 0 check (paid >= 0 and paid <= price),
  method text not null check (method in ('cash','bank','card','debt')),
  notes text,
  start_time time,
  end_time time,
  date date not null default current_date,
  before_photo_path text,
  after_photo_path text,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  check (method = 'debt' or paid = price)
);
create index transactions_date_idx on public.transactions(date desc);
create index transactions_customer_idx on public.transactions(customer_id);
create index transactions_service_idx on public.transactions(service_id);
create index transactions_creator_idx on public.transactions(created_by);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  category text not null,
  title text not null,
  amount numeric(12,2) not null check (amount > 0),
  notes text,
  date date not null default current_date,
  time time,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index expenses_date_idx on public.expenses(date desc);
create index expenses_creator_idx on public.expenses(created_by);

create table public.debts (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid unique references public.transactions(id) on delete restrict,
  customer_id uuid references public.customers(id) on delete restrict,
  debtor_name text not null,
  phone text,
  service text,
  amount numeric(12,2) not null check (amount > 0),
  date date not null default current_date,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index debts_date_idx on public.debts(date desc);
create index debts_customer_idx on public.debts(customer_id);
create index debts_creator_idx on public.debts(created_by);

create table public.debt_repayments (
  id uuid primary key default gen_random_uuid(),
  debt_id uuid not null references public.debts(id) on delete restrict,
  amount numeric(12,2) not null check (amount > 0),
  method text not null check (method in ('cash','bank','card')),
  notes text,
  date date not null default current_date,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index debt_repayments_debt_idx on public.debt_repayments(debt_id);
create index debt_repayments_date_idx on public.debt_repayments(date desc);
create index debt_repayments_creator_idx on public.debt_repayments(created_by);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  date date not null default current_date,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index announcements_date_idx on public.announcements(date desc);
create index announcements_creator_idx on public.announcements(created_by);

-- Role metadata is admin-provisioned, not editable through the browser.
-- A narrow private helper avoids recursive RLS policies on profiles.
create function app_private.active_role()
returns text
language sql stable security definer set search_path = ''
as $$
  select role from public.profiles
  where id = (select auth.uid()) and active;
$$;
revoke all on function app_private.active_role() from public, anon, authenticated;
grant execute on function app_private.active_role() to authenticated;

do $$
declare t text;
begin
  foreach t in array array['profiles','business_settings','customers','services',
    'transactions','expenses','debts','debt_repayments','announcements']
  loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public, anon, authenticated',t);
    execute format('grant select on public.%I to authenticated',t);
    execute format('grant select, insert, update, delete on public.%I to service_role',t);
  end loop;
end $$;

create policy profile_read on public.profiles for select to authenticated
using (id = (select auth.uid()) or (select app_private.active_role()) = 'owner');

-- No account is automatically elevated just for signing up.
-- Users without active app profiles cannot read business data.
do $$
declare t text;
begin
  foreach t in array array['business_settings','customers','services',
    'transactions','expenses','debts','debt_repayments','announcements']
  loop
    execute format('create policy active_staff_read on public.%I for select to authenticated
      using ((select app_private.active_role()) in (''owner'', ''worker''))',t);
  end loop;
end $$;
commit;

-- Initial owner provisioning is an authenticated, admin-controlled step.
-- Do not grant INSERT/UPDATE on profiles to anon/authenticated.
-- Financial mutations, debt settlement, role management and private Storage
-- require audited APIs and isolation tests before an application goes live.

