"""Generate the game mesh and subdued detail mosaic from NASA PDS V2.1.

Usage: python scripts/prepare-deimos-shape.py /path/to/PDS/data
The data directory must contain m2deimos.tab, m2deimos.lbl, m2deimosm.fit,
m2deimosm.lbl. Requires NumPy and Pillow; does not use the network.
"""
import hashlib
import json
from pathlib import Path
import sys
import numpy as np
from PIL import Image

root = Path(__file__).resolve().parents[1]
source = Path(sys.argv[1])
names = ('m2deimos.tab', 'm2deimos.lbl', 'm2deimosm.fit', 'm2deimosm.lbl')
inputs = {name: (source / name).read_bytes() for name in names}
hashes = {name: hashlib.sha256(data).hexdigest() for name, data in inputs.items()}
shape = np.loadtxt(inputs[names[0]].decode('ascii').splitlines()).reshape(37, 73, 3)
assert np.allclose(shape[:, :, 0], np.arange(-90, 91, 5)[:, None])
assert np.allclose(shape[:, :, 1], np.arange(0, 361, 5)[None, :])
grid = np.rint(shape[:, :, 2] * 10000).astype(int)
assert np.max(np.abs(grid[:, 0] - grid[:, -1])) < 3000
# 100 mm per integer; preserve source precision. Drop duplicate seam.
# Cylindrical FITS: north to south, +180W to -180W. Suppress residual
# shadow contrast, replace missing coverage with neutral gray. Not albedo.
a = np.frombuffer(inputs[names[2]], dtype=np.uint8, count=1440 * 720,
                  offset=2880).reshape(720, 1440)
mapped = np.clip(160 + (a.astype(float) - 137) * .25, 127, 193)
mapped[a == 0] = 160
out = root / 'public/assets/deimos/deimos-detail.webp'
out.parent.mkdir(parents=True, exist_ok=True)
Image.fromarray(mapped.astype(np.uint8), 'L').convert('RGB').save(out, quality=88)
metadata = {
    'product': 'SHAPE-M2DEIMOS-200202',
    'mosaicProduct': 'SHAPE-M2DEIMOSM-200202',
    'source': 'EAR-A-5-DDR-SHAPE-MODELS-V2.1',
    'sha256': hashes,
    'maxRadiusKm': float(grid.max() / 10000),
    'latStepDegrees': 5,
    'lonStepDegrees': 5,
    'unitKm': .0001,
}
rows = [','.join(str(x) for x in row) for row in grid[:, :-1]]
header = json.dumps(metadata, ensure_ascii=False, indent=2)[:-2]
(root / 'src/deimos-shape-grid.json').write_text(
    header + ',\n  "radiusUnits": [\n    ' + ',\n    '.join(rows) + '\n  ]\n}\n')
print(out, out.stat().st_size, metadata['maxRadiusKm'], 'km; seam mismatch units', np.max(np.abs(grid[:,0]-grid[:,-1])))
