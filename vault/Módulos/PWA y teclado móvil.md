---
tipo: modulo
estado: liberado
actualizado: 2026-12-06
tags: [linkoo, pwa, movil, teclado, ui]
---

# PWA y teclado móvil

Comportamiento nativo del teclado en la PWA instalada en iPhone (liberado 2026-12-05, `main` en `c667cc32`; probado por el dueño en iPhone: "funciona perfecto"). Contexto: [[Marca e interfaz]], [[Mapa de cambios vs upstream]].

## Commits
- `a42303c4`: contrato del hook `use-keyboard-viewport`.
- `e069e07f`: layout (shell fijo al viewport visual, compositor pegado al teclado).
- `ef6a660d`: comportamiento (Enviar, cierre del teclado, salto al último mensaje).
- `c667cc32`: guarda contra pinch-zoom.

## Qué hace
- **Tecla Return = "Enviar"** (`enterkeyhint="send"`) y envía en táctil. Shift+Return inserta salto de línea (teclado externo). Con el teclado en pantalla de iPhone no hay salto de línea: Return siempre envía. Se conservan las guardas de IME (`keyCode 229` para Safari).
- **El teclado se cierra al enviar** en táctil; en escritorio el foco se mantiene.
- **Compositor pegado sobre el teclado**: `src/web/hooks/use-keyboard-viewport.ts` lee `visualViewport` y fija `--app-height`, `--app-top`, `--keyboard-inset` y `html[data-keyboard=open]`. El shell de la app pasa a `position: fixed` sobre el viewport visual y se ignora el pinch-zoom. CSS en `src/web/linking.css`.
- **Sin zoom al enfocar**: inputs a 16 px solo en táctil (sin `maximum-scale`, para no romper accesibilidad).
- **Cerrar el teclado** arrastrando el chat más de 10 px o tocando espacio vacío; nunca al hacer scroll ni en `touchstart`. Helpers en `src/web/lib/keyboard-behavior.ts`.
- **Salto al último mensaje** al abrir el teclado: reutiliza la lógica de "Back to latest" (`jumpToLatest` en `src/web/pages/chat.tsx`).
- `index.html`: `viewport-fit=cover`, `interactive-widget=resizes-content`, `apple-mobile-web-app-capable`, barra de estado `default`; paddings con safe-area.
- Efecto colateral: el dueño tuvo que volver a agregar el ícono a la pantalla de inicio.

## Actualización 2026-12-06
El teclado se suavizó más (app iOS y PWA): la app nativa envía altura y duración exactas, `top` ya no se anima y hay una sola fuente de área segura. Los hápticos y la sincronía exacta ya existen en la app nativa. Detalle en [[App iOS nativa]].

## Límites de una web app
Solo con envoltorio nativo: hápticos, cerrar el teclado arrastrando de forma interactiva y sincronía exacta con la animación del teclado. Ver "App móvil propia por cliente" en [[Pendientes]].
