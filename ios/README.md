# Linkoo para iOS

App nativa que envuelve la web de Linkoo en un `WKWebView` (sesión persistente, micrófono, hápticos, descargas con hoja de compartir). Todo lo específico de un cliente es configuración.

## Configurar

```sh
cp ios/Config/Client.example.xcconfig ios/Config/Client.xcconfig
```

Edita `ios/Config/Client.xcconfig` (ignorado por git):

```
LINKOO_APP_NAME = Linkoo
LINKOO_BUNDLE_ID = mx.linking.linkoo
LINKOO_SERVER_URL = https:/$()/tu-servidor.ejemplo
DEVELOPMENT_TEAM = TU_TEAM_ID
```

En un `.xcconfig` el `//` inicia un comentario, por eso la URL se escribe `https:/$()/host`. Si el archivo no existe, el proyecto compila con los valores de `Client.example.xcconfig`.

`LINKOO_SERVER_URL` es opcional: solo sirve para precargar la dirección en la pantalla "Conecta tu Linkoo" durante desarrollo. Si está vacío o es `example.invalid`, el campo empieza vacío.

## Conectar el servidor

Un mismo build sirve para todos los clientes. En el primer arranque, sin servidor guardado, la app muestra "Conecta tu Linkoo": el usuario escribe la dirección (por ejemplo `https://nombre.tailXXXX.ts.net`) y pulsa Conectar.

- La dirección se normaliza: se recorta, se agrega `https://` si falta y se descartan ruta y parámetros. `http://` se rechaza, salvo `localhost`, `127.0.0.1` y `*.local` en builds Debug.
- Antes de guardar, la app hace `GET <origen>/locale.js` (8 s) y exige estado 200 y el texto `documentElement.lang`. Errores en español: sin conexión o Tailscale apagado, no es un servidor Linkoo, dirección inválida.
- La dirección se guarda en `UserDefaults` (`linkoo.serverURL`) y es la que validan el puente y la navegación.
- Para cambiarla: botón "Cambiar servidor" en la pantalla de error de conexión, o el mensaje `window.webkit.messageHandlers.linkoo.postMessage({ type: 'server', action: 'change' })`, que borra la dirección y vuelve a la pantalla de conexión. Las cookies se conservan por origen.

HTTP en claro solo se permite hacia `localhost` y redes locales (App Transport Security). Para un servidor remoto usa HTTPS.

## Abrir y firmar

1. `open ios/Linkoo.xcodeproj`.
2. Target Linkoo, Signing & Capabilities: elige tu Apple ID como Team (con cuenta gratuita las instalaciones duran 7 días y no hay push). Usa un bundle id propio si el anterior ya está tomado.
3. Conecta el iPhone (modo desarrollador activo), selecciónalo como destino y pulsa Run.

Desde línea de comandos:

```sh
xcodebuild -project ios/Linkoo.xcodeproj -scheme Linkoo -destination 'generic/platform=iOS Simulator' build
```

En builds Debug se puede precargar otra URL con la variable de entorno `LINKOO_SERVER_URL` (en el simulador: `SIMCTL_CHILD_LINKOO_SERVER_URL=... xcrun simctl launch ...`).

## Red

Si el servidor solo es accesible dentro de una tailnet, el iPhone necesita Tailscale activo. Si no, la app muestra "No se puede conectar con Linkoo" con un botón para reintentar.

## Contrato con la web

- El user agent incluye `LinkooApp/1`.
- Mensajes al puente: `window.webkit.messageHandlers.linkoo.postMessage({ type: 'haptic', style })` con `style` en `light | medium | heavy | soft | rigid | selection | success | warning | error`. Solo se aceptan del frame principal del servidor guardado. También `{ type: 'server', action: 'change' }` para volver a la pantalla de conexión.

## Notificaciones push

La app registra el dispositivo en APNs y entrega el token a la web por el puente; el servidor de cada cliente envía las notificaciones directamente a APNs.

- Mensajes al puente: `{ type: 'push', action: 'enable' }` pide el permiso y registra el dispositivo; `{ type: 'push', action: 'status' }` lee el permiso y, si está concedido, renueva el token. La respuesta llega con `window.linkooPush({ permission, token?, environment })`.
- `environment` es `sandbox` en builds Debug y `production` en Release. Debe coincidir con el entitlement `aps-environment`, que se fija por configuración con `APS_ENVIRONMENT` en el proyecto (`development` en Debug, `production` en Release) y se aplica desde `Linkoo.entitlements`.
- Al tocar una notificación, la app llama a `window.linkooOpenNotification({ threadId, messageId })`; si la página aún no carga, espera (hasta 10 s) a que la función exista. Con la app activa no se muestran banners, y el badge se limpia al activarse.
- Antes de "Cambiar servidor", la app llama a `window.linkooPushForget()` y espera hasta 2 s para que la web dé de baja el dispositivo en el servidor anterior.

