---
tipo: modulo
estado: en laboratorio
actualizado: 2026-12-24
tags: [linkoo, adjuntos, fotos]
---
# Fotos y adjuntos

> [!info] Estado
> Hecho y probado en Chromium a 390 px con archivos sintéticos. Sin desplegar y sin probar en un iPhone real.

## Por qué
El modelo solo ve PNG, JPEG y WebP de hasta 3.75 MB cada uno y 16 MB por mensaje. Una foto de iPhone suele pesar más o venir en HEIC: subía bien, pero Linkoo no la veía y nadie avisaba.

## Cómo funciona
- `src/shared/model-images.ts`: tipos y topes. Los usan el runtime y la web, así no se separan.
- `src/web/lib/photo.ts`: antes de subir, la foto que no cabe se reduce a 2048 px y se convierte a JPEG al 85 %. Si aún pesa de más: 70 %, luego 1536 px y 1024 px. Respeta la orientación y pone fondo blanco a lo transparente.
- Lo que ya cabe viaja sin tocarse. GIF, SVG, PDF y demás archivos tampoco se tocan.
- `src/web/components/composer.tsx` convierte dentro de la cola de subida y muestra los avisos sobre el cuadro de texto.
- `src/web/lib/native-actions.ts`: lo que entrega la app de iPhone se acepta por partes. Se queda lo que sirve y se avisa cuántos quedaron fuera por cantidad (10), tamaño (90 MB en total) o lectura.

## Avisos visibles
Foto que no se pudo preparar, archivo de más de 90 MB, más de 10 a la vez desde la app, archivo ilegible y demasiadas fotos en un mensaje.

## Límites conocidos
Ver [[Pendientes]] y [[App iOS nativa]].
