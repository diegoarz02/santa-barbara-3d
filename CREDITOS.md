# Créditos

## Datos del estudio

- Informe OEFA N.° 00341-2018-OEFA/DEAM-STEC (evaluación ambiental de la unidad minera Santa Bárbara, Huancavelica, 2018): suelo, agua y sedimento.
- Datos abiertos del OEFA: https://datosabiertos.oefa.gob.pe
- Repositorio del estudio: https://github.com/diegoarz02/censored-gp-santa-barbara
- Registro del estudio en Zenodo: https://doi.org/10.5281/zenodo.25404042

## Relieve, imagen satelital y límites

- Relieve: © Mapterhorn (https://mapterhorn.com/attribution). Se descargó una vez y se sirve una copia reducida.
- Imagen satelital: EOxCloudless https://cloudless.eox.at por EOX IT Services GmbH (contiene datos Copernicus Sentinel modificados 2016 y 2017). Licencia CC BY 4.0. Se sirve una copia reducida.
- Límites político-administrativos: INEI, 2023 (https://www.inei.gob.pe/). Los contornos se simplificaron para el mapa de ubicación de la vista Contexto.

## Fotos (Wikimedia Commons)

Cada foto se redujo de tamaño y se convirtió a WebP. Las de licencia CC BY-SA 4.0 se comparten con esa misma licencia.

- «Estructura de madera y galpones del complejo minero». Autor: LizbetCortez. Licencia CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Original: https://commons.wikimedia.org/wiki/File:Complejo_Minero_de_Santa_B%C3%A1rbara,_Huancavelica.jpg
- «Edificios de la planta concentradora de mercurio». Autor: GRIMANESA CCANTO CABALLON. Licencia CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/). Original: https://commons.wikimedia.org/wiki/File:Planta_Concentradora_de_mercurio_Santa_Barbara_Huancavelica_03.jpg
- «Mina Botija, a tajo abierto». Autor: GRIMANESA CCANTO CABALLON. Licencia CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/). Original: https://commons.wikimedia.org/wiki/File:MINA_BOTIJA_A_TAJO_ABIERTO-SANTA_BARBARA-HUANCAVELICA_01.jpg
- «Campamento de procesamiento de minerales». Autor: Aimarcito. Licencia CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/). Original: https://commons.wikimedia.org/wiki/File:Campamento_de_procesamiento_de_minerales,_mina_de_Santa_Barbara,_Huancavelica,_Per%C3%BA.jpg
- «Ladera removida de la mina a tajo abierto». Autor: Stefani Luna. Licencia CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/). Original: https://commons.wikimedia.org/wiki/File:LAS_SECUELAS_DE_LA_MINA_A_TAJO_ABIERTO_SANTA_BARBARA_-_HUANCAVELICA._04.jpg
- «Huancavelica desde el mirador de Santa Bárbara». Autor: LizbetCortez. Licencia CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Original: https://commons.wikimedia.org/wiki/File:Vista_panor%C3%A1mica_de_la_ciudad_de_Huancavelica,_desde_el_mirador_de_Santa_B%C3%A1rbara.jpg

## Noticias y precios

- Precios de cobre (LME), oro (LBMA) y plata (H. Harman): series mensuales del Banco Central de Reserva del Perú (BCRP), https://estadisticas.bcrp.gob.pe/estadisticas/series/
- Titulares por RSS de Rumbo Minero, Energiminas, Minería y Energía, Actualidad Ambiental y Mongabay Latam. Solo se muestra el titular, el medio, la fecha y el enlace a la nota. No se copia el texto. Cada medio es dueño de sus contenidos.

## Referencias del método

- Cooke, C. A., Balcom, P. H., Biester, H. y Wolfe, A. P. (2009). Over three millennia of mercury pollution in the Peruvian Andes. Proceedings of the National Academy of Sciences, 106(22), 8830-8834. https://doi.org/10.1073/pnas.0900517106
- Currie, L. A. (1968). Limits for qualitative detection and quantitative determination: Application to radiochemistry. Analytical Chemistry, 40(3), 586-593. https://doi.org/10.1021/ac60259a007
- De Oliveira, V. (2005). Bayesian inference and prediction of Gaussian random fields based on censored data. Journal of Computational and Graphical Statistics, 14(1), 95-115. https://doi.org/10.1198/106186005X27518
- Neal, R. M. (2011). MCMC using Hamiltonian dynamics. En S. Brooks, A. Gelman, G. L. Jones y X.-L. Meng (Eds.), Handbook of Markov Chain Monte Carlo (pp. 113-162). Chapman & Hall/CRC.
- Tobin, J. (1958). Estimation of relationships for limited dependent variables. Econometrica, 26(1), 24-36. https://doi.org/10.2307/1907382

## Letras

- Archivo y JetBrains Mono, licencia SIL Open Font License 1.1, vía @fontsource.

## Librerías

Las que viajan en la web (revisadas en `package-lock.json`):

- MIT: React, React DOM, React Router, Three.js, React Three Fiber, drei, zustand, KaTeX y sus dependencias.
- ISC: d3-scale, d3-shape y los módulos d3 de los que dependen.
- Apache-2.0 y BSD-3-Clause: paquetes auxiliares de drei que no se incluyen en el código final de la web.
- SIL OFL 1.1: las letras de @fontsource.

Solo de desarrollo (no viajan con la web): Vite, Vitest, Playwright, ESLint, Prettier, TypeScript y Wrangler (MIT o Apache-2.0); axe-core y @axe-core/playwright (MPL-2.0), usados para revisar la accesibilidad.
