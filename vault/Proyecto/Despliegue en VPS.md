---
tipo: referencia
actualizado: 2026-12-05
tags: [linkoo, despliegue, tailscale]
---
# Despliegue en VPS

Primer despliegue real (2026-12-05): Linkoo corre en el VPS de Linking en Hostinger, **solo accesible por Tailscale**, sin ningún puerto público. Es el molde del modelo "un VPS por cliente" ([[Linkoo]]). El código del sidecar entró a `main` en el commit `ac059462`.

## Patrón
- Pila self-host estándar ([[Entorno local y Docker]]) + un contenedor sidecar de Tailscale: `deployment/self-host/compose.tailscale.yaml` y `deployment/self-host/tailscale/serve.json`.
- Se levanta con ambos compose y **sin** el perfil `https` (Caddy):
  `docker compose --file compose.yaml --file compose.tailscale.yaml --env-file .env up -d --build --wait`
- Sidecar: imagen de Tailscale fijada por digest, redes en espacio de usuario, `cap_drop: ALL`, 128 MB, volumen de estado propio. Su config de serve publica `https://<nombre>.<tailnet>:443` hacia `http://server:4310`; Funnel apagado.
- Cada instancia entra a la tailnet como **máquina propia** con su nombre (`--hostname`), distinta del host del VPS y de otros servicios.
- En `.env`: `NOD_PUBLIC_URL` con la URL de la tailnet (para que los enlaces de Telegram/WhatsApp apunten bien), `NOD_BIND_ADDRESS=127.0.0.1`, `PORT=4310` y topes de memoria (`NOD_SERVER_MEMORY`, `NOD_BROWSER_MEMORY`, `NOD_WORKSPACE_MEMORY`). Solo queda publicado `127.0.0.1:4310`.
- Se agregó una sección "Keep it private with Tailscale" a `docs/src/content/docs/deploy/self-host.mdx`.
- Acceso: navegador en un dispositivo de la tailnet; login con `NOD_AUTH_TOKEN` del `.env` del servidor.
- Verificado: HTTP 200 con certificado válido, contenedores sanos, nada escuchando en `0.0.0.0`.

## Lección: el login de Tailscale caduca a los ~60 s
El contenedor espera solo ~60 s a que alguien apruebe el login interactivo; después se reinicia y genera otra URL y otra clave de nodo. Aprobar la primera dejó una máquina huérfana en la consola de Tailscale (se borró a mano). Para cada cliente nuevo:
1. Hacer el primer login con un contenedor de un solo uso, sin caducidad: `docker compose run --rm --no-deps --entrypoint sh tailscale -c "tailscaled ... & tailscale up --hostname=<nombre> --timeout=0"`. El estado queda en el volumen.
2. Levantar la pila normal (`TS_AUTH_ONCE=true`, entra con la sesión guardada).
3. O bien usar una clave de autenticación de un solo uso, pre-aprobada, que entrega el dueño.

## Actualizar
`sh backup.sh /ruta/absoluta` → `git pull` (o checkout de un tag) → el mismo `up -d --build --wait`. Nunca `down --volumes`. Restaurar exige el mismo commit de código. Ver [[Estrategia de fork y actualizaciones]].

## Limitaciones de "solo Tailscale"
- Telegram debe usar polling (modo por defecto) y WhatsApp el modo vinculado (QR).
- No llegan webhooks: webhook de Telegram, WhatsApp Cloud API, triggers de Composio/apps.
- Los enlaces que Linkoo manda por Telegram/WhatsApp solo abren en dispositivos con Tailscale encendido.

## Voz en vivo en el VPS
Desplegada el 2026-12-05 en el VPS del cliente (solo tailnet), con checkout en `main`; antes de cada despliegue se hizo `backup.sh`. Requiere `NOD_VOICE_LIVE=1`. El login de ChatGPT de voz vive en el volumen de datos bajo `codex/`: es una credencial y viaja en los respaldos, así que cuidarlos. La voz usa WebRTC directo del navegador a OpenAI (el navegador necesita salida a internet; el acceso a la app sigue siendo solo por Tailscale). Ver [[Voz en vivo]].

## Riesgos abiertos
Ver [[Pendientes]]: endurecer el VPS (SSH, firewall, `DOCKER-USER`), separar Linkoo de otro agente que tiene acceso root al VPS, y probar el reinicio. Para estas pruebas internas es aceptable; **no** para datos de clientes.