### Configuración en Apple Developer

1. Requiere cuenta de pago (la gratuita no tiene push). El App ID del bundle id debe tener la capacidad Push Notifications; con firma automática y `-allowProvisioningUpdates` Xcode la agrega.
2. Certificates, Identifiers & Profiles, Keys: crea una clave con APNs habilitado y descarga el `.p8` (solo se descarga una vez). Anota el Key ID y tu Team ID.
3. En el servidor del cliente define en su `.env`: `NOD_APNS_KEY_FILE` (ruta del `.p8` dentro del contenedor) o `NOD_APNS_KEY` (texto PEM), `NOD_APNS_KEY_ID`, `NOD_APNS_TEAM_ID` y `NOD_APNS_TOPIC` (por defecto `mx.linking.linkoo`; debe ser el bundle id).
4. Los builds desde Xcode usan el entorno sandbox y los de TestFlight o App Store, production; el servidor usa el `environment` que reporta cada dispositivo.

No subas el `.p8` ni los valores de `.env` al repositorio.

## Compartir con Linkoo (App Group y llavero compartido)

La extensión "Compartir con Linkoo" (target `LinkooShare`) envía archivos, fotos o texto desde la hoja de compartir al servidor. Comparte con la app:

- La dirección del servidor, en `UserDefaults` del App Group `LINKOO_APP_GROUP` (por defecto `group.$(LINKOO_BUNDLE_ID)`). La app migra la clave anterior de `UserDefaults.standard` la primera vez.
- La cookie de acceso `nod-access-*`, en el llavero compartido (grupo `$(AppIdentifierPrefix)$(LINKOO_BUNDLE_ID).shared`). La app la copia de la web tras cargar y la borra al cambiar de servidor o si la sesión desaparece.

Ambos targets declaran `com.apple.security.application-groups` y `keychain-access-groups` en sus entitlements, y las claves `LinkooAppGroup` y `LinkooKeychainGroup` en su `Info.plist`. Con firma automática y `-allowProvisioningUpdates`, Xcode registra el App Group y el grupo de llavero en tu cuenta. Si la sesión caduca, vuelve a abrir Linkoo para renovar la credencial.

## Llamada nativa (CallKit)

La llamada de voz en vivo corre en la app, no en el `WKWebView`, para que siga funcionando con la app en segundo plano y con el teléfono bloqueado (iOS suspende el micrófono y el audio del webview).

- La app inyecta `window.linkooNativeCall = 1` al inicio del documento (solo frame principal). Con esa bandera la web envía `{ type: 'call', action: 'start' | 'stop' | 'mute' }` por el puente `linkoo` y recibe el estado en `window.linkooCall({ phase })` con `connecting`, `session`, `connected`, `muted`, `ended` y `failed`.
- `NativeCall` (`Linkoo/NativeCall.swift`) abre la llamada con CallKit (`CXProvider` y `CXCallController`), crea la conexión WebRTC (paquete Swift `stasel/WebRTC`, solo en el target de la app) con una pista de micrófono y el canal de datos `oai-events`, y hace `POST /api/voice/live/start` y `/stop` con la dirección del servidor y la cookie del llavero compartido, igual que la extensión de compartir. Los eventos y transcripciones siguen llegando a la web por SSE con el `sessionId`.
- El audio usa `RTCAudioSession` en modo manual: se activa solo cuando CallKit activa la sesión de audio. `UIBackgroundModes` incluye `audio`. Silenciar y colgar funcionan también desde la pantalla de bloqueo y la interfaz de CallKit.
CallKit requiere los modos en segundo plano `audio` y `voip` en Info.plist.
- Si la web no está lista o está suspendida, la app guarda el último estado y lo reenvía al recibir `ready` y al volver a primer plano.
- Si la conexión falla, o queda desconectada más de 8 s, la llamada termina con `failed` y un mensaje en español.

App Store: las apps que usan CallKit no pueden distribuirse en China continental. En App Store Connect, en Disponibilidad, excluye ese territorio.
