---
tipo: referencia
actualizado: 2026-12-24
tags: [linkoo, fork]
---
# Mapa de cambios vs upstream

`git diff --stat nod-v0.10.8 main`: **413 archivos**, +11344 / -3499, 56 commits (2026-12-05, tras voz en vivo). Cómo actualizar: [[Estrategia de fork y actualizaciones]]. Marca: [[Marca e interfaz]].

## Resumen por grupo

| Grupo | Archivos | Riesgo de conflicto |
|---|---|---|
| Marca/CSS | 9 (`theme.css`, `styles.css`, `controls.css`, 7 `linking*.css`) | bajo-medio |
| Componentes y páginas web | ~75 en `src/web` | alto |
| `src/shared` | 10 | medio |
| Server | 42 en `src/server` + `src/ports`, `src/apps` | medio-alto |
| Runtime / prompt | 12 en `src/runtime` + 15 en `src/providers` | alto |
| `docs/` | 77 | medio |
| Public assets | 32 mascota + 13 fuentes + ~12 sueltos | bajo |
| Scripts | 3 | bajo |
| Tests | 20 | medio |
| Escritorio | ~28 en `desktop/` | medio-alto |
| Deployment / raíz | `.env.example`, `NOTICE`, `index.html` | bajo |
| Voz en vivo | ~30 (servidor, `src/providers/codex/`, web, `Dockerfile`, docs, tests) | medio |
| PWA y teclado móvil | ~6 (`hooks/use-keyboard-viewport.ts`, `lib/keyboard-behavior.ts`, `linking.css`, `index.html`, `pages/chat.tsx`, `composer.tsx`) | medio |
| Bóveda | `vault/` (notas Obsidian; `vault/` raíz es enlace simbólico a `nod/vault/`), solo Linkoo | ninguno |

## Detalle

### Marca y CSS
- Archivos: `src/web/theme.css` (+45/-33), `src/web/styles.css` (+50/-14), `src/web/components/controls.css` (+20), nuevos `src/web/linking.css` (109), `linking-type.css` (80), `linking-shell.css` (74), `linking-onboarding.css` (75), `linking-mascot.css` (510), `linking-motion.css` (1), `linking-artifact.css` (visor de archivos); importados al final de `src/web/main.tsx`.
- Qué y por qué: paleta/radios Linking en tokens, fuentes, sin esquinas redondeadas, papel, mascota, motion. Capas nuevas = cero líneas borradas.
- Riesgo: **bajo** en capas nuevas; **medio** en `theme.css`/`styles.css` (upstream retoca tokens; solo 1 y 3 commits en 0.10.2 a 0.10.8).

### Componentes y páginas web (~75 archivos en `src/web`)
- Nuevos: `components/mascot-header.tsx`, `components/pixel-icon.tsx`, `lib/avatar-state.ts`, `lib/activity-log.ts`, `lib/document-title.ts` (ver [[Avatar y header del chat]]). Borrado: `components/feedback-discovery.tsx` (Report bug del header, ver [[Privacidad, telemetría y soporte]]). Visor de archivos de marca: `components/attachment-frame.tsx` y `src/runtime/skills/artifacts/SKILL.md` (ver [[Marca e interfaz]]).
- Modificados: `app.tsx`, `main.tsx`, `components/brand.tsx` (`RobotPixels`), `motion.tsx` (`NodGlyph`), `sidebar.tsx`, `message.tsx`, `composer.tsx`, `startup.tsx`, `feedback*.tsx`, `bug-report-card.tsx`, `telegram-setup.tsx`, `whatsapp-setup.tsx`, `pages/chat.tsx`, `pages/onboarding/**` (frame, motion, 7 steps), `pages/{apps,channels,memory,payment,privacy,schedule,tasks,usage,vault}.tsx`, `lib/{analytics,desktop,navigation,browser-notifications,composer-editor}.ts`.
- Qué: renombre a Linkoo, wordmark, íconos pixel, títulos por página, onboarding Linking, header de chat.
- Riesgo: **alto**; ediciones de 1 a 25 líneas en componentes que upstream cambia a menudo (`pages/chat.tsx`: 21 commits upstream en 0.10.2 a 0.10.8).

### `src/shared`
- `brand.ts` (nuevo), `app-links.ts` (+8/-1, origen propio vía `setAppOrigin`), `analytics.ts`, `posthog-host.json`, `presentation.ts`, `sign-in-page.ts`, `onboarding.ts`, `conversation-style.ts`, `memory-export.ts`, `browser-errors.ts`.
- Qué: contrato de marca y links; corta datos hacia n8n.
- Riesgo: **bajo** `brand.ts` (nuestro); **medio** el resto (textos compartidos con tests).

