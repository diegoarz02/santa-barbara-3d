#!/usr/bin/env python
"""Exporta los datos del estudio a archivos ligeros para la web.

Solo lee el proyecto original; no modifica nada ahí ni vuelve a correr ningún ajuste MCMC.
Todo lo que escribe va a `public/datos/`.

Uso:
    python scripts/exportar_datos.py --origen RUTA_AL_PROYECTO

`RUTA_AL_PROYECTO` es la carpeta `proyecto_metales_bayesiano` (también sirve la variable de
entorno SB_ORIGEN). Los nombres de las fuentes dentro del manifiesto son rutas relativas a esa
carpeta.

Convenciones de las mallas
--------------------------
* Malla de 61 columnas (este) por 121 filas (norte), celdas de 50 m, EPSG:32718.
* Primera celda: este 502103, norte 8579459 (esquina suroeste). Fila 0 = borde sur, columna 0 =
  borde oeste. Índice de celda = fila * 61 + columna.
* Las capas se guardan en uint16 cuantizado entre un mínimo y un máximo que figuran en el
  manifiesto.
"""
from __future__ import annotations

import argparse
import datetime
import hashlib
import json
import os
import re
from pathlib import Path

import h5py
import numpy as np
import pandas as pd

RAIZ = Path(__file__).resolve().parent.parent
SALIDA = RAIZ / "public" / "datos"

METALES = ["Hg", "Pb", "As", "Ba", "Cd"]  # los cinco del modelo
ANALITOS = ["Hg", "Pb", "As", "Ba", "Cd", "Co", "Sb", "Ag", "Bi", "Ni"]
NX, NY = 61, 121
E0, N0, PASO = 502103, 8579459, 50
SEMILLA_MAPAS_POSIBLES = 20261223
N_MAPAS_POSIBLES = 30
MAX_ITER_CADENA = 250

MANIFIESTO: list[dict] = []
AVISOS: list[str] = []


# --------------------------------------------------------------------------------------------
# utilidades
# --------------------------------------------------------------------------------------------
def sha256(ruta: Path) -> str:
    h = hashlib.sha256()
    with open(ruta, "rb") as f:
        for bloque in iter(lambda: f.read(1 << 20), b""):
            h.update(bloque)
    return h.hexdigest()


def escribir_json(nombre: str, obj, **meta) -> Path:
    ruta = SALIDA / nombre
    ruta.parent.mkdir(parents=True, exist_ok=True)
    with open(ruta, "w", encoding="utf-8", newline="\n") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    registrar(ruta, **meta)
    return ruta


def escribir_bin(nombre: str, arr: np.ndarray, **meta) -> Path:
    ruta = SALIDA / nombre
    ruta.parent.mkdir(parents=True, exist_ok=True)
    with open(ruta, "wb") as f:
        f.write(np.ascontiguousarray(arr).astype(arr.dtype.newbyteorder("<")).tobytes())
    meta.setdefault("dtype", str(arr.dtype))
    meta.setdefault("forma", list(arr.shape))
    registrar(ruta, **meta)
    return ruta


def registrar(ruta: Path, descripcion: str = "", fuente: str = "", unidades: str = "", extension=None, **extra):
    MANIFIESTO.append(
        {
            "archivo": ruta.relative_to(SALIDA).as_posix(),
            "descripcion": descripcion,
            "fuente": fuente,
            "unidades": unidades,
            "extension": extension,
            "bytes": ruta.stat().st_size,
            "sha256": sha256(ruta),
            **extra,
        }
    )


def q16(a: np.ndarray, lo: float | None = None, hi: float | None = None):
    """Cuantiza a uint16. Devuelve (arreglo, lo, hi)."""
    a = np.asarray(a, float)
    lo = float(np.min(a)) if lo is None else lo
    hi = float(np.max(a)) if hi is None else hi
    if hi <= lo:
        hi = lo + 1.0
    q = np.clip(np.rint((a - lo) / (hi - lo) * 65535.0), 0, 65535).astype("<u2")
    return q, lo, hi


def localizar(origen: Path, nombre: str) -> Path:
    """Busca un archivo de resultados por su nombre dentro de `outputs/` (el nombre es único)."""
    hallados = [p for p in (origen / "outputs").rglob(nombre) if p.is_file()]
    if len(hallados) != 1:
        raise FileNotFoundError(f"{nombre}: se esperaba un único archivo y hay {len(hallados)}")
    return hallados[0]


def redondear(x, n=6):
    return None if x is None or (isinstance(x, float) and not np.isfinite(x)) else round(float(x), n)


def parsear_medida(v):
    """Un número es un valor detectado; {"lt": x} es «menor que x» (no detectado)."""
    if v is None or (isinstance(v, float) and np.isnan(v)):
        return None
    if isinstance(v, str):
        s = v.strip().replace(",", ".")
        # Un valor del origen trae «<0.0.00003» (error de tipeo). Todos los demás mercurios totales
        # no detectados dicen «<0.00003», así que se lee así y se deja constancia en el manifiesto.
        m_tipeo = re.match(r"^<\s*0\.(0\.\d+)$", s)
        if m_tipeo:
            s = "<" + m_tipeo.group(1)
            aviso = "Un valor de mercurio total en agua (punto AS-QHual-01) viene como «<0.0.00003» en el origen; se leyó como «<0.00003», igual que los demás no detectados de mercurio total."
            if aviso not in AVISOS:
                AVISOS.append(aviso)
        m = re.match(r"^<\s*([0-9.]+(?:[eE][-+]?\d+)?)$", s)
        if m:
            return {"lt": float(m.group(1))}
        try:
            return float(s)
        except ValueError:
            return None
    return float(v)


