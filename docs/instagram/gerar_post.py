from PIL import Image, ImageDraw, ImageFont
from pathlib import Path
import math

ROOT = Path(__file__).resolve().parents[2]
S = 2
im = Image.new("RGB", (1080*S,1080*S))
p = im.load()
for y in range(1080*S):
    for x in range(1080*S):
        t = min(1, max(0, (x/(1080*S)*0.75 + y/(1080*S)*0.25)))
        p[x,y] = tuple(round(a+(b-a)*t) for a,b in zip((1,8,61),(1,15,107)))
d = ImageDraw.Draw(im)
def line(points, fill, width=1):
    d.line([(round(x*S),round(y*S)) for x,y in points], fill=fill, width=round(width*S), joint="curve")
def box(bounds, color, radius=0):
    d.rounded_rectangle(tuple(round(v*S) for v in bounds),radius=radius*S,fill=color)
fontpath = "/home/xamazz/.local/share/fonts/Craft/outfit/Outfit[wght].ttf"
def font(size,weight=400):
    f=ImageFont.truetype(fontpath, size*S)
    f.set_variation_by_axes([weight])
    return f
def text(x,y,s,size,color,weight=400):
    d.text((x*S,y*S),s,font=font(size,weight),fill=color,anchor="lt")

# Architectural wireframe, projected in parallel.
origin=(832,690)
def project(a,b,h):
    return (origin[0]+a*0.94-b*0.70, origin[1]+a*0.44+b*0.47-h)
def edge(a,b,color,width=1):
    line([project(*a),project(*b)],color,width)
for a,b,h in [(0,0,410),(152,0,410),(0,128,410),(152,128,410)]:
    edge((a,b,0),(a,b,h),"#5C7FFB",2)
for h in range(0,411,34):
    for a,b in [((0,0,h),(152,0,h)),((0,0,h),(0,128,h)),
                ((152,0,h),(152,128,h)),((0,128,h),(152,128,h))]:
        edge(a,b,"#304CF0",1.3)
for a in range(38,152,38):
    edge((a,0,0),(a,0,410),"#304CF0")
for b in range(32,128,32):
    edge((0,b,0),(0,b,410),"#304CF0")
for a,b in [((0,0,410),(152,0,410)),((152,0,410),(152,128,410)),
            ((152,128,410),(0,128,410)),((0,128,410),(0,0,410))]:
    edge(a,b,"#8FA6FF",2)
# Ground plan
for offset in range(0,4):
    a=offset*20
    edge((-a,-a,0),(152+a,-a,0),"#0112A3")
    edge((-a,-a,0),(-a,128+a,0),"#0112A3")

box((80,91,92,103),"#5C7FFB",6)
text(107,88,"ERP & PONTO",22,"#B9C8FF",600)
line([(80,150),(1000,150)],"#0112A3")
text(76,272,"Sua obra",94,"#FFFFFF",700)
text(76,368,"sob controle.",94,"#FFFFFF",700)
box((80,501,150,507),"#5C7FFB",3)
text(80,546,"Gestão de obras, equipes",31,"#D2D8E4",400)
text(80,586,"e ponto em um só lugar.",31,"#D2D8E4",400)
line([(80,887),(1000,887)],"#0112A3")
logo=Image.open(ROOT/"web/public/brand/castelo-logo-white.webp").convert("RGBA")
logo.thumbnail((250*S,60*S),Image.Resampling.LANCZOS)
im.paste(logo,(80*S,934*S),logo)
im.resize((1080,1080),Image.Resampling.LANCZOS).save(ROOT/"docs/instagram/castello-post-1080.png")
