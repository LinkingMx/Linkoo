---
tipo: modulo
estado: liberado
actualizado: 2026-12-05
tags: [linkoo, avatar, ui]
---

# Avatar y header del chat

Mascota de Linkoo en la cabecera del chat: avatar con estados vivos, pastilla de estado y un mini terminal (`linkoo.log`) con la actividad. Parte de [[Marca e interfaz]]; ver también [[Mapa de cambios vs upstream]] y [[Pruebas y checks]].

Commits: `34742e9` (avatar 3D con estados), `c4454e6` (header con log y animaciones), `f6fff6c` (nunca dejar el frame de parpadeo tras un cambio rápido), `41195c3` (columna de tags alineada). Pendientes: [[Pendientes]].

## Origen y diseño elegido

- Inspirado **solo en la interacción** de Muse iOS (Mobbin): mascota centrada, nombre y pastilla de estado. El aspecto es propio de Linking.
- Se eligió la opción **A "cabina con terminal"** del canvas de diseño: https://claude.ai/artifact/BGfx8EjPa6qKkcTEo4MusW
- Ajustes pedidos tras elegir A: header pegado arriba y alineado con el logo del sidebar (24 px), búsqueda y Report bug dentro de la misma barra, "Linkoo by Nod" en una línea, hueco bajo la barra para que los mensajes no la tapen y columna de tags del terminal alineada.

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
- Dentro: avatar 88 px, bloque `mascot-id` (210 px: "Linkoo" 26 px + "by Nod" + pastilla), terminal flexible (min 280 px) y `mascot-actions` (búsqueda + Report bug) tras un divisor.
- La conversación se desplaza con `margin-top = top + height + 12px` y `padding-top: 16px`, así los mensajes no quedan bajo la barra.
- `.chat-page .thinking` queda oculto en escritorio (el estado ya se ve en la barra).

### Móvil (<= 640 px)
- Avatar de 40 px (36 px bajo 359 px) en la barra superior (`.mobile-top-bar`) más una tira de estado bajo el avatar, visible solo en working, waiting y error.
- La línea "Working" dentro del chat se **mantiene** en móvil (el ocultado es solo >= 641 px).

### App de escritorio (Electron)
- Si hay `toolbarActions` o `desktopSettingsAvailable()`, el mascot va en `.mascot-dock` (absoluto, `--mascot-dock-height: 200px`) y las acciones se portalizan a la toolbar. Escritorio está en pausa: [[Escritorio (en pausa)]].

## Modelo de estado (`avatar-state.ts`)

`AvatarMood`: `idle | thinking | working | typing | waiting | done | error | offline`.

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
| typing | neutral | working | Typing |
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

Animados `public/mascot/anim/<mood>@1x|@2x.webp`: idle, thinking, working, waiting, done, error, offline (p. ej. idle 92 KB @2x / 36 KB @1x; offline 95 KB @2x). Presupuesto: **<= 150 KB @2x y <= 60 KB @1x** (el script reintenta una vez con menos calidad y 8 fps).
- **idle** = clip IA de Higgsfield Seedance 2.0 Mini 480p, 4 s, con segmento de 2,25 s en ping-pong.
- El resto son procedurales desde los stills (`procedural --from`).

Regenerar (scripts en `scripts/`):

```sh
sh scripts/linkoo-mascot.sh [hoja.png]                 # estáticos (o --single <png> <nombre>)
sh scripts/linkoo-mascot-anim.sh procedural [hoja.png] \
  --from working=<png>@<lado>,<x>,<y> --from waiting=... --from error=...
sh scripts/linkoo-mascot-anim.sh video <clip.mp4> idle --pingpong [--crop WxH+X+Y --start S --dur D]
# Usado para el idle actual (clip en el scratchpad de la sesión):
# sh scripts/linkoo-mascot-anim.sh video <hf>/idle.mp4 idle --start 1.0 --dur 2.25 --pingpong
```

> [!warning] Orden
> Correr `procedural` primero y el comando `video` de idle **al final**: `procedural` sobrescribe `idle`.

Requiere `sips`, `cwebp` y `ffmpeg` (macOS).

## Costes Higgsfield y lecciones

- Clip idle: ~3,5 créditos (la estimación decía 2). Stills: 3 créditos (un intento falló con paneles divididos; arreglo: referencia cuadrada exacta de 720 px + prompt "single panel").
- Lección: los roles `start_image`/`end_image` se convirtieron en imágenes de referencia, lo que causó deriva de cámara; el ping-pong arregla el bucle.

> [!question] Inferencia
> `surprised` y `love` no tienen mood asociado en el código leído; probablemente quedan reservados para usos futuros.

Pendientes del módulo: [[Pendientes]].