# --------------------------------------------------------------------------------------------
# 1. suelo, modelo y labores
# --------------------------------------------------------------------------------------------
def exportar_suelo(origen: Path):
    df = pd.read_csv(origen / "data/final/santa_barbara_soil.csv")
    assert len(df) == 1140 and df.location_id.nunique() == 114

    est = {}
    for a in ANALITOS:
        s = df[df.analyte == a].iloc[0]
        if not np.isnan(s.eca_agricultural):
            est[a] = {"agricola": float(s.eca_agricultural), "residencial": float(s.eca_residential)}

    base = df[df.analyte == "Hg"].sort_values("location_id").reset_index(drop=True)
    puntos = []
    for _, r in base.iterrows():
        sub = df[df.location_id == r.location_id].set_index("analyte")
        valores = {}
        for a in ANALITOS:
            fila = sub.loc[a]
            valores[a] = {"lt": float(fila.reported_limit)} if bool(fila.censored) else float(fila.value)
        puntos.append(
            {
                "id": r.location_id,
                "nombre": r.point_name,
                "e": int(r.easting),
                "n": int(r.northing),
                "lon": redondear(r.lon, 6),
                "lat": redondear(r.lat, 6),
                "alt": redondear(r.elev_oefa, 1),
                "pendiente": redondear(r.slope_deg, 2),
                "sector": r.sector,
                "estrato": r.stratum,
                "tipo": r.sample_type,
                "fecha": r.date,
                "descripcion": r.description,
                "dist_labor_m": redondear(r.dist_any_working_m, 1),
                "valores": valores,
            }
        )

    # --- modelo: coordenadas centradas, covariables estandarizadas, log-concentración ---
    E = base.easting.to_numpy(float)
    N = base.northing.to_numpy(float)
    cE, cN = float(E.mean()), float(N.mean())
    cols = {
        "elev_oefa": base.elev_oefa.to_numpy(float),
        "slope_deg": base.slope_deg.to_numpy(float),
        "log_dist_dump": np.log(base.dist_waste_dump_m.to_numpy(float)),
        "log_dist_city": np.log(base.dist_city_m.to_numpy(float)),
    }
    media = {k: float(v.mean()) for k, v in cols.items()}
    desv = {k: float(v.std(ddof=0)) for k, v in cols.items()}
    Z = np.column_stack([(v - v.mean()) / v.std(ddof=0) for v in cols.values()])
    bg = (base.stratum == "background").astype(int).to_numpy()
    comp = (base.sample_type == "composite").astype(int).to_numpy()

    post = pd.read_csv(origen / "outputs/v16_ppc/TABLE_posterior_final.csv")
    metales = {}
    for m in METALES:
        s = df[df.analyte == m].set_index("location_id").loc[base.location_id]
        cens = s.censored.to_numpy(bool)
        y = np.where(cens, np.nan, np.log(np.where(cens, 1.0, s.value.to_numpy(float))))
        det = y[~np.isnan(y)]
        p = post[post.analyte == m].set_index("parameter")["mean"]
        metales[m] = {
            "y": [None if np.isnan(v) else redondear(v, 8) for v in y],
            "limite": float(s.reported_limit.max()) if cens.any() else None,
            "n_censurados": int(cens.sum()),
            "m0": redondear(det.mean(), 8),
            "estandar": est[m],
            "hiper": {
                "beta0": float(p["beta0"]),
                "b_background": float(p["b_background"]),
                "beta": [float(p["beta_elev_oefa"]), float(p["beta_slope_deg"]), float(p["beta_log_dist_dump"]), float(p["beta_log_dist_city"])],
                "ell_E": float(p["ell_E_km"]),
                "ell_N": float(p["ell_N_km"]),
                "sigma_tot": float(p["sigma_tot"]),
                "rho": float(p["rho"]),
                "sigma_f": float(p["sigma_f(eta)"]),
                "sigma_n": float(p["sigma_n"]),
                "log_tau": float(p["log_tau"]),
            },
        }

    escribir_json(
        "suelo.json",
        {
            "crs": "EPSG:32718",
            "fuente_informe": "OEFA, Informe N.° 00341-2018-OEFA/DEAM-STEC",
            "analitos": ANALITOS,
            "unidad": "mg/kg",
            "estandares": est,
            "puntos": puntos,
        },
        descripcion="114 ubicaciones de suelo por 10 analitos; {lt: x} es «menor que x»",
        fuente="data/final/santa_barbara_soil.csv",
        unidades="mg/kg",
        extension={"este": [int(E.min()), int(E.max())], "norte": [int(N.min()), int(N.max())]},
    )
    escribir_json(
        "modelo.json",
        {
            "centro_utm": [cE, cN],
            "covariables": list(cols.keys()),
            "media_cov": [media[k] for k in cols],
            "sd_cov": [desv[k] for k in cols],
            "xy": [[redondear((e - cE) / 1000.0, 8), redondear((n - cN) / 1000.0, 8)] for e, n in zip(E, N)],
            "Z": [[redondear(v, 8) for v in fila] for fila in Z],
            "bg": bg.tolist(),
            "comp": comp.tolist(),
            "ids": base.location_id.tolist(),
            "metales": metales,
        },
        descripcion="Entradas del modelo: coordenadas en km centradas, covariables estandarizadas, log-concentración (null si no se detectó) e hiperparámetros posteriores",
        fuente="data/final/santa_barbara_soil.csv; outputs/v16_ppc/TABLE_posterior_final.csv",
        unidades="km; log(mg/kg)",
    )

    lab = pd.read_csv(origen / "data/final/mine_workings.csv")
    assert len(lab) == 21
    escribir_json(
        "labores.json",
        {
            "crs": "EPSG:32718",
            "tipos": {"waste_dump": "Botadero", "outcrop_adit": "Afloramiento o bocamina"},
            "labores": [
                {"nombre": r.point_name, "e": int(r.easting), "n": int(r.northing), "tipo": r.feature_type, "descripcion": r.description}
                for r in lab.itertuples()
            ],
        },
        descripcion="21 labores mineras (16 botaderos y 5 afloramientos o bocaminas)",
        fuente="data/final/mine_workings.csv",
    )
    return base, puntos, (cE, cN), est


