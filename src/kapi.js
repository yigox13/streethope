// Hazır bina modellerine kapı açar: kapı boşluğunu ve odayı üçgenlerden keser, içeriye metre ölçüsünde oda kurar.
// Ölçüler modelin kendi biriminde, f (zemin) ve h (kapı) metre. Yerel eksen: +z bina cephesi.
import * as THREE from 'three';
const M4 = (x, y, z, ry = 0, s = 1, rx = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));
// g: gövde dikdörtgenleri [x0,x1,z0,z1], r: oda, k: kapı [orta, genişlik, üst], z: kapı duvarının ön yüzü, zc: kesimin ucu, f: zemin, v: sundurma, t: tür, m: kapı malzemesi, e: ek engel [.., yükseklik]
export const TIP = {
  ev1: { g: [[-6.2, 6.2, -5.9, 2]], r: [-6, 6, -5.75, 1.75], k: [0, 1.4, 4.2], z: 2.05, f: .98, v: [-2.75, 2.5, 2, 6.4], kork: [5.9, 6.7], t: 'ev', m: 'ahsap' },
  ev2: { g: [[-8.4, 8.4, -8.4, 8.6]], r: [-8.2, 8.2, -6.4, 6.4], k: [0, 1.75, 3.35], z: 6.72, zc: 9, f: .24, t: 'ev', m: 'ahsap' },
  ev3: { g: [[-6.1, 6.1, -5.9, 3.2]], r: [-5.95, 5.95, -5.7, 2.95], k: [0, 1.7, 4.4], z: 3.25, f: .25, v: [-6.1, 6.1, 3.2, 5], t: 'ev', m: 'ahsap' },
  ev4: { g: [[-9.1, 4.4, -5.8, 5.7]], r: [-8.9, 4.2, -5.5, 5.3], k: [-3.75, 1.55, 3.6], z: 5.72, zc: 6, f: .48, t: 'ev', m: 'ahsap' },
  ev5: { g: [[-9.9, 9.8, -9.6, -1.2], [-9.9, 0, -1.2, 10]], r: [-9.4, 9.6, -9.4, -1.4], k: [4.5, 1.8, 4.1], z: -1.15, zc: .2, f: .3, v: [2.2, 9.7, -1.2, .9], t: 'ev', m: 'ahsap' },
  ev6: { g: [[-6.1, 6.1, -5.9, 1.8], [-6.1, 1.2, 1.8, 5.8]], r: [-5.75, 5.95, -5.7, 1.45], k: [3.8, 1.5, 3.35], z: 1.85, zc: 2.1, f: .2, v: [1.2, 6, 1.8, 3.6], t: 'ev', m: 'beyaz' },
  ev7: { g: [[-6, 6, -5.9, 4]], r: [-5.7, 5.7, -5.7, 3.65], k: [0, 1.45, 3.5], z: 4.1, f: .6, v: [-6, 6, 4, 5.95], t: 'ev', m: 'ahsap' },
  ev8: { g: [[-3.9, 4.1, -4.3, 3]], r: [-3.7, 3.95, -4.1, 2.75], k: [.05, 1.4, 3.15], z: 3.08, f: .55, v: [-3.8, 1.95, 3, 4.15], t: 'ev', m: 'eski' },
  ev9: { g: [[-7.9, 7.6, -6, 4.8]], r: [-7.7, 7.4, -5.7, 4.4], k: [0, 1.5, 3.4], z: 4.72, zc: 5, f: .18, v: [-2.1, 2, 4.8, 7], t: 'ev', m: 'ahsap' },
  yanik: { g: [[-5.7, 5.7, -2.9, 2.5]], r: [-5.4, 5.4, -2.65, 1.4], k: [0, 1.45, 4.3], z: 1.8, zc: 5.6, f: .6, e: [[-4, 4, 2.5, 5, .6]], t: 'yanik', m: 'eski' },
  otel: { g: [[-11.2, 11.2, -9.6, 5.9], [-2.3, 2.3, 5.9, 9.2]], r: [-10.9, 10.9, -9.3, 5.5], k: [0, 1.9], z: 9.2, zc: 9.6, f: .2, h: 2.7, t: 'otel', m: 'cam', H: 3.4 },
  deco: { g: [[-14, 14, -9, 9.1], [-17.4, -7.4, 9.1, 15.8], [7.4, 17.4, 9.1, 15.8], [-17.4, -7.4, -15.8, -9], [7.4, 17.4, -15.8, -9]], r: [-13.4, 13.4, -8.8, 8.5], k: [0, 2.6], z: 9.2, f: .15, h: 2.8, t: 'vezne', m: 'cam', H: 3.6 },
  cam: { g: [[-27, 27, -26, 25.6]], r: [-24, 24, -24, 23.8], k: [0, 4.4], z: 25.6, zc: 28, f: .15, h: 2.8, t: 'ofis', m: 'cam', H: 3.6 },
  ofis: { g: [[-20.9, 20.9, -20.6, 20.8]], r: [-16.5, 16.5, -16.5, 16.6], k: [.7, 5], z: 17.3, zc: 21.2, f: .15, zp: 34.4, ph: 1.75, e: [[-34, 34, 20.8, 34.3], [-34, -20.9, -34.3, 20.8], [20.9, 34, -34.3, 20.8], [-20.9, 20.9, -34.3, -20.6]], t: 'klinik', m: 'cam', H: 3.6 },
  insaat: { g: [[-4.8, 28.2, -20.6, 20.7]], r: [-2.4, 27.4, -20, 20.1], k: [13.6, 4.4], z: 20.8, zc: 21.6, f: .15, h: 2.8, t: 'ofis', m: 'metal', H: 3.6 },
  kule: { g: [[-8.2, 6.9, -16.2, 3.8]], r: [-7.2, 6, -15.4, 3.2], k: [-.7, 2.5], z: 3.9, zc: 4.4, f: .42, v: [[-17, 17, -8, 8], [-12.5, 12.5, 8, 13], [-7, 7, 13, 16.6], [-12.5, 12.5, -13, -8], [-7, 7, -16.6, -13]], h: 2.7, t: 'ofis', m: 'metal', H: 3.4 },
  blok: { g: [[-11.6, 11.4, -9.4, 8.4], [-1.7, 1.4, 8.4, 9.4]], r: [-10.7, 10.5, -8, 8], k: [-.1, 1.7], z: 9.4, zc: 9.8, f: .15, h: 2.7, t: 'otel', m: 'metal', H: 3.4 },
  camofis: { g: [[-14.2, 12, -12.8, 12.6]], r: [-13.5, 11.2, -12, 11], k: [-1, 2.3], z: 11.65, zc: 12.9, f: .15, h: 2.7, t: 'ofis', m: 'cam', H: 3.6 },
  ofis6: { g: [[-10.9, 9.5, -10.9, 8.9], [-3, 2.8, 8.9, 9.8]], r: [-10.5, 9.2, -10.5, 8.4], k: [-.75, 2.1], z: 9.8, zc: 10.6, f: .2, h: 2.7, t: 'vezne', m: 'cam', H: 3.5 },
  pasaj: { g: [[-22.2, 22.2, -13.5, 12.1]], r: [-19.4, 20, -13.2, 11.5], k: [-.05, 2, 4.75], z: 12.2, zc: 12.6, f: .15, t: 'plak', m: 'metal' },
  burger: { g: [[-6.6, 6.6, -6.2, 4.2]], r: [-6.4, 6.2, -6, 3.8], k: [-1.85, 1.9, 4.6], z: 4.25, zc: 4.8, f: .12, t: 'lokanta', m: 'cam', H: 3 },
  super: { g: [[-20.7, 20.7, -13, 3], [-8, 7.7, 3, 11.8]], r: [-7.2, 7.4, -3.2, 11.2], k: [-.1, 2.6, 5.9], z: 11.5, zc: 12, f: .12, t: 'icki', m: 'cam', H: 3.8 },
  donut: { g: [[-4.8, 4.7, -4.5, 4.1], [-2.2, 1.9, 4.1, 4.9]], r: [-4, 4.1, -4.3, 3.8], k: [-.05, 1.9, 3.3], z: 4.9, zc: 5.4, f: .2, t: 'lokanta', m: 'metal', H: 3 },
  market: { g: [[-9.2, 9.2, -4.6, 3.05]], r: [-8.95, 8.95, -4.4, 2.75], k: [0, 1.9, 3.7], z: 3.1, zc: 3.6, f: .2, v: [-9.2, 9.2, 3.05, 4.4], t: 'icki', m: 'cam', H: 3.1 },
  ambar: { g: [[-15, 15, -10.4, 8.8], [-12.4, -5.9, 8.8, 11.4]], r: [-14.6, 14.6, -9.9, 7.8], k: [-.15, 2.8, 4.6], z: 8.75, zc: 9.4, f: .12, t: 'depo', m: 'kepenk', H: 4.4 },
  ambar2: { g: [[-9.3, 9.3, -9, 9.6]], r: [-8.9, 8.9, -8.5, 3.2], k: [0, 2.8, 7], z: 3.7, zc: 10.6, f: .12, zp: 9.7, ph: 1.5, t: 'depo', m: 'kepenk', H: 4.2 },
  fabrika: { g: [[-23, 23, -11, 9.6]], r: [-22.6, 22.6, -10.7, 9.1], k: [0, 3, 6.6], z: 9.9, zc: 10.8, f: .12, t: 'depo', m: 'kepenk', H: 4.4 },
};

