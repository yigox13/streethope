import * as THREE from 'three';
import { rand, canvasTex, clamp } from './util.js';
import { groundY } from './world.js';
const N = 1500, DOWN = new THREE.Vector3(0, -1, 0);
export class FX {
  constructor(scene, solids, sound) {
    this.scene = scene; this.solids = solids; this.sound = sound; this.ray = new THREE.Raycaster(); this.ray.firstHitOnly = true;
    // Parçacıklar: önceden çarpılmış alfa sayesinde duman ve kıvılcım tek çizimde.
    this.p = Array.from({ length: N }, () => ({ life: 0 })); this.i = 0;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.aP = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.aC = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.aV = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); for (const a of [this.aP, this.aC, this.aV]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aP', this.aP); g.setAttribute('aC', this.aC); g.setAttribute('aV', this.aV); g.instanceCount = 0;
    this.pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 aP,aC,aV;varying vec4 vC;varying vec2 vU;varying float vK;void main(){vC=aC;vU=position.xy;vK=aV.w;vec4 m=viewMatrix*vec4(aP.xyz,1.);vec3 v=(viewMatrix*vec4(aV.xyz,0.)).xyz;float st=length(v.xy);vec2 d=st>.001?v.xy/st:vec2(1.,0.);float L=vK>.5?min(st*.035,.5):0.;vec2 q=d*position.x*(aP.w+L)+vec2(-d.y,d.x)*position.y*aP.w;m.xy+=q;gl_Position=projectionMatrix*m;}`,
      fragmentShader: `varying vec4 vC;varying vec2 vU;varying float vK;float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){float r=length(vU);float a=smoothstep(1.,vK>.5?.2:0.,r);if(vK<.5)a*=.35+.9*n(vU*2.2+vC.a*7.);if(vK>1.5||vK<-.5){gl_FragColor=vec4(vC.rgb*a*vC.a,0.);}else gl_FragColor=vec4(vC.rgb*a*vC.a,a*vC.a);}` });
    this.pg = g; const pm = new THREE.Mesh(g, this.pm); pm.frustumCulled = false; pm.renderOrder = 5; scene.add(pm);
    // İzler
    const holeT = canvasTex(64, 64, (c, w) => { const gr = c.createRadialGradient(32, 32, 0, 32, 32, 30); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(.25, 'rgba(8,8,8,1)'); gr.addColorStop(.34, 'rgba(120,115,108,.85)'); gr.addColorStop(.6, 'rgba(90,85,80,.35)'); gr.addColorStop(1, 'rgba(90,85,80,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, w); });
    const splat = s => canvasTex(256, 256, (c, w) => { for (let i = 0; i < 120; i++) { const a = rand(6.28), d = rand() ** 1.7 * w * .46, r = (1 - d / w * 2) * 26 * rand() + 1.5; c.fillStyle = `rgba(${rand(70, 105) | 0},${rand(4, 9) | 0},${rand(3, 8) | 0},.92)`; c.beginPath(); c.ellipse(w / 2 + Math.cos(a) * d * (s ? .55 : 1), w / 2 + Math.sin(a) * d, r * (s ? .6 : 1), r, 0, 0, 7); c.fill(); if (s && rand() < .3) c.fillRect(w / 2 + Math.cos(a) * d * .55, w / 2 + Math.sin(a) * d, 2.5, rand(70)); } });
    const poolT = canvasTex(256, 256, (c, w) => { c.fillStyle = 'rgba(62,4,4,.96)'; c.beginPath(); for (let i = 0; i <= 60; i++) { const a = i / 60 * 6.283, r = w * (.36 + .05 * Math.sin(a * 3 + 1) + .035 * Math.sin(a * 5) + .02 * Math.sin(a * 11)); c.lineTo(w / 2 + Math.cos(a) * r, w / 2 + Math.sin(a) * r); } c.fill(); });
    const mk = (map, n, rough) => { const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshPhysicalMaterial({ map, transparent: true, depthWrite: false, roughness: rough, specularIntensity: .22, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), n); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.userData = { n, k: 0 }; scene.add(m); return m; };
    this.holes = mk(holeT, 120, .9); this.sp = [mk(splat(0), 90, .3), mk(splat(1), 70, .3)]; this.pools = mk(poolT, 24, .12); this.poolList = [];
    // Kovanlar
    this.shells = Array.from({ length: 16 }, () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(.0048, .005, .019, 10), new THREE.MeshStandardMaterial({ color: 0xc79a45, metalness: .95, roughness: .28 })); m.visible = false; m.castShadow = true; m.userData = { v: new THREE.Vector3(), w: new THREE.Vector3(), t: 0 }; scene.add(m); return m; }); this.si = 0;
    this.drops = [];
  }
  emit(pos, vel, o) { const p = this.p[this.i = (this.i + 1) % N]; p.x = pos.x; p.y = pos.y; p.z = pos.z; p.vx = vel.x; p.vy = vel.y; p.vz = vel.z; Object.assign(p, { grav: 0, drag: 0, s0: .05, s1: .05, r: 1, g: 1, b: 1, a: 1, kind: 0, blood: 0, add: 0 }, o); p.max = p.life; return p; }
  decal(m, pos, nrm, s, rot = rand(6.28)) { const d = m.userData, i = d.k; d.k = (d.k + 1) % d.n; m.count = Math.max(m.count, i + 1); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), nrm).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rot)); m.setMatrixAt(i, new THREE.Matrix4().compose(pos.clone().addScaledVector(nrm, .008 + rand(.004)), q, new THREE.Vector3(s, s, s))); m.instanceMatrix.needsUpdate = true; return i; }
  impact(hit, dir) {
    const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld); if (n.dot(dir) > 0) n.negate(); const k = hit.object.material.userData.surface, metal = k === 'metal', p = hit.point; this.decal(this.holes, p, n, metal ? .055 : rand(.08, .12)); this.sound.impact(p, metal);
    const v = new THREE.Vector3(), refl = dir.clone().reflect(n);
    for (let i = 0; i < (metal ? 16 : 5); i++) { v.copy(refl).multiplyScalar(rand(2, 8)).add(new THREE.Vector3(rand(-3, 3), rand(-1, 4), rand(-3, 3))); this.emit(p, v, { life: rand(.1, .4), grav: 12, s0: .006, s1: .002, r: 14, g: 7, b: 2, kind: 2 }); }
    for (let i = 0; i < (metal ? 3 : 9); i++) { v.copy(n).multiplyScalar(rand(.4, 2.4)).add(new THREE.Vector3(rand(-.5, .5), rand(-.2, .8), rand(-.5, .5))); this.emit(p, v, { life: rand(.5, 1.3), drag: 3.5, grav: -.15, s0: .04, s1: rand(.2, .45), r: .42, g: .38, b: .33, a: metal ? .2 : .42 }); }
    if (!metal) for (let i = 0; i < 9; i++) { v.copy(n).multiplyScalar(rand(1, 4)).add(new THREE.Vector3(rand(-1.5, 1.5), rand(0, 2.5), rand(-1.5, 1.5))); this.emit(p, v, { life: rand(.4, .9), grav: 11, s0: rand(.005, .014), s1: .006, r: .22, g: .2, b: .18, kind: 1 }); }
  }
  blood(p, dir, power = 1) {
    const v = new THREE.Vector3();
    for (let i = 0; i < 9 * power; i++) { v.copy(dir).multiplyScalar(rand(-1.1, 2.6) * power).add(new THREE.Vector3(rand(-.7, .7), rand(-.2, 1), rand(-.7, .7))); this.emit(p, v, { life: rand(.22, .55), drag: 5, grav: 1.5, s0: .035, s1: rand(.12, .28) * Math.sqrt(power), r: .2, g: .012, b: .01, a: .6 }); }
    for (let i = 0; i < 22 * power; i++) { v.copy(dir).multiplyScalar(rand(-1.6, 6)).add(new THREE.Vector3(rand(-1.7, 1.7), rand(-.6, 2.8), rand(-1.7, 1.7))); this.emit(p, v, { life: 1.3, grav: 9.8, s0: rand(.004, .013), s1: .004, r: .17, g: .008, b: .008, kind: 1, blood: rand() < .4 ? 1 : 0 }); }
    this.ray.set(p, dir); this.ray.far = 3.2; const h = this.ray.intersectObjects(this.solids, false)[0]; if (h) { const n = h.face.normal.clone(); if (n.dot(dir) > 0) n.negate(); this.decal(this.sp[1], h.point, n, rand(.6, 1.1) * power, Math.abs(n.y) > .5 ? rand(6) : 0); }
    const g = p.clone().addScaledVector(dir, rand(.5, 1.5)); { g.y = groundY(g.x, g.z, p.y - 1); this.decal(this.sp[0], g, new THREE.Vector3(0, 1, 0), rand(.4, .95) * power); }
  }
  pool(p) { const q = new THREE.Vector3(p.x, groundY(p.x, p.z, p.y), p.z), i = this.decal(this.pools, q, new THREE.Vector3(0, 1, 0), .01); this.poolList = this.poolList.filter(o => o.i !== i); this.poolList.push({ i, q, t: 0, s: rand(1.1, 1.7), r: rand(6) }); }
  // Sürekli ateş ve duman; k: büyüklük. Uzaktayken üretilmez.
  fire(p, k, dt, cam) { if (cam && p.distanceToSquared(cam) > 6400) return; const v = new THREE.Vector3(), q = new THREE.Vector3(); let n = dt * 26 * k; while (n > 0) { if (Math.random() < n) { q.set(p.x + rand(-.4, .4) * k, p.y + rand(-.1, .2), p.z + rand(-.4, .4) * k); v.set(rand(-.2, .2), rand(1, 2.1) * Math.sqrt(k), rand(-.2, .2)); this.emit(q, v, { life: rand(.35, .8), s0: rand(.16, .3) * k, s1: .04, r: 5.5, g: 1.9, b: .35, a: .5, kind: 0, add: 1 }); if (Math.random() < .28) this.emit(q, v.multiplyScalar(1.15), { life: rand(2.5, 4.5), drag: .25, grav: -.12, s0: .3 * k, s1: rand(1.4, 2.6) * k, r: .06, g: .055, b: .05, a: .2 }); if (Math.random() < .12) this.emit(q, v.set(rand(-.8, .8), rand(1.5, 3.4), rand(-.8, .8)), { life: rand(.7, 1.6), grav: -.4, s0: .012, s1: .006, r: 12, g: 4.5, b: 1, kind: 2 }); } n--; } }
  muzzle(p, dir) { const v = new THREE.Vector3(); for (let i = 0; i < 5; i++) { v.copy(dir).multiplyScalar(rand(.6, 3)).add(new THREE.Vector3(rand(-.25, .25), rand(0, .5), rand(-.25, .25))); this.emit(p, v, { life: rand(.35, .9), drag: 4, grav: -.5, s0: .02, s1: rand(.12, .26), r: .5, g: .47, b: .43, a: .16 }); } for (let i = 0; i < 7; i++) { v.copy(dir).multiplyScalar(rand(5, 14)).add(new THREE.Vector3(rand(-2, 2), rand(-2, 2), rand(-2, 2))); this.emit(p, v, { life: rand(.03, .1), s0: .004, s1: .002, r: 18, g: 9, b: 3, kind: 2 }); } }
  shell(p, v) { const s = this.shells[this.si = (this.si + 1) % this.shells.length]; s.visible = true; s.position.copy(p); s.userData.v.copy(v); s.userData.w.set(rand(-25, 25), rand(-25, 25), rand(-25, 25)); s.userData.t = 9; s.userData.n = 0; }
  update(dt) {
    let k = 0; const P = this.aP.array, C = this.aC.array, V = this.aV.array;
    for (const p of this.p) { if (p.life <= 0) continue; p.life -= dt; if (p.life <= 0) continue; const d = Math.exp(-p.drag * dt); p.vx *= d; p.vz *= d; p.vy = p.vy * d - p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.kind && p.grav > 5) { const gy = groundY(p.x, p.z, p.y); if (p.y < gy + .01) { if (p.blood) this.decal(this.sp[0], new THREE.Vector3(p.x, gy, p.z), new THREE.Vector3(0, 1, 0), rand(.06, .22)); if (p.kind === 2) { p.y = gy + .01; p.vy *= -.4; } else { p.life = 0; continue; } } }
      const t = 1 - p.life / p.max, i = k++ * 4; P[i] = p.x; P[i + 1] = p.y; P[i + 2] = p.z; P[i + 3] = p.s0 + (p.s1 - p.s0) * Math.sqrt(t); C[i] = p.r; C[i + 1] = p.g; C[i + 2] = p.b; C[i + 3] = p.a * (p.kind ? 1 : (1 - t) * Math.min(1, t * 12 + .3)); V[i] = p.vx; V[i + 1] = p.vy; V[i + 2] = p.vz; V[i + 3] = p.add ? -1 : p.kind; }
    this.pg.instanceCount = k; this.aP.needsUpdate = this.aC.needsUpdate = this.aV.needsUpdate = true;
    for (const s of this.shells) { const u = s.userData; if (u.t <= 0) continue; u.t -= dt; if (u.t <= 0) { s.visible = false; continue; } if (u.n > 4) continue; u.v.y -= 9.8 * dt; s.position.addScaledVector(u.v, dt); s.rotation.x += u.w.x * dt; s.rotation.y += u.w.y * dt; s.rotation.z += u.w.z * dt; const gy = groundY(s.position.x, s.position.z) + .006; if (s.position.y < gy) { s.position.y = gy; u.v.y = Math.abs(u.v.y) * .4; u.v.x *= .6; u.v.z *= .6; u.w.multiplyScalar(.5); if (u.n++ < 3) this.sound.shell(s.position); if (u.n > 4) s.rotation.set(Math.PI / 2, 0, rand(6)); } }
    for (const o of this.poolList) { if (o.t > 1) continue; o.t += dt / 9; const s = o.s * (1 - (1 - clamp(o.t, 0, 1)) ** 3) + .02; this.pools.setMatrixAt(o.i, new THREE.Matrix4().compose(new THREE.Vector3(o.q.x, o.q.y + .012, o.q.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, o.r)), new THREE.Vector3(s, s, s))); this.pools.instanceMatrix.needsUpdate = true; }
  }
}
