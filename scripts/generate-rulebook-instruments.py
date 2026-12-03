"""Generate the original navigation and instrument concept plates for the solar-system guide.

Dependencies: Pillow, numpy, Noto Sans CJK / Noto Serif CJK.
Existing game textures and equipment icons are reused directly. Scientific values
come from src/exploration/{instruments,catalog,earthMagnetic}.ts. Plates that show
positions or distances are explicitly labeled educational/schematic.
"""
from pathlib import Path
import math
import random
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
OUT = PUBLIC / "rulebook"
OUT.mkdir(exist_ok=True)
W, H = 1200, 720
BG = "#0b1725"
CARD = "#102538"
BORDER = "#28445c"
TEXT = "#e8f2ff"
MUTED = "#a1bad1"
CYAN = "#72dbed"
GOLD = "#f3c26b"
VIOLET = "#c4b1ec"
BLUE = "#4879af"
GREEN = "#7bd4ad"
PINK = "#ef929f"
FONTS = Path("/usr/share/fonts/opentype/noto")
rng = random.Random(60832)

def font(size, bold=False):
    return ImageFont.truetype(str(FONTS / ("NotoSansCJK-Bold.ttc" if bold else "NotoSansCJK-Regular.ttc")), size, index=1)

def text(d, xy, s, size=24, color=TEXT, bold=False, anchor=None):
    d.text(xy, s, font=font(size, bold), fill=color, anchor=anchor, stroke_width=0)

def roundrect(d, box, radius=18, fill=CARD, outline=BORDER, width=2):
    d.rounded_rectangle(box, radius, fill, outline, width=width)

def arrow(d, a, b, color=CYAN, width=4, head=15):
    d.line([a,b], fill=color, width=width)
    theta = math.atan2(b[1]-a[1], b[0]-a[0])
    d.polygon([b,(b[0]-head*math.cos(theta-.55),b[1]-head*math.sin(theta-.55)), (b[0]-head*math.cos(theta+.55),b[1]-head*math.sin(theta+.55))], fill=color)

def dashed(d, a, b, color=MUTED, width=2, length=10, gap=8):
    dx,dy = b[0]-a[0],b[1]-a[1]
    mag=math.hypot(dx,dy)
    if not mag: return
    for i in range(0,int(mag),length+gap):
        j=min(i+length,mag)
        d.line([(a[0]+dx*i/mag,a[1]+dy*i/mag),(a[0]+dx*j/mag,a[1]+dy*j/mag)],fill=color,width=width)

def poly_arc(d, xy, r, start, end, color=CYAN, width=4, head=14):
    points=[(xy[0]+r*math.cos(math.radians(t)),xy[1]+r*math.sin(math.radians(t))) for t in np.linspace(start,end,45)]
    d.line(points,fill=color,width=width,joint="curve")
    if head: arrow(d,points[-4],points[-1],color,width,head)

def rgb(s):
    return tuple(bytes.fromhex(s[1:]))

def plate(category, title, subtitle, note):
    yy,xx=np.mgrid[:H,:W]
    light=np.exp(-(((xx-900)/800)**2+((yy-280)/470)**2))
    start=np.array(rgb(BG))
    image=np.uint8(start+light[...,None]*np.array([5,12,20]))
    im=Image.fromarray(image,"RGB")
    d=ImageDraw.Draw(im)
    d.rectangle((0,0,W,8),fill=CYAN)
    text(d,(48,28),category,19,CYAN,True)
    text(d,(48,57),title,39,TEXT,True)
    text(d,(48,113),subtitle,22,MUTED)
    d.line((48,151,1152,151),fill=BORDER,width=2)
    d.line((48,665,1152,665),fill=BORDER,width=2)
    text(d,(48,678),note,18,MUTED)
    return im,d

def save(im, filename):
    im.save(OUT / (filename+".webp"), quality=92, method=6)

def stars(d, box, count=45):
    x0,y0,x1,y1=box
    for _ in range(count):
        x=rng.randint(int(x0),int(x1)); y=rng.randint(int(y0),int(y1))
        r=rng.choice((1,1,1,1.4,1.8)); c=rng.choice(("#4d6280","#829ab6","#b4cada"))
        d.ellipse((x-r,y-r,x+r,y+r),fill=c)