# --------------------------------------------------------------------------------------------
# 2. agua y sedimento
# --------------------------------------------------------------------------------------------
AGUA_PARAMS = {
    "Mercurio": "Hg", "Plomo": "Pb", "Arsénico": "As", "Cadmio": "Cd", "Bario": "Ba",
    "Hierro": "Fe", "Zinc": "Zn", "Cobre": "Cu",
}


def _parsear_nombre(par: str):
    """(clave, 'total' | 'disuelto' | 'campo')."""
    if par == "Potencial de hidrógeno":
        return "pH", "campo"
    if par == "Conductividad":
        return "cond", "campo"
    disuelto = par.endswith(" disuelto")
    base = par[: -len(" disuelto")] if disuelto else par
    if base in AGUA_PARAMS:
        return AGUA_PARAMS[base], "disuelto" if disuelto else "total"
    return None, None


def exportar_agua(origen: Path, base_suelo: pd.DataFrame, centro):
    import pyproj

    tr = pyproj.Transformer.from_crs("EPSG:32718", "EPSG:4326", always_xy=True)
    a = pd.read_excel(origen / "data/fase1/oefa/agua__EAC-COMPO-AMBIE-AGUA.xlsx")
    a = a[a["Número de informe"].astype(str).str.contains("00341-2018")].copy()
    assert len(a) == 3567, len(a)
    puntos = {}
    for (nombre, fecha), g in a.groupby(["Nombre del punto", "Fecha"]):
        r0 = g.iloc[0]
        p = puntos.setdefault(
            nombre,
            {
                "nombre": nombre, "e": int(r0["Este"]), "n": int(r0["Norte"]), "alt": float(r0["Altitud"]),
                "tipo": r0["Procedencia Especifica de la Muestra"], "clase": r0["Procedencia de la Muestra"],
                "descripcion": r0["Descripción de ubicación"], "muestras": [],
            },
        )
        m = {"fecha": str(pd.Timestamp(fecha).date()), "etapa": r0["Etapa"], "campo": {}, "total": {}, "disuelto": {}}
        for par, crudo in zip(g["Parámetro"].to_numpy(), g["Valor"].to_numpy()):
            clave, grupo = _parsear_nombre(par)
            if clave is None:
                continue
            val = parsear_medida(crudo)
            if val is not None:
                m[grupo][clave] = val
        p["muestras"].append(m)
    lista = sorted(puntos.values(), key=lambda p: p["nombre"])
    for p in lista:
        lon, lat = tr.transform(p["e"], p["n"])
        p["lon"], p["lat"] = redondear(lon, 6), redondear(lat, 6)
        p["muestras"].sort(key=lambda m: m["fecha"])
        p["dentro_dominio"] = bool(E0 <= p["e"] <= E0 + (NX - 1) * PASO and N0 <= p["n"] <= N0 + (NY - 1) * PASO)
    assert len(lista) == 35
    escribir_json(
        "agua.json",
        {
            "crs": "EPSG:32718", "unidad": "mg/L",
            "nota": "Los valores {lt: x} son «menor que x» (no detectados); no se convierten en número.",
            "puntos": lista,
        },
        descripcion="35 puntos de agua superficial, residual y de manantial; solo pH, conductividad y ocho metales (total y disuelto)",
        fuente="data/fase1/oefa/agua__EAC-COMPO-AMBIE-AGUA.xlsx (informe 00341-2018)", unidades="mg/L; µS/cm",
    )

    s = pd.read_excel(origen / "data/fase1/oefa/sedimento__EAC-SEDIM.xlsx")
    s = s[s["Número de informe"].astype(str).str.contains("00341-2018")].copy()
    assert len(s) == 678, len(s)
    sed = []
    for nombre, g in s.groupby("Nombre del punto"):
        r0 = g.iloc[0]
        lon, lat = tr.transform(int(r0["Este"]), int(r0["Norte"]))
        m = {}
        for par, crudo in zip(g["Parámetro"].to_numpy(), g["Valor"].to_numpy()):
            clave = "pH" if par == "Potencial de Hidrógeno Pasta" else AGUA_PARAMS.get(par)
            if clave is None:
                continue
            val = parsear_medida(crudo)
            if val is not None:
                m[clave] = val
        sed.append(
            {
                "nombre": nombre, "e": int(r0["Este"]), "n": int(r0["Norte"]), "alt": float(r0["Altitud"]),
                "lon": redondear(lon, 6), "lat": redondear(lat, 6),
                "fecha": str(pd.Timestamp(r0["Fecha"]).date()), "tipo": r0["Procedencia de la Muestra"],
                "muestra": r0["Tipo de muestra"], "descripcion": r0["Descripción de ubicación"], "valores": m,
            }
        )
    sed.sort(key=lambda p: p["nombre"])
    assert len(sed) == 12
    escribir_json(
        "sedimento.json",
        {"crs": "EPSG:32718", "unidad": "mg/kg (peso seco)", "puntos": sed},
        descripcion="12 puntos de sedimento; solo pH de pasta y ocho metales totales",
        fuente="data/fase1/oefa/sedimento__EAC-SEDIM.xlsx (informe 00341-2018)", unidades="mg/kg",
    )
    return lista, sed


