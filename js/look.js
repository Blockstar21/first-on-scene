// Light and lens: the effects every surface in the game shares. Each has a full, a light and an off setting, picked from the graphics level.
import * as THREE from 'three';

const F = (...a) => new Float32Array(a), SC = THREE.ShaderChunk;
// One set of numbers, shared by every material: plain arrays are handed on by reference, so changing them here changes them everywhere.
export const LK = {
  lkA: F(0, 0, 0, 0), // rim light: strength, tightness; skin and leaf glow; shadow softness level
  lkRim: F(1, 1, 1, 0), // colour of the rim light (the sky at the horizon)
  lkSh: F(0, 0, .0004, 0), // soft shadows: taps on or off, how fast an edge softens with distance from what casts it, sharpest edge
};
const DECL = 'uniform vec4 lkA; uniform vec4 lkRim;\n';
for (const k of ['basic', 'lambert', 'phong', 'standard', 'toon', 'physical']) if (THREE.ShaderLib[k]) for (const [n, v] of Object.entries(LK)) THREE.ShaderLib[k].uniforms[n] = { value: v };

SC.lights_physical_pars_fragment = DECL + SC.lights_physical_pars_fragment;
// Soft sun shadows: find how far away the thing casting the shadow is, then blur the edge by that much. Crisp at your boots, soft from a rooftop
SC.shadowmap_pars_fragment = SC.shadowmap_pars_fragment.replace('float getShadow(', 'float getShadowBase(').replace(/#endif\s*$/, `
uniform vec4 lkSh;
float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 sc ){
  if(lkSh.x<.5) return getShadowBase(shadowMap,shadowMapSize,shadowIntensity,shadowBias,shadowRadius,sc);
  vec3 p=sc.xyz/sc.w; p.z+=shadowBias; if(p.x<0.||p.x>1.||p.y<0.||p.y>1.||p.z>1.) return 1.;
  float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831853; float N=lkSh.x,zb=0.,n=0.,R=.0055;
  for(int i=0;i<6;i++){ float t=a+float(i)*2.399963,r=R*sqrt((float(i)+.5)/6.); float z=unpackRGBAToDepth(texture2D(shadowMap,p.xy+vec2(cos(t),sin(t))*r)); if(z<p.z-.0006){ zb+=z; n++; } }
  float z0=unpackRGBAToDepth(texture2D(shadowMap,p.xy)); if(z0<p.z){ zb+=z0; n++; } if(n<.5) return 1.;
  float w=clamp((p.z-zb/n)*lkSh.y,lkSh.z,R),s=0.,k=0.; for(int i=0;i<16;i++){ if(float(i)>=N) break; float t=a+float(i)*2.399963,r=w*sqrt((float(i)+.5)/N); s+=texture2DCompare(shadowMap,p.xy+vec2(cos(t),sin(t))*r,p.z-r*.35); k++; }
  return mix(1.,s/k,shadowIntensity); }
