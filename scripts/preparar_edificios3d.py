#!/usr/bin/env python3
"""Prepara huellas 3D locales de Mendoza; ejecutar antes de Vite.

No genera edificios ficticios: solo las alturas faltantes se estiman.
El área se obtiene de la demarcación oficial y MAP_BOUNDS del proyecto.
"""
from __future__ import annotations

import argparse
import csv
import gzip
import io
import json
import math
import re
import sys
import tempfile
import unicodedata
from collections import defaultdict, Counter
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from shapely import make_valid, force_2d
from shapely.geometry import box, mapping, shape, Point, Polygon, MultiPolygon
from shapely.ops import transform, unary_union
from shapely.prepared import prep
from shapely.strtree import STRtree
import mapbox_vector_tile

ROOT = Path(__file__).resolve().parent.parent
DEMARCACION = "https://webgis.ciudaddemendoza.gob.ar/server/rest/services/Demarcaci%C3%B3n_y_Divisiones/FeatureServer/2/query"
CATASTRO = "https://webgis.ciudaddemendoza.gob.ar/server/rest/services/Catastro_p%C3%BAblico/MapServer/6/query"
OPENFREEMAP = "https://tiles.openfreemap.org/planet"
MS_MANIFEST = "https://bfppub.blob.core.windows.net/%24web/2026-11-12/dataset-links.csv"
USER_AGENT = "Explorador-Urbano-Mendoza/1.0 (municipal GIS; user-initiated building preparation)"
Z_DATOS = 15
ALTURA_ESTIMADA = 6.0
MIN_AREA = 2e-10  # grados cuadrados: descarta residuos submétricos/aproximadamente 2 m²
MAX_OFM_BYTES = 50_000_000  # límite de descarga de OpenFreeMap
MAX_OFM_TILES = 3000


@dataclass
class Edificio:
    geom: Polygon | MultiPolygon
    fuente: str
    altura: float
    base: float
    origen_altura: str


def request(url, params=None, *, post=False):
    data = urlencode(params).encode() if params else None
    if data and not post:
        url += ("&" if "?" in url else "?") + data.decode()
        data = None
    return urlopen(Request(url, data=data, headers={
        "User-Agent": USER_AGENT,
        "Accept-Encoding": "identity",
    }), timeout=120)


def json_request(url, params=None, *, post=False):
    with request(url, params, post=post) as response:
        result = json.load(response)
    if isinstance(result, dict) and result.get("error"):
        raise RuntimeError(f"{url}: {result['error']}")
    return result


def normalize(value):
    return "".join(c for c in unicodedata.normalize("NFKD", str(value or "").strip().lower())
                   if not unicodedata.combining(c))


def get_prop(props, name, default=None):
    return next((v for k, v in props.items() if k.lower() == name.lower()), default)


def number(x, default=0):
    try:
        val = float(x)
        return val if math.isfinite(val) else default
    except (TypeError, ValueError):
        return default


def polygonal(g):
    """Reparar polígonos y excluir líneas, puntos y residuos."""
    if g is None or g.is_empty:
        return None
    g = force_2d(g)
    if not g.is_valid:
        g = make_valid(g)
    if g.geom_type == "Polygon":
        return g if g.area > MIN_AREA else None
    if g.geom_type in ("MultiPolygon", "GeometryCollection"):
        parts = []
        for part in g.geoms:
            p = polygonal(part)
            if p is not None:
                parts.extend(p.geoms if p.geom_type == "MultiPolygon" else [p])
        return unary_union(parts) if parts else None
    return None


def clip(geometry, limite, prepared=None):
    if geometry is None or not (prepared or prep(limite)).intersects(geometry):
        return None
    return polygonal(geometry.intersection(limite))


