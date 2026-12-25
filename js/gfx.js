// Shared rendering pieces: the surface material (one material for the whole city), sky light, and mesh helpers.
import * as THREE from 'three';

export const TILE = { asphalt: [0, 5], lot: [1, 6], sidewalk: [2, 3], concrete: [3, 4], rock: [3.25, 4], grass: [4, 4.5], brickred: [5, 2], bricktan: [6, 2], stucco: [7, 3], siding: [8, 2.4], shingle: [9, 3], gravel: [10, 3.4], membrane: [11, 7], corrugated: [12, 3], seam: [13, 2.6], planks: [14, 2], clay: [15, 2.6], paint: [16, 2], window: [17, 1], glass: [18, 3], ballast: [19, 2.6], mulch: [20, 2], rust: [21, 3], rollup: [22, 3], door: [23, 1] };

const imgFrom = src => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error('Could not load a picture')); im.src = src; });
export async function loadImage(url) { // read the file first, so its pixels stay usable inside any page frame
  try { const r = await fetch(url); if (!r.ok) throw 0; const u = URL.createObjectURL(await r.blob()); try { return await imgFrom(u); } finally { setTimeout(() => URL.revokeObjectURL(u), 1000); } } catch (e) { return imgFrom(url); }
}
export function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
export function canvasTex(c, { srgb = true, repeat = false, aniso = 4 } = {}) { const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; return t; }

function sheetToArray(img, srgb, aniso) {
  const N = 512, cols = 4, L = 24, data = new Uint8Array(N * N * 4 * L), c = canvas(N, N), x = c.getContext('2d', { willReadFrequently: true });
  for (let l = 0; l < L; l++) {
    x.drawImage(img, (l % cols) * N, (l / cols | 0) * N, N, N, 0, 0, N, N); const d = x.getImageData(0, 0, N, N).data;
    for (let y = 0; y < N; y++) data.set(d.subarray(y * N * 4, (y + 1) * N * 4), (l * N + (N - 1 - y)) * N * 4);
  }
  const t = new THREE.DataArrayTexture(data, N, N, L); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}

export async function loadAssets(progress = () => {}) {
  const names = ['surf_color.jpg', 'surf_detail.jpg', 'flame.jpg', 'smoke.jpg', 'leaves.png']; let n = 0;
  const im = await Promise.all(names.map(f => loadImage('assets/' + f).then(i => { progress(++n / names.length); return i; })));
  const tex = (i, srgb) => { const t = new THREE.Texture(i); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; return t; };
  const leaves = tex(im[4], true); leaves.anisotropy = 4;
  return { surf: sheetToArray(im[0], true, 8), detail: sheetToArray(im[1], false, 4), flame: tex(im[2], false), smoke: tex(im[3], false), leaves };
}

