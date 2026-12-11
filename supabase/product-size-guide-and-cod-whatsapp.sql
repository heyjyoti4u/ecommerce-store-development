alter table public.products
  add column if not exists fit_type text,
  add column if not exists fabric text,
  add column if not exists fabric_gsm text,
  add column if not exists size_chart jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'products_size_chart_array_check'
      and conrelid = 'public.products'::regclass
  ) then
    alter table public.products
      add constraint products_size_chart_array_check
      check (jsonb_typeof(size_chart) = 'array');
  end if;
end $$;

alter table public.orders
  add column if not exists cod_whatsapp_status text not null default 'not_required';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'orders_cod_whatsapp_status_check'
      and conrelid = 'public.orders'::regclass
  ) then
    alter table public.orders
      add constraint orders_cod_whatsapp_status_check
      check (cod_whatsapp_status in ('not_required', 'pending', 'confirmed'));
  end if;
end $$;

update public.orders
set cod_whatsapp_status = 'pending'
where payment_method = 'cod' and cod_whatsapp_status = 'not_required';