### Server (telemetría, feedback, links) — 42 archivos
- Núcleo: `analytics.ts` (apagada por defecto: `NOD_ANALYTICS_ENABLED=true` + destino), `feedback-delivery.ts`, `config.ts` (+2), `composition.ts` (+6/-6, 11 commits upstream), `app.ts` (+2/-2, 7 commits), `documentation.ts`, `integrations.ts`, `vault.ts`, `memory.ts`, `thread.ts`, `onboarding-*.ts`, `approvals*.ts`, `activity*.ts`, `usage-report.ts`, otros ~25 con renombre; `src/ports/integrations.ts`, `src/apps/**`, `src/providers/posthog/analytics.ts`.
- Qué: bug reports a WhatsApp de Linking, enlaces en origen propio, telemetría y feedback fuera de n8n ([[Privacidad, telemetría y soporte]]).
- Riesgo: **medio-alto**; cambios chicos pero en archivos centrales y a menudo tocados.
- **Atención**: `src/server/turn-manage.ts.bak` está commiteado (archivo residual). Candidato a borrar en una rama `fix/`.

### Runtime / prompt / providers
- `src/runtime/prompt.ts` (identidad Linkoo; **17 commits upstream** en 0.10.2 a 0.10.8), `index.ts` (11), `tools.ts` (12, +12/-11), 9 `skills/*/SKILL.md` (incl. `skills/nod/SKILL.md`); `src/providers/{pi,chat-sdk,composio,docker,container-browser,discovered,trash}/**` (15 archivos, renombre).
- Qué: el agente se presenta como Linkoo; textos de guías.
- Riesgo: **alto**; prompt y skills cambian en casi cada release. Reponer la línea de identidad a mano.

### `docs/` (77 archivos en `docs/src/content/docs/**`, +1850/-1841)
- Qué: "Nod" a "Linkoo" en docs empaquetadas ([[Documentación del agente]]).
- Riesgo: **medio**; reemplazo mecánico, pero cada release añade o edita páginas.

### Public assets
- 32 archivos `public/mascot/**` (nuevos), 13 `public/fonts/**` (Syne, Hanken Grotesk, IBM Plex Mono, OFL), íconos nuevos (`icon-192/512`, `icon-maskable-512`, `site.webmanifest`), `favicon.svg/.ico`, `apple-touch-icon.png`, `nod-logo.png`, `theme-init.js`, `connected.html`, `connection-loading.{html,js}`.
- Riesgo: **bajo**; binarios y archivos nuevos; solo las páginas HTML y `theme-init.js` pueden chocar.

### Scripts
- `scripts/linkoo-mascot.sh`, `scripts/linkoo-mascot-anim.sh`, `scripts/linkoo-mascot-key.py` (nuevos; el último quita el fondo de la mascota), `scripts/analytics-fixture.ts`. Riesgo: **bajo**.

### Tests (20 archivos)
- `tests/{vault,vault-chat-code,url-guards,trust-jev,thread,schedules,sandbox,pi,memory-application,integrations,channels,channel-delivery,channel-application,browser,approvals,analytics,agent-guard}.test.ts`, `e2e-harness.ts`, `approvals-application-cases.ts`; nuevos `avatar-state.test.ts`, `activity-log.test.ts`.
- Qué: expectativas con el nombre nuevo y lógica de avatar/log. Riesgo: **medio**; upstream cambia aserciones a menudo.

### Voz en vivo (ver [[Voz en vivo]])
- Nuevos: `src/providers/codex/{app-server,realtime}.ts`, `src/server/{voice-live,voice-live-prompt,turn-wait,speech-text}.ts`, `src/web/{components/live-call.tsx,components/voice-live-settings.tsx,hooks/use-live-call.ts,lib/live-call.ts,live-call.css}`, `tests/{voice-live,live-call,codex-realtime}.test.ts`.
- Modificados: `deployment/self-host/Dockerfile` (Codex fijado con SHA-256), `.env.example` (`NOD_VOICE_LIVE`, `NOD_CODEX_COMMAND`), `NOTICE`, `src/ports/agent.ts`, `src/runtime/prompt.ts`, `src/server/{app,composition,db,events,preferences,thread}.ts`, `src/web/components/{composer,icons,mascot-header,voice-settings}.tsx`, `src/web/hooks/{use-app-state,use-voice-recorder}.ts`, `src/web/{main.tsx,pages/chat.tsx}`, docs (`use/chat.md`, `connect/models.mdx`, `deploy/configuration.md`).
- Riesgo: **medio**; mayormente archivos nuevos; los puntos de contacto con upstream son `composition.ts`, `thread.ts`, `app.ts`, `composer.tsx` y `chat.tsx` (archivos calientes).

