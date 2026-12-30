-- One command to remove a test customer with their orders and wishlist:
--   select public.delete_test_customer('someone@example.com');
-- Only the SQL Editor can run it. It deletes paid orders too and does not refund them.
create or replace function public.delete_test_customer(p_email text)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_profile public.customer_profiles%rowtype;
  v_orders integer;
begin
  select * into v_profile from public.customer_profiles where lower(email) = lower(trim(p_email)) for update;
  if not found then return 'No customer with email ' || p_email; end if;
  if exists (select 1 from public.admin_users where user_id = v_profile.user_id) then
    return 'Not deleted: this is a staff account.';
  end if;
  -- Cancelling first returns any reserved stock.
  update public.orders set status = 'cancelled' where customer_id = v_profile.id and status <> 'cancelled';
  -- Items, history and payment attempts go with their order.
  delete from public.orders where customer_id = v_profile.id;
  get diagnostics v_orders = row_count;
  delete from public.customer_profiles where id = v_profile.id;
  -- The wishlist goes with the internal login.
  delete from auth.users where id = v_profile.user_id;
  return 'Deleted ' || p_email || ' and ' || v_orders || ' order(s).';
end;
$$;
revoke all on function public.delete_test_customer(text) from public, anon, authenticated, service_role;
