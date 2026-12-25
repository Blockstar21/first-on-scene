// Light and lens: the effects every surface in the game shares. Each has a full, a light and an off setting, picked from the graphics level.
import * as THREE from 'three';

const F = (...a) => new Float32Array(a), SC = THREE.ShaderChunk;
// One set of numbers, shared by every material: plain arrays are handed on by reference, so changing them here changes them everywhere.
export const LK = {
  lkA: F(0, 0, 0, 0), // rim light: strength, tightness; skin and leaf glow; shadow softness level
  lkRim: F(1, 1, 1, 0), // colour of the rim light (the sky at the horizon)
  lkSh: F(0, 0, .0004, 0), // soft shadows: taps on or off, how fast an edge softens with distance from what casts it, sharpest edge
  lkF: F(0, 6, .8, 0), // mist: thickness, how high it lies, how patchy, samples along the line of sight
  lkFc: F(.7, .75, .8, 0), lkFs: F(1, .9, .7, 0), lkSd: F(0, 1, 0, 0), lkT: F(0, 0, 0, 0), // its colour, the colour where the sun shines through, the way to the sun, time and wind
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
reflectedLight.directDiffuse+=lc*vec3(.16,.26,.42)*max(0.,(nl+.6)/1.6-max(nl,0.))*lkSnow*smoothstep(.45,.6,diffuseColor.b);
#endif
}
#endif
`;
// Mist that lies on the ground: how much of it the line of sight passes through, in drifting banks, brighter towards the sun
SC.fog_pars_vertex = SC.fog_pars_vertex.replace('#ifdef USE_FOG', '#ifdef USE_FOG\nvarying vec3 vLkW;'); SC.fog_vertex = SC.fog_vertex.replace('#ifdef USE_FOG', '#ifdef USE_FOG\nvLkW=inverse(mat3(viewMatrix))*mvPosition.xyz+cameraPosition;');
const N3 = 'float lkH(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); } float lkN(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(lkH(i),lkH(i+vec3(1,0,0)),f.x),mix(lkH(i+vec3(0,1,0)),lkH(i+vec3(1,1,0)),f.x),f.y),mix(mix(lkH(i+vec3(0,0,1)),lkH(i+vec3(1,0,1)),f.x),mix(lkH(i+vec3(0,1,1)),lkH(i+vec3(1,1,1)),f.x),f.y),f.z); }\n';
SC.fog_pars_fragment = SC.fog_pars_fragment.replace('#ifdef USE_FOG', '#ifdef USE_FOG\nvarying vec3 vLkW; uniform vec4 lkF,lkFc,lkFs,lkSd,lkT;\n' + N3);
SC.fog_fragment = SC.fog_fragment.replace(/#endif\s*$/, `
if(lkF.x>0.){ vec3 d=vLkW-cameraPosition; float L=max(.01,length(d)); d/=L; float t0=d.y<0.?max(0.,(lkF.y-cameraPosition.y)/d.y):0.,sg=max(0.,L-t0); if(vLkW.y<lkF.y&&sg>0.){ float tau=lkF.x*sg*.5*clamp((lkF.y-vLkW.y)/lkF.y,0.,1.15);
if(lkF.w>.5){ float n=0.,k=0.; for(int i=0;i<3;i++){ if(float(i)>=lkF.w) break; vec3 q=cameraPosition+d*(t0+sg*(float(i)+.6)/lkF.w); q.xz-=lkT.yz*lkT.x; n+=lkN(q*vec3(.085,.22,.085))*.68+lkN(q*vec3(.23,.5,.23)+7.)*.32; k++; } n/=k; tau*=mix(1.,smoothstep(.30,.72,n)*2.3,lkF.z); }
float ph=pow(clamp(dot(d,lkSd.xyz)*.5+.5,0.,1.),5.); gl_FragColor.rgb=mix(gl_FragColor.rgb,lkFc.rgb+lkFs.rgb*ph*lkFs.a,1.-exp(-tau)); } }
#endif
`);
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
  env(L) { const c = new THREE.Color(L.horizon), n = this.night = L.night || 0; LK.lkRim.set([c.r, c.g, c.b]); { const f = L.fog ? Math.min(1, 116 / L.fog[1]) ** 2.2 : 0, mist = L.mist ?? Math.max(f * .070, n > .8 ? .034 : n > .2 ? .020 : .005) * (L.rain ? 1.7 : 1), b = new THREE.Color(L.bg || L.horizon).lerp(new THREE.Color(L.horizon), .5).getHSL({}, THREE.SRGBColorSpace), q = new THREE.Color().setHSL(b.h, b.s * .8, Math.min(.86, b.l * (n > .8 ? 1.15 : 1.06)), THREE.SRGBColorSpace), g = q.getRGB({}, THREE.SRGBColorSpace), u = new THREE.Color(L.sun).getRGB({}, THREE.SRGBColorSpace); this.mist = mist; LK.lkF[0] = mist; LK.lkF[1] = L.fog && L.fog[1] < 140 ? 8.5 : 6; LK.lkFc.set([g.r, g.g, g.b]); LK.lkFs.set([u.r, u.g, u.b, n > .8 ? .12 : .30]); LK.lkSd.set(L.sunDir ? L.sunDir.toArray() : [0, 1, 0]); }
    { const c = this.mat.userData.u.uSunC.value.set(L.sun), k = L.I * (n > .8 ? .10 : .22); c.multiplyScalar(k); }
    LK.lkA[0] = (n > .8 ? 1.5 : n > .2 ? .9 : .55) * (this.lvl ? 1 : .6); }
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
  time(dt, w) { LK.lkT[0] = 1; LK.lkT[1] = (LK.lkT[1] + dt * (.5 + (w ? w[0] : 0) * .5)) % 4000; LK.lkT[2] = (LK.lkT[2] + dt * (.15 + (w ? w[1] : 0) * .5)) % 4000; }
  sun(half, size, xr) { LK.lkSh[1] = 320 * .008 / (2 * half); LK.lkSh[2] = 1.15 / size; LK.lkSh[0] = xr ? 0 : [0, 9, 16][this.lvl]; }
  shafts(sim, focus) { // cones of light under street lamps and ahead of headlamps, where there is mist or dark for them to show in
    const S = this.sh || (this.sh = new Shafts(this.scene)); S.n = 0; const k = this.lvl && sim.night ? Math.min(1, .35 + this.mist * 9) : 0; if (k) { const far = this.lvl === 2 ? 75 : 42; for (const l of sim.c.lamps) if (Math.abs(l[0] - focus.x) + Math.abs(l[2] - focus.z) < far) S.add(l[0], l[1] - .05, l[2], 0, -1, 0, l[1] - .1, 3.1, 1, .80, .52, .60 * k);
      for (const v of sim.veh) { if (v.state === 'away' || v.hold || v.craft || Math.abs(v.x - focus.x) + Math.abs(v.z - focus.z) > far) continue; const s = Math.sin(v.yaw), c = Math.cos(v.yaw); for (const [x, y, z] of v.m.s.head) S.add(v.x + x * c + (z + .1) * s, v.y + y, v.z - x * s + (z + .1) * c, s, -.075, c, 11, 1.5, 1, .95, .82, .36 * k); }
      for (const t of sim.traffic) { if (t.v < -1 || Math.abs(t.x - focus.x) + Math.abs(t.z - focus.z) > far) continue; const s = t.l.dx, c = t.l.dz; for (const [x, y, z] of t.m.s.head) S.add(t.x + x * c + (z + .1) * s, sim.h(t.x, t.z) + y, t.z - x * s + (z + .1) * c, s, -.075, c, 9, 1.3, 1, .95, .82, .28 * k); } }
    S.end(LK.lkT);
  }
  mirror(cam, map) { // the scene from under the water line, drawn small and kept to be looked up by puddles, wet road and water. Phones get only what shines: flames, smoke, lights and vehicles, every other picture
    const W = this.mat.userData.u, wet = W.uWet.value > .3, y = wet && !(map && map.flood) ? .02 : map && map.waterY, on = this.lvl > 0 && y !== undefined && cam.position.y > y + 1; const K = on ? (this.night > .8 ? 1.5 : this.night > .2 ? 1.25 : .9) * (wet ? 1 : this.lvl === 2 ? .85 : .6) : 0; W.uMirK.value = K; if (!on) return; const full = this.lvl === 2; this.mf = ((this.mf || 0) + 1) % 2; if (!full && this.mf && this.mT) return;
    const R = this.R, V = this.vc || (this.vc = new THREE.PerspectiveCamera()), q = full ? .5 : .25, d = new THREE.Vector3(), u = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion())); cam.getWorldDirection(d); const p = cam.getWorldPosition(V.position); d.y *= -1; u.y *= -1; p.y = 2 * y - p.y; V.up.copy(u); V.lookAt(d.add(p)); V.near = cam.near; V.far = cam.far; V.updateMatrixWorld(); V.matrixWorldInverse.copy(V.matrixWorld).invert(); V.projectionMatrix.copy(cam.projectionMatrix);
    W.uMirM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(V.projectionMatrix).multiply(V.matrixWorldInverse);
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(y + .03)).applyMatrix4(V.matrixWorldInverse), c = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = V.projectionMatrix.elements, Q = new THREE.Vector4((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); c.multiplyScalar(2 / c.dot(Q)); e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w; V.projectionMatrixInverse.copy(V.projectionMatrix).invert(); // cut away everything below the water
    R.getSize(this.s2 || (this.s2 = new THREE.Vector2())); const w = Math.floor(this.s2.x * q), h = Math.floor(this.s2.y * q), pr = R.getPixelRatio(), mw = Math.max(2, Math.floor(w * pr)), mh = Math.max(2, Math.floor(h * pr)); if (!this.mT || this.mT.image.width !== mw || this.mT.image.height !== mh) { if (this.mT) this.mT.dispose(); this.mT = new THREE.FramebufferTexture(mw, mh); this.mT.minFilter = this.mT.magFilter = THREE.LinearFilter; }
    if (full) V.layers.set(0); else { this.shine(); V.layers.set(4); } V.layers.enable(6); const bg = this.scene.background, hide = [...(this.top || []), this.aoQ, this.sh && this.sh.mesh, ...(this.skip || [])].filter(o => o && o.visible); hide.forEach(o => o.visible = false); this.scene.background = this.blk || (this.blk = new THREE.Color(0)); const f = LK.lkF[0], fo = this.scene.fog, fc = fo.color.clone(); LK.lkF[0] = 0; fo.color.multiplyScalar(.35); W.uMirK.value = 0;
    const sh = R.shadowMap.needsUpdate; R.shadowMap.needsUpdate = false; R.setViewport(0, 0, w, h); R.render(this.scene, V); R.shadowMap.needsUpdate = sh; W.uMirT.value = this.none || (this.none = W.uMirT.value); R.copyFramebufferToTexture(this.mT); W.uMirT.value = this.mT; R.setViewport(0, 0, this.s2.x, this.s2.y); hide.forEach(o => o.visible = true); this.scene.background = bg; LK.lkF[0] = f; fo.color.copy(fc); W.uMirK.value = K;
  }
  shine() { if (this.sk === this.scene.children.length && (this.sm = ((this.sm || 0) + 1) % 8)) return; this.sk = this.scene.children.length; this.scene.traverse(o => { if (o.isLight) o.layers.enable(4); else if (o.isMesh && !o.userData.lm) { o.userData.lm = 1; const m = o.material; if (m && m !== this.mat && !m.alphaTest && !o.isInstancedMesh && (m.isShaderMaterial || m.isMeshStandardMaterial) && !(m.transparent && m.isMeshStandardMaterial)) o.layers.enable(4); } }); }
  draw(cam, xr, map) { // everything that has to happen before the main picture, then the picture
    const full = this.lvl === 2 && !xr; LK.lkF[3] = xr ? 0 : [0, 1, 3][this.lvl]; if (this.sh && xr) this.sh.mesh.visible = false; const W = this.mat.userData.u; if (xr) W.uMirK.value = 0; else this.mirror(cam, map); W.uSeaY.value = map && map.waterY !== undefined && this.lvl ? map.waterY : -99; if (full) { this.solids(); this.ao(cam); } else if (this.aoQ) this.aoQ.visible = false;
    const glow = this.lvl > 0 && !xr, m = this.top; if (!glow) { if (m) for (const q of m) q.layers.set(0); this.R.render(this.scene, cam); return; }
    if (m) for (const q of m) q.layers.set(5); this.R.render(this.scene, cam); this.bloom();
    if (m) { const R = this.R, bg = this.scene.background, mask = cam.layers.mask, ac = R.autoClear; this.scene.background = null; R.autoClear = false; cam.layers.set(5); R.render(this.scene, cam); cam.layers.mask = mask; R.autoClear = ac; this.scene.background = bg; } // badges and rings go on last, so they stay sharp
  }
  bloom() { // light that spills past its edges: take what is brightest in the finished picture, spread it wide, and lay it back over
    const R = this.R; R.getDrawingBufferSize(this.sz); const W = this.sz.x, H = this.sz.y, N = this.lvl === 2 ? 5 : 3; if (!this.bM) {
      const mk = (f, u, o = {}) => new THREE.ShaderMaterial({ uniforms: { t: { value: null }, px: { value: new THREE.Vector2() }, ...u }, vertexShader: FSV, fragmentShader: 'uniform sampler2D t; uniform vec2 px; varying vec2 vU; ' + f, depthTest: false, depthWrite: false, ...o }); const add = { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };
      this.bM = { // brightest parts: colour counts for more than white, so a white van in the sun stays a van
        hi: mk('uniform vec2 k; vec3 g(vec2 o){ vec3 c=texture2D(t,vU+o*px).rgb; float m=max(c.r,max(c.g,c.b)),n=min(c.r,min(c.g,c.b)),s=(m-n)/max(m,.01); return c*smoothstep(k.x,1.,m)*mix(k.y,1.,smoothstep(.22,.55,s)); } void main(){ gl_FragColor=vec4((g(vec2(-1.,-1.))+g(vec2(1.,-1.))+g(vec2(-1.,1.))+g(vec2(1.,1.)))*.25,1.); }', { k: { value: new THREE.Vector2(.7, .3) } }),
        dn: mk('void main(){ gl_FragColor=vec4(texture2D(t,vU).rgb*.25+(texture2D(t,vU+vec2(1.5,.5)*px).rgb+texture2D(t,vU+vec2(-.5,1.5)*px).rgb+texture2D(t,vU+vec2(-1.5,-.5)*px).rgb+texture2D(t,vU+vec2(.5,-1.5)*px).rgb)*.1875,1.); }'),
        up: mk('uniform float a; void main(){ vec3 c=texture2D(t,vU).rgb*.25; for(int i=0;i<4;i++){ vec2 o=vec2(i<2?1.:-1.,(i==0||i==2)?1.:-1.); c+=texture2D(t,vU+o*px).rgb*.0625*1.5; c+=texture2D(t,vU+(i<2?vec2(o.x*(i==0?1.4:-1.4),0.):vec2(0.,o.y*1.4))*px).rgb*.09375; } gl_FragColor=vec4(c*a,1.); }', { a: { value: 1 } }, add),
        out: mk('uniform float a; void main(){ gl_FragColor=vec4(texture2D(t,vU).rgb*a,1.); }', { a: { value: 1 } }, { ...add, blendSrc: THREE.OneMinusDstColorFactor }) }; this.bT = [];
    }
    if (!this.bC || this.bC.image.width !== W || this.bC.image.height !== H || this.bT.length !== N) { if (this.bC) this.bC.dispose(); this.bT.forEach(q => q.dispose()); this.bC = new THREE.FramebufferTexture(W, H); this.bC.minFilter = this.bC.magFilter = THREE.LinearFilter; this.bT = Array.from({ length: N }, (_, i) => new THREE.WebGLRenderTarget(Math.max(1, W >> i + 2), Math.max(1, H >> i + 2), { depthBuffer: false })); }
    const B = this.bM, T = this.bT, n = this.night || 0, ac = R.autoClear, go = (m, src, w, h, to) => { m.uniforms.t.value = src; m.uniforms.px.value.set(1 / w, 1 / h); this.quad.material = m; R.setRenderTarget(to); R.render(this.off, this.cam); }; R.copyFramebufferToTexture(this.bC); R.autoClear = false;
    B.hi.uniforms.k.value.set(n > .8 ? .62 : n > .2 ? .70 : .80, n > .8 ? .55 : n > .2 ? .22 : .04); go(B.hi, this.bC, W, H, T[0]); for (let i = 1; i < N; i++) go(B.dn, T[i - 1].texture, T[i - 1].width, T[i - 1].height, T[i]); for (let i = N - 1; i > 0; i--) { B.up.uniforms.a.value = 1; go(B.up, T[i].texture, T[i].width, T[i].height, T[i - 1]); } B.out.uniforms.a.value = (n > .8 ? .30 : n > .2 ? .26 : .20) * (N === 3 ? 1.25 : 1); go(B.out, T[0].texture, W, H, null); R.autoClear = ac;
  }
  solids() { if (this.sn = ((this.sn || 0) + 1) % 8) { if (this.kids === this.scene.children.length) return; } this.kids = this.scene.children.length; this.scene.traverse(o => { if (o.isMesh && !o.userData.lk) { o.userData.lk = 1; const m = o.material; if (o !== this.aoQ && m && m.isMeshStandardMaterial && !m.transparent && !m.alphaTest) o.layers.enable(3); } }); }
}

class Shafts { // see-through cones, faded at the rim and with distance, with mist drifting through them
  constructor(scene, max = 110) {
    const c = new THREE.CylinderGeometry(.05, 1, 1, 18, 5, true).translate(0, -.5, 0), g = this.g = new THREE.InstancedBufferGeometry(); g.index = c.index; g.attributes.position = c.attributes.position; g.attributes.normal = c.attributes.normal; this.a = {}; for (const k of ['iA', 'iB', 'iC']) { const a = this.a[k] = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } this.max = max; this.n = 0;
    const m = this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.OneFactor, uniforms: { lkT: { value: LK.lkT } }, vertexShader: `attribute vec4 iA,iB,iC; varying vec3 vN,vP,vV; varying vec4 vC; varying float vK; void main(){ vec3 d=normalize(iB.xyz),x=normalize(cross(d,abs(d.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.))),z=cross(x,d); vec3 q=position; vec3 p=iA.xyz-d*q.y*iA.w+(x*q.x+z*q.z)*iB.w; vN=normalize(x*normal.x+z*normal.z); vP=p; vV=cameraPosition-p; vC=iC; vK=-q.y; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: N3 + `uniform vec4 lkT; varying vec3 vN,vP,vV; varying vec4 vC; varying float vK; void main(){ float e=pow(abs(dot(normalize(vN),normalize(vV))),1.7); vec3 q=vP; q.xz-=lkT.yz*lkT.x; float n=.55+.9*lkN(q*vec3(.55,.8,.55)); float a=e*pow(1.-vK,1.25)*smoothstep(0.,.03,vK)*n*vC.a; gl_FragColor=vec4(vC.rgb*a,1.); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 20; scene.add(this.mesh);
  }
  add(x, y, z, dx, dy, dz, len, r, cr, cg, cb, k) { if (this.n >= this.max) return; const i = this.n++; this.a.iA.setXYZW(i, x, y, z, len); this.a.iB.setXYZW(i, dx, dy, dz, r); this.a.iC.setXYZW(i, cr, cg, cb, k); }
  end() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; for (const a of Object.values(this.a)) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; } }
}