def sphere(name, size, phase=-.3, longitude=0.0):
    """Orthographic rendering of the game's equirectangular planet texture."""
    source=np.array(Image.open(PUBLIC/"assets/system/tex"/name).convert("RGB"),dtype=np.float32)
    yy,xx=np.mgrid[:size,:size].astype(float)
    half=(size-2)/2; xx=(xx-(size-1)/2)/half; yy=(yy-(size-1)/2)/half
    r2=xx*xx+yy*yy
    z=np.sqrt(np.maximum(0,1-r2))
    lat=np.arcsin(np.clip(-yy,-1,1))
    lon=np.arctan2(xx,z)+longitude
    u=np.mod((lon/(2*math.pi)+.5)*source.shape[1],source.shape[1]).astype(int)
    v=np.clip(((.5-lat/math.pi)*source.shape[0]).astype(int),0,source.shape[0]-1)
    tex=source[v,u,:]
    sun=xx*phase + yy*(-.23) + z*math.sqrt(max(.1,1-phase**2-.23**2))
    intensity=.21+.79*np.clip(sun,0,1)**.75
    out=np.zeros((size,size,4),np.uint8)
    out[:,:,:3]=np.uint8(np.clip(tex*intensity[:,:,None],0,255))
    out[:,:,3]=np.uint8(np.clip((1-np.sqrt(r2))*half,0,1)*255)
    return Image.fromarray(out,"RGBA")

def place_sphere(im,name,center,r,phase=-.3,longitude=0.0):
    img=sphere(name,r*2,phase,longitude)
    im.paste(img,(int(center[0]-r),int(center[1]-r)),img)

def icon(im,name,box):
    img=Image.open(PUBLIC/"exploration/icons"/(name+".png")).convert("RGBA")
    img.thumbnail((box[2]-box[0],box[3]-box[1]),Image.Resampling.LANCZOS)
    im.paste(img,(int((box[0]+box[2]-img.width)/2),int((box[1]+box[3]-img.height)/2)),img)

def ship(d, cx, cy, s=1, thrust=False):
    # Symbolic top/rear craft based on the game's pale angular hull and blue window.
    def poly(p,c,o=None):
        pts=[(cx+s*x,cy+s*y) for x,y in p]; d.polygon(pts,fill=c)
        if o: d.line(pts+[pts[0]],fill=o,width=max(1,round(s*2)),joint="curve")
    if thrust:
        for x in [-27,27]:
            poly([(x-9,30),(x+9,30),(x+4,62),(x,80),(x-4,62)],"#b97635")
            poly([(x-5,30),(x+5,30),(x,70)],"#f3c26b")
    poly([(-17,-21),(-45,-5),(-65,37),(-33,36),(-18,16)],"#82928f","#cfdbd9")
    poly([(17,-21),(45,-5),(65,37),(33,36),(18,16)],"#748789","#cfdbd9")
    poly([(-17,-42),(0,-60),(17,-42),(31,29),(0,42),(-31,29)],"#cfcbc0","#e5e6df")
    poly([(-11,-37),(0,-47),(11,-37),(13,-12),(-13,-12)],"#32677d","#75d2e1")
    poly([(-27,21),(-13,28),(-10,45),(-31,46)],"#58666b","#a6bbbc")
    poly([(27,21),(13,28),(10,45),(31,46)],"#58666b","#a6bbbc")
    for x in [-22,22]:
        d.ellipse((cx+(x-5)*s,cy+36*s,cx+(x+5)*s,cy+47*s),fill=GOLD)

def camera(d,x,y,scale,col=CYAN):
    d.rounded_rectangle((x-19*scale,y-11*scale,x+19*scale,y+12*scale),radius=4*scale,fill=col)
    d.polygon([(x+19*scale,y-8*scale),(x+32*scale,y-16*scale),(x+32*scale,y+17*scale),(x+19*scale,y+8*scale)],fill=col)
    d.ellipse((x-5*scale,y-5*scale,x+5*scale,y+5*scale),fill=BG)

