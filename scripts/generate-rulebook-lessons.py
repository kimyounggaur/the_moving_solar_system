#!/usr/bin/env python3
"""Rebuild the eight lesson plates from the app's current deterministic models.

Run from an environment with Node supporting TypeScript stripping, Pillow, NumPy,
and Noto Sans CJK (Korean). The plates are explanatory, not spacecraft imagery.
"""
from pathlib import Path
import json
import math
import os
import subprocess
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public/rulebook'
OUT.mkdir(parents=True, exist_ok=True)
W, H = 1200, 720
BG = '#0b1725'
INK = '#e8f2ff'
MUTED = '#8cabc6'
CYAN = '#72dbed'
GOLD = '#f3c26b'
PANEL = '#102438'
LINE = '#29445c'
FONT_PATH = Path(os.environ.get('RULEBOOK_CJK_FONT_DIR', '/usr/share/fonts/opentype/noto'))
F = {}

def font(size, bold=False):
    key = (size, bold)
    if key not in F:
        F[key] = ImageFont.truetype(str(FONT_PATH / ('NotoSansCJK-Bold.ttc' if bold else 'NotoSansCJK-Regular.ttc')), size, index=1)
    return F[key]

def t(d, xy, value, size=22, fill=INK, bold=False, anchor='lt', stroke=0):
    d.text(xy, value, font=font(size,bold), fill=fill, anchor=anchor, stroke_width=stroke, stroke_fill=BG)

def line(d, points, color=LINE, width=2):
    d.line([tuple(p) for p in points], fill=color, width=width, joint='curve')

def arr(d, p, q, color=CYAN, width=3, head=11):
    line(d,[p,q],color,width)
    a=math.atan2(q[1]-p[1],q[0]-p[0]); ang=.48
    points=[q,(q[0]-head*math.cos(a-ang),q[1]-head*math.sin(a-ang)),(q[0]-head*math.cos(a+ang),q[1]-head*math.sin(a+ang))]
    d.polygon(points, fill=color)

def rounded(d, box, fill=PANEL, outline=LINE, width=1, radius=16):
    d.rounded_rectangle(box, radius=radius, fill=fill, outline=outline,width=width)

def dot(d,x,y,r,color):
    d.ellipse((x-r,y-r,x+r,y+r), fill=color)

def tag(d, x,y, label, fill=CYAN, bg='#17364a', size=18):
    w=d.textlength(label,font=font(size,True)); rounded(d,(x,y,x+w+24,y+32),bg,None,radius=8); t(d,(x+12,y+4),label,size,fill,True)
    return w+24

def card_base(kicker,title,subtitle,foot):
    Y,X = np.mgrid[:H,:W]
    a = np.clip(np.sqrt(((X-350)/1150)**2+((Y-110)/800)**2),0,1)[...,None]
    base=np.array([15,30,45])[None,None,:]*(1-a)+np.array([7,15,25])[None,None,:]*a
    im=Image.fromarray(base.astype(np.uint8),'RGB'); d=ImageDraw.Draw(im)
    t(d,(48,27),kicker,17,CYAN,True)
    t(d,(48,57),title,40,INK,True)
    t(d,(48,112),subtitle,19,MUTED)
    line(d,[(48,146),(1152,146)],LINE,1)
    line(d,[(48,673),(1152,673)],LINE,1)
    t(d,(48,685),foot,16,MUTED)
    t(d,(1152,685),'움직이는 태양계',16,MUTED,anchor='rt')
    return im, d

def save(im, name):
    im.save(OUT/f'{name}.webp','WEBP',quality=88,method=6)

def panel(d, x,y,w,h, title=None):
    rounded(d,(x,y,x+w,y+h), PANEL,LINE,radius=14)
    if title:t(d,(x+18,y+13),title,23,INK,True)

