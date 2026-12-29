---
tipo: pendientes
actualizado: 2026-12-25
tags: [linkoo, pendientes]
---
# Pendientes

Fuente de verdad de lo que falta. **Al liberar algo a `main` de `origin`, se borra de esta lista** y se documenta en la nota del módulo.

## Decisión para mañana: versión 1.0 (nuevo, 2026-12-07)
Sesión cerrada el 2026-12-06 por el dueño: todo fusionado en `main`, desplegado (VPS en `main`), validado en iPhone; GitHub solo tiene `main`; sin worktrees ni agentes abiertos. Lo siguiente aún NO está hecho.
- [ ] **Decidir versión 1.0.** Propuesta: etiqueta `linkoo-v1.0.0-rc.1` en `main` ahora y versión 1.0 (build 1) en la app iOS. Las etiquetas de Linkoo usan el prefijo `linkoo-v` para no chocar con las de upstream `nod-vX.Y.Z`.
  - Criterios para 1.0.0 final: (1) build Release (APNs de producción, sin detalle de error DEBUG) en TestFlight y prueba de humo de chat, compartir, widget, llamada y push; (2) instalación limpia en un VPS nuevo siguiendo la guía + prueba de respaldo/restauración; (3) relay central de APNs de Linking.
  - Para publicar en App Store además: páginas legales publicadas tras revisión del abogado, decisión de entrega de reportes de contenido, servidor demo + token para el revisor, excluir China continental, repetir apple-store-check; y suite de pruebas completa en `main` contra la línea base.
  - Siguiente paso sugerido: etiquetar rc.1 (falta aprobación del dueño) y luego build Release a TestFlight. Ver [[Preparación App Store]].

## Bloqueado / espera al dueño
- [ ] **Historial con "Nod" en la base local**: 6 respuestas viejas del asistente dicen "Me llamo Nod". Opciones: hilo nuevo con `/clear`, o `UPDATE` tras `backup.sh`. Ver [[Documentación del agente]].

