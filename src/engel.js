import * as THREE from 'three';
import { groundY } from './world.js';
import { clamp, damp, rand } from './util.js';
// Arabayla itilen her şey: beton bariyer, kum torbası, ahşap barikat ve park hâlindeki araçlar.
// Yerde kayan dikdörtgenler olarak çözülür (ayıran eksen testi + itme); devrilme ve sıçrama yalnızca parçalardadır.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const MASS = { concrete_road_barrier: .55, concrete_road_barrier_02: .5, sandbag: .3, barricade: .05, bus: 6, army: 5, mrap: 5.5, ambulance: 2.6, van: 1.5, minivan: 1.5, suv: 1.6, policesuv: 1.7, pickup: 1.6, tir: 9 }, PIECE = /barrier|sandbag|barricade/;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), T1 = new THREE.Matrix4(), T2 = new THREE.Matrix4(), T3 = new THREE.Matrix4();
const axes = o => { const s = Math.sin(o.yaw), c = Math.cos(o.yaw); return [c, -s, s, c]; }; // yan (x,z), ön (x,z)
// a ve b: {x,z,yaw,hw,hl}. Örtüşmüyorsa null; yoksa a'dan b'ye bakan eksen, derinlik ve değme noktası.
function sat(a, b) {
  const A = axes(a), B = axes(b), dx = b.x - a.x, dz = b.z - a.z; let bd = 1e9, nx = 0, nz = 0;
  for (const [ux, uz] of [[A[0], A[1]], [A[2], A[3]], [B[0], B[1]], [B[2], B[3]]]) { const ra = a.hw * Math.abs(A[0] * ux + A[1] * uz) + a.hl * Math.abs(A[2] * ux + A[3] * uz), rb = b.hw * Math.abs(B[0] * ux + B[1] * uz) + b.hl * Math.abs(B[2] * ux + B[3] * uz), d = dx * ux + dz * uz, o = ra + rb - Math.abs(d); if (o <= 0) return null; if (o < bd) { bd = o; const s = d < 0 ? -1 : 1; nx = ux * s; nz = uz * s; } }
  // değme noktası: birbirinin içinde kalan köşelerin ortası
  let px = 0, pz = 0, n = 0; const add = (p, P, q, D) => { for (const i of [-1, 1]) for (const j of [-1, 1]) { const x = p.x + P[0] * p.hw * i + P[2] * p.hl * j, z = p.z + P[1] * p.hw * i + P[3] * p.hl * j, u = x - q.x, w = z - q.z; if (Math.abs(u * D[0] + w * D[1]) < q.hw + .02 && Math.abs(u * D[2] + w * D[3]) < q.hl + .02) { px += x; pz += z; n++; } } }; add(a, A, b, B); add(b, B, a, A); if (!n) { px = (a.x + b.x) / 2; pz = (a.z + b.z) / 2; n = 1; }
  return { nx, nz, d: bd, px: px / n, pz: pz / n };
}
export class Engel {
  constructor(g) {
    this.g = g; const W = this.w = g.world; this.live = new Set(); this.touched = new Map(); this.all = []; this.near = []; this.nt = 0; this.dirty = false;
    for (const k in W.city.obj) for (const t of W.city.obj[k].list) if (t.cols && (PIECE.test(k) || W.city.dim[k])) { t.k ??= k; for (const c of t.cols) c.own = t; this.all.push(t); }
    this.size = {}; for (const k of ['concrete_road_barrier', 'concrete_road_barrier_02', 'sandbag', 'barricade']) this.size[k] = new THREE.Box3().setFromObject(g.assets.models[k]);
  }
  body(t) {
    if (t.b) return t.b; const p = V(), s = V(); t.m.decompose(p, Q, s); const e = new THREE.Euler().setFromQuaternion(Q, 'YXZ'), bx = this.size[t.k], d = bx ? bx.getSize(V()) : this.w.city.dim[t.k], pc = !!bx; if (!this.touched.has(t)) this.touched.set(t, { m: t.m.clone(), x: t.x, z: t.z, cols: t.cols });
    return t.b = { t, x: p.x, y: p.y, z: p.z, yaw: e.y, rx: pc ? 0 : e.x, rz: pc ? 0 : e.z, s, hw: d.x * s.x / 2 * (pc ? 1 : .94), hl: d.z * s.z / 2 * (pc ? 1 : .98), h: d.y * s.y, vx: 0, vz: 0, vy: 0, w: 0, a: 0, av: 0, dir: 1, m: MASS[t.k] ?? 1.3, pc, alongX: d.x * s.x > d.z * s.z, thick: Math.min(d.x * s.x, d.z * s.z), still: 0 };
  }
  wake(b) { b.still = 0; if (this.live.has(b)) return; this.live.add(b); for (const c of b.t.cols) c.off = true; }
  // Çevredeki adaylar saniyede birkaç kez toplanır
  gather(x, z, dt) { if ((this.nt -= dt) > 0 && Math.hypot(x - this.nx, z - this.nz) < 6) return; this.nt = .4; this.nx = x; this.nz = z; this.near = this.all.filter(t => !t.drv && !t.lock && Math.abs(t.x - x) < 26 && Math.abs(t.z - z) < 26); }
  // İki cisim arasında itme. e: sekme. Dönen: a'nın hız kaybı
  hit(a, b, c, e, fa, fb) {
    const rax = c.px - a.x, raz = c.pz - a.z, rbx = c.px - b.x, rbz = c.pz - b.z, wa = a.w || 0, wb = b.w || 0, vx = (b.vx + wb * rbz) - (a.vx + wa * raz), vz = (b.vz - wb * rbx) - (a.vz - wa * rax), vn = vx * c.nx + vz * c.nz; if (vn >= 0) return 0;
    const ia = fa ? 0 : 1 / a.m, ib = fb ? 0 : 1 / b.m, I = o => o.m * (o.hw * o.hw + o.hl * o.hl) / 3, ca = raz * c.nx - rax * c.nz, cb = rbz * c.nx - rbx * c.nz, k = ia + ib + (fa ? 0 : ca * ca / I(a)) + (fb ? 0 : cb * cb / I(b)); if (!k) return 0; const j = -(1 + e) * vn / k;
    a.vx -= c.nx * j * ia; a.vz -= c.nz * j * ia; b.vx += c.nx * j * ib; b.vz += c.nz * j * ib; if (!fa) a.w = wa - ca * j / I(a); if (!fb) b.w = wb + cb * j / I(b); return j * ia;
  }
  tip(b, dv, nx, nz) { if (!b.pc || dv < 2.2) return; const s = Math.sin(b.yaw), c = Math.cos(b.yaw), side = b.alongX ? nx * s + nz * c : nx * c - nz * s; b.dir = side < 0 ? -1 : 1; b.av += Math.abs(side) * Math.min(7, dv * .55) * (b.t.k === 'sandbag' ? .25 : 1); b.vy = Math.max(b.vy, Math.min(3.2, dv * .16) * (b.m < .1 ? 1.5 : 1)); }
  // Sürülen araç: c.v, c.vx... car.js'ten gelir. Aracın kaybettiği hız döner.
  car(c, dt) {
    this.gather(c.x, c.z, dt); let lost = 0; const a = c.eb ??= { m: 1.3 * c.ms }; a.x = c.x; a.z = c.z; a.yaw = c.yaw; a.hw = c.hw * .95; a.hl = c.hl; a.vx = c.vx; a.vz = c.vz; a.w = 0; const R = c.hl + 1;
    for (const t of this.near) { if (t.drv || t.lock) continue; const dx = t.x - c.x, dz = t.z - c.z; if (dx * dx + dz * dz > (R + 7) ** 2) continue; const b = this.body(t); if (b.y > c.y + 1.2) continue; const h = sat(a, b); if (!h) continue;
      const sp = Math.hypot(a.vx, a.vz), before = [b.vx, b.vz], l = this.hit(a, b, h, .12, false, b.pin); const dv = Math.hypot(b.vx - before[0], b.vz - before[1]); if (dv > .05 || this.live.has(b)) this.wake(b); if (dv > 1.5) { this.tip(b, dv, h.nx, h.nz); this.crash(b, dv, h); } lost = Math.max(lost, l * (b.m < .2 ? .3 : .75));
      // konum: ağır olan az oynar; sıkışmış cisim hiç oynamaz
      const ma = 1 / a.m, mb = b.pin || (!this.live.has(b)) ? 0 : 1 / b.m, q = Math.min(h.d, .4) / (ma + mb); a.x -= h.nx * q * ma; a.z -= h.nz * q * ma; b.x += h.nx * q * mb; b.z += h.nz * q * mb; if (sp > 3) a.w *= .5; }
    c.x = a.x; c.z = a.z; c.vx = a.vx; c.vz = a.vz; if (a.w) c.yr += clamp(a.w, -1.2, 1.2) * .5; return lost;
  }
  crash(b, dv, h) { const g = this.g, w = V(h.px, b.y + .4, h.pz); if (!(this.st > 0)) { this.st = .09; g.sound.crash(w, clamp(dv / 13, .12, .9)); } const dust = b.pc && b.m > .2; for (let i = 0; i < Math.min(12, dv * 1.2); i++) g.fx.emit(w.clone().add(V(rand(-.5, .5), rand(-.2, .4), rand(-.5, .5))), V(b.vx * .4 + rand(-1.6, 1.6), rand(.4, 2.4), b.vz * .4 + rand(-1.6, 1.6)), dust ? { life: rand(.5, 1.3), drag: 1.8, grav: .4, s0: .14, s1: rand(.5, 1.1), r: .55, g: .52, b: .47, a: .3 } : { life: rand(.2, .5), grav: 9, drag: .6, s0: .02, s1: .008, r: 3, g: 2, b: 1, a: 1, kind: 1 }); }
  update(dt) {
    this.st = Math.max(0, (this.st || 0) - dt); if (this.live.size) { const n = Math.min(4, Math.ceil(dt * 60)); for (let i = 0; i < n; i++) this.step(dt / n); for (const b of this.live) this.place(b); this.w.city.dirty = true; } if (this.dirty) { this.dirty = false; this.g.regrid(); }
  }
  step(dt) {
    const g = this.g, L = [...this.live]; for (const b of L) {
      const sp = Math.hypot(b.vx, b.vz), air = b.y > groundY(b.x, b.z, b.y) + .03, f = air ? .4 : (b.pc ? 7 : 6.2) * dt; if (!air) { const k = sp > f ? 1 - f / sp : 0; b.vx *= k; b.vz *= k; b.w *= Math.exp(-(b.pc ? 3.2 : 3.6) * dt); }
      b.x += b.vx * dt; b.z += b.vz * dt; b.yaw += b.w * dt; b.vy -= 9.8 * dt; b.y += b.vy * dt; const gy = groundY(b.x, b.z, b.y); if (b.y < gy) { b.y = gy; if (b.vy < -1.5) { g.sound.thud(V(b.x, .2, b.z)); b.vy *= -.22; } else b.vy = 0; }
      if (b.pc) { const crit = .5; if (b.a > 0 || b.av > 0) { b.av += (b.a < crit ? -9 : 11) * dt; b.a += b.av * dt; if (b.a <= 0) { b.a = 0; b.av = 0; } if (b.a >= Math.PI / 2) { b.a = Math.PI / 2; b.av = b.av > 2 ? -b.av * .2 : 0; } } }
      // duvarlar: ortadan ve iki uçtan daire
      b.pin = false; const [ax, az, fx, fz] = axes(b), r = Math.min(b.hw, b.hl), lg = Math.max(b.hw, b.hl) - r, ux = b.hw > b.hl ? ax : fx, uz = b.hw > b.hl ? az : fz; for (const u of lg > .3 ? [-1, 0, 1] : [0]) { const q = V(b.x + ux * lg * u, 0, b.z + uz * lg * u); for (const o of g.near(q)) { if (o.off || o.own || o.h < .3 || q.x <= o.x0 - r || q.x >= o.x1 + r || q.z <= o.z0 - r || q.z >= o.z1 + r) continue; const A = q.x - o.x0 + r, B = o.x1 + r - q.x, C = q.z - o.z0 + r, D = o.z1 + r - q.z, m = Math.min(A, B, C, D), nx = m === A ? -1 : m === B ? 1 : 0, nz = nx ? 0 : m === C ? -1 : 1; if (m > .02 && b.sit === undefined) { b.sit = m; } const p = Math.max(0, m - (b.sit || 0)); b.x += nx * p; b.z += nz * p; const vn = b.vx * nx + b.vz * nz; if (vn < 0) { b.vx -= nx * vn * 1.2; b.vz -= nz * vn * 1.2; b.w *= .7; b.pin = true; } } } b.sit ??= 0;
      // komşu parçalar ve araçlar
      if (sp > .6) for (const t of this.near) { if (t === b.t || t.drv || t.lock) continue; const d = Math.hypot(t.x - b.x, t.z - b.z); if (d > 7) continue; const o = this.body(t); if (d > Math.hypot(b.hw, b.hl) + Math.hypot(o.hw, o.hl)) continue; const h = sat(b, o); if (!h) continue; const v0 = [o.vx, o.vz]; this.hit(b, o, h, .1, false, false); const dv = Math.hypot(o.vx - v0[0], o.vz - v0[1]); if (dv > .4) { this.wake(o); this.tip(o, dv, h.nx, h.nz); if (dv > 2) this.crash(o, dv * .6, h); } }
      if (sp > 5) for (const z of g.zombies) if (z.alive && Math.hypot(z.pos.x - b.x, z.pos.z - b.z) < Math.max(.9, b.hw)) { z.hp = 0; z.die(V(b.vx, 2, b.vz).normalize(), 'Spine1', sp > 9, 1.4); }
      b.still = Math.hypot(b.vx, b.vz) < .12 && Math.abs(b.w) < .1 && !b.av && b.y <= groundY(b.x, b.z, b.y) + .02 && (b.a === 0 || b.a > 1.5) ? b.still + dt : 0; if (b.still > .25) this.sleep(b);
    }
  }
  place(b) {
    b.y = b.pc ? b.y : damp(b.y, groundY(b.x, b.z, b.y), 12, 1 / 60); const t = b.t; t.x = b.x; t.z = b.z; t.m.makeTranslation(b.x, b.y, b.z).multiply(T1.makeRotationY(b.yaw)); if (b.a) { const p = b.thick / 2 * b.dir; if (b.alongX) t.m.multiply(T2.makeTranslation(0, 0, p)).multiply(T1.makeRotationX(b.a * b.dir)).multiply(T3.makeTranslation(0, 0, -p)); else t.m.multiply(T2.makeTranslation(p, 0, 0)).multiply(T1.makeRotationZ(-b.a * b.dir)).multiply(T3.makeTranslation(-p, 0, 0)); }
    if (b.rx || b.rz) t.m.multiply(T1.makeRotationFromEuler(new THREE.Euler(b.rx, 0, b.rz, 'YXZ'))); t.m.scale(b.s);
  }
  sleep(b) { this.live.delete(b); b.vx = b.vz = b.vy = b.w = 0; this.place(b); this.box(b); this.dirty = true; }
  // yeni yere göre eksene paralel kutular
  box(b) {
    const C = this.w.colliders, old = new Set(b.t.cols); let n = 0; for (const o of C) if (!old.has(o)) C[n++] = o; C.length = n; const s = Math.sin(b.yaw), c = Math.cos(b.yaw), S = Math.abs(s), K = Math.abs(c), down = b.a > 1; let hw = b.hw, hl = b.hl, x = b.x, z = b.z, h = b.h * (b.pc ? .95 : .85); if (down) { h = b.thick * .9; const m = (b.thick / 2 + b.h / 2) * b.dir; if (b.alongX) { hl = b.h / 2; x += s * m; z += c * m; } else { hw = b.h / 2; x += c * m; z -= s * m; } }
    const cols = [], add = (x, z, w, d) => { const o = { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h, own: b.t }; cols.push(o); C.push(o); }; if (Math.min(S, K) < .15) add(x, z, 2 * (hw * K + hl * S), 2 * (hw * S + hl * K)); else { const L = Math.max(hw, hl), r = Math.min(hw, hl), ux = hw > hl ? c : s, uz = hw > hl ? -s : c, k = Math.ceil(L / r); for (let i = 0; i < k; i++) { const u = ((i + .5) / k * 2 - 1) * (L - r * .4), e = r * 2 * (1 + Math.min(S, K) * .3); add(x + ux * u, z + uz * u, e, e); } } b.t.cols = cols;
  }
  // Belirli bir yere koyar (serbest dolaşımda aralanmış barikat)
  put(t, x, z, yaw) { const b = this.body(t); b.x = x; b.z = z; b.yaw = yaw; b.y = groundY(x, z); this.place(b); this.box(b); }
  // Her şeyi ilk yerine koyar; kilit: hikâyede asker barikatı aşılamaz
  reset(open = false) {
    const C = this.w.colliders; for (const [t, o] of this.touched) { const old = new Set(t.cols); let n = 0; for (const c of C) if (!old.has(c)) C[n++] = c; C.length = n; t.m.copy(o.m); t.x = o.x; t.z = o.z; t.cols = o.cols; for (const c of t.cols) { c.off = false; c.own = t; C.push(c); } t.b = undefined; } this.touched.clear(); this.live.clear(); this.nt = 0;
    const B = this.w.barikat; for (const c of B.duvar) c.off = open; for (const t of B.kilit) t.lock = !open; if (open) for (const [t, x, z, r] of B.arala) this.put(t, x, z, r); this.w.city.dirty = true; this.g.regrid();
  }
}
