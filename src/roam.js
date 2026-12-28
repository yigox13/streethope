import * as THREE from 'three';
import { LIM, GX, GZ, Z0, I0, I1, J0, J1, onRoad } from './city.js';
import { groundY } from './world.js';
import { NEHIR } from './nehir.js';
import { seeded, clamp, damp, lerp, rand } from './util.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), $ = s => document.querySelector(s), TOTAL = 24, KEY = 'hope.erzak', SC = 1.4;

// ---------- şehir haritası (küçük harita ve M ile açılan büyük harita) ----------
export class CityMap {
  constructor(g) {
    this.g = g; this.x0 = -565; this.z0 = LIM.z0 - 20; this.w = 1150; this.h = 890; const c = this.img = document.createElement('canvas'); c.width = this.w * SC; c.height = this.h * SC; const x = c.getContext('2d'); x.scale(SC, SC); x.translate(-this.x0, -this.z0);
    const R = (a, b, d, e, f) => { x.fillStyle = f; x.fillRect(a, b, d, e); }; R(this.x0, this.z0, this.w, this.h, '#26241f'); R(this.x0, this.z0, 80, this.h, '#1d3a45'); R(-490, this.z0, 84, this.h, '#8c7b5c');
    x.fillStyle = '#57534a'; for (let k = this.x0; k < LIM.x1 + 8; k += 2) for (let j = J0; j <= J1; j++) if (onRoad(k, Z0 - GZ * j)) x.fillRect(k - 1, Z0 - GZ * j - 7, 2.2, 14); for (let i = I0; i <= I1; i++) for (let k = LIM.z0; k < LIM.z1; k += 2) if (onRoad(GX * i, k)) x.fillRect(GX * i - 6.5, k - 1, 13, 2.2);
    R(NEHIR.x0, this.z0, NEHIR.x1 - NEHIR.x0, this.h, '#6d695f'); R(444, this.z0, 8, this.h, '#2f5563'); { const zB = g.world.spots.nehir.zB; R(406, zB - 6, 96, 12, '#57534a'); for (const q of [491.5, 497.5]) R(q, this.z0, 2, this.h, '#8d8778'); R(508, zB - 36, 52, 72, '#4f5a3c'); }
    for (const l of g.world.city.lots) R(l.x - l.hx, l.z - l.hz, l.hx * 2, l.hz * 2, l.h > 45 ? '#b9ad94' : /^(ev|yanik)/.test(l.k || '') ? '#7d6a52' : '#958a75'); for (const c of g.world.colliders) if (c.h > 7 && c.x1 - c.x0 > 8 && c.z1 - c.z0 > 8 && c.x1 - c.x0 < 200 && c.z1 - c.z0 < 200 && c.x0 > -75 && c.x1 < 155 && c.z0 > -280 && c.z1 < 130) R(c.x0, c.z0, c.x1 - c.x0, c.z1 - c.z0, '#a0957f');
    x.fillStyle = '#d23b2a'; x.fillRect(6, -262, 8, 24); x.fillRect(-2, -254, 24, 8);
    this.mini = $('#mini').getContext('2d'); this.t = 0;
  }
  dots(c, k, sx, sz) { const g = this.g; c.fillStyle = '#f0b25a'; for (const m of g.story.marks) { const [a, b] = [sx(m.x, m.z), sz(m.x, m.z)]; c.beginPath(); c.arc(a, b, k, 0, 7); c.fill(); } }
  draw(dt) {
    this.t -= dt; if (this.t > 0) return; this.t = .06; const g = this.g, p = g.player, c = this.mini, N = 220, z = g.player.car ? .85 : 1.5, co = Math.cos(p.yaw), si = Math.sin(p.yaw);
    c.save(); c.clearRect(0, 0, N, N); c.beginPath(); c.arc(N / 2, N / 2, N / 2 - 2, 0, 7); c.clip(); c.fillStyle = '#26241f'; c.fillRect(0, 0, N, N); c.translate(N / 2, N / 2); c.rotate(p.yaw); c.scale(z, z); c.drawImage(this.img, 0, 0, this.img.width, this.img.height, this.x0 - p.pos.x, this.z0 - p.pos.z, this.w, this.h); c.restore();
    const at = (x, zz) => { let dx = (x - p.pos.x) * z, dz = (zz - p.pos.z) * z, a = dx * co - dz * si, b = dx * si + dz * co; const l = Math.hypot(a, b), m = N / 2 - 9; if (l > m) { a *= m / l; b *= m / l; } return [N / 2 + a, N / 2 + b, l > m]; };
    c.fillStyle = '#d8402c'; for (const q of g.zombies) if (q.alive && q.aware) { const [a, b, o] = at(q.pos.x, q.pos.z); if (!o) { c.beginPath(); c.arc(a, b, 3, 0, 7); c.fill(); } } this.dots(c, 5.5, (x, q) => at(x, q)[0], (x, q) => at(x, q)[1]);
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(N / 2, N / 2 - 9); c.lineTo(N / 2 + 6, N / 2 + 7); c.lineTo(N / 2, N / 2 + 3); c.lineTo(N / 2 - 6, N / 2 + 7); c.fill();
  }
  big(on) { const e = $('#map'); this.open = on; e.classList.toggle('on', on); if (!on) return; const g = this.g, b = $('#mapc'), c = b.getContext('2d'); b.width = this.img.width; b.height = this.img.height; c.drawImage(this.img, 0, 0); const X = x => (x - this.x0) * SC, Z = z => (z - this.z0) * SC;
    c.font = '600 21px "Avenir Next",Arial'; c.textAlign = 'center'; c.lineWidth = 5; c.strokeStyle = '#000b'; c.fillStyle = '#f3ecdc'; for (const [t, x, z] of [['Sahil ve iskele', -448, -160], ['Şehir merkezi', 40, -400], ['Hope Caddesi', 0, 30], ['Hastane', 8, -272], ['Sanayi', 330, 10], ['Güney mahallesi', -120, 262], ['Batı mahallesi', -280, -70], ['Nehir Kampı', 522, -70], ['Los Angeles Nehri', 462, 170]]) { c.strokeText(t, X(x), Z(z)); c.fillText(t, X(x), Z(z)); }
    if (g.roam) { c.fillStyle = '#f0b25a'; g.roam.crates.forEach(k => { if (!k.done) { c.beginPath(); c.arc(X(k.pos.x), Z(k.pos.z), 7, 0, 7); c.fill(); } }); } else this.dots(c, 8, X, (x, z) => Z(z));
    const p = g.player; c.save(); c.translate(X(p.pos.x), Z(p.pos.z)); c.rotate(-p.yaw); c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -17); c.lineTo(11, 13); c.lineTo(0, 6); c.lineTo(-11, 13); c.closePath(); c.fill(); c.stroke(); c.restore(); }
}

