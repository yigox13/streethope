// İç mekân oyunu: odalarda bekleyen zombiler ve aranacak erzak.
import * as THREE from 'three';
import { rand } from './util.js';
const CELL = 48, key = (x, z) => Math.floor(x / CELL) * 4096 + Math.floor(z / CELL), pick = l => l[(Math.random() * l.length) | 0];
// oda türüne göre çıkanlar: k ilk yardım, t tabanca mermisi, f tüfek mermisi, p parça, b boş
const PAY = { eczane: 'kkkktb', klinik: 'kkkttb', yanik: 'bbbtp', depo: 'pppptfb', yedek: 'pppptfb', ofis: 'ttppbb', vezne: 'ttfpbb', otel: 'tttkbb', lokanta: 'ttkpbb', icki: 'tttfkb', ev: 'tttkfpb', daire: 'tttkfpb', yatakodasi: 'tttkfpb' };
const TIB = new Set(['eczane', 'klinik']);

export class Ic {
  constructor(g) {
    this.g = g; this.t = 0; this.grid = new Map(); this.rooms = g.world.odalar.map(u => ({ u, pos: u.loot, zemin: u.giris.y, s: Math.sin(u.yon), c: Math.cos(u.yon) }));
    for (const v of g.world.ustLoot || []) { const p = v.pos || v; this.rooms.push({ u: { tur: v.tur || 'yatakodasi' }, pos: p, ust: 1, zemin: p.y - 1 }); }
    for (const r of this.rooms) { const p = r.ust ? r.pos : r.u.orta, k = key(p.x, p.z); if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(r); }
    // işaretler: en yakın aranmamış dört noktaya taşınan hazır kutular
    this.props = ['ammo_box', 'ammo_box', 'medkit', 'medkit'].map(n => { const o = g.story.prop(n, 0, -50, 0, 0, n === 'medkit' ? .9 : .8); g.story.props.splice(g.story.props.indexOf(o), 1); o.visible = false; o.tib = n === 'medkit'; return o; }); this.reset();
  }
  reset() { for (const r of this.rooms) { r.bitti = r.karar = false; r.n = 0; r.z = null; if (r.act) this.birak(r); } for (const o of this.props) { o.visible = false; o.r = null; } }
  birak(r) { const A = this.g.story.acts, i = A.indexOf(r.act); if (i >= 0) A.splice(i, 1); r.act = null; }
  // nokta odanın içinde mi
  icinde(r, p, e = 0) { if (Math.abs(p.y - r.zemin) > 1.6) return false; if (r.ust) return Math.hypot(p.x - r.pos.x, p.z - r.pos.z) < 3; const u = r.u, x = p.x - u.orta.x, z = p.z - u.orta.z; return Math.abs(x * r.c - z * r.s) < u.w / 2 + e && Math.abs(x * r.s + z * r.c) < u.d / 2 + e; }
  ara(r) {
    const g = this.g, S = g.weapon.S, k = pick([...(PAY[r.u.tur] || 'ttppkb')]); r.bitti = true; r.act = null; let m = 'Boş, işe yarar bir şey yok';
    if (k === 'k') { g.kits++; m = 'İlk yardım çantası buldun'; } else if (k === 't') { const n = 6 + (Math.random() * 7 | 0); S.pistol.reserve += n; m = `${n} tabanca mermisi buldun`; } else if (k === 'f') { if (g.weapon.has.rifle) { S.rifle.reserve += 3; m = '3 tüfek mermisi buldun'; } else { S.pistol.reserve += 8; m = '8 tabanca mermisi buldun'; } } else if (k === 'p') { g.custom.earn(2); m = '2 parça buldun'; }
    if (k !== 'b') g.sound.reload('in'); g.hint(m, 2.6); this.t = 0;
    if (g.roam && !g.toSpawn && Math.random() < .14) { g.horde(6 + (Math.random() * 4 | 0), .7); setTimeout(() => g.hint('Sesi duydular, dışarıdan geliyorlar!', 3), 1200); } // pusu
  }
  // odadaki boş hücrelerden, oyuncunun o an görmediği noktalar
  yer(r) { const u = r.u, F = this.g.flow; for (let i = 0; i < 16; i++) { const a = rand(-.5, .5) * (u.w - 1.4), b = rand(-.5, .35) * (u.d - 1.4), x = u.orta.x + a * r.c + b * r.s, z = u.orta.z - a * r.s + b * r.c, k = F.id(x, z); if (F.block[k] || F.dist[k] === 65535 || !this.g.hidden(x, z) || this.g.zombies.some(o => o.alive && Math.hypot(o.pos.x - x, o.pos.z - z) < 1)) continue; return [x, z]; } return null; }
  doldur(r, d) {
    const g = this.g, u = r.u, hik = !g.roam; if (!r.karar) { r.karar = true; r.n = Math.random() < (u.tur === 'yanik' || hik ? .2 : .42) ? 1 + (Math.random() * Math.min(hik ? 2 : 4, u.w * u.d / 32) | 0) : 0; r.z = []; }
    r.z = r.z.filter(z => { if (z.alive && g.zombies.includes(z)) return true; if (!z.alive) r.n--; return false; }); if (r.n <= r.z.length || d < 13) return;
    const live = g.zombies.filter(z => z.alive), ic = live.filter(z => z.oda).length; if (live.length >= g.cap || ic >= (hik ? 3 : 7)) return; const q = this.yer(r); if (!q) return;
    const z = g.spawn(q[0], q[1], Math.random() < .45); z.pos.y = r.zemin; z.aware = false; z.oda = r; r.z.push(z);
  }
  update(dt) {
    if ((this.t -= dt) > 0) return; this.t = .3; const g = this.g, p = g.player.pos, near = []; let bul = null, bd = 60;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const r of this.grid.get((Math.floor(p.x / CELL) + i) * 4096 + Math.floor(p.z / CELL) + j) || []) {
      const ici = this.icinde(r, p, .1); if (!r.ust) { const d = Math.hypot(r.u.kapi.x - p.x, r.u.kapi.z - p.z); if (d < 42 && !g.survival && g.pop && !ici) { const w = d + (r.karar && r.n <= (r.z?.length || 0) ? 1e3 : 0); if (w < bd) { bd = w; bul = r; } } }
      if (!r.pos || r.bitti) continue; const l = r.pos.distanceTo(p); if (l < 26) near.push([l, r]); if (ici && !r.act) { const a = r.act = { pos: r.pos, label: TIB.has(r.u.tur) ? 'Ecza dolabını ara' : 'Ara', hold: .8, r: 2.5, k: 0, ikinci: 1, res: () => this.ara(r) }; g.story.acts.push(a); } else if (!ici && r.act) this.birak(r); else if (r.act && !g.story.acts.includes(r.act)) r.act = null;
    }
    if (bul) this.doldur(bul, Math.hypot(bul.u.kapi.x - p.x, bul.u.kapi.z - p.z)); near.sort((a, b) => a[0] - b[0]);
    for (const tib of [false, true]) { const L = near.filter(q => TIB.has(q[1].u.tur) === tib).slice(0, 2).map(q => q[1]), O = this.props.filter(o => o.tib === tib); O.forEach((o, i) => { const r = L[i]; o.visible = !!r; if (r) { o.position.copy(r.pos); o.rotation.y = (r.u.yon || 0) + .3; } }); }
  }
}
