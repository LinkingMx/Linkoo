---
tipo: modulo
estado: liberado
actualizado: 2026-12-24
tags: [linkoo, avatar, ui]
---

# Avatar y header del chat

Mascota de Linkoo en la cabecera del chat: avatar con estados vivos, pastilla de estado y un mini terminal (`linkoo.log`) con la actividad. Parte de [[Marca e interfaz]]; ver también [[Mapa de cambios vs upstream]] y [[Pruebas y checks]].

Commits: `34742e9` (avatar 3D con estados), `c4454e6` (header con log y animaciones), `f6fff6c` (nunca dejar el frame de parpadeo tras un cambio rápido), `41195c3` (columna de tags alineada), `f0ff3d88` (7 clips de IA: todos los moods animados, incluido `typing`). Después: `0ac9e025` (recorte de la pastilla), `d82f9615` (header móvil estilo Muse), `3f66f065` + `174cdb13` (se quita Report bug del header). `d5e35f8f` (fondos transparentes de la mascota, modo oscuro). Pendientes: [[Pendientes]].

## Robot fijo de fábrica (2026-12-24)

> [!info] Estado
> Hecho y medido en laboratorio (Chromium, 390 px). Sin desplegar y sin probar en un iPhone real.

- De fábrica el robot es una **imagen quieta** (`public/mascot/*.webp`): sin clips, parpadeo, brincos, reloj ni destellos. Es la misma cara siempre; solo cambia al esperar respuesta, al fallar y sin conexión. Ajustes → General → **Robot animado** regresa todo lo descrito abajo.
- La preferencia vive en `src/web/lib/mascot-motion.ts` (`nod.mascot-motion`, `still` o `full`), se guarda por dispositivo y se refleja en `data-mascot-motion` del elemento raíz. El CSS de lo fijo está en un solo bloque al final de la capa: `:root:not([data-mascot-motion='full'])` en `linking-mascot.css`.
- La tarjeta del nombre tiene ancho fijo y la línea de estado alto fijo, una sola línea y texto cortado con «…». Cambiar la frase no mueve nada.
- La línea «Trabajando» del chat ocupa siempre su lugar, también en reposo, para que los mensajes no brinquen al empezar ni al terminar. Por eso quedan unos 28 px libres sobre el cuadro de texto.
- Con el robot fijo, «Recibí tu mensaje…» reemplaza la frase en la misma línea; con el animado sale en un segundo renglón, como antes.

## Origen y diseño elegido

- Inspirado **solo en la interacción** de Muse iOS (Mobbin): mascota centrada, nombre y pastilla de estado. El aspecto es propio de Linking.
- Se eligió la opción **A "cabina con terminal"** del canvas de diseño: https://claude.ai/artifact/BGfx8EjPa6qKkcTEo4MusW
- Ajustes pedidos tras elegir A: header pegado arriba y alineado con el logo del sidebar (24 px), búsqueda dentro de la misma barra (el botón Report bug se quitó después), "Linkoo by Nod" en una línea, hueco bajo la barra para que los mensajes no la tapen y columna de tags del terminal alineada.

## Anatomía

| Pieza | Archivo |
|---|---|
| Componente (`MascotHeader`, variantes `plate` y `bar`) | `src/web/components/mascot-header.tsx` |
| Estilos | `src/web/linking-mascot.css` |
| Estado derivado | `src/web/lib/avatar-state.ts` |
| Log de actividad | `src/web/lib/activity-log.ts` |
| Montaje chat | `src/web/pages/chat.tsx` (~L2700) |
| Montaje móvil | `src/web/components/sidebar.tsx` (~L317, solo en `/`) |

### Escritorio web (>= 641 px)
- `header.chat-report-action[data-mascot]` absoluto: `--mascot-bar-top: 24px`, `--mascot-bar-height: 128px`, ancho `min(100% - 48px, 1100px)`, centrado, borde 2 px y sombra dura 4 px.
- Dentro: avatar 88 px, bloque `mascot-id` (210 px: "Linkoo" 26 px + "by Nod" + pastilla), terminal flexible (min 280 px) y `mascot-actions` (solo búsqueda y demás acciones, **sin Report bug**) tras un divisor.
- La conversación se desplaza con `margin-top = top + height + 12px` y `padding-top: 16px`, así los mensajes no quedan bajo la barra.
- `.chat-page .thinking` queda oculto en escritorio (el estado ya se ve en la barra).

