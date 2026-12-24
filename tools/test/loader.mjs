import { registerHooks } from 'node:module'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const V = pathToFileURL(path.resolve(new URL('../../vendor/three.module.min.js', import.meta.url).pathname)).href;
registerHooks({ resolve(s, c, n) { return s === 'three' ? { url: V, format: 'module', shortCircuit: true } : n(s, c); } });
