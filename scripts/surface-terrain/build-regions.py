#!/usr/bin/env python3
"""Package native regional elevations, preserving their horizontal sampling.
Run after the download scripts in regional/. No GIS dependency at runtime.
"""
import hashlib
import json
import math
from pathlib import Path
from struct import pack

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "public/surface/terrain"
SOURCES = OUTPUT / "references.json"
SITES = ROOT / "src/surface/cards/regional.json"
NAMES = {"mercury":"수성", "io":"이오", "europa":"유로파", "enceladus":"엔셀라두스",
         "pluto":"명왕성", "charon":"카론"}

def write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + "\n", encoding="utf-8")

def build(path):
    raw = json.loads(path.read_text(encoding="utf-8"))
    body = raw["bodyId"]
    assert body in NAMES and path.stem == body and raw["assumed"]
    w, h = raw["cols"], raw["rows"]
    step = raw["cellM"]
    dx = raw.get("cellXM", step)
    x, z = (w // 2) * dx, (h // 2) * step
    assert w % 2 == h % 2 == 1 and x >= 120 and z >= 100 and min(w,h) >= 5
    grid = raw["heightsM"]
    assert len(grid) == w*h and abs(grid[len(grid)//2]) < .005
    assert all(math.isfinite(v) and abs(v) <= 327.67 for v in grid)
    blob = pack("<" + str(len(grid)) + "h", *(round(v*100) for v in grid))
    sha = hashlib.sha256(blob).hexdigest()
    src = raw["source"]
    assert src["id"] == "surface-"+body+"-dem" and len(src["sha256"]) == 64
    patch = body+"/regional-v1"
    source = dict(src)
    source.update(sha256=sha,archiveSha256=src["sha256"])
    meta = {key:raw[key] for key in ("cols","rows","cellM","zeroM","datum")}
    coords = {key:raw[key] for key in ("latDeg","lonDeg")}
    meta.update(cellXM=dx, origin={"x":-x,"z":-z},site=coords, nodata=-32768,
                verticalExaggeration=1, source=source,tool="scripts/surface-terrain/build-regions.py 1")
    write(OUTPUT / (patch + ".json"),meta)
    (OUTPUT / (patch + ".bin")).write_bytes(blob)
    card = dict(name=NAMES[body],patch=patch,cellM=step,cellXM=dx,datum=raw["datum"],sha256=sha,
                sourceId=src["id"], product=src["product"],
                credit=src.get("citation",src.get("credit",src["product"])),
                url=src.get("reference",src.get("metadata",src["url"])), **coords)
    return body,card,source

if __name__ == "__main__":
    refs = json.loads(SOURCES.read_text(encoding="utf-8"))
    cards = {}
    for path in sorted(Path(__file__).with_name("regional").glob("*.json")):
        body,card,source = build(path)
        cards[body] = card
        refs[card["patch"]] = source
    if not cards:
        raise ValueError("No regional elevation grids found")
    write(SOURCES,refs)
    write(SITES,cards)
    print(", ".join(cards))
