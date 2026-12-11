-- Additional product gallery images, independent of colour/size variant images.
-- Store an ordered JSON array of public image URLs or storage paths.
alter table public.products
add column if not exists gallery_images jsonb not null default '[]'::jsonb;

alter table public.products
add constraint products_gallery_images_array_check
check (jsonb_typeof(gallery_images) = 'array');
