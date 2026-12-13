#!/usr/bin/env python3
"""Draw two accurate, reproducible Korean field-guide diagrams; no image downloads.

Requires Pillow and Noto Sans CJK KR. Geometry is taken from the B specification.
The ruler uses a linear AU axis. The orbit map uses its deliberately compressed
game-space U anchors, and its planet locations illustrate one orbital arrangement.
"""
from pathlib import Path
from math import sin, cos, radians, hypot
from random import Random
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / "public" / "rulebook"
W, H = 1500, 920
REGULAR = '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
BOLD = '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'
INK = '#f0f7fa'
MUTED = '#a4c4d8'
GOLD = '#ffd49a'
GREEN = '#83e7a1'
BORDER = '#355167'
NEAR = '#ffb38a'
FAR = '#9cc8ff'
FONT = {}

def font(size, bold):
    key = size, bold
    if key not in FONT:
        FONT[key] = ImageFont.truetype(BOLD if bold else REGULAR, size, index=1)
    return FONT[key]

def text(d, xy, s, size=24, rgb=INK, bold=False, anchor='lm'):
    d.text(xy, s, font=font(size, bold), fill=rgb, anchor=anchor)

def panel(d, xy, fill='#142a3a', radius=20, outline=BORDER):
    d.rounded_rectangle(xy, radius=radius, fill=fill, outline=outline, width=2)

def base(title, subtitle, tag):
    image = Image.new('RGB', (W, H))
    d = ImageDraw.Draw(image)
    for y in range(H):
        u = y/(H-1)
        color = tuple(round(a*(1-u)+b*u) for a,b in zip((20,43,61),(7,17,29)))
        d.line((0,y,W,y), fill=color)
    text(d, (55,66), title, 42, INK, True)
    text(d, (55,128), subtitle, 25, MUTED)
    text(d, (W-55,64), tag, 25, GOLD, False, 'rm')
    d.line((55,166,W-55,166), fill=BORDER, width=2)
    return image

def save(im, suffix):
    DEST.mkdir(parents=True, exist_ok=True)
    im.save(DEST/f'habitable-zone-{suffix}.webp', 'WEBP', quality=94, method=6)

def mix(c1,c2,t):
    return tuple(round(a+(b-a)*min(1,max(0,t))) for a,b in zip(c1,c2))

def smooth(a,b,x):
    t=max(0,min(1,(x-a)/(b-a)))
    return t*t*(3-2*t)

