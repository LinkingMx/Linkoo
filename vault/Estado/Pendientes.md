---
tipo: pendientes
actualizado: 2026-12-05
tags: [linkoo, pendientes]
---
# Pendientes

Fuente de verdad de lo que falta. **Al liberar algo a `main` de `origin`, se borra de esta lista** y se documenta en la nota del módulo.

## Bloqueado / espera al dueño
- [ ] **7 clips de IA del avatar** (pensando, trabajando, escribiendo, te espera, listo, error, sin conexión). Seedance 2.0 Mini 480p 4 s, ~3.5 créditos c/u (~25 total), autorizado por el dueño. Bloqueado por el clasificador de permisos: hace falta la regla `mcp__claude_ai_Higgsfield__generate_video_batch` activa (reiniciar sesión). Las imágenes de inicio ya están subidas a Higgsfield; las rutas locales están en el scratchpad de la sesión (se pierden al reiniciar la Mac: regenerables con `scripts/linkoo-mascot.sh`). Luego: convertir con `scripts/linkoo-mascot-anim.sh video … --pingpong`. Ver [[Avatar y header del chat]].
- [ ] **Historial con "Nod" en la base local**: 6 respuestas viejas del asistente dicen "Me llamo Nod". Opciones: hilo nuevo con `/clear`, o `UPDATE` tras `backup.sh`. Ver [[Documentación del agente]].

## Siguiente
- [ ] Revisar móvil (≤640 px) del header y avatar en emulación de dispositivo; el navegador de pruebas no se achica.
- [ ] Revisar todos los estados del avatar en vivo (trabajando con herramienta, esperando aprobación, sin conexión) y en modo oscuro.
- [ ] Fondos transparentes o por tema para los cuadros del avatar (el lila horneado se ve como caja en modo oscuro).
- [ ] Llevar el script de renombre de docs (`Nod` → `Linkoo`) a `scripts/` para repetirlo en cada merge de upstream.
- [ ] Cada VPS debe definir `NOD_PUBLIC_URL` para que haya links a la app en Telegram/WhatsApp. Ver [[Privacidad, telemetría y soporte]].

- [ ] Borrar `src/server/turn-manage.ts.bak`, commiteado por error en `9a885ab`.
- [ ] Restos de n8n: `NOD_FEEDBACK_URL` de n8n en el `.env.example` de la raíz; correo de privacidad de n8n en mensajes de `src/server/onboarding-profile.ts`; links `nod.n8n.io` en `src/providers/attribution.ts`; Composio sigue vía n8n. Ver [[Privacidad, telemetría y soporte]].

## Después
- [ ] Interfaz en español (hoy inglés).
- [ ] Integración privada con el MCP del ERP.
- [ ] Avatar: lip-sync con voz, outfits diarios, tocar el avatar para abrir un menú.
- [ ] App móvil propia por cliente.
- [ ] Escritorio: ver pendientes en [[Escritorio (en pausa)]].
