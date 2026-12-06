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
