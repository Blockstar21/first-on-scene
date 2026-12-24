"""Makes the icons, title logo and share picture from the logo art in art/. The art itself is never changed."""
from PIL import Image, ImageFilter
import numpy as np, os, sys
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'); O=os.path.join(R,'icons'); SRC=sys.argv[1] if len(sys.argv)>1 else os.path.join(R,'art','first-on-scene-logo.jpg')
im=Image.open(SRC).convert('RGB'); S=im.width; a=np.asarray(im).astype(int); d=(255-a).max(2)>40; H=S//2; NIGHT=(13,17,22)
# where the metal frame starts on each row, averaged over the four corners, then pulled in a little so no white is left
edge=[]
for y in range(H):
    v=[]
    for r in (d[y],d[y][::-1],d[S-1-y],d[S-1-y][::-1],d[:,y],d[::-1,y]):
        w=np.where(r[:H])[0]; v.append(w[0] if len(w) else H)
    edge.append(float(np.median(v)))
edge=np.minimum.accumulate(np.array(edge)); INS=4; m=np.zeros((S,S),np.float32); X=np.arange(S)
for y in range(H):
    if y<INS: continue
    e=edge[y-INS]+INS; row=np.clip(np.minimum(X-e+.5,(S-1-X)-e+.5),0,1); m[y]=row; m[S-1-y]=row
mask=Image.fromarray((m*255).astype('uint8')).filter(ImageFilter.GaussianBlur(1)); art=im.convert('RGBA'); art.putalpha(mask)
def fit(n,bg=None,k=1.0):
    q=art.resize((round(n*k),)*2,Image.LANCZOS)
    if bg is None and k==1: return q
    c=Image.new('RGBA',(n,n),(*(bg or (0,0,0)),255)); o=(n-q.width)//2; c.alpha_composite(q,(o,o)); return c.convert('RGB')
fit(180,NIGHT).save(f'{O}/apple-touch-icon.png',optimize=True); fit(64).save(f'{O}/favicon.png',optimize=True); fit(192).quantize(256,method=Image.Quantize.FASTOCTREE,dither=Image.Dither.FLOYDSTEINBERG).save(f'{O}/icon-192.png',optimize=True); fit(512).quantize(256,method=Image.Quantize.FASTOCTREE,dither=Image.Dither.FLOYDSTEINBERG).save(f'{O}/icon-512.png',optimize=True); fit(512,NIGHT,.80).quantize(256).save(f'{O}/icon-maskable-512.png',optimize=True)
fit(760).save(f'{O}/logo.webp',quality=84,method=6); fit(360).save(f'{O}/logo-small.webp',quality=82,method=6)
W,h=1200,630; bg=im.resize((W,W),Image.LANCZOS).crop((0,150,W,150+h)).filter(ImageFilter.GaussianBlur(46)); bg=Image.blend(bg,Image.new('RGB',(W,h),NIGHT),.55).convert('RGBA'); q=art.resize((606,606),Image.LANCZOS); bg.alpha_composite(q,((W-606)//2,12)); bg.convert('RGB').save(f'{O}/share.jpg',quality=86)