## Siguiente
- [ ] **Firmar el riesgo de términos de OpenAI** para la voz en vivo (depende de endpoints experimentales de Codex realtime, no documentados) antes de activar `NOD_VOICE_LIVE=1` en clientes. Ver [[Voz en vivo]].
- [ ] Voz en vivo, por comprobar (aún NO confirmado): que decir "sí" por voz no aprueba una acción (solo el botón en pantalla). Ver [[Voz en vivo]].
- [ ] Voz en vivo, por comprobar (aún NO confirmado): que la burbuja del chat muestre las palabras literales del dueño. Ver [[Voz en vivo]].
- [ ] Voz en vivo: `appendSpeech` puede interrumpir audio que aún suena (no hay señal de "terminó de hablar"). Ver [[Voz en vivo]].
- [ ] Voz en vivo: tareas fallidas o canceladas no se anuncian por voz, y una tarea que hace una pregunta tampoco se habla.
- [ ] Voz en vivo: verificar la forma de onda del audio remoto en Safari iOS.
- [ ] Voz en vivo: 404 transitorio "realtime websocket handshake failed" tras muchas llamadas rápidas; investigar.
- [ ] Voz en vivo: preguntas abiertas: duración máxima, `cancel_agent` por voz, estados de mascota `listening`/`speaking`.
- [ ] Robot fijo, voz en español y fotos (2026-12-24): probar en un iPhone real antes de darlo por liberado. Ver [[Avatar y header del chat]], [[Voz en vivo]] y [[Fotos y adjuntos]].
- [ ] Interruptores de salidas y memoria sin criterios fiscales (2026-12-24): instalado en el Nod con las dos salidas encendidas (ejecutado por Santi, 2026-12-25). Falta decidir si se apagan en cada servidor y si se revisan las notas ya guardadas. Ver [[Privacidad, telemetría y soporte]].
- [ ] Enlace con Core sin espera, negativa fiscal clara y bienvenida en español (2026-12-25): validado de forma independiente en laboratorio, una corrida, también al quitar el enlace; instalado en el Nod (ejecutado por Santi). Falta: preguntar más de una vez, otras formas de pedir un criterio fiscal o mezclado con una preferencia, varias razones sociales, pantalla, escritorio y iPhone, y enlazar desde el Nod. Ver [[Linking Core (conexión)]].
- [ ] Primer arranque en español y sin suponer género (2026-12-25): instalado en el Nod (ejecutado por Santi). Falta ver las ideas del primer arranque con un modelo real. Ver [[Interfaz en español (es-MX)]].
- [ ] Cifras de Core solo con lectura del turno, aviso en la respuesta y enlace solo con un sí (paquete 06, 2026-12-25): ejecutado por Santi en laboratorio con un modelo real y Core, un intento, e instalado en el Nod; incluye el paquete 05. Falta: permiso vencido, segundo intento, celular, voz, tareas programadas y ensayar el regreso. La hora con su zona y las direcciones inventadas van en el paquete 07. Ver [[Linking Core (conexión)]].
- [ ] ERP Linkoo Beta 2.25: instalada en beta 2 por Santi el 2026-12-25, con un corte de 77 segundos (reportado). Resultado de su revisión en pantalla: desconocido.
- [ ] Nod: probar sesión, conversación, memoria, voz, fotos y avisos con los paquetes 02 a 04, y ensayar el regreso a la versión anterior. Ver [[Linking Core (conexión)]].
- [ ] Direcciones y horas comprobadas (paquete 07, 2026-12-25): ejecutado por Santi en laboratorio con un modelo real y Core, un intento, e instalado en el Nod. Falta: ver al servidor corregir una dirección inventada por un modelo real (el modelo se negó solo, 0 correcciones) y ensayar el regreso. Ver [[Linking Core (conexión)]].
- [ ] Quién le debe a quién en los saldos de Core (paquete 08, 2026-12-25): ejecutado por Santi en laboratorio con un modelo real, 0 inversiones en 10 conversaciones; no instalado en el Nod. Falta: partes relacionadas, controversias, anticipos, otra fecha de corte, celular y voz. Ver [[Linking Core (conexión)]].
- [ ] La hora de una lectura con su zona, y quién le debe a quién en una tarjeta (paquete 09, 2026-12-25): ejecutado con pruebas y modelo simulado, sin instalar. Falta verlo con un modelo real. Ver [[Linking Core (conexión)]].
- [ ] Reportes guardados y biblioteca legal de Core (paquete 27, 2026-12-26): ejecutado con modelo simulado; falta un modelo real con Core y ERP de laboratorio. Ver [[Linking Core (conexión)]].
- [ ] Desglose de comprobantes con todos sus grupos y respuesta sin hablar de correcciones (paquete 26, 2026-12-26): ejecutado con modelo simulado; falta un modelo real. Ver [[Linking Core (conexión)]].
- [ ] Palabras de los comprobantes y respuesta descartada (paquete 28, 2026-12-26): solo cambia la instrucción al modelo; falta un modelo real. Ver [[Linking Core (conexión)]].
- [ ] App de escritorio en español (paquete 07, 2026-12-25): la primera configuración ya se traduce, ejecutado con ventana simulada. El motor local ya recibe el idioma (paquete 08, ejecutado con ventana simulada, sin instalar). Falta verlo en Mac, Windows y Linux, y traducir menús y diálogos del sistema. Ver [[Interfaz en español (es-MX)]].
- [ ] Probar la búsqueda con Exa abierto y capturar el primer segundo del arranque. Ver [[Privacidad, telemetría y soporte]].
- [ ] Voz: transcribir una nota real en español con el proveedor en uso; todo lo probado es simulado. Ver [[Voz en vivo]].
- [ ] Fotos, app iOS (`MediaPicker.swift`): las fotos que no se pueden leer se omiten en silencio, y un PNG transparente puede quedar con fondo negro. Requiere compilar iOS. Ver [[Fotos y adjuntos]].
- [ ] Fotos: una foto chica con orientación EXIF viaja sin tocarse; si el modelo ignora EXIF la verá girada. Ver [[Fotos y adjuntos]].
- [ ] Pruebas de navegador (`tests/e2e-harness.ts`): fallan desde antes porque nadie acepta el consentimiento de IA (409 `ai_consent_required`).
- [ ] Opcional: decidir si quitar los Report bug restantes (onboarding, pantalla de error, menú de escritorio). Ver [[Privacidad, telemetría y soporte]].
- [ ] Los clips del avatar ya están aprobados por el dueño (2026-12-05, tras verlos en vivo, sin ver todos los estados). Falta comprobar los estados difíciles de provocar (esperando aprobación, error, sin conexión). Ver [[Avatar y header del chat]].
- [ ] Llevar el script de renombre de docs (`Nod` → `Linkoo`) a `scripts/` para repetirlo en cada merge de upstream.
- [ ] Cada VPS nuevo debe definir `NOD_PUBLIC_URL` para que haya links a la app en Telegram/WhatsApp (ya hecho en el primer VPS). Ver [[Privacidad, telemetría y soporte]] y [[Despliegue en VPS]].
- [ ] Endurecer el VPS (SSH solo con llave, UFW/`DOCKER-USER`) antes de datos de clientes. Ver [[Despliegue en VPS]].
- [ ] Separar Linkoo de otro agente que tiene root en el VPS antes de datos de clientes.
- [ ] Probar reinicio del VPS: que vuelvan la app y el sidecar de Tailscale (requiere autorización del dueño).

