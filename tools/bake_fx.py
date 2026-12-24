"""Bakes effect sprites: a small fluid simulation for flames, lit smoke puffs, leaves. Run: python3 tools/bake_fx.py"""
import numpy as np, os
from PIL import Image, ImageDraw, ImageFilter
out=os.path.join(os.path.dirname(__file__),'..','assets'); rng=np.random.default_rng(3)
# ---------- flames: 2D stable-fluid run, 64 frames, 8x8 sheet
S=160
def samp(a,y,x):
    y=np.clip(y,0,S-1.001); x=np.clip(x,0,S-1.001); i=y.astype(int); j=x.astype(int); f=y-i; g=x-j
    return a[i,j]*(1-f)*(1-g)+a[i+1,j]*f*(1-g)+a[i,j+1]*(1-f)*g+a[i+1,j+1]*f*g
Y,X=np.mgrid[0:S,0:S].astype(float)
ky=np.fft.fftfreq(S)[:,None]*2*np.pi; kx=np.fft.fftfreq(S)[None,:]*2*np.pi; k2=kx*kx+ky*ky; k2[0,0]=1
LP=np.exp(-(np.sqrt(kx*kx+ky*ky)/1.5)**4)
def project(u,v):
    U=np.fft.fft2(u)*LP; V=np.fft.fft2(v)*LP; d=(kx*U+ky*V)/k2; return np.real(np.fft.ifft2(U-kx*d)),np.real(np.fft.ifft2(V-ky*d))
u=np.zeros((S,S)); v=np.zeros((S,S)); T=np.zeros((S,S)); frames=[]
def nz(t,seed):
    r=np.random.default_rng(seed); s=np.zeros(S)
    for k in range(1,9): s+=np.sin(np.arange(S)/S*2*np.pi*k*1.3+r.random()*6.28+t*(r.random()-.5)*1.4)*r.random()/k**.5
    return s
NF=80; SUB=4
for f in range(200+NF*SUB):
    t=f*.05; base=np.exp(-((np.arange(S)-S/2)/(S*.25))**4); src=np.clip(base*(1.0+.45*nz(t,1)),0,1.7)
    for r in range(8,16): T[r]=np.maximum(T[r],src)
    v+=T*.30; 
    w=np.gradient(v,axis=1)-np.gradient(u,axis=0); aw=np.abs(w); gy,gx=np.gradient(aw); l=np.hypot(gx,gy)+1e-5
    u+=gy/l*w*.30; v+=-gx/l*w*.30
    u+=np.sin(Y*.05+t*.9)*.02; u,v=project(u,v)
    by=Y-v*.55; bx=X-u*.55; u,v,T=samp(u,by,bx)*.985,samp(v,by,bx)*.985,samp(T,by,bx)
    T=np.clip(T*.988-.0068-.010*(Y/S)**1.5,0,2); T[:, :3]=0; T[:, -3:]=0; T[-4:]=0; v[:4]=np.clip(v[:4],0,None)
    if f>=200 and (f-200)%SUB==0: frames.append(T[4:].copy())
F=np.array(frames); 
for i in range(16): a=i/16; F[i]=F[i]*a+F[64+i]*(1-a)
F=F[:64]; F/=np.percentile(F[F>.05],98); print('flame',F.shape,F.max())
sheet=np.zeros((1024,1024))
for i in range(64):
    im=Image.fromarray((np.clip(F[i][::-1],0,1)*255).astype('uint8')).resize((124,124),Image.LANCZOS)
    y,x=i//8*128+2,i%8*128+2; sheet[y:y+124,x:x+124]=np.asarray(im)
fl=Image.fromarray(sheet.astype('uint8')); fl.save(out+'/flame.jpg',quality=88)
# ---------- smoke puffs: 16 lit variants; R,G = surface normal, B = density
def fbm3(n,beta,seed):
    r=np.random.default_rng(seed); f=np.fft.fftfreq(n)*n; R=np.sqrt(f[:,None,None]**2+f[None,:,None]**2+f[None,None,:]**2); R[0,0,0]=1
    a=np.real(np.fft.ifftn(np.fft.fftn(r.standard_normal((n,n,n)))*R**(-beta/2)*(R>=2))); return a/a.std()
def gb(a,s):
    f=np.fft.fftfreq(a.shape[0]); g=np.exp(-2*(np.pi*s)**2*(f[:,None]**2+f[None,:]**2)); return np.real(np.fft.ifft2(np.fft.fft2(a)*g))