export function surfaceMaterial(A) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 1 }); m.defines.LK_SURF = '';
  const blank = canvas(4); const bx = blank.getContext('2d'); bx.fillStyle = '#fff'; bx.fillRect(0, 0, 4, 4);
  const U = m.userData.u = { uCutId: { value: new THREE.Vector4(-9, -9, -9, -9) }, uCutY: { value: new THREE.Vector4() }, uEye: { value: new THREE.Vector4() }, uEyeH: { value: 0 }, uSurf: { value: A.surf }, uDetail: { value: A.detail }, uMacro: { value: canvasTex(blank) }, uMX: { value: new THREE.Vector4(0, 0, 1 / 100, 1 / 100) }, uWet: { value: 0 }, uTime: { value: 0 }, uLit: { value: 0 }, uSnow: { value: 0 }, uFine: { value: 1 }, uMirT: { value: canvasTex(blank) }, uMirM: { value: new THREE.Matrix4() }, uMirK: { value: 0 }, uSeaY: { value: -99 }, uSunC: { value: new THREE.Color(0) } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float layer; attribute float emis; attribute float bid; uniform vec4 uCutId; uniform vec4 uCutY; uniform vec4 uEye; uniform float uEyeH; attribute vec2 suv; varying vec2 vS; varying float vL; varying float vE; varying vec3 vW; varying vec3 vWN; float inWay(vec3 b){ vec2 A=uEye.xy,F=uEye.zw,d=F-A; float L=max(.01,length(d)); vec2 u=d/L,q=b.xz-A; float f=dot(q,u),lat=abs(q.x*u.y-q.y*u.x),hy=uEyeH*(1.-f/L); return uEyeH>0.?smoothstep(4.4,2.6,lat)*smoothstep(2.5,5.,L-f)*smoothstep(-5.,-2.,f)*smoothstep(12.,8.5,hy):0.; }')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvS=suv; vL=layer; vE=emis; vW=(modelMatrix*vec4(transformed,1.)).xyz; vWN=mat3(modelMatrix)*normal; if(bid>.5) transformed.y-=dot(step(abs(uCutId-bid),vec4(.5)),uCutY);\n#ifdef USE_INSTANCING\ntransformed.y-=10.*inWay(instanceMatrix[3].xyz);\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
precision highp sampler2DArray; uniform sampler2DArray uSurf; uniform sampler2DArray uDetail; uniform sampler2D uMacro; uniform vec4 uMX; uniform float uWet; uniform float uTime; uniform float uLit; uniform float uSnow; uniform float uFine;
uniform sampler2D uMirT; uniform mat4 uMirM; uniform float uMirK,uSeaY; uniform vec3 uSunC;
varying vec2 vS; varying float vL; varying float vE; varying vec3 vW; varying vec3 vWN; vec3 sD; float puddle; float hP;
#define lkSnow uSnow

float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+1.),f.x),f.y); }
float wy(vec2 p,float t){ vec2 i=floor(p),f=fract(p); float d=1.5; for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 g=vec2(x,y),o=vec2(vn((i+g)*7.31+3.),vn((i+g)*5.17+31.)); o=.5+.42*sin(t+6.2831*o*2.); d=min(d,length(g+o-f)); } return d; } 
float cst(vec2 p,float t){ p+=.22*vec2(sin(p.y*2.1+t*.9),cos(p.x*1.9-t*.8)); float a=wy(p*.9,t*1.1),b=wy(p*1.45+7.,t*1.4); return pow(a,3.2)*.75+pow(min(a,b*1.25),3.)*1.6; }
vec3 room; float isRoom;
vec3 roomLook(vec3 P,vec3 N,float sd){ // a real room behind the pane: follow the line of sight in through the glass to whatever it meets
  vec3 dx=dFdx(P),dy=dFdy(P); vec2 a=dFdx(vS),b=dFdy(vS); float det=a.x*b.y-a.y*b.x; if(abs(det)<1e-14) return vec3(.05); vec3 T=(dx*b.y-dy*a.y)/det,B=(dy*a.x-dx*b.x)/det; float W=length(T),H=length(B); T/=W; B/=H;
  vec3 d=normalize(P-cameraPosition),r=vec3(dot(d,T),dot(d,B),max(.03,-dot(d,N))); r.x+=r.x<0.?-1e-4:1e-4; r.y+=r.y<0.?-1e-4:1e-4; float shop=step(2.4,W),D=mix(3.6,4.8,shop); vec3 o=vec3(vS.x*W,vS.y*H,0.),lo=vec3(-.8,-.35,0.),hi=vec3(W+.8,H+.30,D); vec3 t3=(mix(lo,hi,step(0.,r))-o)/r; float t=min(t3.x,min(t3.y,t3.z)); vec3 q=o+r*t;
  vec3 wc=mix(mix(vec3(.74,.70,.62),vec3(.58,.66,.70),step(.4,sd)),vec3(.72,.58,.48),step(.75,sd)),c;
  if(t==t3.z||t==t3.x){ vec2 w=vec2(t==t3.z?q.x:q.z,q.y-lo.y); c=wc*(t==t3.x?.82:1.); float sh=step(.28,w.y)*step(w.y,2.05); if(shop>.5||fract(sd*7.)>.55){ vec2 g=vec2(w.x*7.,w.y/.42),id=floor(g),f=fract(g); float it=step(.10,f.x)*step(f.x,.90)*step(.12,f.y)*step(f.y,.50+.38*h21(id+sd*9.)); vec3 ic=.25+.75*vec3(h21(id+1.),h21(id+2.7),h21(id+5.1)); c=mix(c,mix(vec3(.20,.15,.11),ic,it),sh); } else { float pic=step(1.0,w.y)*step(w.y,1.65)*step(.18,fract(w.x*.62+sd))*step(fract(w.x*.62+sd),.62); c=mix(c,vec3(.24,.34,.42)+.35*vn(w*5.+sd*30.),pic); c*=1.-.45*step(w.y,.10); } }
  else if(r.y>0.){ vec2 f=abs(fract(q.xz/vec2(1.5,1.3))-.5); c=mix(vec3(.72),vec3(2.4,2.3,2.0),step(f.x,.34)*step(f.y,.10)); }
  else { float pl=floor(q.z*7.); c=mix(vec3(.36,.24,.15),vec3(.44,.42,.40),step(.5,fract(sd*3.)))*(.80+.4*h21(vec2(pl,floor(q.x*.8+h21(vec2(pl,3.))*5.)))); }
  float ty=(.42-o.y)/r.y; if(r.y<0.&&ty>0.&&ty<t){ vec3 k=o+r*ty; vec2 cs=vec2(1.7,1.55),id=floor((k.xz-vec2(0.,.55))/cs),f=(fract((k.xz-vec2(0.,.55))/cs)-.5)*cs; float has=step(.55,k.z)*step(.22,h21(id+sd*13.)); vec2 e=abs(f)-vec2(.62,.36); float m=has*step(max(e.x,e.y),0.); vec3 tc=mix(vec3(.50,.33,.20),vec3(.82,.80,.76),step(.5,fract(sd*5.))); float pp=step(abs(f.x-.18),.15)*step(abs(f.y+.06),.10),mo=step(abs(f.x+.20),.22)*step(abs(f.y-.16),.05); tc=mix(tc,vec3(.95),pp); tc=mix(tc,vec3(.05,.06,.07),mo); c=mix(c*(1.-.35*has*step(max(e.x-.18,e.y-.18),0.)),tc,m); }
  return c*(.62+.38*smoothstep(lo.y,hi.y,q.y))*(1.-.45*q.z/D); }
