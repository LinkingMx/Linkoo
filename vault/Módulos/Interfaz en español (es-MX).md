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
Solo se traduce lo que se **muestra**. Lo que el código compara, guarda, parsea o manda al modelo queda en inglés: títulos y verbos de aprobación, respuestas `Approve`/`Cancel`, `Continue`, encabezados de importación de memoria, etiquetas de secciones de ajustes (como id) y prompts del modelo. Las aprobaciones siguen exigiendo el botón; la voz o un "sí" no aprueba.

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
El primer mensaje del chat (`welcomeGreeting` en `src/server/onboarding-suggestions.ts`) salía en inglés con `NOD_LOCALE=es-MX` porque el texto no pasaba por `t()` (visto por Santi en laboratorio). Ahora sale en español; en inglés no cambia. Ejecutado con pruebas, sin instalar. Los mensajes ya guardados no se traducen.
Sigue en inglés el mensaje de ideas que llega después si el dueño aún no escribe (`src/server/onboarding-suggestions.ts`): fuera del encargo. Inspeccionado. Ver [[Pendientes]].

## Límites conocidos
Títulos de aprobación generados por apps conectadas o por el modelo siguen en inglés (solo se traduce el verbo del botón); páginas nuevas de upstream requieren traducción al actualizar; `docs/` sigue en inglés. Ver [[Pendientes]].

## Recursos
El trabajo usó muchos agentes Sonnet y Haiku (sin cifra exacta disponible).
