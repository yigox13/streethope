import * as THREE from 'three';
import { front } from './weapon.js';
import { clamp, damp, rand } from './util.js';
// Silah özelleştirme: eklentiler, renkler, biriken parçalar ve seçim ekranı.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), $ = s => document.querySelector(s), KEY = 'hope.silah';
export const PARTS = {
  pistol: [['sus', 'Susturucu', 'Atış boğulur, uzaktaki zombiler duymaz.', 25], ['mag', 'Uzatılmış şarjör', '12 yerine 20 mermi alır.', 20], ['dot', 'Kırmızı nokta nişangâh', 'Nişanda daha yakın ve daha isabetli.', 15], ['laz', 'Lazer', 'Kalçadan ateşte mermiler daha az dağılır.', 15]],
  rifle: [['sus', 'Susturucu', 'Atış boğulur, uzaktaki zombiler duymaz.', 30], ['mag', 'Uzatılmış şarjör', '5 yerine 10 mermi alır.', 20], ['hiz', 'Hızlı mekanizma', 'Atışlar arasında üçte bir daha az beklersin.', 25], ['pad', 'Dipçik yastığı', 'Geri tepme belirgin biçimde azalır.', 15]],
};
export const FINISH = [['fab', 'Fabrika', '#8c8f94', null], ['kum', 'Çöl', '#c8a574', [1.9, 1.45, .92]], ['yes', 'Zeytin', '#74834f', [1.05, 1.3, .68]], ['kir', 'Kızıl', '#a8402c', [1.3, .42, .33]], ['gec', 'Gece mavisi', '#43658f', [.6, .95, 1.65]]], FCOST = 10;
const NAMES = { pistol: 'Tabanca', rifle: 'Tüfek' };

