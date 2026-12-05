---
tipo: referencia
actualizado: 2026-12-05
tags: [linkoo, stack, arquitectura]
---

# Stack y tecnología

Resumen técnico de [[Linkoo]] (fork de Nod 0.10.8). Entorno de ejecución en [[Entorno local y Docker]]; verificación en [[Pruebas y checks]].

## Base

| Capa | Tecnología (verificado en `nod/package.json`) |
|---|---|
| Runtime | Node `>=24.21.0` (`engines`), módulos ESM |
| Paquetes | pnpm vía corepack |
| Lenguaje | TypeScript `^6.0.3`, ejecución con `tsx` |
| Web | React 19 + Vite 8 + Tailwind 4 (`@vitejs/plugin-react`) |
| Servidor | Fastify 5 (`src/server/app.ts`) |
| Base de datos | PostgreSQL 17 (`pg`) + colas con `pg-boss` |
| Agente | `@earendil-works/pi-ai` y `pi-coding-agent` (1.7.0) |
| Canales | `chat` + adaptadores Telegram y WhatsApp |
| Integraciones | Composio, MCP SDK, `agent-browser` |
| Validación | `zod`, `@sinclair/typebox` |

> [!question] Inferencia
> Los proveedores de modelos concretos se resuelven en `src/providers/` y `src/ports/models.ts`; no se listaron uno a uno aquí.

## Carpetas clave (`nod/`)

- `src/web`: interfaz React. El estado global llega por SSE en `/api/events` (`src/web/lib/app-events.ts`, `EventSource`) y alimenta `useAppState` (`src/web/hooks/use-app-state.ts`).
- `src/server`: Fastify, rutas `/api/*`, composición (`server/composition.ts`).
- `src/runtime`: bucle del agente.
- `src/ports`: interfaces (contratos) entre capas.
- `src/providers`: implementaciones (Composio, chat-sdk, navegador, etc.).
- `src/shared`: código común sin dependencias de capa.
- `src/apps`, `docs`, `desktop` (ver [[Escritorio (en pausa)]]), `deployment/self-host`, `scripts`, `tests`.

## Servicios Docker (`deployment/self-host/compose.yaml`)

- `server`: app Nod (imagen `nod-server`), límite 2 GB por defecto.
- `postgres`: `postgres:17-alpine`.
- `runtime`: proxy mínimo del `docker.sock` (`docker-proxy.mjs`), solo lectura, 128 MB, red `control`.
- `browser`: Chromium (3 GB por defecto).
- `workspace` y `workspace-network`: espacio de trabajo aislado del agente.
- `https`: Caddy (perfil opcional con `NOD_PUBLIC_URL` público).
- Redes: `backend`, `control`, `outbound`, `browser`, `workspace`.

## Calidad

- Lint: `oxlint` + `node scripts/check-architecture.mjs` (`pnpm lint`).
- Formato: `prettier` 3 (`pnpm format:check`).
- Tipos: `pnpm typecheck` (`bun check --no-script`).
- `lefthook.yml`: pre-commit formatea los archivos staged y corre gitleaks si existe; pre-push corre typecheck y lint.
- Reglas de arquitectura del check:
  - Capas con imports permitidos: `web`→`shared`; `ports`→`shared`; `runtime`/`providers`→`ports`,`shared`; `server`→`ports`,`shared` (solo `composition.ts` puede importar `runtime` y `providers`).
  - Prohibido leer `process.env` en `runtime`, `ports`, `shared`, `web` y `desktop/ui`: la configuración vive en la composición del servidor.
  - El SDK de analítica (`posthog-js`) solo en `web/lib/analytics-client.ts`.
  - Sin ciclos entre módulos.
- Reglas de estilo del repo: sin comentarios en línea; comentarios con mayúscula inicial en su propia línea.

Ver también [[Documentación del agente]] y [[Mapa de cambios vs upstream]].
