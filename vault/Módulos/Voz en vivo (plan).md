---
tipo: modulo
estado: planeado
actualizado: 2026-12-05
tags: [linkoo, voz, plan]
---
# Voz en vivo (plan)

> [!info] Estado
> Plan guardado 2026-12-05, **no iniciado**. Próximo paso: Fase 0 (ver [[Pendientes]]). Decisiones asociadas en [[Decisiones]].

## Contexto
El dueño quiere conversación por voz en tiempo real con Linkoo, igual de natural que la asistente de OpenBot (otra app del dueño). El análisis se hizo en paralelo sobre el comportamiento observado de esa app (ingeniería inversa de su comportamiento, sin copiar código ni textos de prompts) y sobre el código de Linkoo.

- **Patrón observado en OpenBot**: el navegador o teléfono habla con OpenAI por WebRTC (audio directo, Opus). El servidor solo intermedia la oferta SDP vía el CLI de Codex (`codex app-server`) con la suscripción ChatGPT. El modelo de voz es un *relay* con una sola herramienta `ask_agent(request)`: nunca contesta por su cuenta; el agente piensa. Claves de la naturalidad: acuse instantáneo (sin él hubo ~17 s de silencio), narración de avance en tareas largas, respuestas de máximo 60 palabras, tono cálido y ágil, idioma y variante del usuario.
- **Licencia**: OpenBot es PolyForm-Noncommercial, así que solo se reimplementa el patrón, sin copiar código ni prompts. El CLI de Codex es Apache-2.0.
- **Linkoo ya tiene**: "Sign in with ChatGPT" propio (`src/providers/pi/models.ts`, token Bearer válido en `api.openai.com/v1`), `submitUserMessage` (`src/server/thread.ts`), eventos SSE (`src/server/events.ts`, `/api/events`), aprobaciones con botón, voz por lotes (`src/ports/speech.ts`, grabadora web `use-voice-recorder.ts`), ajustes `/settings/voice` y mascota con estados (`avatar-state.ts`, ver [[Avatar y header del chat]]). No tiene nada de tiempo real (ni WebRTC ni WebSocket).

**Decisiones del dueño**: credencial = suscripción ChatGPT de cada cliente (como OpenBot), si es técnicamente posible. Aprobaciones en llamada = la voz avisa y se aprueba tocando el botón (regla de seguridad intacta). Escritorio fuera de alcance; debe funcionar en navegador móvil. Ver [[Decisiones]].

## Arquitectura elegida
- **Audio**: navegador ↔ OpenAI Realtime por WebRTC directo. El servidor nunca toca audio.
- **Control en el servidor** (canal lateral "sideband" WebSocket a la misma llamada, vía `call_id`): el servidor recibe la llamada a `ask_agent`, la transcripción literal y el uso; inyecta acuse, avances y respuesta. El navegador solo muestra estado. Una sola ruta de código para cualquier credencial.
- **El mensaje al agente es la transcripción literal del usuario** (`input_audio_transcription`), no la paráfrasis del modelo de voz (regla de Nod: solo las palabras del dueño autorizan acciones).
- **Canal `web`**: la llamada aparece en el chat normal (burbuja del usuario = transcripción, respuestas, tarjetas de aprobación funcionan igual; lo que diga durante una tarea se mezcla al turno en curso).
- **Puerto intercambiable**: `RealtimeVoiceProvider` con credencial `plan | api_key | codex`, elegida solo en `composition.ts`.

## Fase 0 — Prueba de viabilidad del token ChatGPT (S, manual, desechable)
Script en el scratchpad (no en el repo), contra instancia local con ChatGPT conectado; nunca imprimir el token.
1. Control: `GET /v1/models` con el token → 200.
2. (a) `POST /v1/realtime/calls` con SDP + config de sesión → pasa si 201, SDP de respuesta, header `Location` con `call_id`, audio de ida y vuelta.
3. (b) `POST /v1/realtime/client_secrets` → `ek_…`.
4. (c) Sideband `wss://api.openai.com/v1/realtime?call_id=…` con el mismo token.
5. (d) Leer el código Apache-2.0 de Codex (módulo realtime) para URL y headers internos.

Registrar: status, error, claims del JWT (scp/aud/exp, sin el token), modelos y voces aceptados, si se cobra al plan o a cuenta API, si la llamada sobrevive más de 10 min.

**Compuerta de decisión**

| Resultado | Camino |
|---|---|
| (a) y (c) pasan | Token de plan directo (lo ideal) |
| (a) pasa, (c) no | Token de plan + relay de eventos por el navegador |
| Falla la API pública | **Plan A**: CLI de Codex dentro del contenedor como broker (+~200 MB, segundo login ChatGPT por cliente, endpoints internos no documentados) |
| Todo falla o riesgo inaceptable | **Plan B**: API key de OpenAI (documentado, cobro por uso) |