### Móvil (<= 640 px)
Estilo Muse (solo interacción) con el look Linking, en la ruta del chat (`d82f9615`):
- Avatar grande de **72 px** (60 px bajo 359 px), cuadros @2x, centrado, con marco y sombra dura.
- Tarjeta de nombre "Linkoo" + pastilla de estado **siempre visible**, solapando el avatar 8 px.
- `.mobile-top-bar:has(.mascot-mobile)` usa rejilla de 3 columnas: menú cuadrado de 44 px a la izquierda y acciones a la derecha; el link a inicio se oculta ahí.
- Otras rutas conservan la barra compacta; escritorio sin cambios.
- Verificado en vivo a ~556 px de ancho. Modo oscuro verificado en vivo el 2026-12-05: botones cuadrados y tarjeta de nombre con bordes de tinta clara y sombras duras violetas, píldora legible; único problema: el fondo lila horneado en los clips se ve como cuadro claro (ver [[Pendientes]]). Por revisar: 320 y 375 px con las 3 acciones (la tercera podría envolver) y orden de tabulación (acciones antes que menú en el DOM).
- La línea "Working" dentro del chat se **mantiene** en móvil (el ocultado es solo >= 641 px).

### App de escritorio (Electron)
- Si hay `toolbarActions` o `desktopSettingsAvailable()`, el mascot va en `.mascot-dock` (absoluto, `--mascot-dock-height: 200px`) y las acciones se portalizan a la toolbar. Escritorio está en pausa: [[Escritorio (en pausa)]].

## Modelo de estado (`avatar-state.ts`)

`AvatarMood`: `idle | thinking | working | typing | waiting | done | error | offline`.

### Recorte de la pastilla (`0ac9e025`)
`clampPillLabel()` con `PILL_MAX_CHARS = 22` en `src/web/lib/avatar-state.ts`: corta en límite de palabra y agrega "…". Se usa **solo en la pastilla**; el terminal (`linkoo.log`) conserva el texto completo. CSS de respaldo `.mascot-pill-text` (elipsis, con `span` interno para no recortar la antena de la pastilla). Motivo: textos largos de estado desbordaban la caja. Tests: 4 nuevos en `tests/avatar-state.test.ts` (20/20).

Entradas de `deriveAvatarState`: `connected`, `activity` (se ignora `background`), `turns`, `tasks`, `streaming`, `pendingApproval`.

Prioridad (mayor gana): offline 7 > error 6 > waiting 5 > working 4 > typing 3 > thinking 2 > done 1 > idle 0.

| Condición | Mood / status |
|---|---|
| sin conexión | offline "Offline" |
| turno más reciente `failed` y de hace <= 60 s | error "Something went wrong" |
| turno `waiting`, aprobación pendiente o tarea `needs_you` | waiting ("Needs your OK" si hay aprobación, si no "Waiting for you") |
| actividad `tool` | working (step, o "Using <site>", o tool, o "Working") |
| `streaming` | typing |
| actividad `queued`/`model` | thinking |

Tiempos (`useAvatarState`): subir de prioridad es inmediato; bajar espera un **hold de 1200 ms** desde el último cambio. Al pasar de busy (thinking/working/typing) a idle se muestra **done 1600 ms** y luego idle. Error se limpia a idle a los **6 s** (`ERROR_MS`) y solo es "fresco" 60 s.

| Mood | Frame estático | Animación (`anim/`) | Pastilla |
|---|---|---|---|
| idle | neutral | idle | Ready when you are |
| thinking | thinking | thinking | Thinking |
| working | working | working | status (step/sitio/tool) |
| typing | neutral | typing | Typing |
| waiting | listening | waiting | status; prefijo `▸ ` |
| done | happy | done | Done |
| error | error | error | Something went wrong; prefijo `! ` |
| offline | sleepy | offline | Offline |

