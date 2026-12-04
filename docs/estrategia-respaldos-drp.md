# Estrategia de Respaldos y Plan de Recuperación ante Desastres (DRP)

Sistema de Gestión de Pedidos y Delivery — Cómputo III.
Documento de sustentación de la continuidad de datos y del negocio.

---

## 1. Objetivo y alcance

Garantizar que, ante un fallo, borrado accidental, corrupción o pérdida del
proveedor, el sistema pueda **recuperar sus datos y volver a operar** con una
pérdida de información mínima y en un tiempo acotado.

El alcance cubre los cuatro activos del sistema: la base de datos en la nube, los
archivos subidos, el código fuente y los secretos de configuración.

## 2. Activos a proteger y criticidad

| Activo | Dónde vive | Criticidad | Estrategia |
|--------|-----------|-----------|-----------|
| **Base de datos** (usuarios, catálogo, pedidos, historial) | PostgreSQL en la nube (Supabase) | **Crítica** | Respaldo gestionado + `pg_dump` manual |
| **Imágenes de productos** (`/uploads`) | Disco del backend (Render) | Media | Disco persistente o almacenamiento de objetos + copia |
| **Código fuente** | GitHub (`main` protegida) | Alta | Versionado en GitHub (ya respaldado y distribuido) |
| **Secretos** (`.env`: `DATABASE_URL`, `JWT_SECRET`, …) | Variables de entorno del proveedor | Alta | Gestor de secretos / copia cifrada fuera del repo |

> La integridad transaccional ya está garantizada en tiempo de ejecución por las
> transacciones ACID y el historial `order_status_history`, que funciona como
> **pista de auditoría** de todo cambio de estado de un pedido.

## 3. Objetivos de recuperación (RPO / RTO)

- **RPO (Recovery Point Objective) — máxima pérdida de datos aceptable:**
  - Con respaldo diario gestionado: **≤ 24 horas**.
  - Con Point-in-Time Recovery (PITR): **≤ 5 minutos**.
- **RTO (Recovery Time Objective) — máximo tiempo para volver a operar:** **≤ 2 horas**.

## 4. Estrategia de respaldos (regla 3-2-1)

> **3** copias de los datos, en **2** medios distintos, con **1** copia fuera del sitio.

### 4.1 Base de datos

**a) Respaldo gestionado por Supabase** (según el plan contratado)
- Plan **Pro**: respaldos **diarios automáticos** con retención de 7 días y, como
  complemento, **PITR** (recuperación a un instante con granularidad de minutos).
- Plan **Free**: no incluye respaldos programados → se cubre con el respaldo
  manual del punto (b), que funciona en cualquier plan.

**b) Respaldo manual con `pg_dump`** (universal, demostrable en la defensa)
```bash
# Respaldo completo comprimido (esquema + datos)
pg_dump "$DATABASE_URL" -Fc -f backup_appdelivery_$(date +%Y%m%d).dump

# Alternativa en SQL plano (legible/auditable)
pg_dump "$DATABASE_URL" --no-owner --no-privileges -f backup_appdelivery_$(date +%Y%m%d).sql
```
- **Frecuencia:** diaria automatizada (cron / GitHub Actions programado) + una copia
  manual antes de cada entrega o cambio mayor de esquema.
- **Retención:** 7 copias diarias + 4 semanales.
- **Ubicación:** una copia en el proveedor y **otra fuera** (Google Drive del equipo
  o almacenamiento de objetos), para cumplir la regla 3-2-1.

### 4.2 Imágenes de productos (`/uploads`)
- En Render el disco es efímero: usar un **disco persistente** o migrar a
  almacenamiento de objetos (Supabase Storage / S3) y respaldar ese bucket.
- Copia periódica del directorio junto con el respaldo de la base.

### 4.3 Código fuente
- Ya está **respaldado y distribuido** en GitHub, con `main` protegida e integración
  solo vía Pull Requests revisados (RNF-04). Cada clon del equipo es una copia más.

