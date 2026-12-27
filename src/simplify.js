import * as THREE from 'three';
import { MeshoptSimplifier as S } from 'meshoptimizer/simplifier';
// Film kalitesindeki modelleri oyun için sadeleştirir. err: izin verilen en büyük sapma (metre).
const RULES = { steel_frame_shelves_01: [.3, .008], long_life_food: [.08, .006], medical_box: [.05, .008], barrel_stove: [.2, .008], ammo_box: [.3, .004], vintage_radio_transceiver: [.3, .004], bolt_action_rifle_7_62: [.7, .0008], concrete_road_barrier: [.05, .012], concrete_road_barrier_02: [.1, .012], fire_hydrant: [.12, .006], exterior_aircon_unit: [.04, .03], cardboard_box_01: [.06, .01], modular_urban_apartments_facade: [.2, .02], modular_chainlink_fence: [.12, .008], modular_street_seating: [.2, .006], metal_trash_can: [.25, .006], water_manhole_cover: [.2, .004], modular_fire_escape: [.3, .02], trashbag: [.5, .008], utility_box_01: [.4, .008], utility_box_02: [.4, .008], old_tyre: [.5, .006] };
// Karakterin uzak hali: aynı köşeler, daha az üçgen. Bellek ve iskelet ortaktır.
export async function simplifyIndex(g) {
  await S.ready; const n = g.attributes.position.count, P = new Float32Array(n * 3), p = g.attributes.position; for (let i = 0; i < n; i++) { P[i * 3] = p.getX(i); P[i * 3 + 1] = p.getY(i); P[i * 3 + 2] = p.getZ(i); }
  g.userData.lod = [[.45, .02], [.16, .06]].map(([ratio, err]) => { const o = new THREE.BufferGeometry(), idx = []; for (const a in g.attributes) o.setAttribute(a, g.attributes[a]); for (const q of g.groups) { const src = Uint32Array.from(g.index.array.slice(q.start, q.start + q.count)), [r] = q.count > 600 ? S.simplify(src, P, 3, Math.floor(src.length * ratio / 3) * 3, err, ['Permissive']) : [src]; o.addGroup(idx.length, r.length, q.materialIndex); for (const v of r) idx.push(v); } o.setIndex(idx); o.boundingSphere = g.boundingSphere; return o; });
}
export async function simplifyModels(models) {
  await S.ready; const done = new Map(); let before = 0, after = 0;
  for (const k in RULES) models[k]?.traverse(o => {
    if (!o.isMesh) return; const g = o.geometry; if (done.has(g)) { o.geometry = done.get(g); return; }
    const [ratio, err] = RULES[k], n = g.attributes.position.count, idx = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: n }, (_, i) => i); before += idx.length / 3; if (idx.length < 900) { after += idx.length / 3; return; }
    o.updateWorldMatrix(true, false); const sc = o.matrixWorld.getMaxScaleOnAxis(), P = new Float32Array(n * 3), N = new Float32Array(n * 3), p = g.attributes.position, q = g.attributes.normal; for (let i = 0; i < n; i++) { P[i * 3] = p.getX(i); P[i * 3 + 1] = p.getY(i); P[i * 3 + 2] = p.getZ(i); if (q) { N[i * 3] = q.getX(i); N[i * 3 + 1] = q.getY(i); N[i * 3 + 2] = q.getZ(i); } }
    const [ix] = S.simplifyWithAttributes(idx, P, 3, N, 3, [.25, .25, .25], null, Math.max(300, Math.floor(idx.length * ratio / 3) * 3), err / sc, ['ErrorAbsolute', 'Prune']);
    const map = new Int32Array(n).fill(-1), keep = [], out = new Uint32Array(ix.length); ix.forEach((v, i) => { if (map[v] < 0) { map[v] = keep.length; keep.push(v); } out[i] = map[v]; });
    const r = new THREE.BufferGeometry(); for (const a in g.attributes) { const s = g.attributes[a], c = s.itemSize, d = new Float32Array(keep.length * c); keep.forEach((v, i) => { for (let j = 0; j < c; j++) d[i * c + j] = s.getComponent(v, j); }); r.setAttribute(a, new THREE.BufferAttribute(d, c)); } r.setIndex(new THREE.BufferAttribute(out, 1)); done.set(g, r); o.geometry = r; after += out.length / 3;
  });
  return { before: Math.round(before), after: Math.round(after) };
}