- [ ] Respuestas suaves: el primer mensaje de un hilo nuevo y vacío no tiene animación de entrada. Ver [[Marca e interfaz]].
- [ ] Respuestas suaves: no hay fundido cruzado entre el indicador de trabajo y la respuesta. Ver [[Marca e interfaz]].
- [ ] Opcional: fundido sutil en las palabras recién reveladas (requiere markup por `span` en el render de Markdown). Ver [[Marca e interfaz]].
- [ ] Restos de n8n: `NOD_FEEDBACK_URL` de n8n en el `.env.example` de la raíz; correo de privacidad de n8n en mensajes de `src/server/onboarding-profile.ts`; links `nod.n8n.io` en `src/providers/attribution.ts`; Composio sigue vía n8n. Ver [[Privacidad, telemetría y soporte]].

## App Store y push (nuevo, 2026-12-06)
Ver [[Preparación App Store]] y [[Notificaciones push]].
- [ ] **BLOQUEA el envío**: servidor demo + token para App Review (guía 2.1).
- [ ] **BLOQUEA el envío**: publicar las páginas de privacidad y términos en las URL de linking.com.mx tras revisión de un abogado (borradores en `docs/legal/`).
- [ ] **BLOQUEA el envío**: decidir cómo llegan a Linking los reportes de contenido (correo a hola@linking.com.mx o servicio central de Linking).
- [ ] **BLOQUEA el primer VPS de cliente**: relay central de Linking que guarde la llave APNs.
- [ ] Subir 1.0 a TestFlight / App Store con nota de revisión "para distribución no listada" y luego pedir la distribución no listada.
- [ ] Excluir China continental de las regiones de venta en App Store Connect (la app usa CallKit). Ver [[Preparación App Store]].
- [ ] Revisar tras usar: posible doble push cuando un turno pasa a tarea; no se envía push al esperar credenciales (`waiting_reason='credentials'`); "Eliminar mis datos" deja `dataRoot/codex` (puede tener el acceso de ChatGPT): verificar y borrar; se recomienda reiniciar el servidor tras borrar datos.
- [ ] Los fallos de envío de push (`logFailure`) no se ven desde el listener de `turnSettled`: agregar log visible si hace falta depurar.
- [ ] Verificar push real: pedir algo a Linkoo, salir de la app y confirmar que llega 'Linkoo te respondió' y que al tocarlo abre ese mensaje (la prueba manual y la directa a Apple sí llegaron; el aviso de una respuesta real aún no se confirmó).
- [ ] Probar en el iPhone los arreglos de App Store: pantalla 'Antes de empezar', 'Reportar respuesta' (menú al dejar oprimido), Ajustes → permiso de IA y 'Eliminar mis datos' (no confirmar en el Linkoo real), enlace 'Aviso de privacidad' en 'Conecta tu Linkoo'.
- [ ] El dueño: borrar el archivo .p8 de Descargas de la Mac y guardarlo en su gestor de contraseñas.