def reticle(d,c,r,col=CYAN):
    cx,cy=c
    d.ellipse((cx-r,cy-r,cx+r,cy+r),outline=col,width=2)
    for dx,dy in [(1,0),(-1,0),(0,1),(0,-1)]:
        d.line((cx+dx*(r+9),cy+dy*(r+9),cx+dx*(r-11),cy+dy*(r-11)),fill=col,width=3)
    d.line((cx-6,cy,cx+6,cy),fill=col,width=2)
    d.line((cx,cy-6,cx,cy+6),fill=col,width=2)

def pill(d, at, label, accent=CYAN, size=20):
    x,y=at
    w=d.textlength(label,font=font(size,True))+28
    roundrect(d,(x,y,x+w,y+36),12,"#152f42",BORDER,1)
    text(d,(x+14,y+4),label,size,accent,True)
    return w

def flight_views():
    im,d=plate("비행 안내 · 시점","네 가지 시점 전환","숫자 키 1–4 또는 시점 메뉴에서 선택하세요.","교육용 카메라 구성 개념도 · 배경과 천체 크기는 축척을 따르지 않아요.")
    boxes=[(48,171,592,410),(608,171,1152,410),(48,423,592,648),(608,423,1152,648)]
    labels=[("1  조종석","창문 안에서 전방을 관측"),("2  가까이","우주선 바로 뒤에서 비행"),("3  멀리","우주선과 주변 천체를 함께"),("4  자유 관측","선택한 천체를 중심으로 관측")]
    for i,(x0,y0,x1,y1) in enumerate(boxes):
        roundrect(d,(x0,y0,x1,y1),18,"#101f30")
        text(d,(x0+18,y0+9),labels[i][0],24,TEXT,True)
        text(d,(x0+18,y0+42),labels[i][1],18,MUTED)
        frame=(x0+18,y0+73,x1-18,y1-12)
        d.rounded_rectangle(frame,12,fill="#07111e")
        stars(d,(frame[0]+5,frame[1]+5,frame[2]-5,frame[3]-5),24)
        cx=(x0+x1)/2; cy=(frame[1]+frame[3])/2
        if i==0:
            place_sphere(im,"moon.webp",(cx+30,cy),62,.12)
            d.line((x0+34,y1-22,x0+94,frame[1]+18,cx-114,frame[1]+3),fill="#6c869c",width=7)
            d.line((x1-34,y1-22,x1-94,frame[1]+18,cx+114,frame[1]+3),fill="#6c869c",width=7)
            d.polygon([(x0+44,y1-24),(x0+115,y1-52),(x1-115,y1-52),(x1-44,y1-24)],fill="#22384a")
            reticle(d,(cx,cy-3),18)
        elif i==1:
            place_sphere(im,"jupiter.webp",(cx+95,cy-5),61,-.3)
            ship(d,cx-20,cy+20,.73)
        elif i==2:
            place_sphere(im,"earth_day.webp",(cx+72,cy-10),56,-.25)
            place_sphere(im,"moon.webp",(cx+175,cy-38),20,.0)
            ship(d,cx-115,cy+20,.36)
        else:
            place_sphere(im,"saturn.webp",(cx,cy),58,-.35)
            d.ellipse((cx-104,cy-32,cx+104,cy+32),outline=GOLD,width=4)
            d.ellipse((cx-121,cy-37,cx+121,cy+37),outline="#658198",width=1)
            poly_arc(d,(cx,cy),89,215,330,CYAN,3,14)
    save(im,"flight-views")