def disc(im,cx,cy,r,tex,ratio=1.0):
    """Orthographic textured teaching disc, diffuse illumination."""
    n=2*r+2; yy,xx=np.mgrid[:n,:n]; dx=(xx-r)/(r*ratio); dy=(yy-r)/r
    mask=(dx*dx+dy*dy)<=1; z=np.sqrt(np.maximum(0,1-dx*dx-dy*dy))
    # Texture centered at arbitrary longitude. Model geometry is shown separately.
    lon=np.arctan2(dx,z)/(2*np.pi)+.5; lat=np.arcsin(np.clip(-dy,-1,1))
    img=np.asarray(Image.open(ROOT/'public/assets/system/tex'/tex).convert('RGB'))
    ix=(np.mod(lon,1)*img.shape[1]).astype(int)%img.shape[1]; iy=np.clip(((.5-lat/np.pi)*img.shape[0]).astype(int),0,img.shape[0]-1)
    light=np.clip(.38+.64*(.23*-dx+.22*-dy+.94*z),.23,1.02)[...,None]
    rgb=np.clip(img[iy,ix]*light,0,255).astype(np.uint8)
    tile=Image.fromarray(np.dstack((rgb,mask.astype(np.uint8)*255)),'RGBA')
    im.paste(tile,(int(cx-r),int(cy-r)),tile)

# Ask the exact app models for all representative values and geometry; no
# hard-coded measurements copied from a past version of the app.
NODE='''
import * as j from './src/exploration/jupiterMagnetic.ts';
import * as io from './src/exploration/ioVolcano.ts';
import * as m from './src/exploration/marsSunset.ts';
import * as t from './src/exploration/titanRain.ts';
const scene={};
const time=m.SUNSET_REFERENCE_T, aspect=518/280, sw=260, sh=140;
scene.mars={time,alt:m.sunAltitudeDeg(time),slots:{},skies:{},sun:{}};
for(const p of ['mars','earth']){
  const values=[];for(let y=0;y<sh;y++)for(let x=0;x<sw;x++){
    const dir=m.rayDirection((x+.5)/sw,(y+.5)/sh,m.SUNSET_CAPTURE_VIEW.azimuthDeg,m.SUNSET_CAPTURE_VIEW.elevationDeg,aspect);
    const az=Math.atan2(dir[0],dir[2])*180/Math.PI, el=Math.asin(dir[1])*180/Math.PI;
    const land=el<m.horizonAltitudeDeg(p,az);
    const solar=Math.acos(Math.max(-1,Math.min(1,dir.reduce((s,v,i)=>s+v*m.sunDirection(time)[i],0))))<=m.solarRadiusDeg(p)*Math.PI/180;
    const rgb=land?(p==='mars'?[39,25,22]:[20,30,33]):solar?[255,243,219]:m.evaluateSky(p,dir,time).map(v=>Math.round(v*255));
    values.push(...rgb);
  }
  scene.mars.skies[p]=values;scene.mars.sun[p]=m.projectDirection(m.sunDirection(time),m.SUNSET_CAPTURE_VIEW.azimuthDeg,m.SUNSET_CAPTURE_VIEW.elevationDeg,aspect);
}
for(const s of ['near','far'])scene.mars.slots[s]={sample:m.collectSample(s,time),position:m.projectDirection(m.sampleDirection(s,time),m.SUNSET_CAPTURE_VIEW.azimuthDeg,m.SUNSET_CAPTURE_VIEW.elevationDeg,aspect)};
scene.mars.shape=[sw,sh];
const key=io.IO_PLUME_KEY_FRAME;
scene.io={key,targets:io.IO_TARGETS,near:io.ioTidalState(0),far:io.ioTidalState(.5),orbit:Array.from({length:129},(_,i)=>io.ioTidalState(i/128)),particles:io.makeIoParticles().flatMap(p=>{const v=io.ioParticlePosition(p,key);return v?[{v,light:io.ioParticleLight(p,key)}]:[]}),ballistics:Array.from({length:5},(_,i)=>Array.from({length:49},(_,k)=>io.ioBallisticPosition(1.1,.10+i*.12,0,Math.min(2.45,k/48*2.45))))};
const ni=220; scene.io.mapN=ni;scene.io.thermal=[];
for(let v=0;v<ni;v++)for(let u=0;u<ni;u++)scene.io.thermal.push(io.ioThermalSignal(-.43+1.21*u/(ni-1),-.27+.93*v/(ni-1)));
scene.titan={points:t.TITAN_POINTS,rivers:t.TITAN_RIVERS,lake:t.TITAN_LAKE_OUTLINE,radar:t.titanRadarSamples(),time:t.TITAN_COMPARE_TIME,gridN:160,terrain:[]};
for(let v=0;v<160;v++)for(let u=0;u<160;u++){const x=u/159,y=v/159;const s=t.titanTerrainSurface(x,y);scene.titan.terrain.push([s.height,t.titanLakeAt(x,y)?1:0,t.titanRadarSignal(x,y),s.channelFactor]);}
scene.jupiter={probe:j.JUPITER_PROBE,tilt:j.JUPITER_TILT_DEG,meters:[0,180].map(p=>({field:j.jupiterProbe(p),moment:j.jupiterMoment(p),lines:[1.5,2,2.6,3.2].flatMap(x=>[-1,1].map(s=>j.jupiterFieldLine([x*s,0,0],p)))})),oval:j.jupiterOval(),spots:['A','B'].map(p=>j.jupiterFootprint(p))};
console.log(JSON.stringify(scene));
'''
MODEL=json.loads(subprocess.check_output(['node','--input-type=module','-e',NODE],cwd=ROOT))