## App iOS y español
- [ ] Código QR para conectar el servidor en "Conecta tu Linkoo". Ver [[App iOS nativa]].
- [ ] Confirmar vibración al recibir una respuesta. Ver [[App iOS nativa]].
- [ ] Revisar textos en inglés que el dueño encuentre en uso. Ver [[Interfaz en español (es-MX)]].
- [ ] Títulos de aprobación dinámicos (de apps conectadas o del modelo) siguen en inglés. Ver [[Interfaz en español (es-MX)]].
- [ ] Opcional: traducir `docs/`. Ver [[Interfaz en español (es-MX)]].
- [ ] Al actualizar upstream, traducir las páginas nuevas (el auditor no ve mapas de etiquetas a nivel módulo).

## Después
- [ ] Integración privada con el MCP del ERP.
- [ ] Base de conocimiento del negocio (patrón "LLM Wiki" de Karpathy: https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f). Guardado como pendiente por el dueño, no iniciado.
  - Idea: en vez de buscar en documentos crudos cada vez (RAG), Linkoo compila y mantiene una wiki en markdown enlazada por cliente: procesos, productos, clientes, políticas, minutas, después datos del ERP. Al recibir una fuente: la lee, actualiza páginas de temas/entidades, marca contradicciones y mantiene el índice.
  - Diferente de la memoria actual (solo lo que dijo el dueño sobre sí mismo, 256 KB) y del Vault (contraseñas). Va separada de ambas.
  - Riesgos: (1) seguridad: lo que viene de fuentes es dato no confiable; las páginas de la wiki nunca autorizan acciones ni entran a la memoria del dueño; (2) precisión: conservar fuentes originales, citar página y fuente, verificar contra el original en cifras y fechas; (3) privacidad: vive en el VPS del cliente, nunca en el repo.
  - Arranque propuesto sin código: una skill nueva "base de conocimiento" (en `src/runtime/skills/`) + carpeta `conocimiento/` con `fuentes/`, `wiki/`, `index.md` y `registro.md`, usando las herramientas de archivos existentes; probar con un cliente interno. Después: pantalla para navegarla, búsqueda cuando el índice no alcance, conexión con el MCP del ERP (pendiente de arriba).
- [ ] Avatar: lip-sync con voz, outfits diarios, tocar el avatar para abrir un menú.
- [ ] Escritorio: ver pendientes en [[Escritorio (en pausa)]].

## En pausa (móvil)
Por decisión del dueño (2026-12-05) lo móvil queda en pausa: se considera suficiente por ahora y el foco está en lo demás. No se borra; se retoma solo si el dueño lo pide. Ver [[Decisiones]].
- [ ] Header móvil (liberado y verificado a ~556 px): falta revisar 320 y 375 px con las 3 acciones (la tercera podría envolver) y el orden de tabulación (acciones antes que menú en el DOM). Ver [[Avatar y header del chat]].
- [ ] **¿Ícono de app (PWA) en variante oscura?** Los PNG de pantalla de inicio no pueden seguir el tema; hoy son la variante clara (cumple el brand book). Se puede hacer una variante oscura (contorno blanco, pantalla oscura, como la referencia de marca) si el dueño la quiere. Ver [[Marca e interfaz]].

## Más adelante / en pausa
Por decisión del dueño (2026-12-06) no hacen falta por ahora; se retoman solo si el dueño lo pide. Ver [[Decisiones]].
- [ ] Atajo de Siri. Ver [[App iOS nativa]].
- [ ] Llamada nativa: mostrar el texto completo del error en la barra de llamada (hoy se trunca con "…"). Ver [[Voz en vivo]].
- [ ] Llamada nativa: servidores STUN/TURN (hoy no hay ICE servers; funciona, pero puede fallar en redes restrictivas). Ver [[Voz en vivo]].
- [ ] Interruptores de notificación por tipo de evento en Ajustes nativos (requiere cambio en el servidor, que hoy solo guarda horas de silencio). Ver [[App iOS nativa]].
