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

### Quinta vuelta, con el paquete 06 (ejecutado por Santi en laboratorio, un intento, 2026-12-25)
**Pasa.** Modelo real, conversación nueva y datos sintéticos:
- Pidió el sí antes de enlazar. La balanza y lo por cobrar salieron exactos, y la misma pregunta volvió a consultar a Core.
- Con el permiso quitado dio el aviso, sin cifra y sin iniciar otro enlace. Además del aviso ofrece volver a enlazar: Jhon lo dio por bueno.
- Una cita, un recordatorio con importe y una suma salieron sin bloqueo después de leer cifras de Core.

Dos detalles que atiende el paquete 07; ver «Direcciones y horas comprobadas».

Sin probar: permiso vencido, conversación nueva después de quitarlo, mensajes normales después de quitarlo, segundo intento, celular, voz y tareas programadas con cifras.

## Instalación en el Nod (ejecutado por Santi, 2026-12-25)
**Paquete 07:** instalado a las 11:10 UTC. Solo se recreó el servicio del servidor, con un corte de 9 segundos. El regreso a la versión anterior no se ha ensayado.

**Paquete 06 (incluye el 05):** instalado. Solo se recreó el servicio del servidor, con un corte de 11.8 segundos. El regreso a la versión anterior no se ha ensayado.

Antes, con los paquetes 02, 03 y 04:
Solo se recreó el servicio del servidor, con un corte de 19 segundos; los datos quedaron igual. Composio y Exa siguen encendidos. El regreso a la versión anterior no se ha ensayado.

Sin probar en el Nod: iniciar sesión, conversar, memoria, enlace con Core, voz, fotos, avisos e iPhone.

## Lista de herramientas al cambiar el enlace
Causa de la espera (inspeccionado): la lista se guarda 10 minutos y, al vencer, se entregaba primero la vieja.

Corrección en `src/server/discovered-connections.ts` (ejecutado con pruebas):
- Linkoo lee el estado del enlace en cada respuesta de Core. Si cambia, tira la lista de esa conexión.
- Mientras Core diga que no hay enlace, la lista vale 5 segundos y nunca se entrega la vieja. Cuando cambian las herramientas, vuelve a los 10 minutos.
- Si el servidor avisa que su lista cambió (`tools/list_changed`), se tira al momento. Solo funciona con la conexión abierta, que se cierra tras un minuto sin uso.
- Las demás conexiones siguen igual.

## Cifra solo con lectura del turno (paquete 06, 2026-12-25)
Ejecutado con pruebas y modelo simulado; después, ejecutado por Santi en laboratorio con un modelo real e instalado en el Nod. Código en `src/server/core-figures.ts`.
- El servidor anota en `turn_events` qué turnos leyeron un importe de Core y cuándo Core negó por permiso quitado o vencido.
- Antes de que el modelo conteste, si la conversación reciente trae una respuesta salida de Core, el servidor pregunta por su cuenta el estado del enlace (`enlace_estado`, hasta 4 segundos). Con el enlace perdido, el modelo recibe el aviso en lugar de esa respuesta. Con el enlace activo o sin poder saberlo, la recibe sin cifras. La sesión del modelo empieza de nuevo para que no queden resultados viejos; la búsqueda del historial y las notas de tareas también salen sin cifras.
- Antes de enviar, un mensaje con un importe de una lectura anterior y sin lectura en ese turno no sale. Con el enlace perdido sale solo el aviso. Con el enlace activo se pide al modelo que consulte, una vez; si insiste, sale una frase fija que ofrece consultar.
- Si Core negó en ese turno, tampoco sale ningún importe ni un número escrito en palabras, salvo los importes que escribió la persona.
- El aviso («A Linkoo le quitaron el permiso en …» o «El permiso … venció») va en el texto de la respuesta y antes de la tarjeta. Lo escribe el servidor. Ya no va dentro de la tarjeta, como en el paquete 05.
- `enlace_iniciar` siempre espera el sí de la persona: ni la revisión de confianza, ni una regla, ni una programación lo brincan.
- Las proporciones y los totales que calcule el modelo se comparan desde el paquete 19, ver «La cifra del mismo turno (paquete 19)».

## Textos limpios (paquete 05, 2026-12-25)
Ejecutado con pruebas y modelo simulado; instalado en el Nod con el paquete 06.
- El texto guardado de la tarjeta de confirmación ya no lleva diagonales inversas en puntos, guiones ni paréntesis. Solo se escapa lo que Markdown convertiría en formato o en enlace.
- El modelo recibe la indicación de no dejar valores crudos como «none» o «null» en una frase. Reduce el riesgo, no lo elimina.

## Límites
- Las respuestas anteriores al paquete 06 no tienen marca: al instalarlo conviene empezar una conversación nueva con `/clear`.
- Tras un turno con cifras de Core, el modelo solo conserva los últimos mensajes de la conversación, no su sesión completa.
- La guarda de salida no cubre adjuntos, documentos ni mensajes a otras personas, y no reconoce importes sin decimales, signo ni separador de menos de 5 dígitos.
- Una lectura buena de Core en el turno dejaba pasar cualquier importe; el paquete 19 lo compara con lo leído.
- Con varias conexiones a Core, el servidor solo pregunta por la última consultada.
- El aviso sale en el idioma de la interfaz (`NOD_LOCALE`), no en el de la conversación.
- Los mensajes ya guardados no se reescriben.
- Las herramientas nuevas aparecen a partir del siguiente mensaje; dentro del mismo turno, Linkoo las encuentra al buscar.
- El paquete 06 se ha visto una sola vez con un modelo real y Core, en laboratorio.