def sky_plate():
    model=MODEL['mars']; im,d=card_base('관측 수업 · 화성','화성의 푸른 노을','태양 고도를 똑같이 두고, 태양 가까운 하늘과 먼 하늘의 색을 비교한다.','모형 기준 시각 · 동일 태양 고도 2.5° · 화면색 sRGB · 실제 관측사진 아님')
    for i,(planet,name) in enumerate([('mars','화성'),('earth','지구')]):
        x=48+i*566; y=162; panel(d,x,y,538,487)
        t(d,(x+20,y+17),name,27,INK,True)
        tag(d,x+340,y+16,'태양 고도 2.5°',CYAN,'#173247',17)
        px,py=x+10,y+65; ww,hh=518,280
        sw,sh=model['shape']; sky=Image.fromarray(np.array(model['skies'][planet],dtype=np.uint8).reshape(sh,sw,3))
        im.paste(sky.resize((ww,hh),Image.Resampling.BICUBIC),(px,py))
        sn=model['sun'][planet]; ux=px+sn['x']*ww; uy=py+sn['y']*hh
        d.ellipse((ux-7,uy-7,ux+7,uy+7),outline='#fff8df',width=2)
        t(d,(ux-26,uy-21),'태양',15,'#fff9df',True,anchor='mb',stroke=1)
        for slot,color,label,sx in [('near',CYAN,'태양 옆',x+22),('far',GOLD,'먼 하늘',x+270)]:
            info=model['slots'][slot]; p=info['position']; cx=px+p['x']*ww;cy=py+p['y']*hh
            d.ellipse((cx-8,cy-8,cx+8,cy+8),outline=color,width=3); line(d,[(cx,cy-10),(cx,cy-34)],color,2)
            t(d,(cx,cy-43),'3°' if slot=='near' else '22°',17,color,True,anchor='mb',stroke=2)
            sample=info['sample'][planet]; rgb=tuple(sample['srgb8']); rounded(d,(sx,y+366,sx+224,y+465),'#0b1a2a',LINE,radius=10)
            rounded(d,(sx+14,y+381,sx+66,y+433),rgb,'#60768b',radius=8)
            t(d,(sx+80,y+377),label,20,color,True); t(d,(sx+80,y+409),sample['colorName'],17,INK)
            t(d,(sx+14,y+442),'RGB '+ '/'.join(map(str,rgb)),16,MUTED)
    save(im,'mars-sunset')

