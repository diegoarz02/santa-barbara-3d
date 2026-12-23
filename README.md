# Santa Bárbara 3D

Web de portafolio, en español, sobre un estudio de geoestadística bayesiana con datos censurados: el suelo de la mina Santa Bárbara (Huancavelica, Perú). El visitante entra por un mapa 3D, recorre la metodología con simuladores, ve los resultados frente al método clásico y encuentra el contexto del lugar.

Este proyecto es independiente del estudio que le da origen. Las cifras no se recalculan aquí: salen de resultados ya archivados, y la web solo reproduce en vivo algunos cálculos con parámetros fijos.

> Este README se completa en la etapa de pulido. Por ahora describe la base de datos.

## Datos

`scripts/exportar_datos.py` lee los archivos originales y escribe versiones ligeras en `public/datos/`, con un `manifiesto.json` que guarda forma, unidades, extensión, fuente, fecha y huella SHA-256 de cada archivo. `scripts/preparar_escena.py` descarga una sola vez el relieve y la imagen satelital y deja el terreno en `public/datos/terreno/`. `node scripts/validar_datos.mjs` comprueba las huellas y los esquemas.

```
python scripts/exportar_datos.py --origen RUTA/proyecto_metales_bayesiano
python scripts/preparar_escena.py
npm run validar
```

La malla del modelo tiene 61 por 121 celdas de 50 m (EPSG:32718). La fila 0 es el borde sur y la columna 0 el borde oeste.

## Licencia

Código bajo licencia MIT (ver `LICENSE`). Los créditos de datos, imágenes y librerías están en `CREDITOS.md`.