### Escritorio (en pausa, ver [[Escritorio (en pausa)]])
- `desktop/package.json` (productName Linkoo, bundle `mx.linking.linkoo`; 6 commits upstream), `desktop/main/*.mjs` (15; `main.mjs` +88/-88), `updates.mjs` (solo `LinkingMx/Linkoo`), `desktop/runtime/*` (5), `desktop/scripts/*` (2), `desktop/ui/*` (3), `desktop/test/*` (3).
- Riesgo: **medio-alto**; `main.mjs` es un renombre masivo; pausado, se puede diferir.

### PWA y teclado móvil (ver [[PWA y teclado móvil]])
- Nuevos: `src/web/hooks/use-keyboard-viewport.ts`, `src/web/lib/keyboard-behavior.ts`. Modificados: `src/web/linking.css` (capa nuestra), `index.html` (viewport-fit, interactive-widget, meta de app web), `src/web/pages/chat.tsx` (`jumpToLatest`, archivo caliente) y `src/web/components/composer.tsx` (Enviar/Return, archivo caliente).
- Riesgo: **medio**; lo nuevo y el CSS no chocan; los puntos de contacto son `chat.tsx` y `composer.tsx`.

### Respuestas suaves (ver [[Marca e interfaz]])
- Nuevos: `src/web/hooks/use-paced-text.ts`, `src/web/lib/smooth-replies.ts`, `tests/smooth-replies.test.ts`. Modificados: `src/web/components/message.tsx` y `src/web/pages/chat.tsx` (archivos calientes; línea base por hilo para la entrada de mensajes del usuario).
- Riesgo: **medio**; lo nuevo no choca; los puntos de contacto son `message.tsx` y `chat.tsx`. El runtime (`src/runtime/index.ts`) no se tocó.

### Robot fijo, idioma de voz y fotos (2026-12-24)
- Nuevos: `src/web/lib/{mascot-motion,photo}.ts`, `src/shared/model-images.ts`. Modificados: `src/ports/speech.ts`, `src/server/{speech,speech-router,voice-live-prompt}.ts`, `src/providers/{openai,openrouter,elevenlabs}/speech.ts`, `src/providers/local-speech/`, `src/providers/codex/realtime.ts`, `src/runtime/index.ts` (solo toma los topes de imagen de `model-images.ts`), `src/web/components/{composer,mascot-header,live-line,settings-preferences}.tsx`, `src/web/pages/chat.tsx`.
- Riesgo: **medio**; los puntos de contacto con upstream son `composer.tsx`, `chat.tsx` y el contrato `speech.ts` (un proveedor nuevo de upstream no compila hasta que reciba `language`, a propósito).

### Interruptores de salidas y memoria fiscal (2026-12-24)
- Nuevos: `src/server/{outbound,tax-criteria}.ts`. Modificados: `src/server/{composition,index,integrations,memory-ops,memory-learning,learned-skills}.ts`, `src/providers/composio/{integrations,proxy}.ts`, `src/providers/pi/index.ts`, `src/ports/integrations.ts`, `src/shared/contracts.ts`, `src/web/components/setup-notice.tsx`, `desktop/main/main.mjs`, los dos `.env.example`.
- Riesgo: **medio**; los puntos de contacto con upstream son `composition.ts` y las instrucciones de `memory-learning.ts`.

### Enlace con Core, negativa fiscal y bienvenida (2026-12-25)
- Modificados: `src/server/{discovered-connections,memory-learning,tax-criteria,onboarding-suggestions}.ts`, `src/providers/discovered/remote.ts`, `src/ports/discovered.ts`, `src/shared/locales/es-MX/server.ts`, dos páginas de `docs/`. Pruebas ampliadas en `tests/{integrations,memory-application,thread}.test.ts`; `memory-application` acepta ahora el consentimiento de IA y sus tres fallas viejas quedaron resueltas.
- Riesgo: **medio**; el punto de contacto es `catalog()` en `discovered-connections.ts`.

### Deployment y raíz
- `deployment/self-host/.env.example` (+5: feedback, traces y email de onboarding apagados), `NOTICE` (crédito Linkoo, Apache-2.0), `index.html`. Riesgo: **bajo**.

## Cambios propios del 2026-12-05/06 (es-MX, kit de actualización, iOS, teclado)
Posteriores a la medición de arriba (que no los incluye). Detalle en [[Interfaz en español (es-MX)]] y [[App iOS nativa]].

**Archivos nuevos (propios de Linkoo; sin conflicto de merge, pero hay que conservarlos):**
- `src/shared/i18n.ts`, `src/shared/i18n-keys.ts`, `src/shared/locales/es-MX/*` (diccionario por área, `approvals.ts`, `server.ts`, `shared.ts`).
- `src/web/lib/rich-text.tsx`.
- `tests/i18n.test.ts`, `tests/linkoo-brand.test.ts`.
- `scripts/linkoo-upgrade.sh`, `scripts/linkoo-i18n-audit.ts`.
- `ios/` (carpeta completa: app nativa WKWebView).

