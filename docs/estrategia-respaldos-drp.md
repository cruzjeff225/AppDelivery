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

> La integridad transaccional se garantiza en tiempo de ejecución con transacciones
> ACID. La trazabilidad está en dos bitácoras **inalterables** (no admiten UPDATE ni
> DELETE): `order_status_history` (cada cambio de estado de un pedido) y `audit_log`
> (altas, cambios y bajas de usuarios, categorías, productos y existencias, y la
> asignación de repartidor, con valor anterior, valor nuevo y responsable). Ver §10.

## 2.1 Estado actual (honesto)

| Medida | Estado |
|--------|--------|
| Respaldo manual con `pg_dump` + restauración verificada | **Hecho** (2026-12-05, ver bitácora §9) |
| Respaldo diario automático (`.github/workflows/backup.yml`) | **Configurado y probado**: secretos `DATABASE_URL` y `BACKUP_PASSPHRASE` creados; primera ejecución exitosa el 2026-12-05 y artefacto cifrado verificado. Corre a diario desde que el workflow esté en `main` |
| Respaldos gestionados / PITR de Supabase | **Dependen del plan**; verificar en Database → Backups. El plan gratuito no los incluye |
| Regla 3-2-1 | **Parcial**: hoy hay copias en equipos del equipo; falta la copia fuera de sitio (Drive privado) |
| Imágenes de productos | Solo en los equipos que las cargaron; se respaldan con copia manual del directorio `uploads/` |
| Esquema reproducible | `database/schema.sql` (actualizado con auditoría y RLS); las migraciones numeradas no recrean toda la base |

## 3. Objetivos de recuperación (RPO / RTO)

- **RPO (Recovery Point Objective) — máxima pérdida de datos aceptable (objetivo):**
  - Con el respaldo diario automático (GitHub Actions) una vez activado: **≤ 24 horas**.
  - Con Point-in-Time Recovery (PITR), solo si el plan de Supabase lo incluye: **≤ 5 minutos**.
  - **Hoy, sin automatización activa:** el RPO real es el tiempo transcurrido desde el último respaldo manual.
- **RTO (Recovery Time Objective) — máximo tiempo para volver a operar:** **≤ 2 horas**.
  La restauración medida en el simulacro del 2026-12-05 (base de ~190 KB) tomó segundos;
  el RTO de 2 h incluye detectar, decidir, crear la base nueva y apuntar el backend a ella.

## 4. Estrategia de respaldos (regla 3-2-1)

> **3** copias de los datos, en **2** medios distintos, con **1** copia fuera del sitio.

### 4.1 Base de datos

**a) Respaldo gestionado por Supabase** (según el plan contratado; **no verificado** para este proyecto)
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
- Script versionado: `scripts/dr/backup.sh` (valida el dump y, con `BACKUP_PASSPHRASE`, lo
  cifra con AES-256). Con Supabase se usa `-n public` para respaldar solo los datos de la app.
- **Frecuencia:** diaria con `.github/workflows/backup.yml` (cron 08:00 UTC) + una copia
  manual antes de cada entrega o cambio mayor de esquema.
- **Seguridad:** el repositorio es público y los artefactos de Actions son descargables, por
  eso el workflow **solo sube archivos cifrados**; la frase va en el secreto `BACKUP_PASSPHRASE`
  y se guarda además fuera de GitHub.
- **Retención:** 30 días en Actions (máximo permitido por el workflow) + copias manuales etiquetadas.
- **Ubicación:** Actions (cifrado), equipo del responsable y **una copia fuera** (Google Drive
  privado del equipo) para completar la regla 3-2-1.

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
**Restaurar un dump de Supabase en un PostgreSQL estándar:** el dump trae líneas
`ALTER TABLE ... SET (pg_attver=N);`, propias de Supabase, que PostgreSQL rechaza. Se generan
con `pg_restore -f restore.sql ...`, se eliminan esas líneas y se carga con `psql`
(`scripts/dr/simulacro.js` lo hace de forma automática). Restaurando en otro proyecto Supabase
no hace falta el filtro.

Si se parte de cero sin dump, crear el esquema con `database/schema.sql` (incluye auditoría y
RLS). Las migraciones numeradas son incrementales y no recrean la base completa.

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

`node scripts/dr/simulacro.js` automatiza el simulacro: respalda Supabase (solo lectura),
levanta un PostgreSQL local desechable, restaura y compara conteos tabla por tabla y el total
monetario de los pedidos. Resultado del 2026-12-05: todos los conteos coincidieron.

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
| 2026-12-05 | Manual (`pg_dump -n public -Fc`) | 193 KB | Equipo del responsable (`backups_appdelivery/`) | Sí: restaurado en PostgreSQL local, conteos idénticos a origen | Jefferson Cruz |
| 2026-12-05 | Manual, simulacro (`scripts/dr/simulacro.js`) | 193 KB | Equipo del responsable | Sí: mismas tablas y total de pedidos | Jefferson Cruz |
| 2026-12-05 | Auto (`backup.yml`, primera ejecución) | 46 KB cifrado | Artefacto cifrado de Actions (30 días) | Sí: descifrado con la frase y contenido listado con `pg_restore -l` (incluye `audit_log`) | Jefferson Cruz |

---

## 10. Auditoría de la base de datos

- **Qué se registra:** `audit_log` guarda, por trigger, cada alta, cambio y baja de `users`,
  `categories`, `products` y `stock`, y cada asignación de repartidor en `orders`, con fila
  anterior y nueva (JSONB), fecha y responsable. La contraseña nunca se copia.
- **Quién lo hizo:** el backend fija `app.user_id` con `set_config(..., true)` dentro de cada
  transacción; el trigger lo lee. Sin sesión (registro público) queda sin responsable.
- **Inalterable:** triggers rechazan UPDATE y DELETE sobre `audit_log` y `order_status_history`.
  Un usuario con acceso de propietario de la base podría deshabilitar triggers; es una
  protección de la aplicación, no un sellado criptográfico. El respaldo cifrado fuera de sitio
  es la copia de referencia ante manipulación.
- **Consulta:** vista `audit_log_view` (nombre y rol del responsable).
- **Acceso externo:** RLS activado en todas las tablas y permisos de `anon`/`authenticated`
  revocados; el backend usa el propietario (`postgres`) y no se ve afectado.
- **Alcance:** los cambios hechos directamente en la base por el propietario con triggers
  desactivados no se registran; las lecturas tampoco.

---

### Resumen para la defensa
- **Qué respaldamos:** base de datos, imágenes, código y secretos (regla 3-2-1; hoy parcial).
- **Cada cuánto:** diario automatizado (workflow probado; el cron corre cuando esté en `main`) + copia manual antes de cada entrega.
- **Cuánto podemos perder:** ≤ 24 h con el diario activo; ≤ 5 min solo con PITR del plan → **RPO**.
- **En cuánto volvemos:** ≤ 2 h → **RTO**.
- **Cómo restauramos:** PITR/respaldo gestionado o `pg_dump`/`pg_restore`, con
  verificación por conteos, historial de auditoría y la sonda `/health/ready`.
