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

### Cuarta vuelta, con el paquete 05 (validado de forma independiente en laboratorio por Santi, dos intentos, 2026-12-25)
**No pasa. No se instaló en el Nod.** Con el permiso quitado desde Core y un modelo real:
- Primer intento: Core negó la consulta; el modelo inició un enlace nuevo por su cuenta, sin tarjeta, y repitió la cifra de una lectura anterior.
- Segundo intento: el modelo no consultó a Core y contestó con cifras de la conversación.
- En una respuesta escribió «dos tercios» y eran 120,000 de 150,000, 80 %.

Causa (inspeccionado): los resultados y las respuestas anteriores seguían a la vista del modelo, nada en el código revisaba la respuesta, la revisión de confianza dejaba pasar `enlace_iniciar` y el aviso solo vivía en una tarjeta que nunca salió. Lo corrige el paquete 06.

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

## Cifra solo con lectura del turno (paquete 06, 2026-12-25)
Ejecutado con pruebas y modelo simulado; sin instalar y sin validación independiente. Código en `src/server/core-figures.ts`.
- El servidor anota en `turn_events` qué turnos leyeron un importe de Core y cuándo Core negó por permiso quitado o vencido.
- Antes de que el modelo conteste, si la conversación reciente trae una respuesta salida de Core, el servidor pregunta por su cuenta el estado del enlace (`enlace_estado`, hasta 4 segundos). Con el enlace perdido, el modelo recibe el aviso en lugar de esa respuesta. Con el enlace activo o sin poder saberlo, la recibe sin cifras. La sesión del modelo empieza de nuevo para que no queden resultados viejos; la búsqueda del historial y las notas de tareas también salen sin cifras.
- Antes de enviar, un mensaje con un importe de una lectura anterior y sin lectura en ese turno no sale. Con el enlace perdido sale solo el aviso. Con el enlace activo se pide al modelo que consulte, una vez; si insiste, sale una frase fija que ofrece consultar.
- Si Core negó en ese turno, tampoco sale ningún importe ni un número escrito en palabras, salvo los importes que escribió la persona.
- El aviso («A Linkoo le quitaron el permiso en …» o «El permiso … venció») va en el texto de la respuesta y antes de la tarjeta. Lo escribe el servidor. Ya no va dentro de la tarjeta, como en el paquete 05.
- `enlace_iniciar` siempre espera el sí de la persona: ni la revisión de confianza, ni una regla, ni una programación lo brincan.
- **En manos del modelo:** las proporciones y los totales que calcule con cifras leídas en ese turno. Tiene la indicación de darlos exactos o no darlos; no hay guarda en código.

## Textos limpios (paquete 05, 2026-12-25)
Ejecutado con pruebas y modelo simulado; sin instalar.
- El texto guardado de la tarjeta de confirmación ya no lleva diagonales inversas en puntos, guiones ni paréntesis. Solo se escapa lo que Markdown convertiría en formato o en enlace.
- El modelo recibe la indicación de no dejar valores crudos como «none» o «null» en una frase. Reduce el riesgo, no lo elimina.

## Límites
- Las respuestas anteriores al paquete 06 no tienen marca: al instalarlo conviene empezar una conversación nueva con `/clear`.
- Tras un turno con cifras de Core, el modelo solo conserva los últimos mensajes de la conversación, no su sesión completa.
- La guarda de salida no cubre adjuntos, documentos ni mensajes a otras personas, y no reconoce importes sin decimales, signo ni separador de menos de 5 dígitos.
- Una lectura buena de Core en el turno deja pasar cualquier importe de ese turno.
- Con varias conexiones a Core, el servidor solo pregunta por la última consultada.
- El aviso sale en el idioma de la interfaz (`NOD_LOCALE`), no en el de la conversación.
- Los mensajes ya guardados no se reescriben.
- Las herramientas nuevas aparecen a partir del siguiente mensaje; dentro del mismo turno, Linkoo las encuentra al buscar.
- El paquete 06 no se ha visto con un modelo real ni contra Core.