def distancias_a_agua(puntos_suelo: list[dict], agua: list[dict]):
    """Distancia en línea recta (UTM) de cada punto de suelo al punto de agua más cercano."""
    aw = np.array([[p["e"], p["n"]] for p in agua], float)
    for p in puntos_suelo:
        d = np.hypot(aw[:, 0] - p["e"], aw[:, 1] - p["n"])
        j = int(np.argmin(d))
        p["agua_cercana"] = agua[j]["nombre"]
        p["dist_agua_m"] = redondear(d[j], 1)


# --------------------------------------------------------------------------------------------
# 3. mapas
# --------------------------------------------------------------------------------------------
def exportar_mapas(origen: Path):
    pm = np.load(origen / "outputs/posterior_maps.npz")
    hg = np.load(localizar(origen, "posterior_maps_Hg_refuerzo.npz"))
    cd = np.load(origen / "outputs/flip_ld_cd/maps_50m.npz")
    ar = np.load(origen / "outputs/area_excedida_posterior_arrays.npz")
    cg = np.load(origen / "outputs/flip_ld_cd/context_grid.npz")

    e, n = cg["grid_e"], cg["grid_n"]
    # orden: este varía más rápido, fila 0 = sur
    assert np.allclose(e[:NX], E0 + PASO * np.arange(NX)) and n[0] == N0 and n[-1] == N0 + PASO * (NY - 1)
    assert np.allclose(e.reshape(NY, NX), E0 + PASO * np.arange(NX)[None, :])
    assert np.allclose(n.reshape(NY, NX), (N0 + PASO * np.arange(NY))[:, None])
    for z, k in [(pm, "easting"), (hg, "easting"), (ar, "easting")]:
        assert np.array_equal(z[k], e)

    fuentes = {
        "Hg": ("posterior_maps_Hg_refuerzo.npz (ajuste final de mercurio)", hg["Hg_median"], hg["Hg_sd_y"], hg["Hg_p_agri"], hg["Hg_p_resid"]),
        "Pb": ("outputs/posterior_maps.npz", pm["Pb_median"], pm["Pb_sd_y"], pm["Pb_p_agri"], pm["Pb_p_resid"]),
        "As": ("outputs/posterior_maps.npz", pm["As_median"], pm["As_sd_y"], pm["As_p_agri"], pm["As_p_resid"]),
        "Ba": ("outputs/posterior_maps.npz", pm["Ba_median"], pm["Ba_sd_y"], pm["Ba_p_agri"], pm["Ba_p_resid"]),
        "Cd": ("outputs/flip_ld_cd/maps_50m.npz", cd["median"], cd["sd_y"], cd["p_agri"], cd["p_resid"]),
    }
    for m, (src, med, sd, pa, pr) in fuentes.items():
        capas = [np.log(med), sd, pa, pr]
        rangos = [(float(np.floor(np.log(med).min() * 100) / 100), float(np.ceil(np.log(med).max() * 100) / 100)),
                  (float(np.floor(sd.min() * 100) / 100), float(np.ceil(sd.max() * 100) / 100)), (0.0, 1.0), (0.0, 1.0)]
        stack = np.stack([q16(c.reshape(NY, NX), lo, hi)[0] for c, (lo, hi) in zip(capas, rangos)])
        escribir_bin(
            f"mapas/mapa_{m}.bin", stack,
            descripcion=f"Mapa posterior de {m}: log de la mediana, desviación estándar de log(y), P(superar agrícola) y P(superar residencial)",
            fuente=src, unidades="log(mg/kg); adimensional", capas=["log_mediana", "sd_log", "p_agricola", "p_residencial"],
            rangos=[list(r) for r in rangos], orden="[capa][fila 0 = sur][columna 0 = oeste]",
        )

    d = (ar["d_to_obs"] * 1000.0).reshape(NY, NX)
    q, lo, hi = q16(d, 0.0, 2000.0)
    escribir_bin(
        "mapas/dist_dato.bin", q, descripcion="Distancia de cada celda al dato de suelo más cercano", fuente="outputs/area_excedida_posterior_arrays.npz (d_to_obs, km, pasada a m)",
        unidades="m", rangos=[[lo, hi]], orden="[fila 0 = sur][columna 0 = oeste]",
    )
    cov = cg["cov_grid"].astype("<f4")
    escribir_bin(
        "mapas/cov_malla.bin", cov.reshape(NY, NX, 4), descripcion="Covariables estandarizadas por celda (elevación, pendiente, log distancia a botaderos, log distancia a la ciudad)",
        fuente="outputs/flip_ld_cd/context_grid.npz (cov_grid)", unidades="desviaciones estándar", orden="[fila 0 = sur][columna 0 = oeste][covariable]",
    )

    # mapa de Cd sin los cuatro puntos influyentes (solo probabilidad)
    sin4 = np.load(origen / "outputs/sens_r3/t2_fits/Cd_sin4_regla_mapa.npz")
    stack = np.stack([q16(sin4["p_agri"].reshape(NY, NX), 0.0, 1.0)[0], q16(sin4["p_resid"].reshape(NY, NX), 0.0, 1.0)[0]])
    escribir_bin(
        "mapas/mapa_Cd_sin4.bin", stack, descripcion="Cadmio sin los cuatro puntos influyentes: P(superar agrícola) y P(superar residencial)",
        fuente="outputs/sens_r3/t2_fits/Cd_sin4_regla_mapa.npz", unidades="adimensional", capas=["p_agricola", "p_residencial"], rangos=[[0, 1], [0, 1]],
        orden="[capa][fila 0 = sur][columna 0 = oeste]",
    )

    # área excedida por muestra posterior: [metal][estándar][4000]
    fuente_draws = {
        "Hg": (hg["Hg_area_frac_agri_draw"], hg["Hg_area_frac_resid_draw"]),
        "Pb": (ar["Pb_area_frac_agri_draw"], ar["Pb_area_frac_resid_draw"]),
        "As": (ar["As_area_frac_agri_draw"], ar["As_area_frac_resid_draw"]),
        "Ba": (ar["Ba_area_frac_agri_draw"], ar["Ba_area_frac_resid_draw"]),
        "Cd": (cd["area_frac_agri_draw"], cd["area_frac_resid_draw"]),
    }
    arr = np.stack([np.stack([q16(x, 0.0, 1.0)[0] for x in fuente_draws[m]]) for m in METALES])
    escribir_bin(
        "mapas/area_excedida.bin", arr,
        descripcion="Fracción del área que supera el estándar, una por muestra posterior (4000): [metal][estándar][muestra]",
        fuente="Hg: posterior_maps_Hg_refuerzo.npz; Cd: outputs/flip_ld_cd/maps_50m.npz; Pb, As y Ba: outputs/area_excedida_posterior_arrays.npz",
        unidades="fracción del área", metales=METALES, estandares=["agricola", "residencial"], rangos=[[0, 1]],
    )

    return cg


