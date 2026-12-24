-- ORO hardening migration. Run LAST (after firebase-customer-account.sql).
-- Safe to run more than once, and safe on an existing production database.
--
--  1. Charges shipping the way the storefront advertises it (free from Rs 699, was Rs 3000).
--  2. Enforces the free-gift rule on the server and adds the four gift products.
--  3. Allows products that have no size or colour options.
--  4. Stops browsers writing customer profiles directly and stops a signup from taking
--     over an existing profile with the same email.
--  5. Removes browser/anonymous access to the legacy order functions.
--  6. Adds newsletter subscribers.
begin;

create or replace function public.create_account_order(
  p_user_id uuid,
  p_items jsonb,
  p_payment_method text,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_customer_id uuid;
  v_order_id uuid;
  v_order_number text;
  v_subtotal numeric(10,2) := 0;
  v_shipping numeric(10,2);
  v_line record;
  v_product public.products%rowtype;
  v_stock_managed boolean := false;
  v_existing public.orders%rowtype;
  v_gift_ids constant text[] := array['gift-embroidered-tote', 'gift-travel-pouch', 'gift-cotton-scarf', 'gift-hair-clips'];
  v_gift_units integer := 0;
  v_price numeric(10,2);
begin
  if p_user_id is null or p_idempotency_key is null then raise exception 'Authentication and idempotency key required'; end if;
  if p_payment_method is null or p_payment_method not in ('cod', 'upi') then raise exception 'Unsupported payment method'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'Invalid order items'; end if;
  if jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 30 then raise exception 'Invalid order items'; end if;

  select id into v_customer_id
  from public.customer_profiles
  where user_id = p_user_id
    and length(trim(full_name)) >= 2
    and phone ~ '^[6-9][0-9]{9}$'
    and length(trim(address)) >= 5
    and length(trim(city)) >= 2
    and length(trim(state)) >= 2
    and postal_code ~ '^[0-9]{6}$';
  if v_customer_id is null then raise exception 'Complete your name, phone and delivery address before ordering'; end if;

  select * into v_existing from public.orders
  where customer_id = v_customer_id and idempotency_key = p_idempotency_key;
  if found then
    return jsonb_build_object('order_id', v_existing.id, 'order_number', v_existing.order_number, 'total', v_existing.total, 'currency', v_existing.currency, 'status', v_existing.status, 'payment_status', v_existing.payment_status);
  end if;

  for v_line in
    select x.product_id, x.size, x.color, sum(x.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as x(product_id text, size text, color text, quantity integer)
    group by x.product_id, x.size, x.color order by x.product_id, x.size, x.color
  loop
    if coalesce(v_line.product_id, '') = '' or v_line.size is null or v_line.color is null then raise exception 'Invalid product option'; end if;
    if v_line.quantity is null or v_line.quantity < 1 or v_line.quantity > 10 then raise exception 'Quantity limit exceeded'; end if;
    select * into v_product from public.products where id = v_line.product_id and active = true for update;
    if not found then raise exception 'Product unavailable'; end if;
    if (jsonb_array_length(v_product.sizes) > 0 and not (v_product.sizes ? v_line.size))
      or (jsonb_array_length(v_product.colors) > 0 and not (v_product.colors ? v_line.color)) then raise exception 'Invalid product option'; end if;
    if v_line.product_id = any(v_gift_ids) then
      v_gift_units := v_gift_units + v_line.quantity;
    else
      v_subtotal := v_subtotal + (v_product.price * v_line.quantity);
    end if;
  end loop;
  -- Keep these numbers identical to lib/promotions.ts (tests/promotions.test.ts checks this).
  if v_gift_units > 1 or (v_gift_units = 1 and v_subtotal < 999) then raise exception 'Gift not eligible'; end if;
  v_shipping := case when v_subtotal = 0 or v_subtotal >= 699 then 0 else 150 end;
  if p_payment_method = 'upi' and v_subtotal + v_shipping > 100000 then raise exception 'UPI transaction limit exceeded'; end if;

  insert into public.orders(customer_id, subtotal, shipping, total, payment_method, payment_status, status, idempotency_key, cod_confirmed_at)
  values (v_customer_id, v_subtotal, v_shipping, v_subtotal + v_shipping, p_payment_method, 'pending', case when p_payment_method = 'upi' then 'pending_payment' else 'confirmed' end, p_idempotency_key, case when p_payment_method = 'cod' then now() else null end)
  returning id, order_number into v_order_id, v_order_number;

  for v_line in
    select x.product_id, x.size, x.color, sum(x.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as x(product_id text, size text, color text, quantity integer)
    group by x.product_id, x.size, x.color order by x.product_id, x.size, x.color
  loop
    select * into v_product from public.products where id = v_line.product_id and active = true;
    v_price := case when v_line.product_id = any(v_gift_ids) then 0 else v_product.price end;
    insert into public.order_items(order_id, product_id, product_name, unit_price, size, color, quantity, line_total)
    values (v_order_id, v_product.id, v_product.name, v_price, v_line.size, v_line.color, v_line.quantity, v_price * v_line.quantity);

    if exists (select 1 from public.product_inventory i where i.product_id = v_line.product_id and i.size = v_line.size and i.color = v_line.color) then
      update public.product_inventory
      set stock_on_hand = stock_on_hand - v_line.quantity, updated_at = now()
      where product_id = v_line.product_id and size = v_line.size and color = v_line.color and stock_on_hand >= v_line.quantity;
      if not found then raise exception 'Insufficient stock for %', v_product.name; end if;
      v_stock_managed := true;
    end if;
  end loop;
  update public.orders set stock_deducted = v_stock_managed where id = v_order_id;

  return jsonb_build_object('order_id', v_order_id, 'order_number', v_order_number, 'total', v_subtotal + v_shipping, 'currency', 'INR', 'status', case when p_payment_method = 'upi' then 'pending_payment' else 'confirmed' end, 'payment_status', 'pending');
end;
$$;

revoke all on function public.create_account_order(uuid, jsonb, text, uuid) from public, anon, authenticated;
grant execute on function public.create_account_order(uuid, jsonb, text, uuid) to service_role;

revoke all on function public.create_account_order(jsonb) from public, anon, authenticated;
revoke all on function public.create_guest_order(jsonb, jsonb, text) from public, anon, authenticated;

-- The storefront writes profiles only through its server routes (service_role).
drop policy if exists "Customers can update own profile" on public.customer_profiles;
drop policy if exists "Customers can insert own profile" on public.customer_profiles;
drop policy if exists "Firebase customers insert own profile" on public.customer_profiles;
drop policy if exists "Firebase customers update own profile" on public.customer_profiles;
revoke insert, update, delete on public.customer_profiles from anon, authenticated;

-- A new Auth user gets a profile, but never re-points an existing one by email alone.
-- Linking an existing profile happens on the server after the email is verified.
create or replace function public.handle_new_customer_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is null then return new; end if;
  insert into public.customer_profiles (email, full_name, phone, address, city, state, postal_code, user_id)
  values (lower(new.email), coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), split_part(new.email, '@', 1)), '', '', '', '', '', new.id)
  on conflict (email) do nothing;
  return new;
end;
$$;

insert into public.products (id, name, category, price, image, alt, description, sizes, colors) values
('gift-embroidered-tote', 'Embroidered Mini Tote', 'Accessories', 0, '/product-gifts/embroidered-tote.png', 'Natural canvas mini tote with a small embroidered ORO mark', 'A little everyday tote in natural cotton canvas.', '["One size"]', '["Natural"]'),
('gift-travel-pouch', 'Oat Travel Pouch', 'Accessories', 0, '/product-gifts/travel-pouch.png', 'Oat-colored canvas travel pouch with a cognac zipper pull', 'A soft, handy pouch for the small things you carry.', '["One size"]', '["Oat"]'),
('gift-cotton-scarf', 'Printed Cotton Scarf', 'Accessories', 0, '/product-gifts/cotton-scarf.png', 'Folded ivory cotton scarf with a muted sage and cognac border', 'A light cotton square with a quiet, considered border.', '["One size"]', '["Ivory"]'),
('gift-hair-clips', 'Cognac Hair Clip Pair', 'Accessories', 0, '/product-gifts/hair-clips.png', 'Pair of matte cognac acetate hair clips with gold details', 'Two polished clips for an easy everyday finish.', '["One size"]', '["Cognac"]')
on conflict (id) do nothing;

create table if not exists public.newsletter_subscribers (
  email text primary key check (email = lower(email) and length(email) <= 254),
  created_at timestamptz not null default now()
);
alter table public.newsletter_subscribers enable row level security;
revoke all on public.newsletter_subscribers from anon, authenticated;
grant all on public.newsletter_subscribers to service_role;

commit;
