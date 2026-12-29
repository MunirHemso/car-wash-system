# Buruj Dev Car Wash — standalone development edition

This edition is a single-business installation backed by its own Supabase project.
There is no subscription check, remote programmer dashboard, or Firebase dependency
in the web application's active build. The original SaaS application remains in
the main branch, which is not deployed from this development branch.

## New installation

1. Provision a **new** Supabase project. Apply `supabase/standalone-bootstrap.sql`
   followed by `supabase/standalone-operations.sql`, once each.
2. In Supabase Auth, create and confirm the initial owner's account. From an
   authorized management session insert its Auth UUID into `public.profiles`
   with `role='owner'` and `active=true`. Never grant an owner role to an
   unverified sign-up or permit clients to write role fields.
3. In `car-wash-app`, copy `.env.example` to the untracked `.env.local`.
   Set the deployment's own Supabase URL and **publishable** key. Do not use
   a secret key or service role key in any VITE variable.
4. Run `npm ci` and `npm run build`. For a static hosting project set its
   root directory to `car-wash-app`, build command to `npm run build`, and
   output directory to `dist`. Configure the correct Auth Site URL and
   allowed redirect addresses for password recovery.
5. Sign in as the initial owner, enter business settings, then add services
   and prices. Do not use real customer data until acceptance testing passes.

## Current scope

The first standalone build includes login, password recovery, session refresh,
Arabic/Turkish/English UI, settings, customer records, services, wash records,
expenses, debt creation and partial repayment, announcements and basic reports.
Active workers can record washes and expenses and see their own financial rows;
only owners can configure services, settings, customers, notices and repay debts.
RLS and server-side functions enforce permissions independently of the UI.
Financial records are not silently deleted or edited; repayment history is retained.

## Not yet production ready

Employee onboarding through owner-controlled invitations, photo storage,
receipt printing, editing/correction workflow for historical financial records,
export/backup tooling, and full parity with the former SaaS UI require additional work.
The current deployment is for development/acceptance only. Do not point an
existing production installation at the new database until verified. Each sold
copy needs its own project, credentials, deployment, domain and initial owner.

Security advisor: review leaked-password protection in Supabase Auth before production.
No secrets, user IDs, real account emails, or business data are stored in this repository.
