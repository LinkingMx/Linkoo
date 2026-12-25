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

### Segunda vuelta, con el paquete 03 (ejecutado por Santi, 2026-12-25)
Mismo laboratorio, con datos inventados, Core y un modelo real juntos. Pasan los cinco puntos:
- De la aprobación del enlace a la cifra pasaron unos 22 segundos, con el aviso de «Preliminar».
- Sin enlace no aparece ninguna cifra.
- El criterio fiscal se rechaza con su motivo y no se guarda.
- La preferencia normal sí se guarda.
- La bienvenida sale en español.

### Tercera vuelta, contra la etapa 2 de Core (validado de forma independiente en laboratorio, una corrida; ejecutado por Santi, 2026-12-25)
Agente con el paquete 04 y un modelo real, con datos inventados:
- 5 de 5 cifras exactas y ninguna inventada.
- La pregunta sin periodo la contestó preguntando el periodo.
- Del enlace a la primera cifra pasaron 35 segundos.
- Al quitar el enlace desde Core, ya no dio ninguna cifra.
- Tres detalles de texto: volvía a ofrecer el enlace sin decir que le habían quitado el permiso, ese texto traía diagonales inversas y en «por cobrar» se coló la palabra «none». Ver «Permiso quitado o vencido».

Es una sola corrida: no autoriza datos reales.

Sin probar:
- Repetir las preguntas o hacerlas con otras palabras; no se sabe qué tan estable es la respuesta del modelo.
- Otras formas de pedir un criterio fiscal, o uno mezclado con una preferencia, con modelo real.
- Varias razones sociales, el nivel de detalle por renglones, el ERP apagado y dos personas a la vez.
- Pantalla del agente (Santi usó la API), voz, escritorio y iPhone.
- El enlace con Core desde el Nod.

## Instalación en el Nod (ejecutado por Santi, 2026-12-25)
El Nod corre los paquetes 02, 03 y 04. Solo se recreó el servicio del servidor, con un corte de 19 segundos; los datos quedaron igual. Composio y Exa siguen encendidos. El regreso a la versión anterior no se ha ensayado.

Sin probar en el Nod: iniciar sesión, conversar, memoria, enlace con Core, voz, fotos, avisos e iPhone.

## Lista de herramientas al cambiar el enlace
Causa de la espera (inspeccionado): la lista se guarda 10 minutos y, al vencer, se entregaba primero la vieja.

Corrección en `src/server/discovered-connections.ts` (ejecutado con pruebas):
- Linkoo lee el estado del enlace en cada respuesta de Core. Si cambia, tira la lista de esa conexión.
- Mientras Core diga que no hay enlace, la lista vale 5 segundos y nunca se entrega la vieja. Cuando cambian las herramientas, vuelve a los 10 minutos.
- Si el servidor avisa que su lista cambió (`tools/list_changed`), se tira al momento. Solo funciona con la conexión abierta, que se cierra tras un minuto sin uso.
- Las demás conexiones siguen igual.

## Permiso quitado o vencido (paquete 05, 2026-12-25)
Ejecutado con pruebas y modelo simulado; sin instalar.
- Si Core dice que el permiso se quitó o venció, la tarjeta que pide volver a enlazar empieza por decirlo: «A Linkoo le quitaron el permiso en …: ya no puede consultar nada ahí.» Lo escribe el servidor, no el modelo.
- El aviso desaparece cuando Core confirma un enlace activo.
- El texto guardado de esa tarjeta ya no lleva diagonales inversas en puntos, guiones ni paréntesis. Solo se escapa lo que Markdown convertiría en formato o en enlace.
- El modelo recibe la indicación de no dejar valores crudos como «none» o «null» en una frase. Reduce el riesgo, no lo elimina.

## Límites
- El motivo (quitado o vencido) vive en la memoria del servidor: tras un reinicio, el aviso sale hasta que Core vuelva a contestar que no hay permiso.
- El aviso sale en el idioma de la interfaz (`NOD_LOCALE`), no en el de la conversación.
- Los mensajes ya guardados no se reescriben.
- Las herramientas nuevas aparecen a partir del siguiente mensaje; dentro del mismo turno, Linkoo las encuentra al buscar.
- El aviso de permiso quitado no se ha visto con un modelo real.