# --------------------------------------------------------------------------------------------
# 4. cadenas reales y mapas posibles
# --------------------------------------------------------------------------------------------
ARCH_NC = {
    "Hg": "outputs/idata/probe_Hg_strict_2026-10-26_ta0999.nc",
    "Pb": "outputs/idata/main_Pb.nc",
    "As": "outputs/idata/main_As.nc",
    "Ba": "outputs/idata/main_Ba.nc",
    "Cd": "outputs/idata/flip_LD_Cd.nc",
}


def leer_posterior(origen: Path, metal: str, claves):
    with h5py.File(origen / ARCH_NC[metal], "r") as h:
        return {k: np.array(h["posterior"][k]) for k in claves}


def exportar_cadenas(origen: Path):
    conv = pd.read_csv(localizar(origen, "tabla4_convergencia_articulo.csv")).set_index("metal")
    out = {}
    for m in METALES:
        p = leer_posterior(origen, m, ["sigma_tot", "ell", "rho"])
        nd = p["sigma_tot"].shape[1]
        idx = np.unique(np.linspace(0, nd - 1, MAX_ITER_CADENA).astype(int))
        out[m] = {
            "iteraciones": [int(i) for i in idx],
            "total_iteraciones_por_cadena": int(nd),
            "sigma_tot": [[redondear(v, 4) for v in c[idx]] for c in p["sigma_tot"]],
            "ell_E": [[redondear(v, 4) for v in c[idx, 0]] for c in p["ell"]],
            "ell_N": [[redondear(v, 4) for v in c[idx, 1]] for c in p["ell"]],
            "rho": [[redondear(v, 4) for v in c[idx]] for c in p["rho"]],
            "rhat_max": redondear(conv.loc[m, "rhat_max_articulo"], 4),
            "ess_bulk_min": int(conv.loc[m, "ess_bulk_articulo"]),
            "ess_tail_min": int(conv.loc[m, "ess_tail_articulo"]),
            "divergencias": int(conv.loc[m, "divergencias"]),
            "archivo_origen": ARCH_NC[m],
        }
    escribir_json(
        "cadenas.json", {"cadenas_por_metal": 4, "metales": out},
        descripcion="Cadenas NUTS archivadas: 4 cadenas, hasta 250 iteraciones cada una, solo los hiperparámetros; con R-hat y tamaño efectivo del artículo",
        fuente="outputs/idata/*.nc; tabla4_convergencia_articulo.csv",
    )


def matern52(d):
    s = np.sqrt(5.0) * d
    return (1.0 + s + s * s / 3.0) * np.exp(-s)