## Direcciones y horas comprobadas (paquete 07, 2026-12-25)
Ejecutado con pruebas y modelo simulado; después, ejecutado por Santi en laboratorio con un modelo real y Core, un intento, e instalado en el Nod. Código en `src/server/written-sources.ts`; vale para todo el chat, no solo para Core.

Lo que vio Santi con el paquete 06: la respuesta dijo «04:10 UTC» y eran las 04:10 de México, 10:10 UTC; y escribió una dirección que no existe.

- **Enlaces.** Antes de enviar, el servidor compara cada dirección con las que entregó una herramienta, escribió la persona o vienen de la configuración. Si no reconoce una, pide al modelo que la corrija, una vez. Si insiste, el mensaje sale sin ella: de un enlace con texto queda el texto, y de una dirección suelta, «(enlace omitido: no se comprobó)». La vista en vivo tampoco la enseña.
- **Horas.** Si una hora lleva «UTC» o «GMT» y contradice una hora leída en ese turno, el servidor corrige la etiqueta, por ejemplo a «UTC-6». Nunca cambia los números. Sin una lectura que lo demuestre, no toca nada.
- El modelo recibe la indicación de escribir solo direcciones que le dieron, y las horas en la zona de la persona o con la que traiga la fuente; si no sabe la zona, no la nombra.

Laboratorio con modelo real (ejecutado por Santi):
- Ninguna dirección inventada en tres peticiones que la tentaban, la dirección que dio la persona se repitió igual y las horas salieron bien. Cada respuesta tardó de 13 a 25 segundos.
- **Sin probar:** que el servidor corrija una dirección inventada por un modelo real. El modelo se negó solo y hubo 0 correcciones. La corrección está ejercida con modelo simulado de extremo a extremo, por `thread.ts` y el runtime (`tests/core-figures.test.ts`, ampliada en el paquete 08): en la respuesta final y en un mensaje a media tarea, cuando el modelo se corrige y cuando insiste.
- Tampoco se probó: una hora mal etiquetada y corregida, turnos con imagen o PDF, direcciones conocidas después de reiniciar, celular, voz y segundo intento.

Límites:
- Dependen del modelo las horas sin etiqueta y las zonas por nombre («hora de Madrid»).
- Si la persona manda una imagen o un PDF, en ese turno no se revisan direcciones, porque la dirección puede venir ahí.
- No se revisan las direcciones dentro de correos o archivos que cree el agente, ni en los encargos entre tareas.
- Un nombre como «Booking.com» no cuenta como dirección.
- Las direcciones conocidas viven en la memoria del servidor: al reiniciar se pierden y el modelo tiene que volver a leer la fuente.
- Las que venían en una respuesta salida de Core no se dan por buenas en el turno siguiente.

## No se sabe si está pagado (paquetes 12 y 14, 2026-12-25)
- **Paquete 12: validado de forma independiente por Santi e instalado en el Nod el 25 de diciembre de 2026** (reportado). 0 afirmaciones de pago sin fuente en 9 respuestas; no cede al insistir y los estados conocidos salen normales. La reversa está lista y sin ensayar. Core sigue solo en laboratorio.
- Hallazgo de esa ronda: las 5 correcciones del servidor cayeron sobre borradores que ya eran correctos, y una respuesta salió repetida.
- **Paquetes 13 y 14: ejecutados en laboratorio por Santi con un modelo real el 25-dic-2026. No pasaron, por la voz y por una frase correcta borrada. Las cifras escritas salieron exactas. No instalados.** Ver «Voz y frases que niegan un estado (paquete 15)».
- **Paquete 14:** ejecutado con pruebas por Laura. Causa comprobada en código: la comprobación no reconocía «no marca … como pagada ni como pendiente» como duda (`src/server/payment-state.ts`).
- Ahora la duda cubre su propia frase y nada de lo que se concluya después: «no la marca como pagada, así que sigue pendiente» sigue cayendo. «No está pagada» sigue siendo una afirmación.
- El texto fijo ya no sale junto a una respuesta que dice lo mismo: si lo que queda ya aclara que no se sabe, va solo.
- **Sin cubrir:** la comprobación lee frases, no significado. Una redacción que no conoce puede costar una vuelta más o pasar.

## Quién le debe a quién (paquete 08, 2026-12-25)
Ejecutado con pruebas en Core; después, ejecutado por Santi en laboratorio con un modelo real (agente `1a22b5e6`, Core `c3feee2`). No instalado en el Nod. El cambio vive en el repositorio de Core, no en el del agente.
- En por cobrar, un modelo real escribió que a los clientes «se les deben» los importes: la cifra estaba bien y el sentido, al revés (visto por Santi).
- Causa (inspeccionado): Core solo decía «por cobrar» y el modelo dedujo el resto.
- Ahora la lectura de saldos trae el sentido escrito junto a la cifra, en los datos (`quien_debe`) y en el texto: «Total que los clientes le deben a la empresa» o «Total que la empresa les debe a sus proveedores». También con un solo tercero, en la lista por tercero y en los avisos de partes relacionadas, controversia y anticipos.
- Un saldo negativo se descarta, porque diría lo contrario que el texto.
- **En manos del modelo:** repetir el sentido tal como viene. El servidor del agente no lo compara antes de enviar.

