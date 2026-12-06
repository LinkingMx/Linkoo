---
tipo: modulo
estado: liberado
actualizado: 2026-12-06
tags: [linkoo, ios, push, apns]
---

# Notificaciones push

Push nativo en iPhone por APNs, liberado el 2026-12-06 (en `main`, `f97b695d`) y desplegado en el VPS del dueño. Verificado de punta a punta en el iPhone del dueño (entorno sandbox). Relacionado: [[App iOS nativa]], [[Preparación App Store]], [[Despliegue en VPS]].

## Servidor
- Puerto `src/ports/push.ts` (`PushProvider`).
- `src/providers/apns/token.ts`: JWT ES256 con caché de 50 min. `src/providers/apns/push.ts`: envío con `node:http2`; host sandbox o producción según el dispositivo.
- `src/server/push.ts`: tabla `push_devices` y rutas `GET /api/push/status`, `POST/PATCH/DELETE /api/push/devices`, `POST /api/push/test`.
- Escucha `turnSettled`. Tipos: aprobación, pregunta, respuesta, falla, programación y recordatorio (`nudge`).
- No envía push en turnos que vienen de Telegram o WhatsApp, en voz en vivo, en mensajes de `channel_outbox` ni en horas de silencio. Borra los tokens que Apple marca como no registrados.
- Variables de entorno: `NOD_APNS_KEY` o `NOD_APNS_KEY_FILE`, `NOD_APNS_KEY_ID`, `NOD_APNS_TEAM_ID`, `NOD_APNS_TOPIC`. Los valores viven solo en el `.env` del VPS, nunca en el repo.

## Web
- `src/web/lib/native-push.ts` y `src/web/components/native-push-settings.tsx`: "Notificaciones en este iPhone", "Mostrar el texto de los mensajes" (vista previa opt-in) y "Enviar notificación de prueba".
- Paso de notificaciones en el onboarding de la app. Tocar el aviso abre el mensaje (`nod:focus-message`).

## Reglas
- Texto genérico por defecto; la vista previa es opt-in por dispositivo (el contenido pasa por Apple).
- Sin botones de acción: las aprobaciones se resuelven solo con el botón dentro de la app.
- Ver [[Decisiones]] (2026-12-06).

## Pendiente
- **Antes del primer VPS de cliente**: relay central de Linking que guarde la llave APNs (una llave sirve para todas las apps; si se filtra hay que rotarla en todos los servidores).
- Revisar: posible doble push cuando un turno pasa a tarea; no hay push al esperar credenciales (`waiting_reason='credentials'`); los fallos de envío (`logFailure`) no se ven desde el listener de `turnSettled`.
- Ver [[Pendientes]].
