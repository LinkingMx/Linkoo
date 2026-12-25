---
tipo: modulo
estado: liberado
actualizado: 2026-12-25
tags: [linkoo, voz]
---

# Voz en vivo

> [!info] Estado
> **Liberado 2026-12-05** en `main` (commits `4fa47050` empaquetado, `59d89c18` web, `075d515f` proveedor Codex, `ef374202` servidor, `0f687b21` ajuste del prompt, `ca846d69` barra de llamada, `e1d8a5e9` resultados tardíos hablados, `3d9eb0a4` docs). Probado por el dueño en el VPS: "mucho mejor, perfecto". Detrás de `NOD_VOICE_LIVE=1`. Decisiones en [[Decisiones]]; pendientes en [[Pendientes]].

## Qué es

Llamadas de voz en tiempo real con Linkoo desde el navegador, con la misma naturalidad de la asistente de OpenBot. De OpenBot (licencia PolyForm Noncommercial) solo se reimplementó el patrón observado: no se copió código ni prompts.

## Resultado de la Fase 0 (viabilidad)

El token de "Sign in with ChatGPT" **no sirve** para OpenAI Realtime: las sesiones abren pero toda respuesta falla con `server_error`, y `/v1/audio/speech` devuelve 401. Se descartó ese camino y se eligió el broker del Codex CLI (Apache-2.0), como hace OpenBot.

## Arquitectura

- **Broker**: Codex CLI v0.171.0 fijado con SHA-256 en el `Dockerfile` de self-host. El servidor lo supervisa como `codex app-server` por stdio (JSON-RPC) en `src/providers/codex/` (`app-server.ts`, `realtime.ts`). Transporte **WebRTC** (el transporte WebSocket exige API key).
- **Credencial**: inicio de sesión de ChatGPT **separado** del de los modelos, por código de dispositivo en Ajustes → Voz → Voz en vivo. Se guarda en el volumen de datos bajo `codex/`; tratarlo como credencial (nunca al repo ni a backups compartidos).
- **Audio**: navegador ↔ OpenAI directo por WebRTC; el servidor no toca audio.
- **Modelo de voz = relay** con una sola herramienta, `ask_agent`. El servidor envía las **palabras literales del dueño** como un turno normal del chat web y habla el resultado. La llamada se ve en el chat como cualquier conversación.
- **Pista de brevedad**: los turnos de voz llevan un aviso de respuesta hablada corta solo en el contexto de la solicitud, **fuera del prompt de sistema** (en el prompt rompió una prueba de contexto pequeño; commit `0f687b21`).
- `includeStartupContext:false`: si no, Codex filtra contexto local.
- **Aprobaciones**: solo con botón en pantalla; la voz nunca aprueba.
- Archivos: servidor `src/server/{voice-live,voice-live-prompt,turn-wait,speech-text}.ts`; web `src/web/{components/live-call.tsx,components/voice-live-settings.tsx,hooks/use-live-call.ts,lib/live-call.ts,live-call.css}`; pruebas `tests/{voice-live,live-call,codex-realtime}.test.ts`. Variables: `NOD_VOICE_LIVE=1`, opcional `NOD_CODEX_COMMAND`.

## Voz y personalidad

- Voz por defecto **"tinta"** (elección del dueño).
- Personaje: robot Linkoo, juvenil, ligeramente robótico, español de México / Latinoamérica.

## Interfaz

- Sin panel aparte (la primera versión con panel no le gustó al dueño). Durante la llamada el compositor se convierte en una **barra de llamada**: silenciar, cronómetro, forma de onda (niveles de micrófono y audio remoto con `AnalyserNode`) y colgar. El botón Detener del agente se oculta durante la llamada. Ver [[Avatar y header del chat]] para los estados de la mascota.

## Conversación

- Los resultados **tardíos** de tareas en segundo plano lanzadas desde la llamada se hablan al terminar (patrón aprendido de OpenBot).
- Una sola cola de voz. Respuestas de más de 600 bytes se acortan a ~60 palabras + "El detalle completo está en el chat."
- Colgar **nunca cancela** trabajo. Incidente: en la primera prueba se canceló una tarea, probablemente por tocar Detener del agente al colgar (de ahí ocultarlo en llamada).

## Idioma fijo y peticiones repetidas (2026-12-24)

> [!info] Estado
> Hecho con pruebas simuladas. Sin probar con un proveedor real ni en una llamada real. Sin desplegar.

