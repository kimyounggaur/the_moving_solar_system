#!/usr/bin/env python3
"""Original educational diagrams for the native solar-system experience.
Run from any directory with Python 3, Pillow, NumPy and Noto Sans CJK KR.
All diagrams are schematic; planet material samples use the game's textures.
"""
from pathlib import Path
import math
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public/rulebook"
TEXTURES = ROOT / "public/assets/system/tex"
OUT.mkdir(parents=True, exist_ok=True)
W, H = 1200, 720
BG = (11, 23, 37)
WHITE = "#e8f2ff"
MUTED = "#9fb8d1"
CYAN = "#72dbed"
GOLD = "#f3c26b"
VIOLET = "#ba9df2"
RED = "#f6a38e"
LINE = "#344d65"
FONT = Path("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc")
BOLD = FONT.with_name("NotoSansCJK-Bold.ttc")
CACHE = {}


def font(size=24, bold=False):
    key = (size, bold)
    if key not in CACHE:
        CACHE[key] = ImageFont.truetype(str(BOLD if bold else FONT), size=size, index=1)
    return CACHE[key]


def txt(d, at, s, size=25, color=WHITE, bold=False, anchor=None):
    d.text(at, s, font=font(size, bold), fill=color, anchor=anchor, spacing=6)


def plate(title, subtitle, note="교육용 개념도 · 크기·거리·시간은 학습용으로 조정"):
    yy, xx = np.mgrid[:H, :W]
    halo = np.exp(-((xx-620)/670)**2 - ((yy-340)/310)**2)
    bg = np.array(BG)[None, None, :] + halo[:,:,None]*np.array([3, 10, 16])
    im = Image.fromarray(bg.astype(np.uint8), "RGB").convert("RGBA")
    d = ImageDraw.Draw(im)
    rng = random.Random(42)
    for _ in range(115):
        x, y = rng.randint(30, W-30), rng.randint(132, 651)
        c = rng.choice(["#233c52", "#2c4358", "#29435b"])
        d.ellipse((x,y,x+1,y+1),fill=c)
    txt(d, (48,26), title, 38, WHITE, True)
    txt(d, (50,83), subtitle, 22, MUTED)
    d.line((48,124,1152,124), fill=LINE, width=1)
    d.line((48,658,1152,658), fill=LINE, width=1)
    txt(d, (50,677), note, 17, MUTED)
    txt(d, (1150,677), "움직이는 태양계", 17, MUTED, anchor="ra")
    return im


def save(im, name):
    im.convert("RGB").save(OUT/(name+".webp"), "WEBP", quality=89, method=6)


def overlay(im):
    return Image.new("RGBA", im.size, (0,0,0,0))


def glow_stroke(im, points, rgba, width=3, glow=7):
    layer=overlay(im)
    d=ImageDraw.Draw(layer)
    d.line(points, fill=rgba, width=width*3, joint="curve")
    im.alpha_composite(layer.filter(ImageFilter.GaussianBlur(glow)))
    ImageDraw.Draw(im).line(points, fill=rgba, width=width, joint="curve")


def box(d, coords, fill="#132739", outline=LINE, radius=18):
    d.rounded_rectangle(coords, radius=radius, fill=fill, outline=outline, width=1)


def arrow(d, start, end, color=CYAN, width=3, head=11):
    d.line((*start,*end), fill=color, width=width)
    a = math.atan2(end[1]-start[1],end[0]-start[0])
    p = (end[0]-head*math.cos(a-.48),end[1]-head*math.sin(a-.48))
    q = (end[0]-head*math.cos(a+.48),end[1]-head*math.sin(a+.48))
    d.polygon([end,p,q],fill=color)


