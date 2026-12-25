# Santa Bárbara 3D

Web de portafolio, en español, sobre un estudio de geoestadística bayesiana con datos censurados: el suelo de la mina Santa Bárbara (Huancavelica, Perú). El visitante entra por un mapa 3D, recorre el método con laboratorios que corren en el navegador, ve los resultados frente a los métodos clásicos y encuentra el contexto del lugar.

La web está publicada en https://santa-barbara-3d.diego-araujo1.workers.dev

Las cifras no se recalculan aquí. Salen de resultados ya archivados del estudio, y la web solo reproduce en vivo algunos cálculos con parámetros fijos, siempre rotulados como ejercicio.

![Explorar, en escritorio](docs/capturas/explorar_escritorio.webp)

| Método                                          | Resultados                                              | Contexto                                            |
| ----------------------------------------------- | ------------------------------------------------------- | --------------------------------------------------- |
| ![Método](docs/capturas/metodo_escritorio.webp) | ![Resultados](docs/capturas/resultados_escritorio.webp) | ![Contexto](docs/capturas/contexto_escritorio.webp) |

En el celular, cada vista se reacomoda y mantiene su página:

| Explorar                                                  | Método                                                | Resultados                                                    | Contexto                                                  |
| --------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------- | --------------------------------------------------------- |
| ![Explorar en celular](docs/capturas/explorar_movil.webp) | ![Método en celular](docs/capturas/metodo_movil.webp) | ![Resultados en celular](docs/capturas/resultados_movil.webp) | ![Contexto en celular](docs/capturas/contexto_movil.webp) |

## Qué hay

Cada vista se muestra por páginas, no en un solo desplazamiento largo. Cada control lleva debajo una «Lectura» que cambia con él: lo que se ve, qué significa y qué no se puede concluir. Sus frases salen de reglas fijas y de cifras calculadas en el momento, no de texto escrito a mano.

| Vista      | Ruta                                 | Qué muestra                                                                                                                                                                                                                                                                            |
| ---------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Explorar   | `/`                                  | Terreno 3D con imagen satelital, las 114 muestras de suelo, las labores, el agua y los sedimentos. Capas de concentración, incertidumbre y probabilidad de superar un estándar. Dos laboratorios: datos invisibles y dónde medirías.                                                   |
| Método     | `/metodo`, `/metodo/1` a `/metodo/8` | Ocho estaciones, vistas primero en una escena 3D con una miniatura hecha con datos reales por estación: los datos, el límite de detección, el modelo por niveles, los priors, la verosimilitud censurada, el hamiltoniano (con superficie que se gira), la predicción y la validación. |
| Resultados | `/resultados`                        | Nueve páginas con el modelo censurado frente al GP con L/2 y al kriging con L/2, el costo de equivocarse, qué tan firme es la cifra del cadmio y qué pruebas falló el modelo.                                                                                                          |
| Contexto   | `/contexto`                          | El lugar y sus fotos con crédito, titulares y precios de metales, el informe y los datos, y el panel de conexiones con el estado de cada fuente.                                                                                                                                       |

Una guía de botones, disponible en toda la web, mueve la cámara, cambia la capa o lleva a una estación. Su árbol de decisiones es un JSON editable (`public/datos/guia.json`). No tiene campo de texto.

El selector de metal aparece solo donde cambia algo. El metal, la capa, el estándar y la cámara van en la dirección, así que cada vista se puede compartir.

En el celular la navegación va abajo, los botones miden al menos 44 px y el botón «atrás» del navegador vuelve a la página anterior. En escritorio, cada panel ajusta su contenido al alto disponible: lo agranda si sobra espacio (más en monitores grandes) y lo achica hasta 86 % si no cabe, para que nada quede cortado ni haya que desplazarse.

## Correrlo en local

```
npm install
npm run dev
npm test
```

La web queda en http://localhost:5173. `npm run build` construye la versión final en `dist/` y `npm run test:e2e` corre las pruebas de navegador sobre ella (hay que construir antes). Con `URL_WEB=https://tu-web npm run test:e2e` las mismas pruebas corren contra una web ya publicada.

## Despliegue

La web se sirve como Cloudflare Workers con archivos estáticos (plan gratis, sin dominio propio). `wrangler.jsonc` declara la carpeta `dist/`, el espacio KV `CONTEXTO` y los cinco horarios del cron. Para publicarla desde cero:

```
npx wrangler kv namespace create CONTEXTO
npm run build
npx wrangler deploy
```

El identificador que devuelve el primer comando va en `kv_namespaces` de `wrangler.jsonc`. Las cabeceras de seguridad están en `public/_headers`.