def exportar_mapas_posibles(origen: Path, cg, centro):
    """30 realizaciones conjuntas por metal (Cd y As) en una malla de 100 m.

    Para cada muestra posterior archivada (hiperparámetros y campo en los 114 sitios) se saca un
    campo condicional normal en las celdas: media = K*t Ktt^-1 f_t, covarianza = K** - K*t Ktt^-1 Kt*.
    Es álgebra sobre resultados guardados; no se vuelve a ajustar nada.
    """
    rng = np.random.default_rng(SEMILLA_MAPAS_POSIBLES)
    cE, cN = centro
    sel = np.zeros((NY, NX), bool)
    sel[::2, ::2] = True
    sel = sel.ravel()
    xy_c = np.column_stack([(cg["grid_e"][sel] - cE) / 1000.0, (cg["grid_n"][sel] - cN) / 1000.0])
    cov_c = cg["cov_grid"][sel]
    xy_t = cg["xy"]
    nc = len(xy_c)
    assert nc == 31 * 61
    resultado = {}
    for m in ["Cd", "As"]:
        p = leer_posterior(origen, m, ["beta0", "beta", "ell", "eta", "f"])
        c, d = p["eta"].shape
        elegidos = np.sort(rng.choice(c * d, size=N_MAPAS_POSIBLES, replace=False))
        capas = np.empty((N_MAPAS_POSIBLES, nc))
        for k, flat in enumerate(elegidos):
            ci, di = divmod(int(flat), d)
            ell = p["ell"][ci, di]
            eta = float(p["eta"][ci, di])
            f_t = p["f"][ci, di]
            dist_tt = np.sqrt((((xy_t[:, None, :] - xy_t[None, :, :]) / ell) ** 2).sum(-1))
            dist_ct = np.sqrt((((xy_c[:, None, :] - xy_t[None, :, :]) / ell) ** 2).sum(-1))
            dist_cc = np.sqrt((((xy_c[:, None, :] - xy_c[None, :, :]) / ell) ** 2).sum(-1))
            Ktt = eta**2 * matern52(dist_tt) + 1e-8 * np.eye(len(xy_t))
            Kct = eta**2 * matern52(dist_ct)
            Kcc = eta**2 * matern52(dist_cc)
            L = np.linalg.cholesky(Ktt)
            A = np.linalg.solve(L, Kct.T)  # L^-1 Kt*
            media = Kct @ np.linalg.solve(L.T, np.linalg.solve(L, f_t))
            cond = Kcc - A.T @ A
            cond = 0.5 * (cond + cond.T) + 1e-6 * eta**2 * np.eye(nc)
            Lc = np.linalg.cholesky(cond)
            campo = media + Lc @ rng.standard_normal(nc)
            capas[k] = float(p["beta0"][ci, di]) + cov_c @ p["beta"][ci, di] + campo
        q, lo, hi = q16(capas.reshape(N_MAPAS_POSIBLES, 61, 31), np.floor(capas.min() * 20) / 20, np.ceil(capas.max() * 20) / 20)
        resultado[m] = (q, lo, hi, elegidos)
    cuerpo = np.stack([resultado[m][0] for m in ["Cd", "As"]])
    escribir_bin(
        "mapas/mapas_posibles.bin", cuerpo,
        descripcion="30 realizaciones conjuntas por metal (cadmio y arsénico) del campo latente de log-concentración, malla de 100 m: [metal][realización][fila 0 = sur][columna 0 = oeste]",
        fuente="Muestras archivadas outputs/idata/flip_LD_Cd.nc y outputs/idata/main_As.nc; condicional normal del campo con el núcleo Matérn 5/2",
        unidades="log(mg/kg)", metales=["Cd", "As"], semilla=SEMILLA_MAPAS_POSIBLES,
        rangos=[[resultado[m][1], resultado[m][2]] for m in ["Cd", "As"]],
        malla={"columnas": 31, "filas": 61, "paso_m": 100, "e0": E0, "n0": N0},
        nota="Campo latente (media más campo espacial); no incluye el ruido de medición.",
        muestras_usadas={m: [int(x) for x in resultado[m][3]] for m in ["Cd", "As"]},
    )


# --------------------------------------------------------------------------------------------
# 5. resultados y tablas
# --------------------------------------------------------------------------------------------
def tabla(df: pd.DataFrame, cols=None, ndec=6):
    d = df if cols is None else df[cols]
    filas = []
    for r in d.itertuples(index=False):
        filas.append([None if (isinstance(v, float) and np.isnan(v)) else (round(v, ndec) if isinstance(v, float) else (v.item() if hasattr(v, "item") else v)) for v in r])
    return {"columnas": list(d.columns), "filas": filas}


