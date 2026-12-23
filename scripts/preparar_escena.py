#!/usr/bin/env python
"""Prepara el terreno de la escena: relieve, imagen satelital y sombras proyectadas.

Fuentes (se descargan una sola vez a `scripts/_cache/` y la web sirve archivos propios):

* Relieve: teselas Terrarium de Mapterhorn, `https://tiles.mapterhorn.com/{z}/{x}/{y}.webp`
  (512 px). Atribución que pide su tilejson: «© Mapterhorn» (https://mapterhorn.com/attribution).
* Imagen: EOxCloudless 2016, capa `s2cloudless_3857` de `tiles.maps.eox.at`, licencia CC BY 4.0.
  Crédito: «EOxCloudless https://cloudless.eox.at por EOX IT Services GmbH (contiene datos
  Copernicus Sentinel modificados 2016 y 2017)».

Zona: este 498500 a 508500, norte 8576500 a 8588500 (EPSG:32718).

Salidas en `public/datos/terreno/`:
    relieve_d.bin  Uint16, 251 x 301 (escritorio)      relieve_m.bin  Uint16, 126 x 151 (celular)
    sat_d.webp     imagen 1536 x 1843                   sat_m.webp     imagen 768 x 922
    sombra_d.png   sombra proyectada 501 x 601, 8 bits  sombra_m.png   251 x 301
    terreno.json   extensión, rangos, fuentes, huellas
Orden de todas las rejillas: fila 0 = borde norte (como una imagen), columna 0 = borde oeste.
"""
from __future__ import annotations

import hashlib
import io
import json
import math
import time
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

RAIZ = Path(__file__).resolve().parent.parent
CACHE = RAIZ / "scripts" / "_cache"
SALIDA = RAIZ / "public" / "datos" / "terreno"
E0, E1, N0, N1 = 498500, 508500, 8576500, 8588500
Z_DEM, Z_SAT = 12, 14
UA = {"User-Agent": "santa-barbara-3d/1.0 (proyecto de portafolio; descarga unica de teselas)"}

# Sol rasante y cálido: azimut desde el norte, hacia donde está el sol, y elevación
SOL_AZ_DEG, SOL_EL_DEG = 290.0, 24.0


def descargar(url: str, ruta: Path) -> bytes:
    if ruta.exists():
        return ruta.read_bytes()
    ruta.parent.mkdir(parents=True, exist_ok=True)
    ultimo = None
    for intento in range(4):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=60) as r:
                datos = r.read()
            ruta.write_bytes(datos)
            return datos
        except Exception as e:  # noqa: BLE001
            ultimo = e
            time.sleep(1.5 * (intento + 1))
    raise RuntimeError(f"no se pudo descargar {url}: {ultimo}")


def lonlat_a_mundo(lon, lat, z, tam):
    """Coordenadas de píxel en el mosaico mundial de zoom z con teselas de `tam` px."""
    k = 2**z
    x = (lon + 180.0) / 360.0 * k * tam
    lat_r = np.radians(lat)
    y = (1.0 - np.arcsinh(np.tan(lat_r)) / np.pi) / 2.0 * k * tam
    return x, y


def mosaico(url_fn, z, tam, x0, x1, y0, y1, modo):
    ancho, alto = (x1 - x0 + 1) * tam, (y1 - y0 + 1) * tam
    canales = 3
    out = np.zeros((alto, ancho, canales), np.uint8)
    for ty in range(y0, y1 + 1):
        for tx in range(x0, x1 + 1):
            ruta = CACHE / modo / f"{z}_{tx}_{ty}"
            datos = descargar(url_fn(z, tx, ty), ruta)
            im = Image.open(io.BytesIO(datos)).convert("RGB")
            out[(ty - y0) * tam : (ty - y0 + 1) * tam, (tx - x0) * tam : (tx - x0 + 1) * tam] = np.asarray(im)
    return out


def rejilla_utm(ancho, alto):
    e = np.linspace(E0, E1, ancho)
    n = np.linspace(N1, N0, alto)  # fila 0 = norte
    return np.meshgrid(e, n)