void wallDetail(float lay,vec3 P,vec3 N,inout vec3 c,inout vec3 d){ // weather on walls: dirt splashed up from the pavement, rain runs, sun fade, odd bricks, patched plaster
  float u=P.x*N.z-P.z*N.x+(P.x*N.x+P.z*N.z)*.37,y=P.y; vec3 nw=fwidth(N); if(nw.x+nw.z>.004) u=vS.x*3.; vec2 q=vec2(u,y); float big=vn(q*.19+4.)*.6+vn(q*.53+17.)*.4; float run=vn(vec2(u*3.1,y*.16+vn(q*.4)*.8))*.62+vn(vec2(u*9.7,y*.33))*.38;
  float mas=lay==5.||lay==6.?1.:0.,pl=lay==7.?1.:0.;
  if(mas>.5){ float row=floor(vS.y*24.); vec2 id=vec2(floor(vS.x*8.+mod(row,2.)*.5),row); float r=h21(id+.5),fd=1.-smoothstep(.18,.55,fwidth(vS.x*8.)); c*=mix(1.,.72+.50*r,fd); c=mix(c,c*vec3(.52,.50,.55),fd*step(.93,h21(id+31.))); if(uFine>.9){ float salt=smoothstep(.60,.80,vn(q*.42+51.))*smoothstep(.35,.7,vn(q*2.7)); c=mix(c,vec3(dot(c,vec3(.4)))+.10,salt*.34); } }
  if(pl>.5) c*=.90+.18*vn(q*2.1); if(pl>.5&&uFine>.9){ float px=fwidth(u)+fwidth(y); float cr=abs(vn(q*vec2(.55,.42)+vn(q*1.7)*.35+9.)-.5)/.5; float line=(1.-smoothstep(.012,.022+px*.5,cr))*smoothstep(.50,.66,vn(q*.21+77.))*(1.-smoothstep(.02,.10,px)); c*=1.-.55*line; vec2 pc=vec2(6.3,4.1),id=floor(q/pc); float h=h21(id+5.); if(h<.24){ vec2 e=abs(q-(id+.3+.4*vec2(h21(id+1.),h21(id+2.)))*pc)-vec2(.5+.9*h21(id+3.),.35+.6*h21(id+4.)); float sd=length(max(e,0.))+min(max(e.x,e.y),0.)-.18+(vn(q*2.4)-.5)*.32; float in1=1.-smoothstep(-.03,.03+px,sd); c=mix(c,c*(h<.13?1.10:.86),in1); d.b=mix(d.b,.98,in1*.5); } }
  if(lay==12.||lay==22.){ float ru=smoothstep(.60,.90,vn(vec2(u*3.1+vn(q*3.7)*.5,y*.22+3.))*.6+vn(q*4.3+8.)*.25+vn(q*11.)*.15); c=mix(c,vec3(.21,.095,.045)*(.6+.8*vn(q*9.)),ru*.40); }
  c*=mix(1.,.76+.36*big,.85); c=mix(c,c*vec3(.60,.57,.52),smoothstep(.52,.80,run)*.62); float sp=1.-smoothstep(.0,.55+.85*vn(vec2(u*1.3,2.)),y); c=mix(c,c*vec3(.50,.47,.42),sp*(.55+.45*vn(q*4.))*.85*step(-.3,y)); d.b=mix(d.b,min(1.,d.b+.12),sp); }
