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
| 2026-12-05 | `origin` conserva solo `main` y ramas propias; se borraron las 46 ramas heredadas de n8n; se mantienen los tags `nod-v*` (para mergear releases de upstream) (los `desktop-v*` se borraron después, ver abajo) | Repo limpio; ver [[Estrategia de fork y actualizaciones]] |
| 2026-12-05 | Quitar el botón Report bug del header del chat: los clientes reportan directo a Linking | Decisión del dueño; ver [[Privacidad, telemetría y soporte]] |
| 2026-12-05 | Páginas y documentos del agente siguen el estilo de la casa Linkoo por defecto (salvo que el usuario pida otro) | Coherencia de marca; el visor Markdown se veía genérico; ver [[Marca e interfaz]] |
| 2026-12-05 | Borrar los 17 tags `desktop-v*` de origin y local (con aprobación del dueño); se conservan los `nod-v*` | Escritorio en pausa; repo limpio |
| 2026-12-05 | Header móvil inspirado en Muse con mascota grande (72 px) y nombre + pastilla siempre visibles | Interacción de Muse, look Linking; ver [[Avatar y header del chat]] |
| 2026-12-05 | Mascota transparente quitando el fondo de los assets existentes (`scripts/linkoo-mascot-key.py`) en lugar de regenerar con Higgsfield | El dueño pidió evitar regenerar (coste y deriva de identidad); ver [[Avatar y header del chat]] |
| 2026-12-05 | La pantalla del ícono del robot pixel es siempre oscura (blanco contorno, pantalla oscura, ojos y rayos rosas), también en modo oscuro | Debe coincidir con el brand book; token `--brand-screen`, ver [[Marca e interfaz]] |
| 2026-12-05 | Móvil en pausa por ahora; foco en lo demás | El dueño considera que lo móvil está suficientemente bien por ahora; los pendientes móviles quedan en [[Pendientes]] bajo "En pausa (móvil)" |
| 2026-12-05 | Voz en vivo usará la suscripción ChatGPT de cada cliente (como Becky), con prueba previa (Fase 0); alternativas: broker Codex CLI o API key | Evitar cobro por uso; requiere que el dueño firme el riesgo de términos de OpenAI antes de activarlo con clientes; ver [[Voz en vivo (plan)]] |
| 2026-12-05 | Aprobaciones durante una llamada: la voz avisa y se aprueba con el botón en pantalla; la voz nunca aprueba | Mantiene la regla de seguridad: solo una acción explícita del dueño autoriza; ver [[Voz en vivo (plan)]] |
| 2026-12-05 | Acceso solo por Tailscale con contenedor sidecar y nombre propio por instancia (sin puertos públicos, sin perfil https/Caddy) | Superficie pública cero por cliente; cada instancia es una máquina propia en la tailnet; ver [[Despliegue en VPS]] |
