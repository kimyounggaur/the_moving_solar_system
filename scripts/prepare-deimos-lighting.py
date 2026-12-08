#!/usr/bin/env python3
"""Rebuild identical-camera D07 teaching renders from the archived PDS radial shape.

Requires numpy, scipy, Pillow. No external images are used for surface albedo.
The Voltaire-region teaching relief is explicitly not a measured crater depth.
Run from any cwd; use --hirise to regenerate the display copies of the two
public-domain HiRISE observations (download them separately; see README).
"""
from pathlib import Path
import argparse
import hashlib
import json
import numpy as np
from scipy.interpolate import griddata
from scipy.ndimage import gaussian_filter, map_coordinates
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public/exploration/deimos-lighting'
GRID = json.loads((ROOT / 'src/deimos-shape-grid.json').read_text())
# PDS table is planetocentric, west-positive. USGS Voltaire center is
# planetographic; the classroom uses its nominal coordinates as a region
# reference, not an exact registration to Viking or HiRISE pixels.
CAMERA_LAT, CAMERA_WEST = 18.0, 3.5
CAMERA_WIDTH_KM = 5.6
SIZE = 720
CANDIDATES = [
    ('voltaire-region', '중앙 충돌구', 22.0, 3.5, 0.95),
    ('southwest-basin', '왼쪽 아래 낮은 분지', 8.0, 18.0, 0.44),
    ('northeast-ridge', '오른쪽 위 능선', 35.0, -12.0, 0.46),
]
A, B = [-.8, .4, .5], [.8, .4, .5]
VERSION = 'deimos-lighting-v1-orthographic-voltaire-example'

def direction(lat, west):
    p, w = np.radians(lat), np.radians(west)
    return np.stack([-np.cos(p)*np.cos(w), np.sin(p), -np.cos(p)*np.sin(w)], axis=-1)

CAMERA = direction(CAMERA_LAT, CAMERA_WEST)
RIGHT = np.array([-np.sin(np.radians(CAMERA_WEST)), 0., np.cos(np.radians(CAMERA_WEST))])
UP = np.cross(CAMERA, RIGHT)
assert np.allclose(np.linalg.norm(UP), 1)

def raw_radius(lat, west):
    # Smooth bicubic interpolation of the same PDS radial samples avoids
    # false, visible 5-degree grid seams in this close-up teaching render.
    table = np.asarray(GRID['radiusUnits']).reshape((37, 72)) * GRID['unitKm']
    table = np.pad(table, ((0,0),(4,4)), mode='wrap')
    r = np.clip((np.asarray(lat) + 90) / 5,0,36)
    c = np.mod(np.asarray(west),360) / 5 + 4
    coordinates = np.stack(np.broadcast_arrays(r,c),axis=0)
    if coordinates.ndim==1:
        return map_coordinates(table, coordinates[:,None],order=3,mode='nearest')[0]
    return map_coordinates(table, coordinates,order=3,mode='nearest')

def surface(lat, west, add_teaching=True):
    d = direction(lat, west)
    radius = raw_radius(lat, west)
    if add_teaching:
        # Low, deliberately simplified relief at nominal map region; amplitude
        # is pedagogical, not an estimate of Voltaire's real depth.
        for ident, _, clat, cwest, nominal_r in CANDIDATES:
            angular = np.arccos(np.clip(d @ direction(clat, cwest), -1, 1))
            q = angular * raw_radius(clat, cwest) / nominal_r
            if ident == 'voltaire-region':
                radius += -.30*np.exp(-(q/.72)**2) + .15*np.exp(-((q-.96)/.21)**2)
            elif ident == 'southwest-basin':
                radius += -.11*np.exp(-(q/.78)**2) + .055*np.exp(-((q-.95)/.27)**2)
            else:
                radius += .22*np.exp(-(q/.76)**2)
    return d*radius[...,None]

def position(lat, lon):
    return surface(np.array(lat), np.array(lon))

def screen(point):
    return np.stack([.5+(point @ RIGHT)/CAMERA_WIDTH_KM,
                     .5-(point @ UP)/CAMERA_WIDTH_KM], axis=-1)

