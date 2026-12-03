# Guía de Despliegue en la Nube

Sistema de Gestión de Pedidos y Delivery — despliegue del Frontend (React/Vite), la
API Backend (Node/Express + WebSocket) y la Base de Datos (PostgreSQL en la nube).

> El código ya está **listo para desplegar**: lee la configuración de variables de
> entorno, expone sondas de salud (`/health/live`, `/health/ready`) y usa `PORT`.
> Los pasos de abajo los ejecuta el equipo con sus propias cuentas.

## 1. Base de datos — Supabase (ya en uso)

1. Proyecto en [supabase.com](https://supabase.com) → **Project Settings → Database → Connection string (URI)**.
   Usa el **Session pooler** (puerto `5432`), no el host directo (resuelve solo por IPv6).
2. Ejecuta las migraciones en orden (`app/backend/src/infrastructure/database/migrations/*.sql`)
   desde el SQL Editor de Supabase o con un cliente (DBeaver/psql).
3. Guarda la `DATABASE_URL`; `DB_SSL=true`.

## 2. Backend (API + WebSocket) — Render / Railway

> ⚠️ **No usar Vercel/Netlify para el backend.** Son serverless y no mantienen un
> proceso con WebSocket (socket.io) vivo. El tiempo real (Cómputo III) requiere un
> host con proceso persistente: **Render** (Web Service) o **Railway**.

1. **New → Web Service**, conecta el repo de GitHub, **Root Directory:** `app/backend`.
2. Build: `npm ci` · Start: `npm start` (o usa el `Dockerfile` incluido).
3. Variables de entorno (ver `app/backend/.env.example`):
   - `DATABASE_URL`, `DB_SSL=true`
   - `JWT_SECRET` (cadena larga y aleatoria), `JWT_EXPIRES_IN=1d`
   - `CLIENT_ORIGIN=https://TU-FRONTEND.vercel.app` (URL del frontend, para CORS y WebSocket)
   - `LOG_LEVEL=info`
   - `PORT` lo inyecta Render automáticamente.
4. Health check path: `/health/ready`.
5. Anota la URL pública (ej. `https://appdelivery-api.onrender.com`).

## 3. Frontend (React/Vite) — Vercel / Netlify

1. **New Project** → importa el repo, **Root Directory:** `app/frontend`.
2. Framework: Vite · Build: `npm run build` · Output: `dist`.
3. Variable de entorno:
   - `VITE_API_URL=https://appdelivery-api.onrender.com/api`
     (el cliente de WebSocket deriva el origen quitando el sufijo `/api`).
4. Deploy y anota la URL pública (ej. `https://appdelivery.vercel.app`).
5. Vuelve al backend y pon esa URL en `CLIENT_ORIGIN`; redepliega el backend.

## 4. Verificación post-despliegue

- `GET https://TU-API/health/live` → `{ status: "ok", check: "liveness" }`
- `GET https://TU-API/health/ready` → `{ ..., database: "up" }`
- Abre el frontend, regístrate/inicia sesión y comprueba que el catálogo carga.
- Prueba el tiempo real: con el panel de administración y "Mis pedidos" abiertos en dos
  sesiones, cambia el estado de un pedido y verifica que ambos se actualizan sin recargar.

## 5. URLs para el entregable (Cómputo III)

Incluir en el PDF de defensa:
- Frontend desplegado: `https://…`
- API Backend: `https://…`
- Repositorio (rama `main`): `https://github.com/…`
