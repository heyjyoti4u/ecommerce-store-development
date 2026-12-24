-- Behaviour checks for the order functions. Any failed assert stops the run.
\set ON_ERROR_STOP on

insert into public.products (id, name, category, price, image, alt, description, sizes, colors)
values ('no-options', 'No options', 'Accessories', 500, '/x.png', 'x', 'x', '[]', '[]'),
       ('tracked', 'Tracked', 'Clothing', 700, '/x.png', 'x', 'x', '["M"]', '["Ink"]');
insert into public.product_inventory values ('tracked', 'M', 'Ink', 2);
insert into auth.users (id, email) values ('11111111-1111-4111-8111-111111111111', 'buyer@example.com');
update public.customer_profiles set full_name = 'Test Buyer', phone = '9876543210', address = '12 Test Street', city = 'Pune', state = 'Maharashtra', postal_code = '411001' where email = 'buyer@example.com';

create function pg_temp.place(items jsonb, method text default 'cod', key uuid default gen_random_uuid()) returns jsonb language sql as
$$ select public.create_account_order('11111111-1111-4111-8111-111111111111', items, method, key) $$;

create function pg_temp.fails(items jsonb, expected text) returns boolean language plpgsql as $$
begin
  perform pg_temp.place(items);
  return false;
exception when others then
  return sqlerrm like '%' || expected || '%';
end $$;

do $$
declare
  v jsonb; v2 jsonb; v_key uuid := gen_random_uuid(); v_attempt record;
  u constant uuid := '11111111-1111-4111-8111-111111111111';
  one constant jsonb := '[{"product_id":"no-options","size":"","color":"","quantity":1}]';
  gift constant jsonb := '{"product_id":"gift-travel-pouch","size":"One size","color":"Oat","quantity":1}';
begin
  assert (pg_temp.place(one)->>'total')::numeric = 650, 'below the threshold pays 150 shipping';
  assert (pg_temp.place('[{"product_id":"tracked","size":"M","color":"Ink","quantity":1}]')->>'total')::numeric = 700, 'free shipping from 699';
  assert (select stock_on_hand from public.product_inventory where product_id = 'tracked') = 1, 'stock deducted';
  assert pg_temp.fails('[{"product_id":"tracked","size":"M","color":"Ink","quantity":2}]', 'Insufficient stock'), 'oversell blocked';

  assert pg_temp.fails(one || gift, 'Gift not eligible'), 'gift below threshold';
  assert pg_temp.fails(jsonb_build_array(gift), 'Gift not eligible'), 'gift alone';
  v := pg_temp.place('[{"product_id":"no-options","size":"","color":"","quantity":2}]'::jsonb || gift);
  assert (v->>'total')::numeric = 1000, 'eligible gift is free';

  v := pg_temp.place(one, 'upi', v_key);
  v2 := pg_temp.place(one, 'upi', v_key);
  assert v->>'order_id' = v2->>'order_id', 'same request key returns the same order';
  select * into v_attempt from public.begin_account_payment(u, (v->>'order_id')::uuid, v_key);
  perform public.attach_account_payment_session(u, (v->>'order_id')::uuid, v_attempt.attempt_id, 'order_test1');
  perform public.confirm_account_payment(u, (v->>'order_id')::uuid, v_attempt.attempt_id, 'order_test1', 'pay_test1');
  perform public.confirm_account_payment(u, (v->>'order_id')::uuid, v_attempt.attempt_id, 'order_test1', 'pay_test1');
  assert (select status = 'confirmed' and payment_status = 'paid' from public.orders where id = (v->>'order_id')::uuid), 'payment confirmed once';
  begin
    perform public.cancel_account_order(u, (v->>'order_id')::uuid, 'x');
    raise assert_failure using message = 'paid order cancelled without a refund';
  exception when raise_exception then null;
  end;

  v := pg_temp.place('[{"product_id":"tracked","size":"M","color":"Ink","quantity":1}]');
  perform public.cancel_account_order(u, (v->>'order_id')::uuid, 'x');
  assert (select stock_on_hand from public.product_inventory where product_id = 'tracked') = 1, 'cancellation restores stock';
end $$;

-- A signup must not take over a profile that already exists under that email.
insert into public.customer_profiles (email, full_name, phone, address, city, state, postal_code) values ('guest@example.com', 'Guest', '', '', '', '', '');
insert into auth.users (email) values ('guest@example.com');
do $$ begin
  assert (select user_id is null from public.customer_profiles where email = 'guest@example.com'), 'profile must not be claimed by signup';
  assert not has_table_privilege('authenticated', 'public.customer_profiles', 'update'), 'browser cannot edit profiles';
  assert not has_table_privilege('authenticated', 'public.customer_profiles', 'insert'), 'browser cannot create profiles';
  assert not has_function_privilege('authenticated', 'public.create_account_order(jsonb)', 'execute'), 'legacy order RPC closed';
  assert not has_function_privilege('anon', 'public.create_account_order(uuid,jsonb,text,uuid)', 'execute'), 'order RPC is server only';
end $$;
