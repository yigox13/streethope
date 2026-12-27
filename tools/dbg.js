// Hata ayıklama: silahı birkaç açıdan yan yana çizer (yalnızca geliştirme).
export function install() {
  const g = window.__game, T = g.THREE;
  window.clr = () => { g.manual = true; g.zombies.forEach(z => z.dispose()); g.zombies.length = 0; g.toSpawn = 0; };
  window.views = (aim, list, opt = {}) => {
    const w = g.weapon, p = g.player; p.aim = aim; p.vel.set(0, 0, 0); p.pitch = 0; p.running = !!opt.run; if (!opt.keep) for (let i = 0; i < 60; i++) w.update(1 / 60, p); g.camera.updateMatrixWorld(true);
    const R = g.renderer, vis = g.scene.children.map(c => c.visible); g.scene.children.forEach(c => { if (c !== g.camera && !c.isLight) c.visible = false; }); const bg = g.scene.background; g.scene.background = new T.Color(.35, .4, .45); const amb = new T.HemisphereLight(0xffffff, 0x888888, 2); g.scene.add(amb);
    const cv = document.createElement('canvas'), n = list.length, cols = Math.min(n, opt.cols || 3); cv.width = 1800; const cw = 1800 / cols, ch = cw * .75; cv.height = ch * Math.ceil(n / cols); const c2 = cv.getContext('2d'); R.setRenderTarget(null); const gw = w.gun.getWorldPosition(new T.Vector3());
    list.forEach((v, i) => { let cam; if (v === 'fp') cam = g.camera; else { cam = new T.PerspectiveCamera(v[3] || 30, 4 / 3, .01, 50); const o = new T.Vector3(v[0], v[1], v[2]).applyQuaternion(g.camera.quaternion), c = new T.Vector3(0, 0, .03).applyQuaternion(g.camera.quaternion).add(gw); cam.position.copy(c).add(o); cam.lookAt(c); } R.render(g.scene, cam); c2.drawImage(R.domElement, (i % cols) * cw, Math.floor(i / cols) * ch, cw, ch); });
    g.scene.remove(amb); g.scene.background = bg; g.scene.children.forEach((c, i) => { if (vis[i] !== undefined) c.visible = vis[i]; }); window.pic(cv);
  };
  window.pic = cv => { let im = document.getElementById('dbg'); if (!im) { im = document.createElement('img'); im.id = 'dbg'; im.style.cssText = 'position:fixed;left:0;top:0;width:100%;z-index:99;background:#000'; document.body.append(im); } im.style.display = 'block'; im.src = cv.toDataURL('image/jpeg', .9); };
  window.hide = () => { const i = document.getElementById('dbg'); if (i) i.style.display = 'none'; };
  // Tek kareyi elle ilerletir ve çizer.
  window.step = (s, dt = 1 / 60) => { for (let t = 0; t < s; t += dt) g.tick(dt); g.post.render(g.scene, dt); };
  window.film = (times, cols = 3, pre) => { const cv = document.createElement('canvas'), R = g.renderer; cv.width = 1800; const cw = 1800 / cols, ch = cw * R.domElement.height / R.domElement.width; cv.height = ch * Math.ceil(times.length / cols); const c = cv.getContext('2d'); let t = 0; times.forEach((x, i) => { for (; t < x; t += 1 / 60) { pre?.(t); g.tick(1 / 60); } g.post.render(g.scene, 1 / 60); c.drawImage(R.domElement, (i % cols) * cw, Math.floor(i / cols) * ch, cw, ch); }); window.pic(cv); };
}
// Botla hızlandırılmış oyun testi: çizmeden kare kare ilerletir.
export function botRun(maxSec, wallMs = 20000, shoot = true) {
  const g = window.__game, p = g.player, T = g.THREE, h = new T.Vector3(), d = new T.Vector3(); let next = 0, tt = 0, stuck = 0, nan = 0, max = 0, sum = 0, n = 0, wave = g.wave, minHp = 100; const ev = [], t0 = performance.now(), seen = new Map();
  while (g.state === 'play' && tt < maxSec && performance.now() - t0 < wallMs) {
    const dt = 1 / 60; tt += dt; const al = g.zombies.filter(z => z.alive).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos)), z = al[0], D = z ? z.pos.distanceTo(p.pos) : 99, K = g.keys; K.KeyW = K.KeyS = K.KeyA = K.KeyD = false;
    if (shoot) { p.aim = D < 18; const pk = g.pickups[0]; if (z && D < 18) { h.setFromMatrixPosition(z.b.Head.matrixWorld); h.y += .08; d.copy(h).sub(g.camera.position).normalize(); let dy = Math.atan2(-d.x, -d.z) - p.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); p.yaw += dy * .18; p.pitch += (Math.asin(d.y) - p.pitch) * .18; if (tt > next && Math.abs(dy) < .03) { next = tt + .45; g.weapon.fire(0); if (!g.weapon.ammo) g.weapon.reload(); } K.KeyS = D < 3.2; K[Math.sin(tt * .7) > 0 ? 'KeyA' : 'KeyD'] = D < 5; } else if (pk) { p.yaw = Math.atan2(-(pk.o.position.x - p.pos.x), -(pk.o.position.z - p.pos.z)); K.KeyW = true; } }
    const a = performance.now(); g.tick(dt); const e = performance.now() - a; max = Math.max(max, e); sum += e; n++; minHp = Math.min(minHp, p.hp);
    if (g.wave !== wave) { ev.push([Math.round(tt), 'dalga ' + g.wave, 'öldürme ' + g.kills, 'can ' + Math.round(p.hp), 'mermi ' + (g.weapon.ammo + g.weapon.reserve)]); wave = g.wave; }
    for (const q of g.zombies) if (!isFinite(q.pos.x) || q.rag && !isFinite(q.rag.p[0].y)) nan++;
  }
  for (const k in g.keys) g.keys[k] = false; p.aim = false; return { state: g.state, sec: Math.round(tt), ev, kills: g.kills, wave: g.wave, minHp: Math.round(minHp), hp: Math.round(p.hp), pos: p.pos.toArray().map(v => +v.toFixed(1)), ammo: [g.weapon.ammo, g.weapon.reserve], nan, tickAvg: +(sum / n).toFixed(2), tickMax: +max.toFixed(1), left: g.zombies.filter(z => z.alive).map(z => z.pos.toArray().map(v => +v.toFixed(1))) };
}
// Kare maliyeti: GPU'nun bitmesini bekleyerek ölçer (sekme arkadayken de geçerli).
export function bench(sizes = [[1024, 576], [1633, 919], [1920, 1080], [2048, 1152]], zombies = 10) {
  const g = window.__game, gl = g.renderer.getContext(), px = new Uint8Array(4), out = {}; window.clr(); g.reset(); window.clr(); for (let i = 0; i < zombies; i++) g.spawn(-4 + i * .9, 34 - (i % 3) * 2);
  const cost = n => { const a = []; for (let i = 0; i < n; i++) { g.player.hp = 100; const t = performance.now(); g.tick(1 / 60); g.post.render(g.scene, 1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); a.push(performance.now() - t); } a.sort((x, y) => x - y); return [+a[n >> 1].toFixed(1), +a[Math.floor(n * .95)].toFixed(1)]; };
  for (const [w, h] of sizes) { g.renderer.setSize(w, h, false); g.post.setSize(w, h); g.camera.aspect = w / h; g.camera.updateProjectionMatrix(); cost(6); out[w + 'x' + h] = cost(40); }
  g.renderer.info.autoReset = false; g.renderer.info.reset(); g.post.render(g.scene, 1 / 60); out.calls = g.renderer.info.render.calls; out.tris = g.renderer.info.render.triangles; g.renderer.info.autoReset = true; return out;
}
