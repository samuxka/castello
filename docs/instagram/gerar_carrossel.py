from PIL import Image, ImageDraw, ImageFont
from pathlib import Path
import math, os, zipfile

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'docs/instagram/carrossel'
OUT.mkdir(exist_ok=True)
S=2
N=6
NAVY='#01083D'; DEEP='#010F6B'; BLUE='#0015D4'; SKY='#5C7FFB'
PALE='#B9C8FF'; WHITE='#FFFFFF'; GRAY='#D2D8E4'; MID='#304CF0'
fontpath=os.environ.get('OUTFIT_FONT','/home/xamazz/.local/share/fonts/Craft/outfit/Outfit[wght].ttf')
fonts={}
def font(size,weight):
    key=(size,weight)
    if key not in fonts:
        f=ImageFont.truetype(fontpath,round(size*S))
        f.set_variation_by_axes([weight])
        fonts[key]=f
    return fonts[key]
logo=Image.open(ROOT/'web/public/brand/castelo-logo-white.webp').convert('RGBA')
logo.thumbnail((186*S,44*S),Image.Resampling.LANCZOS)
def xy(p): return tuple(round(v*S) for v in p)
def line(pts,c,w=2):
    d.line([xy(p) for p in pts],fill=c,width=round(w*S),joint='curve')
def rect(b,c,r=0,outline=None,w=1):
    d.rounded_rectangle(xy(b),radius=round(r*S),fill=c,outline=outline,width=round(w*S))
def txt(x,y,t,size,c=WHITE,weight=400):
    d.text(xy((x,y)),t,font=font(size,weight),fill=c,anchor='lt')
def circle(x,y,r,c,outline=None,w=1):
    d.ellipse(xy((x-r,y-r,x+r,y+r)),fill=c,outline=outline,width=round(w*S))
def start(n,light=False):
    global im,d
    im=Image.new('RGB',(1080*S,1080*S), '#F5F7FB' if light else NAVY)
    d=ImageDraw.Draw(im)
    if not light:
        # Smooth diagonal blue gradient at a small size.
        g=Image.new('RGB',(270,270))
        g.putdata([(1,round(8+7*(x+y)/538),round(61+46*(x+y)/538)) for y in range(270) for x in range(270)])
        im.paste(g.resize(im.size,Image.Resampling.BICUBIC))
    ink=DEEP if light else PALE
    txt(80,69,'CASTELLO  /  ERP & PONTO',20,ink,600)
    line([(80,124),(1000,124)],GRAY if light else DEEP,2)
    line([(80,934),(1000,934)],GRAY if light else DEEP,2)
    txt(80,968,'CASTELLO',18,DEEP if light else PALE,600)
    for i in range(N):
        rect((400+i*38,974,426+i*38,979),BLUE if i==n-1 else (GRAY if light else DEEP),3)
    txt(925,966,f'{n:02d} / {N:02d}',20,DEEP if light else PALE,600)
def save(n):
    im.resize((1080,1080),Image.Resampling.LANCZOS).save(OUT/f'{n:02d}.png')
def title(k,lines,sub,light=False):
    ink=NAVY if light else WHITE
    muted='#475569' if light else GRAY
    txt(80,166,k.upper(),22,BLUE if light else SKY,600)
    for i,t in enumerate(lines): txt(76,214+i*78,t,76,ink,700)
    for i,t in enumerate(sub): txt(80,238+len(lines)*78+i*35,t,29,muted,400)
def card(x,y,w,h,light=False):
    rect((x,y,x+w,y+h),'#FFFFFF' if light else '#101D69',22,GRAY if light else '#30479F',2)
def building(x,y,s,c):
    def p(a,b,h): return (x+s*(a*.94-b*.7),y+s*(a*.44+b*.47-h))
    def e(a,b,col,w=2): line([p(*a),p(*b)],col,w)
    for a,b in [(0,0),(150,0),(0,100),(150,100)]:
        e((a,b,0),(a,b,230),c)
    for h in range(0,231,46):
        for a,b in [((0,0,h),(150,0,h)),((150,0,h),(150,100,h)),((150,100,h),(0,100,h)),((0,100,h),(0,0,h))]: e(a,b,c,1.5)
    for a in range(30,150,30): e((a,0,0),(a,0,230),c,1)
    for b in range(25,100,25): e((150,b,0),(150,b,230),c,1)
def check(x,y,c):
    line([(x-9,y),(x-2,y+7),(x+12,y-10)],c,3)

# 1 — cover
start(1)
txt(78,215,'Sua obra',100,WHITE,700)
txt(78,315,'sob controle.',100,WHITE,700)
rect((80,463,150,469),SKY,3)
txt(80,510,'Conheça o Castello ERP & Ponto.',32,GRAY)
txt(80,554,'Gestão para quem está em campo e no escritório.',27,GRAY)
building(737,795,1.05,SKY)
txt(80,840,'Deslize para conhecer  →',25,PALE,500)
save(1)