def io_plume():
    m=MODEL['io']; im,d=card_base('관측 수업 · 이오','화산 기둥은 어떻게 퍼질까?','눈으로 보는 분출 모양과 열 신호를 순서대로 확인한다.','교육용 분출 모형 · 재생 6초 대표 장면 · 거리·궤적 표현 과장')
    panel(d,48,162,720,488,'가시광 분출 재현')
    panel(d,784,162,368,488,'분출을 관찰하는 순서')
    # Terrain shaded silhouette, modeled particle fan on a local projection.
    ground=560; cx=409; sx=232; sy=430
    def project(v): return (cx+(v[0]+.17*v[2])*sx,ground-v[1]*sy+v[2]*18)
    terr=[(65,570)]+[(65+10*i,ground-10+10*abs(math.sin(i*.13))+3*math.sin(i*.57)) for i in range(69)]+[(752,650),(65,650)]
    d.polygon(terr,fill='#4e342a');
    for h in range(5):
        points=[(65+i*10,583+h*11+4*math.sin(i*.25)+2*math.sin(i*.9+h)) for i in range(69)]; line(d,points,['#6b4530','#8c5736','#a06b43','#70503d','#8d6451'][h],2)
    # Soft plumes plus selected exact trajectories.
    glow=Image.new('RGBA',im.size); gd=ImageDraw.Draw(glow)
    for p in m['particles']:
        x,y=project(p['v']); r=2.5+4*p['light']; gd.ellipse((x-r,y-r,x+r,y+r),fill=(249,196,126,65+round(100*p['light'])))
    im.paste(glow.filter(ImageFilter.GaussianBlur(7)),(0,0),glow.filter(ImageFilter.GaussianBlur(7))); d=ImageDraw.Draw(im)
    for curve in m['ballistics']:
        for sign in [-1,1]:
            pts=[project([sign*v[0],v[1],v[2]]) for v in curve if v[1]>=0]
            line(d,pts,'#6a6d6e',1)
    for p in m['particles']:
        x,y=project(p['v']); dot(d,x,y,1.5+p['light'],tuple(round(v*(.5+.5*p['light'])) for v in (242,193,124)))
    dot(d,cx,ground,7,GOLD)
    arr(d,(111,520),(cx-10,ground-5),GOLD,2,9); t(d,(93,486),'분출구',20,GOLD,True,stroke=1)
    arr(d,(640,292),(cx+76,ground-285),CYAN,2,9); t(d,(644,253),'퍼지는 입자',19,CYAN,True,anchor='rt',stroke=1)
    for n,ttl,desc,y,col in [('1','기둥이 올라온다','좁은 분출구에서 위로 솟는 부분',230,CYAN),('2','입자가 넓게 퍼진다','중력의 영향을 받는 곡선 궤적',360,GOLD),('3','표면으로 되돌아간다','가시광 모양을 열 지도와 구분',490,CYAN)]:
        dot(d,820,y+20,17,col); t(d,(820,y+20),n,19,BG,True,anchor='mm')
        t(d,(851,y),ttl,23,INK,True); t(d,(851,y+43),desc,17,MUTED)
    save(im,'io-volcano')

