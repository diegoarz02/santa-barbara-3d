"""Genera public/datos/geografia.json a partir de los límites del INEI 2023.

Los ZIP originales se descomprimen en scripts/_cache/georeferencias/ (no se versionan).
La salida son contornos simplificados, solo para el mapa de ubicación de la vista Contexto.

Uso:  python -X utf8 scripts/geografia.py
"""

from __future__ import annotations

import json
import zipfile
from pathlib import Path

import geopandas as gpd
from pyproj import Transformer
from shapely.geometry import Point, box, mapping
from shapely.ops import unary_union

RAIZ = Path(__file__).resolve().parent.parent
CACHE = RAIZ / "scripts" / "_cache" / "georeferencias"
SALIDA = RAIZ / "public" / "datos" / "geografia.json"

# Malla del modelo (EPSG:32718), igual que src/datos/tipos.ts
E0, N0, NX, NY, PASO = 502103, 8579459, 61, 121, 50


def leer(nivel: str) -> gpd.GeoDataFrame:
    carpeta = CACHE / nivel
    if not list(carpeta.glob("*.shp")):
        for z in CACHE.glob(f"{nivel}*.zip"):
            zipfile.ZipFile(z).extractall(carpeta)
    shp = next(carpeta.glob("*.shp"))
    return gpd.read_file(shp).to_crs(4326)


def anillos(geom, tol: float) -> list[list[list[float]]]:
    """Anillos exteriores simplificados, con coordenadas [lon, lat] a tres decimales."""
    g = geom.simplify(tol, preserve_topology=True)
    partes = list(g.geoms) if g.geom_type == "MultiPolygon" else [g]
    salida = []
    for p in partes:
        if p.is_empty:
            continue
        salida.append([[round(x, 3), round(y, 3)] for x, y in p.exterior.coords])
    return salida


def main() -> None:
    dep = leer("Departamental")
    pro = leer("Provincial")
    dis = leer("Distrital")

    huanca_dep = dep[dep.DEPARTAMEN == "HUANCAVELICA"]
    huanca_pro = pro[(pro.DEPARTAMEN == "HUANCAVELICA") & (pro.PROVINCIA == "HUANCAVELICA")]
    distritos = dis[(dis.DEPARTAMEN == "HUANCAVELICA") & (dis.PROVINCIA == "HUANCAVELICA")]
    distrito = distritos[distritos.DISTRITO == "HUANCAVELICA"]

    # Área de estudio: la malla de 61 x 121 celdas de 50 m
    t = Transformer.from_crs(32718, 4326, always_xy=True)
    e1, n1 = E0 - PASO / 2 + NX * PASO, N0 - PASO / 2 + NY * PASO
    esquinas = [t.transform(x, y) for x, y in [(E0 - PASO / 2, N0 - PASO / 2), (e1, N0 - PASO / 2), (e1, n1), (E0 - PASO / 2, n1)]]
    area = box(min(c[0] for c in esquinas), min(c[1] for c in esquinas), max(c[0] for c in esquinas), max(c[1] for c in esquinas))
    centro = area.centroid

    dentro = distrito.geometry.iloc[0].contains(area)
    print("la malla queda dentro del distrito:", dentro)
    print("distancia del centro al borde del distrito (grados):", round(distrito.geometry.iloc[0].exterior.distance(centro) if distrito.geometry.iloc[0].geom_type == "Polygon" else distrito.geometry.iloc[0].boundary.distance(centro), 4))

    peru = unary_union(list(dep.geometry))
    out = {
        "fuente": "INEI, límites político-administrativos 2023 (servicio PRECENSO2023). Contornos simplificados.",
        "crs": "EPSG:4326",
        "peru": anillos(peru, 0.03),
        "departamento": {"nombre": "Huancavelica", "anillos": anillos(huanca_dep.geometry.iloc[0], 0.01)},
        "provincia": {"nombre": "Huancavelica", "anillos": anillos(huanca_pro.geometry.iloc[0], 0.004)},
        "distritos": [
            {"nombre": str(r.DISTRITO).title(), "ubigeo": str(r.UBIGEO), "anillos": anillos(r.geometry, 0.003)}
            for r in distritos.itertuples()
        ],
        "distrito": "Huancavelica",
        "area_estudio": {
            "lon": round(centro.x, 4),
            "lat": round(centro.y, 4),
            "caja": [round(v, 4) for v in area.bounds],
        },
    }
    SALIDA.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("escrito", SALIDA.name, round(SALIDA.stat().st_size / 1024, 1), "KB")

    # Control: las 114 muestras del suelo caen dentro del distrito
    suelo = json.loads((RAIZ / "public" / "datos" / "suelo.json").read_text(encoding="utf-8"))
    g = distrito.geometry.iloc[0]
    n = sum(1 for p in suelo["puntos"] if g.contains(Point(p["lon"], p["lat"])))
    print(f"muestras dentro del distrito: {n} de {len(suelo['puntos'])}")


if __name__ == "__main__":
    main()
