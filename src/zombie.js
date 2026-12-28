import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { rand, pick, clamp, damp, lerp, smooth, Spring } from './util.js';
import { bones, wpos, aimBone, rotateWorld, setWorldQuat } from './rig.js';
import { groundY } from './world.js';
const UP = new THREE.Vector3(0, 1, 0), V = () => new THREE.Vector3();

// ---------- görünüm ----------
// Hareketli kişiler alfa kanalıyla işaretlenir: zamansal biriktirme onlarda kısa tutulur, bulanık iz kalmaz.
const TAG = '#include <opaque_fragment>\ngl_FragColor.a=0.;';
// Deri: gözenekler ince kabartmayla, ışığın deri altında yayılması güneş sınırında kırmızımsı geçişle verilir.
// Gürültü 3B dokudan okunur: R düz, G üç katmanlı. Her pikselde yeniden hesaplamaktan kat kat ucuz, kalabalık yüzünü doldurunca fark eder.
const NT = (() => {
  const N = 64, L = 16, H = new Float32Array(N ** 3).map(() => Math.random()), D = new Uint8Array(N ** 3 * 2), at = (x, y, z, p) => H[(x % p) + (y % p) * N + (z % p) * N * N], sm = t => t * t * (3 - 2 * t);
  const n = (x, y, z, p) => { const X = x | 0, Y = y | 0, Z = z | 0, u = sm(x - X), v = sm(y - Y), w = sm(z - Z), l = (a, b, t) => a + (b - a) * t; return l(l(l(at(X, Y, Z, p), at(X + 1, Y, Z, p), u), l(at(X, Y + 1, Z, p), at(X + 1, Y + 1, Z, p), u), v), l(l(at(X, Y, Z + 1, p), at(X + 1, Y, Z + 1, p), u), l(at(X, Y + 1, Z + 1, p), at(X + 1, Y + 1, Z + 1, p), u), v), w); };
  for (let z = 0, i = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { const k = L / N, a = x * k, b = y * k, c = z * k, m = n(a, b, c, L); D[i * 2] = m * 255; D[i * 2 + 1] = (m * .55 + n(a * 2, b * 2, c * 2, L * 2) * .28 + H[i] * .17) * 255; }
  const t = new THREE.Data3DTexture(D, N, N, N); t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return { value: t };
})();
const NOISE = 'uniform highp sampler3D uN;float zn(vec3 x){return texture(uN,x*.0625).r;}float zf(vec3 x){return texture(uN,x*.0625).g;}\n';
const PORE = '#include <normal_fragment_maps>\n{vec3 sq=vB*7.;float fw=length(fwidth(sq));if(fw<1.2){float hh=zn(sq)*.6+zn(sq*2.3)*.4;vec2 dh=vec2(dFdx(hh),dFdy(hh))*(1.-smoothstep(.35,1.2,fw))*sSkin;vec3 X=dFdx(vViewPosition),Y=dFdy(vViewPosition),R1=cross(Y,normal),R2=cross(normal,X);float dt=dot(X,R1);normal=normalize(abs(dt)*normal-sign(dt)*(dh.x*R1+dh.y*R2)*.00055);}}';
const SSS = '#include <lights_fragment_end>\n#if NUM_DIR_LIGHTS>0\n{float nl=dot(normal,directionalLights[0].direction);reflectedLight.directDiffuse+=diffuseColor.rgb*directionalLights[0].color*vec3(.085,.022,.012)*sSkin*smoothstep(-.4,.1,nl)*(1.-smoothstep(.1,.6,nl));reflectedLight.indirectDiffuse*=mix(vec3(1.),vec3(1.08,.98,.94),sSkin);}\n#endif';
export function makeTemplates(A, CHARS) {
  const out = {}, late = []; let lip;
  for (const n of Object.keys(CHARS)) {
    const { fbx, mesh, kinds, img } = A.chars[n], sk = mesh.skeleton, inv = mesh.bindMatrix.clone().invert();
    const bp = nm => { const i = sk.bones.findIndex(b => b.name === 'Bip01_' + nm); return i < 0 ? null : V().setFromMatrixPosition(inv.clone().multiply(sk.boneInverses[i].clone().invert())); };
    const mats = kinds.map(k => { const m = new THREE.MeshStandardMaterial({ map: img[k].map, normalMap: img[k].normalMap ?? null, roughnessMap: img[k].roughnessMap ?? null, roughness: img[k].roughnessMap ? 1 : k === 'head' ? .62 : .88, metalness: 0 }); const hd = k === 'head'; m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', TAG); if (hd) { s.uniforms.uN = NT; s.vertexShader = 'varying vec3 vB;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;'); s.fragmentShader = 'varying vec3 vB;float sSkin;' + NOISE + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nsSkin=smoothstep(.03,.14,dot(diffuseColor.rgb,vec3(.3,.59,.11)));').replace('#include <normal_fragment_maps>', PORE).replace('#include <lights_fragment_end>', SSS); } }; m.customProgramCacheKey = () => hd ? 'kisi_yuz' : 'kisi'; if (k === 'opacity') { m.alphaTest = .45; m.side = THREE.DoubleSide; m.alphaToCoverage = true; if (n === 'Male_Adult_08') m.visible = false; /* saç kartları ters ışık alıyor, altındaki saç dokusu yeterli */ } return m; });
    out[n] = { fbx, mesh, kinds, mats, eyes: [bp('LEye'), bp('REye')], mouth: bp('MBottomLip'), female: /Female/.test(n) }; const O = out[n]; if (O.mouth) lip ??= O.mouth.clone().multiplyScalar(2).sub(O.eyes[0]).sub(O.eyes[1]).multiplyScalar(.5);
    else late.push(O);
    { // gölge vekili: en sade hal, saç kartları hariç, tek çizim
      const l = mesh.geometry.userData.lod[1], q = new THREE.BufferGeometry(), idx = []; for (const a of ['position', 'skinIndex', 'skinWeight']) q.setAttribute(a, l.attributes[a]); for (const r of l.groups) if (kinds[r.materialIndex] !== 'opacity') for (let i = r.start; i < r.start + r.count; i++) idx.push(l.index.array[i]); q.setIndex(idx); O.sh = q; }
  }
  for (const O of late) O.mouth = O.eyes[0].clone().add(O.eyes[1]).multiplyScalar(.5).add(lip); return out; // kaskı ağzını kapatan modelde dudak kemiği yok
}
function zombieMat(base, kind, T, seed, wounds) {
  const m = base.clone(); m.customProgramCacheKey = () => 'z_' + kind;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uN: NT, uE1: { value: T.eyes[0] }, uE2: { value: T.eyes[1] }, uM: { value: T.mouth }, uS: { value: seed }, uW: { value: wounds } });
    s.vertexShader = 'varying vec3 vB;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position;');
    s.fragmentShader = `varying vec3 vB;uniform vec3 uE1,uE2,uM;uniform float uS;uniform vec4 uW[8];float zBlood,sSkin,zEye;
${NOISE}` + s.fragmentShader.replace('#include <opaque_fragment>', TAG)
      .replace('#include <map_fragment>', `#include <map_fragment>
      vec3 zc=diffuseColor.rgb;float zl=dot(zc,vec3(.3,.59,.11));float zN=zf(vB*.16+uS*7.),zF=zf(vB*.9+uS*3.);
      float zSkin=${kind === 'head' ? 'smoothstep(.02,.12,zl)' : kind === 'body' ? 'smoothstep(.02,.1,zc.r-zc.b)*smoothstep(.05,.2,zl)*.6' : '0.'};
      vec3 zp=mix(vec3(.70,.69,.56),vec3(.56,.47,.48),smoothstep(.4,.7,zN))*zl*.98;zp*=.66+.55*zF;zc=mix(zc,zp,zSkin*.8);sSkin=zSkin;zEye=0.;
      zc*=mix(1.,.42+.75*zN,${kind === 'head' ? '.55' : '.8'});zc=mix(zc,vec3(.09,.075,.055),smoothstep(.5,.78,zf(vB*.06+uS))*${kind === 'head' ? '.35' : '.6'});
      ${kind === 'head' ? `float e=min(distance(vB,uE1),distance(vB,uE2));zc*=mix(vec3(.20,.13,.13),vec3(1.),smoothstep(1.2,4.6,e+zF*1.6));
      float eu=length(vMapUv-vec2(.2637,.0684));zEye=smoothstep(.052,.044,eu);{float ir=smoothstep(.0175,.0145,eu);vec3 ey=mix(vec3(.50,.46,.34),vec3(.30,.04,.025),clamp(smoothstep(.40,.62,zf(vB*2.4+uS))*.8+smoothstep(.02,.04,eu)*.5,0.,1.));zc=mix(zc,mix(ey,vec3(.44,.47,.44)*(eu<.006?.45:1.),ir),zEye*.94);}
      float rw=zf(vB*vec3(.2,.2,.24)+uS*13.)+(zF-.5)*.16+(zn(vB*3.1)-.5)*.05,far=smoothstep(2.2,3.6,e)*zSkin;zc=mix(zc,zc*vec3(.62,.36,.34),smoothstep(.55,.67,rw)*far*.8);float rot=smoothstep(.66,.70,rw)*far;zc=mix(zc,mix(vec3(.13,.018,.013),vec3(.022,.006,.005),smoothstep(.68,.78,rw))*(.55+.9*zn(vB*3.4)),rot*.94);
      float veins=smoothstep(.035,.0,abs(zn(vB*.75+uS)-.5));zc=mix(zc,vec3(.10,.07,.11),veins*.26*zSkin);` : ''}
      zBlood=0.;vec3 md=vB-uM;float mm=length(md*vec3(.62,.8,md.z<0.?.34:1.25));zBlood=smoothstep(6.6,2.6,mm+zF*4.5);
      ${kind === 'body' ? 'zBlood=max(zBlood,smoothstep(.56,.68,zf(vB*vec3(.09,.09,.045)+uS*5.))*smoothstep(60.,125.,vB.z)*.95);zBlood=max(zBlood,smoothstep(.62,.72,zf(vB*.13+uS*11.))*.8);' : ''}
      float zd=0.;for(int i=0;i<8;i++){if(uW[i].w<=0.)continue;vec3 d=vB-uW[i].xyz;float drip=d.z<0.?.42:1.;float r=length(d*vec3(1.,1.,drip))+(zF-.5)*2.6;zBlood=max(zBlood,smoothstep(uW[i].w,uW[i].w*.45,r));zd=max(zd,smoothstep(1.15,.55,length(d)+(zF-.5)*.6));}
      zc=mix(zc,mix(vec3(.105,.008,.006),vec3(.035,.004,.003),zF),zBlood*.93);zc=mix(zc,vec3(.008,.001,.001),zd);diffuseColor.rgb=zc;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(mix(roughnessFactor,.12,zEye),.27,zBlood*.85);');
    if (kind === 'head') s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', PORE).replace('#include <lights_fragment_end>', SSS);
  };
  return m;
}

// ---------- isabet bölgeleri ----------
const HIT = [['Head', null, .118, 'head'], ['Neck', 'Head', .075, 'neck'], ['Spine1', 'Neck', .175, 'torso'], ['Pelvis', 'Spine1', .17, 'torso'], ...['L', 'R'].flatMap(s => [[s + '_UpperArm', s + '_Forearm', .062, 'arm'], [s + '_Forearm', s + '_Hand', .052, 'arm'], [s + '_Thigh', s + '_Calf', .092, 'leg'], [s + '_Calf', s + '_Foot', .068, 'leg']])];
function rayCapsule(o, d, p, q, r) {
  const u = q.clone().sub(p), w = o.clone().sub(p), b = d.dot(u), c = u.dot(u), dd = d.dot(w), e = u.dot(w), D = c - b * b; let t = D > 1e-7 ? clamp((e - b * dd) / D, 0, 1) : 0; const s = Math.max(0, b * t - dd); t = clamp((e + s * b) / Math.max(c, 1e-7), 0, 1);
  const s2 = Math.max(0, d.dot(p.clone().addScaledVector(u, t).sub(o))), pr = o.clone().addScaledVector(d, s2), dist = pr.distanceTo(p.clone().addScaledVector(u, t)); return dist < r ? s2 - Math.sqrt(r * r - dist * dist) : -1;
}

// ---------- bez bebek ----------
const RP = ['Pelvis', 'Spine1', 'Neck', 'Head', 'Top', 'L_UpperArm', 'L_Forearm', 'L_Hand', 'R_UpperArm', 'R_Forearm', 'R_Hand', 'L_Thigh', 'L_Calf', 'L_Foot', 'L_Toe0', 'R_Thigh', 'R_Calf', 'R_Foot', 'R_Toe0'], RI = Object.fromEntries(RP.map((n, i) => [n, i]));
const RR = [.12, .13, .08, .1, .07, .07, .05, .035, .07, .05, .035, .1, .06, .045, .03, .1, .06, .045, .03];
const STICK = (() => { const s = [], all = (l, k) => { for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) s.push([l[i], l[j], k]); }; all(['Spine1', 'Neck', 'L_UpperArm', 'R_UpperArm'], 1); all(['Pelvis', 'L_Thigh', 'R_Thigh', 'Spine1'], 1); all(['Neck', 'Head', 'Top'], 1); for (const [x, y] of [['L_UpperArm', 'L_Thigh'], ['R_UpperArm', 'R_Thigh'], ['L_UpperArm', 'R_Thigh'], ['R_UpperArm', 'L_Thigh'], ['Neck', 'Pelvis']]) s.push([x, y, .12]); for (const x of ['L', 'R']) { s.push(['Head', x + '_UpperArm', .25], ['Top', x + '_UpperArm', .06]); for (const [p, q] of [['UpperArm', 'Forearm'], ['Forearm', 'Hand'], ['Thigh', 'Calf'], ['Calf', 'Foot'], ['Foot', 'Toe0']]) s.push([`${x}_${p}`, `${x}_${q}`, 1]); s.push([x + '_Calf', x + '_Toe0', .5]); } return s.map(([a, b, k]) => [RI[a], RI[b], k]); })();
class Ragdoll {
  constructor(z, vel, hitName, imp) {
    const B = this.B = z.b; this.z = z; this.t = 0; this.still = 0; z.fbx.updateMatrixWorld(true);
    const P = this.p = RP.map(n => n === 'Top' ? wpos(B.Head).add(V().setFromMatrixPosition(B.Head.matrixWorld).sub(wpos(B.Neck)).normalize().multiplyScalar(.2)) : wpos(B[n])); this.o = P.map(p => p.clone().addScaledVector(vel, -1 / 90));
    const hi = RI[hitName] ?? 1; P.forEach((p, i) => { const f = Math.exp(-((p.distanceTo(P[hi]) / .28) ** 2)); this.o[i].addScaledVector(imp, -(f + .12) / 90); });
    this.len = STICK.map(([a, b]) => P[a].distanceTo(P[b])); this.min = [[11, 13], [15, 17], [5, 7], [8, 10]].map(([a, m]) => [a, m, .42 * (P[a].distanceTo(P[a + 1]) + P[a + 1].distanceTo(P[m]))]);
    this.sq = {}; const s = V(), t = V(); for (const n of ['Bip01', 'Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', ...['L', 'R'].flatMap(x => ['Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Thigh', 'Calf', 'Foot'].map(y => `${x}_${y}`))]) { const q = new THREE.Quaternion(); B[n].matrixWorld.decompose(t, q, s); this.sq[n] = q; }
    this.f0 = [this.frame(0), this.frame(1)].map(q => q.clone().invert()); this.d0 = {}; for (const [n, a, b] of this.limbs()) this.d0[n] = P[b].clone().sub(P[a]).normalize(); this.rootOff = wpos(B.Bip01).sub(P[0]);
  }
  limbs() { return [['Head', 3, 4, 'U'], ...['L', 'R'].flatMap((x, k) => { const a = 5 + k * 3, h = 11 + k * 4; return [[x + '_UpperArm', a, a + 1, 'U'], [x + '_Forearm', a + 1, a + 2, x + '_UpperArm'], [x + '_Thigh', h, h + 1, 'L'], [x + '_Calf', h + 1, h + 2, x + '_Thigh'], [x + '_Foot', h + 2, h + 3, x + '_Calf']]; })]; }
  frame(up) { const P = this.p, x = (up ? P[8].clone().sub(P[5]) : P[15].clone().sub(P[11])).normalize(), y = (up ? P[2].clone().sub(P[1]) : P[1].clone().sub(P[0])).normalize(), z = x.clone().cross(y).normalize(); y.copy(z).cross(x); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); }
  step(cols) {
    const P = this.p, O = this.o, h = 1 / 90, d = V(); let mv = 0;
    for (let i = 0; i < P.length; i++) { d.copy(P[i]).sub(O[i]).multiplyScalar(.992); if (d.length() > .16) d.setLength(.16); mv = Math.max(mv, d.length()); O[i].copy(P[i]); P[i].add(d); P[i].y -= 9.8 * h * h; }
    for (let it = 0; it < 7; it++) {
      STICK.forEach(([a, b, k], i) => { d.copy(P[b]).sub(P[a]); const l = d.length() || 1e-5; d.multiplyScalar((l - this.len[i]) / l * .5 * k); P[a].add(d); P[b].sub(d); });
      for (const [a, b, m] of this.min) { d.copy(P[b]).sub(P[a]); const l = d.length() || 1e-5; if (l < m) { d.multiplyScalar((l - m) / l * .5); P[a].add(d); P[b].sub(d); } }
      for (let i = 0; i < P.length; i++) { const p = P[i], g = groundY(p.x, p.z, p.y) + RR[i]; if (p.y < g) { const v = O[i].y - p.y; if (it === 0 && v > .028 && i < 4 && !this.thud) { this.thud = 1; this.z.g.sound.thud(p); } p.y = g; O[i].y = g + (p.y - g); O[i].x += (p.x - O[i].x) * .35; O[i].z += (p.z - O[i].z) * .35; }
        for (const c of cols) if (p.y < c.h && !(p.y < c.y0) && p.x > c.x0 - .05 && p.x < c.x1 + .05 && p.z > c.z0 - .05 && p.z < c.z1 + .05) { const e = [p.x - c.x0 + .05, c.x1 + .05 - p.x, p.z - c.z0 + .05, c.z1 + .05 - p.z, c.h - p.y], k = e.indexOf(Math.min(...e)); if (k === 0) p.x = c.x0 - .05; else if (k === 1) p.x = c.x1 + .05; else if (k === 2) p.z = c.z0 - .05; else if (k === 3) p.z = c.z1 + .05; else { p.y = c.h; O[i].x += (p.x - O[i].x) * .4; O[i].z += (p.z - O[i].z) * .4; } } }
    } return mv;
  }
  update(dt, colliders) {
    if (this.done) return; this.t += dt; this.acc = Math.min((this.acc || 0) + dt, .05); const p0 = this.p[0], cols = colliders.filter(c => p0.x > c.x0 - 2 && p0.x < c.x1 + 2 && p0.z > c.z0 - 2 && p0.z < c.z1 + 2); let mv = 1; while (this.acc > 1 / 90) { this.acc -= 1 / 90; mv = this.step(cols); }
    if (mv < .0022) this.still += dt; else this.still = 0; if ((this.still > .5 && this.t > 1) || this.t > 7) this.done = true; this.pose();
  }
  pose() {
    const B = this.B, P = this.p, dl = { L: this.frame(0).multiply(this.f0[0]), U: this.frame(1).multiply(this.f0[1]) }, set = (n, q) => setWorldQuat(B[n], q.clone().multiply(this.sq[n]));
    const pos = this.rootOff.clone().applyQuaternion(dl.L).add(P[0]); B.Bip01.position.copy(B.Bip01.parent.worldToLocal(pos)); const mid = dl.L.clone().slerp(dl.U, .5);
    set('Bip01', dl.L); set('Pelvis', dl.L); set('Spine', dl.L); set('Spine1', mid); set('Spine2', dl.U); set('Neck', dl.U); set('L_Clavicle', dl.U); set('R_Clavicle', dl.U);
    for (const [n, a, b, par] of this.limbs()) { const pd = dl[par], from = this.d0[n].clone().applyQuaternion(pd), to = P[b].clone().sub(P[a]).normalize(), q = new THREE.Quaternion().setFromUnitVectors(from, to).multiply(pd); dl[n] = q; set(n, q); if (n.endsWith('Forearm')) set(n.replace('Forearm', 'Hand'), q); }
  }
}

// ---------- akış alanı: arabaların etrafından dolaşma ----------
export class Flow {
  // Oyuncuyla kayan 240 x 240 metrelik pencere
  constructor(cols, size = 240) { this.cols = cols; this.w = this.h = size; const n = this.w * this.h; this.block = new Uint8Array(n); this.dist = new Uint16Array(n); this.q = new Int32Array(n); this.t = 0; this.x0 = -80; this.z0 = -120; this.build(); }
  build() { const { w, h, block, x0, z0, alt } = this; block.fill(0); for (const c of this.cols) { if (c.off || (c.y0 && (!c.kopru || alt)) || (c.h < 0 && !alt) || c.x1 < x0 - 1 || c.x0 > x0 + w + 1 || c.z1 < z0 - 1 || c.z0 > z0 + h + 1) continue; const a = Math.max(0, Math.ceil(c.x0 - .55 - x0 - .5)), b = Math.min(w - 1, Math.floor(c.x1 + .55 - x0 - .5)), d = Math.max(0, Math.ceil(c.z0 - .55 - z0 - .5)), e = Math.min(h - 1, Math.floor(c.z1 + .55 - z0 - .5)); for (let j = d; j <= e; j++) for (let i = a; i <= b; i++) block[j * w + i] = 1; }
    // dar kapılar: hücre duvara yakın diye kapanmasın
    for (const [a, b] of this.gecit || []) { if (Math.abs(a.x - x0 - w / 2) > w / 2 - 6 || Math.abs(a.z - z0 - h / 2) > h / 2 - 6) continue; for (let q = 0; q <= 1.001; q += .1) block[this.id(a.x + (b.x - a.x) * q, a.z + (b.z - a.z) * q)] = 0; } this.t = 0; }
  id(x, z) { const i = clamp(Math.floor(x - this.x0), 0, this.w - 1), j = clamp(Math.floor(z - this.z0), 0, this.h - 1); return j * this.w + i; }
  at(k) { return [k % this.w + this.x0 + .5, ((k / this.w) | 0) + this.z0 + .5]; }
  update(p, dt) { const alt = p.y < -1.5; /* köprünün altı ve üstü ayrı */ if (alt !== !!this.alt) { this.alt = alt; this.build(); } if (Math.abs(p.x - this.x0 - this.w / 2) > 32 || Math.abs(p.z - this.z0 - this.h / 2) > 32) { this.x0 = Math.round(p.x) - this.w / 2; this.z0 = Math.round(p.z) - this.h / 2; this.build(); } this.t -= dt; if (this.t > 0) return; this.t = .3; const { w, dist, q, block } = this, n = dist.length; dist.fill(65535); let h = 0, t = 0; const s = this.id(p.x, p.z); dist[s] = 0; q[t++] = s;
    // Oyuncu duvara yaslandığında hücresi kapalı sayılır; aramayı çevredeki açık hücrelerden de başlat.
    if (block[s]) for (let r = 1; r < 4 && (t < 2 || this.wide); r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { const x = s % w + dx, k = s + dz * w + dx; if (x >= 0 && x < w && k >= 0 && k < n && !block[k] && dist[k] === 65535) { dist[k] = r; q[t++] = k; } }
    while (h < t) { const c = q[h++], x = c % w, d = dist[c] + 1; if (d > (this.max || 110)) break; if (x && dist[c - 1] === 65535 && !block[c - 1]) { dist[c - 1] = d; q[t++] = c - 1; } if (x < w - 1 && dist[c + 1] === 65535 && !block[c + 1]) { dist[c + 1] = d; q[t++] = c + 1; } if (c >= w && dist[c - w] === 65535 && !block[c - w]) { dist[c - w] = d; q[t++] = c - w; } if (c < n - w && dist[c + w] === 65535 && !block[c + w]) { dist[c + w] = d; q[t++] = c + w; } } this.n = t; }
  dir(p, out) { const c = this.id(p.x, p.z), w = this.w; let best = this.dist[c], bx = 0, bz = 0; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const k = c + dz * w + dx; if (k < 0 || k >= this.dist.length) continue; if (dx && dz && (this.block[c + dx] || this.block[c + dz * w])) continue; if (this.dist[k] === 65535) continue; const d = this.dist[k] + (dx && dz ? -.4 : 0); if (d < best) { best = d; bx = dx; bz = dz; } } if (!bx && !bz) { if (this.dist[c] < 65535) return false; let bd = 99; for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) { const k = c + dz * w + dx, q = dx * dx + dz * dz; if (k >= 0 && k < this.dist.length && this.dist[k] < 65535 && q < bd) { bd = q; bx = dx; bz = dz; } } if (bd === 99) return false; } const [x, z] = this.at(c); out.set(x + bx - p.x, 0, z + bz - p.z).normalize(); return true; }
}

const SHM = new THREE.MeshBasicMaterial();
export class Zombie {
  constructor(g, name, x, z, fast) {
    this.g = g; const T = g.templates[name], root = this.root = new THREE.Group(); this.fbx = clone(T.fbx); this.scale = rand(.94, 1.05); this.fbx.scale.setScalar(.01 * this.scale); root.add(this.fbx); this.fbx.traverse(o => { if (o.isSkinnedMesh) this.mesh = o; });
    this.wounds = Array.from({ length: 8 }, () => new THREE.Vector4()); this.wi = 0; const seed = rand(10); this.mesh.material = T.mats.map((m, i) => zombieMat(m, T.kinds[i], T, seed, this.wounds)); this.mesh.receiveShadow = true; this.mesh.renderOrder = -1; this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 90), 230); { const m = this.mesh, q = this.sh = new THREE.SkinnedMesh(T.sh, SHM); q.position.copy(m.position); q.quaternion.copy(m.quaternion); q.scale.copy(m.scale); m.parent.add(q); q.bind(m.skeleton, m.bindMatrix); q.boundingSphere = m.boundingSphere; q.castShadow = true; q.layers.set(2); }
    this.b = bones(this.fbx); this.pos = root.position; this.pos.set(x, groundY(x, z, Math.min(0, g.player.pos.y)), z); this.yaw = rand(6.28); g.scene.add(root); this.mixer = new THREE.AnimationMixer(this.fbx);
    this.fast = fast; const cl = g.anims[pick(T.female ? ['f_walk_injured', 'f_walk_drunk', 'm_walk_bruised'] : ['m_walk_drunk', 'm_walk_bruised', 'f_walk_injured', 'm_walk_drunk'])], rc = fast && g.anims[pick(T.female ? ['f_run_injured', 'f_run_neutral', 'f_run_neutral', 'm_run_injured'] : ['m_run_injured', 'm_run_neutral', 'm_run_neutral', 'f_run_injured'])];
    this.lods = T.mesh.geometry.userData.lod; this.geo0 = T.mesh.geometry; this.acc = 0; this.fr = (rand() * 3) | 0; this.slot = rand(-1, 1); this.gait = 0; this.ct = rand(.6); if (rc) { this.sprint = this.mixer.clipAction(rc); this.sprint.time = rand(rc.duration); this.sprint.play(); this.sprint.setEffectiveWeight(.001); this.rbase = rc.userData.speed * this.scale; this.rrate = rand(4.1, 5.15) / this.rbase; }
    this.walk = this.mixer.clipAction(cl); this.idle = this.mixer.clipAction(g.anims[pick(['m_idle_drunk_01', 'm_idle_drunk_02'])]); this.idle.time = rand(30); this.walk.time = rand(cl.duration); this.idle.play(); this.walk.play(); this.rate = fast ? rand(1, 1.2) : rand(1.05, 1.6); this.base = cl.userData.speed * this.scale;
    this.hp = 100; this.move = 0; this.state = 'chase'; this.atk = 0; this.cd = 0; this.stag = 0; this.reach = 0; this.arms = [rand(.35, 1), rand(.35, 1)]; if (rand() < .3) this.arms[(rand() * 2) | 0] = .1; this.torso = new Spring(130, 9); this.head = new Spring(170, 9); this.voice = rand(1, 6); this.pitch = T.female ? 1.55 : rand(.85, 1.12); this.dir = V(); this.tmp = V(); this.jaw = 0; this.tilt = rand(-.35, .35); this.alive = true; this.fade = 0; this.aware = true; this.wt = 0; this.pt = rand(.3); this.kb = V();
  }
  alert() { if (this.aware || !this.alive) return; this.aware = true; this.say(1); if (this.fast && this.stag <= 0) this.wake = rand(.25, .7); /* önce başını kaldırıp bağırır, sonra fırlar */ for (const o of this.g.zombies) if (o !== this && o.alive && !o.aware && o.pos.distanceToSquared(this.pos) < (this.fast ? 150 : 70)) o.pt = Math.min(o.pt, rand(.15, .9)), o.near = 1; }
  sense(dt, player, dist, to) { this.pt -= dt; if (this.pt > 0) return; this.pt = .25; if (player.dead) return; const F = this.g.flow, path = F.dist[F.id(this.pos.x, this.pos.z)], front = (to.x * Math.sin(this.yaw) + to.z * Math.cos(this.yaw)) / Math.max(dist, .01); if (path > dist * 1.55 + 3) return; if (this.near || dist < 3.5 || (dist < 17 && front > .3) || (player.running && dist < 11)) this.alert(); }
  shove(dir) { this.g.sound.hit(this.chest(), false); this.alert(); this.wake = 0; this.vault = null; this.hp -= 34; this.kb.copy(dir).setY(0).normalize().multiplyScalar(4.2); this.stag = 1.15; this.atk = 0; this.cd = 1; const ax = UP.clone().cross(dir); this.torso.v.addScaledVector(ax, 9); this.head.v.addScaledVector(ax, 6); this.g.fx.blood(this.chest(), dir, .4); if (this.hp <= 0) this.die(dir, 'Spine1', false); }
  chest(v) { return wpos(this.b.Spine2, v); }
  raycast(o, d, max) { if (this.root.position.distanceToSquared(o) > max * max + 9) return null; let best = null; for (const [a, b, r, part] of HIT) { const A = wpos(this.b[a]); const Bp = b ? wpos(this.b[b]) : A.clone().add(A.clone().sub(wpos(this.b.Neck)).normalize().multiplyScalar(.13)); const t = rayCapsule(o, d, A, Bp, r * this.scale); if (t > 0 && t < max && (!best || (part === 'head' ? t - .16 : t) < best.t - (best.part === 'head' ? .16 : 0))) best = { t, part, bone: a, z: this }; } return best; }
  wound(p, bone, r) { const sk = this.mesh.skeleton, i = sk.bones.indexOf(this.b[bone]); const v = p.clone().applyMatrix4(this.b[bone].matrixWorld.clone().invert()).applyMatrix4(sk.boneInverses[i].clone().invert()).applyMatrix4(this.mesh.bindMatrix.clone().invert()); this.wounds[this.wi++ % 8].set(v.x, v.y, v.z, r); }
  hit(h, dir, p) {
    const head = h.part === 'head'; this.wound(p.clone().addScaledVector(dir, .015), h.bone, head ? 7.5 : 5.5); this.g.fx.blood(p, dir, head ? 1.7 : 1); this.g.sound.hit(p, head);
    if (!this.alive) { if (this.rag) { this.rag.done = false; this.rag.still = 0; this.rag.t = 3; const k = RI[h.bone] ?? 1; this.rag.o[k].addScaledVector(dir, -.05); } return false; }
    this.alert(); this.hp -= (head ? 100 : h.part === 'neck' ? 100 : h.part === 'torso' ? 51 : 29) * (h.k || 1); const ax = UP.clone().cross(dir), side = p.clone().sub(this.chest()), tw = clamp(side.clone().cross(dir).y * 9, -1, 1);
    if (head) this.head.v.addScaledVector(ax, 24); else { this.torso.v.addScaledVector(ax, h.part === 'torso' ? 7.5 : 3.2); this.torso.v.y += tw * 7; this.head.v.addScaledVector(ax, -4.5); } this.stag = Math.max(this.stag, h.part === 'leg' ? .95 : h.part === 'torso' ? .42 : .24); this.kb.addScaledVector(dir, (h.k > 2 ? 3.4 : 1.5) * (h.part === 'torso' ? 1 : .5)); if (h.part === 'leg') { this.rate = Math.max(.65, this.rate * .8); if (this.sprint) { this.rrate *= .72; } } this.wake = 0; this.atk = 0; this.cd = Math.max(this.cd, .5);
    if (this.hp <= 0) { this.die(dir, h.bone, head); return true; } if (rand() < .5) this.say(1); return false;
  }
  die(dir, bone, head, pw = 1) { this.alive = false; this.dead = 0; this.vault = null; this.mesh.geometry = this.geo0; this.sh.castShadow = true; if (this.skip) { this.mixer.update(0); this.skip = 0; } const f = V().set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(this.sp ?? 0); this.root.updateMatrixWorld(true); this.rag = new Ragdoll(this, f, bone === 'Head' ? 'Head' : bone, dir.clone().multiplyScalar((head ? 5.2 : 4.2) * pw).add(V().set(0, head ? .5 : .2, 0))); this.g.onKill(this, head); }
  say(k) { this.g.sound.groan(this.pos.clone().setY(1.6), k, this.pitch); this.jaw = 1; this.voice = rand(3, 9); }
  update(dt, player) {
    if (this.target) player = this.target;
    if (!this.alive) { this.dead += dt; this.rag.update(dt, this.g.near(this.rag.p[0])); if (this.dead > 1.1 && !this.pooled && !this.clean) { this.pooled = 1; this.g.fx.pool(this.rag.p[this.wounds[0].z > 150 ? 3 : 1]); } if (this.fade) { this.fade += dt; this.root.position.y -= dt * .25; if (this.fade > 3) this.gone = true; } return; }
    const to = this.tmp.copy(player.pos).sub(this.pos).setY(0), car = player.car, eyeD = to.length(); let dist = eyeD; if (car && dist < 9) { const s = Math.sin(car.yaw), q = Math.cos(car.yaw), a = Math.max(0, Math.abs(to.x * s + to.z * q) - car.hl), b = Math.max(0, Math.abs(to.x * q - to.z * s) - car.hw); dist = Math.hypot(a, b) + .55; } /* arabada gövdeye olan uzaklık sayılır */ let kat = null; if (!car && (player.pos.y > 1.2 || this.pos.y > 1.2)) { kat = this.g.world.yol(this.pos, player.pos); if (kat) dist = Math.max(dist, 3); } if (!car && Math.abs(player.pos.y - this.pos.y) > 1.5) dist = Math.max(dist, 3); /* başka katta: önce merdiven */ this.wake = Math.max(0, (this.wake || 0) - dt); if (this.vault && this.climb(dt, player)) return; this.cd -= dt; this.stag = Math.max(0, this.stag - dt); this.voice -= dt; if (this.voice < 0) this.say(dist < 7 && rand() < .5 ? 1 : 0); this.jaw = Math.max(0, this.jaw - dt * .7); if (!this.aware) this.sense(dt, player, dist, to); const idle = !this.aware; if (idle) { this.wt -= dt; if (this.wt < 0) { this.wt = rand(3, 9); this.wy = rand() < .5 ? null : this.yaw + rand(-1.6, 1.6); } }
    const wd = this.dir; if (idle) wd.set(Math.sin(this.wy ?? this.yaw), 0, Math.cos(this.wy ?? this.yaw)); else if (kat) wd.copy(kat).sub(this.pos).setY(0).normalize(); else if (dist < 2.2 || this.target || this.pos.y > 1.2) wd.copy(to).normalize(); else this.steer(wd, to, dist, player, dt);
    if (eyeD < 45) for (const o of this.g.zombies) if (o !== this && o.alive) { const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z, d2 = dx * dx + dz * dz; if (d2 < .9 && d2 > 1e-5) { const k = (.9 - d2) * 1.5 / Math.sqrt(d2); wd.x += dx * k; wd.z += dz * k; } } wd.normalize();
    const cl = !idle && dist < 2.5, want = Math.atan2(cl ? to.x : wd.x, cl ? to.z : wd.z); let dy = want - this.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.yaw += clamp(dy, -1, 1) * dt * (this.fast ? 7.5 : 3.4);
    const stop = (idle && this.wy == null) || dist < 1.05 || this.atk > 0 || this.stag > .12 || this.wake > 0 || player.dead; this.move = damp(this.move, stop ? (this.atk > 0 && dist > .95 ? .45 : 0) : 1, stop ? 9 : 4, dt); this.gait = damp(this.gait, this.sprint && !idle && !(this.atk > 0) ? 1 : 0, 5, dt); const G = this.gait, sp = this.sp = lerp(this.base * this.rate * (idle ? .7 : 1), G > .01 ? this.rbase * this.rrate : 0, G) * this.move; this.kb.multiplyScalar(Math.exp(-5 * dt));
    this.pos.x += (Math.sin(this.yaw) * sp + this.kb.x) * dt; this.pos.z += (Math.cos(this.yaw) * sp + this.kb.z) * dt; for (const c of this.g.near(this.pos)) if (push(this.pos, c, .32)) { if (idle) this.wt = Math.min(this.wt, .4); else this.hitC = c; } this.pos.y = damp(this.pos.y, groundY(this.pos.x, this.pos.z, this.pos.y), 14, dt); this.root.rotation.y = this.yaw;
    if (!idle && dist < 1.45 && this.atk <= 0 && this.cd <= 0 && this.stag <= .12 && !player.dead) { this.atk = this.fast ? .72 : .95; this.struck = false; if (rand() < .6) this.say(2); } if (this.atk > 0) { this.atk -= dt; if (!this.struck && this.atk < .5) { this.struck = true; if (dist < 1.6) { player.damage(this.fast ? 7 : 11, this.pos); if (car) this.g.sound.impact(this.chest(), true); } } if (this.atk <= 0) this.cd = rand(.2, .7); }
    // Uzaktakiler daha az üçgenle ve seyrek canlandırılır: kalabalık büyüse de kare süresi yerinde kalır.
    const lv = eyeD < 13 ? 0 : eyeD < 30 ? 1 : 2; if (lv !== this.lv) { this.lv = lv; this.mesh.geometry = lv && this.lods ? this.lods[lv - 1] : this.geo0; this.sh.castShadow = eyeD < 30; } this.acc += dt; const ev = lv === 2 ? (eyeD > 55 ? 4 : 3) : this.g.zombies.length > 12 && (lv || eyeD > 5) ? 2 : 1; if (++this.fr % ev) { this.skip = 1; return; } dt = this.acc; this.acc = 0; this.skip = 0;
    this.walk.setEffectiveTimeScale(this.rate * Math.max(this.move, .25)); this.walk.setEffectiveWeight(Math.max(.001, this.move * (1 - G))); if (this.sprint) { this.sprint.setEffectiveTimeScale(this.rrate * Math.max(this.move, .3)); this.sprint.setEffectiveWeight(Math.max(.001, this.move * G)); } this.idle.setEffectiveWeight(Math.max(.001, 1 - this.move)); this.mixer.update(dt); this.root.updateMatrixWorld(true); if (lv === 2) return;
    // Ek hareketler: uzanan kollar, başın oyuncuya dönmesi, isabet sarsıntısı
    const B = this.b, k = this.atk > 0 ? smooth((.95 - this.atk) / .3) : 0; this.reach = damp(this.reach, player.dead || idle ? 0 : dist < 9 ? 1 : .15 + .3 * G, 3, dt); const tt = this.torso.update(dt), hh = this.head.update(dt);
    const r = V().set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); rotateWorld(B.Spine1, r.clone().multiplyScalar(k * .32 * Math.sin(Math.min(1, (.95 - this.atk) / .5) * Math.PI)).add(tt)); rotateWorld(B.Spine2, tt.clone().multiplyScalar(.5));
    if (dist < 30) { const tgt = V().copy(player.eye); for (const [s, i] of [['L', 0], ['R', 1]]) { const w = Math.max(this.reach * this.arms[i], k) * (this.stag > .1 ? .35 : 1); if (w < .03) continue; const up = B[s + '_UpperArm'], fo = B[s + '_Forearm'], ha = B[s + '_Hand'], sh = wpos(up); const d = tgt.clone().sub(sh).setY(-.18 + Math.sin(this.mixer.time * 2.3 + i * 2) * .07 + k * .3).normalize().addScaledVector(r, (i ? -1 : 1) * .16).normalize(); aimBone(up, fo, d, w * .92); d.y += .2 + .12 * Math.sin(this.mixer.time * 3.1 + i); d.addScaledVector(r, (i ? 1 : -1) * .22).normalize(); aimBone(fo, ha, d, w * .85); }
      rotateWorld(B.Head, hh.clone().add(V().set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(this.tilt + .06 * Math.sin(this.mixer.time * 1.7)))); if (B.MJaw) B.MJaw.rotateZ(-(.12 + Math.max(this.jaw, k) * .3)); B.Head.updateMatrixWorld(true); }
  }
  // Kovalama: yakındayken ve arada engel yokken herkes aynı çizgiden gelmez. Kimi yandan açılır, kimi oyuncunun gideceği yere koşar.
  steer(wd, to, dist, player, dt) {
    const F = this.g.flow, path = F.dist[F.id(this.pos.x, this.pos.z)], open = path < dist * 1.45 + 2; if (this.fast && (this.ct -= dt) < 0) { this.ct = .3; if (dist > 2.5 && dist < 40 && this.tryClimb(to, dist, path)) return wd.copy(to).normalize(); }
    if (open && dist < 22) { const sp = Math.max(this.sp || 0, 2.5), t = Math.min(dist / sp, 1.1) * .75, x = to.x + player.vel.x * t, z = to.z + player.vel.z * t, l = Math.hypot(x, z) || 1, s = this.slot * clamp((dist - 2) / 9, 0, 1) * (this.fast ? .95 : .55), nx = (x - z * s) / l, nz = (z + x * s) / l, a = F.id(this.pos.x + nx * 1.6, this.pos.z + nz * 1.6); if (!F.block[a] && F.dist[a] <= path + 1) return wd.set(nx, 0, nz).normalize(); }
    if (!F.dir(this.pos, wd)) wd.copy(to).normalize();
  }
  // Araba, bariyer gibi alçak engelin üstünden aşar: arkası gerçekten kısa yolsa.
  tryClimb(to, dist, path) {
    const dx = to.x / dist, dz = to.z / dist, F = this.g.flow, p = V(); for (const c of this.g.near(this.pos)) { if (c.off || c.y0 || c.h > 1.75 || c.h < .35) continue; const ax = this.pos.x + dx * .95, az = this.pos.z + dz * .95; if (ax < c.x0 - .3 || ax > c.x1 + .3 || az < c.z0 - .3 || az > c.z1 + .3) continue;
      let l = 1; for (; l < 5.2; l += .25) { p.set(this.pos.x + dx * l, 0, this.pos.z + dz * l); if (!this.g.near(p).some(o => !o.off && p.x > o.x0 - .36 && p.x < o.x1 + .36 && p.z > o.z0 - .36 && p.z < o.z1 + .36)) break; if (this.g.near(p).some(o => !o.off && o.h > 1.8 && p.x > o.x0 - .3 && p.x < o.x1 + .3 && p.z > o.z0 - .3 && p.z < o.z1 + .3)) return false; } if (l >= 5.2 || l > dist) continue; const k = F.id(p.x, p.z); if (F.block[k] || F.dist[k] > path - 3) continue;
      const w = l - 1.1; this.vault = { a: this.pos.clone(), b: p.clone().setY(groundY(p.x, p.z, this.pos.y)), h: c.h, t: 0, T: .55 + Math.max(0, w) * .24, w }; if (rand() < .5) this.say(1); return true; } return false;
  }
  climb(dt, player) {
    const v = this.vault; v.t += dt; const u = Math.min(1, v.t / v.T), k = u < .5 ? 2 * u * u : 1 - (2 - 2 * u) ** 2 / 2, up = clamp(Math.min(u / .3, (1 - u) / .26), 0, 1); this.pos.lerpVectors(v.a, v.b, lerp(u, k, .4)); this.pos.y = lerp(v.a.y, v.b.y, u) + smooth(up) * v.h * .66; const want = Math.atan2(v.b.x - v.a.x, v.b.z - v.a.z); this.yaw += Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)) * Math.min(1, dt * 12); this.root.rotation.y = this.yaw; this.sp = 3.2; this.move = damp(this.move, 1, 6, dt); this.mixer.update(dt * 1.15); this.root.updateMatrixWorld(true);
    const B = this.b, lean = Math.sin(Math.min(1, u * 1.6) * Math.PI) * .85, r = V().set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); if (lean > .02) { rotateWorld(B.Spine, r.clone().multiplyScalar(lean * .6)); rotateWorld(B.Spine2, r.clone().multiplyScalar(lean * .35)); const d = V().set(Math.sin(this.yaw), -.55, Math.cos(this.yaw)).normalize(); for (const s of ['L', 'R']) { aimBone(B[s + '_UpperArm'], B[s + '_Forearm'], d, lean * .9); aimBone(B[s + '_Forearm'], B[s + '_Hand'], d, lean * .8); } }
    { const t = smooth(up); if (t > .02) { const F = V().set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); for (const [s, k] of [['L', 1], ['R', .7]]) { aimBone(B[s + '_Thigh'], B[s + '_Calf'], F.clone().multiplyScalar(.9).setY(-.45).normalize(), t * k); aimBone(B[s + '_Calf'], B[s + '_Foot'], F.clone().multiplyScalar(-.55).setY(-.8).normalize(), t * k); } } } /* dizler karna çekilir, ayaklar engele basar */
    if (u >= 1) { this.vault = null; this.pos.y = v.b.y; this.g.sound.step(true, this.pos); this.ct = .5; } void player; return true;
  }
  dispose() { this.g.scene.remove(this.root); this.mixer.stopAllAction(); if (!this.g.warm) this.mesh.material.forEach(m => m.dispose()); this.mesh.skeleton.dispose(); }
}
export function push(p, c, r) { if (c.off || (c.y0 && p.y + 1.7 < c.y0) || ((p.y > 1.2 || c.h < 0) && p.y > c.h - .1) || p.x <= c.x0 - r || p.x >= c.x1 + r || p.z <= c.z0 - r || p.z >= c.z1 + r) return false; const a = p.x - c.x0 + r, b = c.x1 + r - p.x, d = p.z - c.z0 + r, e = c.z1 + r - p.z, m = Math.min(a, b, d, e); if (m === a) p.x = c.x0 - r; else if (m === b) p.x = c.x1 + r; else if (m === d) p.z = c.z0 - r; else p.z = c.z1 + r; return true; }
