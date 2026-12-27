import * as THREE from 'three';
import { LIM, GX, GZ, Z0, I0, I1, J0, J1, onRoad } from './city.js';
import { groundY } from './world.js';
import { seeded, clamp, damp, lerp, rand } from './util.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), $ = s => document.querySelector(s), TOTAL = 24, KEY = 'hope.erzak', SC = 1.4;

// ---------- şehir haritası (küçük harita ve M ile açılan büyük harita) ----------
export class CityMap {
  constructor(g) {
    this.g = g; this.x0 = -565; this.z0 = LIM.z0 - 20; this.w = 1000; this.h = 890; const c = this.img = document.createElement('canvas'); c.width = this.w * SC; c.height = this.h * SC; const x = c.getContext('2d'); x.scale(SC, SC); x.translate(-this.x0, -this.z0);
    const R = (a, b, d, e, f) => { x.fillStyle = f; x.fillRect(a, b, d, e); }; R(this.x0, this.z0, this.w, this.h, '#26241f'); R(this.x0, this.z0, 80, this.h, '#1d3a45'); R(-490, this.z0, 84, this.h, '#8c7b5c');
    x.fillStyle = '#57534a'; for (let k = this.x0; k < LIM.x1 + 8; k += 2) for (let j = J0; j <= J1; j++) if (onRoad(k, Z0 - GZ * j)) x.fillRect(k - 1, Z0 - GZ * j - 7, 2.2, 14); for (let i = I0; i <= I1; i++) for (let k = LIM.z0; k < LIM.z1; k += 2) if (onRoad(GX * i, k)) x.fillRect(GX * i - 6.5, k - 1, 13, 2.2);
    for (const l of g.world.city.lots) R(l.x - l.hx, l.z - l.hz, l.hx * 2, l.hz * 2, l.h > 45 ? '#b9ad94' : /^(ev|yanik)/.test(l.k || '') ? '#7d6a52' : '#958a75'); for (const c of g.world.colliders) if (c.h > 7 && c.x1 - c.x0 > 8 && c.z1 - c.z0 > 8 && c.x1 - c.x0 < 200 && c.z1 - c.z0 < 200 && c.x0 > -75 && c.x1 < 155 && c.z0 > -280 && c.z1 < 130) R(c.x0, c.z0, c.x1 - c.x0, c.z1 - c.z0, '#a0957f');
    x.fillStyle = '#d23b2a'; x.fillRect(6, -262, 8, 24); x.fillRect(-2, -254, 24, 8);
    this.mini = $('#mini').getContext('2d'); this.t = 0;
  }
  dots(c, k, sx, sz) { const g = this.g; c.fillStyle = '#f0b25a'; for (const m of g.story.marks) { const [a, b] = [sx(m.x, m.z), sz(m.x, m.z)]; c.beginPath(); c.arc(a, b, k, 0, 7); c.fill(); } }
  draw(dt) {
    this.t -= dt; if (this.t > 0) return; this.t = .06; const g = this.g, p = g.player, c = this.mini, N = 220, z = g.roam?.car ? .85 : 1.5, co = Math.cos(p.yaw), si = Math.sin(p.yaw);
    c.save(); c.clearRect(0, 0, N, N); c.beginPath(); c.arc(N / 2, N / 2, N / 2 - 2, 0, 7); c.clip(); c.fillStyle = '#26241f'; c.fillRect(0, 0, N, N); c.translate(N / 2, N / 2); c.rotate(p.yaw); c.scale(z, z); c.drawImage(this.img, 0, 0, this.img.width, this.img.height, this.x0 - p.pos.x, this.z0 - p.pos.z, this.w, this.h); c.restore();
    const at = (x, zz) => { let dx = (x - p.pos.x) * z, dz = (zz - p.pos.z) * z, a = dx * co - dz * si, b = dx * si + dz * co; const l = Math.hypot(a, b), m = N / 2 - 9; if (l > m) { a *= m / l; b *= m / l; } return [N / 2 + a, N / 2 + b, l > m]; };
    c.fillStyle = '#d8402c'; for (const q of g.zombies) if (q.alive && q.aware) { const [a, b, o] = at(q.pos.x, q.pos.z); if (!o) { c.beginPath(); c.arc(a, b, 3, 0, 7); c.fill(); } } this.dots(c, 5.5, (x, q) => at(x, q)[0], (x, q) => at(x, q)[1]);
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(N / 2, N / 2 - 9); c.lineTo(N / 2 + 6, N / 2 + 7); c.lineTo(N / 2, N / 2 + 3); c.lineTo(N / 2 - 6, N / 2 + 7); c.fill();
  }
  big(on) { const e = $('#map'); this.open = on; e.classList.toggle('on', on); if (!on) return; const g = this.g, b = $('#mapc'), c = b.getContext('2d'); b.width = this.img.width; b.height = this.img.height; c.drawImage(this.img, 0, 0); const X = x => (x - this.x0) * SC, Z = z => (z - this.z0) * SC;
    c.font = '600 21px "Avenir Next",Arial'; c.textAlign = 'center'; c.lineWidth = 5; c.strokeStyle = '#000b'; c.fillStyle = '#f3ecdc'; for (const [t, x, z] of [['Sahil ve iskele', -448, -160], ['Şehir merkezi', 40, -400], ['Hope Caddesi', 0, 30], ['Hastane', 8, -272], ['Sanayi', 330, 10], ['Güney mahallesi', -120, 262], ['Batı mahallesi', -280, -70]]) { c.strokeText(t, X(x), Z(z)); c.fillText(t, X(x), Z(z)); }
    if (g.roam) { c.fillStyle = '#f0b25a'; g.roam.crates.forEach(k => { if (!k.done) { c.beginPath(); c.arc(X(k.pos.x), Z(k.pos.z), 7, 0, 7); c.fill(); } }); } else this.dots(c, 8, X, (x, z) => Z(z));
    const p = g.player; c.save(); c.translate(X(p.pos.x), Z(p.pos.z)); c.rotate(-p.yaw); c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -17); c.lineTo(11, 13); c.lineTo(0, 6); c.lineTo(-11, 13); c.closePath(); c.fill(); c.stroke(); c.restore(); }
}

