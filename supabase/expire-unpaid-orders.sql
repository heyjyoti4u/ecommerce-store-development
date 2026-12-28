-- Releases the stock held by online orders that were never paid. Safe to run more than once.
begin;
create or replace function public.expire_unpaid_orders()
returns integer language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  -- The stock trigger on orders puts the items back. A payment that arrives later is
  -- refunded by the webhook, as for any cancelled order.
  update public.orders
  set status = 'cancelled', payment_status = 'failed', cancelled_at = now(),
      cancellation_reason = 'Payment not completed within 24 hours'
  where status = 'pending_payment' and payment_status = 'pending' and payment_method = 'upi'
    and created_at < now() - interval '24 hours';
  get diagnostics v_count = row_count;
  return v_count;
end $$;
revoke all on function public.expire_unpaid_orders() from public, anon, authenticated;
grant execute on function public.expire_unpaid_orders() to service_role;
commit;