def sombra_proyectada(z: np.ndarray, paso: float) -> np.ndarray:
    """Factor de luz directa (0 = en sombra, 1 = al sol) con el sol fijo; z en m, fila 0 = norte."""
    az = math.radians(SOL_AZ_DEG)
    el = math.radians(SOL_EL_DEG)
    # sentido hacia el sol en (columna +este, fila +sur)
    dx = math.sin(az)
    dy = -math.cos(az)
    alto, ancho = z.shape
    ii, jj = np.meshgrid(np.arange(alto), np.arange(ancho), indexing="ij")
    luz = np.ones_like(z, dtype=float)
    pasos = int(4000 / paso)
    pend = math.tan(el)
    for s in range(1, pasos + 1):
        dist = s * paso
        jx = jj + dx * s
        iy = ii + dy * s
        dentro = (jx >= 0) & (jx <= ancho - 1) & (iy >= 0) & (iy <= alto - 1)
        zz = map_coordinates(z, [np.clip(iy, 0, alto - 1), np.clip(jx, 0, ancho - 1)], order=1)
        sombrea = dentro & (zz > z + dist * pend)
        luz = np.where(sombrea, 0.0, luz)
    return gaussian_filter(luz, 0.9)


def main():
    import pyproj

    tr = pyproj.Transformer.from_crs("EPSG:32718", "EPSG:4326", always_xy=True)
    SALIDA.mkdir(parents=True, exist_ok=True)

    # ---------------- relieve ----------------
    cand = np.array([[E0, N0], [E0, N1], [E1, N0], [E1, N1]])
    lon, lat = tr.transform(cand[:, 0], cand[:, 1])
    tam = 512
    xs, ys = lonlat_a_mundo(np.array(lon), np.array(lat), Z_DEM, tam)
    tx0, tx1 = int(xs.min() // tam), int(xs.max() // tam)
    ty0, ty1 = int(ys.min() // tam), int(ys.max() // tam)
    print("teselas de relieve", tx0, tx1, ty0, ty1)
    mos = mosaico(lambda z, x, y: f"https://tiles.mapterhorn.com/{z}/{x}/{y}.webp", Z_DEM, tam, tx0, tx1, ty0, ty1, "dem").astype(float)
    dem = mos[..., 0] * 256 + mos[..., 1] + mos[..., 2] / 256 - 32768

    W, H = 501, 601
    E, N = rejilla_utm(W, H)
    lo, la = tr.transform(E.ravel(), N.ravel())
    px, py = lonlat_a_mundo(np.array(lo), np.array(la), Z_DEM, tam)
    z_fino = map_coordinates(dem, [py - ty0 * tam, px - tx0 * tam], order=1, mode="nearest").reshape(H, W)
    z_fino = gaussian_filter(z_fino, 0.8)
    print("altitud", z_fino.min(), z_fino.max())

    # ---------------- sombras ----------------
    luz = sombra_proyectada(z_fino, (E1 - E0) / (W - 1))
    print("fracción en sombra", float((luz < 0.5).mean()))

    registro = {"fuentes": {}, "archivos": {}}
    zmin, zmax = float(np.floor(z_fino.min())), float(np.ceil(z_fino.max()))

    def cuantizar(a):
        return np.clip(np.rint((a - zmin) / (zmax - zmin) * 65535), 0, 65535).astype("<u2")

    for sufijo, (w, h) in {"d": (251, 301), "m": (126, 151)}.items():
        Ee, Nn = rejilla_utm(w, h)
        lo2, la2 = tr.transform(Ee.ravel(), Nn.ravel())
        px2, py2 = lonlat_a_mundo(np.array(lo2), np.array(la2), Z_DEM, tam)
        zz = map_coordinates(dem, [py2 - ty0 * tam, px2 - tx0 * tam], order=1, mode="nearest").reshape(h, w)
        zz = gaussian_filter(zz, 0.6)
        ruta = SALIDA / f"relieve_{sufijo}.bin"
        ruta.write_bytes(cuantizar(zz).tobytes())
        registro["archivos"][ruta.name] = {"forma": [h, w], "dtype": "uint16", "rango_m": [zmin, zmax]}
        # sombra
        sw, sh = (501, 601) if sufijo == "d" else (251, 301)
        im = Image.fromarray(np.clip(luz * 255, 0, 255).astype("uint8"), "L").resize((sw, sh), Image.BILINEAR)
        rs = SALIDA / f"sombra_{sufijo}.png"
        im.save(rs, optimize=True)
        registro["archivos"][rs.name] = {"forma": [sh, sw], "dtype": "uint8"}

    # ---------------- imagen satelital ----------------
    tam_s = 256
    xs, ys = lonlat_a_mundo(np.array(lon), np.array(lat), Z_SAT, tam_s)
    sx0, sx1 = int(xs.min() // tam_s), int(xs.max() // tam_s)
    sy0, sy1 = int(ys.min() // tam_s), int(ys.max() // tam_s)
    print("teselas satelitales", sx0, sx1, sy0, sy1, (sx1 - sx0 + 1) * (sy1 - sy0 + 1))
    sat = mosaico(lambda z, x, y: f"https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg", Z_SAT, tam_s, sx0, sx1, sy0, sy1, "sat").astype(float)
    for sufijo, (w, h, calidad) in {"d": (1536, 1843, 80), "m": (768, 922, 76)}.items():
        Ee, Nn = rejilla_utm(w, h)
        lo2, la2 = tr.transform(Ee.ravel(), Nn.ravel())
        px2, py2 = lonlat_a_mundo(np.array(lo2), np.array(la2), Z_SAT, tam_s)
        canales = [map_coordinates(sat[..., c], [py2 - sy0 * tam_s, px2 - sx0 * tam_s], order=1, mode="nearest").reshape(h, w) for c in range(3)]
        img = np.clip(np.stack(canales, -1), 0, 255).astype("uint8")
        ruta = SALIDA / f"sat_{sufijo}.webp"
        Image.fromarray(img).save(ruta, "WEBP", quality=calidad, method=6)
        registro["archivos"][ruta.name] = {"forma": [h, w], "dtype": "webp"}

    for nombre, info in registro["archivos"].items():
        ruta = SALIDA / nombre
        info["bytes"] = ruta.stat().st_size
        info["sha256"] = hashlib.sha256(ruta.read_bytes()).hexdigest()

    registro.update(
        {
            "epsg": 32718,
            "extension": {"este": [E0, E1], "norte": [N0, N1]},
            "orden": "fila 0 = borde norte, columna 0 = borde oeste",
            "sol": {"azimut_grados": SOL_AZ_DEG, "elevacion_grados": SOL_EL_DEG},
            "fuentes": {
                "relieve": {"nombre": "Mapterhorn (Terrarium, 512 px, z=%d)" % Z_DEM, "url": "https://mapterhorn.com/attribution", "atribucion": "© Mapterhorn"},
                "imagen": {
                    "nombre": "EOxCloudless 2016 (s2cloudless_3857, z=%d)" % Z_SAT,
                    "licencia": "CC BY 4.0",
                    "url": "https://cloudless.eox.at",
                    "atribucion": "EOxCloudless https://cloudless.eox.at por EOX IT Services GmbH (contiene datos Copernicus Sentinel modificados 2016 y 2017)",
                },
            },
        }
    )
    (SALIDA / "terreno.json").write_text(json.dumps(registro, ensure_ascii=False, indent=1), encoding="utf-8")
    total = sum(v["bytes"] for v in registro["archivos"].values())
    d = sum(v["bytes"] for k, v in registro["archivos"].items() if k.endswith("_d.bin") or k.endswith("_d.webp") or k.endswith("_d.png"))
    m = sum(v["bytes"] for k, v in registro["archivos"].items() if k.endswith("_m.bin") or k.endswith("_m.webp") or k.endswith("_m.png"))
    print(f"escritorio {d/1024:.0f} KB, celular {m/1024:.0f} KB, total {total/1024:.0f} KB")


if __name__ == "__main__":
    main()
