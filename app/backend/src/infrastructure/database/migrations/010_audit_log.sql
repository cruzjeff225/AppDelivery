-- Migración 010: auditoría de la base de datos.
--  * audit_log: registro de altas, cambios y bajas de usuarios, categorías, productos y existencias,
--    más la asignación de repartidor en los pedidos, con valor anterior, valor nuevo y quién lo hizo.
--  * "Quién" lo informa el backend con set_config('app.user_id', <id>, true) dentro de cada transacción.
--    Si no se informa (por ejemplo, un registro público), queda NULL.
--  * order_status_history y audit_log son inalterables: no admiten UPDATE ni DELETE.
-- Se puede ejecutar varias veces.
BEGIN;

CREATE TABLE IF NOT EXISTS audit_log (
  id         BIGSERIAL PRIMARY KEY,
  table_name VARCHAR(63) NOT NULL,
  record_id  TEXT,
  action     VARCHAR(10) NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE')),
  old_data   JSONB,
  new_data   JSONB,
  changed_by INT,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS audit_log_table_record_idx ON audit_log(table_name, record_id);
CREATE INDEX IF NOT EXISTS audit_log_changed_at_idx ON audit_log(changed_at DESC);

-- Usuario que ejecuta la acción, tomado de la variable de sesión que fija el backend.
CREATE OR REPLACE FUNCTION audit_actor() RETURNS INT AS $$
  SELECT CASE WHEN current_setting('app.user_id', true) ~ '^[0-9]+$'
              THEN current_setting('app.user_id', true)::INT END;
$$ LANGUAGE sql STABLE;

-- Registra la fila completa antes y después. La contraseña (hash) nunca se copia a la bitácora.
CREATE OR REPLACE FUNCTION audit_row_change() RETURNS trigger AS $$
DECLARE
  old_row JSONB := CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE to_jsonb(OLD) - 'password' END;
  new_row JSONB := CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE to_jsonb(NEW) - 'password' END;
BEGIN
  -- Un UPDATE que no cambia nada (salvo updated_at) no es un cambio.
  IF TG_OP = 'UPDATE' AND (old_row - 'updated_at') = (new_row - 'updated_at') THEN
    RETURN NULL;
  END IF;
  INSERT INTO audit_log (table_name, record_id, action, old_data, new_data, changed_by)
  VALUES (TG_TABLE_NAME, COALESCE(new_row, old_row) ->> 'id', TG_OP, old_row, new_row, audit_actor());
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- Asignación (o cambio) de repartidor en un pedido.
CREATE OR REPLACE FUNCTION audit_order_assignment() RETURNS trigger AS $$
BEGIN
  INSERT INTO audit_log (table_name, record_id, action, old_data, new_data, changed_by)
  VALUES ('orders', NEW.id::TEXT, 'UPDATE',
          jsonb_build_object('delivery_user_id', OLD.delivery_user_id),
          jsonb_build_object('delivery_user_id', NEW.delivery_user_id, 'status', NEW.status),
          audit_actor());
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['users', 'categories', 'products', 'stock'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS audit_%1$s ON %1$I', t);
    EXECUTE format('CREATE TRIGGER audit_%1$s AFTER INSERT OR UPDATE OR DELETE ON %1$I
                    FOR EACH ROW EXECUTE FUNCTION audit_row_change()', t);
  END LOOP;
END $$;

DROP TRIGGER IF EXISTS audit_orders_assignment ON orders;
CREATE TRIGGER audit_orders_assignment
  AFTER UPDATE OF delivery_user_id ON orders
  FOR EACH ROW WHEN (OLD.delivery_user_id IS DISTINCT FROM NEW.delivery_user_id)
  EXECUTE FUNCTION audit_order_assignment();

-- Bitácoras inalterables. La única modificación admitida es la que hace la clave foránea
-- ON DELETE SET NULL de order_status_history.changed_by al borrar un usuario.
CREATE OR REPLACE FUNCTION forbid_audit_tamper() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND TG_TABLE_NAME = 'order_status_history' AND NEW.changed_by IS NULL
     AND (to_jsonb(NEW) - 'changed_by') = (to_jsonb(OLD) - 'changed_by') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION '% es una bitácora de auditoría: no se permite % de registros', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'restrict_violation';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS forbid_tamper ON order_status_history;
CREATE TRIGGER forbid_tamper BEFORE UPDATE OR DELETE ON order_status_history
  FOR EACH ROW EXECUTE FUNCTION forbid_audit_tamper();
DROP TRIGGER IF EXISTS forbid_tamper ON audit_log;
CREATE TRIGGER forbid_tamper BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION forbid_audit_tamper();

-- Consulta cómoda para auditar: con el nombre y el rol de quien hizo el cambio.
CREATE OR REPLACE VIEW audit_log_view WITH (security_invoker = true) AS
SELECT l.id, l.changed_at, l.table_name, l.record_id, l.action,
       u.name AS changed_by_name, u.role AS changed_by_role, l.old_data, l.new_data
FROM audit_log l
LEFT JOIN users u ON u.id = l.changed_by;

-- La bitácora nace protegida: en Supabase, los objetos nuevos de "public" se conceden
-- por defecto a los roles públicos (anon y authenticated).
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON audit_log, audit_log_view FROM anon, authenticated;
    REVOKE ALL ON SEQUENCE audit_log_id_seq FROM anon, authenticated;
  END IF;
END $$;

COMMIT;
