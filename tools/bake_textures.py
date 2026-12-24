"""Bakes the game's surface textures. Everything here is made from scratch with noise and drawing.
Output: assets/surf_color.jpg (4x6 sheet of 512 px tiles, color) and assets/surf_detail.jpg (normal x, normal y, roughness).
Run: python3 tools/bake_textures.py"""
import numpy as np, os
from PIL import Image, ImageDraw, ImageFilter
N=512
rng=np.random.default_rng(7)
out=os.path.join(os.path.dirname(__file__),'..','assets')
fx=np.fft.fftfreq(N)[:,None]*N; fy=np.fft.fftfreq(N)[None,:]*N
R=np.sqrt(fx*fx+fy*fy); R[0,0]=1
Y,X=np.mgrid[0:N,0:N].astype(float)
def spec(beta,lo=1,hi=256,ax=1,ay=1):
    """tileable noise, normalised to 0..1"""
    r=np.sqrt((fx*ax)**2+(fy*ay)**2); r[0,0]=1
    f=np.fft.fft2(rng.standard_normal((N,N)))*r**(-beta/2)*((r>=lo)&(r<=hi))
    n=np.real(np.fft.ifft2(f)); n-=n.min(); return n/n.max()
def norm(a): a=a-a.min(); return a/max(a.max(),1e-9)
def eq(a):
    s=np.argsort(a.ravel()); o=np.empty(N*N); o[s]=np.linspace(0,1,N*N); return o.reshape(N,N)
def blur(a,s):
    g=np.exp(-2*(np.pi*s/N)**2*(fx*fx+fy*fy)); return np.real(np.fft.ifft2(np.fft.fft2(a)*g))
def worley(k,jit=1.0,seed=0,second=False):
    r=np.random.default_rng(seed); gx,gy=np.meshgrid(np.arange(k),np.arange(k),indexing='ij')
    px=(gx+0.5+(r.random((k,k))-.5)*jit); py=(gy+0.5+(r.random((k,k))-.5)*jit); idv=r.random((k,k))
    cx=Y/N*k; cy=X/N*k; ix=cx.astype(int); iy=cy.astype(int)
    d1=np.full((N,N),9.); d2=np.full((N,N),9.); ids=np.zeros((N,N))
    for a in(-1,0,1):
        for b in(-1,0,1):
            jx=(ix+a)%k; jy=(iy+b)%k
            dx=px[jx,jy]+(ix+a-jx)-cx; dy=py[jx,jy]+(iy+b-jy)-cy; d=np.hypot(dx,dy)
            m=d<d1; d2=np.where(m,d1,np.minimum(d2,d)); ids=np.where(m,idv[jx,jy],ids); d1=np.where(m,d,d1)
    return d1,d2,ids
def lerp(a,b,t): return a+(b-a)*t
def col(*c): return np.array(c,float)[None,None,:]/255
def mix(a,b,t): return a*(1-t[...,None])+b*t[...,None]
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
layers=[]
def add(name,c,h,rough,strength):
    """color 0..1, height in arbitrary units, roughness"""
    gx=(np.roll(h,-1,1)-np.roll(h,1,1))*strength; gy=(np.roll(h,-1,0)-np.roll(h,1,0))*strength
    l=np.sqrt(gx*gx+gy*gy+1); nx=-gx/l; ny=gy/l
    rough=np.broadcast_to(rough,(N,N))
    layers.append((name,np.clip(c,0,1),np.stack([nx*.5+.5,ny*.5+.5,np.clip(rough,0,1)],-1)))
F=spec(1.6); G=spec(2.4); H=spec(3); fine=spec(.6,20,256); W=spec(2.2,2,40)
def asphalt(base,wear,patch):
    d1,d2,ids=worley(110,1,3); d3,_,id3=worley(64,1,9)
    ag=np.clip(1-d1*1.5,0,1); h=ag*.7+fine*.5
    c=np.ones((N,N,3))*base*(.72+.35*ids[...,None])
    c=c*(.86+.28*G[...,None]); c+=((id3>.93)*(d3<.35))[...,None]*.10
    # cracks
    w=X/N*6+(H-.5)*3; e,e2,_=worley(4,1,21); warp=blur(rng.standard_normal((N,N)),2)
    dd=np.abs(e2-e+warp*.25); cr=ss(.022,.0,dd)*wear*ss(.42,.6,W)
    c*=(1-.7*cr[...,None]); h-=cr*1.2
    if patch:
        p=ss(.55,.75,spec(3.0,1,10)); c=mix(c,c*.84,p)
    return c,h
