-- Migración 011: Row Level Security (RLS).
-- El backend se conecta con el usuario dueño de las tablas ("postgres"), que no está sujeto a RLS,
-- así que la aplicación no cambia. El efecto es cerrar el acceso directo a la base por la API
-- pública de Supabase (roles anon y authenticated), que de otro modo podría leer y modificar todo.
-- Sin políticas, esos roles no ven ni modifican ninguna fila. La autorización por rol de la
-- aplicación (administrador, cliente, repartidor) sigue estando en el backend.
-- Se puede ejecutar varias veces. En un Postgres sin esos roles (Docker local) solo activa RLS.
BEGIN;

ALTER TABLE IF EXISTS users                ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS addresses            ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS departments          ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS municipalities       ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS categories           ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS products             ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS stock                ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS orders               ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS order_items          ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS audit_log ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM anon, authenticated;
    REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
    -- Lo que se cree después tampoco se concede a los roles públicos.
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES    FROM anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
  END IF;
END $$;

COMMIT;