#endif
`);
// Light that goes in and comes back out: skin keeps a warm edge where it turns from the sun, leaves glow when it is behind them, snow never goes quite dark
SC.lights_fragment_end += `
#if ( defined( LK_SKIN ) || defined( LK_LEAF ) || defined( LK_SURF ) ) && NUM_DIR_LIGHTS > 0
if(lkA.z>0.){ float nl=dot(normal,directLight.direction),bk=pow(clamp(dot(normalize(vViewPosition),-normalize(directLight.direction+normal*.35)),0.,1.),3.); vec3 lc=directLight.color*lkA.z*RECIPROCAL_PI*diffuseColor.rgb;
#ifdef LK_SKIN
float sk=smoothstep(1.06,1.22,diffuseColor.r/max(.01,diffuseColor.g))*smoothstep(1.0,1.18,diffuseColor.g/max(.01,diffuseColor.b))*smoothstep(2.6,2.0,diffuseColor.r/max(.01,diffuseColor.g)); reflectedLight.directDiffuse+=lc*vec3(1.15,.42,.26)*sk*(max(0.,(nl+.7)/1.7-max(nl,0.))+bk*.6);
#elif defined( LK_LEAF )
reflectedLight.directDiffuse+=lc*vec3(1.35,1.25,.42)*(max(0.,-nl)*.62+bk*.75);
#else
reflectedLight.directDiffuse+=lc*vec3(.42,.62,.95)*max(0.,(nl+.8)/1.8-max(nl,0.))*lkSnow*smoothstep(.45,.6,diffuseColor.b);
#endif
}
#endif
`;
// Fresnel rim: edges that turn away from you pick up the sky behind them, stronger on the side the sun is on
SC.opaque_fragment = `#ifdef STANDARD
{ vec3 lkV=normalize(vViewPosition); float lkF=pow(1.-clamp(dot(normal,lkV),0.,1.),lkA.y); vec3 lkU=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz); float lkS=.35+.65*clamp(dot(normal,lkU)*.5+.5,0.,1.);
#if NUM_DIR_LIGHTS > 0
lkS*=.7+.9*clamp(dot(normal,directionalLights[0].direction)*.6+.4,0.,1.);
#endif
outgoingLight+=lkRim.rgb*lkF*lkS*lkA.x*(diffuseColor.rgb*.75+.10); }
#endif
` + SC.opaque_fragment;

// ------------------------------------------------------------------ ambient occlusion, worked out from the picture's depth (full setting only)
const FSV = 'varying vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';
const tri = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); return g; };
export class Look {
  constructor(R, scene, mat) { this.R = R; this.scene = scene; this.mat = mat; this.lvl = 0; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.sz = new THREE.Vector2(); this.tri = tri(); this.off = new THREE.Scene(); this.quad = new THREE.Mesh(this.tri, null); this.quad.frustumCulled = false; this.off.add(this.quad); }
  level(l) { this.lvl = l; LK.lkA[1] = l ? 3.2 : 4; LK.lkSh[0] = [0, 9, 16][l]; LK.lkA[2] = l ? 1 : 0; } // 0 fast, 1 phone, 2 full
  env(L) { const c = new THREE.Color(L.horizon), n = L.night || 0; LK.lkRim.set([c.r, c.g, c.b]); LK.lkA[0] = (n > .8 ? 1.5 : n > .2 ? .9 : .55) * (this.lvl ? 1 : .6); }
  ao(cam) { // depth of the solid things only, at half size, then how closed-in each spot is; laid over the solid picture before smoke and light are drawn
    if (!this.aoOK) {
      const o = { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }; this.dRT = new THREE.WebGLRenderTarget(4, 4, o); this.dRT.depthTexture = new THREE.DepthTexture(4, 4); this.dRT.depthTexture.type = THREE.UnsignedIntType; this.aRT = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
      const U = this.aU = { d: { value: this.dRT.depthTexture }, px: { value: new THREE.Vector2() }, nf: { value: new THREE.Vector2() }, pj: { value: new THREE.Vector2() } };
      const LZ = 'uniform sampler2D d; uniform vec2 px,nf,pj; varying vec2 vU; float lz(vec2 u){ float z=texture2D(d,u).x*2.-1.; return 2.*nf.x*nf.y/(nf.y+nf.x-z*(nf.y-nf.x)); } vec3 vp(vec2 u){ float z=lz(u); return vec3((u*2.-1.)*pj*z,-z); }\n';
      this.aoM = new THREE.ShaderMaterial({ uniforms: U, vertexShader: FSV, fragmentShader: LZ + `void main(){ vec3 P=vp(vU); if(-P.z>nf.y*.9){ gl_FragColor=vec4(1.); return; } vec3 a=vp(vU+vec2(px.x,0.))-P,b=P-vp(vU-vec2(px.x,0.)),c=vp(vU+vec2(0.,px.y))-P,e=P-vp(vU-vec2(0.,px.y)); vec3 N=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(e.z)?c:e));
