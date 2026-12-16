"""Extract the hypothetical Europa landing area from the USGS Pwyll stereo DTM.

Requires rasterio. Run python scripts/surface-terrain/regional/europa.py
with an optional path to a local copy of Pwyll_Crater.tif.
"""
from argparse import ArgumentParser
from hashlib import sha256
import json
import math
from pathlib import Path
from urllib.request import urlopen

from rasterio.io import MemoryFile
from rasterio.windows import Window

URL = ('https://astrogeo-ard.s3-us-west-2.amazonaws.com/jupiter/europa/'
       'galileo_voyager/usgs_controlled_dtms/Pwyll_Crater/Pwyll_Crater.tif')
SHA = '20ca7a54d9906a4edaec8f12963b55b678b4711041be61ddca450771849b537c'


def extract(data):
    if sha256(data).hexdigest() != SHA:
        raise ValueError('Unexpected Pwyll product. Verify the source before changing the digest.')
    with MemoryFile(data) as file, file.open() as dem:
        # The published IAU 50215 grid is equirectangular with lon₀ 180°E.
        row, col = dem.height // 2, dem.width // 2
        x, y = dem.xy(row, col)
        lat = math.degrees(y / 1560800)
        lon = 180 + math.degrees(x / 1560800)
        cell = dem.res[1]
        east = dem.res[0] * math.cos(math.radians(lat))
        grid = dem.read(1, window=Window(col - 3, row - 3, 7, 7), masked=True)
        if grid.count() != 49 or dem.transform.a <= 0 or dem.transform.e >= 0:
            raise ValueError('Expected a complete north-up, east-positive window')
        zero = float(grid[3, 3])
        heights = [round(float(h) - zero, 2) for h in grid.flat]
        if not all(abs(h) <= 327 for h in heights):
            raise ValueError('Invalid heights or outside signed centimetre range')
    return {
        'bodyId': 'europa', 'cellM': round(cell, 8), 'cellXM': round(east, 8),
        'rows': 7, 'cols': 7, 'latDeg': round(lat, 9), 'lonDeg': round(lon, 9),
        'assumed': True, 'datum': 'IAU 2015:50215, Europa 1560800 m sphere. '
        'Local relative elevations only, no global vertical datum.',
        'zeroM': zero, 'heightsM': heights,
        'procedure': f'Native USGS GeoTIFF 7x7 around zero-based row {row}, column {col}. '
        'North to south, west to east. Subtract centre and round to centimetres for storage. '
        'East-west interval evaluated at centre latitude. Pixel spacing is not feature resolution.',
        'source': {
            'id': 'surface-europa-dem', 'url': URL, 'sha256': SHA,
            'reference': 'https://stac.astrogeology.usgs.gov/docs/data/jupiter/europa/europa_controlled_usgs_dtms/',
            'product': 'USGS · Galileo SSI controlled stereo DTM · Pwyll Crater',
            'license': 'CC0-1.0',
        },
    }


if __name__ == '__main__':
    args = ArgumentParser(description=__doc__)
    args.add_argument('file', nargs='?', type=Path)
    path = args.parse_args().file
    if path:
        data = path.read_bytes()
    else:
        with urlopen(URL, timeout=60) as source:
            data = source.read()
    out = Path(__file__).with_suffix('.json')
    out.write_text(json.dumps(extract(data), ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
