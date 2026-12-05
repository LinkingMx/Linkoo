---
tipo: referencia
actualizado: 2026-12-05
tags: [linkoo, producto]
---
# Linkoo

Agente personal de **Linking**, fork de Nod (agente open source de n8n, Apache-2.0). Crédito visible "by Nod"; `LICENSE` y `NOTICE` de n8n se conservan.

| | |
|---|---|
| Repo | `nod/` → `github.com/LinkingMx/Linkoo` (`origin`) |
| Upstream | `n8n-io/nod` (`upstream`, push deshabilitado) |
| Base | tag `nod-v0.10.8` + commits Linkoo en `main` |
| Docs upstream | `https://nod.n8n.io/docs` |

## Modelo de despliegue
- Un VPS por cliente: Nod es de un solo dueño por servidor, así que cada cliente es una pila aislada. No se vuelve multi-usuario.
- Primer VPS ya desplegado, solo por Tailscale: ver [[Despliegue en VPS]].
- App móvil propia (futura) que habla con el `/api/*` interno de cada servidor: app y fork van fijados a la misma versión.

## Marca
- El asistente y el robot se llaman **Linkoo**. Identidad visual Linking "Arcade Paper". Detalle en [[Marca e interfaz]] y [[Avatar y header del chat]].
- Sin datos a n8n; soporte por WhatsApp de Linking. Ver [[Privacidad, telemetría y soporte]].

## Foco actual
Web (escritorio en pausa, ver [[Escritorio (en pausa)]]). Lo que falta en [[Pendientes]].
