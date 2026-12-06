---
tipo: referencia
actualizado: 2026-12-06
tags: [linkoo, fork]
---
# Estrategia de fork y actualizaciones

Cómo traemos releases de Nod (n8n) sin romper lo propio. Contexto: [[Linkoo]], [[Decisiones]]. Qué tocamos: [[Mapa de cambios vs upstream]].

## Modelo de ramas

| Elemento | Valor |
|---|---|
| `origin` | `github.com/LinkingMx/Linkoo` |
| `upstream` | `github.com/n8n-io/nod` (push deshabilitado: `DISABLED`) |
| Base fijada | tag `nod-v0.10.8` |
| `main` | tag estable de upstream + commits Linkoo (`git log nod-v0.10.8..main`: 19 commits) |
| Ramas en `origin` | solo `main` (default) y ramas propias de trabajo; las ramas heredadas de n8n se borraron (2026-12-05); tags `nod-v*` conservados; los `desktop-v*` se borraron (2026-12-05) |
| Ramas propias | `feat/...`, `fix/...`; nunca commits directos a `main` |

- `main` nunca sigue el `main` inestable de upstream: solo tags `nod-vX.Y.Z`.
- Tags locales disponibles hoy: `nod-v0.10.2`, `0.10.4` a `0.10.8` (la ventana 0.10.2 a 0.10.8 son 108 commits upstream).
- Apache-2.0: conservar `LICENSE` y `NOTICE` (el crédito "by Nod" vive en `NOTICE` y `src/shared/brand.ts`).

## Procedimiento de actualización

1. Respaldo previo de la instalación: `deployment/self-host/backup.sh` (ver Rollback).
2. `git fetch upstream --tags`
3. `git switch main && git switch -c chore/nod-vX.Y.Z`
4. `git merge nod-vX.Y.Z` (merge, no rebase: conserva historial y resolución una sola vez).
5. Resolver conflictos con el orden de triage de abajo.
6. Pasada de re-chequeo (sección siguiente): `grep` de "Nod" nuevo, URLs n8n, prompt.
7. Correr tests en Docker: ver [[Pruebas y checks]] (línea base 0.10.8: web 13 fallos, escritorio ~37 por scripts de release; comparar contra eso, no contra cero).
8. Rebuild y prueba manual: ver [[Entorno local y Docker]] (`docker compose --file compose.yaml --env-file .env up -d --build --wait`), login en `http://localhost:4310`.
9. PR a `main`, merge, actualizar la "Versión fijada" en `CLAUDE.md` y [[Inicio]].

## Reglas que minimizan conflictos (ya aplicadas en el código)

| Regla | Dónde está | Verificado |
|---|---|---|
| Marca en tokens, no en CSS upstream | `src/web/theme.css` (+45/-33), `src/web/styles.css` (+50/-14) | diff real |
| Overrides en capas separadas, importadas al final | `src/web/linking-type.css`, `linking-motion.css`, `linking-shell.css`, `linking-onboarding.css`, `linking-mascot.css`, `linking.css` (archivos nuevos, 0 líneas borradas) importados al final de `src/web/main.tsx` | `main.tsx` líneas 69-74 |
| Constantes de marca en un solo módulo | `src/shared/brand.ts` (nuevo): `brandName`, `brandCredit`, soporte WhatsApp/email, `docsUrl`/`communityLinks`/`legalLinks` en `null` | leído |
| Enlaces a la app en origen propio | `src/shared/app-links.ts`: `setAppOrigin()` desde `NOD_PUBLIC_URL`; sin origen devuelve `null` | diff |
| Analítica apagada por defecto | `src/server/analytics.ts`: requiere `NOD_ANALYTICS_ENABLED=true` y destino válido | diff |
| Endpoints a n8n vacíos | `deployment/self-host/.env.example`: `NOD_FEEDBACK_ENABLED=false`, `NOD_TRACES_URL=`, `NOD_ONBOARDING_EMAIL_URL=` | diff |
| Identificadores intactos | `NodGlyph`, claves `nod.*`, variables `NOD_*`, header `X-Nod-Bridge`, paquete/skill `nod` | `CLAUDE.md` |
| Comentarios y "Nod team" intactos | bug reports a n8n se redirigen por `brand.ts`, no reescribiendo textos | `CLAUDE.md` |
| Componentes nuevos en vez de editar existentes | `mascot-header.tsx`, `pixel-icon.tsx`, `lib/avatar-state.ts`, `lib/activity-log.ts`, `lib/document-title.ts` | `git diff --diff-filter=A` |