def dotted(d, points, color=MUTED, width=2, step=8):
    for k in range(0, len(points)-1, step):
        d.line(points[k:k+step//2+1], fill=color, width=width)


def ellipse_pts(cx,cy,rx,ry,a=0,b=math.tau,n=220,tilt=0):
    out=[]
    for t in np.linspace(a,b,n):
        x=rx*math.cos(t); y=ry*math.sin(t)
        out.append((cx+x*math.cos(tilt)-y*math.sin(tilt),cy+x*math.sin(tilt)+y*math.cos(tilt)))
    return out


def bezier(p0,p1,p2,p3,n=120):
    return [tuple((1-t)**3*np.array(p0)+3*t*(1-t)**2*np.array(p1)+3*t*t*(1-t)*np.array(p2)+t**3*np.array(p3)) for t in np.linspace(0,1,n)]


def orb(im, cx,cy,r,texture, lon=0, lat=0, emissive=False, atmosphere=None):
    """Project an equirectangular material onto a shaded sphere."""
    tex=np.asarray(Image.open(TEXTURES/(texture+".webp")).convert("RGB"))
    size=2*r+2
    yy,xx=np.mgrid[:size,:size]
    x=(xx-r-.5)/r; y=(r+.5-yy)/r
    rr=x*x+y*y
    z=np.sqrt(np.maximum(0,1-rr))
    lat0=math.radians(lat)
    # Orient north up and sample at the sphere's single chosen longitude.
    yn=y*np.cos(lat0)+z*np.sin(lat0)
    zn=-y*np.sin(lat0)+z*np.cos(lat0)
    lons=np.arctan2(x,zn)+math.radians(lon)
    lats=np.arcsin(np.clip(yn,-1,1))
    u=((lons/(2*math.pi)+.5)%1*tex.shape[1]).astype(int)
    v=np.clip(((.5-lats/math.pi)*(tex.shape[0]-1)).astype(int),0,tex.shape[0]-1)
    rgb=tex[v,u].astype(float)
    light=np.clip(-.50*x+.35*y+.79*z,0,1)
    light=0.36+0.64*light
    if emissive: light=.75+.25*z
    rgb*=light[:,:,None]
    if atmosphere is not None:
        c=np.array(atmosphere)
        rim=np.exp(-z*z*8)*.37
        rgb=rgb*(1-rim[:,:,None])+c*rim[:,:,None]
    data=np.zeros((size,size,4),np.uint8);data[:,:,:3]=np.uint8(np.clip(rgb,0,255))
    data[:,:,3]=np.uint8(np.clip((1-np.sqrt(rr))*r+.5,0,1)*255)
    im.alpha_composite(Image.fromarray(data,"RGBA"),(cx-r-1,cy-r-1))


def callout(d, origin, elbow, label, at, color=CYAN, detail=None, align=None):
    d.line([origin,elbow,at], fill=color,width=2,joint="curve")
    d.ellipse((origin[0]-4,origin[1]-4,origin[0]+4,origin[1]+4),fill=color)
    dx=0; yp=-34
    if align=="right":
        anchor="ra";dx=-5
    else:
        anchor=None;dx=6
    txt(d,(at[0]+dx,at[1]+yp),label,23,color,True,anchor)
    if detail: txt(d,(at[0]+dx,at[1]+3),detail,18,MUTED,False,anchor)


def dot(d, p, r, color):
    d.ellipse((p[0]-r,p[1]-r,p[0]+r,p[1]+r), fill=color)


def sun_activity():
    im=plate("태양 관측 · 활동을 구별하기","표면에서 시작해 코로나, 홍염, 두 활동 시범을 살펴보세요.")
    d=ImageDraw.Draw(im)
    cx,cy,r=348,390,185
    rng=random.Random(6)
    layer=overlay(im);ld=ImageDraw.Draw(layer)
    for k in range(44):
        a=rng.uniform(0,math.tau)
        rr=rng.uniform(200,240)
        p=(cx+180*math.cos(a),cy+180*math.sin(a))
        q=(cx+rr*math.cos(a),cy+rr*math.sin(a))
        ld.line([p,q], fill=(247,126,48,64),width=rng.randint(8,20))
    ld.ellipse((cx-r-12,cy-r-12,cx+r+12,cy+r+12),outline=(255,174,81,170),width=25)
    im.alpha_composite(layer.filter(ImageFilter.GaussianBlur(17)))
    orb(im,cx,cy,r,"sun",lon=75,emissive=True)
    # Graphic prominences are anchored at the visual photosphere's limb.
    for i in range(3):
        p=bezier((470,250),(540+i*11,156-i*8),(649+i*9,256),(523,339))
        glow_stroke(im,p,(255,152,63,210),4)
    d=ImageDraw.Draw(im)
    d.ellipse((267,345,292,365),fill="#5d261b")
    d.ellipse((278,352,290,362),fill="#29171e")
    callout(d,(280,355),(175,317),"흑점",(72,317),GOLD,"주변보다 어두운 영역")
    callout(d,(506,230),(532,201),"홍염",(551,201),GOLD,"자기장 지탱 구조")
    callout(d,(193,493),(152,544),"코로나",(55,544),GOLD,"태양의 바깥 대기")
    box(d,(721,202,1128,380))
    txt(d,(746,220),"플레어 시범",25,WHITE,True)
    txt(d,(746,258),"빛·복사가 급격히 증가",20,MUTED)
    x,y=930,331
    for a in np.linspace(0,math.tau,12,endpoint=False):
        arrow(d,(x,y),(x+43*math.cos(a),y+33*math.sin(a)),GOLD,3,8)
    box(d,(721,404,1128,602))
    txt(d,(746,422),"질량 방출 시범",25,WHITE,True)
    txt(d,(746,461),"플라즈마·자기장이 방출",20,MUTED)
    for s in [45,68,92]:
        pts=ellipse_pts(773,553,s,30+(s-45)/2,-1.2,1.2,n=65)
        d.line(pts,fill=RED,width=4)
    arrow(d,(882,551),(1079,551),RED,4,13)
    save(im,"solar-activity")


def solar_wind():
    im=plate("태양풍과 파커 나선","태양풍 스캔의 화살표와 전체 보기의 자기장 나선은 서로 다른 표시입니다.")
    d=ImageDraw.Draw(im)
    cx,cy=392,391
    for r in [105,176,250]:
        d.ellipse((cx-r,cy-r,cx+r,cy+r),outline=LINE,width=1)
    for offset in [0,math.pi]:
        pts=[]
        for t in np.linspace(0,1,200):
            r=64+t*195; a=offset+3.25*t
            pts.append((cx+r*math.cos(a),cy+r*math.sin(a)))
        glow_stroke(im,pts,(185,157,242,255),4,6)
    d=ImageDraw.Draw(im)
    for a in np.linspace(0,math.tau,14,endpoint=False):
        for r in (125,202):
            arrow(d,(cx+r*math.cos(a),cy+r*math.sin(a)),(cx+(r+27)*math.cos(a),cy+(r+27)*math.sin(a)),CYAN,3,10)
    orb(im,cx,cy,63,"sun",emissive=True)
    d=ImageDraw.Draw(im)
    box(d,(735,208,1134,365)); arrow(d,(765,264),(843,264),CYAN,4,14)
    txt(d,(867,243),"입자의 흐름",25,CYAN,True)
    txt(d,(765,302),"태양에서 바깥으로 향하는 평균 흐름",19,MUTED)
    box(d,(735,395,1134,552))
    d.line(bezier((765,452),(783,400),(823,466),(844,437)),fill=VIOLET,width=4)
    txt(d,(867,430),"자기장 나선",25,VIOLET,True)
    txt(d,(765,487),"태양 자전에 따라 휘어지는 모형",19,MUTED)
    save(im,"solar-wind")


def earth_mag():
    im=plate("지구 자기권 · 태양 쪽과 뒤쪽","태양풍이 닿는 쪽은 눌리고, 반대쪽에는 긴 자기 꼬리가 발달합니다.")
    d=ImageDraw.Draw(im)
    orb(im,128,387,74,"sun",emissive=True)
    d=ImageDraw.Draw(im)
    txt(d,(128,487),"태양 쪽",23,GOLD,True,"ma")
    # Simplified dayside boundary and open tail.
    upper=bezier((350,386),(338,251),(493,220),(650,269))+bezier((650,269),(830,312),(966,315),(1128,307))
    lower=bezier((350,386),(338,521),(493,552),(650,503))+bezier((650,503),(830,460),(966,457),(1128,465))
    lay=overlay(im);ld=ImageDraw.Draw(lay)
    ld.polygon(upper+list(reversed(lower)),fill=(71,163,184,32));im.alpha_composite(lay)
    glow_stroke(im,upper,(114,219,237,255),4);glow_stroke(im,lower,(114,219,237,255),4)
    d=ImageDraw.Draw(im)
    for j in range(5):
        yy=285+j*51
        if j in (0,4):
            arrow(d,(220,yy),(336,yy),GOLD,3,12)
        else:
            y=yy
            pts=bezier((220,y),(304,y),(313,155 if j<2 else 615),(499,198 if j<2 else 566))
            d.line(pts,fill=GOLD,width=2);arrow(d,pts[-7],pts[-1],GOLD,2,9)
    # Two families of simplified dipole field lines from pole to pole.
    for extent in [105,141]:
        for direction in (-1,1):
            x=480+extent*direction
            pts=bezier((480,327),(x,252),(x,520),(480,445))
            d.line(pts,fill=VIOLET,width=2)
    orb(im,480,386,59,"earth_day",lon=52,lat=15,atmosphere=(116,194,248))
    d=ImageDraw.Draw(im)
    callout(d,(353,386),(314,538),"눌린 경계",(234,570),CYAN)
    callout(d,(959,308),(907,207),"자기 꼬리",(790,207),CYAN,"태양 반대 방향")
    txt(d,(480,462),"지구",23,WHITE,True,"ma")
    txt(d,(944,499),"태양풍",23,GOLD,True)
    arrow(d,(945,542),(1094,542),GOLD,4,13)
    save(im,"earth-magnetosphere")


def ring_bands(im,cx,cy,r,tilt=.23):
    d=ImageDraw.Draw(im)
    for rd, col in [(1.24,"#806f61"),(1.32,"#a3937a"),(1.54,"#c2af90"),(1.65,"#8e8170"),(1.79,"#d4c3a4"),(1.85,"#b39b7f"),(2.03,"#86775f"),(2.15,"#c4b39b"),(2.27,"#a89a87")]:
        d.line(ellipse_pts(cx,cy,r*rd,r*rd*.34,math.pi,math.tau,tilt=tilt),fill=col,width=8)
    orb(im,cx,cy,r,"saturn",lon=18,lat=9,atmosphere=(189,173,138))
    d=ImageDraw.Draw(im)
    for rd,col in [(1.24,"#806f61"),(1.32,"#a3937a"),(1.54,"#c2af90"),(1.65,"#8e8170"),(1.79,"#d4c3a4"),(1.85,"#b39b7f"),(2.03,"#86775f"),(2.15,"#c4b39b"),(2.27,"#a89a87")]:
        d.line(ellipse_pts(cx,cy,r*rd,r*rd*.34,0,math.pi,tilt=tilt),fill=col,width=8)


def saturn_rings():
    im=plate("토성 고리 · 큰 띠에서 작은 입자까지","주 고리의 층과 간격을 관찰한 뒤 ‘고리 입자 확대’로 가까이 보세요.")
    ring_bands(im,331,350,119,-.16)
    d=ImageDraw.Draw(im)
    callout(d,(460,437),(525,516),"여러 겹의 고리",(391,560),GOLD)
    box(d,(697,169,1135,620)); txt(d,(726,189),"고리 입자 확대",26,WHITE,True)
    rng=random.Random(321)
    for j in range(67):
        x=rng.randint(728,1101);y=rng.randint(280,517);r=rng.randint(2,10)
        c=rng.choice(["#718c9f","#abc4d2","#d6e3e7","#b7a997","#746761"])
        d.ellipse((x-r,y-r,x+r,y+r),fill=c)
        if r>6:d.ellipse((x-r+2,y-r+1,x-r+7,y-r+5),fill="#ecf5fc")
    for x,y,r,c in [(767,455,26,"#dcecf5"),(995,328,33,"#9e9b96"),(1046,482,15,"#abbfce")]:
        pts=[(x+r*math.cos(a)*rng.uniform(.75,1.17),y+r*math.sin(a)*rng.uniform(.8,1.13)) for a in np.linspace(0,math.tau,10,endpoint=False)]
        d.polygon(pts,fill=c)
        d.line(pts[:4],fill="#f1faff",width=3)
    txt(d,(724,554),"물얼음이 주성분 · 암석·먼지도 섞여 있음",19,MUTED)
    arrow(d,(591,352),(682,352),CYAN,4,12)
    save(im,"saturn-rings")


def neptune_arcs():
    im=plate("해왕성 고리 · 애덤스 고리의 호","고리의 희미한 띠와 물질이 모인 일부 밝은 구간을 비교합니다.")
    d=ImageDraw.Draw(im);cx,cy=408,389
    for rx,col,w in [(125,"#718096",3),(173,"#8492a3",4),(194,"#506b85",5),(217,"#748399",3),(260,"#829cb6",4)]:
        d.line(ellipse_pts(cx,cy,rx,rx*.54,tilt=-.14),fill=col,width=w)
    orb(im,cx,cy,86,"neptune",lat=16,atmosphere=(109,173,232))
    for a,b in [(4.0,4.18),(4.30,4.45),(4.52,4.7),(4.78,4.91)]:
        glow_stroke(im,ellipse_pts(cx,cy,260,260*.54,a,b,tilt=-.14,n=25),(114,219,237,255),7,8)
    d=ImageDraw.Draw(im)
    callout(d,(417,243),(534,198),"짧고 밝은 호",(566,198),CYAN,"가시성을 높인 표현")
    box(d,(744,260,1136,544)); txt(d,(774,281),"바깥쪽 애덤스 고리",27,WHITE,True)
    d.line(ellipse_pts(946,444,167,79,math.pi*1.1,math.pi*1.9,n=90),fill="#637990",width=6)
    for a,b in [(3.8,3.94),(4.05,4.16),(4.34,4.53),(4.64,4.8)]:
        d.line(ellipse_pts(946,444,167,79,a,b,n=20),fill=CYAN,width=10)
    txt(d,(774,486),"고리 폭·밝기는 관측을 위해 조정",19,MUTED)
    txt(d,(93,563),"안쪽의 희미한 고리",22,MUTED,True)
    save(im,"neptune-arcs")


def pluto_charon():
    im=plate("명왕성과 카론 · 공통 중심","두 천체가 서로 끌어당기며 질량중심을 기준으로 공전합니다.")
    d=ImageDraw.Draw(im);cx,cy=310,390
    p=(224,390); c=(1016,390)
    # The ratio of distances to the common centre follows the model mass ratio.
    # Diameters are adjusted, retaining the centre lying outside both bodies.
    d.line((94,cy,1110,cy),fill=LINE,width=2)
    d.line(ellipse_pts(cx,cy,86,86*.63),fill="#57718b",width=2)
    # Only the near-right segment of the larger orbit fits in this view.
    d.line(ellipse_pts(cx,cy,706,706*.43,-.84,.84,n=100),fill="#57718b",width=2)
    orb(im,*p,70,"pluto",lon=15,lat=12)
    orb(im,*c,36,"charon",lon=55,lat=-10)
    d=ImageDraw.Draw(im)
    dot(d,(cx,cy),7,CYAN)
    d.line([(cx,cy+9),(cx,507),(481,507)],fill=CYAN,width=2)
    txt(d,(495,491),"공통 질량중심",25,CYAN,True)
    txt(d,(495,529),"두 천체 사이, 명왕성에 가까운 위치",19,MUTED)
    txt(d,(224,480),"명왕성",25,WHITE,True,"ma")
    txt(d,(1016,454),"카론",25,WHITE,True,"ma")
    txt(d,(70,180),"공전의 기준점이 명왕성 표면 바깥에 있습니다.",24,WHITE,True)
    txt(d,(70,215),"거리와 천체 크기는 구조가 보이도록 조정했습니다.",20,MUTED)
    pts=ellipse_pts(cx,cy,86,86*.63,3.55,5.3,n=50)
    d.line(pts,fill=GOLD,width=3);arrow(d,pts[-5],pts[-1],GOLD,3,11)
    pts=ellipse_pts(cx,cy,706,706*.43,-.83,-.19,n=42)
    d.line(pts,fill=GOLD,width=4);arrow(d,pts[-5],pts[-1],GOLD,4,13)
    save(im,"pluto-charon")


def comet_tails():
    im=plate("혜성의 두 꼬리 · 태양 방향이 기준","핵이 이동하는 방향과 태양 반대쪽을 향하는 이온 꼬리를 비교하세요.")
    d=ImageDraw.Draw(im);sun=(318,386)
    orbit=ellipse_pts(596,386,314,146,0,math.tau,n=220)
    d.line(orbit,fill=LINE,width=2)
    orb(im,*sun,43,"sun",emissive=True)
    rng=random.Random(19)
    # Two locations of the same illustrative orbit, not a real ephemeris.
    for theta in [2.65,3.63]:
        cx=596+314*math.cos(theta);cy=386+146*math.sin(theta)
        sx,sy=cx-sun[0],cy-sun[1];mag=math.hypot(sx,sy)
        vx,vy=sx/mag,sy/mag
        # tangent to the ellipse.
        tx,ty=-314*math.sin(theta),146*math.cos(theta);tm=math.hypot(tx,ty);tx/=tm;ty/=tm
        lay=overlay(im);ld=ImageDraw.Draw(lay)
        ld.ellipse((cx-26,cy-26,cx+26,cy+26),fill=(190,219,242,117))
        for j in range(90):
            t=rng.random(); s=t*155; width=7+27*t
            u=rng.gauss(0,width*.45)
            # Dust tail bends opposite previous orbital motion.
            x=cx+vx*s-tx*(t*t*88)-vy*u
            y=cy+vy*s-ty*(t*t*88)+vx*u
            ld.ellipse((x-2,y-2,x+2,y+2),fill=(243,211,159,int(100*(1-.65*t))))
        im.alpha_composite(lay.filter(ImageFilter.GaussianBlur(5)))
        d=ImageDraw.Draw(im);im.alpha_composite(lay)
        d=ImageDraw.Draw(im)
        p=(cx+vx*157,cy+vy*157)
        glow_stroke(im,[(cx,cy),p],(114,219,237,255),7,6)
        d=ImageDraw.Draw(im); arrow(d,(cx+vx*100,cy+vy*100),p,CYAN,3,12)
        dot(d,(cx,cy),12,"#e2c6ac")
        arrow(d,(cx+tx*14,cy+ty*14),(cx+tx*68,cy+ty*68),WHITE,3,12)
    d=ImageDraw.Draw(im)
    txt(d,(234,384),"태양",23,GOLD,True,"ma")
    box(d,(814,185,1137,435))
    txt(d,(836,207),"이온 꼬리",25,CYAN,True)
    d.line((837,249,926,249),fill=CYAN,width=5)
    txt(d,(837,271),"대체로 태양 반대쪽",20,MUTED)
    txt(d,(836,322),"먼지 꼬리",25,GOLD,True)
    d.line(bezier((837,374),(867,373),(891,396),(930,394)),fill=GOLD,width=4)
    txt(d,(837,399),"과거 궤도 운동의 영향",19,MUTED)
    txt(d,(840,492),"흰 화살표 · 진행 방향",20,WHITE)
    save(im,"comet-tails")


def enceladus():
    im=plate("엔셀라두스 · 남극 분출과 내부","관측된 얼음 분출, E 고리의 연결, 내부 바다 단면을 한 장에 살펴봅니다.")
    d=ImageDraw.Draw(im)
    orb(im,254,344,143,"enceladus",lon=36,lat=-44,atmosphere=(190,226,249))
    d=ImageDraw.Draw(im)
    rng=random.Random(82)
    # Multiple localized example vents on southern hemisphere; not exact coordinates.
    for i,x in enumerate([213,239,268,298]):
        y=471-int(abs(x-254)*.12)
        for j in range(3):
            pts=bezier((x,y),(x+(-.5+j*.6)*15,y+40),(x+(j-1)*23,y+77),(x+(j-1)*39,y+125),65)
            glow_stroke(im,pts,(195,237,255,145),3,7)
        for j in range(55):
            t=rng.random();xp=x+rng.gauss(0,7+22*t);yp=y+117*t
            dot(d,(xp,yp),rng.choice([1,2]),(167,219,244,int(150*(1-t*.7))))
    d=ImageDraw.Draw(im)
    txt(d,(252,610),"남극 분출",25,CYAN,True,"ma")
    # A slice in separate panel, not a measurement of the same projected globe.
    d.ellipse((467,213,775,521),fill="#cee6f5")
    d.ellipse((484,230,758,504),fill="#388fab")
    d.ellipse((514,260,728,474),fill="#907965")
    d.ellipse((531,277,711,457),outline="#b4997d",width=2)
    d.line((621,367,733,245),fill=LINE,width=2)
    txt(d,(621,544),"내부 바다 단면",25,WHITE,True,"ma")
    txt(d,(621,584),"얼음 · 액체 바다 · 암석 핵",19,MUTED,False,"ma")
    # Wide E ring diagram as separate scene.
    for rx,col,w in [(160,"#4a7187",6),(140,"#5b899b",5),(119,"#446f83",4)]:
        d.line(ellipse_pts(951,361,rx,rx*.35,tilt=-.15),fill=col,width=w)
    ring_bands(im,951,361,55,-.15)
    d=ImageDraw.Draw(im)
    dot(d,(1070,407),10,WHITE); arrow(d,(1093,458),(1073,421),CYAN,3,11)
    txt(d,(903,499),"E 고리",25,CYAN,True,"ma")
    txt(d,(951,545),"탈출한 얼음 입자 일부가",18,MUTED,False,"ma")
    txt(d,(951,571),"토성의 넓고 옅은 고리에 보태짐",18,MUTED,False,"ma")
    save(im,"enceladus-plume")


def europa():
    im=plate("유로파 · 자료와 가설은 구분하기","가설 보기는 예시의 얼음 틈에서 일어날 수 있는 분출을 재현합니다.")
    d=ImageDraw.Draw(im)
    for x in [65,625]:
        box(d,(x,159,x+510,620))
    txt(d,(91,177),"표면 균열 관찰",26,WHITE,True)
    txt(d,(651,177),"가능한 분출 · 가설 재현",26,GOLD,True)
    orb(im,320,402,156,"europa",lon=90,lat=18,atmosphere=(184,205,207))
    orb(im,880,402,156,"europa",lon=90,lat=18,atmosphere=(184,205,207))
    # Single example vent near visible limb, soft dashed plume to distinguish it.
    rng=random.Random(53)
    lay=overlay(im);ld=ImageDraw.Draw(lay)
    root=(945,260)
    for i in range(110):
        t=rng.random()
        x=root[0]+36*t+rng.gauss(0,3+13*t);y=root[1]-96*t+rng.gauss(0,2)
        dot(ld,(x,y),rng.choice([1,2,3]),(186,233,247,int(105*(1-.6*t))))
    im.alpha_composite(lay.filter(ImageFilter.GaussianBlur(6)));im.alpha_composite(lay)
    d=ImageDraw.Draw(im)
    d.ellipse((root[0]-7,root[1]-7,root[0]+7,root[1]+7),outline=GOLD,width=3)
    pts=bezier((945,260),(952,231),(978,191),(982,175))
    dotted(d,pts,CYAN,2)
    txt(d,(320,583),"실제 얼음 표면의 띠와 능선",20,MUTED,False,"ma")
    txt(d,(880,574),"특정 균열 · 발생 빈도는 확인되지 않음",19,MUTED,False,"ma")
    save(im,"europa-plume")


if __name__ == "__main__":
    for draw in (sun_activity, solar_wind, earth_mag, saturn_rings, neptune_arcs, pluto_charon, comet_tails, enceladus, europa):
        draw()
    print("Native rulebook: nine WebP diagrams.")