def io_thermal():
    m=MODEL['io']; im,d=card_base('관측 수업 · 이오','뜨거운 지형과 차가운 지형 비교','같은 위치와 범례를 유지하고 화산 열점과 주변 대조 지형의 신호를 측정한다.','교육용 상대 열 신호(0–1) · 실제 섭씨 온도나 탐사선 열화상 자료 아님')
    n=m['mapN']; heat=np.array(m['thermal']).reshape(n,n); yy,xx=np.mgrid[:n,:n]; frac=(heat-.22)/(.78-.22)
    noise=.45*np.sin(xx*.067+yy*.025)+.25*np.cos(yy*.097-xx*.05)+.14*np.sin((xx+yy)*.32)
    soil=np.stack([124+38*noise+35*frac,89+31*noise+13*frac,53+22*noise-14*frac],axis=2)
    # Exact model heat interpreted using warm sequential palette, not temperature.
    colors=np.array([[24,28,66],[70,38,114],[173,56,100],[242,127,61],[255,230,147]])
    thermal=np.stack([np.interp(heat,np.linspace(0,1,5),colors[:,c]) for c in range(3)],axis=2)
    for i,(label,picture) in enumerate([('가시광 지형',soil),('열 신호 지도',thermal)]):
        x=48+566*i;y=162;panel(d,x,y,538,398,label); px,py=x+12,y+54; ww,hh=514,300
        im.paste(Image.fromarray(np.clip(picture,0,255).astype(np.uint8)).resize((ww,hh),Image.Resampling.BICUBIC),(px,py))
        for target in m['targets']:
            x1=px+(target['x']+.43)/1.21*ww; y1=py+(target['z']+.27)/.93*hh
            c=GOLD if target['id']=='hotspot' else CYAN
            d.ellipse((x1-9,y1-9,x1+9,y1+9),outline=c,width=3); dot(d,x1,y1,2,c)
            # Offset labels away from target geometry.
            q=(x1-35,y1-55 if target['id']=='hotspot' else y1+52)
            line(d,[(x1,y1),q],c,2)
            t(d,(q[0]-6,q[1]),'열점' if target['id']=='hotspot' else '대조',19,c,True,anchor='rm',stroke=2)
    panel(d,48,576,1104,75)
    t(d,(72,596),'상대 신호',20,INK,True)
    ox=220;oy=598;barw=470
    for i in range(barw):
        value=i/(barw-1); col=tuple(round(np.interp(value,np.linspace(0,1,5),colors[:,c])) for c in range(3)); line(d,[(ox+i,oy),(ox+i,oy+14)],col,1)
    t(d,(ox,oy+20),'0',16,MUTED); t(d,(ox+barw,oy+20),'1',16,MUTED,anchor='rt')
    for target in m['targets']:
        bx=ox+barw*target['signal']; line(d,[(bx,oy-7),(bx,oy+18)],INK,2)
    t(d,(725,593),'대조 '+f"{m['targets'][1]['signal']:.2f}",20,CYAN,True)
    t(d,(918,593),'열점 '+f"{m['targets'][0]['signal']:.2f}",20,GOLD,True)
    t(d,(725,622),'같은 조건의 상대값을 기록한다.',16,MUTED)
    save(im,'io-thermal')

def io_tide():
    m=MODEL['io']; im,d=card_base('관측 수업 · 이오','중력 차이가 작은 위성을 변형시킨다','목성에 가까워질 때와 멀어질 때의 상대적 조석 작용을 비교한다.','교육용 궤도·변형 과장 모형 · 실제 이심률 0.004를 거리·상대 조석 계산에 사용')
    panel(d,48,162,720,489,'목성과 이오의 궤도')
    panel(d,784,162,368,489,'상대 조석 비교')
    cx,cy=425,407; ox=240;oy=174
    points=[(cx+q['orbitX']*ox,cy-q['orbitY']*oy) for q in m['orbit']]; line(d,points,'#456070',3)
    disc(im,cx,cy,96,'jupiter.webp');d=ImageDraw.Draw(im); t(d,(cx,cy+119),'목성',22,INK,True,anchor='mt')
    for key,label,color in [('near','가까운 위치',GOLD),('far','먼 위치',CYAN)]:
        q=m[key]; x=cx+q['orbitX']*ox;y=cy-q['orbitY']*oy
        # Draw cross-section with enhanced radius ratios from the model.
        r=39; a=r*q['elongation']; b=r*q['transverseScale']; d.ellipse((x-a,y-b,x+a,y+b),fill='#d6a75e',outline=color,width=3)
        d.ellipse((x-r,y-r,x+r,y+r),outline='#8b7457',width=1)
        sign=1 if x>cx else -1; arr(d,(x+sign*6,y),(x+sign*74,y),color,3,11); arr(d,(x-sign*6,y),(x-sign*74,y),color,3,11)
        t(d,(x,y-65),label,20,color,True,anchor='mb');t(d,(x,y+62),'이오',18,INK,anchor='mt')
    for i,(key,label,color) in enumerate([('near','가까운 위치',GOLD),('far','먼 위치',CYAN)]):
        q=m[key]; y=245+i*166
        t(d,(811,y),label,22,color,True)
        t(d,(811,y+42),f"{q['distanceKm']:,.1f} km",25,INK,True)
        t(d,(811,y+84),f"상대 조석 {q['relativeTide']:.4f}",20,MUTED)
        line(d,[(811,y+122),(1130,y+122)],LINE,1)
    t(d,(811,575),'반복 변형에 따른 내부 마찰은',18,INK);t(d,(811,605),'이오의 내부 열을 공급한다.',18,CYAN,True)
    save(im,'io-tide')

