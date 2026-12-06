const { PGlite } = require('@electric-sql/pglite');
const fs = require('fs');
const path = require('path');
const request = require('supertest');

jest.mock('../src/infrastructure/config/database.config', () => ({ getClient: jest.fn(), query: jest.fn() }));
process.env.JWT_SECRET = 'audit-test-secret-only';
const database = require('../src/infrastructure/config/database.config');
const jwtService = require('../src/infrastructure/security/jwt.service');
const app = require('../src/app');

let db;
// Users: 1 customer, 2 admin, 3 rider.
const auth = (id, role) => `Bearer ${jwtService.sign({ id, role })}`;
const customer = auth(1, 'customer');
const admin = auth(2, 'admin');
const rider = auth(3, 'delivery');
const log = async (where = 'true') => (await db.query(`SELECT * FROM audit_log WHERE ${where} ORDER BY id`)).rows;

beforeAll(async () => {
  db = new PGlite();
  const migrations = path.join(__dirname, '../src/infrastructure/database/migrations');
  for (const file of ['001_create_users.sql', '002_create_categories.sql', '003_create_products.sql', '004_create_stock.sql',
    'create_addresses_table.sql', '006_create_orders.sql', '007_order_status.sql', '010_audit_log.sql', '011_row_level_security.sql']) {
    await db.exec(fs.readFileSync(path.join(migrations, file), 'utf8'));
  }
  database.getClient.mockImplementation(async () => ({ query: (sql, values) => db.query(sql, values), release() {} }));
  database.query.mockImplementation((sql, values) => db.query(sql, values));
}, 30000);

beforeEach(async () => {
  await db.exec(`ALTER TABLE audit_log DISABLE TRIGGER forbid_tamper; ALTER TABLE order_status_history DISABLE TRIGGER forbid_tamper;
    TRUNCATE audit_log, order_status_history, order_items, orders, stock, products, categories, addresses, users RESTART IDENTITY CASCADE;
    ALTER TABLE audit_log ENABLE TRIGGER forbid_tamper; ALTER TABLE order_status_history ENABLE TRIGGER forbid_tamper;
    INSERT INTO users (name,email,password,role) VALUES ('Cliente','c@x.com','hash-secreto','customer'), ('Admin','a@x.com','x','admin'), ('Rider','r@x.com','x','delivery');
    INSERT INTO addresses (user_id,title,address_line1,city) VALUES (1,'Casa','Calle 1','San Salvador');
    INSERT INTO categories (name) VALUES ('Comida');
    INSERT INTO products (category_id,name,price) VALUES (1,'Pizza',10.00);
    INSERT INTO stock (product_id,lot_number,quantity) VALUES (1,'A',5);
    TRUNCATE audit_log;`);
}, 30000);
afterAll(() => db.close());

describe('auditoría de cambios', () => {
  test('un cambio de precio queda con valor anterior, valor nuevo y el administrador que lo hizo', async () => {
    const response = await request(app).put('/api/products/1').set('Authorization', admin).send({ price: '12.50' });
    expect(response.status).toBe(200);
    const [entry] = await log("table_name = 'products'");
    expect(entry).toMatchObject({ record_id: '1', action: 'UPDATE', changed_by: 2 });
    expect(entry.old_data.price).toBe(10);
    expect(entry.new_data.price).toBe(12.5);
  });

  test('crear y borrar un producto o una categoría también se registran', async () => {
    const created = await request(app).post('/api/products').set('Authorization', admin).send({ category_id: 1, name: 'Soda', price: '1.25' });
    await request(app).delete(`/api/products/${created.body.id}`).set('Authorization', admin);
    const category = await request(app).post('/api/categories').set('Authorization', admin).send({ name: 'Bebidas' });
    expect(category.status).toBe(201);
    const entries = await log("table_name IN ('products', 'categories')");
    expect(entries.map((e) => `${e.table_name}:${e.action}:${e.changed_by}`)).toEqual(['products:INSERT:2', 'products:DELETE:2', 'categories:INSERT:2']);
  });

  test('un cambio de rol de usuario queda registrado y el hash de la contraseña nunca se copia', async () => {
    const response = await request(app).put('/api/users/3').set('Authorization', admin)
      .send({ name: 'Rider', email: 'r@x.com', role: 'admin', password: 'una-clave-nueva-123' });
    expect(response.status).toBe(200);
    const [entry] = await log("table_name = 'users'");
    expect(entry).toMatchObject({ record_id: '3', action: 'UPDATE', changed_by: 2 });
    expect(entry.old_data.role).toBe('delivery');
    expect(entry.new_data.role).toBe('admin');
    expect(JSON.stringify(entry)).not.toMatch(/password|hash-secreto|una-clave/);
  });

  test('un UPDATE que no cambia nada no genera registro', async () => {
    await db.exec("UPDATE products SET name = name, updated_at = NOW() WHERE id = 1");
    expect(await log()).toHaveLength(0);
  });

  test('el registro público de un usuario queda sin responsable', async () => {
    const response = await request(app).post('/api/auth/register')
      .send({ name: 'Nuevo Cliente', email: 'nuevo@x.com', password: 'Clave-segura-123', phone: '7000-1111' });
    expect(response.status).toBe(201);
    const [entry] = await log("table_name = 'users' AND action = 'INSERT'");
    expect(entry.changed_by).toBeNull();
  });
});