void groundDetail(float lay,vec2 p,inout vec3 c,inout vec3 d){ // years of wear, worked out from the place on the map, so nothing repeats
  if(lay<1.5){ float px=length(fwidth(p)); float a=vn(p*.09)*.6+vn(p*.31+7.)*.4; c*=.80+.42*a;
    vec2 cs=vec2(15.,11.),id=floor(p/cs); float r=h21(id+3.7); if(r<.42){ vec2 q=p-(id+vec2(.3+.4*h21(id+1.3),.3+.4*h21(id+8.1)))*cs; vec2 hs=vec2(.7+2.2*h21(id+2.9),.5+1.1*h21(id+5.5)); vec2 e=abs(q)-hs+.12; float sd=length(max(e,0.))+min(max(e.x,e.y),0.)-.12+(vn(p*3.)-.5)*.05; float in1=1.-smoothstep(-px,px,sd); c=mix(c,c*(r<.26?.58:1.30),in1*.9); float rim=1.-smoothstep(.03,.05+px,abs(sd)); c*=1.-.34*rim; d.b=mix(d.b,.62,rim*.7); }
    vec2 w=p+vec2(vn(p*.35),vn(p*.35+19.))*3.2; float l=abs(vn(w*.085+3.)-.5)/.085; float seal=(1.-smoothstep(.05,.09+px,l*.9))*smoothstep(.45,.62,vn(p*.06+31.)); c*=1.-.58*seal; d.b=mix(d.b,.45,seal*.8);
    vec2 oi=floor(p/3.1); float o=h21(oi+61.); if(o<.30){ vec2 q=p-(oi+.25+.5*vec2(h21(oi+.7),h21(oi+9.2)))*3.1; float rr=.10+.42*h21(oi+4.4); float k=1.-smoothstep(rr*.35,rr,length(q)+(vn(p*5.)-.5)*.22); c*=1.-.45*k; d.b=mix(d.b,.5,k*.6); } }
  else if(lay<2.5){ vec2 id=floor(vS*2.); c*=.86+.22*h21(id+.5); c*=mix(vec3(1.),vec3(1.05,1.,.93),h21(id+7.)); c*=.88+.2*vn(p*.23); vec2 g=floor(p/.9); float o=h21(g+17.); if(o<.22){ float k=1.-smoothstep(.02,.055,length(p-(g+.2+.6*vec2(h21(g+1.),h21(g+2.)))*.9)); c*=1.-.45*k; } }
  else if(lay==3.){ vec2 cs=vec2(4.6,4.6),g=p/cs,id=floor(g),f=(fract(g)-.5)*cs; float px=length(fwidth(p)); c*=.86+.24*h21(id+2.3); c*=mix(vec3(1.05,1.,.93),vec3(.95,1.,1.04),h21(id+9.)); c*=.84+.30*(vn(p*.16)*.6+vn(p*.7+4.)*.4);
    vec2 e=cs*.5-abs(f); float j=min(e.x,e.y); float jn=1.-smoothstep(.018,.035+px,j); c*=1.-.58*jn/(1.+px*9.); d.b=mix(d.b,.98,jn); c*=1.-.16*(1.-smoothstep(.0,.35,j))*vn(p*2.+3.);
    if(uFine>.9){ float cr=abs(vn(p*vec2(.33,.41)+vn(p*1.3)*.5+61.)-.5)/.37; float ln=(1.-smoothstep(.010,.020+px*.6,cr))*step(.55,h21(id+41.)); c*=1.-.55*ln; } float st=smoothstep(.62,.80,vn(p*.27+13.)*.7+vn(p*1.9)*.3); c*=1.-.40*st; d.b=mix(d.b,.55,st*.5); vec2 oi=floor(p/2.7); float o=h21(oi+61.); if(o<.20){ vec2 q=p-(oi+.25+.5*vec2(h21(oi+.7),h21(oi+9.2)))*2.7; float k=1.-smoothstep(.06,.12+.34*h21(oi+4.4),length(q)+(vn(p*6.)-.5)*.2); c*=1.-.5*k; } }
  else if(lay==10.){ float a=vn(p*.11)*.6+vn(p*.4+3.)*.4; c*=.66+.62*a; c*=mix(vec3(1.10,1.,.86),vec3(.94,1.,1.02),vn(p*.06+20.)); float wt=vn(p*.05+70.); float tr=abs(fract((p.y+vn(p*.09)*5.)*.16+.5)-.5)/.16; float rut=(1.-smoothstep(.10,.30,abs(tr-.85)))*smoothstep(.45,.6,wt); c*=1.-.30*rut; }
  else if(lay==13.&&vL-lay>.05){ vec2 pn=vec2(floor(p.x*.98),floor(p.y*.12+h21(vec2(floor(p.x*.98),2.))*3.)); c*=.86+.24*h21(pn+.7); c*=.80+.36*vn(p*vec2(1.6,.22)+5.); float ru=smoothstep(.60,.82,vn(p*vec2(.9,.16)+33.)*.7+vn(p*3.1)*.3); c=mix(c,vec3(.20,.085,.035)*(.6+.8*vn(p*5.)),ru*.55); d.b=mix(d.b,.92,ru*.6); }
  else if(lay==4.){ float a=vn(p*.07)*.65+vn(p*.22+5.)*.35,b=vn(p*.9+2.)*.6+vn(p*2.7)*.4; c*=mix(vec3(.66,.78,.62),vec3(1.30,1.16,.88),smoothstep(.25,.78,a)); c*=.72+.56*b; float bare=smoothstep(.70,.86,vn(p*.16+40.)*.75+b*.25); c=mix(c,vec3(.16,.115,.07)*(.7+.6*b),bare*.6); }
  else if(lay==20.){ c*=.78+.44*vn(p*.4); } }`)
      .replace('#include <map_fragment>', `
