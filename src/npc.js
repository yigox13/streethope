import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { rand, clamp, damp, lerp } from './util.js';
import { bones, wpos, aimBone, rotateWorld } from './rig.js';
import { groundY } from './world.js';
import { push } from './zombie.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
// Hikâye kişileri: yürür, koşar, konuşur, oyuncuyu izler ve zombilere ateş eder.
export class NPC {
  constructor(g, name, x, z, yaw = 0, { idle, armed = false, title } = {}) {
    this.g = g; this.police = /Police/.test(name); const T = g.templates[name], f = T.female ? 'f' : 'm'; this.root = new THREE.Group(); this.fbx = clone(T.fbx); this.fbx.scale.setScalar(.01); this.root.add(this.fbx); this.fbx.traverse(o => { if (o.isSkinnedMesh) this.mesh = o; });
    this.mesh.material = T.mats; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.boundingSphere = new THREE.Sphere(V(0, 0, 90), 230); this.b = bones(this.fbx); this.pos = this.root.position; this.pos.set(x, groundY(x, z), z); this.yaw = yaw; this.eye = V(); this.mixer = new THREE.AnimationMixer(this.fbx); this.title = title;
    this.clips = { idle: idle || f + '_idle_neutral_01', walk: f + '_walk_neutral', run: f + '_run_neutral' }; this.acts = {}; this.mode = 'idle'; this.talk = 0; this.look = null; this.aimW = 0; this.cool = 1; this.v = 0; this.stepD = 0; this.play(this.clips.idle, 0); g.scene.add(this.root); g.npcs.push(this); if (armed) this.arm();
  }
  arm() { const s = this.g.assets.models.service_pistol, p = this.gun = new THREE.Group(), i = new THREE.Group(); i.rotation.y = Math.PI / 2; for (const n of ['pistol_a', 'slide_a', 'hammer_a', 'trigger_a', 'magazine_loaded']) i.add(s.getObjectByName('service_pistol_' + n).clone(true)); i.traverse(o => { o.castShadow = true; }); p.add(i); this.g.scene.add(p); }
  play(n, fade = .3, rate = 1) { if (this.cur === n) { this.acts[n].setEffectiveTimeScale(rate); return; } const a = this.acts[n] ??= this.mixer.clipAction(this.g.anims[n]); a.reset().setEffectiveTimeScale(rate).setEffectiveWeight(1).play(); if (this.cur && fade) this.acts[this.cur].crossFadeTo(a, fade, false); else if (this.cur) this.acts[this.cur].stop(); this.cur = n; }
  // Bir noktaya yürür; varınca söz (promise) tamamlanır.
  go(x, z, run = false) { this.mode = 'go'; this.dest = V(x, 0, z); this.fast = run; return new Promise(r => { this.done = r; }); }
  follow() { this.mode = 'follow'; }
  stay(clip) { this.mode = 'idle'; if (clip) this.clips.idle = clip; }
  say(t, env) { this.talk = t; this.env = env; this.tt = 0; }
  face(p) { this.want = Math.atan2(p.x - this.pos.x, p.z - this.pos.z); }
  update(dt) {
    const g = this.g, P = g.player; let sp = 0, d = V(); this.cool -= dt;
    let foe = null; if (this.gun && this.fight !== false) { let bd = 15; for (const z of g.zombies) if (z.alive && z.aware) { const q = z.pos.distanceTo(this.pos); if (q < bd && this.sees(z)) { bd = q; foe = z; } } }
    if (this.mode === 'go') { d.copy(this.dest).sub(this.pos).setY(0); const l = d.length(); if (l < .25) { this.mode = 'idle'; this.done?.(); this.done = null; } else { sp = this.fast ? 1 : .5; d.normalize(); } }
    else if (this.mode === 'follow') { const l = P.pos.distanceTo(this.pos); this.moving = l > (this.moving ? 2.4 : 4.2) && !(foe && l < 9); if (this.moving) { sp = l > 7 ? 1 : .5; const kat = (P.pos.y > 1.2 || this.pos.y > 1.2) && g.world.yol(this.pos, P.pos); if (kat) d.copy(kat).sub(this.pos).setY(0).normalize(); else if (l < 3 || this.pos.y > 1.2 || !g.flow.dir(this.pos, d)) d.copy(P.pos).sub(this.pos).setY(0).normalize(); } if (l > 48) { const f = g.flow; for (let k = Math.min(f.n - 1, 400); k > 0; k--) { const c = f.q[k]; if (f.dist[c] > 9 && f.dist[c] < 15) { const [x, z] = f.at(c), bx = x - P.pos.x, bz = z - P.pos.z; if (bx * Math.sin(P.yaw) + bz * Math.cos(P.yaw) > 3) { this.pos.set(x, groundY(x, z), z); break; } } } } }
    for (const o of g.zombies) if (o.alive && sp) { const x = this.pos.x - o.pos.x, z = this.pos.z - o.pos.z, q = x * x + z * z; if (q < 1.2 && q > .001) { d.x += x / q * .4; d.z += z / q * .4; } }
    const run = sp > .75, clip = g.anims[run ? this.clips.run : this.clips.walk], vmax = clip.userData.speed; this.v = damp(this.v, sp ? vmax * (this.rate || 1) : 0, 6, dt);
    const want = foe ? Math.atan2(foe.pos.x - this.pos.x, foe.pos.z - this.pos.z) : sp ? Math.atan2(d.x, d.z) : this.want ?? this.yaw; let dy = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)); this.yaw += clamp(dy, -1.4, 1.4) * dt * 6;
    if (this.v > .15) { this.pos.x += d.x * this.v * dt; this.pos.z += d.z * this.v * dt; if (this.mode !== 'go') for (const c of g.near(this.pos)) push(this.pos, c, .3); this.play(run ? this.clips.run : this.clips.walk, .25, this.rate || 1); this.stepD += this.v * dt; if (this.stepD > (run ? 1.4 : .75)) { this.stepD = 0; g.sound.step(run, this.pos); } } else this.play(this.clips.idle, .35);
    this.pos.y = this.zemin ?? damp(this.pos.y, groundY(this.pos.x, this.pos.z, this.pos.y), 14, dt); this.root.rotation.y = this.yaw; this.mixer.update(dt); this.root.updateMatrixWorld(true); wpos(this.b.Head, this.eye);
    const B = this.b, r = V(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const at = foe ? foe.chest(V()) : this.aimAt; this.aimW = damp(this.aimW, at ? 1 : 0, 8, dt); if (at) (this.lastAim ??= V()).copy(at);
    if (this.aimW > .02 && this.lastAim) { const sh = wpos(B.R_UpperArm), a = this.lastAim.clone().sub(sh).normalize(); aimBone(B.R_UpperArm, B.R_Forearm, a.clone().addScaledVector(r, .12).setY(a.y - .1).normalize(), this.aimW); aimBone(B.R_Forearm, B.R_Hand, a.clone().addScaledVector(r, .05).setY(a.y + .06).normalize(), this.aimW); const tgt = wpos(B.R_Hand).addScaledVector(a, .02).add(V(0, -.05, 0)), ls = wpos(B.L_UpperArm); const ld = tgt.clone().sub(ls), L = ld.length(), el = ls.clone().add(tgt).multiplyScalar(.5).add(V(0, -.12, 0)).addScaledVector(r, .1); aimBone(B.L_UpperArm, B.L_Forearm, el.sub(ls).normalize(), this.aimW); aimBone(B.L_Forearm, B.L_Hand, tgt.sub(wpos(B.L_Forearm)).normalize(), this.aimW); }
    const lk = this.look || (this.mode !== 'go' && !foe ? P.eye : null); if (lk) { const f = lk.clone().sub(this.eye), y = Math.atan2(f.x, f.z) - this.yaw, a = Math.atan2(Math.sin(y), Math.cos(y)); this.hy = damp(this.hy || 0, Math.abs(a) < 1.9 && f.length() < 12 ? clamp(a, -1, 1) : 0, 4, dt); } else this.hy = damp(this.hy || 0, 0, 4, dt); if (Math.abs(this.hy) > .01) { rotateWorld(B.Neck, V(0, this.hy * .4, 0)); rotateWorld(B.Head, V(0, this.hy * .5, 0)); }
    if (this.talk > 0) { this.talk -= dt; this.tt += dt; const e = this.env, u = this.tt * 25, i = u | 0, j = e ? lerp(+(e[i] || 0), +(e[i + 1] || 0), u - i) / 6 : Math.max(0, Math.sin(this.mixer.time * 17) * .6 + Math.sin(this.mixer.time * 29) * .4); B.MJaw?.rotateZ(-.13 * j); B.MJaw?.updateMatrixWorld(true); }
    if (this.gun) { const h = wpos(B.R_Hand), fd = wpos(B.R_Finger2).sub(h).normalize(), dir = this.aimW > .5 ? this.lastAim.clone().sub(h).normalize() : fd, up = Math.abs(dir.y) > .85 ? V(Math.sin(this.yaw), 0, Math.cos(this.yaw)) : UP, z = dir.clone().negate(), x = up.clone().cross(z).normalize(), y = z.clone().cross(x); this.gun.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); this.gun.position.copy(h).addScaledVector(fd, .075).addScaledVector(y, -.01); this.gun.visible = this.root.visible;
      for (const n of [1, 2, 3, 4]) for (const j of ['', '1']) { const f = B[`R_Finger${n}${j}`]; if (f) rotateWorld(f, r.clone().multiplyScalar(j ? .9 : .7)); }
      if (foe && this.cool < 0 && this.aimW > .85) { this.cool = rand(.95, 1.7); this.shootAt(foe); } }
  }
  sees(z) { const f = this.g.flow, a = f.dist[f.id(z.pos.x, z.pos.z)]; return a < 40; }
  shootAt(z, sure) { const g = this.g, m = this.gun.localToWorld(V(0, .066, -.2)), p = z.chest(V()), head = rand() < .3; if (head) wpos(z.b.Head, p).y += .06; const dir = p.clone().sub(m).normalize(); g.fx.muzzle(m, dir); g.sound.shot(this.title === 'Police_Male_02' || this.police ? 'polis' : 'maya', m); this.flash = .05; g.flashAt?.(m); rotateWorld(this.b.R_Forearm, V(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).multiplyScalar(-.25)); if (z.alive && (sure || rand() < .8)) z.hit({ part: head ? 'head' : 'torso', bone: head ? 'Head' : 'Spine2', k: .9 }, dir, p); }
  dispose() { this.g.scene.remove(this.root); if (this.gun) this.g.scene.remove(this.gun); this.mixer.stopAllAction(); this.mesh.skeleton.dispose(); const i = this.g.npcs.indexOf(this); if (i >= 0) this.g.npcs.splice(i, 1); }
}