c,h=asphalt(.30,.9,False); add('asphalt',c*col(250,251,255),h,.88-.1*G,1.3)
c,h=asphalt(.37,1,True); add('lot',c*col(252,250,246),h,.9,1.3)
def slabs(k,gap,rough=.86,tone=.60):
    u=(X/N*k)%1; v=(Y/N*k)%1; e=np.minimum(np.minimum(u,1-u),np.minimum(v,1-v))/k
    j=ss(gap,gap*.25,e); ix=(X/N*k).astype(int); iy=(Y/N*k).astype(int); t=np.random.default_rng(5).random((k,k))[iy,ix]
    c=np.ones((N,N,3))*(tone+.07*(t-.5)+.13*(G-.5)+.05*(fine-.5))[...,None]*col(255,250,240)
    st=ss(.6,.85,W); c*=1-.12*st[...,None]; c=mix(c,c*.35,j)
    edge=ss(gap*3,gap,e); c*=1-.08*edge[...,None]
    return c,-j*3+fine*.35-edge*.6,rough
c,h,r=slabs(2,.008); add('sidewalk',c,h,r,1.0)
c=np.ones((N,N,3))*(.55+.16*(G-.5)+.06*(fine-.5))[...,None]*col(255,251,243); pits=ss(.86,.95,eq(spec(.8,30,200)))
c*=1-.18*pits[...,None]; add('concrete',c,fine*.5-pits,.88,.9)
# grass: many short blades
im=Image.new('RGB',(N*2,N*2),(52,74,28)); dr=ImageDraw.Draw(im); r2=np.random.default_rng(2)
hh=Image.new('L',(N*2,N*2),60); dh=ImageDraw.Draw(hh)
for i in range(52000):
    x,y=r2.random(2)*N*2; a=r2.random()*6.283; l=6+r2.random()*13; t=i/52000
    g=.55+.55*t*r2.random(); hue=r2.random(); cc=(int((74+44*hue)*g),int((104+22*hue)*g),int((38+10*hue)*g))
    x2,y2=x+np.cos(a)*l,y+np.sin(a)*l
    for ox in(-N*2,0,N*2):
        for oy in(-N*2,0,N*2):
            if -20<x+ox<N*2+20 and -20<y+oy<N*2+20:
                dr.line([x+ox,y+oy,x2+ox,y2+oy],fill=cc,width=2); dh.line([x+ox,y+oy,x2+ox,y2+oy],fill=int(60+190*t),width=2)
c=np.asarray(im.resize((N,N),Image.LANCZOS),float)/255; h=np.asarray(hh.resize((N,N),Image.LANCZOS),float)/255
c=c*(.8+.4*G[...,None]); dry=ss(.6,.95,W); c=mix(c,c*col(255,235,200)*1.15,dry*.5); lum=c.mean(-1,keepdims=True); c=(c*.72+lum*col(255,240,205)*.36)*1.22; add('grass',c,h,.95,1.6)
def brick(rows,cols,base,var,mortar,seed):
    v=Y/N*rows; ro=v.astype(int); u=X/N*cols+(ro%2)*.5; co=np.floor(u).astype(int)%cols
    fu=u%1; fv=v%1; bw=1/cols; bh=1/rows
    eu=np.minimum(fu,1-fu)*bw*N; ev=np.minimum(fv,1-fv)*bh*N; e=np.minimum(eu,ev)+ (fine-.5)*1.2
    m=ss(2.1,1.1,e); rr=np.random.default_rng(seed); t=rr.random((rows,cols)); t2=rr.random((rows,cols)); T=t[ro%rows,co]; T2=t2[ro%rows,co]
    c=base*(1+(T-.5)*var)[...,None]; c=mix(c,c*col(190,170,165),(T2>.86)*.6); c*=(.82+.36*F[...,None]); c=mix(c,mortar*(.85+.3*fine[...,None]),m)
    return c*(.9+.2*G[...,None]),(1-m)*2+fine*.4,.9
