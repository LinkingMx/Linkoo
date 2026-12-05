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
- Capas CSS `src/web/linking*.css`, importadas al final de `src/web/main.tsx` en este orden: `linking-type.css` (fuentes Archivo / Instrument Serif y títulos), `linking-motion.css`, `linking-shell.css` (shell y bienvenida), `linking-onboarding.css` (login, onboarding, arranque, conexión), `linking-mascot.css` (header con mascota), y por último `linking.css` (override global: sin esquinas redondeadas, sombras pixel).
- Van después de todo el CSS upstream para ganar cascada sin tocarlo; `linking.css` al final por ser el override más general.
- Fuentes en `public/fonts/` (licencias OFL incluidas); `@font-face` en `src/web/styles.css` y `linking-type.css`.
- Robot: `RobotPixels` y `useRobotEyes` en `src/web/components/brand.tsx` (los ojos siguen el cursor y se desactivan con `prefers-reduced-motion`); también dentro de `NodGlyph` (`src/web/components/motion.tsx`).
- Íconos de navegación pixel, títulos por página, PWA (`public/site.webmanifest`, `icon-192/512`, `icon-maskable-512`, `apple-touch-icon`): `90b1760`.
- Tipografía de títulos (eyebrow, tagline serif, h1 display): `088eccd`. Robot vivo, textura y movimiento: `7bc8fdf`. Andamiaje de capas: `8e7eefd`.
- Wordmark en barra móvil, bienvenida "Ask. Link. Done." (`src/web/pages/chat.tsx`, `src/web/components/startup.tsx`): `5596c73`.
- Login, onboarding, arranque y páginas de conexión: `82108ca`; correcciones de revisión: `90d32e8`.
- Mascota del chat: ver [[Avatar y header del chat]].
- Commits base: `a8c869e`, `0a3cc4e` (sombra pixel en burbujas enviadas), `a298dab` (renombre), `d12eaf9` (parte UI: corta enlaces y datos hacia n8n, ver [[Privacidad, telemetría y soporte]]), `51f6bfc`.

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
