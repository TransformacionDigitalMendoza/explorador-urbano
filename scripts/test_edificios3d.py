"""Pruebas locales de geometría, sin consultar ningún servicio externo."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from shapely.geometry import box, shape
from preparar_edificios3d import Edificio, clip, export_tiles, merge_sources


class TestEdificios(unittest.TestCase):
    def setUp(self):
        self.city = box(-68.87, -32.91, -68.84, -32.88)

    def building(self, geom, fuente, altura=6):
        return Edificio(geom, fuente, altura, 0, "test")

    def test_clip_city(self):
        outside = box(-68.89, -32.905, -68.88, -32.90)
        crossing = box(-68.875, -32.90, -68.865, -32.895)
        self.assertIsNone(clip(outside, self.city))
        clipped = clip(crossing, self.city)
        self.assertTrue(self.city.covers(clipped))

    def test_cross_source_duplicate(self):
        a = box(-68.865, -32.90, -68.86, -32.895)
        b = box(-68.855, -32.90, -68.85, -32.895)
        merged = merge_sources([
            [self.building(a, "osm_openfreemap", 15)],
            [self.building(a, "microsoft"), self.building(b, "microsoft")],
            [self.building(b, "catastro")],
        ])
        self.assertEqual(len(merged), 2)
        self.assertEqual(merged[0].altura, 15)
        self.assertEqual({e.fuente for e in merged}, {"osm_openfreemap", "microsoft"})

    def test_partial_overlap(self):
        a = box(-68.866, -32.90, -68.86, -32.895)
        b = box(-68.861, -32.90, -68.85, -32.895)
        merged = merge_sources([
            [self.building(a, "osm_openfreemap")],
            [self.building(b, "catastro")],
        ])
        self.assertEqual(len(merged), 2)
        self.assertAlmostEqual(merged[0].geom.intersection(merged[1].geom).area, 0)

    def test_export_only_city_and_unique(self):
        a = box(-68.875, -32.9, -68.865, -32.89)
        b = box(-68.855, -32.9, -68.85, -32.89)
        with TemporaryDirectory() as tmp:
            output = Path(tmp) / "edificios3d"
            export_tiles([self.building(a, "osm_openfreemap"), self.building(b, "catastro")],
                         self.city, {}, output)
            manifest = json.loads((output / "manifest.json").read_text())
            self.assertEqual(manifest["count"], 2)
            ids = []
            for cell in manifest["cells"]:
                data = json.loads((output / cell["file"]).read_text())
                for f in data["features"]:
                    self.assertTrue(self.city.covers(shape(f["geometry"])))
                    ids.append(f["id"])
            self.assertEqual(len(ids), len(set(ids)))


if __name__ == "__main__":
    unittest.main()
