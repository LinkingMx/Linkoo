---
tipo: modulo
estado: liberado
actualizado: 2026-12-25
tags: [linkoo, i18n, es-mx, ui]
---

# Interfaz en español (es-MX)

Interfaz completa en español latinoamericano (~2,900 textos), liberada el 2026-12-05/06 en `main` y desplegada en el VPS (con respaldo antes de cada despliegue). Contexto: [[Marca e interfaz]], [[Estrategia de fork y actualizaciones]].

## Mecanismo
- `src/shared/i18n.ts`: `t` (texto), `tc` (con contexto), `tn` (plurales). **El inglés es la llave**: si falta la traducción, se muestra el inglés.
- Diccionario en `src/shared/locales/es-MX/*.ts`: una parte por área, más `approvals.ts`, `server.ts` y `shared.ts`.
- Idioma por la variable `NOD_LOCALE` (`es-MX`; vacío = inglés). El servidor sirve `/locale.js`, que fija `<html lang>` antes de cargar la app.
- Fechas, horas y números en formato mexicano con `displayLocale()` en `src/web/lib/date-format.ts`.
- `tests/i18n.test.ts` falla si un texto envuelto no tiene traducción.

## Regla de oro
Solo se traduce lo que se **muestra**. Lo que el código compara, guarda, parsea o manda al modelo queda en inglés: títulos y verbos de aprobación, respuestas `Approve`/`Cancel`, encabezados de importación de memoria, etiquetas de secciones de ajustes (como id) y prompts del modelo. Las aprobaciones siguen exigiendo el botón; la voz o un "sí" no aprueba.

## Glosario
Ajustes, Bóveda, Programaciones, Habilidades, Accesos (logins), Sobre ti, Aprendizajes, Descartados (let go), Falla (bug), Registros de diagnóstico (traces), Aprobar / Rechazar. Trato de tú.

La muestra de voz de Ajustes ahora dice "Hola, soy Linkoo…" (antes "nod").

## Verificación
Suite completa en el VPS y en la Mac. En inglés: las mismas 14 fallas que `main` antes (navegador/sandbox, preexistentes). En es-MX: 24 fallas extra, todas aserciones de texto en inglés, ninguna de lógica.

## Kit de actualización de upstream
Para que la traducción y la marca persistan al traer releases de n8n:
- `scripts/linkoo-upgrade.sh <tag>`: crea la rama `upgrade/<tag>`, activa `git rerere`, clasifica conflictos; `--continue` corre lint, pruebas y auditoría.
- `scripts/linkoo-i18n-audit.ts`: textos faltantes, llaves obsoletas, textos sin envolver; `--since <ref>`.
- `tests/linkoo-brand.test.ts`: `linking.css` al final, `/locale.js`, paleta Linking, `productName`/bundle id, `NOTICE`.
- Simulacro contra `upstream/main` (37 commits): 13 archivos / 16 bloques en conflicto, 29 textos nuevos detectados y traducidos. Limitación: el auditor no ve mapas de etiquetas a nivel módulo; hay que leer las páginas nuevas.

## Bienvenida (2026-12-25)
El primer mensaje del chat (`welcomeGreeting` en `src/server/onboarding-suggestions.ts`) salía en inglés con `NOD_LOCALE=es-MX` porque el texto no pasaba por `t()` (visto por Santi en laboratorio). Ahora sale en español; en inglés no cambia. Visto en español en laboratorio e instalado en el Nod (ejecutado por Santi). Los mensajes ya guardados no se traducen.

## Primer arranque (2026-12-25)
- El mensaje de ideas salía casi todo en inglés: a los modelos se les pedía escribir en inglés hasta que el dueño escribiera, y las ideas fijas no pasaban por `t()` (visto por Santi, causa inspeccionada).
- Ahora el idioma antes del primer mensaje sale de `NOD_LOCALE` (`interfaceLanguage` en `src/shared/i18n.ts`). También salen en español las ideas fijas, la línea de avance mientras las prepara, las ofertas de los primeros días y la nota de memoria con las respuestas del inicio.
- Las ideas se guardan en el idioma en que se crearon: al tocar una, se manda ese mismo texto.
- Género: el modelo dijo «que tienes que teclear tú misma». La frase no era nuestra. Ahora se le indica no suponer el género de nadie (`neutralWording` en `src/shared/conversation-style.ts`).
- Estado: ejecutado con pruebas y modelo simulado; instalado en el Nod (ejecutado por Santi, 2026-12-25). Falta ver la redacción con un modelo real: la indicación reduce el riesgo, no lo elimina.

## Primer arranque de la app de escritorio (paquete 07, 2026-12-25)
Ejecutado con pruebas y ventana simulada; sin ver en la app real. El servidor del Nod lleva el paquete 07; la app de escritorio no se ha armado con él.
- La primera configuración, la conexión a un servidor y el reporte de fallas de arranque salen en español cuando el sistema está en español (`es` o `es-*`). En los demás idiomas siguen en inglés. El idioma sale del sistema porque ahí todavía no hay servidor que mande `NOD_LOCALE` (`desktop/ui/locale.ts`).
- Textos en `src/shared/locales/es-MX/desktop.ts`. `tests/i18n.test.ts` ya revisa también `desktop/ui`.
- El botón de reintento del chat manda «Continuar» en lugar de `Continue`. Se revisó el servidor, el motor y las pruebas: nada compara ese texto (inspeccionado).
- Siguen en inglés: los menús, diálogos y avisos propios del sistema (`desktop/main`), los mensajes con código técnico variable y los errores muy técnicos del Runtime.
- El motor local recibe el idioma de la ventana (paquete 08, `desktop/main/main.mjs`; ejecutado con ventana simulada, sin instalar): si el sistema está en español, `NOD_LOCALE` lleva ese idioma. Si `NOD_LOCALE` ya viene definida, manda ella. En otros idiomas no se pasa nada y todo sigue igual.

## Límites conocidos
Títulos de aprobación generados por apps conectadas o por el modelo siguen en inglés (solo se traduce el verbo del botón); páginas nuevas de upstream requieren traducción al actualizar; `docs/` sigue en inglés. Ver [[Pendientes]].

## Recursos
El trabajo usó muchos agentes Sonnet y Haiku (sin cifra exacta disponible).
