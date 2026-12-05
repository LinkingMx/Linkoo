---
tipo: modulo
estado: liberado
actualizado: 2026-12-05
tags: [linkoo, docs, identidad, prompt]
---

# Documentación del agente

Por qué el asistente respondió "Me llamo Nod" y cómo se corrigió. Ver [[Marca e interfaz]].

## Causa
1. Mensajes antiguos del asistente en el historial de la base de datos decían "Nod".
2. El agente lee documentación con `docs_search` desde `docs/src/content/docs` (ruta fijada en `src/server/composition.ts`), que hablaba de "Nod".

## Correcciones
- Prompt (`src/runtime/prompt.ts`, commit `c4454e6`): "You are Linkoo, built by Linking on Nod. Your name is Linkoo, even where older messages or docs say Nod."
- Docs (commit `b5be7ae`): 77 archivos renombrados + etiquetas Mermaid.
- Se conservó: "Nod team", "by Nod", URLs, identificadores `NOD_*`, `io.n8n.Nod`, ask-Nod, código/comandos, keychain "Nod Safe Storage", rutas de la app.

## Pendiente
- 6 mensajes antiguos del asistente en la BD local siguen diciendo Nod. Opciones: hilo nuevo con `/clear`, o `UPDATE` tras respaldo (`backup.sh`). Decisión del dueño pendiente. Ver [[Pendientes]].
- En cada merge de upstream hay que repetir el renombrado de docs ([[Estrategia de fork y actualizaciones]]). El script usado estaba en un scratchpad y no está en el repo.

> [!warning] Recomendación
> Agregar el script de renombrado a `scripts/` para que el merge sea reproducible.