Se precargan todos los frames; las animaciones se cargan bajo demanda (con precarga del siguiente mood probable: idle→thinking, thinking→working/typing, working→done). Frame `surprised` y `love` existen como assets sin mood asignado. Parpadeo: 80 ms en cambios, 120 ms en idle.

## Activity log (`linkoo.log`)

Máx. 8 líneas guardadas, 4 visibles; el reloj `HH:MM` es el de la última línea (`--:--` si no hay).

| Tag | Cuándo | Texto |
|---|---|---|
| `ok` | al montar / reconectar | Connected; `ok` Done al terminar |
| `··` | thinking, idle tras done/error/offline, montaje en idle | palabra de `idleWords` / "Ready when you are" |
| `→` | working | status |
| `✎` | typing | Writing the reply |
| `?` | waiting | status |
| `!!` | error u offline | Something went wrong / Offline |
| `in` | llega mensaje recibido durante un turno | Got your message. I’ll read it after this step. |

- **Idle words:** `idleWords` se importa de `src/web/components/live-line.tsx`; se elige con hash determinista del id del turno más reciente (semilla) y rota cada 3 s **reemplazando** la última línea `··`.
- **Semilla al montar:** Connected (+ Ready when you are si idle); si arranca offline no se escribe Connected.
- **Dedupe:** no se repite una línea con mismo tag y texto que la anterior.
- Tests: `tests/avatar-state.test.ts` (prioridades, error fresco/antiguo, waiting, working, background) y `tests/activity-log.test.ts` (dedupe, tope, reemplazo, palabra determinista, mapa de moods).

## Accesibilidad

- `<p class="sr-only" role="status" aria-atomic>` anuncia solo en **waiting, error, offline, working**, con separación mínima de **3 s** entre anuncios.
- El terminal y la pastilla visual son `aria-hidden` (evita lectura repetida del log).
- `prefers-reduced-motion`: se usan los frames estáticos (el `<source>` animado solo aplica con `no-preference`) y se desactivan hop, shake y la señal en cadena.

## Assets y pipeline

Estáticos `public/mascot/<frame>@1x|@2x.webp` (128/256 px, ~1.7-2 KB y ~4-5 KB): neutral, happy, thinking, surprised, sleepy, love salen de la hoja 3D `/Users/armingkings/ClaudeCodeDirectories/Websites/Linking Mobbin Hex/mascota-3d/expresiones-violeta.png`; **error, working, listening** son nuevos (Higgsfield Seedream 5.0 Flash), alineados a <= 1 px.

Animados `public/mascot/anim/<mood>@1x|@2x.webp`: los **8 moods** (idle, thinking, working, typing, waiting, done, error, offline) son clips de IA; `MOOD_ANIM.typing` en `mascot-header.tsx` apunta a `typing` (antes `working`). Tamaños @2x/@1x en KB: working 99,6/41,7; typing 105,3/41,9; waiting 139,6/49,3 (q70, 12 fps); done 106,3/46,4; error 114,4/47,5; offline 96,8/40,3; thinking 85,6/32,5 (el resto q50, 8 fps); idle 92/36. Presupuesto: **<= 150 KB @2x y <= 60 KB @1x** (el script reintenta una vez con menos calidad y 8 fps).
- **Aprobados por el dueño (2026-12-05)** tras revisarlos en vivo con Docker reconstruido (los 8 clips responden HTTP 200); no vio necesariamente todos los estados.
- Todos son clips de Higgsfield Seedance 2.0 Mini, 480p, 4 s, 1:1, sin audio, rol `start_image` únicamente; se usa el segmento de 2,25 s en ping-pong.
- Ya no se usa `procedural` como fuente de working/waiting/error (queda como respaldo).
- Imágenes de inicio (media IDs en Higgsfield): thinking `e4c4c01e-88b7-413a-922f-7f77fc41cf07` (tres puntos), working `eba77cb6-ca61-440d-b21b-bda99eb5ce6c` (ojos concentrados), typing `caf68bef-8060-4383-80c2-7a9456737a23` (neutral), waiting `14a222bf-8dd2-482f-9b02-8e7696603512` (antena brillante), done `4af6c52d-0cbe-4fef-8818-3971bf98cdbe` (^^), error `ec941749-224e-478c-a891-697e71b9d645` (XX), offline `8406eb28-9a81-4e56-93dd-c8e9fb11ce1f` (— —).
- Patrón de prompt: "Single panel. Locked-off static camera, no zoom, no pan, plain light background. Cute purple robot in a hoodie …<acción del mood>… seamless motion, no cuts."

