---
tipo: modulo
estado: laboratorio
actualizado: 2026-12-25
tags: [linkoo, core, mcp, enlace]
---

# Linking Core (conexión)

Linkoo se conecta a Linking Core como una conexión MCP normal. La persona aprueba el enlace con un código y, desde ahí, Core muestra sus consultas. Solo laboratorio, con datos inventados.

## Resultado en laboratorio (ejecutado por Santi, 2026-12-25)
Instancia aparte, sin Docker para el agente y con un modelo real.
- Linkoo arranca, conversa, se enlaza y da la cifra con su aviso de «Preliminar».
- Tras aprobar el enlace tardó unos 12 minutos en ver las consultas.
- La negativa fiscal era confusa y la bienvenida salía en inglés: ver [[Privacidad, telemetría y soporte]] e [[Interfaz en español (es-MX)]].

## Lista de herramientas al cambiar el enlace
Causa de la espera (inspeccionado): la lista se guarda 10 minutos y, al vencer, se entregaba primero la vieja.

Corrección en `src/server/discovered-connections.ts` (ejecutado con pruebas):
- Linkoo lee el estado del enlace en cada respuesta de Core. Si cambia, tira la lista de esa conexión.
- Mientras Core diga que no hay enlace, la lista vale 5 segundos y nunca se entrega la vieja. Cuando cambian las herramientas, vuelve a los 10 minutos.
- Si el servidor avisa que su lista cambió (`tools/list_changed`), se tira al momento. Solo funciona con la conexión abierta, que se cierra tras un minuto sin uso.
- Las demás conexiones siguen igual.

## Límites
- Las herramientas nuevas aparecen a partir del siguiente mensaje; dentro del mismo turno, Linkoo las encuentra al buscar.
- Sin probar: la corrección con el agente, Core y un modelo real juntos.
