import * as THREE from 'three';
import { NPC } from './npc.js';
import { Zombie } from './zombie.js';
import { groundY } from './world.js';
import { clamp, lerp, smooth, rand } from './util.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), $ = s => document.querySelector(s);
export const CHAPTERS = ['Son çağrı', 'Hope Caddesi', 'Farmacia', 'Yakıt ve akım', 'Kapı', 'Tek koltuk'];
const INK = { Cem: '#cfe0ee', Maya: '#f0c987', Elif: '#f3b7b0', Telsiz: '#b9c7a5', Yayın: '#b9c7a5' };

export class Story {
  constructor(g) { this.g = g; this.w = []; this.acts = []; this.id = 0; this.marks = []; this.props = []; this.cine = false; }
  // ---------- zaman ve bekleme ----------
  until(f) { return new Promise(r => this.w.push({ f, r })); }
  wait(t) { let e = 0; return this.until(dt => (e += dt) >= t || (this.cine && this.skip)); }
  near(p, r) { return this.until(() => Math.hypot(this.g.player.pos.x - p.x, this.g.player.pos.z - p.z) < r); }
  clear(n) { let e = 0; return this.until(dt => { const g = this.g; if (g.toSpawn > 0) return false; e += dt; const l = g.zombies.filter(z => z.alive && z.aware && z.pos.distanceTo(g.player.pos) < 70).length; return l <= n || (e > 75 && l <= n + 2); }); } // uzakta takılan tek zombi hikâyeyi durdurmaz
  update(dt) {
    for (const w of [...this.w]) if (w.f(dt)) { const i = this.w.indexOf(w); if (i >= 0) { this.w.splice(i, 1); w.r(); } }
    this.shotFn?.(dt); if (this.subT > 0 && (this.subT -= dt) <= 0) $('#subs').style.opacity = 0; if (this.voT > 0) this.voT -= dt; this.tick?.(dt); this.interact(dt);
  }
  // ---------- metin ----------
  async say(who, text, t = 1.1 + text.length * .058, npc) {
    const s = $('#subs'), S = this.g.sound; s.innerHTML = ''; if (who) { const b = document.createElement('b'); b.textContent = who; b.style.color = INK[who] || '#fff'; s.append(b); } s.append(text); s.style.opacity = 1; const n = npc || (who === 'Maya' ? this.maya : who === 'Elif' ? this.elif : who === 'Cem' ? this.cem : null);
    const v = this.cine && this.skip ? null : S.talk(text, n && !this.cine ? n.pos : null); if (v) t = v.d + (this.cine ? .3 : .45); this.subT = t + .15; this.voT = t; n?.say(v ? v.d : t * .9, v?.env); if (who === 'Telsiz') S.static(v ? t : Math.min(t, 1.2), v ? .02 : .05); await this.wait(t);
  }
  title(a, b, t = 4) { $('#cardA').textContent = a; $('#cardB').textContent = b; $('#card').style.opacity = 1; let e = 0; this.until(dt => (e += dt) > t || (this.cine && this.skip)).then(() => { $('#card').style.opacity = 0; }); return this.wait(t); }
  goal(t, marks = []) { $('#goal').textContent = t; $('#goalbox').style.opacity = t ? 1 : 0; this.marks = [].concat(marks); if (t) this.g.sound.click(0, 900, .3); }
  fade(v, t = .8) { const f = $('#fade'); f.style.transition = `opacity ${t}s`; f.style.opacity = v; return this.wait(t); }
  // ---------- etkileşim ----------
  act(pos, label, { hold = 0, r = 2.3 } = {}) { return new Promise(res => this.acts.push({ pos, label, hold, r, res, k: 0 })); }
  interact(dt) {
    const g = this.g, p = g.player; if (p.car) { $('#act').style.opacity = 0; return; } let best = null, bd = 9; if (g.state === 'play' && !p.dead) for (const a of this.acts) { const d = Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z); if (d < a.r && d + (a.ikinci ? 5 : 0) < bd && Math.abs(a.pos.y - p.pos.y) < 2.4) { const f = V(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)), q = a.pos.clone().sub(p.pos).setY(0).normalize(); if (d < 1 || q.dot(f) > .35) { bd = d + (a.ikinci ? 5 : 0); best = a; } } }
    for (const a of this.acts) if (a !== best) a.k = 0; const e = $('#act'); if (!best) { const c = g.cars.near && g.state === 'play' && !p.dead; e.style.opacity = c ? 1 : 0; if (c) { $('#actT').textContent = 'Arabaya bin'; $('#actB').style.width = 0; } return; } e.style.opacity = 1; $('#actT').textContent = best.label; if (g.keys.KeyE) best.k += dt; else best.k = Math.max(0, best.k - dt * 2); $('#actB').style.width = best.hold ? clamp(best.k / best.hold, 0, 1) * 100 + '%' : 0;
    if (best.k > best.hold) { this.acts.splice(this.acts.indexOf(best), 1); g.keys.KeyE = false; g.sound.click(0, 1500, .5); best.res(); }
  }
  // ---------- eşya ----------
  prop(name, x, y, z, ry = 0, sc = 1, glow = true) { const g = this.g, src = g.assets.models[name], o = new THREE.Group(), i = src.clone(true); o.add(i); o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(sc); o.traverse(c => { if (c.isMesh) { c.castShadow = c.receiveShadow = true; } }); if (glow) { const r = new THREE.Mesh(new THREE.RingGeometry(.24, .27, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.5, .7), transparent: true, opacity: .55, depthWrite: false })); r.position.y = .02; r.scale.setScalar(1 / sc); o.add(r); } g.scene.add(o); this.props.push(o); return o; }
  drop(o) { this.g.scene.remove(o); const i = this.props.indexOf(o); if (i >= 0) this.props.splice(i, 1); }
  topOf(x, z, y = 3) { this.g.world.city.update(this.g.camera, true); const r = this.ray ??= new THREE.Raycaster(); r.set(V(x, y, z), V(0, -1, 0)); r.far = 5; r.firstHitOnly = true; return r.intersectObjects(this.g.world.solids, false)[0]?.point.y ?? groundY(x, z); }
  pistol(x, y, z, ry) { const g = this.g, s = g.assets.models.service_pistol, o = new THREE.Group(), i = new THREE.Group(); for (const n of ['pistol_a', 'slide_a', 'hammer_a', 'trigger_a', 'magazine_loaded']) i.add(s.getObjectByName('service_pistol_' + n).clone(true)); i.rotation.x = Math.PI / 2; o.add(i); o.position.set(x, y + .02, z); o.rotation.y = ry; const r = new THREE.Mesh(new THREE.RingGeometry(.2, .22, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.5, .7), transparent: true, opacity: .55, depthWrite: false })); o.add(r); g.scene.add(o); this.props.push(o); return o; }
  // ---------- kamera ----------
  shot(o) { const g = this.g, c = g.camera; let t = 0; const v = a => a?.isVector3 ? a : a?.pos ? a.eye : V(...a), P = V(), L = V(); this.shotFn = dt => { t += dt; const k = o.lin ? clamp(t / o.t, 0, 1) : smooth(t / o.t); P.copy(v(o.from)).lerp(v(o.to || o.from), k); L.copy(v(o.look)).lerp(v(o.look2 || o.look), k); const h = o.hand ?? .5; P.x += (Math.sin(t * 1.3) * .014 + Math.sin(t * 3.1) * .005) * h; P.y += (Math.sin(t * 1.7 + 1) * .012 + Math.sin(t * 4.3) * .004) * h; if (o.shake) { P.x += rand(-1, 1) * o.shake * .03; P.y += rand(-1, 1) * o.shake * .03; } c.position.copy(P); c.lookAt(L); if (o.roll) c.rotateZ(o.roll); const f = lerp(o.fov || 40, o.fov2 || o.fov || 40, k); if (Math.abs(c.fov - f) > .01) { c.fov = f; c.updateProjectionMatrix(); } }; this.shotFn(0); let e = 0; return this.until(dt => ((e += dt) >= o.t && (this.loose || !(this.voT > 0))) || (this.cine && this.skip)); /* plan, repliği bitmeden kesilmez */ }
  // Ara sahne: atlanabilir; bitince (ya da atlanınca) son durum kurulur.
  async scene(f, after) { const g = this.g; g.cars.exit(true); this.cine = true; this.skip = false; g.mode('cine'); await f(); this.cine = false; this.skip = false; this.shotFn = null; $('#subs').style.opacity = 0; $('#card').style.opacity = 0; g.sound.voice?.stop(.4); g.sound.voice = null; after?.(); if (g.state === 'cine') g.mode('play'); }
  npc(name, x, z, yaw, o) { return new NPC(this.g, name, x, z, yaw, o); }
  asTarget(n) { return { pos: n.pos, get eye() { return n.eye; }, dead: false, running: true, damage() {} }; }

  // ---------- akış ----------
  async run(ch) {
    const g = this.g, id = ++this.id; this.reset(); this.ch = ch; const s = [this.c0, this.c1, this.c2, this.c3, this.c4, this.c5];
    for (let i = ch; i < s.length; i++) { this.ch = i; if (i) g.save(i); await s[i].call(this, i === ch); if (id !== this.id) return; }
    g.finish();
  }
  stop() { this.id++; this.reset(); }
  reset() {
    const g = this.g; g.cars?.exit(true); this.w = []; this.acts = []; this.marks = []; this.shotFn = null; this.loose = false; this.voT = 0; this.tick = null; this.cine = this.skip = false; g.ic?.reset(); for (const p of this.props) g.scene.remove(p); this.props = []; for (const n of [...g.npcs]) n.dispose(); this.maya = this.elif = this.cem = null; g.clearZ(); g.pop = 0; g.toSpawn = 0; g.dirT = 40; g.sound.silence(); g.sound.fight(0, .5); this.heli = null; g.mood('gun'); g.cine2 = 0;
    const G = g.world.gate; G.col.off = false; G.objs.forEach((o, i) => { o.position.set(0, 0, 0); }); g.engel.reset(); for (const l of g.lights) l.intensity = 0; $('#subs').style.opacity = $('#card').style.opacity = $('#goalbox').style.opacity = $('#act').style.opacity = 0; $('#fade').style.transition = 'none'; $('#fade').style.opacity = 0; this.generator(); 
  }
  generator() { const p = this.g.world.spots.generator; this.gen = this.prop('generator', p.x, 0, p.z, .3, 1.25, false); }
  // Bölüm başı durumu: konum, silahlar, Maya
  begin(x, z, yaw, { pistol = true, rifle = false, maya = false, res = 56, rres = 10 } = {}) { const g = this.g, p = g.player, w = g.weapon; Object.assign(p, { hp: 100, dead: false, yaw, pitch: 0, vy: 0, air: false, hurt: 0 }); p.pos.set(x, groundY(x, z), z); p.vel.set(0, 0, 0); w.has.pistol = pistol; w.has.rifle = rifle; w.S.pistol.ammo = w.S.pistol.mag; w.S.pistol.reserve = res; w.S.rifle.ammo = w.S.rifle.mag; w.S.rifle.reserve = rres; w.locked = false; w.set('pistol'); g.flow.t = 0; g.flow.update(p.pos, 0); if (maya) this.addMaya(x + 1.4, z + 1.2); }
  addMaya(x, z) { this.maya = this.npc('Military_Female_01', x, z, Math.PI, { armed: true }); this.maya.follow(); }
  horde(n, fast = .8) { const g = this.g; g.toSpawn = 0; g.horde(n, fast); g.spawnT = .5; }
  corpse(name, x, z, yaw) { const g = this.g, z0 = new Zombie(g, name, x, z, false); z0.yaw = yaw; g.zombies.push(z0); z0.update(.016, g.player); z0.clean = true; z0.keep = true; z0.die(V(Math.sin(yaw), 0, Math.cos(yaw)), 'Spine1', false, true); return z0; }

  // 0: salgın gecesi
  async c0() {
    const g = this.g, S = g.sound; this.begin(-6, 52, 0, { pistol: false }); $('#fade').style.opacity = 1; g.mood('gece');
    await this.scene(async () => {
      const cem = this.cem = this.npc('Medical_Male_02', -1.6, 44.4, 2.6), cop = this.npc('Police_Male_02', -5.4, 26.6, Math.PI, { armed: true }); cop.fight = false; const [A, B] = g.lights; A.position.set(-3.1, 2.6, 24.6); B.position.set(1.9, 3.6, 47.6); let ft = 0;
      this.tick = dt => { ft += dt; const p = (ft * 2.2) % 1 < .5; A.color.set(p ? 0xff2010 : 0x1840ff); A.intensity = (ft * 8.8) % 1 < .6 ? 60 : 8; B.color.set((ft * 1.7) % 1 < .5 ? 0xff1a0c : 0xffe2d0); B.intensity = (ft * 6.8) % 1 < .55 ? 42 : 6; };
      const run = (n, x, z, X, Z) => { const q = this.npc(n, x, z, 0); q.rate = rand(1, 1.25); q.go(X, Z, true); return q; };
      await this.wait(.8); this.title('Los Angeles', '3 Ekim, 23.47', 4.2); await this.say('Yayın', 'Bu bir acil durum yayınıdır.', 2.4); this.fade(0, 2.4);
      const civ = [run('Male_Adult_01', 1.6, -9, 1.2, 47), run('Female_Adult_05', -.8, -13, -.6, 47), run('Business_Male_03', 3.2, -15, 2.8, 47), run('Female_Adult_01', .4, -20, .4, 47)]; const zs = [[1.2, -17], [-1.8, -21], [2.6, -24], [0, -28], [-2.6, -31]].map(([x, z], i) => { const q = g.spawn(x, z, true); q.target = this.asTarget(civ[i % 4]); return q; });
      this.say('Yayın', 'Los Angeles bölgesinde yaşayanlar: evlerinizden çıkmayın.', 3.6); for (const f of [[2, 1, 8, 1.6], [-3.4, .3, -38, 2], [4, .3, 30, .7]]) g.fires2.push({ p: V(f[0], f[1], f[2]), k: f[3] }); await this.shot({ from: [3.5, 15, 50], to: [2, 7, 40], look: [0, 1, 6], look2: [0, 1.2, 12], fov: 44, t: 2.8 }); await this.shot({ from: [2.2, .75, 31], to: [2, .85, 30], look: [.8, 1.3, 12], fov: 34, t: 2.6, hand: 2.2 });
      this.say('Yayın', 'Isırılan kişilere yaklaşmayın. Bu bir tatbikat değildir.', 4.2); await this.shot({ from: [-5.6, .5, 31.5], to: [-5, .7, 31], look: [-1.5, 1.5, 18], look2: [.5, 1.2, 12], fov: 38, t: 4.4, hand: 1.6 });
      S.music('tema', .3, 3); cem.stay('m_cell_phone_listen_01'); cem.look = V(-1, 1.2, 30);
      const E = [['Abi, benim, Elif.', 1.14], ['Beni duyuyor musun? Hastanedeyiz, Hope Caddesi’nin sonunda.', 3.08], ['Kapıları kapattık ama dışarıdalar, her yerdeler.', 2.72], ['Askerler geçti, durmadılar.', 1.76], ['Bunu dinliyorsan lütfen gelme.', 1.76], ['Yok, hayır, lütfen gel.', 1.92], ['Seni bekleyeceğim.', 1.6]];
      this.loose = true; const tel = (async () => { for (const [t, d] of E) await this.say('Elif', t, d); this.loose = false; })();
      await this.shot({ from: [-3.6, 1.45, 41.2], to: [-2.9, 1.55, 42.2], look: cem, fov: 34, fov2: 27, t: 9.6 }); for (const c of civ) c.dispose();
      cop.fight = true; zs.forEach((z, i) => { z.pos.set([-3.6, -1, -5.2, 1.5, -2.4][i], 0, [15, 12, 10, 9, 6][i]); z.target = this.asTarget(cop); }); cop.shots = 0; await this.shot({ from: [-6.9, 1.55, 28.6], to: [-6.6, 1.5, 28.3], look: [-4.7, 1.35, 21], look2: [-4.2, 1.3, 17], fov: 44, t: 4.4, hand: 1.6 });
      await this.shot({ from: [-1.0, 1.62, 42.7], to: [-1.1, 1.62, 43.1], look: cem, fov: 24, fov2: 21, t: 5.4 }); await tel; S.play('boom', { g: 1.2 }); g.fires2.push({ p: V(2, 1, 8), k: 2.6 }); g.lights[1].position.set(2, 3, 8); this.tick = dt => { ft += dt; A.color.set((ft * 2.2) % 1 < .5 ? 0xff2010 : 0x1840ff); A.intensity = 40; B.color.set(0xff8a30); B.intensity = 130 + Math.sin(ft * 21) * 22 + Math.sin(ft * 13) * 18; };
      cem.look = V(2, 1, 8); await this.shot({ from: [.4, 1.7, 47.4], to: [.1, 1.6, 46.9], look: [1.4, 1.5, 8], fov: 46, t: 2.2, shake: 1.2 });
      this.say('Cem', 'Geliyorum Elif.', 2.2); cem.go(-1.2, 16, true); cem.rate = 1.1; await this.shot({ from: [-1.4, .55, 48.6], to: [-1.3, 7.5, 47], look: [-1.2, 1.4, 34], look2: [-.8, 2, -10], fov: 48, t: 5.4 }); await this.fade(1, 1.2); $('#subs').style.opacity = 0; S.music('tema', .62, 1); await this.title('HOPE STREET', '', 4.6); await this.wait(.8); await this.title('Üç hafta sonra', '', 3);
    }, () => { this.tick = null; for (const n of [...g.npcs]) n.dispose(); this.cem = null; g.clearZ(); g.fires2.length = 0; for (const l of g.lights) l.intensity = 0; g.mood('gun'); $('#fade').style.opacity = 1; S.music('kesif', .3, 3); });
  }
  // 1: silahı bul, caddeyi aç
  async c1(fresh) {
    const g = this.g, S = g.sound, C = V(-3.1, 0, 24.6); if (fresh) S.music('kesif', .3, 2); this.begin(-1.2, 45, .05, { pistol: false }); this.fade(0, 2.5); const cop = this.corpse('Police_Male_02', -6, 27.4, 2);
    let hx = C.x + Math.sin(.62) * 1.75, hz = C.z + Math.cos(.62) * 1.75; const y1 = this.topOf(hx, hz), hx2 = C.x - Math.sin(.62) * 1.75, hz2 = C.z - Math.cos(.62) * 1.75; if (y1 < .5 || y1 > 1.35) { hx = hx2; hz = hz2; } const gun = this.pistol(hx, this.topOf(hx, hz), hz, 1.1);
    this.title('Bölüm 1', CHAPTERS[1], 3.6).then(async () => { await this.say('Cem', 'Yirmi iki gün. Ambulansta kalan son su da bitti.'); await this.say('Cem', 'Polis arabasında bir silah görmüştüm.'); }); this.goal('Polis arabasına git ve silahı al', gun.position); g.hint('WASD ile yürü, Shift ile koş, fareyle bak', 7);
    const z = g.spawn(3.4, 17, false, 'Male_Adult_05'); z.aware = false; await this.act(gun.position, 'Tabancayı al'); this.drop(gun); g.weapon.has.pistol = true; g.weapon.set('pistol'); g.weapon.show(true); S.reload('rack'); g.hint('Sol tuş ateş, sağ tuş nişan, R şarjör, F itme', 7); z.alert(); this.goal('Caddeyi temizle'); await this.wait(1.2); g.spawn(-2.6, 6, false, 'Female_Adult_01'); g.spawn(2.2, 1, false, 'Business_Male_03'); await this.wait(1); await this.clear(0); await this.wait(1);
    await this.say('Telsiz', '...tekrar ediyorum, burası Hope Tıp Merkezi. On dört kişiyiz.', 4.4); await this.say('Telsiz', 'Tahliye helikopteri bugün gün batımında inecek. Bir daha dönmeyecek.', 4.6); await this.say('Cem', 'Elif... dayan.'); g.pop = 11; g.dirT = 30; this.goal('Hope Caddesi’nden kuzeye, hastaneye ilerle', V(0, 1.5, -52)); await this.near(V(0, 0, -52), 14); void cop;
  }
  // 2: eczane ve Maya
  async c2(fresh) {
    const g = this.g, S = g.sound, sp = g.world.spots, D = sp.pharmacyDoor; if (fresh) { this.begin(-1, -34, 0); this.fade(0, 1); S.music('kesif', .3, 2); g.pop = 11; } this.title('Bölüm 2', CHAPTERS[2], 3.2); const m = this.maya = this.npc('Military_Female_01', D.x + 3.4, D.z, -Math.PI / 2, { armed: true }); m.fight = false; m.look = null; m.aimAt = g.player.eye;
    this.goal('Eczaneden gelen sesi araştır', V(D.x, 1.6, D.z)); await this.near(V(D.x, 0, D.z), 3.4); g.clearNear(26); g.pop = 0;
    await this.scene(async () => {
      const c = this.cem = this.npc('Medical_Male_02', D.x + .3, D.z, Math.PI / 2); c.look = m.eye; m.aimAt = c.eye; const mx = m.pos.x, z = D.z;
      this.say('Maya', 'Olduğun yerde kal. Ellerini göreyim.', 2.8); await this.shot({ from: [D.x - .75, 1.66, z + .5], to: [D.x - .6, 1.66, z + .46], look: m, fov: 36, t: 2.9 });
      this.say('Cem', 'Isırılmadım. Paramediğim. Kardeşim hastanede.', 3.2); await this.shot({ from: [mx + .75, 1.62, z - .6], to: [mx + .6, 1.6, z - .55], look: c, fov: 34, t: 3.3 }); m.aimAt = null;
      this.say('Maya', 'Adım Maya. Barikattaki birlikten geriye bir ben kaldım.', 3.6); await this.shot({ from: [mx - 1.25, 1.58, z + .5], to: [mx - 1.05, 1.58, z + .42], look: m, fov: 32, t: 3.7 });
      this.say('Maya', 'Hope yukarıda kapalı. Hastaneye Flower üstünden dolanılır ama kapısı elektrikli.', 4.8); await this.shot({ from: [mx - 1.05, 1.58, z + .42], to: [mx - .95, 1.58, z + .4], look: m, fov: 28, t: 4.9 });
      this.say('Cem', 'O zaman elektriği geri getiririz.', 2.4); await this.shot({ from: [mx + .35, 1.6, z + .8], look: c, fov: 30, t: 2.5 });
      this.say('Maya', 'Yakıt benzin istasyonunda, akü Pico yedek parçada. Tek başıma ikisine de yetişemem.', 4.8); await this.shot({ from: [D.x - 2.6, 1.7, z + 1.1], to: [D.x - 2.3, 1.68, z + 1], look: [D.x + 2, 1.4, z], fov: 40, t: 5 });
    }, () => { this.cem?.dispose(); this.cem = null; m.aimAt = null; m.fight = true; const p = g.player; p.pos.set(D.x + .2, groundY(D.x, D.z), D.z); p.yaw = -Math.PI / 2; p.pitch = 0; p.vel.set(0, 0, 0); m.pos.set(D.x + 3.4, m.pos.y, D.z); m.want = -Math.PI / 2; });
    const q = sp.pharmacy, kit = this.prop('medkit', q.x, q.y, q.z, 1.2); this.goal('Tezgâhtaki ilk yardım çantasını al', kit.position); await this.act(kit.position, 'İlk yardım çantasını al'); this.drop(kit); g.kits += 2; g.weapon.S.pistol.reserve += 32; g.hint('İki çanta ve 32 mermi aldın. H ile çanta kullan.', 6); m.follow(); await this.say('Maya', 'Bu ses... arkandalar!', 2); S.music('gerilim', .42, 1); this.horde(14, .75); this.goal('Maya ile saldırıyı durdur'); await this.wait(2); await this.clear(0); S.music('kesif', .3, 3); await this.say('Maya', 'Fena değilsin. Yürü.', 2);
  }
  // 3: yakıt ve akü, istenen sırayla
  async c3(fresh) {
    const g = this.g, S = g.sound, sp = g.world.spots; if (fresh) { this.begin(4, -62, Math.PI, { maya: true }); g.kits = Math.max(g.kits, 1); this.fade(0, 1); S.music('kesif', .3, 2); } g.pop = 14; this.title('Bölüm 3', CHAPTERS[3], 3.2); const F = sp.fuel, B = sp.parts, R = V(93.8, 0, 9.5);
    const can = this.prop('jerry', F.x, groundY(F.x, F.z) + .01, F.z, .5), bat = this.prop('battery', B.x, B.y, B.z, .4), rf = this.prop('bolt_action_rifle_7_62', R.x, groundY(R.x, R.z) + .05, R.z, .7); rf.children[0].rotation.x = Math.PI / 2; const box = this.prop('ammo_box', R.x + .5, groundY(R.x, R.z), R.z + .3, .2, 1.4, false); let left = 2; const mk = { f: can.position, b: V(B.x, 1.7, B.z), r: rf.position }; const up = () => { const l = []; if (mk.f) l.push(mk.f); if (mk.b) l.push(mk.b); if (mk.r) l.push(mk.r); this.goal(left ? `Yakıtı${mk.f ? '' : ' (alındı)'} ve aküyü${mk.b ? '' : ' (alındı)'} bul` : 'Hastane kapısındaki jeneratöre git', left ? l : V(6.6, 1.5, -205.6)); }; up();
    this.act(rf.position, 'Tüfeği al').then(() => { this.drop(rf); this.drop(box); mk.r = null; g.weapon.has.rifle = true; g.weapon.S.rifle.ammo = g.weapon.S.rifle.mag; g.weapon.S.rifle.reserve = 20; g.weapon.select('rifle'); g.hint('1 tabanca, 2 tüfek. Tüfek tek atışta gövdeden indirir.', 6); up(); });
    const wave = async (n, t) => { S.music('gerilim', .42, 1); this.horde(n, .8); this.say('Maya', t, 2.6); await this.wait(3); await this.clear(1); S.music('kesif', .3, 3); };
    const f = this.act(can.position, 'Bidonu doldur', { hold: 3 }).then(async () => { this.drop(can); mk.f = null; left--; up(); await wave(16, 'Pompanın sesini duydular!'); }), b = this.act(bat.position, 'Aküyü al', { hold: 1.2 }).then(async () => { this.drop(bat); g.weapon.S.pistol.reserve += 24; g.hint('Raftan 24 mermi aldın', 4); mk.b = null; left--; up(); await wave(16, 'Kapıya geliyorlar. Çıkışı tut!'); await this.say('Cem', 'Tezgâhtaki aletler işe yarar. Silahları elden geçirebilirim.', 3.4); g.custom.unlock(25); g.hint('T ile silahını özelleştir. Zombilerden topladığın parçalarla yeni eklentiler alırsın.', 9); });
    this.near(V(80, 0, -31), 16).then(() => this.say('Maya', 'Burası Flower. Güneyde istasyon, kuzeyde Pico.', 3.2)); await Promise.all([f, b]); up(); await this.say('Maya', 'İkisi de bizde. Kapıya gidelim, kuzeyden batıya.', 3.2); await this.near(V(6.6, 0, -205.6), 26); /* işaretin durduğu yer de alanın içinde: koşup erken varan beklemede kalmaz */
  }
  // 4: jeneratör ve kuşatma
  async c4(fresh) {
    const g = this.g, S = g.sound, G = g.world.spots.generator, gate = g.world.gate; if (fresh) { this.begin(26, -199.5, Math.PI / 2, { rifle: true, maya: true, res: 48, rres: 20 }); g.kits = Math.max(g.kits, 2); this.fade(0, 1); S.music('kesif', .3, 2); } { const w = g.weapon.S; w.pistol.reserve = Math.max(w.pistol.reserve, 40); w.rifle.reserve = Math.max(w.rifle.reserve, 10); g.kits = Math.max(g.kits, 2); } /* kuşatmaya eli boş girilmez */ this.deneme = fresh ? (this.deneme || 0) + 1 : 0; /* her yenilgide kuşatma biraz hafifler */ g.pop = 8; this.title('Bölüm 4', CHAPTERS[4], 3.2); this.goal('Jeneratöre akü ve yakıtı tak', V(G.x, 1.2, G.z)); await this.act(G, 'Aküyü bağla, yakıtı doldur', { hold: 4, r: 3 });
    const bx = this.prop('ammo_box', 9.2, groundY(9.2, -204.6), -204.6, 1, 1.5), bx2 = this.prop('ammo_box', -7.4, groundY(-7.4, -204.6), -204.6, 1, 1.5); for (const b of [bx, bx2]) this.act(b.position, 'Mermi al').then(() => { this.drop(b); g.weapon.S.pistol.reserve += 40; g.weapon.S.rifle.reserve += 15; S.reload('in'); });
    S.click(0, 700, .8); S.loop('gen', 'engine', { pos: G.clone().setY(1), g: 1.1 }); await this.say('Telsiz', 'Kapıda ışık yandı! Kim var orada?', 2.8); await this.say('Cem', 'Elif? Benim. Kapıyı aç.', 2.2); await this.say('Telsiz', 'Abi! Motorun ısınması bir buçuk dakika sürüyor. Dayan!', 3.6);
    S.music('gerilim', .5, 1); g.pop = 0; let left = 90; g.fast = .8; this.tick = dt => { if (left <= 0) return; left -= dt; const al = g.zombies.filter(z => z.alive).length; if (al + g.toSpawn < 11 - 2 * Math.min(3, this.deneme) + (90 - left) / 12) g.toSpawn++; $('#goal').textContent = `Kapı açılana kadar dayan: ${Math.max(0, Math.ceil(left))} sn`; }; this.goal('Kapı açılana kadar dayan', V(0, 1.5, -211)); this.say('Maya', 'Işığa geliyorlar. Kum torbalarını kullan!', 2.8); await this.until(() => left <= 0); this.tick = null; g.toSpawn = 0;
    S.play('door', { pos: V(0, 1, -211), g: 1.6 }); let k = 0; await this.until(dt => { k = Math.min(1, k + dt / 2.2); gate.objs[0].position.x = -4.6 * smooth(k); gate.objs[1].position.x = 4.6 * smooth(k); return k >= 1; }); gate.col.off = true; g.flow.build(); this.goal('Avluya gir', V(0, 1.5, -216)); this.say('Maya', 'Açıldı! Koş!', 1.6); await this.until(() => g.player.pos.z < -213.5 && Math.abs(g.player.pos.x) < 30);
  }
  // 5: helikopter ve son
  async c5(fresh) {
    const g = this.g, S = g.sound, pad = g.world.spots.pad, gate = g.world.gate; if (fresh) { this.begin(1, -216, 0, { rifle: true, maya: true }); } else if (!this.maya) this.addMaya(0, -214); g.toSpawn = 0; g.pop = 0; const m = this.maya; g.mood('aksam');
    await this.scene(async () => {
      this.fade(1, .01); g.clearZ(); gate.objs.forEach(o => { o.position.x = 0; }); gate.col.off = false; g.flow.build(); m.stay(); m.fight = false; m.pos.set(5, groundY(5, -217), -217); m.want = 1.1; m.aimAt = null; const c = this.cem = this.npc('Medical_Male_02', 3.4, -219, 1.4), e = this.elif = this.npc('Medical_Female_02', 8.2, -243, .2); S.music('tema', .5, 1.5);
      const H = this.heli = this.prop('heli', 60, 40, -290, 0, .85, false), disc = new THREE.Mesh(new THREE.CircleGeometry(6.6, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x15161a, transparent: true, opacity: .28, depthWrite: false, side: 2 })); const bb = new THREE.Box3().setFromObject(g.assets.models.heli); disc.position.y = bb.max.y + .05; H.add(disc); const snd = S.loop('heli', 'heli', { pos: H.position, g: 2.2 }); void snd;
      let ht = 0; const path = (a, b, T, y0, y1, pw = 1.6) => { ht = 0; this.tick = dt => { ht += dt; const k = smooth(ht / T); H.position.lerpVectors(V(...a), V(...b), k); H.position.y = lerp(a[1], b[1], Math.pow(k, pw)); H.rotation.y = lerp(y0, y1, k); H.rotation.z = Math.sin(ht * 1.7) * .02; H.rotation.x = Math.sin(k * Math.PI) * .1; if (H.position.y < 7) for (let i = 0; i < 2; i++) { const t = rand(6.28), r = rand(3, 7); g.fx.emit(V(pad.x + Math.cos(t) * r, .25, pad.z + Math.sin(t) * r), V(Math.cos(t) * 6, rand(.2, 1), Math.sin(t) * 6), { life: rand(.8, 1.6), drag: 1.2, s0: .4, s1: 1.8, r: .42, g: .36, b: .3, a: .16 }); } }; };
      path([95, 46, -300], [pad.x, pad.y, pad.z], 10, 1.9, .6, .75); await this.wait(.2); this.fade(0, 1.4); await this.shot({ from: [-4, 1.4, -214], to: [-2, 1.9, -215.5], look: [55, 32, -275], look2: [22, 9, -236], fov: 46, t: 5.6 });
      e.go(6.4, -221.4, true); await this.shot({ from: [2.2, 1.7, -216.8], to: [2.5, 1.65, -217.2], look: [13, 3, -230], look2: [11, 2.2, -229], fov: 42, t: 4.6, hand: 1.4 }); this.tick = null; H.position.set(pad.x, pad.y, pad.z);
      e.pos.set(5.6, e.pos.y, -221); e.stay('f_idle_nervous_01'); e.done = null; e.want = -.85; e.look = c.eye; c.face(e.pos); c.look = e.eye; m.look = e.eye;
      this.say('Elif', 'Geldin. Gerçekten geldin.', 2.8); await this.shot({ from: [3.15, 1.68, -217.6], to: [3.3, 1.66, -217.8], look: e, fov: 32, t: 3 });
      this.say('Cem', 'Bekleyeceğim demiştin.', 2.4); await this.shot({ from: [6.4, 1.62, -221.5], to: [6.2, 1.62, -221.3], look: c, fov: 30, t: 2.7 });
      this.say('Elif', 'Diğerleri sabah gitti. Pilot tek kişilik yakıtı olduğunu söylüyor.', 4); await this.shot({ from: [4.75, 1.6, -219.6], to: [4.85, 1.6, -219.7], look: e, fov: 26, t: 4.2 });
      this.say('Cem', 'Bir koltuk yeter. Sen biniyorsun.', 2.8); await this.shot({ from: [5.7, 1.6, -220.4], to: [5.4, 1.6, -220.2], look: c, fov: 25, t: 3.2 });
      this.say('Elif', 'Hayır. Abi, hayır.', 2); await this.shot({ from: [4.9, 1.6, -219.75], look: e, fov: 23, t: 2.4 });
      this.say('Cem', 'Bu şehirde hâlâ telefonunu bekleyen insanlar var. Benim işim bu.', 4.2); await this.shot({ from: [5.4, 1.6, -220.2], to: [5.2, 1.6, -220.1], look: c, fov: 24, t: 4.4 });
      m.want = -2.9; this.say('Maya', 'Yalnız kalmaz. Söz veriyorum.', 2.6); await this.shot({ from: [4.95, 1.58, -219], to: [4.9, 1.58, -218.8], look: m, fov: 32, t: 2.9 }); e.stay('f_idle_neutral_01'); e.go(14.6, -226.4); await this.shot({ from: [1.4, 1.75, -216.6], to: [1.1, 1.8, -216], look: [10, 1.8, -224], fov: 40, t: 4.6 });
      e.root.visible = false; path([pad.x, pad.y, pad.z], [150, 62, -196], 15, .6, 1.5, .55); c.want = 1.9; c.look = H.position; m.look = H.position; await this.shot({ from: [-.6, 1.3, -214.6], to: [-1.6, 1.5, -213.4], look: [15, 3, -228], look2: [62, 34, -214], fov: 46, t: 8 });
      this.say('Cem', 'Şimdi ne yapıyoruz?', 2.2); c.want = -.6; await this.shot({ from: [2.4, 1.6, -215.6], to: [2.6, 1.6, -215.8], look: [4.3, 1.55, -218], fov: 38, t: 2.6 }); this.say('Maya', 'Telsiz hâlâ çalışıyor. Birileri arıyor.', 2.8); m.want = -2.4; m.look = c.eye; await this.shot({ from: [2.7, 1.66, -220], to: [2.8, 1.66, -219.9], look: m, fov: 32, t: 2.9 }); c.go(1.5, -205); m.go(3.2, -205.5); await this.shot({ from: [4, 2.2, -224], to: [4, 13, -230], look: [2.5, 1.5, -212], look2: [1, 1, -170], fov: 44, t: 7 }); await this.fade(1, 2.5); await this.title('HOPE STREET', 'Birinci sezonun sonu', 5); await this.title('', 'Modeller: mint.gg, Poly Haven, Microsoft Rocketbox. Sesler: OpenGameArt. Konuşmalar yapay zekâ ile üretildi: Supertonic 3.', 5);
    }, () => { this.tick = null; });
  }
}
