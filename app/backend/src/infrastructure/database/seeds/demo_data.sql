-- Datos de prueba para demostraciones (base local de Docker). Se puede ejecutar varias veces.
--   docker exec -i appdelivery-postgres psql -U user_delivery -d app_delivery < app/backend/src/infrastructure/database/seeds/demo_data.sql
--
-- Usuarios de prueba:
--   cliente@delivery.com     / cliente123     (customer, 3 direcciones; predeterminada en San Miguel)
--   cliente2@delivery.com    / cliente123     (customer, 3 direcciones; para compras simultáneas)
--   repartidor@delivery.com  / repartidor123  (delivery)
--
-- "Cheesecake de fresa" tiene solo 3 unidades para demostrar compras simultáneas por las últimas unidades.
-- "Hamburguesa BBQ" tiene dos lotes para mostrar el consumo por lote.
BEGIN;

INSERT INTO users (name, email, phone, password, role) VALUES
  ('Cliente Demo',    'cliente@delivery.com',    '70000001', '$2b$10$.Zd9vWckBBOwMbia8C/ML.jUzvKV05z/559nm5/K9kAvGxIQpcVCm', 'customer'),
  ('Cliente Demo 2',  'cliente2@delivery.com',   '70000002', '$2b$10$.Zd9vWckBBOwMbia8C/ML.jUzvKV05z/559nm5/K9kAvGxIQpcVCm', 'customer'),
  ('Repartidor Demo', 'repartidor@delivery.com', '70000003', '$2b$10$OT03y6hVqxaqxew86fCD7eqiyedI7UsNrG9hO4a.gAKoCFjBLPctu', 'delivery')
ON CONFLICT (email) DO NOTHING;

INSERT INTO addresses (user_id, title, receiver_name, receiver_phone, address_line1, city, state, is_default)
SELECT u.id, 'Casa', u.name, u.phone, a.line, a.city, 'San Salvador', true
FROM users u
JOIN (VALUES ('cliente@delivery.com', 'Colonia Escalón, calle principal #10', 'San Salvador'),
            ('cliente2@delivery.com', 'Residencial Los Ángeles, pasaje 3 #7', 'Soyapango')) AS a(email, line, city)
  ON a.email = u.email
WHERE NOT EXISTS (SELECT 1 FROM addresses x WHERE x.user_id = u.id);

-- Dos direcciones en San Miguel por cliente; "Casa San Miguel" queda como predeterminada.
INSERT INTO addresses (user_id, title, receiver_name, receiver_phone, address_line1, address_line2, city, state, postal_code, is_default)
SELECT u.id, a.title, u.name, u.phone, a.line1, a.line2, 'San Miguel', 'San Miguel', '3301', false
FROM users u
JOIN (VALUES ('cliente@delivery.com',  'Casa San Miguel', 'Colonia Ciudad Jardín, avenida principal #15', 'Frente al parque'),
             ('cliente@delivery.com',  'Trabajo',         'Barrio El Calvario, 4a calle oriente #22',     'Segundo nivel'),
             ('cliente2@delivery.com', 'Casa San Miguel', 'Residencial Pradera, pasaje 5 #9',             'Portón negro'),
             ('cliente2@delivery.com', 'Oficina',         'Colonia Milagro de la Paz, calle principal #31', 'Local 3')) AS a(email, title, line1, line2)
  ON a.email = u.email
WHERE NOT EXISTS (SELECT 1 FROM addresses x WHERE x.user_id = u.id AND x.title = a.title);

UPDATE addresses a SET is_default = (a.title = 'Casa San Miguel')
FROM users u
WHERE u.id = a.user_id AND u.email IN ('cliente@delivery.com', 'cliente2@delivery.com');

INSERT INTO categories (name, description) VALUES
  ('Comida rápida', 'Hamburguesas y platos fuertes'),
  ('Postres', 'Postres y helados'),
  ('Bebidas', 'Bebidas frías')
ON CONFLICT (name) DO NOTHING;

INSERT INTO products (category_id, name, description, price, image_path, is_available)
SELECT c.id, p.name, p.description, p.price, p.image_path, true
FROM (VALUES
  ('Comida rápida', 'Hamburguesa BBQ',     'Carne de res, queso cheddar y salsa BBQ', 5.50, 'hamburguesa_bbq.jpg'),
  ('Postres',       'Cheesecake de fresa', 'Porción de cheesecake con fresas',        3.25, 'cheesecake_fresa.jpg'),
  ('Postres',       'Helado de chocolate', 'Copa de helado de chocolate',             2.00, 'helado_chocolate.jpg'),
  ('Bebidas',       'Coca-Cola 600 ml',    'Bebida carbonatada',                      1.00, 'bebida_coca_cola.jpg'),
  ('Bebidas',       'Jugo de naranja',     'Jugo natural de naranja',                 1.75, 'jugo_naranja.jpg')
) AS p(category, name, description, price, image_path)
JOIN categories c ON c.name = p.category
WHERE NOT EXISTS (SELECT 1 FROM products x WHERE x.name = p.name);

INSERT INTO stock (product_id, lot_number, quantity, entry_date, expiry_date)
SELECT pr.id, s.lot, s.quantity, s.entry_date::date, s.expiry_date::date
FROM (VALUES
  ('Hamburguesa BBQ',     'HB-001', 10, '2026-10-10', '2026-12-31'),
  ('Hamburguesa BBQ',     'HB-002', 20, '2026-10-15', '2026-12-31'),
  ('Cheesecake de fresa', 'CF-001',  3, '2026-10-15', '2026-11-30'),
  ('Helado de chocolate', 'HC-001', 20, '2026-10-15', '2027-01-31'),
  ('Coca-Cola 600 ml',    'CC-001', 50, '2026-10-15', '2027-06-30'),
  ('Jugo de naranja',     'JN-001', 25, '2026-10-15', '2026-11-15')
) AS s(product, lot, quantity, entry_date, expiry_date)
JOIN products pr ON pr.name = s.product
WHERE NOT EXISTS (SELECT 1 FROM stock x WHERE x.product_id = pr.id AND x.lot_number = s.lot);

COMMIT;