// ---------- serbest dolaşım: erzak sandıkları ve araba ----------
const DRIVE = { sedan90: 1, suv: 1.02, hatch: .95, minivan: .88, pickup: 1.05, sedanb: 1, sedanm: 1, sedans: 1.04, van: .85, police: 1.25, policesuv: 1.15, ambulance: .85, army: .75, mrap: .8 };
export class Roam {
  constructor(g, store) {
    this.g = g; this.store = store; const R = seeded(909), l = g.world.city.loot.slice().sort((a, b) => a[0] * 7.3 % 1 - b[0] * 3.7 % 1); for (let i = l.length - 1; i > 0; i--) { const j = (R() * (i + 1)) | 0; [l[i], l[j]] = [l[j], l[i]]; }
    const got = new Set((store.get(KEY) || '').split(',').filter(Boolean).map(Number)); this.crates = l.slice(0, TOTAL).map(([x, z], i) => ({ i, pos: this.free(x, z), done: got.has(i) })); for (const c of this.crates) if (!c.done) this.crate(c); this.car = null; this.goal();
    g.mood(this.count > TOTAL / 2 ? 'aksam' : 'gun');
  }
  get count() { return this.crates.filter(c => c.done).length; }
  free(x, z) { const C = this.g.world.colliders, ok = (a, b) => !C.some(c => !c.off && a > c.x0 - .7 && a < c.x1 + .7 && b > c.z0 - .7 && b < c.z1 + .7); for (let r = 0; r < 26; r += 1) for (let k = 0; k < 12; k++) { const a = x + Math.cos(k * .5236) * r, b = z + Math.sin(k * .5236) * r; if (ok(a, b)) return V(a, groundY(a, b), b); } return V(x, CURBY, z); }
  crate(c) { const g = this.g, s = g.story, o = c.o = s.prop('ammo_box', c.pos.x, c.pos.y, c.pos.z, c.i, 1.15); s.act(c.pos, 'Erzak sandığını aç', { hold: .7 }).then(() => { s.drop(o); c.o = null; c.done = true; this.store.set(KEY, this.crates.filter(q => q.done).map(q => q.i).join(',')); const S = g.weapon.S, kit = Math.random() < .5; S.pistol.reserve += 18; S.rifle.reserve += 6; g.custom.earn(8); if (kit) g.kits++; const n = this.count; g.sound.reload('in'); if (n === TOTAL) { s.title('Şehir senin', 'Bütün erzak sandıklarını buldun', 6); } else s.title(`${n} / ${TOTAL}`, kit ? 'Mermi, ilk yardım çantası ve 8 parça buldun' : 'Mermi ve 8 parça buldun', 2.6); if (Math.random() < .5 && n < TOTAL) { g.toSpawn += 3 + (n / 4 | 0); g.fast = .15 + n * .01; g.spawnT = 2; } if (n === TOTAL / 2 + 1) g.mood('aksam'); this.goal(); }); }
  goal() { const n = this.count; this.g.story.goal(n < TOTAL ? `Şehre dağılmış erzak sandıklarını bul: ${n} / ${TOTAL}` : 'Şehirde istediğin gibi dolaş', []); this.mt = 0; }
  marks() { const p = this.g.player.pos; this.g.story.marks = this.crates.filter(c => !c.done).sort((a, b) => a.pos.distanceToSquared(p) - b.pos.distanceToSquared(p)).slice(0, 2).map(c => c.pos); }
  nearest() { const O = this.g.world.city.obj, p = this.g.player.pos; let best = null, bd = 3.1; for (const k in DRIVE) for (const t of O[k]?.list || []) { const d = Math.hypot(t.x - p.x, t.z - p.z); if (d < bd) { bd = d; best = { k, t }; } } return best; }
  update(dt) {
    const g = this.g, p = g.player; g.pop = 9 + (this.count / 4 | 0); this.mt -= dt; if (this.mt < 0) { this.mt = .5; for (const c of this.crates) if (c.o) c.o.visible = c.pos.distanceToSquared(p.pos) < 6400; this.marks(); this.near = this.car || p.dead ? null : this.nearest(); }
    if (this.car) { if (p.dead) return this.exit(true); this.drive(dt); return; } if (this.near && !g.story.acts.some(a => Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) < 2.3)) { const e = $('#act'); e.style.opacity = 1; $('#actT').textContent = 'Arabaya bin'; $('#actB').style.width = 0; if (g.keys.KeyE) { g.keys.KeyE = false; this.enter(this.near); } }
  }
  enter({ k, t }) {
    const g = this.g, e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().extractRotation(t.m), 'YXZ'), size = g.world.city.dim[k]; this.car = { k, t, yaw: e.y, v: 0, st: 0, x: t.x, z: t.z, y: t.m.elements[13], hw: size.x / 2, hl: size.z / 2, h: size.y, roll: 0, pit: 0, cy: e.y, vy: 0 }; for (const c of t.cols || []) c.off = true; this.near = null; g.player.yaw = e.y + Math.PI; g.weapon.show(false); g.player.car = this.car; g.sound.play('door', { g: .7 }); this.eng = g.sound.play('engine', { g: .28, rate: .7, loop: true, wet: 0 }); g.hint('W A S D ile sür, Space el freni, E ile in', 6); $('#act').style.opacity = 0; g.keys.KeyE = false;
  }
  exit(dead) {
    const g = this.g, c = this.car, p = g.player; this.car = p.car = null; this.eng?.stop(.5); this.eng = null; const s = Math.sin(c.yaw), q = Math.cos(c.yaw); let at = null; for (const [a, b] of [[c.hw + .7, 0], [-c.hw - .7, 0], [0, -c.hl - .8], [0, c.hl + .8]]) { const w = V(c.x + q * a + s * b, 0, c.z - s * a + q * b); if (!g.near(w).some(o => !o.off && w.x > o.x0 - .36 && w.x < o.x1 + .36 && w.z > o.z0 - .36 && w.z < o.z1 + .36)) { at = w; break; } }
    at ??= this.free(c.x, c.z); // yeni yerine göre çarpışma kutuları
    const old = new Set(c.t.cols || []), C = g.world.colliders; if (old.size) { let n = 0; for (const o of C) if (!old.has(o)) C[n++] = o; C.length = n; } const w = c.hw * 1.9, l = c.hl * 2, S = Math.abs(s), Q = Math.abs(q), add = (x, z, a, b) => { const o = { x0: x - a / 2, x1: x + a / 2, z0: z - b / 2, z1: z + b / 2, h: c.h * .85 }; C.push(o); c.t.cols.push(o); }; c.t.cols = []; if (Math.min(S, Q) < .15) add(c.x, c.z, w * Q + l * S, l * Q + w * S); else for (const u of [-.32, 0, .32]) add(c.x + s * l * u, c.z + q * l * u, w * 1.1, w * 1.1);
    g.regrid(); p.pos.set(at.x, groundY(at.x, at.z), at.z); p.vel.set(0, 0, 0); p.vy = 0; p.air = false; p.pitch = 0; g.camera.fov = 68; g.camera.updateProjectionMatrix(); g.sound.play('door', { g: .5, rate: 1.2 }); if (!dead) g.weapon.show(true);
  }
  drive(dt) {
    const g = this.g, c = this.car, k = g.keys, p = g.player; if (k.KeyE) { k.KeyE = false; if (Math.abs(c.v) < 9) return this.exit(); }
    const P = DRIVE[c.k], gas = (k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0), max = 24 * P; if (gas > 0) c.v += (c.v < 0 ? 16 : 7.5 * P * (1 - c.v / max)) * dt; else if (gas < 0) c.v -= (c.v > 0 ? 15 : 5 * (1 + c.v / 8)) * dt; else c.v = damp(c.v, 0, .35, dt); if (k.Space) c.v = damp(c.v, 0, 2.4, dt);
    const st = (k.KeyA ? 1 : 0) - (k.KeyD ? 1 : 0); c.st = damp(c.st, st, 6, dt); const wr = c.st * clamp(c.v / 5, -1, 1) * lerp(1.5, .55, clamp(Math.abs(c.v) / max, 0, 1)) * (k.Space && c.v > 6 ? 1.6 : 1); c.yaw += wr * dt; const f = V(Math.sin(c.yaw), 0, Math.cos(c.yaw)); c.x += f.x * c.v * dt; c.z += f.z * c.v * dt;
    // çarpışma: önde, ortada ve arkada üç daire
    let hit = 0; for (const u of [.68, 0, -.68]) { const q = V(c.x + f.x * c.hl * u, 0, c.z + f.z * c.hl * u), r = c.hw * .92; for (const o of g.near(q)) { if (o.off || o.h < .3 || q.x <= o.x0 - r || q.x >= o.x1 + r || q.z <= o.z0 - r || q.z >= o.z1 + r) continue; const a = q.x - o.x0 + r, b = o.x1 + r - q.x, d = q.z - o.z0 + r, e = o.z1 + r - q.z, m = Math.min(a, b, d, e), n = m === a ? [-1, 0] : m === b ? [1, 0] : m === d ? [0, -1] : [0, 1]; c.x += n[0] * m; c.z += n[1] * m; q.x += n[0] * m; q.z += n[1] * m; const dot = (n[0] * f.x + n[1] * f.z) * Math.sign(c.v); if (dot < -.1) { hit = Math.max(hit, -dot * Math.abs(c.v)); c.v *= 1 + dot * .9; } c.yaw += (n[0] * f.z - n[1] * f.x) * u * Math.min(.05, Math.abs(c.v) * .006) * Math.sign(c.v); } }
    if (hit > 3) { g.sound.thud(V(c.x, .5, c.z)); g.sound.impact(V(c.x, .5, c.z), true); p.shake = Math.min(1, hit / 9); if (hit > 13) p.damage((hit - 11) * 3, V(c.x + f.x, 0, c.z + f.z)); } c.x = clamp(c.x, LIM.x0 + 3, LIM.x1 - 3); c.z = clamp(c.z, LIM.z0 + 3, LIM.z1 - 3);
    for (const z of g.zombies) if (z.alive) { const dx = z.pos.x - c.x, dz = z.pos.z - c.z, a = dx * f.x + dz * f.z, b = dx * f.z - dz * f.x; if (Math.abs(a) < c.hl + .35 && Math.abs(b) < c.hw + .3) { if (Math.abs(c.v) > 4.5) { const d = f.clone().multiplyScalar(Math.sign(c.v)).add(V(0, .35, 0)).normalize(); g.sound.hit(z.chest(), true); g.fx.blood(z.chest(), d, 1.4); z.hp = 0; z.die(d, 'Spine1', Math.abs(c.v) > 11); c.v *= .9; p.shake = .5; } else { z.pos.x += (b > 0 ? f.z : -f.z) * (c.hw + .32 - Math.abs(b)); z.pos.z += (b > 0 ? -f.x : f.x) * (c.hw + .32 - Math.abs(b)); } } }
    const gy = Math.max(groundY(c.x + f.x * c.hl * .7, c.z + f.z * c.hl * .7), groundY(c.x - f.x * c.hl * .7, c.z - f.z * c.hl * .7)); c.y = damp(c.y, gy, 12, dt); c.roll = damp(c.roll, clamp(-wr * c.v * .0065, -.06, .06), 6, dt); c.pit = damp(c.pit, clamp(-gas * .018 * (Math.abs(c.v) < max * .8 ? 1 : .3), -.03, .03), 5, dt);
    c.t.x = c.x; c.t.z = c.z; c.t.m.compose(V(c.x, c.y, c.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(c.pit, c.yaw, c.roll, 'YXZ')), V(1, 1, 1)); if (Math.abs(c.v) > 6) g.noise(26);
    p.pos.set(c.x, c.y, c.z); p.vel.copy(f).multiplyScalar(c.v); p.running = Math.abs(c.v) > 5; p.since += dt; if (p.since > 5.5) p.hp = Math.min(100, p.hp + 13 * dt); p.hurt = damp(p.hurt, 0, 2.2, dt); p.shake = damp(p.shake, 0, 6, dt); if (this.eng) this.eng.s.playbackRate.value = .65 + Math.abs(c.v) / max * 1.15 + (gas ? .12 : 0);
    // kamera: arkadan izler, fareyle çevrilir, hareket edince yavaşça arkaya döner
    const back = c.yaw + Math.PI, dy = Math.atan2(Math.sin(back - p.yaw), Math.cos(back - p.yaw)); if (Math.abs(c.v) > 2) p.yaw += dy * (1 - Math.exp(-(this.mouse > 0 ? .2 : 3.2) * dt)); this.mouse = Math.max(0, (this.mouse || 0) - dt); p.pitch = clamp(p.pitch, -.5, .25);
    const D = c.hl + 3.6 + Math.abs(c.v) * .05, L = V(c.x, c.y + c.h * .82 + .25, c.z), dir = V(Math.sin(p.yaw) * Math.cos(p.pitch - .16), Math.sin(-p.pitch + .16), Math.cos(p.yaw) * Math.cos(p.pitch - .16)); let d = D; const o = g.near(L); for (let s = 1; s <= D; s += .4) { const q = L.clone().addScaledVector(dir, s); if (g.near(q).some(b => !b.off && b.h > q.y && q.x > b.x0 - .25 && q.x < b.x1 + .25 && q.z > b.z0 - .25 && q.z < b.z1 + .25)) { d = Math.max(1.2, s - .5); break; } } this.cd = damp(this.cd ?? d, d, d < (this.cd ?? d) ? 18 : 3, dt);
    const cam = g.camera; cam.position.copy(L).addScaledVector(dir, this.cd); cam.position.y = Math.max(cam.position.y, groundY(cam.position.x, cam.position.z) + .35); cam.lookAt(L); cam.rotateZ(p.shake * Math.sin(p.since * 38) * .02); const fov = 62 + Math.abs(c.v) * .55; if (Math.abs(cam.fov - fov) > .05) { cam.fov = fov; cam.updateProjectionMatrix(); } p.eye.copy(cam.position); g.world.city.dirty = true;
  }
}
const CURBY = .15;