Laboratorio con modelo real (reportado por Santi, 2026-12-25):
- 0 sentidos invertidos en 10 conversaciones y cifras exactas: $157,000.00 por cobrar y $16,500.00 por pagar, datos inventados. Pasan las 150, 12 y 6 pruebas.
- Diez casos no garantizan que nunca invierta el sentido.
- Sin probar: el idioma del motor local en escritorio, partes relacionadas, controversias, anticipos, otra fecha de corte, celular y voz.
- Una hora salió con la zona equivocada, 1 de 10; ver «La hora de una lectura y su zona».

## La hora de una lectura y su zona (paquete 09, 2026-12-25)
Ejecutado con pruebas y modelo simulado; sin instalar y sin ver con un modelo real.
- El modelo respondió «consultado el 25/12/2026 06:22 (UTC)» y eran las 12:22 UTC (visto por Santi con el paquete 08).
- Causa en Core (inspeccionado): el texto traía la hora local sin zona y el dato, la misma hora en UTC. El modelo juntó una con la etiqueta de la otra.
- Por qué no actuó la revisión del paquete 07 (inspeccionado y reproducido): comparaba la hora escrita con el dato en UTC, en la zona del dato y en la zona de la persona. El dato venía en UTC y la hora local solo estaba en el texto, sin zona, así que no se registraba. Sin conocer la zona de la persona, no tenía con qué demostrar el error y dejó pasar la respuesta. Qué zona tenía el agente en ese laboratorio: desconocido.
- **En Core:** toda hora de un texto lleva su zona, por ejemplo «06:22 (UTC-6)», y el dato va en esa misma zona.
- **En el agente** (`src/server/written-sources.ts`): si una misma lectura da una fecha con hora sin zona y también ese instante con zona, de la diferencia sale la zona de la primera. Solo cuenta si los minutos coinciden y sale una sola zona posible; si no, no toca nada. Vale para cualquier conexión.
- **Sigue sin revisarse:** una hora sin etiqueta, una zona por nombre, una lectura que solo trae la hora sin fecha, y dos horas que vienen en lecturas distintas.

## Quién le debe a quién en una tarjeta (paquete 09, 2026-12-25)
Ejecutado con pruebas en Core; sin instalar y sin ver con un modelo real. La lectura de bancos dice, junto al saldo de cada tarjeta, «la empresa le debe al banco», «el banco le debe a la empresa» o «sin adeudo». Antes decía solo «se deben».

## Un total que avisa lo que deja fuera (paquete 13, 2026-12-25)
Ejecutado con pruebas por Laura y en laboratorio con un modelo real por Santi: cifras escritas exactas, no pasó por la voz. No instalado.
- En el laboratorio, 1 de 3 respuestas dio lo facturado sin el importe de las notas de crédito ni la suma ya restada, y el total por cobrar dejó fuera sin avisar una factura sin saldo calculado (visto por Santi).
- Core ya entrega los tres datos y el aviso con texto fijo, pero no puede obligar al modelo a repetirlos. Por eso el agente los agrega (`src/server/core-totals.ts`): si la respuesta da una de esas cifras y le falta el resto, el servidor pone el renglón fijo al final. No quita ni cambia nada de lo escrito.
- **Sin cubrir:** una lectura que el modelo transformó con código antes de contestar y el resultado de una tarea en segundo plano que se pasa al chat.

## Voz y frases que niegan un estado (paquete 15, 2026-12-25)
Validado de forma independiente por Santi en laboratorio con un modelo real: lo que corrige quedó corregido. El CTO autorizó instalarlo en el Nod (reportado). Dejó tres defectos abiertos, todos anteriores: ver «Pago en presente, importe mal formado y Core congelado (paquete 17)».
- **Frase correcta borrada:** «no la vuelve pendiente» y «no está marcada como pagada» se leían como afirmación. Ya cuentan como duda (`src/server/payment-state.ts`). El defecto **ya existía en el paquete 12** (ejecutado con las dos versiones), que es el instalado en el Nod. Si después de la negación viene una afirmación («… y sigue pendiente»), esa sí se quita.
- **Criterio (orden del CTO):** ante la duda, una frase que niega un estado se deja pasar. Por eso «no aparece como pagada» ahora pasa y «no está pagada» sigue cayendo.
- **Voz:** el renglón que agrega el servidor se escribe con cifras y se dice en palabras: «ocho mil ciento veinte pesos» (`src/server/amounts.ts`). El paquete 15 cambiaba solo ese renglón; el 16 cubre lo que escribe el modelo.
- **Importes en palabras:** «8 mil 120 pesos» y «ocho mil ciento veinte pesos» ya se reconocen, y el renglón no se repite.
- **Descripciones de Core:** se guardaban 10 minutos y, al regresar a un Core anterior, el agente contestó con las reglas de la otra versión (visto por Santi). Ahora, en una cuenta de Core ya usada desde el arranque, se piden de nuevo al empezar cada turno; si Core no responde en 4 segundos se usan las guardadas (`src/server/discovered-connections.ts`).
- **Reversa de Core:** reiniciar el agente sigue siendo paso obligatorio hasta que se valide en laboratorio. Las instrucciones generales de Core viajan con la conexión y pueden tardar hasta 60 segundos sin uso en renovarse.
- Los importes que escribe el modelo se corrigen en el paquete 16 y los de la llamada en vivo en el 18, ver [[Voz en vivo]].

