// Test bench: runs the real game in Node with a software WebGL2 (headless-gl) and a pretend page (jsdom).
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const NM = process.env.GA_NM || '/root/npmtmp/gltest/'; const require = createRequire(NM); export const ROOT = path.resolve(new URL('../..', import.meta.url).pathname);
const { JSDOM } = require('jsdom'); const createGL = require('gl'); const nc = require('@napi-rs/canvas');
export function setup(W = 844, H = 390, html = fs.readFileSync(ROOT + '/index.html', 'utf8'), { touch = true, dpr = 1 } = {}) {
  const dom = new JSDOM(html.replace(/<script type="module"[\s\S]*?<\/script>/g, ''), { url: 'http://localhost/index.html', pretendToBeVisual: false, runScripts: undefined }); const w = dom.window;
  const set = (k, v) => { try { Object.defineProperty(globalThis, k, { value: v, writable: true, configurable: true }); } catch (e) { globalThis[k] = v; } };
  Object.defineProperty(w, 'innerWidth', { value: W, writable: true }); Object.defineProperty(w, 'innerHeight', { value: H, writable: true }); Object.defineProperty(w, 'devicePixelRatio', { value: dpr, writable: true });
  w.matchMedia = q => ({ matches: /coarse/.test(q) ? touch : /portrait/.test(q) ? H > W : false, addEventListener() {}, addListener() {} });
  set('window', w); set('self', w); set('document', w.document); set('navigator', w.navigator); set('location', w.location); set('localStorage', w.localStorage); set('devicePixelRatio', dpr); set('innerWidth', W); set('innerHeight', H); set('matchMedia', w.matchMedia); set('atob', s => Buffer.from(s, 'base64').toString('latin1'));
  for (const k of ['HTMLElement', 'HTMLCanvasElement', 'Event', 'CustomEvent', 'MouseEvent', 'KeyboardEvent', 'Node', 'getComputedStyle']) set(k, w[k]);
  set('addEventListener', w.addEventListener.bind(w)); set('removeEventListener', w.removeEventListener.bind(w)); set('dispatchEvent', w.dispatchEvent.bind(w));
  Object.defineProperty(w.HTMLElement.prototype, 'offsetParent', { get() { return this.closest('[hidden]') ? null : this.parentElement; }, configurable: true });
  const raf = []; const RAF = f => { raf.push(f); return raf.length; }; set('requestAnimationFrame', RAF); w.requestAnimationFrame = RAF; set('cancelAnimationFrame', () => {}); w.cancelAnimationFrame = () => {};
  const mk = w.document.createElement.bind(w.document);
  const unwrap = x => { if (!x._pw) { x._pw = 1; const d = x.drawImage.bind(x); x.drawImage = (i, ...a) => d(i && i.im ? i.im : i, ...a); } return x; };
  const ncanvas = () => { const c = nc.createCanvas(300, 150); const gc = c.getContext.bind(c); c.getContext = (t, a) => t === '2d' ? unwrap(gc('2d')) : null; c.style = {}; c.addEventListener = () => {}; c.removeEventListener = () => {}; return c; };
  w.document.createElement = t => t === 'canvas' ? ncanvas() : mk(t); const ns = w.document.createElementNS.bind(w.document); w.document.createElementNS = (n, t) => t === 'canvas' ? ncanvas() : ns(n, t);
  class Im { set src(u) { this._u = u; const f = u.startsWith('data:') ? u : path.join(ROOT, u); nc.loadImage(f).then(i => { this.im = i; this.width = this.naturalWidth = i.width; this.height = this.naturalHeight = i.height; this.onload && this.onload(); }, e => this.onerror && this.onerror(e)); } } set('Image', Im); w.Image = Im;
  const mainCtx = { gl: null };
  w.HTMLCanvasElement.prototype.getContext = function (t, a) {
    if (t === '2d') { if (!this._n) { this._n = nc.createCanvas(this.width || 300, this.height || 150); } if (this._n.width !== this.width) this._n.width = this.width; if (this._n.height !== this.height) this._n.height = this.height; return this._n.getContext('2d'); }
    if (t !== 'webgl2') return null; if (this._gl) return this._gl;
    const gl = createGL(Math.round(W * dpr), Math.round(H * dpr), { antialias: true, alpha: false, stencil: false, depth: true, preserveDrawingBuffer: true }, { contextType: 'webgl2' }); if (!gl) throw new Error('no webgl2');
    const px = s => { if (s instanceof Im) s = s.im; if (s instanceof nc.Image) { const c = nc.createCanvas(s.width, s.height); c.getContext('2d').drawImage(s, 0, 0); s = c; } const im = s.getContext('2d').getImageData(0, 0, s.width, s.height); return { width: im.width, height: im.height, data: new Uint8Array(im.data.buffer, im.data.byteOffset, im.data.byteLength) }; };
    const isSrc = s => s && typeof s === 'object' && !ArrayBuffer.isView(s); const T2 = gl.texImage2D.bind(gl), S2 = gl.texSubImage2D.bind(gl);
    gl.texImage2D = (...a) => { if (a.length === 6 && isSrc(a[5])) { const p = px(a[5]); return T2(a[0], a[1], a[2], p.width, p.height, 0, a[3], a[4], p.data); } return T2(...a); };
    gl.texSubImage2D = (...a) => { const l = a[a.length - 1]; if (isSrc(l)) { const p = px(l); if (a.length === 7) return S2(a[0], a[1], a[2], a[3], p.width, p.height, a[4], a[5], p.data); return S2(a[0], a[1], a[2], a[3], p.width, p.height, a[6], a[7], p.data); } return S2(...a); };
    this._gl = gl; mainCtx.gl = gl; mainCtx.canvas = this; return gl;
  };
  w.HTMLCanvasElement.prototype.getBoundingClientRect = function () { return { left: 0, top: 0, width: W, height: H, right: W, bottom: H }; };
  let now = 1000; const perf = { now: () => now }; set('performance', perf); try { Object.defineProperty(w, 'performance', { value: perf }); } catch (e) {}
  const api = { dom, w, raf, W, H, dpr, main: mainCtx, tick(ms = 33) { now += ms; const l = raf.splice(0); for (const f of l) f(now); }, shot(file, sw, sh) { const gl = mainCtx.gl; const W2 = sw || gl.drawingBufferWidth, H2 = sh || gl.drawingBufferHeight, b = new Uint8Array(W2 * H2 * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, W2, H2, gl.RGBA, gl.UNSIGNED_BYTE, b); const c = nc.createCanvas(W2, H2), x = c.getContext('2d'), d = x.createImageData(W2, H2); for (let y = 0; y < H2; y++) d.data.set(b.subarray((H2 - 1 - y) * W2 * 4, (H2 - y) * W2 * 4), y * W2 * 4); for (let i = 3; i < d.data.length; i += 4) d.data[i] = 255; x.putImageData(d, 0, 0); fs.writeFileSync(file, file.endsWith('.jpg') ? c.toBuffer('image/jpeg', 88) : c.toBuffer('image/png')); } };
  return api;
}
