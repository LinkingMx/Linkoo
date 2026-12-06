---
tipo: modulo
estado: en curso
actualizado: 2026-12-06
tags: [linkoo, ios, app-store]
---

# Preparación App Store

Auditoría de la app iOS contra las App Review Guidelines (actualizadas el 2026-10-16) y las correcciones liberadas el 2026-12-06 (`main`, `f97b695d`). El envío aún está bloqueado por pendientes de abajo. Relacionado: [[App iOS nativa]], [[Notificaciones push]].

## Correcciones liberadas
- **1.2 / 4.7.1 (contenido generado)**: "Reportar respuesta" en el menú de cada mensaje del asistente. `POST /api/reports`, tabla `content_reports` (`src/server/content-reports.ts`, `src/web/components/report-response.tsx`). Se entrega por la ruta de feedback si `NOD_FEEDBACK_URL` está configurada.
- **5.1.2(i) (datos a IA)**: pantalla "Antes de empezar" (`src/web/components/ai-consent.tsx`), `account_settings.ai_consent_at`. El servidor responde 409 `ai_consent_required` en chat, audio e interacciones web y en voz en vivo sin consentimiento; se otorga o retira en Ajustes. Los canales que no son web no cambian.
- **5.1.1(v) (borrar datos)**: "Eliminar mis datos" en Ajustes fuera del escritorio (`src/web/components/delete-data-dialog.tsx`, `src/server/delete-data.ts`, `POST /api/account/delete-data` con confirmación "ELIMINAR"). Desconecta apps, modelos y canales; vacía las tablas del dueño salvo una lista conservada; limpia sesiones, espacios y objetos. El servidor y el token se quedan.
- **Limpieza**: datos de uso apagados por defecto; "Abrir flujo de trabajo" en vez de "Open in n8n"; URL de ejemplo neutra; enlaces de privacidad y términos (`https://linking.com.mx/linkoo/privacidad` y `/terminos`, constantes en `src/shared/brand.ts` y en `ServerSetupView` de iOS); `ITSAppUsesNonExemptEncryption=false` en `ios/Info.plist`; borradores legales `docs/legal/aviso-de-privacidad-linkoo.md` y `docs/legal/terminos-linkoo.md` (los debe revisar un abogado).
- Menú de pulsación larga sin texto seleccionable en iOS.
- Pruebas: la suite completa tiene el mismo conjunto de fallos que la línea base (pruebas de entorno: navegador, sandbox, voz local, analítica); sin regresiones.

## Herramienta
Skill de usuario `apple-store-check` (`~/.claude/skills/apple-store-check`, fuera del repo): descarga las guías vigentes y audita la app.

## Distribución
Recomendada: **App Store no listada** (solo por enlace; pasa la revisión completa; el formulario se manda tras el envío). Se prefiere sobre Custom Apps con Apple Business Manager y sobre ficha pública. Ver [[Decisiones]].

## Pendiente
- Bloquea el envío: servidor demo + token para App Review (2.1); publicar privacidad y términos tras revisión legal; decidir cómo llegan los reportes a Linking.
- Subir 1.0 a TestFlight / App Store con la nota "para distribución no listada" y pedir la distribución no listada.
- 4.2: ya hay widget (validado por el dueño) y una pantalla nativa de Ajustes SwiftUI (validada; ver [[App iOS nativa]]), que refuerza el valor nativo; atajo de Siri en pausa. Por CallKit hay que excluir China continental en App Store Connect.
- "Eliminar mis datos" deja `dataRoot/codex`: verificar y borrar; reiniciar el servidor tras borrar.
- Lista completa en [[Pendientes]].
