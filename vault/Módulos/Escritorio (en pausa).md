---
tipo: modulo
estado: en pausa
actualizado: 2026-12-05
tags: [linkoo, escritorio, electron]
---

# Escritorio (en pausa)

App de escritorio basada en Electron (`nod/desktop/`, `electron` 45.5.0, `productName` Linkoo). Pausada por decisión del 2026-12-05: el foco es la web ([[Decisiones]], [[Pendientes]]).

## Estado actual
- `productName` Linkoo, bundle id `mx.linking.linkoo`.
- Actualizaciones solo desde releases de `LinkingMx/Linkoo`, nunca del Nod oficial (`desktop/main/updates.mjs`, `desktop/scripts/build-app.mjs`).
- Cambios en `3658d8f`.
- Código: `desktop/main/`, `desktop/scripts/`, `desktop/test/`.

## Pendiente antes de retomar
- Identidad interna (carpeta de datos `nod`, VM, caché) colisiona con Nod oficial si ambos están en la misma Mac.
- Instaladores Windows y Linux.
- Firma Apple propia.
- Releases propios.

## Pruebas
Línea base ~37 fallos en `desktop/test/*.test.mjs` (scripts de release); no son regresiones. Ver [[Pruebas y checks]].

Relacionado: [[Marca e interfaz]], [[Estrategia de fork y actualizaciones]].
