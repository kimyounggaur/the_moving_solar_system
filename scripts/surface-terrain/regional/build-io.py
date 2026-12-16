"""Rebuild a hypothetical Io landing site using the NASA Io Trek stereo DEM.

Run python scripts/surface-terrain/regional/build-io.py [path/to/IoDEM.tif]
with rasterio installed. Without a path the original 266 MB file is fetched.
"""
from argparse import ArgumentParser
from hashlib import sha256
import json
import math
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory
from urllib.request import urlopen

import rasterio
from rasterio.windows import Window

URL = 'https://trek.nasa.gov/io/TrekWS/rest/cat/data/stream?label=IoDEM'
SHA = '9b9159c64337c32ba203fad629ed0d1d344a8482546e277c3b984c01b417d61d'


def extract(path):
    digest = sha256()
    with path.open('rb') as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b''):
            digest.update(chunk)
    if digest.hexdigest() != SHA:
        raise ValueError('Unexpected IoDEM product. Verify the source before changing the digest.')
    with rasterio.open(path) as dem:
        row, col = 2875, 6750
        lon, lat = dem.xy(row, col)
        cell = math.radians(dem.res[1]) * 1821490
        east = math.radians(dem.res[0]) * 1821490 * math.cos(math.radians(lat))
        grid = dem.read(1, window=Window(col - 4, row - 4, 9, 9), masked=True)
        if grid.count() != 81 or dem.transform.a <= 0 or dem.transform.e >= 0:
            raise ValueError('Expected a complete north-up, east-positive window')
        zero = float(grid[4, 4])
        heights = [round(float(h) - zero, 2) for h in grid.flat]
        if not all(abs(h) <= 327 for h in heights):
            raise ValueError('Invalid heights or outside signed centimetre range')
    return {
        'bodyId': 'io', 'cellM': round(cell, 8), 'cellXM': round(east, 8),
        'rows': 9, 'cols': 9, 'latDeg': round(lat, 9), 'lonDeg': round(lon, 9),
        'assumed': True, 'datum': 'GCS Io 2015 sphere 1821490 m for horizontal coordinates. '
        'Galileo limb-profile controlled stereo heights, relative to the centre here.',
        'zeroM': zero, 'heightsM': heights,
        'procedure': f'Native IoDEM 9x9 around zero-based row {row}, column {col}. '
        'North to south, west to east. Subtract centre and round to centimetres for storage. '
        'East-west interval evaluated at centre latitude. Original plains were smoothed by the producers.',
        'source': {
            'id': 'surface-io-dem', 'url': URL, 'sha256': SHA,
            'reference': 'https://trek.nasa.gov/io/TrekWS/rest/cat/metadata/fgdc/html?label=IoDEM',
            'product': 'NASA Io Trek · Voyager ISS and Galileo SSI DEM 1000 mpp, Global · White et al. (2014)',
            'citation': 'https://doi.org/10.1002/2013JE004591',
            'license': 'No explicit use constraints listed in NASA Io Trek FGDC metadata. Cite White et al. (2014).',
        },
    }


if __name__ == '__main__':
    args = ArgumentParser(description=__doc__)
    args.add_argument('file', nargs='?', type=Path)
    path = args.parse_args().file
    with TemporaryDirectory() as work:
        if not path:
            path = Path(work) / 'IoDEM.tif'
            with urlopen(URL, timeout=120) as source, path.open('wb') as target:
                shutil.copyfileobj(source, target)
        out = Path(__file__).with_name('io.json')
        out.write_text(json.dumps(extract(path), ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