n=96; g=(np.arange(n)+.5)/n*2-1; Z,YY,XX=np.meshgrid(g,g,g,indexing='ij'); rad=np.sqrt(XX**2+YY**2+Z**2)
sheet=np.zeros((1024,1024,3),'uint8'); sheet[...,:2]=128
for i in range(16):
    a=fbm3(n,4.2,100+i); b=np.abs(fbm3(n,4.4,200+i)); d=np.clip((.62+.12*a-.09*b-rad)*2.6,0,1)
    d*=np.clip((.97-rad)*8,0,1)
    acc=np.cumsum(d,0)*.10; trans=np.exp(-acc); alpha=1-trans[-1]
    wgt=d*trans; ws=wgt.sum(0)+1e-6
    gy_=np.gradient(-d,axis=1); gx_=np.gradient(-d,axis=2); gz_=np.gradient(-d,axis=0)
    # smooth normal from depth
    depth=(wgt*Z).sum(0)/ws; depth=np.where(alpha>.02,depth,1)
    dd=gb(depth,2.2)
    ny,nx=np.gradient(dd,2/n); l=np.sqrt(nx*nx+ny*ny+1); nx/=l; ny/=l
    q=np.stack([nx*.5+.5,-ny*.5+.5,alpha],-1); im=Image.fromarray((np.clip(q,0,1)*255).astype('uint8')).resize((252,252),Image.BICUBIC).filter(ImageFilter.GaussianBlur(2.2))
    y,x=i//4*256+2,i%4*256+2; sheet[y:y+252,x:x+252]=np.asarray(im)
Image.fromarray(sheet).save(out+'/smoke.jpg',quality=88,subsampling=0)
# ---------- leaves: broadleaf cluster, needle/hedge cluster, palm frond
W=1024; im=Image.new('RGBA',(W*2,W),(0,0,0,0)); d=ImageDraw.Draw(im); r=np.random.default_rng(9)
def leaf(cx,cy,a,l,w,c):
    pts=[]
    for t in np.linspace(0,1,9): pts.append((l*t,w*np.sin(np.pi*t**.8)))
    for t in np.linspace(1,0,9): pts.append((l*t,-w*np.sin(np.pi*t**.8)))
    ca,sa=np.cos(a),np.sin(a); P=[(cx+x*ca-y*sa,cy+x*sa+y*ca) for x,y in pts]; d.polygon(P,fill=c); d.line([P[0],P[8]],fill=tuple(int(q*.8) for q in c[:3])+(255,),width=2)
for i in range(1500):
    t=i/1500; a=r.random()*6.283; q=np.sqrt(r.random())*.40*W*(1+.16*np.sin(a*5)+.1*np.sin(a*9+1)); cx,cy=W/2+np.cos(a)*q,W/2+np.sin(a)*q
    s=.42+.62*t*(.55+.45*r.random()); h=r.random(); c=(int((96+40*h)*s),int((140+26*h)*s),int((56+10*h)*s),255); leaf(cx,cy,r.random()*6.283,34+r.random()*26,8+r.random()*6,c)
# frond
x0=W*1.5
for i in range(70):
    t=i/69; y=W*.98-t*W*.93
    for s in(-1,1):
        L=W*.40*np.sin(np.pi*(.12+.86*t))**.7; g=.62+.38*r.random(); a=(-np.pi/2+s*(1.05-.55*t)); x=x0; c=(int(122*g),int(150*g),int(62*g),255)
        leaf(x,y,a+r.normal()*.05,L,7+r.random()*3,c)
d.line([x0,W*.99,x0,W*.05],fill=(150,150,90,255),width=9)
im=im.resize((1024,512),Image.LANCZOS)
# bleed colour under transparent pixels so mipmaps have no dark halo
a=np.asarray(im).astype(float); rgb=a[...,:3]; al=a[...,3:]; acc=rgb*al/255; wt=al/255; bl=rgb.copy()
for s in(2,4,8,16,32):
    A=np.stack([np.asarray(Image.fromarray(acc[...,k].astype('float32')).resize((1024//s,512//s),Image.BOX).resize((1024,512),Image.BILINEAR)) for k in range(3)],-1); Bw=np.asarray(Image.fromarray(wt[...,0].astype('float32')).resize((1024//s,512//s),Image.BOX).resize((1024,512),Image.BILINEAR))[...,None]
    fill=A/np.maximum(Bw,1e-4); m=(al[...,0]<8)&(Bw[...,0]>.01)&(bl.sum(-1)<6); bl[m]=fill[m]
o=np.concatenate([bl,al],-1).clip(0,255).astype('uint8'); Image.fromarray(o).save(out+'/leaves.png',optimize=True)