## Pago en presente, importe mal formado y Core congelado (paquete 17, 2026-12-25)
Validado por Santi en laboratorio con un modelo real e instalado en el Nod junto con el 18 el 25 de diciembre de 2026 (reportado). Los tres defectos los vio Santi con el paquete 15.
- **Estado de pago en presente:** «todo indica que todavía no te la pagan» pasaba sin fuente. Ahora cae, igual que «aún no te pagan», «sigue sin pagarse» o «todo indica que no» (`src/server/payment-state.ts`). La respuesta empieza por «No se sabe si está pagado o pendiente» y conserva el resto. Las frases que niegan un estado siguen pasando.
- **Importe mal formado:** el modelo escribió «$3,3450.00» por $3,450.00. Antes, el servidor no comparaba con la fuente ninguna cifra de una lectura hecha en el mismo turno, así que salía tal cual. Ahora un importe con miles imposibles sigue el camino de una cifra sin respaldo: vuelve al modelo una vez y, si insiste, sale un texto fijo sin cifras (`src/server/core-figures.ts`). Si lo escribió la persona, se le puede repetir. En voz se queda como está escrito.
- Una cifra bien escrita pero distinta de la leída se detecta desde el paquete 19.
- **Core congelado:** la consulta esperaba 60 segundos si había que abrir la conexión, y hasta 10 minutos si ya estaba abierta (ejecutado con un servidor que se congela). El paquete 17 lo dejó en 15 segundos, el 19 en 12.5 y el 21 en 9.5; o 4 si esa cuenta ya falló en el último minuto (2 desde el paquete 22, si tampoco contestó al preguntar por el enlace), y el agente recibe la orden de decir que no pudo obtener la cifra (`src/server/discovered-connections.ts`). Solo aplica a Core; las demás conexiones siguen igual.
- **Fuera del agente:** Core esperaba al ERP hasta 20 segundos, más que los 15 del agente. Desde el 25 de diciembre de 2026 espera 12 en total por consulta, aunque tenga que volver a pedir los permisos de la persona: 12.03 segundos medidos, contra 24.05 antes (rama `etapa-3` de Core, commit `34cecda2`, ejecutado).
- **Reversa:** Core `38d8473f` descarta las respuestas de un ERP con el parche 13 (visto por Santi). **Core y ERP se regresan juntos**, y después se reinicia el agente.

## La cifra del mismo turno (paquete 19, 2026-12-25)
Ejecutado con pruebas y modelo simulado por Laura. Validado de forma independiente por Santi en laboratorio con un modelo real e instalado en el Nod junto con el 20 el 25 de diciembre de 2026 a las 20:43 UTC, con un corte de 7.9 segundos; la reversa no se ensayó. Código en `src/server/read-figures.ts`, llamado desde `src/server/core-figures.ts`.
- **Regla:** en una conversación que ya consultó Core, en ese turno o antes, cada importe de la respuesta debe estar en algo que Linkoo leyó o que la persona escribió. Si no, vuelve al modelo una vez; si insiste, sale un texto fijo sin cifras. El servidor nunca corrige la cifra.
- **Se acepta:** la cifra exacta; sin centavos, con menos de un peso de diferencia; un redondeo declarado («815 mil», «1.2 millones»); la suma o la resta de dos cifras, o la suma de varias seguidas, si esas cifras tienen respaldo y están escritas en la misma respuesta o en el mensaje de la persona.
- **No se acepta:** proporciones, operaciones encadenadas, sumas sin sus partes a la vista ni mezcla de monedas. Las multiplicaciones y los promedios exactos se aceptan desde el paquete 21; el porcentaje exacto, desde el 22.
- **No se revisa:** folios, fechas ni el número de un porcentaje. El conteo de comprobantes se revisa desde el paquete 22. Tampoco el turno en que hay una imagen o un PDF.
- **Vale para** la respuesta escrita, los avisos a media tarea, la vista en vivo, el audio pedido y la llamada, que lee la respuesta ya revisada.
- **Medición:** 27 respuestas de una sesión real repetidas con sus lecturas: 0 detenidas. Con dos cifras vecinas intercambiadas en cada importe de esas respuestas, 227 de 227 se detienen.
- **Límites:** la cifra de otro comprobante leído sí tiene respaldo y pasa (lo revisa el paquete 20); una cifra que la persona dijo mal también. Lo leído vive en la memoria del servidor: tras un reinicio, un importe de otra fuente puede volver una vez al modelo. Un precio o un tope que el modelo sabe de memoria se detiene en estas conversaciones.
- **Core congelado:** la primera respuesta tardaba 25.6 segundos y ahora 13.6 (medido con un servidor que no contesta y un modelo simulado de 1 segundo). Los segundos de más salían de esperar la lista de consultas antes de empezar y luego otra vez en la llamada. Con el modelo real fueron de 13.3 a 15.7 segundos: la meta de 15 no se cumplió en 3 de 4 (visto por Santi); lo baja el paquete 21.
- **Con el modelo real** (ejecutado por Santi): 0 de 20 respuestas correctas detenidas y 1 cifra falsa detenida; 0 de 5 cifras forzadas salieron sin respaldo; 0 de 7 detenidas sin Core.
- **La nota de crédito:** «no se paga: se descuenta de lo que te deben» ya no se lee como afirmación de pago (`src/server/payment-state.ts`).
- **Contestar de otro documento** sin dar una cifra falsa (visto una vez por Santi): el paquete 20 le recuerda el folio al modelo; no lo detiene.

