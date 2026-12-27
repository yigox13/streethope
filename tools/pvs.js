// Görünürlük tablosunu hesaplar (geliştirme aracı): her hücrede birkaç noktadan parça kimliklerini çizip okur.
import * as W from '/src/world.js';
export async function compute(from = 0, to = 1e9, sizePx = 224) {
  const g = window.__game, T = g.THREE, R = g.renderer, ms = g.world.meshes, B = W.BOUNDS, sc = new T.Scene(), always = [];
  ms.forEach((m, i) => { if (m.material.transparent) { always.push(i); return; } const id = i + 1, q = new T.Mesh(m.geometry, new T.MeshBasicMaterial({ side: T.DoubleSide, map: m.material.alphaTest ? m.material.map : null, alphaTest: m.material.alphaTest || 0, fog: false })); q.material.onBeforeCompile = s => { s.uniforms.uI = { value: new T.Vector3((id & 255) / 255, (id >> 8 & 255) / 255, 0) }; s.fragmentShader = 'uniform vec3 uI;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'gl_FragColor=vec4(uI,1.);').replace('#include <colorspace_fragment>', ''); }; q.material.customProgramCacheKey = () => 'pvs' + (m.material.alphaTest ? 1 : 0); q.matrixAutoUpdate = false; sc.add(q); });
  const rt = new T.WebGLRenderTarget(sizePx, sizePx), cam = new T.PerspectiveCamera(92, 1, .05, 1400), px = new Uint8Array(sizePx * sizePx * 4), nb = Math.ceil(ms.length / 8), res = window.__pvs ??= {}; const fl = g.flow; fl.t = 0; fl.update({ x: -1.2, z: 42 }, 0);
  const sun = g.renderer.shadowMap.autoUpdate; g.renderer.shadowMap.autoUpdate = false; const t0 = performance.now(); let c = from;
  for (; c < Math.min(to, W.CW * W.CH) && performance.now() - t0 < 200000; c++) {
    const cx = c % W.CW, cz = (c / W.CW) | 0, pts = []; for (const [u, v] of [[2, 2], [6, 6], [6, 2], [2, 6]]) { const x = B.x0 + cx * 8 + u, z = B.z0 + cz * 8 + v; if (!fl.block[fl.id(x, z)]) pts.push([x, z]); } if (!pts.length) { res[c] = null; continue; }
    const bits = new Uint8Array(nb); for (const i of always) { const s = ms[i].geometry.boundingSphere; if (Math.hypot(s.center.x - pts[0][0], s.center.z - pts[0][1]) - s.radius < 110) bits[i >> 3] |= 1 << (i & 7); }
    pts.forEach(([x, z], k) => { for (let f = 0; f < 5; f++) { cam.position.set(x, 1.4 + (k % 2) * .5, z); cam.rotation.set(f === 4 ? Math.PI / 2 : 0, f === 4 ? 0 : f * Math.PI / 2, 0, 'YXZ'); cam.updateMatrixWorld(true); R.setRenderTarget(rt); R.clear(); R.render(sc, cam); R.readRenderTargetPixels(rt, 0, 0, sizePx, sizePx, px); for (let i = 0; i < px.length; i += 4) { const id = px[i] | px[i + 1] << 8; if (id && id <= ms.length && px[i + 2] === 0) bits[(id - 1) >> 3] |= 1 << ((id - 1) & 7); } } });
    res[c] = btoa(String.fromCharCode(...bits));
  }
  g.renderer.shadowMap.autoUpdate = sun; R.setRenderTarget(null); return c;
}
export const dump = () => JSON.stringify({ sig: W.signature(window.__game.world.meshes), cells: Array.from({ length: W.CW * W.CH }, (_, i) => window.__pvs[i] ?? null) });
