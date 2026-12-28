do $$
declare v integer; j record; n integer;
begin
  for i in 1..3 loop
    if public.hit_rate_limit('t', 3, 60) <> 0 then raise exception 'limited too early'; end if;
  end loop;
  v := public.hit_rate_limit('t', 3, 60);
  if v < 1 or v > 60 then raise exception 'fourth hit not limited: %', v; end if;
  update public.rate_limits set resets_at = now() - interval '1 second' where key = 't';
  if public.hit_rate_limit('t', 3, 60) <> 0 then raise exception 'window did not reset'; end if;

  perform public.enqueue_job('razorpay_event', '{"a":1}', 'k1');
  perform public.enqueue_job('razorpay_event', '{"a":1}', 'k1');
  select count(*) into n from public.jobs;
  if n <> 1 then raise exception 'duplicate job stored'; end if;
  select * into j from public.claim_jobs(5);
  if j.attempts <> 1 then raise exception 'job not claimed'; end if;
  if exists (select 1 from public.claim_jobs(5)) then raise exception 'job claimed twice'; end if;
  perform public.finish_job(j.id, 'boom');
  if (select status from public.jobs where id = j.id) <> 'pending' or (select run_at from public.jobs where id = j.id) <= now() then raise exception 'failure not backed off'; end if;
  update public.jobs set run_at = now(), attempts = 29 where id = j.id;
  perform public.claim_jobs(5);
  perform public.finish_job(j.id, 'boom');
  if (select status from public.jobs where id = j.id) <> 'dead' then raise exception 'job did not give up'; end if;
  perform public.enqueue_job('razorpay_event', '{"a":1}', 'k1');
  if (select status from public.jobs where id = j.id) <> 'pending' then raise exception 'redelivery did not revive job'; end if;

  for i in 1..94 loop perform public.record_latency('GET x', 20, false); end loop;
  for i in 1..6 loop perform public.record_latency('GET x', 900, true); end loop;
  select * into j from public.latency_summary(1);
  if j.requests <> 100 or j.failures <> 6 or j.p50_ms <> 25 or j.p95_ms <> 1000 then raise exception 'wrong percentiles: %', j; end if;
  perform public.cleanup_operational_data();

  -- Hostile text is stored as plain text, never run.
  perform public.hit_rate_limit('x''; drop table public.jobs; --', 3, 60);
  if to_regclass('public.jobs') is null then raise exception 'injection ran'; end if;

  if has_function_privilege('anon', 'public.claim_jobs(integer)', 'execute')
    or has_function_privilege('authenticated', 'public.enqueue_job(text,jsonb,text)', 'execute')
    or has_table_privilege('authenticated', 'public.jobs', 'select') then raise exception 'browser roles can reach server objects'; end if;
end $$;
