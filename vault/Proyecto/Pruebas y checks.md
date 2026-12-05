---
tipo: referencia
actualizado: 2026-12-05
tags: [linkoo, pruebas, calidad]
---

# Pruebas y checks

El Node local es 22 y el proyecto pide 24.21+, así que todo se corre en Docker (imagen `node:24.21.0-bookworm-slim`). Dependencias Linux en los volúmenes `linkoo-nm` y `linkoo-dnm`. Contexto en [[Entorno local y Docker]].

## Tests web

Desde `nod/`:

```sh
docker run --rm -m 2g -e NODE_OPTIONS=--max-old-space-size=1700 \
  -v "$PWD":/w -v linkoo-nm:/w/node_modules -w /w \
  node:24.21.0-bookworm-slim node_modules/.bin/tsx --test tests/*.test.ts
```

## Tests de escritorio

```sh
docker run --rm -m 2g -v "$PWD":/w -v linkoo-nm:/w/node_modules \
  -v linkoo-dnm:/w/desktop/node_modules -w /w/desktop \
  node:24.21.0-bookworm-slim node --test test/*.test.mjs
```

Ver [[Escritorio (en pausa)]].

## Typecheck

`tsc` completo se queda sin memoria. Se usa un `tsconfig.linkoo-tmp.json` temporal que extiende `tsconfig.json` con `include: ["src/web", "src/shared"]`; se corre y se borra después.

## Lint, arquitectura y formato

- `oxlint` en el contenedor Node 24.
- `node scripts/check-architecture.mjs` en el contenedor Node 24 (capas y lectura de env; ver [[Stack y tecnología]]).
- `prettier` solo sobre archivos cambiados. `tests/channels.test.ts` ya tenía desvío de formato: no reformatear el archivo completo.
- Reglas del repo: sin comentarios en línea; comentarios con mayúscula en su propia línea.

## Tests propios de Linkoo

- `tests/avatar-state.test.ts` (ver [[Avatar y header del chat]]).
- `tests/activity-log.test.ts`.

## Línea base de fallos (0.10.8, este entorno)

No son regresiones:

- Web: 13 a 15 fallos: `python3` ENOENT, envío privado del navegador, valla sandbox/workspace, "source analytics version", "connected CLIs".
- Archivos de accounts, browser y channels son inestables con 2 GB, pero pasan solos.
- Escritorio: unos 37 fallos (scripts de release).
- Última corrida completa en `main`: 1089 tests, 913 pasan, 15 fallan, todos de la línea base.

Antes de fusionar una versión nueva de upstream, repetir este ciclo (ver [[Estrategia de fork y actualizaciones]]).