Los buscadores pueden indexar la web: `public/robots.txt` lo permite y apunta al `sitemap.xml`. Al compilar, `vite.config.ts` publica el HTML de cada ruta con su propia dirección canónica (sin parámetros) y genera el sitemap con esas mismas rutas, tomadas de `src/ui/rutas.ts`. Una dirección que no existe lleva `noindex`. Solo `/api/contexto` conserva la cabecera `X-Robots-Tag: noindex`.

## Qué hay dentro

```
src/escena/        terreno, luz, cámara, capas y puntos
src/modelo/        GP, censura, kriging, HMC y Metropolis, sin dependencias de React
src/vistas/        explorar, método, resultados, contexto
src/laboratorios/  datos invisibles, dónde medirías, priors, hamiltoniano
src/guia/          guía de botones
src/contexto/      lectura y filtro de noticias y precios
worker/            /api/contexto y el cron
public/datos/      datos exportados, con manifiesto y huellas
scripts/           exportación de datos, escena, respaldo de Contexto
pruebas/           Vitest y Playwright
```

El cálculo pesado corre en Web Workers y se cancela si la persona mueve otra vez el control. Los gráficos 2D son SVG propio con `d3-scale` y `d3-shape`, y las fórmulas usan KaTeX.

## Datos

`scripts/exportar_datos.py` lee los archivos originales del estudio y escribe versiones ligeras en `public/datos/`, con un `manifiesto.json` que guarda forma, unidades, extensión, fuente, fecha y huella SHA-256 de cada archivo. `scripts/preparar_escena.py` descarga una sola vez el relieve y la imagen satelital y deja el terreno en `public/datos/terreno/`. `scripts/geografia.py` simplifica los límites del INEI para el mapa de ubicación. `node scripts/validar_datos.mjs` comprueba las huellas y los esquemas.

```
python scripts/exportar_datos.py --origen RUTA/proyecto_metales_bayesiano
python scripts/preparar_escena.py
npm run validar
```

La malla del modelo tiene 61 por 121 celdas de 50 m (EPSG:32718). La fila 0 es el borde sur y la columna 0 el borde oeste.

## Noticias y precios

El Worker (`worker/index.ts`) responde `GET /api/contexto` con la última copia buena de los titulares y de los precios del BCRP. Un cron diario, repartido en cinco horarios para no pasar el límite de cálculo del plan gratis, consulta pocas fuentes por vez. Si una fuente falla, se conserva su copia anterior con su fecha y la web lo avisa. Si la API no responde, la web usa la copia incluida en `public/datos/contexto.json`, que se regenera con `npm run contexto`.

De cada noticia solo se guarda el titular, el medio, la fecha y el enlace. Todo texto externo se limpia y solo se aceptan enlaces https.

## Pruebas

- Vitest: motor estadístico (verosimilitud censurada, GP, kriging contra PyKrige, HMC), cifras archivadas, geografía, Contexto, guía y Worker con red simulada.
- Playwright, en escritorio, en celular (Chromium) y en WebKit con un iPhone simulado: las cuatro vistas, las ocho estaciones, coherencia de una misma cifra entre Explorar, Método, Resultados y las lecturas, historial del navegador, Contexto con fuentes caídas, mapa plano sin WebGL, guía y accesibilidad con axe.
- Pruebas de las lecturas: cada regla se prueba en varios estados y metales.
- Pantallas: todas las páginas se miden en cinco tamaños de escritorio (de 1280×720 a 2560×1440) y seis de celular. Se revisa que ningún panel deje más de 20 % de su alto vacío, que nada quede cortado, que lo táctil mida 44 px y que la letra de los gráficos se lea.
- Una prueba comprueba que cada control (deslizadores, botones, pestañas) cambia algo en la página.
- `npm run limpieza` busca en el repositorio y en su historial cadenas que no deben estar.

## Límites de lo que se ve

- No es un mapa oficial ni un diagnóstico. Sale de 114 muestras de suelo de 2018 y de un modelo.
- Superar un estándar no significa daño a la salud. La web no da consejos médicos ni de remediación.
- El estándar agrícola se aplica a toda la malla, incluidos botaderos y relaveras.
- El agua y el sedimento son datos medidos, sin modelo. Las distancias en línea recta no prueban transporte.
- La ventaja del modelo con verosimilitud censurada dependió del nivel de censura, del metal y del criterio. La cifra del cadmio es condicional: cambia con el centro del prior y con cuatro puntos.

## Licencia

Código bajo licencia MIT (ver `LICENSE`). Los créditos de datos, fotos y librerías están en `CREDITOS.md`.