> [!question] Inferencia
> El renombre "Nod" a "Linkoo" en ~87 archivos de `src/web`, ~42 de `src/server` y 12 de `src/runtime` es la mayor fuente de conflicto, porque son ediciones de una línea sobre código que upstream toca seguido. No hay forma de evitarlo sin un paso automatizado de reemplazo.

## Re-chequeo después de cada merge

- **Cadenas visibles nuevas con "Nod"**: `grep -rn "\bNod\b" src tests` y descartar las permitidas (identificadores, comentarios, "Nod team", "by Nod"). Todo lo demás cambia a Linkoo.
- **URLs n8n nuevas**: `grep -rnE "n8n\.io|nod\.n8n|n8n\.cloud" src desktop public deployment`. Cada una debe pasar por `src/shared/brand.ts` o quedar apagada.
- **Telemetría y feedback**: revisar `src/server/analytics*.ts`, `feedback-delivery.ts`, `src/shared/posthog-host.json`, `src/shared/analytics.ts` y que los defaults nuevos sigan apagados (ver [[Privacidad, telemetría y soporte]]).
- **Prompt**: línea de identidad en `src/runtime/prompt.ts` ("You are Linkoo, built by Linking on Nod. Your name is Linkoo, even where older messages or docs say Nod."). Es el archivo más inestable (17 commits upstream en 0.10.2 a 0.10.8): confirmar que la línea y los "Linkoo" sobrevivieron. Mismo cuidado con `src/runtime/skills/**`.
- **`docs/`**: carpeta `docs/src/content/docs` renombrada en 77 archivos; cada release añade páginas nuevas con "Nod" ([[Documentación del agente]]).
- **Tests que afirman nombres**: los 20 archivos de `tests/` ajustados (p. ej. `tests/pi.test.ts`, `tests/approvals.test.ts`) y tests nuevos `tests/avatar-state.test.ts`, `tests/activity-log.test.ts`. Upstream puede añadir aserciones con "Nod".
- **Marca visual**: capas `linking-*.css` siguen al final de `main.tsx`; `index.html`, `public/site.webmanifest`, íconos, `NOTICE`.
- **Escritorio**: `desktop/main/updates.mjs` debe seguir apuntando solo a `LinkingMx/Linkoo` ([[Escritorio (en pausa)]]).

## Orden de triage de conflictos

1. `NOTICE` / `LICENSE`: conservar upstream y mantener nuestro crédito.
2. `src/shared/brand.ts`, capas `linking-*.css`: solo nuestros; no deberían conflictuar.
3. `src/web/theme.css`, `styles.css`, `main.tsx`: tomar lo nuevo de upstream y reaplicar tokens/imports.
4. `src/runtime/prompt.ts` y `skills/**`: aceptar upstream y reponer la identidad Linkoo a mano.
5. `src/server/**` (analítica, feedback, app-links, config): aceptar upstream y reponer defaults apagados.
6. `src/web/**` componentes y páginas: conflictos de una línea (renombre); resolver con upstream + reemplazo.
7. `docs/**`, `tests/**`: tomar upstream y reaplicar renombre.
8. `desktop/**`: último; el escritorio está en pausa, se puede diferir con nota en [[Pendientes]].
9. Lockfiles y dependencias: aceptar upstream siempre.

## Rollback

- Antes de actualizar: `sh deployment/self-host/backup.sh /ruta/absoluta/nuevo-directorio` (requiere `.env` de la instalación, PostgreSQL empaquetado en marcha, ruta absoluta nueva). Respalda volúmenes y registra la revisión del código.
- Si la versión nueva falla: `docker compose --file compose.yaml --env-file .env down`, volver al commit previo (`git switch main` sin mergear la rama, o `git revert -m 1 <merge>`), y restaurar con `sh deployment/self-host/restore.sh` apuntando al respaldo (leer su uso antes; es destructivo sobre los datos actuales).
- Código: la rama `chore/nod-vX.Y.Z` no toca `main` hasta el merge, así que abortar es borrar la rama o `git merge --abort`.
- Un VPS por cliente: actualizar uno de prueba primero, luego el resto.

> [!question] Inferencia
> `restore.sh` se usa de forma simétrica a `backup.sh` (mismo directorio de respaldo); no se ejecutó ni se leyó completo. Confirmar su sintaxis antes de depender de él, y probar un restore real una vez.

## Kit de actualización
Existe `scripts/linkoo-upgrade.sh <tag>`, `scripts/linkoo-i18n-audit.ts` y `tests/linkoo-brand.test.ts`. Detalle en [[Interfaz en español (es-MX)]].
