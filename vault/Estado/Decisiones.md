---
tipo: decisiones
actualizado: 2026-12-05
tags: [linkoo, decisiones]
---
# Decisiones

Registro fechado. Se agrega, no se borra. Si una decisión cambia, se agrega otra que la reemplaza.

| Fecha | Decisión | Por qué |
|---|---|---|
| 2026-12-05 | Un VPS por cliente + app móvil propia | Nod es de un solo dueño; aislamiento sin reescribirlo |
| 2026-12-05 | Nombre del producto y robot: **Linkoo**, "by Nod" visible | Marca Linking respetando Apache-2.0 |
| 2026-12-05 | `main` = último tag estable de n8n + cambios Linkoo; nunca el `main` de upstream | Estabilidad; ver [[Estrategia de fork y actualizaciones]] |
| 2026-12-05 | Marca vía tokens y capas `linking-*.css`, no editando CSS de upstream | Menos conflictos al actualizar |
| 2026-12-05 | Escritorio en pausa; foco en web | Ver [[Escritorio (en pausa)]] |
| 2026-12-05 | Cero datos/telemetría a n8n; reportes de bug al WhatsApp de Linking; ocultar links de comunidad, docs y legales | Privacidad del cliente; ver [[Privacidad, telemetría y soporte]] |
| 2026-12-05 | Avatar: solo inspiración de interacción de Muse iOS; look Linking | Identidad propia |
| 2026-12-05 | Header opción A "cabina con terminal": avatar + "Linkoo by Nod" + pastilla + `linkoo.log` + búsqueda y Report bug en una sola barra alineada al logo | Elegido por el dueño en el canvas de diseño |
| 2026-12-05 | Avatar animado con WebP animado; pruebas de IA primero con el modelo más barato y baja calidad | Costo controlado |
| 2026-12-05 | Interfaz en inglés por ahora | Consistencia con upstream; español pendiente |
| 2026-12-05 | Trabajo con enjambre de agentes Sonnet supervisados; Docker lo corre solo el supervisor | 4 GB de RAM en Docker Desktop |
| 2026-12-05 | Esta bóveda es la fuente de verdad; lo liberado se borra de [[Pendientes]] | Memoria persistente sin basura |
| 2026-12-05 | La bóveda vive en el repo (`nod/vault/`, `vault/` enlace simbólico en la raíz), no en la carpeta padre | Versionada y respaldada junto al código |
| 2026-12-05 | Toda actualización de la bóveda la hace un agente Sonnet dedicado | Orden y consistencia; pedido del dueño |
| 2026-12-05 | Cada actualización de la bóveda se commitea y se sube (rama `docs/...`, fast-forward a `main`, push) | La bóveda está en repo público |
| 2026-12-05 | Por ser pública, la bóveda nunca lleva secretos, teléfonos ni datos de clientes | Privacidad de clientes |
| 2026-12-05 | `origin` conserva solo `main` y ramas propias; se borraron las 46 ramas heredadas de n8n; se mantienen los tags `nod-v*` (para mergear releases de upstream) y `desktop-v*` | Repo limpio; ver [[Estrategia de fork y actualizaciones]] |