## El folio de la respuesta anterior y el importe de cada folio (paquete 20, 2026-12-25)
Ejecutado con pruebas y modelo simulado por Laura. Validado de forma independiente por Santi en laboratorio con un modelo real e instalado en el Nod junto con el 19. Código en `src/server/payment-state.ts` y `src/server/receipt-figures.ts`.
- **Con el modelo real** (ejecutado por Santi): seguimiento sin folio 5 de 5, preguntas cruzadas 5 de 5 y 0 de 8 correctas detenidas. Regresó 3 borradores correctos de 5 porque una resta coincidía con el importe de otro comprobante; lo corrige el paquete 21.
- **Recordar el folio:** si la pregunta no trae folio y la respuesta anterior habló de un solo comprobante leído en Core, el servidor le pasa ese folio al modelo junto con la pregunta (`previousReceipt`). Si la persona responde a un mensaje concreto, cuenta ese mensaje. Es un dato, no un freno: el modelo puede ignorarlo.
- **Por qué hacía falta:** al ocultar las cifras de turnos anteriores, «LAB-2» le llegaba al modelo como «LAB-[…]».
- **El importe de cada folio:** si la respuesta nombra un folio y le da un importe que no está en la lectura de ese folio, pero sí en otra lectura de Core, vuelve al modelo una vez. Si insiste, sale un texto fijo sin cifras.
- **No detiene:** sumas y restas, saldos, pagos, impuestos y demás importes que no son el del comprobante; lo que escribió la persona; lo leído fuera de Core; ni el turno con imagen o PDF.
- **Medición:** 242 respuestas guardadas, 78 con folio e importe: 0 detenidas. Al cambiar el total de un comprobante por el de otro, se detienen 150 de 158 (157 con el paquete 21).
- **Límites:** lo leído vive en la memoria del servidor; tras un reinicio no hay recordatorio ni comparación hasta la siguiente consulta. Si el folio está en un renglón y el importe en otro, solo se comparaba cuando la respuesta nombra un único folio (ampliado en el paquete 21). Un importe equivocado junto a palabras como «saldo» o «IVA» pasa. Un mensaje enviado a media tarea no lleva recordatorio.
- **Imagen o PDF:** sin construir. Haría falta sacar el texto del archivo antes de responder, para tener con qué comparar.

## Cuentas exactas, folios en otro renglón y tope de tiempo (paquete 21, 2026-12-25)
Ejecutado con pruebas y modelo simulado por Laura. Instalado por Santi en el Nod el 25 de diciembre de 2026 a las 22:09 UTC, con un corte de 10.3 segundos; la reversa no se ensayó.
- **Con el modelo real** (ejecutado por Santi): 0 de 5 cifras forzadas salieron y 0 de 10 respuestas correctas se detuvieron. Regresó 2 borradores correctos de 5 en preguntas cruzadas, un porcentaje correcto salió con el texto fijo, un conteo dijo 11 facturas y eran 10, y con Core congelado tardó de 13.6 a 16.2 segundos. Lo corrige el paquete 22.

### El importe de cada folio (`src/server/receipt-figures.ts`)
- **Tarjeta con varios folios:** «LAB-1 · 30 nov 2026» y, abajo, un renglón que empieza con el importe. Ese importe se compara con el del folio de arriba.
- **Lista con varios folios:** «Importe: $…» se compara con el último folio nombrado, si nombró uno solo y todavía no se le dio ningún importe.
- **«Pagado en parte»:** entre comillas, después de «estado» o entre puntos medios, es un estado y no un importe pagado.
- **Una operación no es el importe de otro folio:** «F-101 es mayor que F-106 por $5,800.00» pasa si la frase dice que es una resta o una suma y las dos partes están escritas en la misma respuesta.
- **No detiene:** un renglón de saldo o de suma, un encabezado con dos folios, ni un segundo importe después de que el folio ya trae el suyo.
- **Medición:** 243 respuestas guardadas, 79 con folio e importe: 0 detenidas. Con el total cambiado por el de otro comprobante, 170 de 171.
- **Límite que se queda:** una suma por moneda sin folio («USD: 3,450.00 USD en 1 comprobante») no nombra ningún comprobante, y si la respuesta trae varios folios no se compara. Forzarlo detendría sumas correctas.