**Archivos upstream tocados (riesgo de conflicto):**
- Ruta `/locale.js` en `src/server/index.ts` y la etiqueta `<script>` en `index.html`. Riesgo: bajo.
- `NOD_LOCALE` en los `.env.example`. Riesgo: bajo.
- **~200 archivos upstream en `src/web`, `src/server` y `src/shared` llevan envolturas `t()` / `tc()` / `tn()`.** Riesgo: **alto y recurrente**: habrá conflictos donde upstream edite esas líneas. Resolver con las reglas de `scripts/linkoo-upgrade.sh` (rerere activado) y correr `scripts/linkoo-i18n-audit.ts --since <ref>` para textos nuevos o sin envolver.
- Teclado: `src/web/hooks/use-keyboard-viewport.ts` y `src/web/linking.css` (más `ios/Linkoo/WebController.swift`, propio). Riesgo: medio-bajo.

## Push, ícono y preparación App Store (2026-12-06)
Ver [[Notificaciones push]] y [[Preparación App Store]].

**Archivos propios de Linkoo (riesgo: bajo, nuevos):**
- Push: `src/ports/push.ts`, `src/providers/apns/{token,push}.ts`, `src/server/push.ts`, `src/web/lib/native-push.ts`, `src/web/components/native-push-settings.tsx`, `ios/Linkoo/Push.swift`, `ios/Linkoo/Linkoo.entitlements`.
- Ícono: `ios/Linkoo/AppIcon.icon` (reemplaza `AppIcon.appiconset`).
- App Store: `src/server/content-reports.ts`, `src/web/components/report-response.tsx`, `src/web/components/ai-consent.tsx`, `src/server/delete-data.ts`, `src/web/components/delete-data-dialog.tsx`, `docs/legal/aviso-de-privacidad-linkoo.md`, `docs/legal/terminos-linkoo.md`.

**Ediciones chicas a archivos upstream (riesgo de conflicto):**
- `src/server/composition.ts`: registros de push, reportes y borrado (medio; archivo caliente).
- `src/server/app.ts`: gancho de consentimiento de IA (medio-alto; archivo caliente).
- `src/server/account-store.ts`: columna `ai_consent_at` (bajo).
- `src/web/components/message.tsx`: opción "Reportar respuesta" en el menú (medio; caliente).
- `src/web/components/account-settings.tsx`: ajustes de push, consentimiento y borrado (bajo-medio).
- `src/web/components/n8n-canvas.tsx`: etiqueta "Abrir flujo de trabajo" (bajo).
- `src/web/components/app-discovery-dialog.tsx`: URL de ejemplo neutra (bajo).
- `src/web/components/browser-notifications.tsx`: rama nativa (bajo).
- `src/web/app.tsx`: suscripción a `nod:focus-message` (medio; caliente).
- Onboarding: paso de notificaciones (bajo-medio).
- `src/shared/brand.ts` (propio) con los enlaces legales; `ios/Info.plist` (`ITSAppUsesNonExemptEncryption`); `src/web/linking.css` (texto no seleccionable).

## Archivos calientes

Conteo real: `git log --oneline nod-v0.10.2..nod-v0.10.8 -- <archivo>` (único rango disponible, 6 tags; 108 commits upstream totales).

| Archivo | Commits upstream | Cambio nuestro |
|---|---|---|
| `src/runtime/prompt.ts` | 17 | identidad Linkoo |
| `src/web/pages/chat.tsx` | 21 | header/mascota (+24/-6) |
| `src/runtime/tools.ts` | 12 | renombre (+12/-11) |
| `src/server/composition.ts` | 11 | renombre (+6/-6) |
| `src/runtime/index.ts` | 11 | renombre |
| `src/web/components/message.tsx` | 10 | renombre |
| `src/server/app.ts` | 7 | enlaces/marca |
| `src/web/app.tsx` | 6 | wordmark/títulos (+15/-5) |
| `desktop/package.json` | 6 | productName, updates |
| `src/server/integrations.ts` | 4 | renombre |
| `desktop/main/main.mjs` | 4 | renombre (+88/-88) |
| `src/web/styles.css` | 3 | fuentes/tokens |
| `src/server/analytics.ts` | 3 | apagado por defecto |
| `src/web/components/sidebar.tsx` | 3 | íconos/wordmark |

> [!question] Inferencia
> Con solo 6 tags no se puede medir frecuencia por release a largo plazo; el orden de riesgo asume que las tendencias de 0.10.2 a 0.10.8 se mantienen. Los grupos "medio/bajo" de docs y tests son estimaciones por tipo de cambio, no mediciones.
