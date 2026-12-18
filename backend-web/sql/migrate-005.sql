-- migrate-005: potongan voucher pada transaksi + foto menu tambahan DS
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS subtotal numeric;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS discount numeric NOT NULL DEFAULT 0;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS voucher_code text;

UPDATE menu_items SET image_url = v.img
FROM (VALUES
  ('Es Kopi Susu', '/images/hero-kopisusu.jpg'),
  ('Kopi Susu Aren', '/images/hero-kopisusu.jpg'),
  ('Kopi Susu Caramel', '/images/menu-caramel.jpg'),
  ('Kopi Susu Matcha', '/images/menu-greentea.jpg'),
  ('Kopi Susu Avocado', '/images/hero-ani-avo.jpg'),
  ('Kopi Susu Mocha', '/images/menu-card-choco.jpg'),
  ('Kopi Susu Hazelnut', '/images/menu-hazelnut.jpg'),
  ('Avocado (Ice Blend)', '/images/menu-avocado.jpg'),
  ('Butter Croissant (4 pcs)', '/images/menu-card-butter.jpg')
) AS v(name, img)
WHERE LOWER(menu_items.name) = LOWER(v.name)
  AND (menu_items.image_url IS NULL OR menu_items.image_url = '');
