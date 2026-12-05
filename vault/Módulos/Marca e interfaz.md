---
tipo: modulo
estado: liberado
actualizado: 2026-12-05
tags: [linkoo, marca, ui, css]
---

# Marca e interfaz

Rebranding de Nod a Linkoo con el sistema "Arcade Paper" de Linking. Contexto: [[Linkoo]], [[Estrategia de fork y actualizaciones]], [[Mapa de cambios vs upstream]].

Fuente de marca: `/Users/armingkings/ClaudeCodeDirectories/Websites/Linking Mobbin Hex/hex-clone/DESIGN.md`.

## Principios (Arcade Paper)
- Paleta rosa / berenjena: fondo `#faf3f3`, tinta `#31263b`, acento `#c46f73`, oscuro `#14141c`.
- Formas cuadradas, sin radio (`border-radius: 0`).
- Sombras duras tipo pixel (`--pixel-drop`), sin blur.
- Movimiento con `steps()` (a saltos, como sprites).
- Etiquetas en IBM Plex Mono con corchetes `┤ ├`.
- Tipografía: Syne (wordmark/display), Hanken Grotesk (cuerpo), IBM Plex Mono (etiquetas).
- Textura de papel con rejilla; robot pixel como mascota.

## Implementación
- Tokens: `src/web/theme.css`, conservando los nombres de token del upstream (solo cambian valores).
- Capas CSS `src/web/linking*.css`, importadas al final de `src/web/main.tsx` en este orden: `linking-type.css` (fuentes Archivo / Instrument Serif y títulos), `linking-motion.css`, `linking-shell.css` (shell y bienvenida), `linking-onboarding.css` (login, onboarding, arranque, conexión), `linking-mascot.css` (header con mascota), `linking-artifact.css` (visor de archivos, ver abajo), y por último `linking.css` (override global: sin esquinas redondeadas, sombras pixel).
- Van después de todo el CSS upstream para ganar cascada sin tocarlo; `linking.css` al final por ser el override más general.
- Fuentes en `public/fonts/` (licencias OFL incluidas); `@font-face` en `src/web/styles.css` y `linking-type.css`.
- Robot: `RobotPixels` y `useRobotEyes` en `src/web/components/brand.tsx` (los ojos siguen el cursor y se desactivan con `prefers-reduced-motion`); también dentro de `NodGlyph` (`src/web/components/motion.tsx`).
- Íconos de navegación pixel, títulos por página, PWA (`public/site.webmanifest`, `icon-192/512`, `icon-maskable-512`, `apple-touch-icon`): `90b1760`.
- Tipografía de títulos (eyebrow, tagline serif, h1 display): `088eccd`. Robot vivo, textura y movimiento: `7bc8fdf`. Andamiaje de capas: `8e7eefd`.
- Wordmark en barra móvil, bienvenida "Ask. Link. Done." (`src/web/pages/chat.tsx`, `src/web/components/startup.tsx`): `5596c73`.
- Login, onboarding, arranque y páginas de conexión: `82108ca`; correcciones de revisión: `90d32e8`.
- Mascota del chat: ver [[Avatar y header del chat]].
- Ícono del robot pixel en modo oscuro (`f2cfd737`): debe respetar el brand book (contorno blanco, pantalla oscura, ojos y rayos rosas). `RobotPixels` (`src/web/components/brand.tsx`) rellena la cara con `var(--brand-screen, currentColor)`; `src/web/theme.css` define `--brand-screen` (`var(--ink)` en claro, `var(--black)` #14141c en oscuro). Mismo criterio en `public/favicon.svg` (pantalla oscura bajo `prefers-color-scheme: dark`), `public/connection-loading.html` y `public/connected.html` (`.bot-screen`); `NodGlyph` lo hereda. Los íconos raster se revisaron el 2026-12-05: ver "Íconos de app".

> Teclado y layout móvil de la PWA: ver [[PWA y teclado móvil]].

## Íconos de app
Revisados el 2026-12-05 contra el brand book (tinta `#31263b` en marco y visor, Rose `#f5c0c0` en ojos, Ray `#e89c9e` en rayos, fondo papel, robot pixel 16x16). Todos cumplen con la variante **clara**; no hubo cambios. Colores muestreados, idénticos a los tokens:
- `public/icon-192.png`, `icon-512.png` y `apple-touch-icon.png`: papel `#faf3f3` + tinta + `#f5c0c0` + `#e89c9e`.
- `public/icon-maskable-512.png`: mismos colores con el robot más pequeño (zona segura para máscaras).
- `public/favicon.ico`: fondo transparente y robot en tinta; solo respaldo, porque `index.html` enlaza primero `favicon.svg`, que cambia a la variante oscura con `prefers-color-scheme: dark`.
- `public/site.webmanifest`: `background_color` y `theme_color` `#faf3f3`.
- Abierto (decisión del dueño): los PNG de pantalla de inicio no siguen el tema; se podría crear una variante oscura (contorno blanco, pantalla oscura, como la referencia de marca). Ver [[Pendientes]].

## Visor de archivos con marca (`425c8098`, `326b892d`)
- Capa nueva `src/web/linking-artifact.css` (importada en `main.tsx` antes de `linking.css`) que viste la vista previa Markdown `.artifact-prose`: títulos en Archivo (`--font-display`, como los títulos de página), cuerpo Hanken Grotesk, código IBM Plex Mono, fondo de papel cuadriculado, viñetas, links y citas en rosa, tablas cuadradas. Basada en tokens; modo oscuro verificado en vivo el 2026-12-05 (Docker, `data-theme="dark"`, ~556 px): buen contraste, títulos Archivo, tablas con borde legibles, código oscuro con Plex Mono y resaltado, reglas `hr` rosas. Sin revisar: `documentFrame` de docx (por diseño queda como hoja clara).
- `documentFrame` en `src/web/components/attachment-frame.tsx` (documentos convertidos como docx, en iframe con sandbox) usa la paleta y fuentes Linking. Como la CSP del iframe solo permite `font-src data:`, `brandFontCss()` descarga `/fonts/*.woff2` (Archivo, Hanken, Plex) y las incrusta como data URI (~85 KB, en caché; si falla, fuentes del sistema). Sandbox y CSP no cambian.
- El HTML escrito por el agente conserva su propio CSS.
- Verificado en vivo: la vista previa Markdown ya muestra la marca (el dueño la veía genérica y blanca).

## Estilo de la casa para páginas del agente
`src/runtime/skills/artifacts/SKILL.md` tiene el bloque "Linkoo house style": paleta, Archivo / Hanken / Plex con fuentes de respaldo, esquinas cuadradas y sombras duras. Es el valor por defecto salvo que el usuario pida otra cosa. Sin CDN: la CSP del visor bloquea fuentes externas, así que las páginas muestran las fuentes de respaldo a menos que se incrusten.
- Commits base: `a8c869e`, `0a3cc4e` (sombra pixel en burbujas enviadas), `a298dab` (renombre), `d12eaf9` (parte UI: corta enlaces y datos hacia n8n, ver [[Privacidad, telemetría y soporte]]), `51f6bfc`.

## Respuestas suaves (`b1b9c52d`)
Liberado el 2026-12-05; el dueño lo aprobó tras probarlo en el VPS.
- Problema: las respuestas "saltaban" al aparecer. Causa principal: el runtime (`src/runtime/index.ts`, ~1650) envía el texto del modelo a la UI solo al final de cada oración, así que la burbuja crecía una oración a la vez y el anclaje al final (`updateAway` en `src/web/pages/chat.tsx` fija `scrollTop=scrollHeight` al redimensionar) daba un salto. Además, los mensajes nuevos del usuario no tenían transición de entrada (los del asistente ya usaban `.message-arriving` en `src/web/pages/chat.css`). Descartado: no hay remontaje cuando el stream pasa a ser el mensaje guardado (misma key de React).
- Arreglo (solo web, runtime sin tocar): dosificador en el cliente, `src/web/hooks/use-paced-text.ts` con helpers puros en `src/web/lib/smooth-replies.ts`. Ritmo = texto pendiente / 0,9 s mientras llega el stream y / 0,35 s al terminar, mínimo 40 caracteres/s; corta en límites de palabra y publica trozos como máximo cada 45 ms. Solo aplica a mensajes que llegan en streaming en este montaje: el historial y la paginación muestran el texto completo. Con `prefers-reduced-motion` la aparición es instantánea.
- `MessageBubble` (`src/web/components/message.tsx`) usa el texto dosificado. Los mensajes nuevos del usuario reciben el fundido con subida de `.message-arriving` mediante una línea base por hilo en `src/web/pages/chat.tsx`.
- Tests: `tests/smooth-replies.test.ts`.
- Decisión: ver [[Decisiones]] (suavizar en el cliente, no cambiar el buffer por oraciones del runtime). Pendientes menores en [[Pendientes]].

## Reglas de nombre
- El asistente se llama **Linkoo** en `src/` y `tests/`.
- Se conservan: `NodGlyph`, claves `nod.*`, variables `NOD_*`, header `X-Nod-Bridge`, comentarios, "Nod team" (reportes a n8n) y el crédito visible "by Nod".
- `nod/NOTICE` y `LICENSE` (Apache-2.0) se mantienen; no borrar atribución a n8n.

## Idioma de la UI
Inglés por ahora. Traducción al español: pendiente en [[Pendientes]].

## Regla de trabajo
Preferir tokens y capas `linking*.css` antes que editar el CSS del upstream: menos conflictos al fusionar nuevas versiones.

> [!question] Inferencia
> Los archivos `linking-motion.css` y `linking-shell.css` tienen cabecera "owner: see plan" heredada de la fase de andamiaje; el motivo exacto del orden entre capas se deduce de la cascada, no de un documento.
