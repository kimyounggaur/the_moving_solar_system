#!/usr/bin/env python3
"""Render-only derivatives from I, Voyager Europa.albedo.8192.png (v0.2.1).
The 8K input contains USGS Galileo/Voyager observations and reconstructed color;
no topographic inference or synthetic geology. Read docs/europa-assets.ko.md.
"""
import argparse
import hashlib
from pathlib import Path

import numpy as np
from PIL import Image

parser = argparse.ArgumentParser()
parser.add_argument('source', type=Path)
parser.add_argument('--root', type=Path, default=Path(__file__).resolve().parents[1])
args = parser.parse_args()
assert hashlib.sha256(args.source.read_bytes()).hexdigest() == '86fc97b87a454b2db37170cd9bff72973769e017e7188c408b3784a6757d702c', 'Unexpected source; reverify provenance and registration'
source = Image.open(args.source).convert('RGB')
assert source.size == (8192,4096)
# Center at 0 east in source -> seam at 0 east in the Three.js body frame.
a = np.roll(np.asarray(source.resize((4096,2048),Image.Resampling.LANCZOS), dtype=np.float32), -2048, axis=1)
luma = (a[:,:,0]*.2126 + a[:,:,1]*.7152 + a[:,:,2]*.0722)
# A deliberately labeled display-color correction: cream/gray ice, dark red-brown terrain.
# Compress bright values and preserve the observed geometry/coverage.
delta=luma-203
tone=220+1.46*np.minimum(delta,10)+.42*np.maximum(delta-10,0)
dark=np.clip((208-luma)/55,0,1)
result=np.stack((tone+1+10*dark, tone-1-9*dark, tone+1-23*dark), axis=-1)
result+=.12*(a-luma[:,:,None])
# A narrow seam correction, not a fabricated feature. Preserve flat polar no-data.
for i in range(6):
    w=.5*(1+np.cos(np.pi*i/6))
    mid=(result[:,i,:]+result[:,-1-i,:])*.5
    result[:,i,:]=(1-w)*result[:,i,:]+w*mid
    result[:,-1-i,:]=(1-w)*result[:,-1-i,:]+w*mid
for i in range(5):
    w=.5*(1+np.cos(np.pi*i/5))
    for y in (i,-1-i):
        result[y]=(1-w)*result[y]+w*result[y].mean(axis=0)
master=Image.fromarray(np.uint8(np.rint(np.clip(result,0,255))), 'RGB')
paths=[
    ('public/assets/system/tex/europa.webp',(1024,512),88,220*1024),
    ('public/assets/europa/2k_europa.webp',(2048,1024),86,650*1024),
    ('public/assets/europa/4k_europa.webp',(4096,2048),84,int(1.8*1024*1024)),
]
for name,size,quality,limit in paths:
    p=args.root/name
    p.parent.mkdir(parents=True,exist_ok=True)
    im=master.resize(size,Image.Resampling.LANCZOS) if size!=master.size else master
    while True:
        im.save(p,format='WEBP',quality=quality,method=6)
        if p.stat().st_size<=limit or quality<=70:break
        quality-=3
    with Image.open(p) as check:
        assert check.size==size and check.mode=='RGB'
        pixels=np.asarray(check).astype(np.float32)
        seam=np.abs(pixels[:,0]-pixels[:,-1]).mean()
    print(name,size,'q=',quality,p.stat().st_size,'seam MAE=',round(float(seam),3),hashlib.sha256(p.read_bytes()).hexdigest())