- Toda transcripción lleva idioma: `SpeechRecording.language` (`src/ports/speech.ts`) es obligatorio. Sale de `NOD_LOCALE` y, si está vacío, es `es-MX` (`src/server/speech.ts`). Con `NOD_LOCALE=en-US` se transcribe en inglés.
- A los proveedores les llega `es`: sus campos piden el idioma, no el país. OpenAI, OpenRouter, ElevenLabs y Whisper local lo reciben.
- Nombres propios (Linkoo, Linking, CFDI, SAT, REP): solo en OpenAI directo con `gpt-transcribe`. OpenRouter puede rechazar el campo y ElevenLabs cobra 20 % más por él.
- Llamada: Codex 0.171.0 no tiene campo de idioma. Solo queda la instrucción de `voice-live-prompt.ts` (hablar y entender en español de México): ayuda, no garantiza.
- `live.handoff` se borra al usarse (`src/providers/codex/realtime.ts`), así la frase anterior no se reenvía.
- Antes de subir Codex de versión: en su rama principal ya no existe `voice` en el mensaje de inicio, y nosotros lo enviamos.

## Importes en los audios (paquete 16, 2026-12-25)

> [!info] Estado
> Ejecutado con pruebas por Laura. Sin validación independiente, sin instalar y sin que una persona lo oiga.

- La voz decía «$8,120.00» como «dólar ocho, ciento veinte punto cero cero» y callaba el signo menos. Ahora se manda «ocho mil ciento veinte pesos» (`speakAmounts` en `src/server/amounts.ts`).
- Se aplica en un solo lugar, `createSpeech` (`src/server/speech.ts`), por donde pasan la lectura automática y el audio pedido. **El texto escrito no cambia.**
- Solo con la interfaz en español. Reconoce «$», MXN, M.N., pesos, USD, dólares, EUR y euros.
- **Ante la duda se deja como está:** otras monedas, «$8.120,00», «$110k», folios, cuentas, fechas, porcentajes y un «$» solo en un texto que también nombra otra moneda, salvo que su renglón diga antes MXN o pesos.
- Si al pasar a palabras el texto rebasa 4,096 caracteres, se lee como antes.
- **Sin cubrir:** la voz local corta el texto cada 300 caracteres y puede hacer una pausa dentro de un importe. La llamada en vivo la cubre el paquete 18.

## Importes en la llamada en vivo (paquete 18, 2026-12-25)

> [!info] Estado
> Validado por Santi en laboratorio e instalado en el Nod el 25 de diciembre de 2026 (reportado). Sin una llamada real de una persona.

- Todo lo que Linkoo le manda a la voz de la llamada pasa por las mismas reglas del paquete 16: respuestas, resultados tardíos, avisos de avance, preguntas con sus opciones y títulos de aprobación (`src/server/voice-live.ts`).
- **Los límites se miden sobre lo que se dice, no sobre lo escrito.** Un importe en palabras ocupa más: una respuesta con varios importes puede acortarse antes que con el paquete 17 y terminar en «El detalle completo está en el chat.».
- **Un importe nunca se parte.** Si no cabe, se corta antes (`amountPieces` en `src/server/amounts.ts`). Vale también para los que se quedan escritos, como «$1,000.00 CAD» o uno mal formado.
- Un aviso de avance que empieza con un importe que no cabe en 25 palabras no se dice.
- **Lo escrito no cambia:** el chat guarda la respuesta original y la petición de la persona viaja tal cual.
- **Lo que no se puede asegurar aquí:** la voz es otro modelo, que recibe el texto y lo lee. Tiene la instrucción de leerlo tal como llega, pero solo una llamada real dice si la cumple.

## Límites conocidos

Ver [[Pendientes]]: puede cortar audio que aún suena, tareas fallidas/canceladas y preguntas del agente no se anuncian por voz, forma de onda del audio remoto sin verificar en Safari iOS, 404 transitorio tras muchas llamadas rápidas, y dependencia experimental de endpoints no documentados de OpenAI (riesgo de términos; el dueño debe firmarlo antes de activarlo con clientes).

## Plan original (resumen)

Fases 0 (viabilidad), 5 (ajustes), 6 (pruebas), 7 (docs) y 8 (broker Codex) se ejecutaron; el plan inicial con puerto `RealtimeVoiceProvider` genérico y canal lateral (sideband) quedó reemplazado por el broker Codex. Las preguntas abiertas de duración máxima, `cancel_agent` por voz y estados propios de mascota (`listening`, `speaking`) siguen sin resolver.

## Llamada nativa en iOS (2026-12-06)

En la app iOS la llamada usa CallKit + WebRTC nativo (funciona con pantalla bloqueada); la web conserva la interfaz y transcripciones. Detalle en [[App iOS nativa]]. STUN/TURN y el mensaje de error truncado en la barra quedan en pausa por decisión del dueño (ver [[Pendientes]], "Más adelante / en pausa").
