import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { simplifyModels, simplifyIndex } from './simplify.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
const B = import.meta.env.BASE_URL + 'assets/';
export const VEH = ['pickup', 'suv', 'hatch', 'sedan90', 'minivan', 'sedanb', 'sedanm', 'sedans', 'police', 'policesuv', 'ambulance', 'bus', 'van', 'army', 'mrap', 'rusty', 'wreck'];
const MINT = [...VEH, 'heli', 'busstop', 'battery', 'meter', 'mailbox', 'dumpster', 'gurney', 'newsbox', 'generator', 'medkit', 'jerry', 'sandbag', 'cart', 'barricade'];
export const CITY = 'deco cam ofis blok camofis orta ofis6 kule insaat otel kose depo4 otel2 sinema banka karakol belediye market burger donut camasir pasaj super nalbur tamir benzin lokanta motel motel2 otopark ev1 ev2 ev3 ev4 ev5 ev6 ev7 yanik ev8 ev9 fabrika ambar ambar2 sukulesi konteyner cankurtaran donme kulube pano kamyonet tir gozlem'.split(' ');
export const MODELS = ['bolt_action_rifle_7_62', 'steel_frame_shelves_01', 'long_life_food', 'medical_box', 'barrel_stove', 'ammo_box', 'vintage_radio_transceiver', 'service_pistol', 'modular_street_seating', 'fire_hydrant', 'concrete_road_barrier', 'concrete_road_barrier_02', 'trashbag', 'metal_trash_can', 'utility_box_01', 'utility_box_02', 'modular_chainlink_fence', 'rollershutter_window_01', 'rollershutter_door', 'exterior_aircon_unit', 'modular_fire_escape', 'cardboard_box_01', 'old_tyre', 'water_manhole_cover', 'modular_urban_apartments_facade'];
const TEX = ['asphalt_04', 'granular_concrete', 'white_stucco_02', 'painted_plaster_wall', 'plastered_wall_04', 'yellow_plaster', 'red_brick_03', 'painted_worn_brick', 'brick_wall_003', 'concrete_wall_008', 'dirty_concrete', 'tarred_gravel', 'forrest_ground_01', 'aerial_beach_01', 'weathered_plank_siding'];
export const CHARS = { Male_Adult_05: 'm009', Male_Adult_08: 'm014', Male_Adult_10: 'm024', Female_Adult_01: 'f001', Female_Adult_13: 'f019', Business_Male_03: 'm020', Police_Male_02: 'm158', Medical_Female_01: 'f152', Construction_Male_03: 'm102', Female_Adult_05: 'f005', Military_Male_01: 'sm002' };
export const PEOPLE = { Military_Female_01: 'sf003', Medical_Female_02: 'f153', Male_Adult_01: 'm002' };
export const ARMS = ['Medical_Male_02', 'm154'];
const ANIMS = ['m_walk_drunk', 'm_walk_bruised', 'f_walk_injured', 'm_run_injured', 'f_run_injured', 'f_walk_drunk', 'm_idle_drunk_01', 'm_idle_drunk_02', 'm_idle_neutral_01', 'f_idle_neutral_01', 'f_idle_nervous_01', 'f_gestic_talk_neutral_02', 'f_gestic_talk_nervous_01', 'f_gestic_talk_sad_01', 'm_cell_phone_listen_01', 'm_crouch_idle', 'f_wave_01', 'f_run_neutral', 'f_walk_neutral', 'm_run_neutral', 'm_walk_neutral'];

