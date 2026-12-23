#!/usr/bin/env python
"""Genera casos fijos de kriging ordinario con PyKrige para comparar el kriging de la web.

Lee solo `public/datos/modelo.json` y escribe `pruebas/control/kriging_python.json`.
Mismos argumentos que la línea base del estudio: variograma esférico, 12 intervalos, coordenadas
euclidianas en km. Los censurados entran sustituidos por log(L/2).
"""
import json
import math
from pathlib import Path

import numpy as np
import pykrige
from pykrige.ok import OrdinaryKriging

RAIZ = Path(__file__).resolve().parent.parent
m = json.loads((RAIZ / "public/datos/modelo.json").read_text(encoding="utf-8"))
xy = np.array(m["xy"], float)
cE, cN = m["centro_utm"]
E0, N0, NX, NY, PASO = 502103, 8579459, 61, 121, 50
celdas = np.array([[(E0 + c * PASO - cE) / 1000.0, (N0 + f * PASO - cN) / 1000.0] for f in range(NY) for c in range(NX)])
destino = celdas[::47]  # 157 celdas repartidas por todo el dominio


def caso(nombre, metal, nivel):
    y = np.array([np.nan if v is None else v for v in m["metales"][metal]["y"]], float)
    lim = m["metales"][metal]["limite"]
    if lim is not None:  # datos censurados reales: L fijo
        lim_log = math.log(lim)
        cen = np.isnan(y)
    else:  # ocultar por cuantil
        orden = np.sort(y)
        lim_log = float(orden[int(math.floor(nivel * len(y)))])
        cen = y < lim_log
    z = np.where(cen, lim_log - math.log(2.0), y)
    ok = OrdinaryKriging(xy[:, 0], xy[:, 1], z, variogram_model="spherical", enable_plotting=False, coordinates_type="euclidean", nlags=12)
    mu, var = ok.execute("points", destino[:, 0], destino[:, 1])
    p = [float(v) for v in ok.variogram_model_parameters]
    return {
        "nombre": nombre, "metal": metal, "nivel": nivel, "n_censurados": int(cen.sum()), "limite_log": lim_log,
        "z": [float(v) for v in z], "parametros": {"psill": p[0], "rango": p[1], "pepita": p[2]},
        "media": [float(v) for v in np.asarray(mu).ravel()], "varianza": [float(v) for v in np.asarray(var).ravel()],
    }


casos = [caso("Cd con datos reales (L/2)", "Cd", 0), caso("As con 40 % oculto", "As", 0.4), caso("Pb con 80 % oculto", "Pb", 0.8), caso("Hg con 20 % oculto", "Hg", 0.2)]
salida = {"pykrige": pykrige.__version__, "destino": [float(v) for v in destino.ravel()], "xy": [float(v) for v in xy.ravel()], "casos": casos}
(RAIZ / "pruebas/control/kriging_python.json").write_text(json.dumps(salida), encoding="utf-8")
for c in casos:
    print(c["nombre"], c["n_censurados"], {k: round(v, 4) for k, v in c["parametros"].items()})