float lay=floor(vL+.5); vec4 sC=texture(uSurf,vec3(vS,lay)); sD=texture(uDetail,vec3(vS,lay)).xyz; float up=smoothstep(.55,.9,normalize(vWN).y); puddle=0.;
vec3 big=texture(uSurf,vec3(vW.xz*.021+vW.y*.013,3.)).rgb; sC.rgb*=mix(1.,big.g/.27,.35*(lay<16.?1.:0.));
if(vL-lay>.2){ vec2 a=vec2(vW.x+vW.z*.62,vW.y+vW.z*.21); float s1=vn(vec2(a.x*.22+vn(a*.5)*1.2,a.y*1.5)),s2=vn(a*vec2(.9,2.6)+11.),s3=vn(a*6.3); float cr=abs(vn(a*vec2(.75,.55)+27.)-.5)*2.; sC.rgb*=(.58+.55*s1)*(.74+.52*s2)*(.86+.28*s3)*mix(.48,1.,smoothstep(.0,.10,cr)); sC.rgb*=mix(vec3(1.06,1.,.92),vec3(.92,.98,1.05),s1); float e=.09; vec2 g=vec2(vn((a+vec2(e,0.))*vec2(.9,2.6)+11.)-s2,vn((a+vec2(0.,e))*vec2(.9,2.6)+11.)-s2)*2.2+vec2(vn((a+vec2(.03,0.))*6.3)-s3,vn((a+vec2(0.,.03))*6.3)-s3)*1.3; sD.xy=clamp(sD.xy-g*.5,.08,.92); float moss=up*smoothstep(.42,.72,vn(vW.xz*.7+3.)); sC.rgb=mix(sC.rgb,vec3(.085,.11,.035)*(.7+.6*s3),moss*.45); }
float l0=dot(sC.rgb,vec3(.33))+.02; if(uFine>.5&&abs(normalize(vWN).y)<.35&&vL-lay<.05&&(lay==3.||(lay>4.5&&lay<8.5)||lay==12.||lay==14.||lay==22.)) wallDetail(lay,vW,normalize(vec3(vWN.x,0.,vWN.z)),sC.rgb,sD);
if(uFine>.5&&up>.5&&(lay<4.5||lay==10.||lay==20.||lay==13.)) groundDetail(lay,vW.xz,sC.rgb,sD);
hP=clamp((dot(sC.rgb,vec3(.33))+.02)/l0,.3,1.6); if(uFine>.5){ sD.b=clamp(sD.b+(vn(vW.xz*.9+vW.y*1.7)-.5)*.16+(hP-1.)*-.10,.05,1.); if(lay<.5&&up>.5) sD.b=clamp(sD.b-.16*smoothstep(.5,.8,vn(vW.xz*vec2(.12,.5)+8.)),.05,1.); }
isRoom=0.; if(lay==14.&&vL-lay>.05){ vec2 b=vec2(vS.x*5.,vS.y*2.2); float g=abs(vn(vec2(b.x+vn(b*1.3)*1.1,b.y*.55))-.5)*2.,h=vn(b*vec2(3.,2.2)+7.); sC.rgb=mix(vec3(.055,.045,.036),vec3(.235,.195,.155),smoothstep(.05,.60,g))*(.65+.7*h); sC.rgb=mix(sC.rgb,vec3(.10,.125,.05),smoothstep(.62,.85,vn(b*.6+21.))*.5); sD.xy=vec2(.5)+(vec2(vn(vec2(b.x+.12+vn(b*1.3)*1.1,b.y*.55)),h)-.5)*.35; sD.b=.95; } if(uFine>.5&&(lay==17.||lay==18.)&&vL-lay>.05&&vL-lay<.15){ float sd=fract(floor(vE*90.+.5)*.4731+floor(vColor.r*50.+.5)*.1973+floor(vColor.b*50.+.5)*.0711); isRoom=1.; if(lay==17.){ float bl=sd<.35?.53:sd<.7?.74:.96; isRoom=smoothstep(.215,.225,vS.x)*smoothstep(.785,.775,vS.x)*smoothstep(bl+.005,bl-.005,vS.y); } if(isRoom>.0){ room=roomLook(vW,normalize(vWN),sd); sC.rgb*=1.-.65*isRoom; } }
diffuseColor.rgb*=sC.rgb;
if(up>.01&&vW.y<1.2){ vec3 mc=texture(uMacro,(vW.xz-uMX.xy)*uMX.zw).rgb; diffuseColor.rgb*=mix(vec3(1.),mc,up); }
if(up<.5&&vW.y<3.4){ vec3 wn=normalize(vWN); vec3 mc=texture(uMacro,(vW.xz+wn.xz*.55-uMX.xy)*uMX.zw).rgb; diffuseColor.rgb*=mix(vec3(1.),.35+.65*mc,exp(-max(0.,vW.y-.15)*.95)*.95); }
if(uWet>0.){ float n=texture(uSurf,vec3(vW.xz*.045,3.)).r*2.+texture(uSurf,vec3(vW.xz*.17,3.)).r; puddle=up*uWet*smoothstep(.80,.95,n)*(lay<4.||lay==11.?1.:.15); diffuseColor.rgb*=mix(1.,.55,uWet*up*.8); diffuseColor.rgb*=1.-.35*puddle; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
if(lay==3.&&vColor.r>1.3&&up>.5){ vec2 p=vW.xz; float wr=smoothstep(.50,.80,vn(p*1.3)*.5+vn(p*7.)*.32+vn(p*23.)*.18); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.055),wr*.8); }
if(uSnow>0.){ float n=texture(uSurf,vec3(vW.xz*.031,3.)).g*1.6+texture(uSurf,vec3(vW.xz*.13+vW.y*.1,3.)).g*.9; float road=(lay<.5&&vW.y<.1)||(lay==3.&&vW.y<.25)?1.:0.; float s=smoothstep(.22,.60,normalize(vWN).y)*mix(smoothstep(.10,.36,n),smoothstep(.62,.95,n)*.72,road)*uSnow*(lay==14.?.55:1.); float vv=texture(uSurf,vec3(vW.xz*.4,3.)).g; diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.60,.69,.82),vec3(.76,.81,.88),smoothstep(.2,.75,n))*(.82+.6*vv),s); sD=mix(sD,vec3(.5,.5,.82),s*.8); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=sD.b; roughnessFactor=mix(roughnessFactor,roughnessFactor*.52,uWet*up); roughnessFactor=mix(roughnessFactor,.06,puddle);')
      .replace('#include <normal_fragment_maps>', `
{ vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition); vec2 s0=dFdx(vS),s1=dFdy(vS); vec3 N=normal; vec3 p1=cross(q1,N),p0=cross(N,q0); vec3 T=p1*s0.x+p0*s1.x,B=p1*s0.y+p0*s1.y; float dt=max(dot(T,T),dot(B,B)); float sc=dt==0.?0.:inversesqrt(dt);
vec2 nm=(sD.xy*2.-1.)*(1.-puddle)*(1.-.5*min(1.,uWet)*up); if(puddle>.01){ vec2 r=vW.xz*2.5; nm+=puddle*.10*vec2(sin(r.x*3.1+uTime*5.)*sin(r.y*2.7-uTime*4.),cos(r.x*2.3-uTime*4.4)*sin(r.y*3.3+uTime*5.2)); }
normal=normalize(T*(nm.x*sc)+B*(nm.y*sc)+N*sqrt(max(0.,1.-dot(nm,nm)))); if(uFine>.5){ float hx=dFdx(hP),hy=dFdy(hP),px=length(q0)+length(q1); vec3 r1=cross(q1,N),r2=cross(N,q0); float dd=dot(q0,r1); normal=normalize(abs(dd)*normal-sign(dd)*(hx*r1+hy*r2)*.022*smoothstep(.09,.02,px)*(1.-puddle)); } }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=mix(max(0.,vE)*mix(.0,1.,uLit)*(sC.rgb*.8+.12)*vec3(1.,.68,.34)*.85,room*mix(vec3(.10),vE>0.?vec3(1.,.80,.56)*min(1.,vE)*.95:vec3(.012,.014,.02),uLit),isRoom); if(vE<0.) totalEmissiveRadiance+=diffuseColor.rgb*(-vE);');
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
if(uMirK>0.&&up>.8&&vW.y<.4&&uWet>0.&&lay!=4.&&lay!=20.){ vec4 mq=uMirM*vec4(vW,1.); vec2 mu=mq.xy/mq.w; vec3 wn=normalize((vec4(normal,0.)*viewMatrix).xyz); mu+=wn.xz*vec2(.030,.045); vec3 mc=vec3(0.); float mr=(1.-puddle)*.045,mj=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); for(int i=0;i<8;i++){ vec3 q=texture(uMirT,mu+vec2(0.,(float(i)+mj-4.)*mr*.32)).rgb; mc+=q*q; } float nv=clamp(dot(normal,normalize(vViewPosition)),0.,1.); outgoingLight+=mc*.125*uMirK*uWet*(.55+.75*puddle)*(.55+2.2*pow(1.-nv,3.)); }
if(vW.y<uSeaY+4.5&&vW.y>uSeaY-.3&&uFine>.3){ float cf=exp(-max(0.,vW.y-uSeaY)*.55)*(1.-.75*up); vec2 cp=vec2(vW.x+vW.z*.6,vW.y*1.25+vW.z*.35)*.95; outgoingLight+=diffuseColor.rgb*uSunC*cst(cp,uTime)*cf; }
#include <opaque_fragment>`);
  };
  return m;
}