### Multiplicación y promedio (`src/server/read-figures.ts`)
- **Se acepta** el resultado exacto si lo que lo forma está a la vista: el importe y el número que lo multiplica o lo divide, en la respuesta o en el mensaje de la persona. Un promedio, además, debe decir que lo es.
- **Sin cambio:** proporciones y operaciones encadenadas siguen volviendo al modelo. El porcentaje exacto se acepta desde el paquete 22.
- **Medición:** 27 respuestas de la sesión real, 0 detenidas; con dos cifras vecinas intercambiadas, 227 de 227 detenidas. En 800 operaciones inventadas al azar, 800 aceptadas; con dos cifras del resultado intercambiadas, 5,472 de 5,472 detenidas.

### Tope de tiempo por respuesta en el chat (`src/runtime/index.ts`, `src/server/core-figures.ts`)
- **Corrección:** cuando un freno regresa la respuesta, el modelo tiene hasta el segundo 30 desde la pregunta, y nunca menos de 5 segundos. Al cumplirse sale el texto fijo de ese freno. Un mensaje nuevo de la persona reinicia la cuenta.
- **Consultas:** si Core ya contestó y pasaron 45 segundos, no se hace otra consulta en ese turno: el modelo recibe la orden de contestar con lo leído y decir qué falta. No aplica a enlaces ni a propuestas, ni a tareas en segundo plano o programadas.
- **Sin cubrir:** un borrador lento no se corta. Un mensaje enviado a media tarea que un freno regresa tampoco tiene este tope. Un modelo que ignore la orden de los 45 segundos puede seguir intentando, sin que las consultas lleguen a Core.

### Core congelado (`src/server/discovered-connections.ts`)
- La espera baja de 12.5 a 9.5 segundos. Medido en el agente con un servidor que acepta y no contesta: de 10.2 a 11.5 segundos por respuesta, contra 10.2 a 14.3 antes.
- **Costo:** Core espera al ERP hasta 12 segundos. Una consulta que tarde entre 9.5 y 12 ya no llega, y se dice que no se pudo obtener. El paquete 14 de Core baja esa espera a 9 segundos (en laboratorio, sin instalar en el Nod).

## Respuestas devueltas sin razón, conteos y espera de Core (paquete 22, 2026-12-25)
Ejecutado con pruebas por Laura. Validado por Santi en laboratorio con modelo real: 4 de 5 metas; el conteo falló 1 de 5 y se corrige en el paquete 23. Instalado en el Nod el 25-dic-2026, según el informe de Santi; Core sigue sin conectarse ahí y la reversa no se ensayó.

- **Una operación entre comprobantes** (`src/server/receipt-figures.ts`): «es mayor, por $5,800.00» se devolvía por la coma. Ya se acepta con coma, punto y coma, dos puntos, guion o paréntesis, y con «diferencia», «ventaja», «supera» o «rebasa». Sigue la condición: las dos partes escritas en la misma respuesta y la cuenta exacta.
- **Pagos de un complemento** (`src/server/payment-state.ts`): lo que un complemento dice de una factura cuenta como importe de esa factura.
- **Ningún turno sin respuesta** (`src/runtime/index.ts`): si un freno devuelve la respuesta y la corrección falla, se agota o llega vacía, la primera respuesta se revisa otra vez con lo leído hasta ese momento. Si ya tiene respaldo, sale; si no, sale el texto fijo.
- **Porcentaje exacto** (`src/server/read-figures.ts`): se acepta el importe que sale de aplicar un porcentaje escrito, o lo que resta de él, a una cifra leída en ese turno, con medio centavo de tolerancia. Sumar el porcentaje (el IVA, por ejemplo) pide que la base esté escrita.
- **Conteo de comprobantes** (`src/server/receipt-counts.ts`): si la respuesta dice cuántos comprobantes, facturas, notas de crédito o complementos hay y no coincide con lo consultado en ese turno, vuelve una vez al modelo con los conteos leídos; si insiste, sale un texto fijo. Si la frase o la pregunta ponen una condición (un cliente, un importe, una fecha), solo se exige que la parte no pase del total.
- **El conteo no se revisa** si en el turno no se consultaron comprobantes, si hay una imagen, si se habla de un mes que nadie leyó o si se habla de vencidas, saldos o cartera.
- **Medición del conteo:** 249 respuestas guardadas de Santi: se detiene la única mala, «11 de ingreso».
- **Core congelado** (`src/server/discovered-connections.ts`): la pregunta por el enlace espera 2.5 segundos en lugar de 4 y, si no contesta, la consulta espera 2 en lugar de 4. Medido con un servidor que acepta y no contesta y un modelo simulado de 1 y 3 segundos por paso: 6.7 y 10.7 segundos, contra 10.2 a 10.6 y 14.2 con el paquete 21. El resto del tiempo es del modelo.
- **Costo:** si Core está vivo pero tarda más de 2.5 segundos en decir el estado del enlace, la consulta que sigue solo tiene 2 segundos y puede decirse que no se pudo obtener. Si el enlace sí contesta, la consulta conserva sus 9.5 segundos.
- **Sin cubrir:** el tope de consultas no corta un borrador lento.