def exportar_resultados(origen: Path):
    h6 = pd.read_csv(origen / "figuras/TABLE_H6_MAIN_con_kriging.csv")
    assert len(h6) == 360
    nombres = {"censored GP": "GP censurado", "GP with L/2": "GP con L/2", "ordinary kriging L/2": "kriging con L/2"}
    g = h6.groupby(["metal", "level", "model"]).agg(
        picp95=("picp95", "mean"), picp90=("picp90", "mean"), width95=("width95", "mean"), rmse=("rmse", "mean"),
        crps=("crps", "mean"), n=("picp95", "size"),
    ).reset_index()
    assert (g.n == 10).all() and len(g) == 36
    g["model"] = g.model.map(nombres)
    cobertura = tabla(g, ["metal", "level", "model", "picp95", "picp90", "width95", "rmse", "crps", "n"])

    pares = pd.read_csv(origen / "outputs/sens_r3/T4_resumen_pares.csv")
    pares["referencia"] = pares.referencia.map({"GP with L/2": "GP con L/2", "ordinary kriging L/2": "kriging con L/2"})

    cv17 = pd.read_csv(origen / "figuras/TABLE17_cross_validation.csv")
    cvcd = pd.read_csv(origen / "figuras/TABLE_CV_Cd_LD.csv")
    # en Cd, la fila «r libre» no es la final: se usa la fila L = LD
    cv17 = cv17[~((cv17.metal == "Cd") & (cv17.model == "censored GP"))]
    cv_cd_final = cvcd[cvcd.model == "censored GP (L=LD)"].copy()
    cv_cd_final["metal"] = "Cd"
    cv_cd_final["model"] = "censored GP"
    cv = pd.concat([cv17, cv_cd_final[cv17.columns.intersection(cv_cd_final.columns)]], ignore_index=True)

    post = pd.read_csv(origen / "outputs/v16_ppc/TABLE_posterior_final.csv")
    ppc = pd.read_csv(origen / "outputs/v16_ppc/TABLE_PPC_final.csv")
    conv = pd.read_csv(localizar(origen, "tabla4_convergencia_articulo.csv"))
    t7 = pd.read_csv(origen / "outputs/sens_r3/T7_sbc.csv")
    sbc_rep = [json.load(open(p, encoding="utf-8")) for p in sorted((origen / "outputs/c1_sbc").glob("rep_*.json"))]
    sbc = {
        "replicas": len(sbc_rep),
        "divergencias": int(sum(r["divergences"] for r in sbc_rep)),
        "replicas_rhat_mayor_1_05": int(sum(r["rhat_max"] > 1.05 for r in sbc_rep)),
        "replicas_rhat_mayor_1_01": int(sum(r["rhat_max"] > 1.01 for r in sbc_rep)),
        "rhat_max": redondear(max(r["rhat_max"] for r in sbc_rep), 4),
        "parametros": tabla(t7, ["parametro", "replicas", "chi2", "p", "conteos"]),
    }
    prior = pd.read_csv(origen / "figuras/TABLE8_prior_predictive.csv")

    sens0 = pd.read_csv(localizar(origen, "sens_beta0_resultados.csv"))
    q1 = pd.read_csv(origen / "figuras/TABLE_Q1_excedencia_por_prior.csv")
    s4 = pd.read_csv(origen / "outputs/sens_r3/T2_sin_puntos_Cd.csv")
    cuatro = pd.read_csv(origen / "outputs/sens_r3/T2_cuatro_puntos.csv")
    cdp = pd.read_csv(origen / "figuras/TABLE_prior_sens_Cd_LD.csv")
    sensibilidad = [
        {"id": "principal", "etiqueta": "Ajuste principal (centro del prior en la media de las detecciones)", "pct_celdas_p_gt_0_5": redondear(sens0.iloc[0]["pct_dominio_P_gt_0.5"], 2),
         "area_mediana_pct": redondear(sens0.iloc[0]["area_excedida_mediana_pct"], 2), "area_ic95": [redondear(sens0.iloc[0]["area_excedida_ic95_bajo_pct"], 2), redondear(sens0.iloc[0]["area_excedida_ic95_alto_pct"], 2)], "fuente": "sens_beta0_resultados.csv (sensibilidad al centro del prior)"},
        {"id": "centro_log_ld", "etiqueta": "Centro del prior en log(LD) = log 0.5", "pct_celdas_p_gt_0_5": redondear(sens0.iloc[1]["pct_dominio_P_gt_0.5"], 2),
         "area_mediana_pct": redondear(sens0.iloc[1]["area_excedida_mediana_pct"], 2), "area_ic95": [redondear(sens0.iloc[1]["area_excedida_ic95_bajo_pct"], 2), redondear(sens0.iloc[1]["area_excedida_ic95_alto_pct"], 2)], "fuente": "sens_beta0_resultados.csv (sensibilidad al centro del prior)"},
        {"id": "centro_media_114", "etiqueta": "Centro del prior en la media de log c de los 114 (censurados en log LD)", "pct_celdas_p_gt_0_5": redondear(sens0.iloc[2]["pct_dominio_P_gt_0.5"], 2),
         "area_mediana_pct": redondear(sens0.iloc[2]["area_excedida_mediana_pct"], 2), "area_ic95": [redondear(sens0.iloc[2]["area_excedida_ic95_bajo_pct"], 2), redondear(sens0.iloc[2]["area_excedida_ic95_alto_pct"], 2)], "fuente": "sens_beta0_resultados.csv (sensibilidad al centro del prior)"},
    ]
    for fam, et in [("pc", "Prior de complejidad penalizada para la escala"), ("vague", "Prior vago para la escala y ρ uniforme")]:
        r = q1[q1.family == fam].iloc[0]
        sensibilidad.append({"id": fam, "etiqueta": et, "pct_celdas_p_gt_0_5": redondear(r["pct_domain_agri_gt_0.5"], 2), "area_mediana_pct": redondear(r["area_frac_agri_median_pct"], 2),
                             "area_ic95": [redondear(r["area_frac_agri_ci95_lo_pct"], 2), redondear(r["area_frac_agri_ci95_hi_pct"], 2)], "fuente": "figuras/TABLE_Q1_excedencia_por_prior.csv"})
    r = s4[s4.especificacion.str.contains("la misma regla")].iloc[0]
    sensibilidad.append({"id": "sin_cuatro", "etiqueta": "Sin los cuatro puntos influyentes", "pct_celdas_p_gt_0_5": redondear(r["pct_P_gt_0.5_agricola"], 2),
                         "area_mediana_pct": redondear(r["area_mediana_agri_pct"], 2), "area_ic95": [redondear(r["area_ic95_bajo_pct"], 2), redondear(r["area_ic95_alto_pct"], 2)], "fuente": "outputs/sens_r3/T2_sin_puntos_Cd.csv"})

    lmc = pd.read_csv(origen / "figuras/TABLE23_lmc_cross_correlation.csv")
    t22 = pd.read_csv(origen / "figuras/TABLE22_proposed_sampling_points.csv")
    dis = pd.read_csv(localizar(origen, "hg_diseno_monitoreo_antes_despues.csv"))

    resultados = {
        "cobertura": cobertura,
        "pares": tabla(pares),
        "validacion_cruzada": tabla(cv),
        "posterior": tabla(post, ["analyte", "parameter", "mean", "sd", "ci95_low", "ci95_high", "rhat", "ess_bulk", "ess_tail"], 4),
        "ppc": tabla(ppc, ["analyte", "statistic", "observed", "replicated_mean", "rep_ci95_low", "rep_ci95_high", "p_bayes", "compatible"], 4),
        "convergencia": tabla(conv, ["metal", "rhat_max_articulo", "ess_bulk_articulo", "ess_tail_articulo", "divergencias"]),
        "sbc": sbc,
        "prior_predictiva": tabla(prior, ["prior", "analyte", "prior_p01", "prior_median", "prior_p99", "prior_p999", "p_above_physical_bound", "observed_median", "observed_p95", "observed_max"], 4),
        "sensibilidad_cd": sensibilidad,
        "cuatro_puntos": tabla(cuatro, ["location_id", "point_name", "sector", "Cd_mg_kg", "Hg_mg_kg", "As_mg_kg", "Pb_mg_kg", "Ba_mg_kg"], 3),
        "lmc": tabla(lmc, ["pair", "mean", "median", "ci50_low", "ci50_high", "ci95_low", "ci95_high", "p_positive", "identified"], 4),
        "diseno": {
            "puntos": tabla(t22, ["rank", "easting", "northing", "cumulative_sd_reduction_pct"], 2),
            "reduccion": tabla(dis, ["n_new_points", "mean_sd_antes", "reduction_pct_antes", "mean_sd_despues_misma_mascara", "reduction_pct_despues_misma_mascara"], 4),
        },
    }
    escribir_json(
        "resultados.json", resultados,
        descripcion="Tablas de resultados del estudio (cobertura del experimento de ocultar datos, pares, validación cruzada, posterior, chequeo predictivo, convergencia, calibración por simulación, sensibilidad, correlaciones y diseño)",
        fuente="figuras/TABLE_H6_MAIN_con_kriging.csv y otras tablas del estudio",
    )

    # copias en CSV para la descarga
    tablas_csv = {
        "cobertura_experimento_ocultar_datos.csv": g.rename(columns={"metal": "metal", "level": "nivel_censura", "model": "metodo"}),
        "pares_a_favor_empates_en_contra.csv": pares,
        "sensibilidad_cadmio.csv": pd.DataFrame([{**{k: v for k, v in s.items() if k not in ("area_ic95",)}, "area_ic95_bajo": s["area_ic95"][0], "area_ic95_alto": s["area_ic95"][1]} for s in sensibilidad]),
        "correlacion_cd_sb_ag.csv": lmc,
        "convergencia.csv": conv,
        "chequeo_predictivo.csv": ppc,
        "validacion_cruzada.csv": cv,
        "calibracion_simulacion.csv": t7,
    }
    for nombre, d in tablas_csv.items():
        ruta = SALIDA / "tablas" / nombre
        ruta.parent.mkdir(parents=True, exist_ok=True)
        d.to_csv(ruta, index=False, encoding="utf-8", lineterminator="\n")
        registrar(ruta, descripcion="Tabla para descarga", fuente="ver resultados.json")