float R=2.4,r=R/(-P.z)/pj.y*.5; float g=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); float o=0.; for(int i=0;i<14;i++){ float k=(float(i)+g)/14.,t=(float(i)+g*4.)*2.399963; vec2 u=vU+vec2(cos(t)*px.x/px.y,sin(t))*r*k; vec3 v=vp(u)-P; float l=length(v)+1e-4; o+=max(0.,dot(N,v)/l-.10)*smoothstep(R*1.15,R*.3,l); } gl_FragColor=vec4(vec3(pow(clamp(1.-o/14.*2.6,0.,1.),1.5)),1.); }`, depthTest: false, depthWrite: false });
      this.aoQ = new THREE.Mesh(this.tri, new THREE.ShaderMaterial({ uniforms: { ...U, a: { value: this.aRT.texture } }, vertexShader: FSV, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, fragmentShader: LZ + `uniform sampler2D a; void main(){ float z=lz(vU),s=0.,w=0.,m=z; for(int x=-1;x<3;x++) for(int y=-1;y<3;y++){ vec2 u=vU+(vec2(x,y)-.5)*px; float q=lz(u),k=1./(.02+abs(q-z)); m=max(m,q); s+=texture2D(a,u).r*k; w+=k; } if(z>nf.y*.9) discard; float o=s/w; z-=.12+z*.002; gl_FragDepth=clamp((1./z-1./nf.x)/(1./nf.y-1./nf.x),0.,1.); gl_FragColor=vec4(mix(vec3(.10,.10,.14),vec3(1.),o),1.); }` })); this.aoQ.frustumCulled = false; this.aoQ.renderOrder = -50; this.scene.add(this.aoQ);
      const W = this.mat.userData.u; this.dM = new THREE.MeshBasicMaterial({ color: 0, fog: false }); this.dM.onBeforeCompile = s => { s.uniforms.uCutId = W.uCutId; s.uniforms.uCutY = W.uCutY; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float bid; uniform vec4 uCutId; uniform vec4 uCutY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nif(bid>.5) transformed.y-=dot(step(abs(uCutId-bid),vec4(.5)),uCutY);'); }; this.aoOK = 1;
    }
    const R = this.R; R.getDrawingBufferSize(this.sz); const w = Math.max(2, this.sz.x >> 1), h = Math.max(2, this.sz.y >> 1); if (this.dRT.width !== w || this.dRT.height !== h) { this.dRT.setSize(w, h); this.aRT.setSize(w, h); }
    const U = this.aU, e = cam.projectionMatrix.elements; U.px.value.set(1 / w, 1 / h); U.nf.value.set(cam.near, cam.far); U.pj.value.set(1 / e[0], 1 / e[5]); this.aoQ.visible = false; const bg = this.scene.background; this.scene.background = null; this.scene.overrideMaterial = this.dM; const mask = cam.layers.mask, sh = R.shadowMap.needsUpdate; R.shadowMap.needsUpdate = false; cam.layers.set(3); R.setRenderTarget(this.dRT); R.clear(); R.render(this.scene, cam); cam.layers.mask = mask; R.shadowMap.needsUpdate = sh; this.scene.overrideMaterial = null; this.scene.background = bg;
    this.quad.material = this.aoM; R.setRenderTarget(this.aRT); R.render(this.off, this.cam); R.setRenderTarget(null); this.aoQ.visible = true;
  }
  sun(half, size, xr) { LK.lkSh[1] = 320 * .008 / (2 * half); LK.lkSh[2] = 1.15 / size; LK.lkSh[0] = xr ? 0 : [0, 9, 16][this.lvl]; }
  draw(cam, xr) { // everything that has to happen before the main picture, then the picture
    const full = this.lvl === 2 && !xr; if (full) { this.solids(); this.ao(cam); } else if (this.aoQ) this.aoQ.visible = false;
    this.R.render(this.scene, cam);
  }
  solids() { if (this.sn = ((this.sn || 0) + 1) % 8) { if (this.kids === this.scene.children.length) return; } this.kids = this.scene.children.length; this.scene.traverse(o => { if (o.isMesh && !o.userData.lk) { o.userData.lk = 1; const m = o.material; if (o !== this.aoQ && m && m.isMeshStandardMaterial && !m.transparent && !m.alphaTest) o.layers.enable(3); } }); }
}
