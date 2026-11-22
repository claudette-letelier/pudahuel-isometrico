"""Arma data/usos.json: canchas, estadio, skatepark y parques de OpenStreetMap dentro del casco.

Uso (desde la raíz del repositorio, con data/raw/land.json ya bajado):

    python scripts/build_usos.py

Lee data/raw/land.json y deja, en metros de grilla (origen: Plaza de Armas, x al este, y al norte,
la misma de pipeline/build_scene.py), los polígonos que js/map.js dibuja como usos de suelo
(_usos): cada uno con su tipo ("pitch", "stadium", "skate", "park"), el deporte y el nombre.
No toca scene.json. La caja es la del casco (inCasco en js/map.js); para otro sector, cambiar BOX.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "pipeline"))
from build_scene import loc  # noqa: E402

BOX = (-180, 1400, -1680, 240)  # x0, x1, y0, y1: la misma caja que inCasco
PLAZA_DE_ARMAS = 205164386  # tiene su propio dibujo (PLAZA en js/map.js)
MIN_PARK = 450  # m²: menos que eso es un cantero


def area(ring: list[list[float]]) -> float:
    total = 0.0
    for i, (ax, ay) in enumerate(ring):
        bx, by = ring[(i + 1) % len(ring)]
        total += ax * by - bx * ay
    return abs(total) / 2


def kind_of(tags: dict) -> str | None:
    if tags.get("leisure") == "stadium":
        return "stadium"
    if tags.get("leisure") == "pitch":
        return "skate" if tags.get("sport") == "skateboard" else "pitch"
    if tags.get("leisure") in {"park", "garden"} or tags.get("landuse") in {"grass", "village_green"}:
        return "park"
    return None


def main() -> None:
    elements = json.loads((ROOT / "data" / "raw" / "land.json").read_text(encoding="utf-8"))["elements"]
    items = []
    for el in elements:
        if el.get("type") != "way" or el.get("id") == PLAZA_DE_ARMAS:
            continue
        geometry = el.get("geometry") or []
        if len(geometry) < 4:
            continue
        tags = el.get("tags", {})
        kind = kind_of(tags)
        if not kind:
            continue
        ring = [[round(x, 1), round(y, 1)] for x, y in (loc(p["lon"], p["lat"]) for p in geometry)]
        if ring[0] == ring[-1]:
            ring.pop()
        cx = sum(p[0] for p in ring) / len(ring)
        cy = sum(p[1] for p in ring) / len(ring)
        if not (BOX[0] < cx < BOX[1] and BOX[2] < cy < BOX[3]):
            continue
        m2 = area(ring)
        if kind == "park" and m2 < MIN_PARK:
            continue
        item = {"t": kind, "p": ring, "a": round(m2)}
        if tags.get("sport"):
            item["s"] = tags["sport"]
        if tags.get("name"):
            item["n"] = tags["name"]
        items.append(item)
    items.sort(key=lambda it: (it["t"], -it["a"]))
    out = ROOT / "data" / "usos.json"
    out.write_text(json.dumps(items, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    counts: dict[str, int] = {}
    for it in items:
        counts[it["t"]] = counts.get(it["t"], 0) + 1
    print(f"{len(items)} usos -> {out.relative_to(ROOT)}: {counts}")


if __name__ == "__main__":
    main()