// ------------------------------------------------------------------ geometry helpers
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3();
export function rbox(w, h, d, r = .06, seg = 1) { // rounded box, base at y=0
  r = Math.min(r, w / 2, h / 2, d / 2); const s = seg * 2 + 1, g = new THREE.BoxGeometry(1, 1, 1, s, s, s); const p = g.attributes.position, n = g.attributes.normal; const H = [w / 2 - r, h / 2 - r, d / 2 - r];
  const conv = (u, half) => { const k = Math.round((u + .5) * s); if (k <= seg) return [-half, (k / seg) - 1]; return [half, (k - seg - 1) / seg]; };
  for (let i = 0; i < p.count; i++) { const a = [p.getX(i), p.getY(i), p.getZ(i)].map((u, k) => conv(u, H[k])); const o = a.map(q => q[1]); const f = [n.getX(i), n.getY(i), n.getZ(i)]; const m = f.findIndex(v => Math.abs(v) > .5); const dir = o.map((v, k) => k === m ? Math.sign(f[k]) : Math.tan(v * Math.PI / 4)); const l = Math.hypot(...dir) || 1; const N = dir.map(v => v / l); p.setXYZ(i, a[0][0] + N[0] * r, a[1][0] + N[1] * r + h / 2, a[2][0] + N[2] * r); n.setXYZ(i, ...N); }
  return g;
}
export function cyl(r1, r2, h, seg = 14, open = false) { const g = new THREE.CylinderGeometry(r2, r1, h, seg, 1, open); g.translate(0, h / 2, 0); return g; }
export function dome(r, seg = 14) { return new THREE.SphereGeometry(r, seg, Math.max(5, seg / 2 | 0), 0, Math.PI * 2, 0, Math.PI / 2); }
export function tube(pts, r, seg = 5, smooth = 4) { const c = new THREE.CatmullRomCurve3(pts.map(p => p.isVector3 ? p : new THREE.Vector3(...p)), false, 'catmullrom', .35); return new THREE.TubeGeometry(c, Math.max(2, (pts.length - 1) * smooth), r, seg, false); }
export const mat4 = (x = 0, y = 0, z = 0, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
export const rgb = c => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };

// Collects static pieces and turns them into a few big meshes, one per patch of the map.
export class Batch {
  constructor(cell = 60) { this.cell = cell; this.chunks = new Map(); }
  add(g, m, o) {
    // o: {t:'brickred', c:'#fff', e:emissive, uv:'box'|'keep', s:tile scale}
    const [layer, tile] = TILE[o.t || 'paint'], ts = 1 / ((o.s || 1) * tile), c = o.c ? (Array.isArray(o.c) ? o.c : rgb(o.c)) : [1, 1, 1], e = o.e || 0;
    if (!g.boundingSphere) g.computeBoundingSphere(); _v.copy(g.boundingSphere.center).applyMatrix4(m);
    const key = Math.floor(_v.x / this.cell) + '|' + Math.floor(_v.z / this.cell) + (o.noshadow ? '|n' : ''); let k = this.chunks.get(key); if (!k) this.chunks.set(key, k = { p: [], n: [], c: [], s: [], l: [], e: [], b: [], i: [], v: 0 }); const bd = this.bid || 0, bx = bd ? this.box : null;
    const P = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv; _nm.getNormalMatrix(m); const flip = m.determinant() < 0;
    for (let i = 0; i < P.count; i++) {
      const lx = P.getX(i), ly = P.getY(i), lz = P.getZ(i), nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i);
      _v.set(lx, ly, lz).applyMatrix4(m); _n.set(nx, ny, nz).applyMatrix3(_nm).normalize(); k.p.push(_v.x, _v.y, _v.z); k.n.push(_n.x, _n.y, _n.z); k.c.push(c[0], c[1], c[2]); k.l.push(layer + (o.room ? .1 : 0)); k.e.push(e); k.b.push(bd); if (bx) { if (_v.x < bx[0]) bx[0] = _v.x; if (_v.x > bx[1]) bx[1] = _v.x; if (_v.y > bx[2]) bx[2] = _v.y; if (_v.z < bx[3]) bx[3] = _v.z; if (_v.z > bx[4]) bx[4] = _v.z; }
      if (o.uv === 'keep') k.s.push(T.getX(i) * (o.us || 1), T.getY(i) * (o.vs || 1));
      else if (o.uv === 'world') { k.s.push(_v.x * ts, -_v.z * ts); }
      else { const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz); if (ay > ax && ay > az) k.s.push(lx * ts, -lz * ts); else if (ax > az) k.s.push(-Math.sign(nx) * lz * ts, ly * ts); else k.s.push(Math.sign(nz) * lx * ts, ly * ts); }
    }
    const I = g.index; const cnt = I ? I.count : P.count; for (let i = 0; i < cnt; i += 3) { const a = I ? I.getX(i) : i, b = I ? I.getX(i + 1) : i + 1, d = I ? I.getX(i + 2) : i + 2; if (flip) k.i.push(k.v + a, k.v + d, k.v + b); else k.i.push(k.v + a, k.v + b, k.v + d); }
    k.v += P.count; return this;
  }
  build(material) {
    const G = new THREE.Group(); this.tris = 0;
    for (const [key, k] of this.chunks) {
      const g = new THREE.BufferGeometry(); const f = (n, a, s) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), s)); f('position', k.p, 3); f('normal', k.n, 3); f('suv', k.s, 2);
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(k.c), 3)); f('layer', k.l, 1); f('emis', k.e, 1); if (k.b.some(q => q)) f('bid', k.b, 1); g.setIndex(k.v > 65535 ? new THREE.BufferAttribute(new Uint32Array(k.i), 1) : new THREE.BufferAttribute(new Uint16Array(k.i), 1));
      const m = new THREE.Mesh(g, material); m.receiveShadow = true; m.castShadow = !key.endsWith('|n'); m.matrixAutoUpdate = false; G.add(m); this.tris += k.i.length / 3;
    }
    this.chunks.clear(); return G;
  }
}

