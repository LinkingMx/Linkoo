---
tipo: modulo
estado: liberado
actualizado: 2026-12-24
tags: [linkoo, privacidad, telemetria, soporte]
---

# Privacidad, telemetría y soporte

Decisión del dueño: Linkoo no envía datos ni telemetría a n8n; los reportes de bug van al WhatsApp de soporte de Linking; los enlaces a comunidad, docs y legales se ocultan. Ver [[Decisiones]] y [[Mapa de cambios vs upstream]].

Commits: `d12eaf9`, `90d32e8`, `9a885ab`.

## Contrato de marca y soporte (`src/shared/brand.ts`)
- `brandName`, `brandCredit` ("by Nod"), `supportEmail`, `supportWhatsappUrl`, `supportWhatsappLink(text)`.
- `bugReportWhatsappLink(summary)`: antepone "Linkoo bug report:" y trunca a 1400 caracteres (`…`).
- `communityLinks`, `docsUrl`, `legalLinks` = `null` (ocultos hasta que Linking publique páginas propias). `showReportBug = true` (solo afecta a las superficies que quedan, no al header).
- El contacto es el "WhatsApp de soporte de Linking" (el número vive solo en el código).
- La copia dice "Linking support" en lugar de "Nod team" en bug report, encuesta y privacidad.

## Botón Report bug del header: quitado
Decisión del dueño: los clientes reportan directo a Linking. Se borró `src/web/components/feedback-discovery.tsx` (`FeedbackLauncher` y la pista "Help shape Linkoo"), sus props/estado en `chat.tsx` y `app.tsx`, el CSS en `feedback.css` y `chat.css` y la preferencia `nod.feedback.discovery.*` (`3f66f065`, `174cdb13`). El texto de `pages/onboarding/join.tsx` ahora dice que escriban al equipo de Linking.
Siguen presentes (no se quitaron; posible seguimiento en [[Pendientes]]): botón "Report bug" del marco de onboarding (`pages/onboarding/frame.tsx`, `showReportBug`), botón de la pantalla de error (`components/app-boundary.tsx`), `FeedbackDialog` del menú de escritorio y la herramienta del agente `bug_report_send` (abre WhatsApp).

## Flujo de reporte de bug
`src/server/turn-manage.ts`, `src/runtime/tools.ts` (`bug_report_send`) y `src/web/components/bug-report-card.tsx` abren el enlace de WhatsApp en vez de enviar a n8n.

## Defaults de n8n eliminados
- `src/server/composition.ts`: `NOD_TRACES_URL` y `NOD_ONBOARDING_EMAIL_URL` ya no tienen URL de n8n (`undefined`).
- `src/server/feedback-delivery.ts`: solo usa `NOD_FEEDBACK_URL`; sin destinatario "n8n".
- Onboarding: el formulario de email de novedades (`src/web/pages/onboarding/steps/join.tsx`) queda condicionado; teaser "More assistants" oculto.

## Enlaces a la app
`src/shared/app-links.ts` (`setAppOrigin`) se alimenta desde `src/server/config.ts` solo si `NOD_PUBLIC_URL` está definido explícitamente. Si no, los enlaces se omiten y queda solo la etiqueta (`channel-text.ts`, `presentation.ts`).

> [!warning] Cada VPS debe definir `NOD_PUBLIC_URL`
> Sin ella los mensajes salen sin enlaces a la app. Ver [[Entorno local y Docker]].

## Analítica
- PostHog apagado por defecto. Requiere `NOD_ANALYTICS_ENABLED=true` + `NOD_POSTHOG_KEY` + `NOD_POSTHOG_HOST` (`analyticsDestination` en `src/shared/analytics.ts`).
- `src/shared/posthog-host.json` quedó con valores placeholder; la clave de n8n se eliminó.
- Archivos: `src/server/analytics.ts`, `src/providers/posthog/analytics.ts`, `src/web/lib/analytics.ts`, `scripts/analytics-fixture.ts`.
- `src/web/components/data-sharing.tsx`: texto reescrito (defaults de Linkoo; borrado de datos se pide a Linking).

## Variables (solo nombres)
`deployment/self-host/.env.example`: `NOD_PUBLIC_URL`, `NOD_ANALYTICS_ENABLED`, `NOD_FEEDBACK_ENABLED`, `NOD_TRACES_URL`, `NOD_ONBOARDING_EMAIL_URL`. Opcionales: `NOD_POSTHOG_KEY`, `NOD_POSTHOG_HOST`, `NOD_FEEDBACK_URL`.

## Interruptores de salidas y memoria fiscal (2026-12-24)

> [!info] Estado
> Ejecutado en laboratorio con pruebas sintéticas. Sin instalar, sin probar en navegador ni contra Composio o Exa reales.

- `NOD_COMPOSIO_ENABLED` y `NOD_EXA_ENABLED`: vacío o `true` deja todo como estaba; `false` corta esas peticiones y Linkoo dice por qué; otro valor detiene el arranque.
- Al arrancar, el servidor escribe una línea con los destinos opcionales abiertos y cerrados, sin llaves (`src/server/outbound.ts`). No incluye modelos, voz normal, canales, Google Flights, sitios web ni apps conectadas directo.
- Con Composio apagado, desconectar una cuenta la quita de Linkoo pero no revoca el permiso en Composio: conviene desconectar antes de apagar.
- La memoria y las habilidades aprendidas rechazan criterios fiscales (`src/server/tax-criteria.ts`). Compara palabras: puede dejar pasar alguno o rechazar una nota inocente. No revisa lo que el dueño escribe en Ajustes → Memoria ni lo ya guardado.

## Lo que aún habla con n8n
- Composio: integraciones siguen vía n8n/Composio (`src/providers/composio/`, `src/server/integrations.ts`). Encendido de fábrica; se apaga con `NOD_COMPOSIO_ENABLED=false`.
- `src/providers/attribution.ts` y `src/server/documentation.ts` referencian `nod.n8n.io` (atribución/URL de docs).
- `src/server/onboarding-profile.ts`: mensajes de error aún mencionan un correo de privacidad de n8n.
- `.env.example` raíz conserva `NOD_FEEDBACK_URL` de n8n (solo ejemplo; el self-host lo desactiva).

> [!question] Inferencia
> No se auditó tráfico de red real; la lista sale de leer el código. Falta confirmar con captura de red qué peticiones salen hacia n8n o Composio. Ver [[Pendientes]].
