-- ORO: Firebase-authenticated customer account access.
-- Run after firebase-auth-migration.sql in Supabase SQL Editor.
-- Requires Firebase configured under Supabase Authentication > Third-party Auth
-- and Firebase ID tokens carrying role=authenticated.
begin;

alter table public.customer_profiles alter column user_id drop not null;

-- Customer profile rows are identified by Firebase UID for new Firebase accounts.
create unique index if not exists customer_profiles_firebase_uid_uidx
  on public.customer_profiles(firebase_uid) where firebase_uid is not null;

drop policy if exists "Firebase customers read own profile" on public.customer_profiles;
create policy "Firebase customers read own profile"
on public.customer_profiles for select to authenticated
using (firebase_uid = (select auth.jwt()->>'sub'));

drop policy if exists "Firebase customers insert own profile" on public.customer_profiles;
create policy "Firebase customers insert own profile"
on public.customer_profiles for insert to authenticated
with check (firebase_uid = (select auth.jwt()->>'sub'));

drop policy if exists "Firebase customers update own profile" on public.customer_profiles;
create policy "Firebase customers update own profile"
on public.customer_profiles for update to authenticated
using (firebase_uid = (select auth.jwt()->>'sub'))
with check (firebase_uid = (select auth.jwt()->>'sub'));

drop policy if exists "Firebase customers read own orders" on public.orders;
create policy "Firebase customers read own orders"
on public.orders for select to authenticated
using (exists (select 1 from public.customer_profiles p where p.id=orders.customer_id and p.firebase_uid=(select auth.jwt()->>'sub')));

drop policy if exists "Firebase customers read own order items" on public.order_items;
create policy "Firebase customers read own order items"
on public.order_items for select to authenticated
using (exists (select 1 from public.orders o join public.customer_profiles p on p.id=o.customer_id where o.id=order_items.order_id and p.firebase_uid=(select auth.jwt()->>'sub')));

drop policy if exists "Firebase users upload own avatar" on storage.objects;
create policy "Firebase users upload own avatar"
on storage.objects for insert to authenticated
with check (bucket_id='avatars' and (storage.foldername(name))[1]=(select auth.jwt()->>'sub'));

drop policy if exists "Firebase users update own avatar" on storage.objects;
create policy "Firebase users update own avatar"
on storage.objects for update to authenticated
using (bucket_id='avatars' and (storage.foldername(name))[1]=(select auth.jwt()->>'sub'))
with check (bucket_id='avatars' and (storage.foldername(name))[1]=(select auth.jwt()->>'sub'));

commit;