# --------------------------------------------------------------------------------------------
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--origen", default=os.environ.get("SB_ORIGEN"), help="carpeta proyecto_metales_bayesiano")
    args = ap.parse_args()
    if not args.origen:
        raise SystemExit("Falta --origen (o la variable SB_ORIGEN).")
    origen = Path(args.origen)
    assert (origen / "data/final/santa_barbara_soil.csv").exists(), "origen incorrecto"

    SALIDA.mkdir(parents=True, exist_ok=True)
    base, puntos, centro, _est = exportar_suelo(origen)
    agua, sed = exportar_agua(origen, base, centro)
    distancias_a_agua(puntos, agua)
    # reescribe el suelo con las distancias al agua
    ruta = SALIDA / "suelo.json"
    obj = json.loads(ruta.read_text(encoding="utf-8"))
    for p, q in zip(obj["puntos"], puntos):
        p["agua_cercana"], p["dist_agua_m"] = q["agua_cercana"], q["dist_agua_m"]
    MANIFIESTO[:] = [m for m in MANIFIESTO if m["archivo"] != "suelo.json"]
    escribir_json(
        "suelo.json", obj,
        descripcion="114 ubicaciones de suelo por 10 analitos; {lt: x} es «menor que x»; incluye la distancia en línea recta al punto de agua más cercano",
        fuente="data/final/santa_barbara_soil.csv; data/fase1/oefa/agua__EAC-COMPO-AMBIE-AGUA.xlsx", unidades="mg/kg; m",
    )
    cg = exportar_mapas(origen)
    exportar_cadenas(origen)
    exportar_mapas_posibles(origen, cg, centro)
    exportar_resultados(origen)

    manifiesto = {
        "generado": datetime.date.today().isoformat(),
        "malla": {"columnas": NX, "filas": NY, "paso_m": PASO, "epsg": 32718, "este_min": E0, "norte_min": N0,
                  "orden": "fila 0 = borde sur, columna 0 = borde oeste; índice = fila * 61 + columna",
                  "dominio_este": [E0, E0 + (NX - 1) * PASO], "dominio_norte": [N0, N0 + (NY - 1) * PASO]},
        "semilla_mapas_posibles": SEMILLA_MAPAS_POSIBLES,
        "avisos": AVISOS,
        "archivos": sorted(MANIFIESTO, key=lambda m: m["archivo"]),
    }
    with open(SALIDA / "manifiesto.json", "w", encoding="utf-8", newline="\n") as f:
        json.dump(manifiesto, f, ensure_ascii=False, indent=1)
    total = sum(m["bytes"] for m in MANIFIESTO)
    print(f"{len(MANIFIESTO)} archivos, {total/1024:.0f} KB sin comprimir")


if __name__ == "__main__":
    main()
