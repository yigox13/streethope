import * as THREE from 'three';
// Hazır araba modelleri tek parçadır. Tekerlekler burada gövdeden ayrılır: köşe belleği ortak kalır, yalnızca üçgen listeleri bölünür.
// Tekerleği ayrı ada olan modellerde ada bulunur; gövdeye kaynaklı olanlarda [z, yarıçap, iç yüz] silindiri kullanılır.
const WELD = { pickup: [[1.765, .435, .62], [-1.4, .43, .62]], sedanb: [[1.482, .364, .56], [-1.357, .366, .56]], sedanm: [[1.475, .358, .54], [-1.341, .36, .54]], ambulance: [[2.538, .522, .7], [-1.758, .53, .6]], army: [[1.937, .668, .78], [-1.35, .65, .78], [-2.335, .64, .78]], mrap: [[1.582, .512, .62], [-1.413, .512, .62]] };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export function splitWheels(k, geo) {
  const P = geo.attributes.position, I = geo.index.array, n = P.count, T = I.length / 3, X = i => P.getX(i), Y = i => P.getY(i), Z = i => P.getZ(i), own = new Int8Array(T).fill(-1), W = [];
  if (WELD[k]) {
    for (const [z, r, inn] of WELD[k]) for (const s of [-1, 1]) W.push({ c: V(0, r, z), r, s, inn, front: z > 0, x0: 9, x1: 0 });
    for (let t = 0; t < T; t++) { const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2], cx = (X(a) + X(b) + X(c)) / 3; const cy = (Y(a) + Y(b) + Y(c)) / 3; let best = -1, bd = 9; W.forEach((w, i) => { if (cx * w.s < w.inn * (cy < w.r * .55 ? .7 : 1)) return; const lim = cy < w.r * .85 ? 1.15 : cy < w.r * 1.2 ? 1.09 : 1.035; let d = 0; for (const v of [a, b, c]) d = Math.max(d, Math.hypot(Y(v) - w.r, Z(v) - w.c.z) / w.r); if (d < lim && d < bd) { bd = d; best = i; } }); own[t] = best; if (best >= 0) { const w = W[best], q = Math.abs(cx); w.x0 = Math.min(w.x0, q); w.x1 = Math.max(w.x1, q); } }
    for (const w of W) w.c.x = w.s * (w.x0 + w.x1) / 2;
  } else {
    const key = new Map(), id = new Int32Array(n), par = []; for (let i = 0; i < n; i++) { const h = `${Math.round(X(i) * 5e3)},${Math.round(Y(i) * 5e3)},${Math.round(Z(i) * 5e3)}`; let q = key.get(h); if (q === undefined) { q = par.length; key.set(h, q); par.push(q); } id[i] = q; }
    const f = a => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; }; for (let t = 0; t < T; t++) { const a = f(id[I[t * 3]]); par[f(id[I[t * 3 + 1]])] = a; par[f(id[I[t * 3 + 2]])] = f(a); }
    const box = new Map(); for (let i = 0; i < I.length; i++) { const r = f(id[I[i]]); let b = box.get(r); if (!b) box.set(r, b = new THREE.Box3()); b.expandByPoint(V(X(I[i]), Y(I[i]), Z(I[i]))); }
    const at = new Map(); for (const [r, b] of box) { const s = b.getSize(V()), c = b.getCenter(V()); if (b.min.y < .06 && s.y > .5 && s.y < 1.1 && Math.abs(s.y - s.z) < .12 && s.x < .45 && Math.abs(c.x) > .5) { at.set(r, W.length); W.push({ c, r: (s.y + s.z) / 4, s: Math.sign(c.x), front: c.z > 0 }); } }
    for (let t = 0; t < T; t++) own[t] = at.get(f(id[I[t * 3]])) ?? -1;
  }
  const part = q => { const l = []; for (let t = 0; t < T; t++) if (own[t] === q) l.push(I[t * 3], I[t * 3 + 1], I[t * 3 + 2]); const g = new THREE.BufferGeometry(); for (const a in geo.attributes) g.setAttribute(a, geo.attributes[a]); g.setIndex(new THREE.BufferAttribute(n > 65535 ? Uint32Array.from(l) : Uint16Array.from(l), 1)); g.boundingSphere = geo.boundingSphere ?? (geo.computeBoundingSphere(), geo.boundingSphere); return g; };
  // Kaynaklı tekerleğin iç yüzü modelde yoktur; direksiyon kırılınca boşluk görünmesin diye lastik renginde bir göbekle doldurulur
  const core = (g, w) => {
    if (w.inn === undefined) return g; const ix = g.index.array, map = new Map(), o = {}; for (const v of ix) if (!map.has(v)) map.set(v, map.size); let uv = 0, bd = 1e9; for (const v of map.keys()) { const e = Math.abs(Math.hypot(Y(v) - w.r, Z(v) - w.c.z) - w.r * .97) + Math.abs(Math.abs(X(v)) - w.x1 + .06) * .5 + (Y(v) > w.r ? 1 : 0); if (e < bd) { bd = e; uv = v; } }
    const L = Math.max(.1, (w.x1 - w.inn) * .62), cy = new THREE.CylinderGeometry(w.r * .955, w.r * .955, L, 22).rotateZ(Math.PI / 2).translate(w.s * (w.inn + L / 2), w.r, w.c.z), r = new THREE.BufferGeometry(), n0 = map.size, n1 = cy.attributes.position.count;
    for (const a in g.attributes) { const s = g.attributes[a], c = s.itemSize, d = new Float32Array((n0 + n1) * c); for (const [v, i] of map) for (let j = 0; j < c; j++) d[i * c + j] = s.getComponent(v, j); for (let i = 0; i < n1; i++) for (let j = 0; j < c; j++) d[(n0 + i) * c + j] = a === 'uv' ? s.getComponent(uv, j) : cy.attributes[a]?.getComponent(i, j) ?? 1; r.setAttribute(a, new THREE.BufferAttribute(d, c)); }
    r.setIndex([...Array.from(ix, v => map.get(v)), ...Array.from(cy.index.array, v => v + n0)]); r.computeBoundingSphere(); return r;
  };
  return { body: part(-1), wheels: W.map((w, i) => ({ geo: core(part(i), w), c: w.c, r: w.r, front: w.front, s: w.s })) };
}
// Sürülen aracın çizimi: gövde ve en çok altı tekerlek, park hâlindeki örneklerle aynı malzemeyi kullanır.
export class Rig {
  constructor(scene, city, kinds) {
    this.city = city; this.set = {}; for (const k of kinds) { const m = city.obj[k]?.near[0]; if (m) this.set[k] = { ...splitWheels(k, m.geometry), mat: m.material }; }
    const s0 = Object.values(this.set)[0], mk = geo => { const m = new THREE.InstancedMesh(geo, s0.mat, 1); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3).fill(1), 3); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.visible = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m; };
    this.body = mk(s0.body); this.wh = Array.from({ length: 6 }, () => mk(s0.wheels[0].geo));
    this.a = 0; this.b = 0; this.M = new THREE.Matrix4(); this.R = new THREE.Matrix4(); this.Q = new THREE.Matrix4(); this.S = new THREE.Matrix4();
  }
  on(t, k) { const s = this.cur = this.set[k]; this.t = t; if (!s) return; t.drv = true; this.city.dirty = true; const c = t.tint; [this.body, ...this.wh].forEach((m, i) => { const w = i ? s.wheels[i - 1] : null; m.visible = !i || !!w; if (!m.visible) return; m.geometry = i ? w.geo : s.body; m.material = s.mat; c ? m.setColorAt(0, c) : m.instanceColor.array.fill(1); m.instanceColor.needsUpdate = true; }); this.body.visible = true; }
  off() { if (!this.t) return; this.t.drv = false; this.t = this.cur = null; this.city.dirty = true; for (const m of [this.body, ...this.wh]) m.visible = false; }
  // base: yere oturan çerçeve, tilt: yaylanan gövde. ön ve arka ayrı döner; steer yalnızca öndedir.
  pose(base, tilt, va, vb, steer, dt) {
    const s = this.cur; if (!s) return; this.body.setMatrixAt(0, tilt); this.body.instanceMatrix.needsUpdate = true; s.wheels.forEach((w, i) => { w.a = ((w.a || 0) + (w.front ? va : vb) / w.r * dt) % 6.28318; const M = this.M.copy(base).multiply(this.Q.makeTranslation(w.c.x, w.c.y, w.c.z)); if (w.front) M.multiply(this.R.makeRotationY(steer)); M.multiply(this.R.makeRotationX(w.a)).multiply(this.Q.makeTranslation(-w.c.x, -w.c.y, -w.c.z)); this.wh[i].setMatrixAt(0, M); this.wh[i].instanceMatrix.needsUpdate = true; });
  }
}