### 4.4 Secretos
- Nunca en el repositorio (`.env` está en `.gitignore`). Se guardan en el gestor de
  variables del proveedor y una **copia cifrada** fuera de línea; se documenta qué
  claves existen (ver `.env.example`), nunca sus valores.

## 5. Procedimiento de restauración

### 5.1 Desde respaldo gestionado / PITR (Supabase)
1. Supabase → **Database → Backups**.
2. Elegir el respaldo diario o un punto en el tiempo (PITR) anterior al incidente.
3. **Restore** y esperar a que el proyecto quede disponible.
4. Ejecutar la verificación (§5.3).

### 5.2 Desde respaldo manual (`pg_dump`)
```bash
# Sobre una base vacía/nueva (formato -Fc)
pg_restore --clean --no-owner -d "$DATABASE_URL" backup_appdelivery_AAAAMMDD.dump

# Si el respaldo es SQL plano
psql "$DATABASE_URL" -f backup_appdelivery_AAAAMMDD.sql
```
Si se parte de cero, recrear primero el esquema con las migraciones versionadas
(`app/backend/src/infrastructure/database/migrations/*.sql`) y luego cargar los datos.

### 5.3 Verificación post-restauración
- Conteos de control: `SELECT count(*) FROM orders;`, `… FROM order_items;`, `… FROM users;`.
- Integridad del historial: cada pedido tiene su traza en `order_status_history`.
- Sonda de salud de la API: `GET /health/ready` → `database: "up"`.
- Prueba funcional: iniciar sesión y crear un pedido de prueba.

## 6. Plan de Recuperación ante Desastres (DRP) por escenario

| Escenario | Detección | Respuesta | Recuperación | RTO |
|-----------|-----------|-----------|--------------|-----|
| **Borrado accidental de datos** | Reporte de usuario / auditoría | Congelar escrituras | PITR al minuto previo, o último `pg_dump` | ≤ 1 h |
| **Corrupción / caída de la BD** | `/health/ready` en `down`, errores 500 | Activar modo lectura/mantenimiento | Restaurar último respaldo íntegro | ≤ 2 h |
| **Caída del proveedor (Supabase)** | Monitoreo / status del proveedor | Comunicar incidencia | Levantar BD nueva (otro proyecto/proveedor) y restaurar `pg_dump` | ≤ 2 h |
| **Compromiso de seguridad** | Logs/alertas anómalas | Rotar `JWT_SECRET` y credenciales, revocar accesos | Restaurar a un punto limpio previo a la intrusión | ≤ 2 h |
| **Pérdida de imágenes** | Imágenes rotas en catálogo | — | Restaurar `/uploads` desde copia | ≤ 1 h |

## 7. Pruebas de los respaldos (restore drills)

Un respaldo no sirve si no se ha probado restaurarlo. Se realiza una **prueba de
restauración trimestral** sobre un proyecto/base desechable, se verifica con §5.3 y
se registra el resultado en la bitácora.

## 8. Roles y responsabilidades

| Rol | Responsabilidad |
|-----|-----------------|
| **Líder de la célula** | Vela por el cumplimiento del plan y autoriza restauraciones |
| **DevOps / responsable de BD** | Ejecuta y verifica respaldos y restauraciones |
| **Equipo** | Mantiene clones del repositorio y reporta incidencias |

## 9. Bitácora de respaldos

Se registra cada respaldo y cada prueba de restauración:

| Fecha | Tipo (auto/manual) | Tamaño | Ubicación | Verificado | Responsable |
|-------|--------------------|--------|-----------|-----------|-------------|
| | | | | | |

---

### Resumen para la defensa
- **Qué respaldamos:** base de datos, imágenes, código y secretos (regla 3-2-1).
- **Cada cuánto:** diario automatizado + copia manual antes de cada entrega.
- **Cuánto podemos perder:** ≤ 24 h (diario) o ≤ 5 min (PITR) → **RPO**.
- **En cuánto volvemos:** ≤ 2 h → **RTO**.
- **Cómo restauramos:** PITR/respaldo gestionado o `pg_dump`/`pg_restore`, con
  verificación por conteos, historial de auditoría y la sonda `/health/ready`.
