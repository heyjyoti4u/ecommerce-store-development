-- ORO operations: rate limits, job queue, API latency metrics and staff roles.
-- Run after storefront-hardening.sql. Safe to run more than once. Changes no existing data.
begin;

-- 1. Staff roles. Same shape the ORO admin app uses; left as is if it already exists.
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'admin' check (role in ('owner','admin','staff')),
  created_at timestamptz not null default now()
);
alter table public.admin_users enable row level security;
revoke all on public.admin_users from anon;
revoke insert, update, delete on public.admin_users from authenticated;
grant all on public.admin_users to service_role;

-- 2. Rate limits (used when Redis is not configured).
create table if not exists public.rate_limits (
  key text primary key,
  hits integer not null,
  resets_at timestamptz not null
);
create index if not exists rate_limits_resets_at on public.rate_limits (resets_at);

create or replace function public.hit_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_hits integer; v_resets timestamptz;
begin
  insert into public.rate_limits as r (key, hits, resets_at)
  values (p_key, 1, now() + make_interval(secs => p_window_seconds))
  on conflict (key) do update set
    hits = case when r.resets_at <= now() then 1 else r.hits + 1 end,
    resets_at = case when r.resets_at <= now() then excluded.resets_at else r.resets_at end
  returning hits, resets_at into v_hits, v_resets;
  if v_hits <= p_limit then return 0; end if;
  return greatest(1, ceil(extract(epoch from v_resets - now()))::integer);
end $$;

-- 3. Job queue.
create table if not exists public.jobs (
  id bigint generated always as identity primary key,
  kind text not null,
  payload jsonb not null,
  dedupe_key text not null unique,
  status text not null default 'pending' check (status in ('pending','running','done','dead')),
  attempts integer not null default 0,
  max_attempts integer not null default 30,
  run_at timestamptz not null default now(),
  locked_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists jobs_due on public.jobs (run_at) where status in ('pending','running');

create or replace function public.enqueue_job(p_kind text, p_payload jsonb, p_dedupe_key text)
returns void language sql security definer set search_path = '' as $$
  insert into public.jobs as j (kind, payload, dedupe_key) values (p_kind, p_payload, p_dedupe_key)
  on conflict (dedupe_key) do update set status = 'pending', attempts = 0, run_at = now(), updated_at = now()
  where j.status = 'dead';
$$;

create or replace function public.claim_jobs(p_limit integer)
returns table (id bigint, kind text, payload jsonb, attempts integer)
language sql security definer set search_path = '' as $$
  -- A job left "running" for five minutes belonged to a server that stopped.
  update public.jobs j set status = 'running', attempts = j.attempts + 1, locked_at = now(), updated_at = now()
  where j.id in (
    select q.id from public.jobs q
    where (q.status = 'pending' and q.run_at <= now())
       or (q.status = 'running' and q.locked_at < now() - interval '5 minutes')
    order by q.run_at for update skip locked limit p_limit
  )
  returning j.id, j.kind, j.payload, j.attempts;
$$;

create or replace function public.finish_job(p_id bigint, p_error text)
returns void language sql security definer set search_path = '' as $$
  update public.jobs set
    status = case when p_error is null then 'done' when attempts >= max_attempts then 'dead' else 'pending' end,
    run_at = case when p_error is null then run_at
                  else now() + make_interval(secs => least(3600, 30 * power(2, least(attempts, 10)))) end,
    last_error = p_error, locked_at = null, updated_at = now()
  where id = p_id and status = 'running';
$$;

-- 4. API latency, as hourly histograms.
create table if not exists public.api_latency (
  route text not null,
  hour timestamptz not null,
  bucket_ms integer not null,
  requests bigint not null default 0,
  failures bigint not null default 0,
  primary key (route, hour, bucket_ms)
);

create or replace function public.record_latency(p_route text, p_duration_ms integer, p_failed boolean)
returns void language sql security definer set search_path = '' as $$
  insert into public.api_latency as l (route, hour, bucket_ms, requests, failures)
  values (
    left(p_route, 80), date_trunc('hour', now()),
    coalesce((select min(b) from unnest(array[10,25,50,100,150,250,400,600,1000,1500,2500,4000,6000,10000,20000]) b where b >= p_duration_ms), 60000),
    1, case when p_failed then 1 else 0 end
  )
  on conflict (route, hour, bucket_ms) do update set requests = l.requests + 1, failures = l.failures + excluded.failures;
$$;

-- p50/p95/p99 are the upper edge of the histogram bucket that holds that request.
create or replace function public.latency_summary(p_hours integer)
returns table (route text, requests bigint, failures bigint, p50_ms integer, p95_ms integer, p99_ms integer)
language sql security definer set search_path = '' as $$
  with per_bucket as (
    select l.route, l.bucket_ms, sum(l.requests) as n, sum(l.failures) as f
    from public.api_latency l
    where l.hour > date_trunc('hour', now()) - make_interval(hours => p_hours)
    group by l.route, l.bucket_ms
  ), running as (
    select p.route, p.bucket_ms, p.f,
      sum(p.n) over (partition by p.route order by p.bucket_ms) as upto,
      sum(p.n) over (partition by p.route) as total
    from per_bucket p
  )
  select r.route, max(r.total)::bigint, sum(r.f)::bigint,
    min(r.bucket_ms) filter (where r.upto >= 0.50 * r.total),
    min(r.bucket_ms) filter (where r.upto >= 0.95 * r.total),
    min(r.bucket_ms) filter (where r.upto >= 0.99 * r.total)
  from running r group by r.route order by 5 desc, 2 desc;
$$;

create or replace function public.cleanup_operational_data()
returns void language sql security definer set search_path = '' as $$
  delete from public.rate_limits where resets_at < now() - interval '1 hour';
  delete from public.jobs where status = 'done' and updated_at < now() - interval '7 days';
  delete from public.api_latency where hour < now() - interval '30 days';
$$;

-- Server only: browsers can neither read these tables nor call these functions.
alter table public.rate_limits enable row level security;
alter table public.jobs enable row level security;
alter table public.api_latency enable row level security;
revoke all on public.rate_limits, public.jobs, public.api_latency from public, anon, authenticated;
grant all on public.rate_limits, public.jobs, public.api_latency to service_role;
grant usage, select on all sequences in schema public to service_role;
do $$
declare f text;
begin
  foreach f in array array[
    'hit_rate_limit(text,integer,integer)', 'enqueue_job(text,jsonb,text)', 'claim_jobs(integer)',
    'finish_job(bigint,text)', 'record_latency(text,integer,boolean)', 'latency_summary(integer)', 'cleanup_operational_data()'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

commit;
