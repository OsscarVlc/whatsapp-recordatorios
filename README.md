# WhatsApp Recordatorios

Bot personal (un solo usuario) que envía recordatorios y avisos de pagos a WhatsApp usando la **WhatsApp Cloud API oficial de Meta**.

Stack: Node.js 22+ · TypeScript · Express · MongoDB Atlas (Mongoose) · node-cron · Luxon.

## Estado por fases

| Fase | Contenido | Estado |
|------|-----------|--------|
| 1 | Scaffold: config validada, conexión a Mongo, `/health` | ✅ |
| 2 | Modelos y motor de recurrencia con tests | ✅ |
| 3 | Envío por WhatsApp con plantillas + scheduler sin duplicados | ⏳ |
| 4 | Webhook, seguridad y comandos | ⏳ |
| 5 | Despliegue | ⏳ |
| 6 | Lenguaje natural con Claude | ⏳ |

## Requisitos

- Node.js 22.9 o superior (`node -v`)
- Un clúster de MongoDB Atlas

## Configurar MongoDB Atlas

1. En tu clúster, ve a **Database Access → Add New Database User**.
2. Método: password. Usuario, por ejemplo, `recordatorios_bot`.
3. En **Database User Privileges** elige **Specific Privileges → Add Specific Privilege**: rol `readWrite`, base `recordatorios`, colección vacía (aplica a toda la base). Así este usuario no puede tocar las bases de tus clases.
4. En **Network Access**, agrega tu IP actual (en producción será la IP fija del servidor).
5. Copia el connection string (**Connect → Drivers**) en `MONGODB_URI`.

La base `recordatorios` no hay que crearla a mano: Mongo la crea con el primer documento.

## Correr en local

```bash
npm install
cp .env.example .env   # en PowerShell: Copy-Item .env.example .env
npm run dev
```

Comprueba que responde `{"status":"ok","db":true,...}` en `http://localhost:3000/health`.

## Scripts

| Script | Qué hace |
|--------|----------|
| `npm run dev` | Arranca con recarga automática (tsx) y carga `.env` |
| `npm run build` | Compila TypeScript a `dist/` |
| `npm start` | Corre la versión compilada |
| `npm run typecheck` | Revisa tipos sin compilar |
| `npm test` | Corre los tests (vitest) |
| `npm run seed` | Crea recordatorios de ejemplo (`npm run seed -- --reset` borra antes los datos del bot) |

## Estructura

```
src/
  index.ts                  arranque y apagado limpio
  app.ts                    construcción de la app de Express
  config/env.ts             validación de variables de entorno con zod
  db/connection.ts          conexión a MongoDB
  domain/recurrence.ts      cálculo de fechas y etapas (puro, sin BD)
  models/                   Reminder, Notification, InboundMessage, Counter
  services/                 lógica de negocio sobre los modelos
  routes/                   rutas HTTP
  scripts/seed.ts           datos de ejemplo
  utils/format.ts           fechas y montos en es-MX
tests/                      tests de vitest
```

## Cómo se calculan los avisos

Cada recordatorio guarda su **ocurrencia en curso** (`currentDueAt`), la **etapa** que sigue (`stage`) y **cuándo** avisar (`nextNotifyAt`). Las fechas se guardan en UTC y se calculan en `America/Mexico_City`.

Etapas de una ocurrencia:

1. `advance`: aviso anticipado `advanceDays` días antes, a la misma hora. Solo si `advanceDays > 0`.
2. `due`: aviso del día.
3. `followup`: un único re-aviso `FOLLOWUP_HOURS` después, solo para pagos (con monto) que no se marcaron como pagados. Se omite si chocaría con la siguiente ocurrencia.

Al terminar la ocurrencia se calcula la siguiente (o el recordatorio se desactiva si era de una sola vez).

Reglas importantes:

- **Mensual**: siempre se parte del día original. Un pago el 31 cae el 28/29 de febrero y vuelve al 31 en marzo.
- **Caídas largas**: si el bot estuvo apagado, solo se manda el aviso pendiente y la siguiente fecha se calcula desde *ahora*, sin ráfaga de avisos atrasados.
- **Sin duplicados**: la colección `notifications` tiene un índice único por `(recordatorio, ocurrencia, etapa)`.

Las secciones de Meta for Developers, plantillas, túnel local y despliegue se agregan en sus fases.