c,h,r=brick(24,8,col(142,72,54),.42,col(168,158,146),3); add('brickred',c,h,r,1.2)
c,h,r=brick(24,8,col(172,142,108),.3,col(186,178,164),8); add('bricktan',c,h,r,1.2)
c=np.ones((N,N,3))*(.86+.10*(G-.5)+.05*(fine-.5))[...,None]; st=ss(.55,.95,spec(2,1,60,ax=.12,ay=1)); c*=1-.09*st[...,None]; add('stucco',c,F*1.6+fine*.6,.93,1.3)
v=(Y/N*12)%1; sh=ss(.0,.07,v); hb=v; c=np.ones((N,N,3))*(.88+.06*(G-.5))[...,None]; c*=(.62+.38*ss(0,.10,1-v))[...,None]
gr=spec(1.4,4,256,ax=6,ay=.5); c*=(.95+.08*gr)[...,None]; add('siding',c,-(v)*5*1.0+gr*.3,.78,.5)
# shingles
rows,cols=14,10; vv=Y/N*rows; ro=vv.astype(int); rs=np.random.default_rng(4); off=rs.random(rows)[ro%rows]; u=X/N*cols+off; co=np.floor(u).astype(int)%cols; fu=u%1; fv=vv%1
T=rs.random((rows,cols))[ro%rows,co]; T3=rs.random((rows,cols))[ro%rows,co]
gap=ss(.035,.012,np.minimum(fu,1-fu))*(fv>.15); low=ss(.88,1,fv)
c=np.ones((N,N,3))*(.40+.24*(T-.5)+.22*(fine-.5))[...,None]*mix(col(255,246,236)*np.ones((N,N,3)),col(232,238,250),T3); c*=(1-.55*gap-.45*low)[...,None]*(.85+.3*G[...,None])
add('shingle',c,fv*3-gap*2+fine*1.2-low*2,.93,1.0)
# gravel roof
d1,d2,ids=worley(70,1,31); c=np.ones((N,N,3))*(.36+.34*ids*ids)[...,None]*mix(col(255,248,236)*np.ones((N,N,3)),col(225,232,244),(ids*7)%1); c*=(1-.65*ss(.35,.7,d1))[...,None]; c*=(.78+.4*G[...,None])
add('gravel',c,np.sqrt(np.clip(1-d1*1.3,0,1))*3,.95,1.0)
# roof membrane with taped seams, dirt and ponding
s=np.abs(((X/N*2)%1)-.5)*N/2; seam=ss(6,4.5,s); s2=np.abs(((Y/N)%1)-.5)*N; seam2=ss(6,4.5,s2)
c=np.ones((N,N,3))*(.66+.12*(G-.5)+.04*(fine-.5))[...,None]*col(250,250,246); pond=ss(.55,.9,W); c=mix(c,c*col(198,186,164),pond*.55); c*=(1-.10*np.maximum(seam,seam2))[...,None]
edge=np.maximum(ss(1.4,.4,np.abs(s-6)),ss(1.4,.4,np.abs(s2-6))); c*=(1-.3*edge)[...,None]; add('membrane',c,np.maximum(seam,seam2)*1.5+fine*.3,.8,.8)
# corrugated wall/roof
p=np.sin(X/N*2*np.pi*20); c=np.ones((N,N,3))*(.74+.10*p+.05*(G-.5))[...,None]; st=ss(.62,1,spec(1.8,1,120,ax=.08,ay=1)); c=mix(c,c*col(168,112,76),st*.5)
for k in range(2):
    yy=np.abs(Y-(k+.5)*N/2); c*=(1-.35*ss(2,1,np.abs(yy)))[...,None]
