"""Rebuild from the supplied processed textures, not unverified substitute DEM data."""
import hashlib, json, sys, io, zipfile
from PIL import Image
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'public/venus-probe'
meta=json.loads((root/'references.json').read_text())
data={}
with zipfile.ZipFile(sys.argv[1]) as src:
    for path,info in meta['files'].items():
        if 'member' in info: data[path]=src.read(info['member'])
out=io.BytesIO()
Image.open(io.BytesIO(data['radar_2k.jpg'])).resize((1024,512),Image.Resampling.LANCZOS).save(out,'JPEG',quality=82)
data['radar_1k.jpg']=out.getvalue()
for name,b in data.items():
    if hashlib.sha256(b).hexdigest()!=meta['files'][name]['sha256']: sys.exit('SHA256 mismatch: '+name)
for name,b in data.items(): (root/name).write_bytes(b)
