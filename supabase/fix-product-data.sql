-- ORO production data fixes (from the 2027-01-01 store audit)
-- Run this once in Supabase -> SQL Editor. Safe to re-run.
-- Before launch you still need REAL Bags and Accessories products with photos:
-- right now every product sits under Clothing, so those two category pages look empty.

-- 1) Saint Holly heels were filed under Clothing, had an odd MRP (1397.93) and no description.
--    The category check only allows Clothing / Bags / Accessories, so footwear goes to Accessories.
update public.products
set category = 'Accessories',
    description = 'Saint Holly block heels in metallic gold leather with rainbow stone detailing. A comfortable heel height for evenings out, parties and festive looks.',
    alt = 'Saint Holly Rainbow Stone Metallic Gold Leather Block Heels',
    old_price = 1400
where id = 'product3';

-- 2) Hoodie: proper description and alt text (the alt previously named a different colour than the photo).
update public.products
set description = 'A soft everyday hoodie with a relaxed fit, kangaroo pocket and ribbed cuffs. Layer it over tees or wear it on its own through cooler evenings.',
    alt = 'ORO Tri-Layer Comfort Hoodie'
where id = 'oro-trilayer-comfort-hoodie';

-- 3) Stock rows were missing for the hoodie (sizes/colours must match the product exactly)
--    and size 40 was missing for the heels. Adjust the numbers to your real stock first.
insert into public.product_inventory (product_id, size, color, stock_on_hand)
values
  ('oro-trilayer-comfort-hoodie', 'S', 'Lavender', 10),
  ('oro-trilayer-comfort-hoodie', 'M', 'Lavender', 10),
  ('oro-trilayer-comfort-hoodie', 'L', 'Lavender', 10),
  ('oro-trilayer-comfort-hoodie', 'S', 'Grey Melange', 10),
  ('oro-trilayer-comfort-hoodie', 'M', 'Grey Melange', 10),
  ('oro-trilayer-comfort-hoodie', 'L', 'Grey Melange', 10),
  ('oro-trilayer-comfort-hoodie', 'S', 'black', 10),
  ('oro-trilayer-comfort-hoodie', 'M', 'black', 10),
  ('oro-trilayer-comfort-hoodie', 'L', 'black', 10),
  ('product3', '36', 'Gold', 5),
  ('product3', '37', 'Gold', 5),
  ('product3', '38', 'Gold', 5),
  ('product3', '39', 'Gold', 5),
  ('product3', '40', 'Gold', 5)
on conflict (product_id, size, color) do nothing;