// Üçgenleri dışbükey kutulardan arındırır: kutuya giren parçalar atılır, kesilen kenarlar yeniden üçgenlenir.
export function kes(geo, kutular) {
  const src = geo.attributes, n = src.position.count, V = 8, A = []; for (let i = 0; i < n; i++) A.push(src.position.getX(i), src.position.getY(i), src.position.getZ(i), src.normal.getX(i), src.normal.getY(i), src.normal.getZ(i), src.uv.getX(i), src.uv.getY(i));
  let I = geo.index ? Array.from(geo.index.array) : [...Array(n).keys()]; const nv = v => { const i = A.length / V; for (const q of v) A.push(q); return i; }, at = i => A.slice(i * V, i * V + V);
  for (const b of kutular) { // [x0,x1,y0,y1,z0,z1]
    const out = []; for (let t = 0; t < I.length; t += 3) { const ix = [I[t], I[t + 1], I[t + 2]]; let ayri = false; for (let k = 0; k < 3 && !ayri; k++) { const p = ix.map(i => A[i * V + k]); ayri = Math.max(...p) <= b[k * 2] || Math.min(...p) >= b[k * 2 + 1]; } if (ayri) { out.push(...ix); continue; }
      let P = ix.map(at); const ek = []; for (let q = 0; q < 6 && P.length; q++) { const k = q >> 1, s = q & 1 ? -1 : 1, d = v => (v[k] - b[q]) * s, ic = [], dis = []; for (let i = 0; i < P.length; i++) { const u = P[i], w = P[(i + 1) % P.length], a = d(u), c = d(w); (a >= 0 ? ic : dis).push(u); if (a >= 0 !== c >= 0) { const f = a / (a - c), m = u.map((x, j) => x + (w[j] - x) * f); ic.push(m); dis.push(m); } } if (dis.length > 2) ek.push(dis); P = ic; }
      if (!P.length) { out.push(...ix); continue; } for (const p of ek) { const j = p.map(nv); for (let i = 1; i < j.length - 1; i++) out.push(j[0], j[i], j[i + 1]); } } I = out;
  }
  const g = new THREE.BufferGeometry(), m = A.length / V, al = (o, k) => { const f = new Float32Array(m * k); for (let i = 0; i < m; i++) for (let j = 0; j < k; j++) f[i * k + j] = A[i * V + o + j]; return new THREE.BufferAttribute(f, k); };
  g.setAttribute('position', al(0, 3)); g.setAttribute('normal', al(3, 3)); g.setAttribute('uv', al(6, 2)); g.setIndex(new THREE.BufferAttribute(Uint32Array.from(I), 1)); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
}
// dikdörtgenlerden bir deliği çıkarır
const cikar = (L, [a, b, c, d]) => L.flatMap(r => { const [x0, x1, z0, z1, h] = r; if (a >= x1 || b <= x0 || c >= z1 || d <= z0) return [r]; const o = []; if (a > x0) o.push([x0, a, z0, z1, h]); if (b < x1) o.push([b, x1, z0, z1, h]); const p = Math.max(x0, a), q = Math.min(x1, b); if (c > z0) o.push([p, q, z0, c, h]); if (d < z1) o.push([p, q, d, z1, h]); return o; }).filter(r => r[1] - r[0] > .04 && r[3] - r[2] > .04);