def read_project_config():
    """Tomar el rectángulo y el centro existentes, sin inventar nuevos límites."""
    text = (ROOT / "src/config/constants.ts").read_text(encoding="utf-8")
    def parse(name):
        m = re.search(r"export\s+const\s+" + name + r"\b[^=]*=\s*(\[[\s\S]*?\])\s*;", text)
        if not m:
            raise RuntimeError(f"No se encontró {name} literal en src/config/constants.ts")
        return json.loads(re.sub(r",\s*\]", "]", m.group(1)))
    bounds, center = parse("MAP_BOUNDS"), parse("MAP_CENTER")
    (w, s), (e, n) = bounds
    if not (-180 <= w < e <= 180 and -85 <= s < n <= 85):
        raise RuntimeError("MAP_BOUNDS no válido; se esperaban coordenadas [lng, lat]")
    area = box(w, s, e, n)
    if not area.covers(Point(*center)):
        raise RuntimeError("MAP_CENTER no pertenece a MAP_BOUNDS")
    return area, Point(*center)


def city_boundary(navigation, center):
    data = json_request(DEMARCACION, {
        "where": "1=1", "outFields": "departamento,objectid", "returnGeometry": "true",
        "f": "geojson", "outSR": 4326, "returnZ": "false", "returnM": "false",
        "resultRecordCount": 1000,
    })
    named, containing = [], []
    for feature in data.get("features", []):
        if not feature.get("geometry"):
            continue
        geom = polygonal(shape(feature["geometry"]))
        if geom is None:
            continue
        name = normalize(get_prop(feature.get("properties", {}), "departamento"))
        if name in ("capital", "ciudad de mendoza"):
            named.append(geom)
        if geom.covers(center):
            containing.append(geom)
    if named:
        city = unary_union(named)
        if not city.covers(center):
            raise RuntimeError("La demarcación llamada Capital no contiene MAP_CENTER")
    elif len(containing) == 1:
        city = containing[0]
        print("Se identificó Capital por el centro del mapa (como en pruebas.js).")
    else:
        raise RuntimeError("No se pudo identificar Capital en el servicio municipal.")
    city = polygonal(city.intersection(navigation))
    if city is None:
        raise RuntimeError("La demarcación no intersecta MAP_BOUNDS.")
    return city


def lonlat(x, y, z):
    n = 2 ** z
    return (x / n * 360.0 - 180.0,
            math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / n)))))


def tile_xy(lon, lat, z):
    n = 2 ** z
    x = (lon + 180) / 360 * n
    y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
    return max(0, min(n - 1, math.floor(x))), max(0, min(n - 1, math.floor(y)))


def tile_box(x, y, z):
    w, n = lonlat(x, y, z)
    e, s = lonlat(x + 1, y + 1, z)
    return box(w, s, e, n)


def tiles_for(area, z):
    west, south, east, north = area.bounds
    x0, y0 = tile_xy(west, north, z)
    x1, y1 = tile_xy(east, south, z)
    prepared = prep(area)
    return [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)
            if prepared.intersects(tile_box(x, y, z))]


def quadkey_extent(quadkey):
    x = y = 0
    for digit in quadkey:
        if digit not in "0123":
            raise ValueError(f"QuadKey no válido: {quadkey}")
        x = x * 2 + (int(digit) & 1)
        y = y * 2 + ((int(digit) >> 1) & 1)
    return tile_box(x, y, len(quadkey))


def estimated_height(value, source):
    val = number(value, -1)
    if 2 <= val <= 250:
        return val, source
    return ALTURA_ESTIMADA, "estimada_6m"