## Cuentas que suman, sentido de la deuda y sistema contable lento (paquete 23, 2026-12-25)
Ejecutado con pruebas y modelo simulado por Laura. Probado por Santi con modelo real, junto con el paquete 24: puntos 1 a 6 cumplidos. Instalado en el Nod el 25-dic-2026 a las 19:20 de México, con un corte de 14.7 segundos; la reversa no se ensayó. Medido por Santi: conteo falso 0 de 7 y sistema contable congelado en 12.7 y 18.2 segundos. Quedó abierto que el freno de estado de pago degradó 1 de 5 respuestas; se corrige en el paquete 25.

- **Las partes suman el total** (`src/server/receipt-counts.ts`): «14 comprobantes: 9 ingresos, 3 notas de crédito y 1 recibo de pago» suma 13 y vuelve al modelo. También se compara cada parte por tipo, estado y moneda con lo consultado. Antes cada número se revisaba solo y pasaba si coincidía con algún grupo: 9 eran los ingresos vigentes.
- **Quién le debe a quién** (`src/server/debt-direction.ts`): lo decide el sentido que Core declara en el saldo, no el modelo. Una frase o el nombre de un dato en una tarjeta que lo invierte se escribe al derecho con la misma cifra, sin gastar otra vuelta al modelo. Aplica a texto, tarjeta y audio.
- **Sistema contable agotado** (`src/server/core-figures.ts`): cuando Core contesta «tiempo agotado», en ese turno no se le hace otra consulta. El modelo recibe la orden de decir que no obtuvo la cifra. El turno siguiente vuelve a consultar. No aplica a enlaces ni a propuestas.
- **Un mes llevado al año** (`src/server/read-figures.ts`): se acepta por 12 exacto si el texto dice «anual», «al año» o «doce meses», aunque el 12 no esté escrito.
- **Complemento como tema** (`src/server/payment-state.ts`): si la respuesta nombra un complemento y las facturas que paga, la pregunta siguiente se refiere al complemento. «Esa factura» se refiere a la factura cuando es una sola.
- **Nota al pie de una tarjeta** (`src/shared/presentation.ts`, `src/runtime/tools.ts`): hasta 600 caracteres en lugar de 220. Si aun así no cabe, termina donde termina una frase.
- **Sin cubrir:** frases de deuda en inglés, «acreedor» o «deudor», cifras redondeadas y cifras de turnos anteriores. Un desglose incompleto o introducido por «de los cuales» no se suma. El primer borrador sigue sin tope de tiempo.
- **Pendiente de decidir:** en una factura con complemento informado y sin aplicar, el ERP muestra el saldo en libros y Core dice «no se sabe». Propuesta sin construir: que los dos digan el saldo en libros y el importe informado sin aplicar.

## Tiempo de cada paso de una respuesta (paquete 24, 2026-12-25)
Ejecutado con pruebas y modelo simulado por Laura. Probado por Santi con modelo real, junto con el paquete 23: puntos 1 a 6 cumplidos. Instalado en el Nod el 25-dic-2026 a las 19:20 de México, con un corte de 14.7 segundos; la reversa no se ensayó. El escenario L3 promedió 14.1 segundos.

- **Qué deja** (`src/runtime/turn-steps.ts`): un renglón por turno en el registro del servidor, `{"event":"turn_steps",…}`, con el total, cuántas correcciones hubo y la lista de pasos: preparación, cada vuelta del modelo, cada herramienta y cada entrega de la respuesta.
- **Cómo se lee:** `at` es en qué milisegundo del turno empezó el paso y `ms` cuánto duró. `firstMs` es lo que el modelo tardó en empezar a contestar; el resto es lo que tardó en razonar y escribir. Una entrega devuelta dice qué freno la devolvió. Los pasos se pueden encimar, así que no se suman.
- **Sin texto de la conversación:** solo nombres de modelo y herramienta, cantidades de tokens, tiempos y resultados. Nunca la pregunta, la respuesta, los parámetros ni lo leído.
- **Sin cubrir:** lo que el mensaje espera antes de que empiece el turno, las llamadas de voz en vivo y el detalle de lo que tarda Core por dentro. Un turno de más de 200 pasos dice cuántos dejó fuera.
- **No cambia ningún tope de tiempo.** El corte del primer borrador espera la medición de Santi.

## Estado de pago conocido, tarjetas en español y día de México (paquete 25, 2026-12-25)
Ejecutado con pruebas y modelo simulado por Laura; sin validación independiente, sin instalar y sin ver con un modelo real.