Riesgo a firmar por el dueño antes de activar con clientes: términos de OpenAI y endpoints no documentados en las rutas de plan/Codex.

## Fase 1 — Puerto y proveedor (M)
- `src/ports/realtime-voice.ts`: `start({sdpOffer, voice, instructions, tools, language})→{sessionId, sdpAnswer}`, `events(sessionId)` (transcripciones, tool_call, speech_started, response_done, usage, closed, error), `send`, `stop`, `voices`, `credentialKind()`.
- `src/providers/openai/realtime.ts`: SDP con timeout de 20 s y tope de 64 KB, sideband WS (añadir `ws` solo aquí si el WebSocket nativo no admite headers), `openAIBaseUrl(region)` de `src/providers/openai/api.ts`.
- `src/server/models.ts`: nuevo accesor `realtimeCredential()` (token de plan con refresco automático de `read()` o API key). **No** ampliar `apiCredential`.
- `composition.ts`: adaptador `realtimeVoice`; flag `NOD_VOICE_LIVE`; `voiceLiveReady` en `configuration()` (`src/server/config.ts`, `src/shared/contracts.ts`).

## Fase 2 — Servidor `src/server/voice-live.ts` (L)
- Rutas (auth existente de `access.ts`): `GET /api/voice/live/status`, `POST /api/voice/live/start {sdp, voice?}→{sessionId, sdp}`, `POST /api/voice/live/stop`.
- Sesión: una por dueño (iniciar otra corta la anterior), máx. 30 min, inactividad 3 min, 1 pregunta en vuelo, límites de tasa, chequeo de límite de gasto al iniciar y en cada pregunta.
- Flujo `ask_agent`: esperar hasta 2 s la transcripción final → deduplicar → **acuse inmediato** (`response.create` corto) → aviso de cola si el agente está ocupado → `submitUserMessage(transcripción, [], {channel:'web', displayText, sourceId:'voice-live:<id>', clientMessageId, voiceCall})` → `awaitTurn`.
- `awaitTurn(turnId)`: nuevo evento tipado `turn` en `events.ts` emitido al cerrar el turno (cerca del cierre de turno en `thread.ts`) + diff de mensajes tras `refresh` (+ sondeo de 1 s de respaldo). Resuelve `final | approval | question | failed | stopped`; los mensajes intermedios del agente se dicen como avance (deduplicados, cancelados al llegar la final).
- Respuesta hablada: máx. 600 bytes literal; más larga → resumen de máx. 150 palabras + "el detalle está en el chat". Limpieza de markdown: extraer a helper compartido la lógica existente en `thread.ts` (sin duplicar).
- Aprobación: la voz dice qué quiere hacer el agente y pide tocar Aprobar; la tarjeta existente resuelve (`approvalAnswer`). **La voz nunca aprueba.**
- Interrupción: el VAD del servidor corta la voz, no el agente; lo nuevo que diga se mezcla al turno en curso. Botón Detener → `/api/thread/stop` existente.
- Errores a mensajes claros: 401/403 reconectar ChatGPT, 404 modelo no disponible, 429 límite, desconexión → "Toca para reconectar".
- Uso: `ledger.realtime()` análogo a `ledger.speech()` (`src/server/ledger.ts`); plan = marcado como suscripción; API key = cuenta al gasto. `model_usage` sigue siendo el único ledger.
- Preferencias (`src/server/preferences.ts`): `liveVoice`, `liveVoiceName`.

## Fase 3 — Prompts (M, texto propio)
- Instrucciones del relay (`src/server/voice-live-prompt.ts`): es la voz de Linkoo; no responde de su conocimiento; llama `ask_agent` con lo dicho; nunca dice que es ChatGPT ni que reenvía; calla hasta que el usuario hable; espera a que termine la idea; mismo idioma y variante regional; tono cálido, ágil, sin muletillas; lee los resultados tal cual.
- Pista para el agente en `src/runtime/prompt.ts` (junto a `speech.mode`) cuando el turno viene de llamada: respuesta hablada de ~60 palabras como máximo, sin listas/enlaces/código, avance solo tras ~15 s, detalle en el chat, aprobaciones con frase corta.