export class Custom {
  constructor(g, store) {
    this.g = g; this.store = store; let s = null; try { s = JSON.parse(store.get(KEY)); } catch { /* bozuk kayıt yok sayılır */ }
    this.s = { p: 0, own: [], on: { pistol: [], rifle: [] }, fin: { pistol: 'fab', rifle: 'fab' }, open: false, ...s }; this.tab = 'pistol'; this.t = 0; this.yaw = 0; this.mx = .5; this.build(); this.apply();
    addEventListener('mousemove', e => { this.mx = e.clientX / innerWidth; });
  }
  save() { this.store.set(KEY, JSON.stringify(this.s)); }
  has(k, id) { return this.s.on[k].includes(id); }
  get open() { return this.s.open || !!this.g.roam || this.g.survival || this.g.story.ch >= 4; }
  earn(n) { this.s.p += n; this.save(); }
  unlock(n) { if (!this.s.open) { this.s.open = true; this.s.p += n; this.save(); } }
  // ---------- modeller ----------
  build() {
    const w = this.g.weapon, dark = front(new THREE.MeshStandardMaterial({ color: 0x1b1c20, metalness: .8, roughness: .44, envMapIntensity: 1.2 })), rub = front(new THREE.MeshStandardMaterial({ color: 0x141414, metalness: 0, roughness: .92 })), glow = front(new THREE.MeshBasicMaterial({ color: new THREE.Color(9, .35, .2), fog: false })), glass = front(new THREE.MeshBasicMaterial({ color: new THREE.Color(.10, .16, .22), transparent: true, opacity: .22, depthWrite: false, fog: false, side: 2 }));
    const M = (geo, mat, p, r) => { const m = new THREE.Mesh(geo, mat); m.position.set(...p); if (r) m.rotation.set(...r); m.frustumCulled = false; m.receiveShadow = true; m.renderOrder = mat.transparent ? 3 : -2; return m; }, G = (...a) => { const o = new THREE.Group(); o.add(...a); o.visible = false; return o; };
    const tube = (r, l, z, y) => { const pts = [[0, 0], [r * .55, 0], [r * .92, .003], [r, .006], ...[.18, .34, .5, .66, .82].flatMap(k => [[r, l * k - .004], [r * .9, l * k - .003], [r * .9, l * k + .003], [r, l * k + .004]]), [r, l - .008], [r * .9, l - .002], [r * .45, l], [r * .42, l - .02], [0, l - .02]].map(q => new THREE.Vector2(...q)); return M(new THREE.LatheGeometry(pts, 26), dark, [0, y, z], [-Math.PI / 2, 0, 0]); };
    const ring = (a, b, t, d) => { const s = new THREE.Shape(), R = (o, x, y, r) => { o.moveTo(-x + r, -y); o.lineTo(x - r, -y); o.quadraticCurveTo(x, -y, x, -y + r); o.lineTo(x, y - r); o.quadraticCurveTo(x, y, x - r, y); o.lineTo(-x + r, y); o.quadraticCurveTo(-x, y, -x, y - r); o.lineTo(-x, -y + r); o.quadraticCurveTo(-x, -y, -x + r, -y); }; R(s, a, b, .004); const h = new THREE.Path(); R(h, a - t, b - t, .003); s.holes.push(h); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: .0007, bevelThickness: .0007, bevelSegments: 1, curveSegments: 5 }); };
    const P = this.P = { pistol: {}, rifle: {} }, gun = w.gun, rg = w.rg; gun.updateMatrixWorld(true); rg.updateMatrixWorld(true);
    P.pistol.sus = G(tube(.0135, .125, -.165, .066)); gun.add(P.pistol.sus);
    // Şarjör uzantısı kabzanın eğimini izler
    { const o = G(M(new THREE.BoxGeometry(.0175, .034, .034), dark, [0, -.015, 0]), M(new THREE.BoxGeometry(.021, .007, .039), rub, [0, -.034, 0])); o.position.set(0, -.044, .0355); o.rotation.x = -.16; gun.add(o); w.mag.attach(o); P.pistol.mag = o; }
    { const o = G(M(new THREE.BoxGeometry(.022, .007, .034), dark, [0, .0035, 0]), M(new THREE.BoxGeometry(.0125, .014, .02), dark, [0, -.005, -.001]), M(ring(.0165, .0125, .0021, .009), dark, [0, .0185, -.012]), M(new THREE.PlaneGeometry(.029, .021), glass, [0, .0185, -.007]), M(new THREE.CircleGeometry(.00105, 14), glow, [0, .0185, -.0065])); o.position.set(0, .078, .012); gun.add(o); w.slide.attach(o); P.pistol.dot = o; this.dotY = .0965; }
    { const o = G(M(new THREE.BoxGeometry(.017, .0145, .036), dark, [0, 0, 0]), M(new THREE.CylinderGeometry(.0036, .0036, .004, 12), glow, [0, -.001, -.0185], [Math.PI / 2, 0, 0])); o.position.set(0, .0485, -.09); gun.add(o); P.pistol.laz = o; }
    P.rifle.sus = G(tube(.019, .2, -.585, .052)); rg.add(P.rifle.sus);
    { const b = this.bound(rg, (v) => v.y < -.07 && v.z < .34 && v.z > -.1), c = b.getCenter(V()), s = b.getSize(V()); P.rifle.mag = G(M(new THREE.BoxGeometry(Math.max(.02, s.x) * .98, .05, s.z * .94), dark, [0, -.02, 0]), M(new THREE.BoxGeometry(Math.max(.02, s.x) * 1.12, .008, s.z * 1.02), rub, [0, -.046, 0])); P.rifle.mag.position.set(c.x, b.min.y, c.z); rg.add(P.rifle.mag); }
    { const o = G(M(new THREE.SphereGeometry(.0125, 18, 14), glow.clone(), [0, 0, 0])); o.children[0].material = front(new THREE.MeshStandardMaterial({ color: 0xb03522, metalness: .55, roughness: .35 })); const b = this.bound(w.boltR, () => true, rg); o.position.set(b.max.x - .008, b.min.y + .009, b.max.z - .012); rg.add(o); w.boltR.attach(o); P.rifle.hiz = o; }
    { const b = this.bound(rg, v => v.z > .6), c = b.getCenter(V()), s = b.getSize(V()); P.rifle.pad = G(M(new THREE.BoxGeometry(s.x * .98, s.y * .98, .02, 1, 4, 1), rub, [c.x, c.y, .644]), M(new THREE.BoxGeometry(s.x * .8, s.y * .9, .006), dark, [c.x, c.y, .63])); rg.add(P.rifle.pad); }
    this.mats = { pistol: [], rifle: [] }; for (const [k, root] of [['pistol', gun], ['rifle', rg]]) root.traverse(o => { if (o.isMesh && /^(service_pistol|bolt_action_rifle_7_62)$/.test(o.material.name) && !this.mats[k].includes(o.material)) this.mats[k].push(o.material); });
    // Lazer: ışın ve duvardaki nokta
    const lm = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, .12, .06), transparent: true, opacity: .16, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), beam = this.beam = new THREE.Mesh(new THREE.CylinderGeometry(.0016, .0016, 1, 6).rotateX(Math.PI / 2).translate(0, 0, .5), lm), spot = this.spot = new THREE.Mesh(new THREE.CircleGeometry(.016, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(12, .5, .3), transparent: true, opacity: .95, depthWrite: false, fog: false })); for (const m of [beam, spot]) { m.frustumCulled = false; m.visible = false; m.renderOrder = 4; this.g.scene.add(m); }
    // Seçim ekranında sahneyi karartan perde
    this.veil = new THREE.Mesh(new THREE.PlaneGeometry(14, 8), front(new THREE.MeshBasicMaterial({ color: 0x0b0b0c, transparent: true, opacity: .74, depthWrite: false, fog: false }))); this.veil.position.z = -2.6; this.veil.frustumCulled = false; this.veil.visible = false; this.g.camera.add(this.veil);
  }
  bound(root, f, space = root) { const b = new THREE.Box3(), v = V(), inv = space.matrixWorld.clone().invert(); root.updateMatrixWorld(true); root.traverse(c => { if (c.isMesh) { const p = c.geometry.attributes.position; for (let i = 0; i < p.count; i++) if (f(v.fromBufferAttribute(p, i).applyMatrix4(c.matrixWorld).applyMatrix4(inv))) b.expandByPoint(v); } }); return b; }
  // Isınma karesinde bütün eklentiler görünür olur: oyunda ilk takışta takılma olmaz.
  warm(on) { for (const k in this.P) for (const i in this.P[k]) this.P[k][i].visible = on; this.beam.visible = this.spot.visible = this.veil.visible = on; if (!on) this.apply(); }
  apply() {
    const w = this.g.weapon, H = (k, i) => this.has(k, i); for (const k in this.P) { for (const i in this.P[k]) this.P[k][i].visible = H(k, i); const c = FINISH.find(f => f[0] === this.s.fin[k])?.[3]; for (const m of this.mats[k]) c ? m.color.setRGB(...c) : m.color.setRGB(1, 1, 1); }
    w.mod = { pistol: { sus: H('pistol', 'sus'), dot: H('pistol', 'dot'), laz: H('pistol', 'laz') }, rifle: { sus: H('rifle', 'sus'), hiz: H('rifle', 'hiz'), pad: H('rifle', 'pad') } };
    w.muzzle.position.z = H('pistol', 'sus') ? -.3 : -.185; w.rMuzzle.position.z = H('rifle', 'sus') ? -.8 : -.62; w.aimY = H('pistol', 'dot') ? -this.dotY : null;
    for (const [k, a, b] of [['pistol', 12, 20], ['rifle', 5, 10]]) { const S = w.S[k]; S.mag = H(k, 'mag') ? b : a; if (S.ammo > S.mag) { S.reserve += S.ammo - S.mag; S.ammo = S.mag; } }
  }
  // Oyun içinde lazer ışını
  laser(dt) {
    const g = this.g, w = g.weapon, on = w.mod.pistol.laz && w.gun.visible && w.rel < 0 && !w.want && w.shoveT <= 0 && w.run < .3 && !g.player.dead; if (!on) { this.beam.visible = this.spot.visible = false; return; } const c = g.camera, d = V(0, 0, -1).applyQuaternion(c.quaternion);
    if (!(this.lt = ((this.lt || 0) + 1) % 2) || this.ld === undefined) { const r = this.ray ??= new THREE.Raycaster(); r.firstHitOnly = true; r.far = 60; r.set(c.position, d); let l = r.intersectObjects(g.world.solids, false)[0]?.distance ?? 60; for (const z of g.zombies) { const h = z.alive && z.raycast(c.position, d, l); if (h) l = h.t; } this.ld = l; }
    const a = this.P.pistol.laz.localToWorld(V(0, 0, -.03)), b = c.position.clone().addScaledVector(d, Math.max(.4, this.ld - .02)), L = a.distanceTo(b); this.beam.position.copy(a); this.beam.lookAt(b); this.beam.scale.set(1, 1, L); this.spot.position.copy(b); this.spot.quaternion.copy(c.quaternion); this.spot.scale.setScalar(clamp(this.ld * .16, .5, 4) * rand(.92, 1.08)); this.beam.visible = true; this.spot.visible = this.ld < 59;
  }
  // ---------- ekran ----------
  show() { const g = this.g, w = g.weapon; this.tab = w.kind; this.t = 0; g.mode('ozel'); this.veil.visible = true; this.beam.visible = this.spot.visible = false; $('#oz').classList.add('on'); if (document.pointerLockElement) document.exitPointerLock(); this.draw(); this.pose(1); }
  hide() { const w = this.g.weapon; this.veil.visible = false; $('#oz').classList.remove('on'); this.apply(); w.ads = 0; w.set(w.has[w.kind] ? w.kind : 'pistol'); this.g.camera.fov = 68; this.g.camera.updateProjectionMatrix(); }
  pose(dt) { const w = this.g.weapon, r = this.tab === 'rifle', o = r ? w.rg : w.gun, c = r ? V(0, 0, -.06) : V(0, .015, -.08), y = -1.35 + (this.mx - .5) * 2.6 + Math.sin(this.t * .5) * .16; this.yaw = dt >= 1 ? y : damp(this.yaw, y, 5, dt); w.gun.visible = !r; w.rg.visible = r; w.body.visible = w.flash.visible = false; o.rotation.set(.1, this.yaw, 0, 'XYZ'); o.position.copy(c.applyEuler(o.rotation)).negate().add(r ? V(.33, .02, -1.22) : V(.12, .01, -.44)); const C = this.g.camera; if (C.fov !== 46) { C.fov = 46; C.updateProjectionMatrix(); } }
  update(dt) { this.t += dt; this.pose(dt); }
  click(id) {
    const s = this.s, k = this.tab, S = this.g.sound, key = k + '.' + id, on = s.on[k], cost = PARTS[k].find(p => p[0] === id)[3]; if (!s.own.includes(key)) { if (s.p < cost) { S.click(0, 500, .4); return; } s.p -= cost; s.own.push(key); on.push(id); S.reload('rack', k); } else if (on.includes(id)) { on.splice(on.indexOf(id), 1); S.reload('out', k); } else { on.push(id); S.reload('in', k); } this.save(); this.apply(); this.draw();
  }
  paint(f) { const s = this.s, k = this.tab, key = k + '.' + f; if (f !== 'fab' && !s.own.includes(key)) { if (s.p < FCOST) { this.g.sound.click(0, 500, .4); return; } s.p -= FCOST; s.own.push(key); } s.fin[k] = f; this.g.sound.click(0, 1500, .4); this.save(); this.apply(); this.draw(); }
  draw() {
    const s = this.s, k = this.tab, has = this.g.weapon.has, el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; }; $('#ozP').textContent = `${s.p} parça`; const T = $('#ozT'); T.replaceChildren(...['pistol', 'rifle'].filter(q => has[q]).map(q => { const b = el('button', q === k ? 'a' : '', NAMES[q]); b.onclick = () => { this.tab = q; this.g.sound.click(0, 1200, .3); this.draw(); this.pose(1); }; return b; }));
    $('#ozL').replaceChildren(...PARTS[k].map(([id, ad, ne, f]) => { const own = s.own.includes(k + '.' + id), on = s.on[k].includes(id), r = el('div', 'oz' + (on ? ' on' : '')), x = el('div'); x.append(el('b', '', ad), el('span', '', ne)); const b = el('button', on ? 'a' : '', own ? on ? 'Çıkar' : 'Tak' : `${f} parça`); b.disabled = !own && s.p < f; b.onclick = () => this.click(id); r.append(x, b); return r; }));
    $('#ozF').replaceChildren(...FINISH.map(([id, ad, c]) => { const own = id === 'fab' || s.own.includes(k + '.' + id), b = el('button', s.fin[k] === id ? 'on' : ''), i = el('i'); i.style.background = c; b.append(i, el('span', '', ad), el('small', '', own ? s.fin[k] === id ? 'Seçili' : 'Seç' : `${FCOST} parça`)); b.disabled = !own && s.p < FCOST; b.onclick = () => this.paint(id); return b; }));
  }
}