add('corrugated',c,p*4,.55+.3*st,.8)
# standing seam
u=(X/N*6)%1; rb=ss(.05,.03,np.minimum(u,1-u)); c=np.ones((N,N,3))*(.72+.06*(G-.5)+.16*rb)[...,None]; c*=(1-.3*ss(.09,.05,np.minimum(u,1-u))*(1-rb))[...,None]; add('seam',c,rb*5,.45+.15*G,1)
# planks
rows=10; v=(X/N*rows); ro=v.astype(int); fv=v%1; rr=np.random.default_rng(6); T=rr.random(rows)[ro]; g1=spec(1.6,3,256,ax=.12,ay=3); g=np.take_along_axis(g1,((Y+T*300).astype(int)%N),0)
gp=ss(.05,.015,np.minimum(fv,1-fv)); c=mix(col(150,112,76)*np.ones((N,N,3)),col(94,66,42),g)*(.8+.4*T[...,None]); c*=(1-.75*gp)[...,None]; add('planks',c,-gp*3+g*.8,.82,1)
# clay barrel tiles
u=(X/N*14)%1; v=(Y/N*8)%1; ci=(X/N*14).astype(int); ri=(Y/N*8).astype(int); T=np.random.default_rng(8).random((8,14))[ri,ci]; p=np.sin(u*np.pi)
c=col(176,92,58)*(.72+.5*T[...,None]); c*=(.45+.62*p)[...,None]; c*=(1-.5*ss(.9,1,v))[...,None]*(.85+.3*F[...,None]); add('clay',c,p*6+v*3,.85,.8)
c=np.ones((N,N,3))*(.90+.05*(G-.5)+.02*(fine-.5))[...,None]; add('paint',c,fine*.12,.6,.5)
# window: one window per tile, frame drawn, blinds and curtains, reflection gradient
def window(kind):
    S=2; im=Image.new('RGB',(N*S,N*S),(24,30,36)); d=ImageDraw.Draw(im); n=N*S
    for y in range(n):
        t=y/n; d.line([0,y,n,y],fill=(int(30+26*(1-t)),int(38+32*(1-t)),int(46+40*(1-t))))
    if kind==0:
        for y in range(int(n*.05),int(n*.46),22): d.rectangle([0,y,n,y+15],fill=(150,146,136)); d.line([0,y+16,n,y+16],fill=(70,68,64),width=5)
        for s in(0,1):
            for i in range(9):
                x=i*n*.024; b=120+(i%3)*22; xx=x if s==0 else n-x-n*.024
                d.rectangle([xx,0,xx+n*.024,n],fill=(b,b-8,b-20))
    a=np.asarray(im.filter(ImageFilter.GaussianBlur(2)).resize((N,N),Image.LANCZOS),float)/255
    # sky reflection streak
    s=ss(.35,.5,(X+Y*.6)/N%1.6)*ss(.8,.6,(X+Y*.6)/N%1.6); a=a+s[...,None]*.10*col(190,215,240)
    return a
c=window(0); add('window',c,np.zeros((N,N)),.12+.05*G,0)
c=window(1)*.85; sh=ss(.55,.6,W); c=c+sh[...,None]*.03; add('glass',c,np.zeros((N,N)),.08,0)
# rail ballast
d1,d2,ids=worley(34,1,41); c=np.ones((N,N,3))*(.24+.30*ids)[...,None]*mix(col(255,244,230)*np.ones((N,N,3)),col(215,224,240),(ids*5)%1); c*=(1-.8*ss(.35,.75,d1))[...,None]*(.75+.4*F[...,None]); add('ballast',c,np.clip(1-d1*1.25,0,1)*5,.95,1.0)
c=mix(col(86,64,44)*np.ones((N,N,3)),col(48,34,24),F); d1,_,ids=worley(60,1,44); c*=(.75+.5*ids[...,None]); add('mulch',c,(1-d1)*2+fine,.97,1.2)
ru=ss(.5,.85,W); c=mix(np.ones((N,N,3))*.62*(.9+.2*G[...,None]),col(120,66,38)*(.6+.8*F[...,None]),ru); add('rust',c,-ru*.6+fine*ru*1.5,.5+.4*ru,1)
v=(Y/N*16)%1; p=np.sin(v*np.pi); c=np.ones((N,N,3))*(.62+.28*p+.05*(G-.5))[...,None]; c*=(1-.4*ss(.08,0,v))[...,None]; add('rollup',c,p*5,.5,.8)
# paneled door
im=Image.new('L',(N,N),200); d=ImageDraw.Draw(im)
for (a,b,c1,d1_) in((.14,.08,.45,.42),(.55,.08,.86,.42),(.14,.5,.45,.92),(.55,.5,.86,.92)): d.rectangle([a*N,b*N,c1*N,d1_*N],fill=120); d.rectangle([a*N+18,b*N+18,c1*N-18,d1_*N-18],fill=190)
hh=np.asarray(im.filter(ImageFilter.GaussianBlur(3)),float)/255; c=np.ones((N,N,3))*(.55+.45*hh+.04*(g-.5))[...,None]; add('door',c,hh*14,.55,.8)
assert len(layers)==24,len(layers)
A=Image.new('RGB',(2048,3072)); B=Image.new('RGB',(2048,3072))
for i,(n,c,d) in enumerate(layers):
    p=((i%4)*N,(i//4)*N); A.paste(Image.fromarray((c*255).astype('uint8')),p); B.paste(Image.fromarray((np.clip(d,0,1)*255).astype('uint8')),p); print(i,n,c.mean().round(3))
A.save(out+'/surf_color.jpg',quality=88); B.save(out+'/surf_detail.jpg',quality=80,subsampling=0)
A.resize((1024,1536)).save('/tmp/surf.png')