export async function loadAssets(onProgress) {
  const out = { models: {}, tex: {}, chars: {}, anims: {} };
  const tl = new THREE.TextureLoader(), gl = new GLTFLoader();
  // FBX içindeki TGA yolları yok; dokuları kendimiz bağlıyoruz.
  const quiet = new THREE.LoadingManager(); quiet.setURLModifier(u => /\.(tga|jpg|png|bmp|psd|tif)$/i.test(u) ? 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==' : u);
  const fl = new FBXLoader(quiet);
  const tex = async (u, srgb, rep) => { const t = await tl.loadAsync(B + u); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
  const jobs = [];
  for (const m of MODELS) jobs.push(async () => { out.models[m] = (await gl.loadAsync(`${B}models/${m}/${m}.gltf`)).scene; });
  for (const m of MINT) jobs.push(async () => { out.models[m] = (await gl.loadAsync(`${B}mint/${m}.glb`)).scene; });
  for (const t of TEX) jobs.push(async () => { const [map, normalMap, arm] = await Promise.all([tex(`textures/${t}_diff.jpg`, true, true), tex(`textures/${t}_nor.jpg`, false, true), tex(`textures/${t}_arm.jpg`, false, true)]); out.tex[t] = { map, normalMap, arm }; });
  for (const [n, p] of [...Object.entries(CHARS), ...Object.entries(PEOPLE), ARMS]) jobs.push(async () => {
    const fbx = await fl.loadAsync(`${B}chars/${n}/${n}.fbx`), d = `chars/${n}/${p}_`;
    let mesh; fbx.traverse(o => { if (o.isSkinnedMesh) mesh = o; });
    { // aynı malzemenin parçalarını tek çizimde topla
      const G = mesh.geometry, src = G.index?.array, by = new Map(); for (const q of G.groups) { if (!by.has(q.materialIndex)) by.set(q.materialIndex, []); by.get(q.materialIndex).push(q); } const idx = []; G.clearGroups(); for (const [mi, l] of [...by].sort((a, b) => a[0] - b[0])) { const st = idx.length; for (const q of l) for (let i = q.start; i < q.start + q.count; i++) idx.push(src ? src[i] : i); G.addGroup(st, idx.length - st, mi); } G.setIndex(idx); const gs = G.groups.map(q => ({ ...q })), W = mergeVertices(G, 1e-4); /* FBX her üçgene ayrı köşe yazar: birleştirince köşe yükü dörtte bire iner */ W.clearGroups(); for (const q of gs) W.addGroup(q.start, q.count, q.materialIndex); mesh.geometry = W; await simplifyIndex(W); }
    const names = [].concat(mesh.material).map(m => m.name);
    const img = {};
    await Promise.all(names.map(async nm => { const k = nm.split('_').pop(); img[k] = { map: await tex(`${d}${k}_color.${k === 'opacity' ? 'png' : 'jpg'}`, true) }; if (k !== 'opacity') { img[k].normalMap = await tex(`${d}${k}_normal.jpg`).catch(() => null); if (/head|body/.test(k) && p !== 'f153') img[k].roughnessMap = await tex(`${d}${k}_rough.jpg`).catch(() => null); } }));
    out.chars[n] = { fbx, mesh, kinds: names.map(x => x.split('_').pop()), img };
  });
  for (const a of ANIMS) jobs.push(async () => {
    const clip = (await fl.loadAsync(`${B}anims/${a}.fbx`)).animations[0]; clip.name = a;
    const root = clip.tracks.find(t => t.name === 'Bip01.position'), v = root.values, n = v.length;
    clip.userData = { speed: (v[n - 1] - v[2]) / 100 / clip.duration };
    for (let i = 0; i < n; i += 3) { v[i] = 0; v[i + 2] = 0; } // kök hareketi yapay zekâ sürer
    clip.tracks = clip.tracks.filter(t => !t.name.startsWith('Bip01_Footsteps') && !t.name.startsWith('MotionExtraction') && !(t.name.endsWith('.position') && t.name !== 'Bip01.position') && !t.name.endsWith('.scale'));
    out.anims[a] = clip;
  });
  out.city = {}; for (const m of CITY) jobs.push(async () => { const s = (await gl.loadAsync(`${B}sehir/${m}.glb`)).scene, n = s.getObjectByName('yakin'), f = s.getObjectByName('uzak'); n.material.map.anisotropy = 8; n.material.userData.surface = 'stone'; n.geometry.computeBoundingBox(); out.city[m] = { near: n.geometry, far: f.geometry, mat: n.material }; });
  out.mob = {}; jobs.push(async () => { const s = (await gl.loadAsync(`${B}mobilya.glb`)).scene; let mat; s.traverse(o => { if (!o.isMesh) return; mat ??= o.material; o.material = mat; out.mob[o.name] = o; }); mat.map.anisotropy = 4; mat.name = 'mobilya'; mat.userData.surface = 'wood'; });
  jobs.push(async () => { out.interiors = await tex('textures/interiors.jpg', true); });
  jobs.push(async () => { out.sky = await new HDRLoader().setDataType(THREE.FloatType).loadAsync(B + 'hdri/sky.hdr'); });
  let done = 0; await Promise.all(jobs.map(j => j().then(() => onProgress(++done / jobs.length))));
  out.simplified = await simplifyModels(out.models);
  return out;
}