def openfreemap_buildings(city):
    metadata = json_request(OPENFREEMAP)
    z = min(14, int(metadata.get("maxzoom", 14)))
    if z < 14:
        raise RuntimeError("El TileJSON no ofrece la resolución de edificios z14.")
    template = metadata["tiles"][0]
    tiles = tiles_for(city, z)
    if len(tiles) > MAX_OFM_TILES:
        raise RuntimeError("La descarga superaría el límite de teselas de OpenFreeMap.")
    print(f"OpenFreeMap: {len(tiles)} teselas z{z} dentro de Capital.")
    count_bytes = 0
    grouped = defaultdict(list)
    city_prepared = prep(city)
    for i, (x, y) in enumerate(tiles, 1):
        y_tms = (2 ** z) - 1 - y
        url = template.replace("{z}", str(z)).replace("{x}", str(x)).replace(
            "{y}", str(y_tms if metadata.get("scheme") == "tms" else y)
        ).replace("{-y}", str(y_tms))
        with request(url) as response:
            remaining = MAX_OFM_BYTES - count_bytes
            content_length = response.headers.get("Content-Length")
            if remaining <= 0 or (content_length and int(content_length) > remaining):
                raise RuntimeError("Se alcanzaría el límite de 50 MB de OpenFreeMap.")
            raw = response.read(remaining)
            if len(raw) == remaining and content_length is None:
                raise RuntimeError("Se alcanzó el límite de 50 MB de OpenFreeMap.")
        count_bytes += len(raw)
        if count_bytes > MAX_OFM_BYTES:
            raise RuntimeError("Se alcanzó el límite de 50 MB de OpenFreeMap; descarga detenida.")
        if raw[:2] == b"\x1f\x8b":
            raw = gzip.decompress(raw)
        layer = mapbox_vector_tile.decode(raw, default_options={"y_coord_down": True}).get("building")
        if not layer:
            continue
        extent = int(layer.get("extent", 4096))
        tile_area = tile_box(x, y, z)
        for j, feature in enumerate(layer.get("features", [])):
            props = feature.get("properties") or {}
            if normalize(props.get("hide_3d")) in ("true", "1", "yes"):
                continue
            if not feature.get("geometry"):
                continue
            geom = polygonal(transform(
                lambda px, py, zz=None: lonlat(x + px / extent, y + py / extent, z),
                shape(feature["geometry"]),
            ))
            if geom is None:
                continue
            # Los vectores tienen un margen adyacente: recortarlo evita cargar dos veces el mismo trozo.
            geom = clip(geom, tile_area)
            geom = clip(geom, city, city_prepared)
            if geom is None:
                continue
            altura, origin = estimated_height(props.get("render_height"), "osm_render_height")
            base = max(0, min(number(props.get("render_min_height")), altura - 1))
            stable_id = props.get("osm_id") or feature.get("id")
            # No agrupar features sin id; al cruzar una tesela pueden quedar secciones contiguas.
            key = (stable_id or f"{x}/{y}/{j}", altura, base, origin)
            grouped[key].append(geom)
        if i % 10 == 0 or i == len(tiles):
            print(f"  OpenFreeMap: {i}/{len(tiles)} teselas")
    result = []
    for (_, altura, base, origin), parts in grouped.items():
        geom = polygonal(unary_union(parts))
        if geom is not None:
            result.append(Edificio(geom, "osm_openfreemap", altura, base, origin))
    if not result:
        raise RuntimeError("OpenFreeMap no devolvió edificios en el área.")
    return result


def geometry_bbox_matches(geometry, bounds):
    """Filtro barato de particiones grandes, antes de crear objetos GEOS."""
    kind = geometry.get("type")
    coords = geometry.get("coordinates") or []
    polygons = [coords] if kind == "Polygon" else coords if kind == "MultiPolygon" else []
    w, s, e, n = bounds
    for poly in polygons:
        exterior = poly[0] if poly else []
        if exterior:
            xs = [p[0] for p in exterior]
            ys = [p[1] for p in exterior]
            if min(xs) <= e and max(xs) >= w and min(ys) <= n and max(ys) >= s:
                return True
    return False


