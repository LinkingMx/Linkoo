---
tipo: modulo
estado: liberado
actualizado: 2026-12-06
tags: [linkoo, ios, movil, teclado]
---

# App iOS nativa

Envoltura WKWebView en `ios/` (liberada 2026-12-05/06 en `main`; `feat/ios-share` pasó a `main` el 2026-12-06, commit `8a11e5dc`, con splash, compartir, widget, recuperación automática y llamada nativa). Probada en el iPhone del dueño con cuenta Apple Developer de pago. Sustituye en lo móvil a la PWA descrita en [[PWA y teclado móvil]].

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
Commit `346693ed`. Estado: en `main` (vía `feat/ios-share`, `8a11e5dc`), desplegado en el VPS del dueño.

## Compartir con Linkoo (2026-12-06)
Extensión de compartir con envío directo (target `LinkooShare`). App Group `group.<bundle>` y credencial en Keychain compartido, sincronizada desde la cookie de acceso de la web. La hoja SwiftUI sigue el estilo Linking: "VAS A ENVIAR", "¿QUÉ HAGO CON ESTO?", sugerencias en chips que se envuelven, botón inferior "Enviar a Linkoo" y "Te avisaremos cuando Linkoo termine". Sube por `/api/uploads` y `/api/messages`; al terminar llega el push "Linkoo te respondió". Commits `3f30b85f`, `c2a7e59c`, `44593ebe`. **Validado por el dueño** en el iPhone (envío y push).

## Widget "Pregúntale a Linkoo" (2026-12-06)
Widget de pantalla de inicio (pequeño, mediano) y de pantalla de bloqueo, inspirado en el de ChatGPT. Enlaces profundos `linkoo://ask|camera|photos|voice|call`; la cámara y el selector de fotos nativos adjuntan al compositor; puente web `window.linkooAction` / `window.linkooAttach`. Commits `29e24103`, `18bb95de`. **VALIDADO por el dueño en el iPhone (2026-12-06), todas las acciones.**

## Recuperación automática de conexión (2026-12-06)
Sin pull-to-refresh (ver [[Decisiones]]). Al volver a primer plano tras más de 5 s oculta y en el evento `online` se reconecta y se vuelven a pedir los datos; tras 5 s sin conexión aparece el banner "Sin conexión · Reintentar"; si el proceso de contenido del WKWebView muere, se recarga. Commit `7f4767b6`. **VALIDADA por el dueño en el iPhone (2026-12-06).**

## Llamada de voz nativa (2026-12-06)
CallKit + Google WebRTC (paquete SPM `stasel/WebRTC` 158.0.0) + audio en segundo plano. La app nativa posee el audio; la web conserva la interfaz de llamada y las transcripciones mediante el puente `window.linkooCall`. Funciona con la pantalla bloqueada. Error encontrado y corregido: CallKit rechazaba las solicitudes (`CXErrorCodeRequestTransactionError`, sin permiso) hasta que `UIBackgroundModes` incluyó `voip` junto a `audio`. Commits `af31c8a3`, `7c5733b4`, `97aace36`, `62d79847` (detalle de error solo en debug), `3d729ae3`. **Validado por el dueño**: la llamada funciona. El tamaño de la app pasó de ~5 MB a ~18 MB (Debug). Nota App Store: por CallKit se excluye China continental. Ver [[Voz en vivo]].

## Responder desde la notificación (2026-12-06)
Acción de texto "Responder" (`UNTextInputNotificationAction`, `.authenticationRequired`) en las notificaciones con categoría `LINKOO_REPLY`. Envía en segundo plano `POST /api/messages` con `{text, threadId, clientMessageId}` usando la credencial del `SharedStore`. Si falla, muestra una notificación local: "No se pudo enviar tu respuesta. Abre Linkoo para reintentar.". Commit `68dac897`, en `main`, desplegado y **validado por el dueño en el iPhone**. Las aprobaciones nunca son accionables desde la notificación. Ver [[Notificaciones push]].

## Ajustes nativos (2026-12-06)
Pantalla SwiftUI "Ajustes" en hoja con botón "Listo"; al cerrarse llama a `window.linkooRefresh`. Se abre desde Ajustes web → fila "Ajustes de la app" (solo en la app nativa) o con `linkoo://settings`. Commit `e7b2286f`, en `main` (`b975d88b`), desplegado y **validado por el dueño en el iPhone**.
- **Servidor**: host, estado Conectado / Sin conexión y "Cambiar servidor" con confirmación.
- **Notificaciones**: estado del permiso de iOS y "Abrir Ajustes de iOS"; interruptor del dispositivo (reutiliza el flujo push web vía `window.linkooPushSet` / `linkooPushState`), vista previa, horas de silencio (`/api/preferences`) y notificación de prueba.
- **Privacidad**: consentimiento de IA con confirmación, datos de uso, enlaces de privacidad y términos, "Eliminar mis datos" (exige escribir ELIMINAR; luego borra la credencial del `SharedStore` y recarga).
- **Acerca de**: versión, "Linkoo by Nod", soporte y licencias (Apache-2.0, WebRTC BSD, OFL).
- Archivos: `ios/Linkoo/SettingsAPI.swift`, `SettingsModel.swift`, `SettingsView.swift` (más `WebController`, `ContentView`, `Push`, `AppConfig`); web `account-settings.tsx`, `app.tsx`, `native-push.ts`.
- Límite conocido: no hay interruptores por tipo de evento porque el servidor no guarda ninguno (solo vista previa del dispositivo y horas de silencio); ver [[Pendientes]] (en pausa por decisión del dueño).

## Pendiente
Envío a TestFlight / App Store y QR: ver [[Pendientes]]. Atajo de Siri, STUN/TURN, error completo en la llamada e interruptores por evento quedan en pausa (ver [[Pendientes]], "Más adelante / en pausa"). Live Activities / isla dinámica descartadas por el dueño (2026-12-06); el push cubre el aviso (ver [[Decisiones]]).