# 2 — construction management
start(2,True)
title('01 / Obras',['Da tarefa ao avanço.'],['Acompanhe obras, equipes e medições.'],True)
card(80,390,920,465,True)
txt(114,422,'Visão da obra',32,NAVY,600)
txt(762,435,'Exemplo ilustrativo',19,'#64748B')
line([(114,474),(966,474)],GRAY)
for i,(label,progress) in enumerate([('Estrutura',.78),('Acabamentos',.46),('Vistoria',.22)]):
    y=510+i*103
    txt(114,y,label,25,NAVY,500)
    txt(865,y,f'{int(progress*100)}%',24,BLUE,600)
    rect((114,y+42,966,y+52),'#E3E8F4',5)
    rect((114,y+42,114+852*progress,y+52),BLUE,5)
save(2)

# 3 — time tracking
start(3)
title('02 / Ponto',['O ponto em campo.'],['Entradas, almoço e saídas pelo app mobile.'])
card(80,385,920,470)
circle(300,613,127,'#142A82',SKY,3)
for i in range(12):
    a=math.pi*2*i/12-math.pi/2
    line([(300+105*math.cos(a),613+105*math.sin(a)),(300+114*math.cos(a),613+114*math.sin(a))],PALE,3)
line([(300,613),(300,545)],WHITE,5)
line([(300,613),(353,641)],WHITE,5)
circle(300,613,7,SKY)
for i,t in enumerate(['Registro de jornada','Calendário de ponto','Consulta de horas']):
    y=463+i*105
    circle(511,y+18,18,BLUE)
    check(511,y+18,WHITE)
    txt(549,y,t,28,WHITE,500)
save(3)

# 4 — finance
start(4,True)
title('03 / Financeiro',['Clareza nos números.'],['Organize receitas, despesas e pagamentos.'],True)
card(80,385,920,470,True)
txt(115,419,'Fluxo financeiro',32,NAVY,600)
txt(115,466,'Visão ilustrativa',21,'#64748B')
for i,(a,b) in enumerate([(75,50),(120,72),(92,58),(170,103),(145,85),(205,110)]):
    x=130+i*141
    rect((x,808-a,x+42,808),BLUE,7)
    rect((x+49,808-b,x+91,808),SKY,7)
line([(115,810),(965,810)],GRAY)
save(4)

# 5 — fleet and inventory
start(5)
title('04 / Operação',['Recursos em ordem.'],['Controle ferramentas, veículos e manutenção.'])
for x,head,desc,kind in [(80,'Inventário','Movimentos e saldos','box'),(554,'Frota','Vistorias e manutenção','truck')]:
    card(x,392,446,453)
    cx=x+223; cy=555
    circle(cx,cy,83,'#172D87')
    if kind=='box':
        line([(cx,cy-48),(cx+47,cy-23),(cx+47,cy+29),(cx,cy+54),(cx-47,cy+29),(cx-47,cy-23),(cx,cy-48)],PALE,4)
        line([(cx-47,cy-23),(cx,cy+3),(cx+47,cy-23)],PALE,4)
        line([(cx,cy+3),(cx,cy+54)],PALE,4)
    else:
        rect((cx-55,cy-31,cx+20,cy+26),'#172D87',5,PALE,4)
        line([(cx+20,cy-20),(cx+41,cy-20),(cx+56,cy+2),(cx+56,cy+26),(cx+20,cy+26)],PALE,4)
        for dx in [-31,35]: circle(cx+dx,cy+29,11,'#172D87',PALE,4)
    txt(x+30,685,head,35,WHITE,600)
    txt(x+30,740,desc,24,GRAY)
save(5)

# 6 — close
start(6)
txt(80,180,'05 / ACESSOS',22,SKY,600)
txt(76,235,'Cada pessoa',79,WHITE,700)
txt(76,316,'no seu lugar.',79,WHITE,700)
txt(80,433,'Permissões por cargo para a equipe administrativa.',28,GRAY)
txt(80,472,'Dados organizados por empresa.',28,GRAY)
rect((80,574,1000,800),'#101D69',24,'#30479F',2)
txt(115,613,'Conheça o Castello',44,WHITE,600)
txt(115,680,'Obras, equipes e gestão em um só sistema.',27,GRAY)
im.paste(logo,(80*S,852*S),logo)
save(6)

with zipfile.ZipFile(ROOT/'docs/instagram/castello-carrossel.zip','w',zipfile.ZIP_DEFLATED) as z:
    for f in sorted(OUT.glob('*.png')): z.write(f,f.name)