// ------------------------------------------------------------------ sky light for reflections
export function makeEnv(renderer, { top, horizon, ground, sun, sunDir, sunSize = .06 }) {
  const s = new THREE.Scene(); const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { a: { value: new THREE.Color(top) }, b: { value: new THREE.Color(horizon) }, c: { value: new THREE.Color(ground) }, d: { value: new THREE.Color(sun) }, sd: { value: sunDir.clone().normalize() }, ss: { value: sunSize } },
    vertexShader: 'varying vec3 v; void main(){v=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 v; uniform vec3 a,b,c,d,sd; uniform float ss; void main(){vec3 n=normalize(v); vec3 k=n.y>0.?mix(b,a,pow(n.y,.55)):mix(b*.7,c,min(1.,-n.y*5.)); float w=sin(n.x*7.+n.z*3.)*sin(n.z*9.-n.x*2.)*.5+.5; k+=b*.22*w*smoothstep(.05,.4,n.y)*(1.-n.y); float s=dot(n,sd); k+=d*(smoothstep(1.-ss*.12,1.-ss*.02,s)*9.+pow(max(s,0.),24.)*.5); gl_FragColor=vec4(k,1.);}' });
  s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 24), m)); const p = new THREE.PMREMGenerator(renderer); const rt = p.fromScene(s, .01, .1, 100); p.dispose(); s.children[0].geometry.dispose(); m.dispose(); rt.texture.userData = { free: () => rt.dispose() }; return rt.texture;
}