// T: tür tanımı, s: yatay ölçek, e0/e1: en küçük ve en büyük düşey ölçek, y: modelin kaldırıma göre yüksekliği
export function odaKur(T, geo, s, e0, e1, y, { Batcher, ic, duvar, zemin, tavan, renk, golge, siva }) {
  const { C, R } = ic, B = new Batcher(1e6), box = new THREE.BoxGeometry(1, 1, 1), pl = new THREE.PlaneGeometry(1, 1), F = T.f, H = T.H || 2.9, h = T.h || 2.45, cx = T.k[0] * s, w = Math.max(T.k[1] * s, 1.45), w0 = cx - w / 2, w1 = cx + w / 2, zf = T.z * s;
  // oda: en çok 15 x 13 metre, kapıya göre ortalanır
  let [x0, x1, z0, z1] = T.r.map(v => v * s); if (x1 - x0 > 15) { x0 = Math.max(x0, Math.min(cx - 6.5, x1 - 15)); x1 = x0 + 15; } if (z1 - z0 > 13) z0 = z1 - 13; const W = x1 - x0, D = z1 - z0;
  const Y = (v, e) => (v - y) / e, ust = T.k[2] ? T.k[2] * e1 + y : (h + .12) * e1 / e0 - y * (e1 / e0 - 1), topM = Math.max(Y(h + .1, e0), T.k[2] || 0), on = Math.max(zf + .06, (T.zp || 0) * s, Array.isArray(T.v?.[0]) ? 0 : (T.v?.[3] ?? 0) * s);
  const kutu = [[x0 / s, x1 / s, Y(F - .04, e1) - (e1 > e0 ? 1 : 0), Y(F + H + .05, e0), z0 / s, z1 / s], [w0 / s, w1 / s, Y(F, e1) - (e1 > e0 ? .6 : 0), topM, z1 / s - .1, Math.max((T.zc || 0), T.z + .25, T.zp || 0)]]; if (T.kork) kutu.push([w0 / s, w1 / s, Y(F, e1) + .02, Y(F, e1) + 1.6, ...T.kork]);
  const near = kes(geo, kutu), add = (a, b, c, d, e, f, m, o) => B.add(box, M4((a + b) / 2, (c + d) / 2, (e + f) / 2, 0, [b - a, d - c, f - e]), m, { shadow: false, ...o });
  const tn = renk[(R() * renk.length) | 0], dv = { planar: 2, tint: T.t === 'yanik' ? 0x2c2826 : tn }, zm = zemin[T.t] || zemin.ofis, k = { ahsap: C.ahsap, beyaz: C.beyaz, eski: C.koyuA, cam: C.koyuM, metal: C.gri, kepenk: C.koyuM }[T.m];
  // kabuk
  B.add(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), M4((x0 + x1) / 2, F + .015, (z0 + z1) / 2, 0, [W, 1, D]), zm, { planar: 1.6, shadow: false }); add(x0, x1, F + H - .03, F + H + .03, z0, z1, T.t === 'ev' ? siva : T.t === 'yanik' ? duvar : tavan, { planar: 2.4, tint: T.t === 'yanik' ? 0x3a3532 : 0xd8d2c4 });
  // modelin tek yüzlü duvarları güneşi geçirir: odayı saran görünmez gölge kutuları
  { const q = .25, sb = (...a) => add(...a, golge); sb(x0 - q, x1 + q, F + H + .06, F + H + .3, z0 - q, z1 + q); sb(x0 - q, x0 - .05, 0, F + H + .1, z0 - q, z1 + q); sb(x1 + .05, x1 + q, 0, F + H + .1, z0 - q, z1 + q); sb(x0, x1, 0, F + H + .1, z0 - q, z0 - .05); sb(x0, w0, 0, F + H + .1, z1 + .02, z1 + q); sb(w1, x1, 0, F + H + .1, z1 + .02, z1 + q); sb(w0, w1, F + h, F + H + .1, z1 + .02, z1 + q); }
  for (const [a, b] of [[x0, x0 + .03], [x1 - .03, x1]]) add(a, b, F, F + H, z0, z1, duvar, dv); add(x0, x1, F, F + H, z0, z0 + .03, duvar, dv); add(x0, w0, F, F + H, z1 - .03, z1, duvar, dv); add(w1, x1, F, F + H, z1 - .03, z1, duvar, dv); add(w0, w1, F + h, F + H, z1 - .03, z1, duvar, dv);
  for (const [a, b, c, d] of [[x0, x1, z0 + .03, z0 + .05], [x0 + .03, x0 + .05, z0, z1], [x1 - .05, x1 - .03, z0, z1], [x0, w0, z1 - .05, z1 - .03], [w1, x1, z1 - .05, z1 - .03]]) add(a, b, F, F + .11, c, d, C.koyuA);
  // kapı kasası, eşik ve üstteki dolgu
  add(w0 - .02, w1 + .02, F - .3, F + .02, z1 - .02, Math.max(on, zf + .04), C.tas); for (const [a, b, c, d] of [[w0 - .02, w0 + .05, w0 - .13, w0 + .05], [w1 - .05, w1 + .02, w1 - .05, w1 + .13]]) { add(a, b, F, F + h, z1 - .05, zf + .03, k); add(c, d, F, F + h + .1, zf - .03, zf + .06, k); } add(w0, w1, F + h - .05, F + h, z1 - .05, zf + .03, k); add(w0 - .13, w1 + .13, F + h, F + h + .1, zf - .03, zf + .065, k); if (ust > F + h + .1) add(w0 - .06, w1 + .06, F + h + .1, ust + .08, zf - .05, zf + .035, k);
  if (T.zp) for (const [a, b] of [[w0 - .2, w0 + .02], [w1 - .02, w1 + .2]]) add(a, b, F - .1, T.ph, zf, T.zp * s, C.tas); // kaidenin içinden geçen giriş
  // açık kapı kanadı içeride, duvara yaslı
  if (T.m === 'kepenk') { add(w0 - .1, w1 + .1, F + h - .32, F + h + .05, z1 - .4, z1 - .04, C.gri); for (const q of [w0 - .09, w1 + .02]) add(q, q + .07, F, F + h, z1 - .12, z1 - .03, C.gri); }
  else { const lw = w > 1.7 ? w / 2 : w - .1; for (const q of w > 1.7 ? [-1, 1] : [w0 - x0 > 1.2 ? -1 : 1]) { const L = M4(q < 0 ? w0 : w1, F, z1 - .06).multiply(M4(0, 0, 0, q < 0 ? -.35 : .35)), p = (a, b, c, d, m, o = {}) => B.add(box, L.clone().multiply(M4(q * (a + b) / 2, (c + d) / 2, -.03 - (o.on || 0), 0, [b - a, d - c, o.t || .045])), m, { shadow: false }); if (T.m === 'cam') { for (const [a, b, c, d] of [[0, .07, 0, h - .06], [lw - .07, lw, 0, h - .06], [0, lw, 0, .16], [0, lw, h - .15, h - .06], [0, lw, 1, 1.05]]) p(a, b, .01 + c, d, k); p(.07, lw - .07, .16, h - .15, ic.cam, { t: .012 }); } else { p(0, lw, .01, h - .06, k); for (const [c, d] of [[.2, .95], [1.15, h - .25]]) p(.14, lw - .14, c, d, T.m === 'beyaz' ? C.krem : C.koyuA, { t: .055 }); } p(lw - .12, lw - .06, .98, 1.04, C.krom, { t: .14 }); } }
  // pencereler: perdeli, dışarıdan ışık alan sahte camlar
  const pen = (px, py, pz, ry, a, b) => { const M = M4(px, py, pz, ry), q = (dx, dy, dz, u, v, t, m) => B.add(box, M.clone().multiply(M4(dx, dy, dz, 0, [u, v, t])), m, { shadow: false }); q(0, 0, .01, a, b, .02, ic.isik); for (const i of [-1, 1]) { q(i * a / 2, 0, .03, .08, b + .08, .06, k === C.koyuM ? C.koyuM : C.krem); q(0, i * b / 2, .03, a + .08, .08, .06, k === C.koyuM ? C.koyuM : C.krem); q(i * (a / 2 - a * .13), .02, .055, a * .28, b + .1, .03, T.t === 'yanik' ? C.siyah : C.bej); } q(0, 0, .03, .04, b, .04, C.krem); q(0, 0, .03, a, .04, .04, C.krem); };
  if (T.t !== 'depo') { const by = F + 1.55, dz = z1 - .035; for (const [a, b] of [[x0, w0], [w1, x1]]) if (b - a > 2.2) { const u = Math.min(T.m === 'cam' ? 3 : 1.5, b - a - 1.2); pen((a + b) / 2, by, dz, Math.PI, u, T.m === 'cam' ? 1.7 : 1.2); } if (T.t === 'ev') { pen(x0 + .035, by, z0 + D * .72, Math.PI / 2, 1.1, 1.1); pen(x1 - .035, by, z0 + D * .72, -Math.PI / 2, 1.1, 1.1); } }
  else for (let q = x0 + 2.5; q < x1 - 1.5; q += 3.6) pen(q, F + H - .75, z0 + .035, 0, 2.2, .7);
  // basamaklar
  const kat = [[x0, x1, z0, z1, F], [w0 - .1, w1 + .1, z1 - .1, on, F]], n = Math.ceil(F / .19); for (const v of Array.isArray(T.v?.[0]) ? T.v : T.v ? [T.v] : []) kat.push([...v.map(q => q * s), F]); if (F > .3) { for (let i = 1; i < n; i++) add(w0 - .25, w1 + .25, 0, F * (1 - i / n), on, on + i * .3, C.tas); kat.push([w0 - .25, w1 + .25, on - .02, on + (n - 1) * .3 + .15, F, 0]); }
  // engeller
  const govde = [...T.g.map(r => [...r.map(v => v * s), 20]), ...(T.e || []).map(([a, b, c, d, q]) => [a * s, b * s, c * s, d * s, q ?? 20])], cols = cikar(cikar(govde, [x0 + .05, x1 - .05, z0 + .05, z1 - .05]), [w0, w1, z1 - .3, on + 9]).map(([a, b, c, d, q]) => [a, b, c, d, q]);
  if (F > .5 && T.v && !Array.isArray(T.v[0])) { const [a, b, c, d] = T.v.map(v => v * s), q = F + .1; cols.push([a, a + .08, c, d, q], [b - .08, b, c, d, q], [a, w0 - .1, d - .08, d, q], [w1 + .1, b, d - .08, d, q]); } if (F > .5) for (const q of [w0 - .3, w1 + .22]) cols.push([q, q + .08, on, on + (n - 1) * .3, F * .7]);
  // eşya
  const son = Math.max(on + (F > .3 ? n * .3 : 0), ...govde.filter(r => r[0] < cx && r[1] > cx).map(r => r[3])), gec = [[[cx, son + 1], [cx, z1 - 1.2]]]; let loot = null; const K = M4(x0, F, z1); ic.doldur(T.t, { w: W, d: D, H, kapi: cx - x0, bina: 1, add: (g, m, mat, o) => B.add(g, new THREE.Matrix4().multiplyMatrices(K, m), mat, { shadow: false, ...o }), obj: (m, t) => B.addObject(m, new THREE.Matrix4().multiplyMatrices(K, t), { shadow: false }), col: (a, b, c, d, q) => cols.push([x0 + a, x0 + b, z1 + c, z1 + d, F + .15 + q]), gec: (a, b, c, d) => gec.push([[x0 + a, z1 + b], [x0 + c, z1 + d]]), loot: (a, b, c) => { loot = new THREE.Vector3(x0 + a, F + b, z1 + c); } });
  const v = (a, b, c) => new THREE.Vector3(a, b, c);
  return { near, icp: B.parts(), cols, kat, tapa: M4(cx, F + h / 2, z1 - .02, 0, [w, h, 1]), son, oda: { tur: T.t, w: W, d: D, y: F, loot, kapi: v(cx, 0, son + .7), orta: v((x0 + x1) / 2, F, (z0 + z1) / 2), giris: v(cx, F, z1 - 1.1), yon: 0, gec: gec.map(l => l.map(([a, c]) => v(a, F, c))) } };
}