def flight_steering():
    im,d=plate("비행 안내 · 조종","방향키와 상승·하강","1–3 시점에서 길게 누르면 우주선이 움직여요.","교육용 조작 개념도 · 좌우는 방향 회전, 전후는 전진·후진입니다.")
    roundrect(d,(48,170,735,647),20)
    text(d,(74,185),"수평 비행",25,TEXT,True)
    cx,cy=387,405
    # large faint coordinate rings
    for r in (120,152):
        d.ellipse((cx-r,cy-r,cx+r,cy+r),outline="#284258",width=1)
    dashed(d,(cx,246),(cx,561),BLUE,2,9,9)
    ship(d,cx,cy,1.52,True)
    arrow(d,(cx,cy-99),(cx,245),GOLD,5,16)
    arrow(d,(cx+95,cy+73),(cx+95,559),GOLD,5,16)
    poly_arc(d,(cx,cy),129,255,190,CYAN,5,19)
    poly_arc(d,(cx,cy),129,285,350,CYAN,5,19)
    pill(d,(305,217),"↑  전진",GOLD)
    pill(d,(291,580),"↓  후진",GOLD)
    pill(d,(74,369),"← 좌회전",CYAN)
    pill(d,(582,369),"우회전 →",CYAN)
    roundrect(d,(751,170,1152,647),20)
    text(d,(776,185),"높이 조절",25,TEXT,True)
    text(d,(776,227),"Space",32,CYAN,True)
    text(d,(776,273),"상승",21,MUTED)
    arrow(d,(975,380),(975,245),CYAN,5,18)
    # side silhouette (screen vertical)
    d.polygon([(825,395),(903,352),(990,358),(1076,395),(1009,424),(869,424)],fill="#adb9bf")
    d.polygon([(914,353),(932,321),(980,325),(1002,359)],fill="#5488a5")
    d.ellipse((836,396,881,425),fill=GOLD)
    arrow(d,(975,437),(975,557),GOLD,5,18)
    text(d,(776,516),"Shift",32,GOLD,True)
    text(d,(776,562),"하강",21,MUTED)
    save(im,"flight-steering")

