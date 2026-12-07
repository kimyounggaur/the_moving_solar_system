"""Reproduce the Phobos mesh grid and texture from NASA PDS Thomas V2.1 archive.

Run: python scripts/prepare-phobos-shape.py /path/to/EAR_A_5_DDR_SHAPE_MODELS_V2_1.zip
Requires numpy and pillow. No network is needed after downloading the archive.
"""
import hashlib
import json
from pathlib import Path
import sys
from zipfile import ZipFile

import numpy as np
from PIL import Image

root = Path(__file__).resolve().parents[1]
archive = Path(sys.argv[1])
with ZipFile(archive) as z:
    tab = z.read('data/m1phobos.tab')
    mosaic = z.read('data/m1phobosm.fit')
    shape = np.loadtxt(tab.decode('ascii').splitlines())
    assert shape.shape == (91 * 181, 3)
    assert np.allclose(shape[:, 0].reshape(91, 181)[:, 0], np.arange(-90, 91, 2))
    assert np.allclose(shape[:, 1].reshape(91, 181)[0], np.arange(0, 361, 2))
    grid = np.rint(shape[:, 2] * 10000).astype(int).reshape(91, 181)
    assert np.max(np.abs(grid[:, 0] - grid[:, -1])) < 3000
    # Store 100 mm units (four decimal places of km). Omit duplicate seam.
    # FITS first stored row is north: Limtoc at about 11°S appears below Stickney.
    # Columns run +180°W to −180°W. Clip residual lighting contrast; fill missing
    # source pixels with neutral tone. This is a detail texture, not calibrated albedo.
    a = np.frombuffer(mosaic, dtype=np.uint8, count=5760*2880, offset=2880).reshape(2880, 5760)
    mapped = np.clip(160 + (a.astype(float) - 137) * .25, 127, 193)
    mapped[a == 0] = 160
    tex = Image.fromarray(mapped.astype(np.uint8), 'L').resize((2048, 1024), Image.Resampling.LANCZOS)
    out = root / 'public/assets/phobos/phobos-detail.webp'
    tex.convert('RGB').save(out, quality=88)
    metadata = {
        'product': 'SHAPE-M1PHOBOS-200202',
        'source': 'EAR-A-5-DDR-SHAPE-MODELS-V2.1',
        'tabSha256': hashlib.sha256(tab).hexdigest(),
        'mosaicSha256': hashlib.sha256(mosaic).hexdigest(),
        'maxRadiusKm': float(grid.max() / 10000),
        'latStepDegrees': 2,
        'lonStepDegrees': 2,
        'unitKm': .0001,
        'radiusDecimeter': grid[:, :-1].reshape(-1).tolist(),
    }
    # One line per latitude keeps data easy to diff.
    rows = [','.join(str(x) for x in row) for row in grid[:, :-1]]
    header = json.dumps({k:v for k,v in metadata.items() if k != 'radiusDecimeter'}, ensure_ascii=False, indent=2)[:-2]
    (root / 'src/phobos-shape-grid.json').write_text(header+',\n  "radiusDecimeter": [\n    '+',\n    '.join(rows)+'\n  ]\n}\n')
    print(out, out.stat().st_size, metadata['maxRadiusKm'])