// ---------- serbest dolaşım: erzak sandıkları ----------
export class Roam {
  constructor(g, store) {
    this.g = g; this.store = store; const R = seeded(909), l = g.world.city.loot.slice().sort((a, b) => a[0] * 7.3 % 1 - b[0] * 3.7 % 1); for (let i = l.length - 1; i > 0; i--) { const j = (R() * (i + 1)) | 0; [l[i], l[j]] = [l[j], l[i]]; }
    const got = new Set((store.get(KEY) || '').split(',').filter(Boolean).map(Number)); this.crates = l.slice(0, TOTAL).map(([x, z], i) => ({ i, pos: this.free(x, z), done: got.has(i) })); for (const c of this.crates) if (!c.done) this.crate(c); this.goal();
    g.mood(this.count > TOTAL / 2 ? 'aksam' : 'gun');
  }
  get count() { return this.crates.filter(c => c.done).length; }
  free(x, z) { const C = this.g.world.colliders, ok = (a, b) => !C.some(c => !c.off && a > c.x0 - .7 && a < c.x1 + .7 && b > c.z0 - .7 && b < c.z1 + .7); for (let r = 0; r < 26; r += 1) for (let k = 0; k < 12; k++) { const a = x + Math.cos(k * .5236) * r, b = z + Math.sin(k * .5236) * r; if (ok(a, b)) return V(a, groundY(a, b), b); } return V(x, CURBY, z); }
  crate(c) { const g = this.g, s = g.story, o = c.o = s.prop('ammo_box', c.pos.x, c.pos.y, c.pos.z, c.i, 1.15); s.act(c.pos, 'Erzak sandığını aç', { hold: .7 }).then(() => { s.drop(o); c.o = null; c.done = true; this.store.set(KEY, this.crates.filter(q => q.done).map(q => q.i).join(',')); const S = g.weapon.S, kit = Math.random() < .5; S.pistol.reserve += 18; S.rifle.reserve += 6; g.custom.earn(8); if (kit) g.kits++; const n = this.count; g.sound.reload('in'); if (n === TOTAL) { s.title('Şehir senin', 'Bütün erzak sandıklarını buldun', 6); } else s.title(`${n} / ${TOTAL}`, kit ? 'Mermi, ilk yardım çantası ve 8 parça buldun' : 'Mermi ve 8 parça buldun', 2.6); if (Math.random() < .5 && n < TOTAL) { g.horde(8 + (n / 3 | 0), .8); } if (n === TOTAL / 2 + 1) g.mood('aksam'); this.goal(); }); }
  goal() { const n = this.count; this.g.story.goal(n < TOTAL ? `Şehre dağılmış erzak sandıklarını bul: ${n} / ${TOTAL}` : 'Şehirde istediğin gibi dolaş', []); this.mt = 0; }
  marks() { const p = this.g.player.pos; this.g.story.marks = this.crates.filter(c => !c.done).sort((a, b) => a.pos.distanceToSquared(p) - b.pos.distanceToSquared(p)).slice(0, 2).map(c => c.pos); }
  // kamp güvenli bölge: yaklaşınca sakinleri görünür
  kamp() { const g = this.g, N = g.world.spots.nehir, d = Math.hypot(g.player.pos.x - 533, g.player.pos.z - N.zB); if (!this.halk && d < 120) { this.halk = g.story.halk(); const k = g.story.npc('Military_Male_01', 506.6, N.zB + 2.4, -Math.PI / 2, { armed: true }), y = g.story.npc('Construction_Male_03', 541.5, N.zB - 6, .6); this.halk.push(k, y); } else if (this.halk && d > 150) { for (const n of this.halk) n.dispose(); this.halk = null; } }
  update(dt) { const g = this.g, p = g.player; g.pop = 15 + (this.count / 4 | 0); this.mt -= dt; if (this.mt < 0) { this.mt = .5; this.kamp(); for (const c of this.crates) if (c.o) c.o.visible = c.pos.distanceToSquared(p.pos) < 6400; this.marks(); } }
}
const CURBY = .15;
