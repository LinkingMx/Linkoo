---
tipo: indice
actualizado: 2026-12-24
tags: [linkoo]
---
# Inicio

Fuente de verdad de **Linkoo**: avances, pendientes, decisiones y cambios. El código vive en `nod/` (repo `LinkingMx/Linkoo`); esta bóveda explica el porqué y el estado. Vive en `vault/` dentro del repo (público): `vault/` en la raíz es un enlace simbólico a `nod/vault/`.

## Estado
- [[Pendientes]]: lo que falta, en curso e ideas. Lo liberado se borra de aquí.
- [[Decisiones]]: decisiones tomadas y su razón (no se borran).

## Proyecto
- [[Linkoo]]: qué es, modelo de despliegue, marca.
- [[Stack y tecnología]]
- [[Entorno local y Docker]]
- [[Despliegue en VPS]]: primer VPS, solo por Tailscale.
- [[Pruebas y checks]]

## Fork
- [[Estrategia de fork y actualizaciones]]: cómo traer releases de n8n sin romper lo nuestro.
- [[Mapa de cambios vs upstream]]: qué tocamos y su riesgo de conflicto.

## Módulos
- [[Marca e interfaz]]
- [[PWA y teclado móvil]]: teclado nativo en la PWA de iPhone (liberado).
- [[App iOS nativa]]: envoltura WKWebView, hápticos, teclado suave, conexión al servidor (liberado).
- [[Notificaciones push]]: push nativo por APNs (liberado).
- [[Preparación App Store]]: auditoría de App Review y correcciones; envío pendiente.
- [[Interfaz en español (es-MX)]]: traducción completa y kit de actualización (liberado).
- [[Privacidad, telemetría y soporte]]
- [[Avatar y header del chat]]
- [[Documentación del agente]]
- [[Escritorio (en pausa)]]
- [[Fotos y adjuntos]]: fotos de iPhone legibles para el modelo y avisos de lo descartado (en laboratorio).
- [[Linking Core (conexión)]]: enlace con Core y lista de herramientas al momento (laboratorio).
- [[Voz en vivo]]: llamadas de voz en tiempo real con Linkoo (liberado).

## Protocolo (agentes y humanos)
1. Al empezar una sesión: leer [[Pendientes]] y [[Decisiones]].
2. Al liberar algo (en `main` de `origin`): **borrarlo de [[Pendientes]]** y actualizar la nota del módulo y su `actualizado:`.
3. Decisión nueva y no obvia: una línea fechada en [[Decisiones]].
4. Sin notas sueltas: solo las de este índice. Si hace falta una nota nueva, se enlaza aquí en la misma edición.
5. Español, wikilinks, rutas en `código`. Inferencias como `> [!question] Inferencia`. Nunca secretos, valores de `.env`, teléfonos ni datos de clientes: la bóveda es **pública** (repo `LinkingMx/Linkoo`).
6. Toda actualización de la bóveda la hace un agente Sonnet dedicado.
7. Cada actualización se commitea y se sube: rama `docs/...` desde `main`, fast-forward a `main` y push a `origin`. `vault/.gitignore` excluye workspace, caché y papelera de Obsidian.
