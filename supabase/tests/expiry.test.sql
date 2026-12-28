do $$
declare v_customer uuid; v_old uuid; v_new uuid;
begin
  insert into public.customer_profiles(email,full_name,phone,address,city,state,postal_code)
  values ('expiry@example.com','Ex','9876543210','12 Road','Pune','MH','411001') returning id into v_customer;
  insert into public.orders(customer_id,subtotal,shipping,total,payment_method,payment_status,status,created_at)
  values (v_customer,800,0,800,'upi','pending','pending_payment',now()-interval '25 hours') returning id into v_old;
  insert into public.orders(customer_id,subtotal,shipping,total,payment_method,payment_status,status)
  values (v_customer,800,0,800,'upi','pending','pending_payment') returning id into v_new;
  perform public.expire_unpaid_orders();
  if (select status from public.orders where id=v_old) <> 'cancelled' then raise exception 'old order not expired'; end if;
  if (select status from public.orders where id=v_new) <> 'pending_payment' then raise exception 'new order expired'; end if;
end $$;