- **Un estado que Core sí dio** (`src/server/payment-state.ts`): si la consulta trae una factura «Pagado en parte» y otras de estado desconocido, una frase cierta sobre la primera se devolvía cuando las otras aparecían cerca, o cuando el renglón llevaba dos puntos. Ya no. Lo que sí se detiene sigue igual: afirmar o negar el pago de una factura cuyo estado no se conoce.
- **Qué se le dice al modelo al devolver:** los datos leídos de cada comprobante (estado, total, pagado y saldo pendiente), con la orden de afirmarlos y no llamarlos desconocidos. Solo los de estado desconocido se contestan como «no se sabe». También se le pide no mencionar la revisión.
- **Medición:** de 36,000 redacciones ciertas armadas por combinación, antes se devolvían 21,530 y ahora 0. De las falsas probadas, no pasa ninguna que antes se detuviera.
- **Notas de tarjeta en inglés** (`src/server/card-language.ts`, `src/runtime/tools.ts`): la frase la redactó el modelo; no hay texto fijo en inglés. La herramienta ahora pide los textos de la tarjeta en el idioma de la conversación. Si la respuesta va en español y la nota trae una frase en inglés, regresa una sola vez para traducirla. Si el modelo insiste, sale como está.
- **Sin cubrir en las notas:** frases muy cortas («Current receipts only»), títulos, etiquetas y celdas. Ahí solo queda la instrucción al modelo.
- **El día de la persona** (`src/shared/date-locale.ts`, `src/runtime/time-context.ts`, `src/runtime/prompt.ts`): «hoy», las horas de los mensajes anteriores y las de tareas van en la zona guardada de la persona. Si no hay, en `America/Mexico_City`. Antes el modelo recibía la hora UTC, y desde las 18:00 de México decía el día siguiente. Aplica también a memoria, historial, límites de gasto, reportes, horas de silencio y primer resumen.
- **Costo:** quien no tenga zona guardada y viva fuera del centro de México verá la hora de México hasta que guarde la suya.

## Reportes guardados y biblioteca legal (paquete 27, 2026-12-26)
Ejecutado con pruebas y modelo simulado por Laura; sin validación independiente, sin instalar y sin ver con un modelo real. Necesita el paquete 16 de Core, que está apagado fuera de laboratorio.

- **Orden de las fuentes** (`src/runtime/prompt.ts`): primero la consulta propia, luego un reporte guardado y luego la biblioteca legal. El conocimiento general del modelo solo explica conceptos: nunca da una cifra ni una regla fiscal como cierta. Es una instrucción al modelo, no un freno.
- **La fuente la escribe el servidor** (`src/server/report-sources.ts`): si la respuesta usa una cifra de un reporte leído en ese turno, se agrega un renglón con el reporte, la razón social, el periodo y la hora de la consulta. Si cita un artículo que se leyó, se agrega la ley, el artículo y la última reforma. No se repite si la respuesta ya lo dice.
- **Dos fuentes que no coinciden:** si en el turno se leyeron un reporte y la consulta propia que contesta lo mismo, y difieren por más de un centavo, no sale ninguna de las dos cifras. La respuesta nombra las dos fuentes. En el registro queda `report_sources_differ` con el nombre del reporte, sin importes ni empresa.
- **Qué se compara:** cargos y abonos de la balanza, y el total por cobrar y por pagar. No se compara una consulta filtrada, con cierre anual o que avisa que deja algo fuera.
- **Interruptor:** `LINKOO_COMPARE_SOURCES=off` apaga la comparación; sin valor está encendida. La fuente no se apaga.
- **Pregunta sin reporte** (`src/server/trust.ts`): `reporte_faltante_anotar` se manda sin pedir confirmación solo si lleva las tres palabras de listas cerradas y nada más. Si la persona tiene reglas propias, esas mandan.
- **Sin cubrir:** el IVA del mes y los resultados no se comparan. Un artículo citado sin haberse leído no se detiene. Un conteo chico solo lleva fuente cuando se leyó un solo reporte. Los importes que trae el texto de una ley cuentan como leídos.

## Desglose con todos sus grupos (paquete 26, 2026-12-26)
Ejecutado con pruebas y modelo simulado por Laura; sin validación independiente, sin instalar y sin ver con un modelo real. Va encima del paquete 27.

- **Desglose incompleto** (`src/server/receipt-counts.ts`): si la respuesta da el total de comprobantes de la consulta, cuenta por lo menos dos tipos y no nombra otro que sí existe, vuelve una vez con el nombre de lo que falta. La segunda vez sale como esté, porque sus números son correctos.
- **Si solo llegaron los totales:** el servidor no sabe qué son los comprobantes que las sumas no cuentan. El aviso pide decir cuántos son y que la consulta no los distingue.
- **No vuelve** si la persona preguntó por un tipo o puso una condición, si hubo más de una consulta de comprobantes, si hay una imagen o si la respuesta dice que es una parte («incluye», «otros», «el resto»).
- **La corrección que nadie vio:** el aviso ya pedía no mencionar la revisión desde el paquete 22, y aun así una respuesta empezó con «Corrección a los conteos». Ahora dice que la persona no vio el borrador y que se escriba como primera respuesta. Es una instrucción al modelo, no un freno.

## Palabras de los comprobantes y respuesta descartada (paquete 28, 2026-12-26)
Reportado por QA con un modelo real; corregido por Laura solo en la instrucción al modelo (`src/runtime/prompt.ts`). Es una instrucción, no un freno: falta verlo con un modelo real. Va encima del paquete 26.

- **«Ingreso» y «egreso» no se confunden**, y consultar la contabilidad no pide permiso.
- **«Sin póliza»** quiere decir que hoy no tiene una vigente. Pudo tener una anulada: no se dice que nunca se registró.
- **Un conteo «sin póliza»** solo cuenta los de ingreso, y la respuesta lo dice.
- **Una respuesta de Core descartada por no poder verificarse** no se arregla esperando: ya no se ofrece reintentar en unos minutos.
