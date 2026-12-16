"""Extract 9x9 native samples of broad relief. Requires rasterio and numpy.

python build-mercury-enceladus.py mercury /path/to/Mercury_Messenger_USGS_DEM_Global_665m_v2.tif
python build-mercury-enceladus.py enceladus /path/to/Enceladus_Cassini_DEM_global_200m_schenk2024.tif

Download the archive at source.url. Validate the complete file before sampling.
Longitude is east-positive. Both positions are hypothetical, not landing sites.
"""
from argparse import ArgumentParser
from pathlib import Path
import hashlib
import json
import math

import numpy as np
import rasterio
from rasterio.windows import Window

PRODUCTS = {
    'mercury': {
        'url': 'https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/Mercury_Messenger_USGS_DEM_Global_665m_v2.tif',
        'reference': 'https://astrogeology.usgs.gov/search/map/mercury_messenger_global_dem_665m',
        'product': 'Mercury MESSENGER Global DEM 665m v2 · Becker et al. (2016), USGS',
        'sha256': 'defce776241dcaf44cb0f081ee508c17dbea28aa5a22880bf7a5e8c25f96cbea',
        'datum': 'Mercury 2439400 m reference sphere, simple cylindrical, central meridian 180°E. Native scale 0.5 m/DN.',
        'row': 5760, 'col': 7679, 'metresPerUnit': 1,
    },
    'enceladus': {
        'url': 'https://asc-astropedia.s3.us-west-2.amazonaws.com/Enceladus/Cassini/Enceladus_Cassini_DEM_global_200m_schenk2024.tif',
        'reference': 'https://astrogeology.usgs.gov/search/map/enceladus-cassini-global-dem-200m-schenk',
        'product': 'Enceladus Cassini Global DEM 200m · Schenk and McKinnon (2024)',
        'sha256': '7c08c46238cde6528c9143f0c667d42cd3bc6ac60c572595a7e6cad2d6775f91',
        'datum': 'Enceladus simple cylindrical projection sphere 256200 m, central meridian 180°E. Schenk DEM heights in km. Footprint ~400 m, vertical precision ~25–100 m.',
        'row': 3689, 'col': 5478, 'metresPerUnit': 1000,
    },
}


def sample(body, filename):
    product = PRODUCTS[body]
    sha = hashlib.sha256()
    with open(filename, 'rb') as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b''):
            sha.update(block)
    if sha.hexdigest() != product['sha256']:
        raise ValueError('The source raster differs from the archived product.')
    row, col = product['row'], product['col']
    with rasterio.open(filename) as src:
        band = src.read(1, window=Window(col-4, row-4, 9, 9), masked=True)
        if band.shape != (9, 9) or np.ma.getmaskarray(band).any():
            raise ValueError('Incomplete DEM window')
        height = (band.data.astype(float)*src.scales[0]+src.offsets[0])*product['metresPerUnit']
        east, north = src.xy(row, col)
        radius = 2439400 if body == 'mercury' else 256200
        lat, lon = math.degrees(north/radius), 180 + math.degrees(east/radius)
        cell = src.res[0]
    zero = height[4, 4]
    delta = np.round(height-zero, 3)
    if not np.isfinite(delta).all() or np.abs(delta).max() > 327:
        raise ValueError('Values exceed the regular patch range')
    return dict(bodyId=body, cellM=round(cell, 8), cellXM=round(cell*math.cos(math.radians(lat)), 8),
                rows=9, cols=9, latDeg=round(lat, 8), lonDeg=round(lon, 8), assumed=True,
                datum=product['datum'], zeroM=round(float(zero), 6), heightsM=delta.ravel().tolist(),
                procedure=f'Native 9x9 around 0-based row {row}, column {col}. North to south, west to east. Apply GeoTIFF scale and offset, convert to metres and subtract centre. East-west grid interval at the assumed latitude = cellM × cos(lat). No added detail.',
                source=dict(id='surface-'+body+'-dem', url=product['url'], sha256=product['sha256'],
                            reference=product['reference'], product=product['product'],
                            license='USGS Astrogeology public data. Cite the authors.'))


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('body', choices=PRODUCTS)
    parser.add_argument('input', type=Path)
    args = parser.parse_args()
    output = Path(__file__).parent / (args.body+'.json')
    output.write_text(json.dumps(sample(args.body, args.input), ensure_ascii=False, indent=2)+'\n', encoding='utf8')
