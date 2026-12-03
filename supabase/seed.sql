-- ============================================================================
-- BRANDORA — Seed Data: 8 Core Global Categories
-- ============================================================================

insert into public.categories (slug, name, description, sort_order)
values
  ('fashion', 'Fashion', 'Tailored outerwear, minimalist knitwear & footwear', 1),
  ('electronics', 'Electronics', 'Precision audio, spatial hardware & personal tech', 2),
  ('beauty', 'Beauty', 'Botanical skincare, clean fragrance & grooming', 3),
  ('lifestyle', 'Lifestyle', 'Everyday carry, travel luggage & stationery', 4),
  ('sports', 'Sports', 'Cycling engineering, alpine gear & training apparel', 5),
  ('home', 'Home', 'Architectural lighting, ceramics & espresso craft', 6),
  ('jewellery', 'Jewellery', 'Recycled gold, architectural silver & fine watches', 7),
  ('accessories', 'Accessories', 'Leather goods, optical frames & woven belts', 8)
on conflict (slug) do update
set
  name = excluded.name,
  description = excluded.description,
  sort_order = excluded.sort_order;