def orbit_map():
    im=base('골디락스 영역', '태양을 위에서 내려다본 장면 · 게임의 거리 눈금', '교육용 모형  /  U')
    d=ImageDraw.Draw(im)
    # Scene-space mapping from the B design (sections 2.2 and 3.2).
    cx,cy,s=483,519,38.0
    rng=Random(654)
    for _ in range(420):
        x=rng.randint(58,840); y=rng.randint(190,846); v=rng.randint(66,125)
        if hypot(x-cx,y-cy)<320: d.ellipse((x,y,x+1.5,y+1.5),fill=(v,v+5,v+12))
    # Draw nested outlines with alpha compositing, soft uncertainty bands,
    # and hue shifted toward orange at the inner edge and blue at the outer edge.
    layer=Image.new('RGBA', im.size)
    ld=ImageDraw.Draw(layer)
    for px in range(int(4.188*s),int(6.954*s)+1):
        u=px/s
        broad=0.16*smooth(4.188,4.24,u)*(1-smooth(6.932,6.954,u))
        main=smooth(4.76,5.08,u)*(1-smooth(6.82,6.90,u))
        alpha=broad+(0.27-0.16)*main
        rgb=mix((92,219,128),(255,120,77),1-smooth(4.22,5.2,u))
        rgb=mix(rgb,(102,173,255),smooth(6.35,6.954,u))
        ld.ellipse((cx-px,cy-px,cx+px,cy+px),outline=rgb+(round(alpha*255),),width=2)
    im=Image.alpha_composite(im.convert('RGBA'),layer).convert('RGB')
    d=ImageDraw.Draw(im)
    # Orbit center lines and representative rings.
    for radius in (3,4,5.25,6.75):
        r=radius*s
        d.ellipse((cx-r,cy-r,cx+r,cy+r), outline='#5e7583', width=2)
    for radius,color in ((4.188,'#587e76'),(4.819,NEAR),(6.872,FAR),(6.954,'#527c8e')):
        r=radius*s
        for i in range(0,360,12):
            d.arc((cx-r,cy-r,cx+r,cy+r),i,i+5,fill=color,width=2)
    # Approximate main belt point cloud outside the zone.
    for j in range(340):
        a=rng.random()*360
        r=rng.uniform(7.22,8.12)*s
        x=cx+r*cos(radians(a));y=cy+r*sin(radians(a))
        d.ellipse((x-1.5,y-1.5,x+1.5,y+1.5),fill='#798b96')
    def pos(r,a):return cx+s*r*cos(radians(a)),cy+s*r*sin(radians(a))
    def body(r,a,size,col,name,label_offset):
        x,y=pos(r,a)
        d.ellipse((x-size,y-size,x+size,y+size),fill=col,outline='#e0edf4',width=1)
        tx,ty=x+label_offset[0],y+label_offset[1]
        # Draw text after all orbital lines.
        text(d,(tx,ty),name,25,INK,True,'mm')
        return x,y
    for r in range(74,55,-1):
        d.ellipse((cx-r,cy-r,cx+r,cy+r),fill=mix((15,33,46),(249,177,76),((74-r)/19)*0.82))
    d.ellipse((cx-56,cy-56,cx+56,cy+56),fill='#f3b34f',outline=GOLD,width=2)
    text(d,(cx,cy),'태양',27,'#271d12',True,'mm')
    body(3,30,6,'#a0a7ad','수성',(58,21))
    body(4,147,7,'#d2a15f','금성',(-38,39))
    ex,ey=body(5.25,248,7,'#78b9ec','지구',(40,32))
    mr=.3*s
    d.ellipse((ex-mr,ey-mr,ex+mr,ey+mr),outline='#92b2c6',width=1)
    mx=ex-mr*.82;my=ey-mr*.57
    d.ellipse((mx-2,my-2,mx+2,my+2),fill=INK)
    text(d,(mx-35,my-19),'달',23,INK,False,'mm')
    ma,mb=body(6.75,333,6,'#df8360','화성',(19,-30))
    for orbit in (.207,.518):
        rr=orbit*s
        d.ellipse((ma-rr,mb-rr,ma+rr,mb+rr),outline='#8b958e',width=1)
    for r,a in ((.207,25),(.518,150)):
        x=ma+r*s*cos(radians(a));y=mb+r*s*sin(radians(a))
        d.ellipse((x-2,y-2,x+2,y+2),fill='#e0c6ab')
    text(d,(171,827),'소행성대',25,MUTED)
    # Left explanatory labels use area captions rather than projecting text
    # into the crowded orbit bands.
    text(d,(cx,188),'8 U까지의 안쪽 태양계',23,MUTED,False,'mt')
    text(d,(cx,871),'천체의 크기 · 궤도는 보기 좋게 조정했어요',23,MUTED,False,'mm')
    panel(d,(862,190,1445,842))
    text(d,(895,235),'두 겹의 띠',30,INK,True)
    d.rounded_rectangle((895,281,960,316),radius=7,fill='#3c8c63')
    text(d,(983,299),'진한 띠   0.95~1.67 AU',26,GREEN,True)
    d.rounded_rectangle((895,334,960,368),radius=7,fill='#315649')
    text(d,(983,351),'옅은 띠   0.75~1.77 AU',26,MUTED,True)
    text(d,(895,407),'안쪽은 뜨거운 쪽, 바깥쪽은 추운 쪽',24,MUTED)
    d.line((895,444,1412,444),fill=BORDER,width=2)
    for y,color,name,desc in ((496,GOLD,'금성 · 띠 밖','464도인 매우 뜨거운 표면'),(586,GREEN,'지구 · 띠 안','바다가 있어요'),(676,GREEN,'달 · 띠 안','공기가 없어 물이 못 머물러요'),(766,GREEN,'화성 · 띠 안','공기가 옅어 말랐어요')):
        symbol='○' if '밖' in name else '●'
        text(d,(895,y),symbol,32,color,True)
        text(d,(947,y-9),name,26,INK,True)
        text(d,(947,y+26),desc,23,MUTED)
    save(im,'overview')

