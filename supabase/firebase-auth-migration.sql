-- ORO Firebase Auth migration foundation.
-- Additive-only compatibility schema: preserves existing Supabase Auth UUIDs,
-- customer profile IDs, orders, order items, payment attempts and wishlist rows.
-- Run this before switching application authentication to Firebase.
begin;

alter table public.customer_profiles
  add column if not exists firebase_uid text;

create unique index if not exists customer_profiles_firebase_uid_uidx
  on public.customer_profiles(firebase_uid)
  where firebase_uid is not null;

do $$
begin
  if to_regclass('public.wishlist_items') is not null then
    alter table public.wishlist_items add column if not exists firebase_uid text;
    create unique index if not exists wishlist_items_firebase_uid_product_uidx
      on public.wishlist_items(firebase_uid, product_id)
      where firebase_uid is not null;
    create index if not exists wishlist_items_firebase_uid_created_idx
      on public.wishlist_items(firebase_uid, created_at desc)
      where firebase_uid is not null;
  end if;

  if to_regclass('public.admin_users') is not null then
    alter table public.admin_users add column if not exists firebase_uid text;
    create unique index if not exists admin_users_firebase_uid_uidx
      on public.admin_users(firebase_uid)
      where firebase_uid is not null;
  end if;
end
$$;

comment on column public.customer_profiles.firebase_uid is
  'Firebase Authentication UID. Legacy Supabase Auth user_id is retained during migration.';
commit;
