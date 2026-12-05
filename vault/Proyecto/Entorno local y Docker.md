---
tipo: referencia
actualizado: 2026-12-05
tags: [linkoo, docker, entorno]
---

# Entorno local y Docker

Cómo se corre [[Linkoo]] en local. Stack descrito en [[Stack y tecnología]].

## Flujo self-host

Desde `nod/deployment/self-host/`:

```sh
sh setup.sh
docker compose --file compose.yaml --env-file .env up -d --build --wait
docker compose --file compose.yaml --env-file .env down
docker compose --file compose.yaml --env-file .env logs -f server
```

- `setup.sh` genera `.env` con secretos (`NOD_AUTH_TOKEN`, `NOD_VAULT_KEY`, `NOD_POSTGRES_PASSWORD`). No se commitea.
- UI: `http://localhost:4310`; el login usa el valor de `NOD_AUTH_TOKEN` del `.env`.
- Reconstruir solo el servidor tras un cambio:

```sh
docker compose --file compose.yaml --env-file .env up -d --build server
```

> [!question] Inferencia
> El comando de rebuild parcial es el uso estándar de compose; no está escrito literalmente en el repo.

- Respaldo antes de actualizar: `backup.sh <ruta-absoluta-nueva>` y `restore.sh` (solo para la base incluida; requieren Postgres levantado).

## Límite de memoria

- Docker Desktop tiene 4 GB de RAM; Nod recomienda 8 GB o más.
- Por eso: un contenedor pesado a la vez y tests con `-m 2g` (ver [[Pruebas y checks]]).
- Incidente OOM: se detuvieron otros stacks (ERPNext, LifeOS) para liberar memoria.
- Límites del compose ajustables: `NOD_SERVER_MEMORY`, `NOD_BROWSER_MEMORY`, `NOD_WORKSPACE_MEMORY`.

## Variables de entorno que usa Linkoo

Solo nombres y significado; los valores viven en `.env`.

| Variable | Para qué |
|---|---|
| `NOD_PUBLIC_URL` | URL pública; necesaria para que los enlaces a la app funcionen en Telegram/WhatsApp |
| `NOD_AUTH_TOKEN` | Token de acceso a la UI |
| `NOD_VAULT_KEY` | Clave de cifrado de credenciales |
| `NOD_POSTGRES_PASSWORD` | Contraseña de la base incluida |
| `PORT`, `NOD_BIND_ADDRESS` | Puerto y dirección de escucha (por defecto 4310 en 127.0.0.1) |
| `NOD_ANALYTICS_ENABLED` | Activa/desactiva analítica |
| `NOD_POSTHOG_KEY`, `NOD_POSTHOG_HOST` | Destino PostHog propio (leídos en `src/shared/analytics.ts`) |
| `NOD_FEEDBACK_ENABLED`, `NOD_FEEDBACK_URL` | Envío de feedback; vacío = desactivado |
| `NOD_TRACES_URL` | Destino de trazas; vacío = desactivado |
| `NOD_ONBOARDING_EMAIL_URL` | Endpoint de email de onboarding; vacío = desactivado |

`.env.example` documenta que en Linkoo los valores vacíos desactivan esos endpoints (si la variable no está definida, la app cae a las URLs de n8n). Detalle de por qué en [[Privacidad, telemetría y soporte]].

## Modelo de despliegue

- Un VPS por cliente, cada uno un stack de un solo usuario.
- App móvil propia que habla con la API interna `/api/*`, por lo que app y fork se fijan a la misma versión (`nod-vX.Y.Z`).
- Actualizaciones: ver [[Estrategia de fork y actualizaciones]].
