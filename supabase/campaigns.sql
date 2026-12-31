-- ORO "Shop the look" campaigns: run once in the Supabase SQL Editor.
begin;

create table if not exists public.look_campaigns (
  id uuid primary key default gen_random_uuid(),
  title text,
  body text,
  image_url text,
  video_url text,
  product_ids text[] not null default '{}',
  hotspots jsonb not null default '[]'::jsonb,        -- [{"productId":"…","x":40,"y":55}] in % of the image
  collections text[] not null default '{Everything}',  -- Everything, Clothing, Bags, Accessories
  after_row integer not null default 1 check (after_row between 0 and 20),
  side text not null default 'left' check (side in ('left','right')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.look_campaigns enable row level security;
revoke all on public.look_campaigns from anon, authenticated;
grant select on public.look_campaigns to anon, authenticated;
grant all on public.look_campaigns to service_role;

drop policy if exists "Anyone can see live looks" on public.look_campaigns;
create policy "Anyone can see live looks" on public.look_campaigns
for select to anon, authenticated using (active);

-- Photos and videos for the campaigns (50 MB per file).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('campaign-media', 'campaign-media', true, 52428800,
  array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can view campaign media" on storage.objects;
create policy "Public can view campaign media" on storage.objects
for select to public using (bucket_id = 'campaign-media');

drop policy if exists "ORO staff can upload campaign media" on storage.objects;
create policy "ORO staff can upload campaign media" on storage.objects
for insert to authenticated
with check (bucket_id = 'campaign-media' and exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())));

commit;
