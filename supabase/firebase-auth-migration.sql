-- ORO Firebase Authentication migration.
-- Run this only after enabling Firebase as a Third-Party Auth provider in Supabase.
-- Supabase remains the database/storage layer; Firebase is the identity provider.
-- Existing customer_profiles.id, user_id UUID values, orders and payment records are preserved.

begin;

alter table public.customer_profiles
  add column if not exists firebase_uid text;

-- user_id remains the stable internal commerce UUID used by existing order RPCs.
-- It is no longer required to reference auth.users once Firebase becomes the identity provider.
alter table public.customer_profiles
  drop constraint if exists customer_profiles_user_id_fkey;

create unique index if not exists customer_profiles_user_id_uidx
  on public.customer_profiles(user_id) where user_id is not null;

create unique index if not exists customer_profiles_firebase_uid_uidx
  on public.customer_profiles(firebase_uid);

-- Firebase staff identities are separate from legacy Supabase Auth staff identities.
create table if not exists public.firebase_admin_users (
  firebase_uid text primary key,
  email text not null,
  role text not null default 'staff' check (role in ('owner','admin','staff')),
  created_at timestamptz not null default now()
);
alter table public.firebase_admin_users enable row level security;
revoke all on public.firebase_admin_users from public, anon, authenticated;
grant select on public.firebase_admin_users to authenticated;
grant all on public.firebase_admin_users to service_role;

drop policy if exists "Firebase staff can read own role" on public.firebase_admin_users;
create policy "Firebase staff can read own role"
on public.firebase_admin_users for select to authenticated
using (firebase_uid = (select auth.jwt()->>'sub'));

-- Profile policies use the verified Firebase UID in the Supabase third-party JWT.
drop policy if exists "Customers can read own profile" on public.customer_profiles;
drop policy if exists "Customers can update own profile" on public.customer_profiles;
drop policy if exists "Customers can insert own profile" on public.customer_profiles;
drop policy if exists "Firebase users read own profile" on public.customer_profiles;
drop policy if exists "Firebase users update own profile" on public.customer_profiles;
drop policy if exists "Firebase users insert own profile" on public.customer_profiles;

create policy "Firebase users read own profile"
on public.customer_profiles for select to authenticated
using (firebase_uid = (select auth.jwt()->>'sub'));

create policy "Firebase users update own profile"
on public.customer_profiles for update to authenticated
using (firebase_uid = (select auth.jwt()->>'sub'))
with check (firebase_uid = (select auth.jwt()->>'sub'));

create policy "Firebase users insert own profile"
on public.customer_profiles for insert to authenticated
with check (firebase_uid = (select auth.jwt()->>'sub'));

-- Customer order visibility follows the profile's Firebase UID.
drop policy if exists "Customers can read own orders" on public.orders;
drop policy if exists "Customers can read own order items" on public.order_items;
drop policy if exists "Firebase users read own orders" on public.orders;
drop policy if exists "Firebase users read own order items" on public.order_items;

create policy "Firebase users read own orders"
on public.orders for select to authenticated
using (
  exists (
    select 1 from public.customer_profiles p
    where p.id = orders.customer_id
      and p.firebase_uid = (select auth.jwt()->>'sub')
  )
);

create policy "Firebase users read own order items"
on public.order_items for select to authenticated
using (
  exists (
    select 1
    from public.orders o
    join public.customer_profiles p on p.id = o.customer_id
    where o.id = order_items.order_id
      and p.firebase_uid = (select auth.jwt()->>'sub')
  )
);

drop policy if exists "Customers can read own order status history" on public.order_status_history;
drop policy if exists "Firebase users read own order status history" on public.order_status_history;
create policy "Firebase users read own order status history"
on public.order_status_history for select to authenticated
using (
  exists (
    select 1
    from public.orders o
    join public.customer_profiles p on p.id = o.customer_id
    where o.id = order_status_history.order_id
      and p.firebase_uid = (select auth.jwt()->>'sub')
  )
);

-- Avatar object paths are keyed by Firebase UID after migration.
drop policy if exists "Users can upload own avatar" on storage.objects;
drop policy if exists "Users can update own avatar" on storage.objects;
create policy "Firebase users can upload own avatar"
on storage.objects for insert to authenticated
with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.jwt()->>'sub'));

create policy "Firebase users can update own avatar"
on storage.objects for update to authenticated
using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.jwt()->>'sub'))
with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.jwt()->>'sub'));

-- Admin order changes are performed by authenticated server APIs with service_role.
-- Remove the legacy policy because auth.uid() casts JWT sub to UUID and Firebase UIDs are strings.
drop policy if exists "Admins can update order status" on public.orders;

-- The order-history trigger stores changed_by only when the JWT subject is a UUID.
-- Firebase UIDs are not UUIDs, so keep changed_by NULL for Firebase-authenticated requests.
create or replace function public.record_order_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $
declare
  v_actor uuid;
  v_subject text := auth.jwt()->>'sub';
begin
  if v_subject ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}

-- After a Firebase user signs in and verifies their email, the server should:
-- 1) look up an existing profile by lower(email) and link firebase_uid only if currently null;
-- 2) otherwise create a profile with user_id = gen_random_uuid() and firebase_uid = verified UID;
-- 3) never overwrite a different non-null firebase_uid based only on an email match.
 then
    v_actor := v_subject::uuid;
  end if;

  if tg_op = 'INSERT' then
    insert into public.order_status_history(order_id, old_status, new_status, note, changed_by)
    values (new.id, null, new.status, 'Order placed', v_actor);
  elsif new.status is distinct from old.status then
    insert into public.order_status_history(order_id, old_status, new_status, note, changed_by)
    values (new.id, old.status, new.status, null, v_actor);
  end if;
  return new;
end;
$;

-- Service-role APIs continue to execute existing order/payment RPCs using the
-- stable customer_profiles.user_id UUID. Firebase UID is mapped server-side.

commit;

-- After a Firebase user signs in and verifies their email, the server should:
-- 1) look up an existing profile by lower(email) and link firebase_uid only if currently null;
-- 2) otherwise create a profile with user_id = gen_random_uuid() and firebase_uid = verified UID;
-- 3) never overwrite a different non-null firebase_uid based only on an email match.
