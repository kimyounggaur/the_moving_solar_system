"""Extract two native 9-by-9 DEM windows from the 2017 New Horizons products.

Requires Python 3.10+ and rasterio. No interpolation, smoothing or gap-filling.
Run python scripts/surface-terrain/regional/new-horizons.py to fetch both
GeoTIFFs, or pass --pluto /path/to/pluto.tif --charon /path/to/charon.tif.
Each input is verified against SHA-256 before any samples are used.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path
import shutil
import tempfile
from urllib.request import urlopen

import rasterio
from rasterio.windows import Window

OUT = Path(__file__).resolve().parent
BASE = 'https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/'
# Zero-based source row, column at the centre of a hypothetical field site.
# Global grids have different central meridians. GeoTIFF X increases east.
SITES = {
    'pluto': (6222, 12644, 1188300, 180, '2018.06.008',
              '259b3e962540285f9833b13b4ad28c6b38aadb68300a52d733990b4b8870a640'),
    'charon': (3173, 6346, 606000, 0, '2018.06.010',
               '4496de98a9b682fd3440da616ef7f5adfbc315b438e4d18833ae3a843eb41bcc'),
}


def extract(body, path, url):
    row, col, radius, central_lon, doi, sha = SITES[body]
    digest = hashlib.sha256()
    with path.open('rb') as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b''):
            digest.update(chunk)
    if digest.hexdigest() != sha:
        raise ValueError(f'{body}: unexpected source file')
    with rasterio.open(path) as dem:
        if dem.dtypes != ('int16',) or dem.transform[:2] != (300, 0) or dem.transform[3:5] != (0, -300):
            raise ValueError('Expected the north-up east-positive 300 m DEM in metres')
        x, y = dem.xy(row, col)
        lon = central_lon + math.degrees(x / radius)
        lat = math.degrees(y / radius)
        cells = dem.read(1, window=Window(col-4, row-4, 9, 9), masked=True)
        if cells.shape != (9, 9) or cells.count() != 81:
            raise ValueError('Region contains missing data')
        zero = int(cells[4, 4])
        heights = [int(value)-zero for value in cells.flat]
        if max(abs(h) for h in heights) > 327:
            raise ValueError('Outside signed centimetre range')
    metadata = f'https://astrogeology.usgs.gov/search/map/{body}_new_horizons_lorri_mvic_global_dem_300m'
    return {
        'bodyId': body, 'cellM': 300, 'rows': 9, 'cols': 9,
        'latDeg': round(lat, 9), 'lonDeg': round(lon, 9), 'assumed': True,
        'datum': f'{body.title()} {radius} m', 'zeroM': zero, 'heightsM': heights,
        'source': {
            'id': f'surface-{body}-dem', 'url': url, 'sha256': sha,
            'product': f'New Horizons Team · {body.title()} LORRI MVIC Global DEM 300 m (USGS, July 2017)',
            'metadata': metadata, 'citation': f'Schenk et al. (2018), https://doi.org/10.1016/j.icarus.{doi}',
            'license': 'USGS Astropedia use constraints: Please cite authors',
            'credit': 'New Horizons Team · NASA / JHUAPL / SwRI / Lunar and Planetary Institute',
            'centerRow': row, 'centerCol': col,
        },
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for body in SITES:
        parser.add_argument('--'+body, type=Path)
    args = parser.parse_args()
    for body in SITES:
        filename = f'{body.title()}_NewHorizons_Global_DEM_300m_Jul2017_16bit.tif'
        url = BASE + filename
        with tempfile.TemporaryDirectory() as tmp:
            path = getattr(args, body)
            if not path:
                path = Path(tmp) / filename
                with urlopen(url, timeout=180) as src, path.open('wb') as dest:
                    shutil.copyfileobj(src, dest)
            data = extract(body, path, url)
        (OUT / (body+'.json')).write_text(json.dumps(data, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
        print(body, data['latDeg'], data['lonDeg'], data['zeroM'], min(data['heightsM']), max(data['heightsM']))


if __name__ == '__main__':
    main()
