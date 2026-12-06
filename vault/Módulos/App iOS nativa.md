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

## Notificaciones push (liberado 2026-12-06)
Push nativo por APNs. Detalle en [[Notificaciones push]]. Lado iOS: `ios/Linkoo/Push.swift`, `ios/Linkoo/Linkoo.entitlements` (`aps-environment` por configuración). Los avisos no aparecen como banner con la app en primer plano, la insignia se limpia al abrir y "Cambiar servidor" da de baja el dispositivo antes de cambiar. Verificado de punta a punta en el iPhone del dueño (sandbox).

## Ícono de app (liberado 2026-12-06)
- `ios/Linkoo/AppIcon.icon`: documento de Icon Composer por capas, construido a partir de `RobotPixels` (grupos: rayos, ojos, cuerpo del robot con pantalla). Reemplaza al `AppIcon.appiconset`, ya borrado.
- Claro: fondo crema. Oscuro: fondo noche con el robot crema. Las variantes clara-tintada y "clear" las genera iOS (Liquid Glass).
- Se verificó renderizando con `ictool`.

## Preparación para App Store
Auditoría contra las App Review Guidelines (actualizadas el 2026-10-16) y correcciones ya liberadas: reporte de respuestas, consentimiento de datos de IA, "Eliminar mis datos", enlaces legales y limpieza. Detalle y pendientes en [[Preparación App Store]]. También: en iOS el texto del menú de pulsación larga de un mensaje ya no es seleccionable (`src/web/linking.css` y se limpia la selección al abrirlo).

## Pantalla de inicio (2026-12-06)
La app mantiene el `BrandMark` sobre el fondo de marca hasta que la web envía un mensaje `ready` por el puente (esqueleto de arranque desaparecido y DOM quieto 350 ms, tope de 5 s; `src/web/lib/native-ready.ts`, llamado desde `src/web/main.tsx`; `postNative` en `src/web/lib/native-app.ts`). Entonces aparece con un fundido de 0.25 s. Respaldo nativo: 6 s después de `didFinish` (`ios/Linkoo/WebController.swift`). Corrige el salto del chat en el arranque en frío.
Estado: en la rama `feat/ios-splash`, desplegado en el VPS del dueño; falta su validación antes de pasar a `main`.

## Pendiente
Envío a TestFlight / App Store y QR: ver [[Pendientes]]. Live Activities / isla dinámica descartadas por el dueño (2026-12-06); el push cubre el aviso (ver [[Decisiones]]).
