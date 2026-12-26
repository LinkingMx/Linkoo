---
tipo: decisiones
actualizado: 2026-12-25
tags: [linkoo, decisiones]
---
# Decisiones

Registro fechado. Se agrega, no se borra. Si una decisión cambia, se agrega otra que la reemplaza.

| Fecha | Decisión | Por qué |
|---|---|---|
| 2026-12-05 | Un VPS por cliente + app móvil propia | Nod es de un solo dueño; aislamiento sin reescribirlo |
| 2026-12-05 | Nombre del producto y robot: **Linkoo**, "by Nod" visible | Marca Linking respetando Apache-2.0 |
| 2026-12-05 | `main` = último tag estable de n8n + cambios Linkoo; nunca el `main` de upstream | Estabilidad; ver [[Estrategia de fork y actualizaciones]] |
| 2026-12-05 | Marca vía tokens y capas `linking-*.css`, no editando CSS de upstream | Menos conflictos al actualizar |
| 2026-12-05 | Escritorio en pausa; foco en web | Ver [[Escritorio (en pausa)]] |
| 2026-12-05 | Cero datos/telemetría a n8n; reportes de bug al WhatsApp de Linking; ocultar links de comunidad, docs y legales | Privacidad del cliente; ver [[Privacidad, telemetría y soporte]] |
| 2026-12-05 | Avatar: solo inspiración de interacción de Muse iOS; look Linking | Identidad propia |
| 2026-12-05 | Header opción A "cabina con terminal": avatar + "Linkoo by Nod" + pastilla + `linkoo.log` + búsqueda y Report bug en una sola barra alineada al logo | Elegido por el dueño en el canvas de diseño |
| 2026-12-05 | Avatar animado con WebP animado; pruebas de IA primero con el modelo más barato y baja calidad | Costo controlado |
| 2026-12-05 | Interfaz en inglés por ahora | Consistencia con upstream; español pendiente |
| 2026-12-05 | Trabajo con enjambre de agentes Sonnet supervisados; Docker lo corre solo el supervisor | 4 GB de RAM en Docker Desktop |
| 2026-12-05 | Esta bóveda es la fuente de verdad; lo liberado se borra de [[Pendientes]] | Memoria persistente sin basura |
| 2026-12-05 | La bóveda vive en el repo (`nod/vault/`, `vault/` enlace simbólico en la raíz), no en la carpeta padre | Versionada y respaldada junto al código |
| 2026-12-05 | Toda actualización de la bóveda la hace un agente Sonnet dedicado | Orden y consistencia; pedido del dueño |
| 2026-12-05 | Cada actualización de la bóveda se commitea y se sube (rama `docs/...`, fast-forward a `main`, push) | La bóveda está en repo público |
| 2026-12-05 | Por ser pública, la bóveda nunca lleva secretos, teléfonos ni datos de clientes | Privacidad de clientes |
| 2026-12-05 | `origin` conserva solo `main` y ramas propias; se borraron las 46 ramas heredadas de n8n; se mantienen los tags `nod-v*` (para mergear releases de upstream) (los `desktop-v*` se borraron después, ver abajo) | Repo limpio; ver [[Estrategia de fork y actualizaciones]] |
| 2026-12-05 | Quitar el botón Report bug del header del chat: los clientes reportan directo a Linking | Decisión del dueño; ver [[Privacidad, telemetría y soporte]] |
| 2026-12-05 | Páginas y documentos del agente siguen el estilo de la casa Linkoo por defecto (salvo que el usuario pida otro) | Coherencia de marca; el visor Markdown se veía genérico; ver [[Marca e interfaz]] |
| 2026-12-05 | Borrar los 17 tags `desktop-v*` de origin y local (con aprobación del dueño); se conservan los `nod-v*` | Escritorio en pausa; repo limpio |
| 2026-12-05 | Header móvil inspirado en Muse con mascota grande (72 px) y nombre + pastilla siempre visibles | Interacción de Muse, look Linking; ver [[Avatar y header del chat]] |
| 2026-12-05 | Mascota transparente quitando el fondo de los assets existentes (`scripts/linkoo-mascot-key.py`) en lugar de regenerar con Higgsfield | El dueño pidió evitar regenerar (coste y deriva de identidad); ver [[Avatar y header del chat]] |
| 2026-12-05 | La pantalla del ícono del robot pixel es siempre oscura (blanco contorno, pantalla oscura, ojos y rayos rosas), también en modo oscuro | Debe coincidir con el brand book; token `--brand-screen`, ver [[Marca e interfaz]] |
| 2026-12-05 | Móvil en pausa por ahora; foco en lo demás | El dueño considera que lo móvil está suficientemente bien por ahora; los pendientes móviles quedan en [[Pendientes]] bajo "En pausa (móvil)" |
| 2026-12-05 | Voz en vivo usará la suscripción ChatGPT de cada cliente (como Becky), con prueba previa (Fase 0); alternativas: broker Codex CLI o API key | Evitar cobro por uso; requiere que el dueño firme el riesgo de términos de OpenAI antes de activarlo con clientes; ver [[Voz en vivo]] |
| 2026-12-05 | Aprobaciones durante una llamada: la voz avisa y se aprueba con el botón en pantalla; la voz nunca aprueba | Mantiene la regla de seguridad: solo una acción explícita del dueño autoriza; ver [[Voz en vivo]] |
| 2026-12-05 | Acceso solo por Tailscale con contenedor sidecar y nombre propio por instancia (sin puertos públicos, sin perfil https/Caddy) | Superficie pública cero por cliente; cada instancia es una máquina propia en la tailnet; ver [[Despliegue en VPS]] |
| 2026-12-05 | Fase 0 de voz en vivo: el token "Sign in with ChatGPT" no sirve para OpenAI Realtime (sesiones abren, respuestas fallan con `server_error`; 401 en `/v1/audio/speech`). Se usa el Codex CLI (Apache-2.0, v0.171.0, SHA-256 fijado) como broker, como OpenBot | Reemplaza la decisión previa de depender del token del plan; ver [[Voz en vivo]] |
| 2026-12-05 | Transporte WebRTC vía `codex app-server` (stdio JSON-RPC); el transporte WebSocket exige API key. Login de ChatGPT separado por código de dispositivo, guardado en el volumen de datos bajo `codex/` (credencial) | Sin cobro por uso; sin API key; ver [[Voz en vivo]] y [[Despliegue en VPS]] |
| 2026-12-05 | El modelo de voz es un relay con una sola herramienta `ask_agent`; el servidor envía las palabras literales del dueño como turno normal del chat y habla el resultado; `includeStartupContext:false` | Solo las palabras del dueño autorizan acciones; evita filtrar contexto local de Codex |
| 2026-12-05 | La pista de respuesta hablada corta va solo en el contexto de la solicitud, no en el prompt de sistema | En el prompt de sistema rompió una prueba de contexto pequeño |
| 2026-12-05 | Voz por defecto "tinta"; personaje robot juvenil, ligeramente robótico, español de México/Latinoamérica | Elección del dueño |
| 2026-12-05 | Sin panel de llamada: el compositor se vuelve barra de llamada (silenciar, cronómetro, forma de onda, colgar); Detener del agente oculto en llamada | Al dueño no le gustó el panel; evita cancelar tareas al colgar |
| 2026-12-05 | Resultados tardíos de tareas lanzadas en llamada se hablan al terminar; cola de voz única; respuestas >600 bytes se acortan a ~60 palabras + "El detalle completo está en el chat."; colgar nunca cancela trabajo | Patrón de OpenBot (solo patrón, sin copiar código: PolyForm Noncommercial) |
| 2026-12-05 | Voz en vivo queda detrás de `NOD_VOICE_LIVE=1`; no activarla en clientes hasta que el dueño firme el riesgo de términos de OpenAI | Dependencia experimental de endpoints no documentados |
| 2026-12-05 | En iPhone, Return envía y no hay salto de línea desde el teclado en pantalla (Shift+Return con teclado externo); la tecla muestra "Enviar" | Se siente como app nativa; el dueño lo aceptó; ver [[PWA y teclado móvil]] |
| 2026-12-05 | Evitar el zoom al enfocar con inputs de 16 px solo en táctil, sin `maximum-scale` | No se bloquea el zoom de accesibilidad |
| 2026-12-05 | El teclado se cierra solo con arrastre >10 px o toque en espacio vacío, nunca al hacer scroll ni en `touchstart` | Evita cerrarlo sin querer; ver [[PWA y teclado móvil]] |
| 2026-12-05 | Hápticos, cierre interactivo del teclado y sincronía exacta quedan para la app nativa, no para la PWA | Límites de la web app; nota en el pendiente "App móvil propia por cliente" |
| 2026-12-05 | Suavizar la aparición de respuestas en el cliente (dosificador de texto) en vez de cambiar el buffer por oraciones del runtime | Deja el runtime de upstream intacto: menor riesgo de conflicto al mergear; ver [[Marca e interfaz]] |
| 2026-12-05 | Interfaz en español latinoamericano (es-MX) por `NOD_LOCALE`; el inglés es la llave del diccionario | Cliente en México; vacío = inglés; ver [[Interfaz en español (es-MX)]] |
| 2026-12-05 | Solo se traduce lo que se muestra; lo que el código compara, guarda, parsea o manda al modelo queda en inglés; aprobaciones siguen requiriendo botón | Evita romper lógica y mantiene la seguridad de aprobaciones |
| 2026-12-05 | Glosario: Ajustes, Bóveda, Programaciones, Habilidades, Accesos, Sobre ti, Aprendizajes, Descartados, Falla, Registros de diagnóstico, Aprobar/Rechazar; tuteo | Consistencia de terminología |
| 2026-12-05 | La muestra de voz de Ajustes dice "Hola, soy Linkoo…" | Ya no se nombra "nod" |
| 2026-12-05 | Kit de actualización (`scripts/linkoo-upgrade.sh`, auditoría i18n, prueba de marca) para mantener traducción y marca en cada merge de upstream | Simulacro: 16 bloques en conflicto y 29 textos nuevos manejables |
| 2026-12-06 | El teclado lo anima la página solo en altura, con altura y duración exactas enviadas por la app nativa; `top` no se anima; una sola fuente de área segura en móvil | Medido con trazas en iPhone; elimina rebotes; ver [[App iOS nativa]] |
| 2026-12-06 | Una sola app de App Store para todos los clientes (un VPS por cliente); el cliente escribe la dirección del servidor en "Conecta tu Linkoo" | Evita una compilación por cliente; `LINKOO_SERVER_URL` solo prellena |
| 2026-12-06 | La llave APNs vive en el `.env` de cada VPS por ahora (solo el VPS del dueño); antes del primer VPS de cliente es OBLIGATORIO un relay central de Linking que guarde la llave | Una llave sirve para todas las apps y servidores; una filtración obligaría a rotarla en todos; ver [[Notificaciones push]] |
| 2026-12-06 | Texto de push genérico por defecto; la vista previa del mensaje es opt-in por dispositivo | El contenido pasa por Apple; ver [[Notificaciones push]] |
| 2026-12-06 | Eventos de push: aprobación, pregunta, respuesta / tarea terminada o fallida, programaciones y recordatorios; respetan horas de silencio; sin botones de acción (las aprobaciones se quedan en el botón dentro de la app) | Mantiene la regla de que solo un botón explícito aprueba; ver [[Notificaciones push]] |
| 2026-12-06 | Ícono de app: un solo ícono por capas de Icon Composer; la variante oscura usa el robot crema | Liquid Glass; claro y tintado los genera iOS; ver [[App iOS nativa]] |
| 2026-12-06 | Distribución recomendada: App Store no listada (solo por enlace; pasa la revisión completa; el formulario de solicitud se manda tras el envío), sobre Custom Apps con Apple Business Manager y sobre ficha pública | Un cliente por VPS con una sola app; ver [[Preparación App Store]] |
| 2026-12-06 | El consentimiento de datos de IA se exige en el servidor (409 `ai_consent_required`); los datos de uso son opt-in | Guía 5.1.2(i) de App Review; ver [[Preparación App Store]] |
| 2026-12-06 | Isla dinámica / Live Activities descartadas por el dueño; las notificaciones push cubren el aviso | Decisión del dueño; ver [[App iOS nativa]] |
| 2026-12-06 | Sin reescritura nativa (Flutter/Kotlin); estrategia "híbrida plus": el núcleo sigue siendo web y se suman funciones nativas (push, compartir, widget, CallKit; Siri después) | Mantiene un solo código y las funciones nativas dan valor real; ver [[App iOS nativa]] |
| 2026-12-06 | Sin pull-to-refresh en la app iOS; en su lugar recuperación automática (reconectar y recargar datos al volver a primer plano tras más de 5 s y al volver la red; banner "Sin conexión · Reintentar" tras 5 s; recarga si muere el proceso web) | El chat es en vivo, el gesto choca con el scroll del chat, parece sitio web ante App Review 4.2 y el shell está bloqueado a propósito |
| 2026-12-06 | La llamada de voz en iOS es nativa: CallKit + WebRTC de Google; la app posee el audio y la web conserva la interfaz y las transcripciones por el puente `window.linkooCall`; requiere `UIBackgroundModes` con `audio` y `voip` | CallKit rechaza las solicitudes sin `voip`; permite llamar con pantalla bloqueada; ver [[Voz en vivo]] |
| 2026-12-06 | Por CallKit, excluir China continental en App Store Connect | Restricción de Apple para apps con CallKit |
| 2026-12-06 | Las notificaciones push solo ofrecen la acción de texto "Responder" (reply, question, failed, nudge, schedule con `threadId`); las aprobaciones nunca son accionables desde la notificación, ni las pruebas llevan categoría | Reafirma que solo el botón dentro de la app aprueba; ver [[Notificaciones push]] y [[App iOS nativa]] |
| 2026-12-06 | En pausa por ahora: atajo de Siri, texto completo del error en la llamada, STUN/TURN y interruptores de notificación por evento | El dueño no los necesita todavía; quedan en "Más adelante / en pausa" de [[Pendientes]]; ver [[App iOS nativa]] y [[Voz en vivo]] |
| 2026-12-06 | Cierre de sesión: todo en `main`, desplegado y validado en iPhone; GitHub solo con `main`. Versión 1.0 queda como decisión pendiente para 2026-12-07 (propuesta: `linkoo-v1.0.0-rc.1`, prefijo `linkoo-v` para no chocar con `nod-vX.Y.Z`) | Ver [[Pendientes]]; aún sin aprobación del dueño |
| 2026-12-24 | Robot fijo de fábrica; la versión animada queda detrás de Ajustes → General → Robot animado | Decisión del dueño; medido: con cada frase cambiaba el ancho del encabezado y se movían los mensajes; ver [[Avatar y header del chat]] |
| 2026-12-24 | La voz se transcribe siempre con idioma fijo (`NOD_LOCALE`, o `es-MX` si está vacío) | Reportado: notas en español entendidas en otro idioma; ver [[Voz en vivo]] |
| 2026-12-24 | Las fotos se reducen y convierten en el teléfono antes de subir, y todo lo descartado se avisa | El modelo no veía las fotos grandes ni HEIC y nadie lo decía; ver [[Fotos y adjuntos]] |
| 2026-12-24 | Las conexiones de apps (Composio) y la búsqueda web (Exa) se pueden apagar por variable; de fábrica siguen encendidas | Eran destinos heredados sin interruptor; apagarlos es decisión del dueño; ver [[Privacidad, telemetría y soporte]] |
| 2026-12-24 | La memoria no guarda criterios fiscales (tasas, deducibilidad, plazos, artículos) | Cambian; la respuesta debe salir del ERP o del asesor; ver [[Privacidad, telemetría y soporte]] |
| 2026-12-25 | La lista de herramientas de una conexión se vuelve a pedir en cuanto cambia su enlace con Linking Core o el servidor avisa; las demás conexiones siguen con 10 minutos | Tras aprobar el enlace, Linkoo tardaba unos 12 minutos en ver las consultas; ver [[Linking Core (conexión)]] |
| 2026-12-25 | Si el dueño pide recordar un criterio fiscal, Linkoo se niega con claridad y remite a la fuente fiscal revisada | «No se registraron cambios» se entendía como que sí lo recordaría; ver [[Privacidad, telemetría y soporte]] |
| 2026-12-25 | Linkoo no supone el género de nadie y, antes de que la persona escriba, usa el idioma de la interfaz (`NOD_LOCALE`). | Encargo de Jhon tras el laboratorio de Santi: el modelo escribió «tú misma» y las primeras ideas salían en inglés. |
| 2026-12-25 | Que a Linkoo le quitaron el permiso en Core lo escribe el servidor en la tarjeta, no el modelo | El modelo ofrecía enlazar otra vez sin decir por qué; ver [[Linking Core (conexión)]] |
| 2026-12-25 | Una cifra de Core solo sale si se leyó en ese turno, y eso lo decide el servidor, no el modelo; el aviso de permiso perdido va en la respuesta y ya no en la tarjeta | El paquete 05 no pasó: con el permiso quitado, el modelo repitió cifras de la conversación; ver [[Linking Core (conexión)]] |
| 2026-12-25 | `enlace_iniciar` siempre pide confirmación, sin permiso permanente | El modelo inició un enlace por su cuenta; ver [[Linking Core (conexión)]] |
| 2026-12-26 | Si un reporte y la consulta propia difieren por más de un centavo no se da ninguna cifra; la fuente del reporte la escribe el servidor | Decisión autorizada por la dirección técnica en el diseño del conector; ver [[Linking Core (conexión)]] |
| 2026-12-26 | Un desglose de comprobantes al que le falta un grupo vuelve una sola vez y nunca se retira; sus números son correctos | Autorizada por la dirección técnica (paquete 26); ver [[Linking Core (conexión)]] |
