"""Prepare a local 240 x 200 m elevation patch from USGS HiRISE C or LROC NAC.

Requires rasterio, pyproj, scipy and numpy. Examples from the project root:
  python scripts/surface-terrain/build-patch.py moon --input NAC_DTM_APOLLO11.TIF
  python scripts/surface-terrain/build-patch.py mars
Without --input GDAL reads the source window over HTTPS. No live data in class.
To verify the original product hash as well, use the local GeoTIFFs identified
by public/surface/terrain/references.json. Keep a new patch under a new version
and update the corresponding card digest if the source or processing changes.
"""
from argparse import ArgumentParser
from datetime import date
import hashlib
import json
from pathlib import Path
import math

import numpy as np
from pyproj import CRS, Transformer
from rasterio import open as open_raster
from rasterio.windows import Window
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public' / 'surface' / 'terrain'
ARCHIVE_SHA256 = {
    'moon': '920da622e3d7c3f047c67a970b5429aaadf00f886804e3fc6c72f6e5298043e9',
    'mars': '0c681fa0c2fa72ec2253d09ed8643d5794ea0c3575f5fa953d470cc0beeb1751',
}
PRODUCTS = {
    'moon': ('apollo11', 0.67416, 23.47314, 2, 'Moon 1737400 m', 'surface-apollo11-lroc',
             'NASA/GSFC/Arizona State University · LROC NAC DTM Apollo 11',
             'https://pds.lroc.im-ldi.com/data/LRO-L-LROC-5-RDR-V1.0/LROLRC_2001/DATA/SDP/NAC_DTM/APOLLO11/NAC_DTM_APOLLO11.TIF'),
    'mars': ('jezero-real', 18.4447, 77.4508, 1, 'Mars 2000 3396190 m', 'surface-jezero-hirise',
             'USGS · Mars 2020 TRN HiRISE DTM Mosaic C',
             'https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/mars2020_trn/HiRISE/DTM_MOLAtopography_DeltaGeoid_Jezero_C_Edited_affine_1m_Eqc_latTs0_lon0.tif'),
}


def write_json(path, value):
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


def slope(a, cell):
    dz, dx = np.gradient(a, cell)
    return np.degrees(np.arctan(np.hypot(dx, dz)))


def build(body, filename, built):
    site, lat, lon, cell, datum, source_id, product, url = PRODUCTS[body]
    cols, rows = 240 // cell, 200 // cell
    if filename:
        digest = hashlib.sha256()
        with open(filename, 'rb') as stream:
            for chunk in iter(lambda: stream.read(1024 * 1024), b''):
                digest.update(chunk)
        if digest.hexdigest() != ARCHIVE_SHA256[body]:
            raise ValueError('Unexpected source raster. Verify the product before updating the card and map version.')
    with open_raster(filename or url) as src:
        if not src.crs or not math.isclose(src.res[0], cell, abs_tol=1e-5) or src.count != 1:
            raise ValueError('Expected the native-resolution single-band elevation product')
        crs = CRS.from_user_input(src.crs)
        radius = crs.ellipsoid.semi_major_metre
        project = Transformer.from_crs(crs.geodetic_crs, crs, always_xy=True)
        z, x = np.mgrid[:rows, :cols]
        east = (x - cols // 2) * cell
        south = (z - rows // 2) * cell
        proj_x, proj_y = project.transform(
            lon + np.degrees(east / (radius * math.cos(math.radians(lat)))),
            lat - np.degrees(south / radius))
        # Affine maps pixel corners; scipy indexes pixel centres.
        u, v = (~src.transform) * (proj_x, proj_y)
        u, v = u - .5, v - .5
        x0, y0 = math.floor(u.min()) - 4, math.floor(v.min()) - 4
        window = Window(x0, y0, math.ceil(u.max()) - x0 + 5, math.ceil(v.max()) - y0 + 5)
        if x0 < 0 or y0 < 0 or x0 + window.width > src.width or y0 + window.height > src.height:
            raise ValueError('Requested patch is outside the product')
        raster = src.read(1, window=window, masked=True).astype(np.float64).filled(np.nan)
        bad = ~np.isfinite(raster)
        if bad.mean() > .01:
            raise ValueError('More than 1% missing elevation in window')
        if bad.any():
            nearest = distance_transform_edt(bad, return_distances=False, return_indices=True)
            raster[bad] = raster[tuple(nearest[:, bad])]
        # Filter isolated pixel noise in a two-neighbourhood radius before reprojection.
        raw = map_coordinates(gaussian_filter(raster, sigma=.55, radius=2),
                              [v - y0, u - x0], order=3, mode='nearest')
    zero = float(raw[rows // 2, cols // 2])
    cm = np.rint((raw - zero) * 100)
    if not np.isfinite(cm).all() or np.abs(cm).max() > 32767:
        raise ValueError('Elevation outside int16 centimetre range')
    patch = f'{body}/{site}-v1'
    prefix = OUT / patch
    prefix.parent.mkdir(parents=True, exist_ok=True)
    binary = prefix.with_suffix('.bin')
    binary.write_bytes(cm.astype('<i2').tobytes())
    sha = hashlib.sha256(binary.read_bytes()).hexdigest()
    decoded = np.fromfile(binary, '<i2').reshape(rows, cols) / 100 + zero
    error = np.abs(raw - decoded).max()
    slope_error = np.abs(slope(raw, cell) - slope(decoded, cell)).max()
    if error > .005001 or slope_error > .85:
        raise ValueError('Quantization exceeded the error budget')
    meta = dict(cellM=cell, cols=cols, rows=rows,
                origin=dict(x=-120, z=-100), site=dict(latDeg=lat, lonDeg=lon),
                datum=datum, zeroM=zero, nodata=-32768, verticalExaggeration=1,
                source=dict(product=product, url=url, id=source_id, sha256=sha,
                            archiveSha256=ARCHIVE_SHA256[body],
                            license='NASA PDS public data' if body == 'moon' else 'USGS public domain'),
                built=built, tool='scripts/surface-terrain/build-patch.py 1',
                resampling='Planetocentric tangent grid; Gaussian sigma 0.55 px, radius 2; cubic resampling.',
                stats=dict(filledPixels=int(bad.sum()), reliefM=round(float(np.ptp(decoded)), 3),
                           maxSlopeDeg=round(float(slope(decoded, cell).max()), 4),
                           maxRoundTripErrorM=round(float(error), 7),
                           maxSlopeChangeDeg=round(float(slope_error), 5)))
    write_json(prefix.with_suffix('.json'), meta)
    manifest = OUT / 'references.json'
    refs = json.loads(manifest.read_text()) if manifest.exists() else {}
    refs[patch] = meta['source']
    write_json(manifest, dict(sorted(refs.items())))
    print(patch, sha, meta['stats'])


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('body', choices=PRODUCTS)
    parser.add_argument('--input', help='Local GeoTIFF of the exact archive product')
    parser.add_argument('--built', type=date.fromisoformat, default=date.today())
    args = parser.parse_args()
    build(args.body, args.input, args.built.isoformat())