def microsoft_buildings(city, manifest_url):
    print("Microsoft: buscando particiones de Argentina que intersectan Capital.")
    with request(manifest_url) as response:
        rows = list(csv.DictReader(io.TextIOWrapper(response, encoding="utf-8-sig")))
    partitions = set()
    city_prepared = prep(city)
    for row in rows:
        location = normalize(get_prop(row, "Location"))
        if location != "argentina":
            continue
        quadkey = str(get_prop(row, "QuadKey", "")).strip()
        if quadkey and city_prepared.intersects(quadkey_extent(quadkey)):
            url = get_prop(row, "Url")
            if url:
                partitions.add((quadkey, url))
    if not partitions:
        raise RuntimeError("El catálogo Microsoft no contiene una partición argentina para Capital.")
    result = []
    city_bounds = city.bounds
    for i, (q, url) in enumerate(sorted(partitions), 1):
        print(f"  Microsoft: partición {i}/{len(partitions)} ({q}); filtrando línea a línea.")
        with request(url) as response:
            with gzip.GzipFile(fileobj=response) as gz:
                for line in gz:
                    if not line.strip():
                        continue
                    feat = json.loads(line)
                    if not feat.get("geometry") or not geometry_bbox_matches(feat["geometry"], city_bounds):
                        continue
                    geom = polygonal(shape(feat["geometry"]))
                    geom = clip(geom, city, city_prepared)
                    if geom is None:
                        continue
                    p = feat.get("properties") or {}
                    altura, origin = estimated_height(get_prop(p, "height"), "microsoft_height")
                    result.append(Edificio(geom, "microsoft", altura, 0, origin))
    if not result:
        raise RuntimeError("Microsoft no contiene huellas en Capital.")
    return result


def municipal_buildings(city):
    print("Catastro: consultando exclusivamente huellas cubiertas, galpones y precarios.")
    bbox = ",".join(str(v) for v in city.bounds)
    params = {
        "where": "edi_tipo IN ('CU','G','PR')",
        "geometry": bbox,
        "geometryType": "esriGeometryEnvelope",
        "inSR": 4326, "spatialRel": "esriSpatialRelIntersects",
        "returnIdsOnly": "true", "f": "json",
    }
    ids = json_request(CATASTRO, params).get("objectIds") or []
    if not ids:
        raise RuntimeError("La capa municipal no devolvió identificadores de edificios.")
    ids = sorted(set(ids))
    result = []
    city_prepared = prep(city)
    for offset in range(0, len(ids), 500):
        subset = ids[offset:offset + 500]
        data = json_request(CATASTRO, {
            "objectIds": ",".join(map(str, subset)),
            "outFields": "objectid,edi_tipo", "returnGeometry": "true",
            "outSR": 4326, "f": "geojson",
        }, post=True)
        for feat in data.get("features", []):
            if not feat.get("geometry"):
                continue
            geom = clip(polygonal(shape(feat["geometry"])), city, city_prepared)
            if geom is not None:
                # El usuario descartó los valores catastrales de altura/plantas.
                result.append(Edificio(geom, "catastro", ALTURA_ESTIMADA, 0, "estimada_6m"))
        if offset % 5000 == 0 or offset + len(subset) == len(ids):
            print(f"  Catastro: {offset + len(subset)}/{len(ids)} registros")
    if not result:
        raise RuntimeError("Catastro no contiene edificios válidos dentro de Capital.")
    return result


def merge_sources(groups):
    """Prioridad OSM -> Microsoft -> Catastro; quitar solapes entre distintas fuentes."""
    accepted = []
    for buildings in groups:
        if not buildings:
            continue
        # Índice de fuentes con prioridad superior; nunca extruir dos veces el mismo espacio.
        previous = [e.geom for e in accepted]
        tree = STRtree(previous) if previous else None
        unique = set()
        for b in buildings:
            geom = b.geom
            fingerprint = (geom.normalize().wkb, b.altura, b.base)
            if fingerprint in unique:
                continue
            unique.add(fingerprint)
            if tree is not None:
                neighbours = tree.query(geom, predicate="intersects")
                if len(neighbours):
                    cover = unary_union([previous[int(i)] for i in neighbours])
                    overlap = geom.intersection(cover).area / geom.area
                    # Si coincide con un edificio previo, omitirlo completo para no dejar
                    # pequeños bordes de modelos duplicados; conservar aportes nuevos.
                    if overlap >= 0.50:
                        continue
                    if overlap > 0:
                        geom = polygonal(geom.difference(cover))
                        if geom is None:
                            continue
            accepted.append(Edificio(geom, b.fuente, b.altura, b.base, b.origen_altura))
    return accepted