describe('pedidos', () => {
  const placeOrder = async () => {
    const created = await request(app).post('/api/orders').set('Authorization', customer)
      .set('Idempotency-Key', 'audit-test-key-0001').send({ address_id: 1, items: [{ product_id: 1, quantity: 2 }] });
    expect(created.status).toBe(201);
    return created.body.order.id;
  };
  const setStatus = (id, status, as) => request(app).patch(`/api/orders/${id}/status`).set('Authorization', as).send({ status });

  test('la compra atribuye el movimiento de inventario al cliente', async () => {
    await placeOrder();
    const [entry] = await log("table_name = 'stock'");
    expect(entry).toMatchObject({ action: 'UPDATE', changed_by: 1 });
    expect(entry.old_data.quantity).toBe(5);
    expect(entry.new_data.quantity).toBe(3);
  });

  test('asignar un repartidor queda registrado con quién lo asignó', async () => {
    const id = await placeOrder();
    await setStatus(id, 'PAGADO', admin);
    const assigned = await request(app).patch(`/api/orders/${id}/assign`).set('Authorization', admin).send({ deliveryUserId: 3 });
    expect(assigned.status).toBe(200);
    const [entry] = await log("table_name = 'orders'");
    expect(entry).toMatchObject({ record_id: String(id), changed_by: 2 });
    expect(entry.old_data.delivery_user_id).toBeNull();
    expect(entry.new_data).toMatchObject({ delivery_user_id: 3, status: 'PAGADO' });
  });

  test('si el repartidor toma el pedido al salir a ruta, también queda registrado', async () => {
    const id = await placeOrder();
    await setStatus(id, 'PAGADO', admin);
    await setStatus(id, 'EN_PREPARACION', admin);
    await setStatus(id, 'EN_CAMINO', rider);
    const [entry] = await log("table_name = 'orders'");
    expect(entry).toMatchObject({ changed_by: 3 });
    expect(entry.new_data.delivery_user_id).toBe(3);
  });

  test('cancelar devuelve el inventario y queda atribuido al administrador', async () => {
    const id = await placeOrder();
    await setStatus(id, 'CANCELADO', admin);
    const entries = await log("table_name = 'stock' AND action = 'INSERT'");
    expect(entries).toHaveLength(1);
    expect(entries[0].changed_by).toBe(2);
  });
});

describe('bitácoras inalterables', () => {
  let orderId;
  beforeEach(async () => {
    orderId = (await request(app).post('/api/orders').set('Authorization', customer)
      .set('Idempotency-Key', 'audit-test-key-0002').send({ address_id: 1, items: [{ product_id: 1, quantity: 1 }] })).body.order.id;
    await request(app).patch(`/api/orders/${orderId}/status`).set('Authorization', admin).send({ status: 'PAGADO' });
  });

  test('el historial de estados no se puede editar ni borrar', async () => {
    await expect(db.query("UPDATE order_status_history SET to_status = 'ENTREGADO' WHERE order_id = $1", [orderId])).rejects.toThrow(/no se permite UPDATE/);
    await expect(db.query('DELETE FROM order_status_history WHERE order_id = $1', [orderId])).rejects.toThrow(/no se permite DELETE/);
    await expect(db.query('DELETE FROM orders WHERE id = $1', [orderId])).rejects.toThrow(/no se permite DELETE/);
    expect((await db.query('SELECT count(*)::int n FROM order_status_history WHERE order_id = $1', [orderId])).rows[0].n).toBe(2);
  });

  test('audit_log tampoco se puede editar ni borrar', async () => {
    await request(app).put('/api/products/1').set('Authorization', admin).send({ price: '11.00' });
    await expect(db.query("UPDATE audit_log SET changed_by = 99")).rejects.toThrow(/no se permite UPDATE/);
    await expect(db.query('DELETE FROM audit_log')).rejects.toThrow(/no se permite DELETE/);
  });

  test('borrar un usuario que cambió estados sigue funcionando: solo se anula el responsable', async () => {
    const removed = await request(app).delete('/api/users/2').set('Authorization', admin);
    expect(removed.status).toBe(200);
    const { rows } = await db.query("SELECT to_status, changed_by FROM order_status_history WHERE order_id = $1 ORDER BY id", [orderId]);
    expect(rows).toEqual([{ to_status: 'CREADO', changed_by: 1 }, { to_status: 'PAGADO', changed_by: null }]);
    const [entry] = await log("table_name = 'users' AND action = 'DELETE'");
    expect(entry.changed_by).toBe(2);
  });
});

describe('la vista de auditoría', () => {
  test('muestra el nombre y el rol de quien hizo el cambio', async () => {
    await request(app).put('/api/products/1').set('Authorization', admin).send({ price: '9.00' });
    const { rows: [row] } = await db.query("SELECT changed_by_name, changed_by_role FROM audit_log_view WHERE table_name = 'products'");
    expect(row).toEqual({ changed_by_name: 'Admin', changed_by_role: 'admin' });
  });
});

describe('migraciones 010 y 011', () => {
  test('se pueden ejecutar más de una vez', async () => {
    const migrations = path.join(__dirname, '../src/infrastructure/database/migrations');
    for (const file of ['010_audit_log.sql', '011_row_level_security.sql', '010_audit_log.sql']) {
      await db.exec(fs.readFileSync(path.join(migrations, file), 'utf8'));
    }
    await request(app).put('/api/products/1').set('Authorization', admin).send({ price: '8.00' });
    expect(await log("table_name = 'products'")).toHaveLength(1);
  });

  test('activan RLS en las tablas, incluida la bitácora', async () => {
    const { rows } = await db.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND NOT rowsecurity");
    expect(rows).toEqual([]);
  });
});
