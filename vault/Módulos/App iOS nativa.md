---
tipo: modulo
estado: liberado
actualizado: 2026-12-06
tags: [linkoo, ios, movil, teclado]
---

# App iOS nativa

Envoltura WKWebView en `ios/` (liberada 2026-12-05/06 en `main`, head `8cfa48bd`). Probada en el iPhone del dueño con cuenta Apple Developer de pago. Sustituye en lo móvil a la PWA descrita en [[PWA y teclado móvil]].

## Qué es
- Bundle `mx.linking.linkoo`; user agent `LinkooApp/1`.
- Pantalla de error en español. `ios/Linkoo/WebController.swift` es el controlador principal.
- **Vibraciones**: puente para enviar, interruptores, aprobaciones, errores y llamada. Causa raíz de las vibraciones mudas: la sesión de audio `playAndRecord` las silenciaba; se resolvió con `setAllowHapticsAndSystemSoundsDuringRecording`.

## Teclado suave (app y PWA)
Medido en iPhone con trazas. Causas del salto: iOS desplazaba la vista ~350-415 px y la regresaba; la app animaba `top` (rebote); al cerrar animaba a 860 y saltaba a 894; doble margen de área segura (`workspace-frame` + `chat-bottom`) que iOS quita con teclado y devuelve al final, por lo que el cuadro de texto llegaba al borde y rebotaba 52 px.

Solución:
- La app nativa envía la altura y duración exactas del teclado (`window.linkooKeyboard`) al empezar; la página anima solo la altura con esa duración.
- `top` ya no se anima; la vista nativa bloquea el desplazamiento mientras hay teclado; el cierre aterriza en la posición de reposo.
- Una sola fuente de área segura en móvil; el teclado se cierra al arrastrar (`onDrag`).
- Archivos: `src/web/hooks/use-keyboard-viewport.ts`, `src/web/linking.css`, `ios/Linkoo/WebController.swift`. El dueño lo validó: "quedó perfecto".

## Pantalla "Conecta tu Linkoo"
- Primer arranque: se escribe la dirección del servidor; se normaliza a https y se valida pidiendo `/locale.js` (8 s).
- Errores en español: sin conexión/Tailscale, no es Linkoo, dirección inválida.
- Se guarda en el teléfono. Botón "Cambiar servidor" en la pantalla de error y mensaje del puente `{type:'server', action:'change'}`.
- `LINKOO_SERVER_URL` de compilación queda solo como prellenado.
- Diseño: campo con borde, esquinas rectas, botón tinta. Validado por el dueño.
- Para clientes, la dirección es la de Tailscale del VPS (ver [[Despliegue en VPS]]).

## Pendiente
Distribución y firma (TestFlight / App Store), Live Activities y QR: ver [[Pendientes]].