def titan_background(m, radar=False):
    n=m['gridN']; a=np.array(m['terrain']).reshape(n,n,4); h=a[:,:,0]; lake=a[:,:,1]>0.5; sig=a[:,:,2]; channel=a[:,:,3]
    dhdv,dhdu=np.gradient(h); shade=np.clip(.8-.35*dhdu-.35*dhdv,.46,1.16)
    if radar:
        v=np.clip(15+221*sig,0,255); rgb=np.stack([v,v,v],axis=2)
    else:
        z=np.clip(h/14,0,1); lo=np.array([86,52,34]); hi=np.array([221,160,86]); rgb=(lo[None,None,:]*(1-z[...,None])+hi[None,None,:]*z[...,None])*shade[...,None]
        rgb=rgb*(1-.8*channel[...,None])+np.array([48,116,119])[None,None,:]*(.8*channel[...,None]); rgb[lake]=[32,77,95]
    return Image.fromarray(np.clip(rgb,0,255).astype(np.uint8))

def titan_rain():
    m=MODEL['titan']; im,d=card_base('관측 수업 · 타이탄','메테인 비가 남긴 유역','낮은 곳으로 모이는 유체의 경로를 따라가며 상류에서 호수까지 기록한다.','교육용 타이탄 유역 모형 · 구조와 흐름 개념도 · 실제 지점 위치·거리 재현 아님')
    panel(d,48,162,692,487,'광학 유역 보기'); panel(d,756,162,396,487,'타이탄의 메테인 순환')
    x,y,w,h=62,216,664,414
    im.paste(titan_background(m).resize((w,h),Image.Resampling.BICUBIC),(x,y));d=ImageDraw.Draw(im)
    def p(uv):return (x+uv['u']*w,y+uv['v']*h)
    # Game's fixed river centerlines and lake shape.
    for river in m['rivers']:
        pts=[p(q) for q in river['points']];line(d,pts,'#153c51',10);line(d,pts,CYAN,4)
        n=len(pts); arr(d,pts[max(0,n//2-3)],pts[n//2+2],INK,2,9)
    offsets={'headWest':(11,-19),'headEast':(-18,-19),'junction':(-17,-11),'mouth':(-6,-13),'lake':(16,19)}
    for id in ['headWest','headEast','junction','mouth','lake']:
        pt=m['points'][id]; px,py=p(pt); c=GOLD if id=='lake' else CYAN
        d.ellipse((px-7,py-7,px+7,py+7),fill=BG,outline=c,width=3)
        dx,dy=offsets[id]; t(d,(px+dx,py+dy),pt['name'],17,INK,True,anchor='lt' if dx>=0 else 'rt',stroke=2)
    # Clean cycle pictograms with no physical-rate assertions.
    x0=796; yy=232
    d.ellipse((x0+12,yy+6,x0+87,yy+46),outline=MUTED,width=2)
    d.ellipse((x0+39,yy-9,x0+101,yy+42),fill='#a88061',outline='#d3ac79',width=2)
    d.ellipse((x0+1,yy+17,x0+118,yy+49),fill='#a88061')
    arr(d,(x0+59,yy+124),(x0+59,yy+59),GOLD,3,10)
    arr(d,(x0+90,yy+61),(x0+90,yy+129),CYAN,3,10)
    for j in range(3):line(d,[(x0+7+j*23,yy+62),(x0+j*23,yy+82)],CYAN,2)
    d.arc((x0-5,yy+122,x0+129,yy+154),0,180,fill=CYAN,width=4)
    t(d,(940,yy+6),'응결 · 구름',21,INK,True);t(d,(940,yy+42),'메테인 비',19,MUTED)
    t(d,(940,yy+102),'하천 · 호수',21,INK,True);t(d,(940,yy+138),'낮은 곳으로 흐름',18,MUTED)
    line(d,[(780,427),(1131,427)],LINE,1)
    for i,(step,txt,col) in enumerate([('1','서쪽 또는 동쪽 상류에서 시작',CYAN),('2','합류점에서 하구로',CYAN),('3','하구에서 호수 안쪽까지',GOLD)]):
        ypos=452+i*57; dot(d,799,ypos+11,13,col);t(d,(799,ypos+11),step,15,BG,True,anchor='mm');t(d,(821,ypos),txt,18,INK)
    save(im,'titan-rain')

def titan_radar():
    m=MODEL['titan']; im,d=card_base('관측 수업 · 타이탄','광학과 레이더로 같은 위치를 살펴보기','평탄한 호수와 거친 고지의 반사 신호를 비교한 뒤 분광 자료를 함께 확인한다.','교육용 상대 반사 신호(0–1) · 실제 Cassini 레이더 영상이나 물질 직접 측정 아님')
    for i,(radar,title) in enumerate([(False,'광학 유역'),(True,'레이더 유역')]):
        x=48+i*566;y=162; panel(d,x,y,538,398,title)
        px,py=x+12,y+56;ww,hh=514,326
        im.paste(titan_background(m,radar).resize((ww,hh),Image.Resampling.BICUBIC),(px,py));d=ImageDraw.Draw(im)
        for k,label,c in [('lake','호수',CYAN),('upland','고지',GOLD)]:
            pt=m['points'][k];cx=px+ww*pt['u'];cy=py+hh*pt['v'];d.ellipse((cx-9,cy-9,cx+9,cy+9),outline=c,width=3); q=(cx-38,cy+20 if k=='lake' else cy-37)
            line(d,[(cx,cy),q],c,2); t(d,(q[0]-5,q[1]),label,20,c,True,anchor='rm',stroke=2)
    panel(d,48,576,1104,76)
    for i,(id,label,color) in enumerate([('lake','호수 안쪽',CYAN),('upland','거친 고지',GOLD)]):
        x=68+i*555;v=m['radar'][id]
        t(d,(x,588),label,18,color,True);t(d,(x+473,588),f'{v:.3f}',20,INK,True,anchor='rt')
        rounded(d,(x,623,x+470,638),'#233d52',None,radius=7);rounded(d,(x,623,x+470*v,638),color,None,radius=7)
    save(im,'titan-radar')

def jupiter_rotation():
    m=MODEL['jupiter'];im,d=card_base('관측 수업 · 목성','자전하면 자기장 방향도 달라진다','탐사선은 중심에서 목성 반지름 두 배인 같은 위치에 두고, 바늘의 전후 방향을 비교한다.','기울어진 쌍극자 교육용 모형 · 자기장 상대 세기는 단위 없음 · 선과 구체 크기는 개념적 표현')
    for i,(phase,entry) in enumerate(zip([0,180],m['meters'])):
        x=48+i*566;y=162;panel(d,x,y,538,414)
        t(d,(x+20,y+15),f'자전 위상 {phase}°',23,INK,True)
        cx,cy=x+222,y+224;r=61
        def proj(p):return (cx+p[0]*r,cy-p[1]*r)
        for field in entry['lines']:
            line(d,[proj(p) for p in field],'#315a75',2)
        disc(im,cx,cy,r,'jupiter.webp');d=ImageDraw.Draw(im)
        line(d,[(cx,cy-118),(cx,cy+118)],MUTED,2)
        vx,vy,_=entry['moment'];arr(d,(cx-vx*110,cy+vy*110),(cx+vx*110,cy-vy*110),GOLD,3,11)
        tx,ty=proj(m['probe']); dot(d,tx,ty,6,INK)
        u,v,_=entry['field']['direction'];arr(d,(tx,ty),(tx+u*90,ty-v*90),CYAN,5,16)
        line(d,[(cx,cy+4),(tx,ty+4)],'#698ba1',1)
        t(d,(cx+r*1.5,cy-24),'2R',19,INK,True,anchor='mb',stroke=2)
        t(d,(tx+17,ty-30),'탐사선',18,CYAN,True,stroke=2)
        t(d,(x+20,y+366),'상대 세기 '+f"{entry['field']['magnitude']:.6f}",21,CYAN,True)
        t(d,(x+515,y+366),f"기울기 {m['tilt']}°",19,GOLD,anchor='rt')
    panel(d,48,590,1104,62)
    t(d,(75,603),'바늘 방향 변화',23,INK,True); t(d,(309,598),f"{m['meters'][1]['field']['angleFromStartDeg']:.2f}°",31,CYAN,True)
    t(d,(678,607),'회색: 자전축',19,MUTED);t(d,(892,607),'금빛: 자기축',19,GOLD,True)
    save(im,'jupiter-rotation')

def footprint():
    m=MODEL['jupiter'];im,d=card_base('관측 수업 · 목성','이오가 남긴 북극의 작은 빛점','큰 오로라 띠와 작은 발자국을 구분하고, 이오 위치 A와 B의 장면에서 변화를 비교한다.','교육용 고정 북극 지도 · 쌍극자 모형 좌표 · 실제 허블 관측사진과 구분')
    for i,spot in enumerate(m['spots']):
        x=48+i*566;y=162;panel(d,x,y,538,488)
        t(d,(x+20,y+15),f"이오 위치 {spot['phaseId']} · {spot['ioLongitudeDeg']}°",24,INK,True)
        cx,cy=x+269,y+254;r=180
        d.ellipse((cx-r,cy-r,cx+r,cy+r),fill='#0b182e',outline='#42617b',width=2)
        for f in [.25,.5,.75]:d.ellipse((cx-r*f,cy-r*f,cx+r*f,cy+r*f),outline='#2b4259',width=1)
        for deg in range(0,360,45):
            a=math.radians(deg);line(d,[(cx,cy),(cx+r*math.cos(a),cy-r*math.sin(a))],'#263c55',1)
        for deg,lab in [(0,'0°'),(90,'90°'),(180,'180°'),(270,'270°')]:
            a=math.radians(deg);rr=r+21;t(d,(cx+rr*math.cos(a),cy-rr*math.sin(a)),lab,15,MUTED,anchor='mm')
        def proj(q):return (cx+r*q[0],cy-r*q[1])
        # Same oval model in both panels. Soft glow and precise centerline.
        layer=Image.new('RGBA',im.size); ld=ImageDraw.Draw(layer); ld.line([proj(q) for q in m['oval']],fill=(94,178,255,215),width=17,joint='curve')
        sx,sy=proj(spot['uv']);dot(ld,sx,sy,10,(126,210,255,240));halo=layer.filter(ImageFilter.GaussianBlur(8));im.paste(halo,(0,0),halo);d=ImageDraw.Draw(im)
        line(d,[proj(q) for q in m['oval']],'#82b7ed',4)
        dot(d,sx,sy,6,'#bcefff');dot(d,sx,sy,3,INK)
        t(d,(x+18,y+455),'같은 북극 지도 · 동일 경도 기준',17,MUTED)
    save(im,'jupiter-footprints')

for generator in (sky_plate,io_plume,io_thermal,io_tide,titan_rain,titan_radar,jupiter_rotation,footprint):
    generator()
print('Generated eight lesson plates in', OUT.relative_to(ROOT))