Regenerar (scripts en `scripts/`):

```sh
sh scripts/linkoo-mascot.sh [hoja.png]                 # estáticos (o --single <png> <nombre>)
sh scripts/linkoo-mascot-anim.sh procedural [hoja.png] \
  --from working=<png>@<lado>,<x>,<y> --from waiting=... --from error=...
sh scripts/linkoo-mascot-anim.sh video <clip.mp4> idle --pingpong [--crop WxH+X+Y --start S --dur D]
# Usado para cada mood (idle, thinking, working, typing, waiting, done, error, offline):
# sh scripts/linkoo-mascot-anim.sh video <clip.mp4> <mood> --start 1.0 --dur 2.25 --pingpong
# Después de generar, quitar el fondo (ver abajo):
uv run -q --with pillow --with numpy --with scipy python scripts/linkoo-mascot-key.py <webp…>
```

### Fondo transparente (`d5e35f8f`)
- Los 16 animados (`public/mascot/anim`) y los 18 estáticos (`public/mascot/*.webp`) tienen **canal alfa**: sin regenerar con Higgsfield (decisión del dueño), `scripts/linkoo-mascot-key.py` quita el fondo.
- Método: por cuadro, solo se borra el fondo **conectado al borde** de la imagen (fondo = mediana de los píxeles del borde, tolerancia 32 con `KEY_TOL`, suavizado 1 con `KEY_FEATHER`); los ojos y destellos interiores sobreviven. Reescribe el WebP con alfa conservando duraciones y loop, y baja la calidad hasta cumplir presupuestos (<= 150 KB @2x, <= 60 KB @1x, KB×1024).
- Los tamaños crecieron ~1,5x por el plano alfa, dentro del presupuesto. `linkoo-mascot.sh` y `linkoo-mascot-anim.sh` indican en su cabecera correr este script tras generar.
- CSS (`src/web/linking-mascot.css`): `--mascot-bg` en `.mascot-frame` (`#d4cbcd` en claro, `var(--surface)` en oscuro). En claro se ve igual que antes; en oscuro el robot queda sobre un marco oscuro. Verificado en vivo en ambos temas.
- Lecciones: un colorkey simple se come los ojos rosa pálido, de ahí el relleno desde el borde; tolerancia 20 deja halo y 44 se come los destellos; ffmpeg 8 no decodifica WebP animado, Pillow sí.

> [!warning] Orden
> `procedural` sobrescribe archivos de `anim/` (idle y los moods generados de forma procedural): si se corre, volver a ejecutar después el comando `video` de cada mood para no perder los clips de IA.

Requiere `sips`, `cwebp` y `ffmpeg` (macOS).

## Costes Higgsfield y lecciones

- Clips de IA (480p, 4 s, sin audio): **2 créditos c/u, 14 en total** para los 7 de 2026-12-05 (saldo 149,61 a 135,61); la estimación anterior de ~3,5 era errónea. Stills: 3 créditos (un intento falló con paneles divididos; arreglo: referencia cuadrada exacta de 720 px + prompt "single panel").
- Lecciones: solo caben **6 trabajos concurrentes** en Higgsfield (el 7.º se rechaza; reenviar). Usar solo `start_image` más "locked-off static camera" mantuvo identidad y encuadre estables. El clip offline tiene una inclinación de cabeza (encaja con "dormido").
- Pendiente de verificar en vivo (requiere rebuild de Docker): ver [[Pendientes]].
- Lección anterior: los roles `start_image`/`end_image` se convirtieron en imágenes de referencia, lo que causó deriva de cámara; el ping-pong arregla el bucle.

> [!question] Inferencia
> `surprised` y `love` no tienen mood asociado en el código leído; probablemente quedan reservados para usos futuros.

Pendientes del módulo: [[Pendientes]].