def export_tiles(buildings, city, status, output):
    """Paquetes de edificios completos; cada geometría se guarda una sola vez."""
    groups = defaultdict(list)
    city_prepared = prep(city)
    for idx, b in enumerate(buildings):
        geom = clip(b.geom, city, city_prepared)
        if geom is None:
            continue
        p = geom.representative_point()
        key = tile_xy(p.x, p.y, Z_DATOS)
        groups[key].append({
            "type": "Feature", "id": idx + 1, "geometry": mapping(geom),
            "properties": {"fuente": b.fuente, "altura": round(b.altura, 2),
                           "base": round(b.base, 2), "origenAltura": b.origen_altura},
        })
    if not groups:
        raise RuntimeError("No hay edificios que exportar.")
    output.parent.mkdir(parents=True, exist_ok=True)
    # Preparar en un directorio temporal: una consulta fallida no rompe una capa existente.
    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        temp = Path(tmp) / "data"
        temp.mkdir()
        cells = []
        counts = Counter()
        for (x, y), features in sorted(groups.items()):
            filename = f"{Z_DATOS}-{x}-{y}.geojson"
            # BBox real de los edificios, no solo la celda que contiene el centro.
            bounds = [shape(f["geometry"]).bounds for f in features]
            bbox = [min(v[0] for v in bounds), min(v[1] for v in bounds),
                    max(v[2] for v in bounds), max(v[3] for v in bounds)]
            (temp / filename).write_text(json.dumps({
                "type": "FeatureCollection", "features": features,
            }, separators=(",", ":"), allow_nan=False), encoding="utf-8")
            cells.append({"file": filename, "bbox": bbox, "count": len(features)})
            counts.update(f["properties"]["fuente"] for f in features)
        (temp / "manifest.json").write_text(json.dumps({
            "version": 1, "bbox": list(city.bounds), "cells": cells,
            "count": sum(counts.values()), "sources": dict(counts), "status": status,
            "attribution": {
                "osm_openfreemap": "OpenStreetMap contributors / OpenMapTiles / OpenFreeMap (ODbL)",
                "microsoft": "Microsoft Global ML Building Footprints (CDLA Permissive 2.0)",
                "catastro": "Catastro municipal de la Ciudad de Mendoza",
            },
        }, indent=2, ensure_ascii=False), encoding="utf-8")
        # Conservar la carpeta anterior hasta que esté preparado todo.
        backup = Path(tmp) / "backup"
        if output.exists():
            output.rename(backup)
        try:
            temp.rename(output)
        except Exception:
            if backup.exists():
                backup.rename(output)
            raise
    print(f"Exportadas {sum(counts.values()):,} geometrías en {len(cells)} sectores.")
    print("Aportes finales:", dict(counts))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ms-manifest", default=MS_MANIFEST,
                        help="URL oficial del catálogo Microsoft, si se desea otra edición.")
    parser.add_argument("--allow-partial", action="store_true",
                        help="Generar con las fuentes disponibles si alguna falla; informa cuáles.")
    args = parser.parse_args()
    navigation, center = read_project_config()
    city = city_boundary(navigation, center)
    groups, status = [], {}
    sources = [
        ("osm_openfreemap", lambda: openfreemap_buildings(city)),
        ("microsoft", lambda: microsoft_buildings(city, args.ms_manifest)),
        ("catastro", lambda: municipal_buildings(city)),
    ]
    for label, load in sources:
        try:
            result = load()
            groups.append(result)
            status[label] = {"ok": True, "input": len(result)}
            print(f"{label}: {len(result):,} huellas válidas.")
        except Exception as error:
            status[label] = {"ok": False, "error": str(error)}
            print(f"ERROR {label}: {error}", file=sys.stderr)
            if not args.allow_partial:
                raise
    if not groups:
        raise RuntimeError("Ninguna fuente está disponible.")
    print("Combinando las fuentes y quitando superposiciones...")
    merged = merge_sources(groups)
    export_tiles(merged, city, status, ROOT / "public" / "edificios3d")


if __name__ == "__main__":
    main()