def optical_focus():
    im,d=plate("탐사 장비 · 광학","가까이 다가가고 초점을 맞추세요","표적이 렌즈 중앙에 들어오면 배율과 초점을 조절한 뒤 촬영해요.","게임 텍스처를 사용한 개념도 · 확대 배율 자체가 원본 데이터의 해상도를 높이지는 않아요.")
    boxes=[(48,171,592,578),(608,171,1152,578)]
    names=[("1× · 전체 모습",80),("4× · 표적 확대",320)]
    for i,(x0,y0,x1,y1) in enumerate(boxes):
        roundrect(d,(x0,y0,x1,y1),18)
        text(d,(x0+20,y0+12),names[i][0],26,TEXT,True)
        view=(x0+20,y0+60,x1-20,y1-45)
        dim=(view[2]-view[0],view[3]-view[1])
        scene=Image.new("RGB",dim,"#07111e")
        sd=ImageDraw.Draw(scene)
        stars(sd,(2,2,dim[0]-2,dim[1]-2),30)
        place_sphere(scene,"moon.webp",(dim[0]//2+15,dim[1]//2),names[i][1],-.4,.2)
        reticle(sd,(dim[0]/2,dim[1]/2),27)
        im.paste(scene,view[:2])
        text(d,(x0+20,y1-39),"초점 자동  ·  노출 0 EV",20,MUTED)
    icon(im,"optical_camera",(55,585,126,653))
    text(d,(136,603),"광학 카메라",22,CYAN,True)
    text(d,(390,603),"초점·노출 조정 → 촬영 → 관측일지 저장",22,TEXT,True)
    save(im,"optical-focus")

def radar_echo():
    im,d=plate("탐사 장비 · 레이더","전파가 돌아오는 시간으로 거리 보기","왕복 시간과 반사 신호를 비교하면 표면의 단면을 추정할 수 있어요.","교육용 레이더 원리 개념도 · 진공에서 수직 왕복한 예시입니다. 실제 탐사 측정값은 아니에요.")
    roundrect(d,(48,173,783,646),18)
    text(d,(75,190),"같은 기준의 반사파",24,TEXT,True)
    # terrain section
    profile=[(75,524),(120,522),(186,491),(240,470),(310,512),(374,535),(425,518),(495,480),(560,445),(610,453),(665,497),(757,516)]
    d.polygon(profile+[(757,618),(75,618)],fill="#6a5d4f")
    d.line(profile,fill=GOLD,width=4,joint="curve")
    d.polygon([(245,258),(320,233),(395,258),(370,280),(270,280)],fill="#aab9c6")
    d.rectangle((307,276,331,308),fill="#c2c8cc")
    d.polygon([(319,292),(347,337),(291,337)],fill="#7fbdd2")
    arrow(d,(301,329),(301,504),CYAN,5,17)
    arrow(d,(339,516),(339,333),GOLD,5,17)
    text(d,(258,412),"송신",21,CYAN,True,"rm")
    text(d,(356,412),"수신",21,GOLD,True)
    dashed(d,(320,520),(320,318),MUTED,2)
    text(d,(463,525),"표면 높이 차이",20,TEXT,True)
    roundrect(d,(801,173,1152,646),18)
    text(d,(824,191),"왕복 거리 계산",24,TEXT,True)
    text(d,(824,255),"거리 = c × Δt ÷ 2",27,CYAN,True)
    d.line((824,309,1129,309),fill=BORDER,width=2)
    text(d,(824,331),"10 μs 왕복",28,TEXT,True)
    text(d,(824,382),"약 1.50 km",44,GOLD,True)
    text(d,(824,455),"c: 빛의 속도",20,MUTED)
    text(d,(824,492),"Δt: 전파 왕복 시간",20,MUTED)
    text(d,(824,550),"수직에 가까운",20,TEXT,True)
    text(d,(824,580),"반사 방향의 예",20,TEXT,True)
    save(im,"radar-echo")

def spectrum():
    im,d=plate("탐사 장비 · 분광기","서로 다른 흡수 골을 찾아요","유로파의 합성 스펙트럼에서 두 구간의 흡수 특징을 비교하는 예시.","실제 게임의 교육용 합성 곡선 · 1.50 μm와 2.02 μm 물얼음 특징 예시 · 실측 스펙트럼 아님.")
    roundrect(d,(48,173,1152,647),20)
    x0,y0,x1,y1=147,265,1115,548
    for i in range(6):
        t=i/5
        y=y1-t*(y1-y0)
        d.line((x0,y,x1,y),fill="#29445d",width=1)
        text(d,(x0-14,y),f"{t:.1f}",18,MUTED,anchor="rm")
    for w in np.arange(.4,2.401,.4):
        x=x0+(w-.4)/2*(x1-x0)
        d.line((x,y0,x,y1),fill="#1e344d",width=1)
        text(d,(x,y1+11),f"{w:.1f}",18,MUTED,anchor="mt")
    text(d,(x0,y0-33),"정규화 반사율",20,MUTED)
    text(d,(x1,y1+41),"파장 (μm)",20,MUTED,anchor="ra")
    bands=[(1.50,.10,.32),(2.02,.13,.47)]
    for c,width,depth in bands:
        lx=x0+(c-width-.4)/2*(x1-x0);rx=x0+(c+width-.4)/2*(x1-x0)
        d.rectangle((lx,y0,rx,y1),fill="#15394a")
        d.line((lx,y0,lx,y1),fill="#315c71",width=1)
        d.line((rx,y0,rx,y1),fill="#315c71",width=1)
    def values(w):
        v=.84-.04*(w-.4)-sum(de*math.exp(-.5*((w-c)/width)**2) for c,width,de in bands)
        return max(0,min(1,v))
    def reference(w):
        return max(0,min(1,.73-sum(de*.82*math.exp(-.5*((w-c)/(width*1.06))**2) for c,width,de in bands)))
    def px(w,v):
        return (x0+(w-.4)/2*(x1-x0),y1-v*(y1-y0))
    ref=[px(w,reference(w)) for w in np.linspace(.4,2.4,201)]
    d.line(ref,fill=GOLD,width=3,joint="curve")
    actual=[px(w,values(w)) for w in np.linspace(.4,2.4,201)]
    d.line(actual,fill=CYAN,width=5,joint="curve")
    for w in np.arange(.4,2.401,.05):
        x,y=px(w,values(w));d.ellipse((x-3,y-3,x+3,y+3),fill=TEXT)
    for c,width,de in bands:
        x,y=px(c,values(c));d.ellipse((x-8,y-8,x+8,y+8),outline=GOLD,width=3)
        arrow(d,(x,y+59),(x,y+11),GOLD,2,9)
        text(d,(x,y+63),f"{c:.2f} μm",18,GOLD,True,"mt")
    d.line((x0,205,x0+45,205),fill=CYAN,width=5);text(d,(x0+55,191),"표본 합성 곡선",20,TEXT)
    d.line((x0+300,205,x0+345,205),fill=GOLD,width=4);text(d,(x0+355,191),"물얼음 합성 참조",20,TEXT)
    text(d,(x0,607),"두 흡수 골의 모양을 대조해 물질 후보를 좁혀요.",23,TEXT,True)
    save(im,"spectrum")

def gravity_drop():
    im,d=plate("탐사 장비 · 중력","같은 높이에서 놓아도 낙하 시간은 달라요","두 천체에서 같은 물체를 진공·정지 상태로 2 m 높이에서 놓는 계산 실험.","게임의 물리 반지름과 GM으로 계산한 모형값 · 도착 시점 비교 · 크기 과장.")
    data=[("지구","earth_day.webp",3.98600436e14,6371000),("달","moon.webp",4.9028e12,1737400)]
    heights=[2,2]
    times=[math.sqrt(2*h/(gm/(r+h)**2)) for (_,_,gm,r),h in zip(data,heights)]
    for i,(name,tex,gm,r) in enumerate(data):
        x0=48+i*560;x1=x0+544
        roundrect(d,(x0,173,x1,648),20)
        place_sphere(im,tex,(x0+80,236),43,-.6)
        text(d,(x0+143,190),name,30,TEXT,True)
        g=gm/(r+2)**2
        text(d,(x0+143,232),f"g = {g:.3f} m/s²",21,MUTED)
        # ruler and falling mass
        floor=543;top=315
        d.line((x0+105,top,x0+105,floor),fill=MUTED,width=2)
        d.line((x0+90,top,x0+125,top),fill=MUTED,width=2)
        d.line((x0+90,floor,x0+125,floor),fill=MUTED,width=2)
        text(d,(x0+89,top),"2 m",20,TEXT,True,"rm")
        text(d,(x0+89,floor),"0 m",20,TEXT,True,"rm")
        d.rounded_rectangle((x0+150,top-12,x0+193,top+31),8,fill=CYAN)
        dashed(d,(x0+171,top+40),(x0+171,floor-2),CYAN,2)
        arrow(d,(x0+220,top+50),(x0+220,floor-18),GOLD,4,13)
        d.rounded_rectangle((x0+151,floor-42,x0+192,floor),8,outline=CYAN,width=3)
        d.line((x0+32,floor,x1-25,floor),fill=GOLD,width=4)
        text(d,(x0+285,329),"도달 시간",23,MUTED)
        text(d,(x0+285,367),f"{times[i]:.3f} s",40,GOLD,True)
        d.rounded_rectangle((x0+285,444,x0+508,461),8,fill="#244154")
        d.rounded_rectangle((x0+285,444,x0+285+223*times[i]/max(times),461),8,fill=GOLD if i==0 else CYAN)
        text(d,(x0+30,588),"같은 높이 · 같은 초기 속도 0",23,TEXT,True)
    save(im,"gravity-drop")

def earth_inclination():
    im,d=plate("지구 자기장 · 복각","같은 중심 거리에서 복각의 차이","자기 적도와 북반구 자기위도 50°에서 현지 수평선을 기준으로 바늘을 비교해요.","교육용 쌍극 자기장 모형 · 현지 수평 기준 · 실제 지역의 관측값은 아니에요.")
    angles=[0,math.degrees(math.atan(2*math.tan(math.radians(50))))]
    for i,(lat,angle) in enumerate(zip([0,50],angles)):
        x0=48+i*560; x1=x0+544
        roundrect(d,(x0,173,x1,647),20)
        text(d,(x0+24,190),"자기 적도" if i==0 else "북반구 고위도",28,TEXT,True)
        text(d,(x0+24,231),f"자기위도 {lat}° · 중심 거리 1.4 R_E",23,MUTED)
        px,py=x0+172,373
        d.rectangle((x0+25,py+1,x1-25,py+133),fill="#183548")
        d.line((x0+25,py,x1-25,py),fill=MUTED,width=3)
        text(d,(x1-35,py-31),"현지 수평선",20,MUTED,anchor="ra")
        arrow(d,(px,py),(px+210,py),CYAN,2,12)
        rad=math.radians(angle)
        end=(px+210*math.cos(rad),py+210*math.sin(rad))
        if angle==0:
            arrow(d,(px,py),(px+207,py),GOLD,8,20)
        else:
            arrow(d,(px,py),end,GOLD,7,20)
            poly_arc(d,(px,py),64,0,angle,GOLD,3,0)
            text(d,(px+83,py+37),"복각",20,GOLD,True)
        # downward arrow parallel to local gravitation
        dashed(d,(px,py),(px,py+205),MUTED,2)
        text(d,(px-8,py+180),"아래",17,MUTED,anchor="ra")
        d.ellipse((px-7,py-7,px+7,py+7),fill=TEXT)
        text(d,(x0+25,565),f"복각 {angle:.1f}°",30,GOLD,True)
        text(d,(x0+25,606),"자기장 방향: " + ("수평" if i==0 else "아래 방향 성분 증가"),21,TEXT)
    save(im,"earth-inclination")

def earth_pressure():
    im,d=plate("지구 자기권 · 압력 비교","우주선은 그대로, 자기권 경계는 이동","태양풍 압력을 바꿔 같은 고정 관측점 6.5 R_E가 경계 안인지 밖인지 비교해요.","게임의 교육용 모형값 · R_E는 지구 반지름 · 실제 자기권 경계는 태양풍 조건에 따라 변동합니다.")
    for i,(label,nose) in enumerate([("보통 압력",7),("높은 압력",6)]):
        x0=48+i*560;x1=x0+544
        roundrect(d,(x0,173,x1,646),20)
        text(d,(x0+20,190),label,28,TEXT,True)
        text(d,(x0+20,232),f"태양 쪽 경계: {nose:.1f} R_E",21,MUTED)
        center=x0+83; scale=44; axisY=427
        edge=center+scale*nose
        craft=center+scale*6.5
        d.rounded_rectangle((x0+20,299,x1-20,493),20,fill="#18384a")
        d.rectangle((edge,299,x1-20,493),fill="#3a3139")
        d.line((edge,296,edge,499),fill=CYAN,width=4)
        for py in (322,351,377):
            arrow(d,(x1-35,py),(edge+15,py),GOLD,3,10)
        place_sphere(im,"earth_day.webp",(center,axisY),44,.3)
        d.line((center,axisY+63,x1-22,axisY+63),fill=MUTED,width=2)
        for pos in range(9):
            x=center+pos*scale
            if x>x1-22: continue
            d.line((x,axisY+57,x,axisY+69),fill=MUTED,width=2)
            text(d,(x,axisY+81),str(pos),17,MUTED,anchor="mt")
        d.ellipse((craft-7,axisY-7,craft+7,axisY+7),fill=GOLD,outline=TEXT,width=2)
        d.line((craft,axisY-10,craft,axisY-40),fill=GOLD,width=2)
        d.line((craft,axisY-40,craft-44,axisY-40),fill=GOLD,width=2)
        text(d,(craft-49,axisY-50),"고정점",19,GOLD,True,anchor="ra")
        text(d,(x0+20,570),"경계 안쪽" if i==0 else "경계 바깥쪽",30,GREEN if i==0 else PINK,True)
        text(d,(x0+20,610),"우주선 거리: 6.5 R_E",21,TEXT)
    save(im,"earth-pressure")

def particle_sampling():
    im,d=plate("탐사 장비 · 입자 탐지기","30개 표본으로 입자 환경을 비교","태양풍 유입과 포획 입자의 지수를 서로 분리해 해석해요.","교육용 상대 입자 지수 0–1 · 게임 모형의 영역별 기준값 · 실제 방사선량 또는 실시간 데이터 아님.")
    roundrect(d,(48,173,1152,647),20)
    # temporal sample row, first and last labels
    text(d,(74,185),"10 Hz · 3초 기록",24,TEXT,True)
    for i in range(30):
        x=81+i*35.45
        d.ellipse((x,244,x+10,254),fill=CYAN)
        if i%5==0: d.line((x+5,257,x+5,268),fill=MUTED,width=1)
    text(d,(81,274),"0.1초",17,MUTED)
    text(d,(1110,274),"3.0초",17,MUTED,anchor="ra")
    d.line((74,312,1126,312),fill=BORDER,width=2)
    rows=[("태양 근처 태양풍",.80,.04),("지구 자기권 바깥",.47,.08),("지구 자기권 안",.14,.52),("목성 포획 입자 영역",.21,.86)]
    x0=349; x1=1070; barMax=579
    for i,(name,flow,trapped) in enumerate(rows):
        y=359+i*65
        text(d,(74,y+5),name,22,TEXT,True)
        for j,(v,col) in enumerate([(flow,CYAN),(trapped,GOLD)]):
            yy=y+j*23
            d.rounded_rectangle((x0,yy,x0+barMax,yy+13),7,fill="#243c50")
            d.rounded_rectangle((x0,yy,x0+barMax*v,yy+13),7,fill=col)
            text(d,(x0+barMax+14,yy-5),f"{v:.2f}",18,col,True)
    d.line((x0,330,x0+38,330),fill=CYAN,width=6)
    text(d,(x0+49,317),"태양풍 유입 밀도",19,TEXT)
    d.line((x0+330,330,x0+368,330),fill=GOLD,width=6)
    text(d,(x0+379,317),"포획 입자 지수",19,TEXT)
    save(im,"particle-sampling")

def instrument_workflow():
    im,d=plate("탐사 안내 · 기록 방법","관측 장비의 공통 작업 순서","천체를 고른 뒤 다음 행동 버튼을 확인하며 차근차근 진행해요.","장비별 조준 필요 여부와 조건이 달라요. 자기장·입자는 현재 위치를 기준으로 측정합니다.")
    x0=48; gap=16; width=264
    cards=[("1","관측 지점 접근","장비가 닿는 위치로 이동"),("2","조건 확인","필요한 장비는 표적 조준"),("3","촬영·측정","측정 가능 상태에서 실행"),("4","일지에 저장","결과를 다시 열고 비교")]
    for i,(num,title,sub) in enumerate(cards):
        x=x0+i*(width+gap)
        roundrect(d,(x,172,x+width,640),18)
        pill(d,(x+17,187),num,GOLD,24)
        cx=x+width//2; cy=376
        if i==0:
            place_sphere(im,"moon.webp",(cx+46,cy-42),70,-.4)
            ship(d,cx-58,cy+50,.54)
            arrow(d,(cx-33,cy+9),(cx+1,cy-12),CYAN,5,13)
        elif i==1:
            place_sphere(im,"moon.webp",(cx,cy),75,-.25)
            reticle(d,(cx,cy),47,CYAN)
        elif i==2:
            icon(im,"magnetometer",(cx-85,cy-115,cx+86,cy+53))
            points=[(cx-80+j*5,cy+75-25*math.sin(j*.6)) for j in range(33)]
            d.line(points,fill=GOLD,width=3,joint="curve")
        else:
            d.rounded_rectangle((cx-66,cy-91,cx+66,cy+88),9,fill="#254b61",outline=CYAN,width=3)
            d.rectangle((cx-66,cy-91,cx-48,cy+88),fill="#163347")
            for k in range(4):
                d.line((cx-32,cy-45+k*27,cx+42,cy-45+k*27),fill=MUTED,width=3)
            d.ellipse((cx+21,cy+38,cx+86,cy+103),fill=GREEN)
            d.line([(cx+37,cy+69),(cx+48,cy+80),(cx+73,cy+54)],fill=BG,width=6,joint="curve")
        d.line((x+21,502,x+width-21,502),fill=BORDER,width=2)
        text(d,(cx,519),title,24,TEXT,True,"mt")
        text(d,(cx,567),sub,17,MUTED,anchor="mt")
        if i!=3: arrow(d,(x+width-3,466),(x+width+14,466),CYAN,3,9)
    save(im,"instrument-workflow")

if __name__ == "__main__":
    for make in [flight_views,flight_steering,optical_focus,radar_echo,spectrum,gravity_drop,earth_inclination,earth_pressure,particle_sampling,instrument_workflow]:
        make()
        print(make.__name__)