## Fase 4 — Web (L)
- `src/web/hooks/use-live-call.ts`, `src/web/components/live-call.tsx`, `src/web/lib/live-call-state.ts`.
- Botón de llamada en composer y header de la mascota (solo si `voiceLiveReady` y preferencia activa). Reusar constraints y selector de micrófono de `use-voice-recorder.ts`.
- `RTCPeerConnection` + pista de micrófono + `<audio autoplay playsInline>`; oferta → `/start` → respuesta.
- Estados → mascota (`deriveAvatarState`): conectando=thinking, escuchando=idle, agente trabajando=working, hablando=typing (o nuevo `speaking`), esperando aprobación=waiting, error, sin conexión=offline. Pastilla y log de la mascota reutilizados (ver [[Avatar y header del chat]]).
- Controles: silenciar, colgar, detener agente. Transcripción en vivo. Tarjeta de aprobación fijada sobre los controles.
- Móvil: permisos y `play()` dentro del toque (iOS), reconexión al bloquear pantalla, Wake Lock, aviso si no hay HTTPS ("La voz necesita HTTPS o localhost").

## Fase 5 — Ajustes (M)
Sección "Voz en vivo" en `/settings/voice` (`voice-settings.tsx`, `voice-connections.tsx`): interruptor, estado de credencial (ChatGPT / Codex / API key), selector de voz realtime, "Llamada de prueba". Corregir el texto que hoy dice que la voz necesita API key aparte del plan (`voice-connections.tsx`, `docs/.../connect/models.mdx`) según el resultado de la Fase 0. Ver también [[Marca e interfaz]].

## Fase 6 — Pruebas (M, sin llamadas reales)
Proveedor simulado con eventos guionizados. Unitarias: `awaitTurn` (final/aprobación/pregunta/falla/stop/avances), manejo de `ask_agent` (transcripción preferida, espera de 2 s, dedupe, acuse antes del envío, aviso de cola), corte de 600 bytes y limpieza de markdown, pista de voz en el prompt con texto = transcripción, errores, tope SDP y timeout, una sesión por dueño, auth de rutas, límite de gasto y registro de uso. Hook web con `RTCPeerConnection` falso. Tests en Docker según `CLAUDE.md`.

## Fase 7 — Documentación (S)
`docs/src/content/docs/use/chat.md` (voz en vivo, HTTPS, aprobación con botón), `connect/models.mdx` (credenciales), `deploy/configuration.md` (`NOD_VOICE_LIVE`). Bóveda vía agente Sonnet: resultado de Fase 0, decisión de términos, credencial elegida. Privacidad: ver [[Privacidad, telemetría y soporte]].

## Fase 8 — Plan A: broker Codex (L, solo si la compuerta lo exige)
Codex fijado con checksum en la imagen, supervisor en `src/providers/codex/` (`codex app-server --listen stdio://`, JSON-RPC), `CODEX_HOME` por cliente en el volumen de datos, login por URL/código en Ajustes, mapeo a los mismos eventos del puerto.

## Ejecución
- Ramas `feat/voice-live-*` por fase; cada fase con agentes Sonnet (puerto/proveedor, servidor, web, prompts/docs en paralelo cuando no se pisen; worktrees aislados). El supervisor integra, revisa y prueba; la bóveda se documenta por agente Sonnet en cada liberación.
- Detrás de `NOD_VOICE_LIVE=0` por defecto; activar primero en la instancia local, luego un cliente interno.

## Verificación de punta a punta
1. Fase 0 documentada con resultado y camino elegido.
2. Tests unitarios verdes en Docker (`tsx --test tests/*.test.ts`), sin nuevos fallos sobre la línea base (13).
3. Docker local reconstruido con `NOD_VOICE_LIVE=1`, HTTPS o localhost; prueba en Chrome escritorio, Safari iOS y Chrome Android:
   - Saludo → responde al instante con voz de Linkoo, en español de México.
   - Tarea larga (ej. revisar calendario) → acuse inmediato, avance hablado, respuesta final de máx. 60 palabras; el chat muestra la transcripción y la respuesta.
   - Acción con aprobación (ej. enviar correo) → la voz pide tocar Aprobar; tocar → continúa y lo confirma hablando.
   - Interrumpir hablando, botón Detener, silenciar, bloquear pantalla y reconectar, cortar red, token expirado.
   - Uso registrado en `/usage`; el límite de gasto bloquea el inicio.
4. Medir: tiempo hasta el acuse (objetivo <1.5 s) y hasta la respuesta final.

## Preguntas abiertas (se resuelven en el camino)
- Resultado real del token de plan para Realtime (Fase 0) y si cobra al plan o a cuenta API.
- Si el turno puede guardar el contexto `voiceCall` (migración) o se usa un bloque delimitado.
- Nuevos estados de mascota (`listening`, `speaking`) o mapeo a los existentes.
- `cancel_agent` por voz en v1 o v1.1.
- Duración máxima (30 min) e inactividad (3 min) propuestas.