def main():
    OUT.mkdir(parents=True,exist_ok=True)
    # Sample the PDS radial grid at finer angular steps, then orthographically
    # project the same terrain once to a height buffer for both illuminations.
    # Overscan 40% to preserve shadows cast by adjacent terrain.
    lat, west = np.meshgrid(np.arange(-43, 79, .22), np.arange(-77, 84, .22), indexing='ij')
    points = surface(lat, west)
    xy = np.stack([points @ RIGHT, points @ UP], axis=-1)
    z = points @ CAMERA
    good = ((points @ CAMERA)>0) & (np.abs(xy[...,0])<4.5) & (np.abs(xy[...,1])<4.5)
    margin = 256
    count = SIZE+2*margin
    km_per_pixel = CAMERA_WIDTH_KM / SIZE
    axis = (np.arange(count)-(count-1)/2)*km_per_pixel
    xx, yy = np.meshgrid(axis, -axis)
    samples = xy[good]
    depth = griddata(samples, z[good], (xx, yy), method='linear')
    missing = np.isnan(depth)
    if missing.any():
        depth[missing] = griddata(samples,z[good],(xx[missing],yy[missing]),method='nearest')
    # One deterministic, fixed smoothing pass on the geometry before both
    # lights. Suppresses discontinuities at the 5-degree interpolation grid.
    depth = gaussian_filter(depth, sigma=1.4)
    gy, gx = np.gradient(depth, km_per_pixel)
    normal = np.stack([-gx, gy, np.ones_like(depth)],axis=-1)
    normal /= np.linalg.norm(normal,axis=-1,keepdims=True)
    ypix,xpix = np.mgrid[:count,:count]
    for label, vec in [('a',A),('b',B)]:
        source = np.asarray(vec,dtype=float); source /= np.linalg.norm(source)
        # Actual height-buffer occlusion, in the same fixed camera coordinates.
        # Ambient, exposure, albedo, sample tolerance and light energy are
        # identical for A and B. Only the direction vector changes.
        shade = np.maximum(0, normal @ source)
        blocked = np.zeros(depth.shape, dtype=bool)
        horiz = np.linalg.norm(source[:2])
        step = 2.2
        # 2.7 km of neighboring terrain is sufficient at ~29° light altitude.
        for pixels in np.arange(3.0, 2.75/km_per_pixel, step):
            distance = pixels*km_per_pixel/horiz
            ny = ypix - pixels*source[1]/horiz
            nx = xpix + pixels*source[0]/horiz
            ahead = map_coordinates(depth,[ny,nx],order=1,mode='nearest',prefilter=False)
            blocked |= ahead > depth+distance*source[2]+.014
        directional = shade*np.where(blocked,.04,1)
        illumination = .035 + .78*directional
        # Uniform, matte color; no Viking shadow or photo texture baked in.
        linear = np.maximum(0, illumination[...,None]*np.array([.69,.64,.59]))
        rgb=(np.clip(linear,0,1)**(1/2.2)*255+.5).astype(np.uint8)
        body = rgb[margin:margin+SIZE,margin:margin+SIZE]
        Image.fromarray(body).save(OUT/f'light-{label}.webp',quality=94)
    manifest = {
        'version': VERSION,
        'nativeShapeVersion': 'thomas-pds-v2.1-shape-m2deimos-200202:mesh-1',
        'shapeProduct': GRID['product'],
        'referenceFeature': {'name':'Voltaire','catalog':'IAU/USGS 6431','latitudeDeg':22.0,'westLongitudeDeg':3.5,'coordinateSystem':'planetographic','diameterKm':1.9},
        'camera': {'projection':'orthographic','positionDirection':CAMERA.tolist(),'right':RIGHT.tolist(),'up':UP.tolist(),'widthKm':CAMERA_WIDTH_KM,'angleLatDeg':CAMERA_LAT,'angleWestDeg':CAMERA_WEST,'imageSize':[SIZE,SIZE]},
        'material': {'albedoLinear':[.69,.64,.59],'ambient':.035,'lightEnergy':.78,'gamma':2.2,'shadowStepPixels':2.2,'shadowBiasKm':.014},
        'lights': {'A':(np.array(A)/np.linalg.norm(A)).tolist(),'B':(np.array(B)/np.linalg.norm(B)).tolist()},
        'candidates': [
            {'id':ident,'label':name,'latDeg':lat,'westDeg':west%360,'bodyFixedKm':position(lat,west).tolist(),
             'screenUV':screen(position(lat,west)).tolist(),
             'radiusUV':radius/CAMERA_WIDTH_KM,'reference':ident=='voltaire-region'}
            for ident,name,lat,west,radius in CANDIDATES
        ],
        'assets': {f'light-{name}.webp':hashlib.sha256((OUT/f'light-{name}.webp').read_bytes()).hexdigest() for name in ('a','b')},
    }
    (ROOT/'src/exploration/deimos-lighting-scene.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
    print(manifest['candidates'])

def hirise(files):
    for path,name in zip(files,'ab'):
        im = Image.open(path).convert('RGB')
        im.thumbnail((800,800))
        im.save(OUT/f'hirise-{name}.webp',quality=86)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--hirise', nargs=2, metavar=('FIRST_TIFF','SECOND_TIFF'))
    args=parser.parse_args()
    if args.hirise:
        hirise(args.hirise)
    else:
        main()