def ruler():
    im=base('실제 비율로 읽는 자', '거리 단위 AU · 1 AU는 지구와 태양 사이의 평균 거리에 가까워요', '물리식 계산  /  AU')
    d=ImageDraw.Draw(im)
    x0,x1=100,1400
    def x(au,max_au):return x0+(x1-x0)*au/max_au
    def line(points,col,width=2):d.line(points,fill=col,width=width)
    def span(a,b,yr,high,c,max_au=2):
        d.rectangle((x(a,max_au),yr,x(b,max_au),yr+high),fill=c)
    text(d,(100,205),'태양에서 2 AU까지',29,INK,True)
    for v in (0,.25,.5,.75,1,1.25,1.5,1.75,2):
        xx=x(v,2)
        line([(xx,279),(xx,510)],'#345166')
        text(d,(xx,536),f'{v:.2f}'.rstrip('0').rstrip('.'),22,MUTED,False,'mm')
    d.rectangle((x0,279,x1,332),fill='#162c3b',outline=BORDER,width=2)
    span(.75,1.77,279,53,'#315848')
    span(.95,1.67,279,53,'#387d50')
    # Diagonally hatched climate model disagreement, confined to exact endpoints.
    for a,b in ((.93,.99),(1.61,1.70)):
        xa,xb=x(a,2),x(b,2)
        for q in range(int(xa)-53,int(xb)+1,10):
            l=max(xa,q);r=min(xb,q+53)
            if r>l: line([(l,332-(l-q)),(r,332-(r-q))],'#8bbbae',2)
        line([(xa,279),(xa,332)],'#82bdae');line([(xb,279),(xb,332)],'#82bdae')
    # Both exact boundary positions are highlighted and use independent callouts
    # so adjacent outer-edge numbers never overlap the grid.
    for au,col,label,tx in ((.75,GOLD,'0.75',464),(.95,NEAR,'0.95',705),(1.67,FAR,'1.67',1117),(1.77,GOLD,'1.77',1323)):
        xx=x(au,2)
        line([(xx,279),(xx,257),(tx,257)],col,2)
        text(d,(tx,246),label,24,col,True,'mb')
    for au,col in ((.75,GOLD),(.95,NEAR),(1.67,FAR),(1.77,GOLD)):
        line([(x(au,2),279),(x(au,2),333)],col,3)
    # Planet orbital radial extrema are linear distances from Sun, not sizes.
    ranges=[('수성',.307,.467,.387,'#a8aeb4',365),('금성',.718,.728,.723,'#dcb477',397),('지구',.983,1.017,1,'#79c6ff',429),('화성',1.381,1.666,1.524,'#df8b65',461)]
    for name,a,b,r,col,y in ranges:
        xa,xb=x(a,2),x(b,2);xx=x(r,2)
        line([(xa,y),(xb,y)],col,8)
        for xx0 in (xa,xb):line([(xx0,y-5),(xx0,y+5)],col,3)
        d.ellipse((xx-6,y-6,xx+6,y+6),fill=col,outline=INK)
        text(d,(xb+18,y),name,25,INK,True)
    line([(x0,510),(x1,510)],MUTED,2)
    for v in (0,.25,.5,.75,1,1.25,1.5,1.75,2):
        xx=x(v,2);line([(xx,506),(xx,514)],MUTED)
    # True width on a 30 AU axis.
    text(d,(100,596),'해왕성까지 30 AU',29,INK,True)
    y=668
    d.rectangle((x0,y,x1,y+26),fill='#132936',outline=BORDER,width=2)
    span(.75,1.77,y,26,'#325f49',30)
    span(.95,1.67,y,26,'#68d78a',30)
    span(1.67,1.77,y,26,'#325f49',30)
    for au,label in ((0,'태양 0'),(5.2,'목성 5.2'),(9.58,'토성 9.58'),(19.2,'천왕성 19.2'),(30,'해왕성 30')):
        xx=x(au,30);line([(xx,y-6),(xx,y+33)],MUTED)
        text(d,(xx,y+54),label,23,MUTED,False,'lm' if au==0 else ('rm' if au==30 else 'mm'))
    line([(x(.95,30)+16,y-2),(x(.95,30)+16,y-21),(267,y-21)],GREEN,2)
    text(d,(278,y-21),'진한 띠 너비 0.72 AU (약 2.4%)',25,GREEN,True)
    for left,msg1,msg2 in ((58,'금성 · 약 330만 km','가장 멀어도 옅은 띠에 닿지 않아요'),(532,'지구 · 약 500만 km','가장 가까울 때의 안쪽 끝 여유'),(1006,'화성 · 1.38~1.67 AU','진한 띠의 바깥 끝 가까이')):
        panel(d,(left,782,left+439,882),fill='#142b38',radius=13)
        text(d,(left+19,814),msg1,25,GOLD,True)
        text(d,(left+19,854),msg2,21,MUTED)
    save(im,'ruler')

if __name__=='__main__':
    orbit_map()
    ruler()
