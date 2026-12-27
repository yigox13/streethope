"""Ücretsiz lisanslı varlıkları indirir (Poly Haven: CC0, Microsoft Rocketbox: MIT, Khronos CarConcept: CC-BY 4.0)."""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'assets')
RAW = sys.argv[1]  # ham TGA dosyaları için geçici klasör
UA = {'User-Agent': 'zombie-prototype/0.1'}
def get(u): return subprocess.run(['curl', '-sfL', '--max-time', '180', '-A', UA['User-Agent'], u], check=True, capture_output=True).stdout
def save(u, p):
    if os.path.exists(p): return
    os.makedirs(os.path.dirname(p), exist_ok=True)
    for i in range(3):
        try: d = get(u); break
        except Exception as e:
            if i == 2: print('HATA', u, e); return
    open(p, 'wb').write(d)
MODELS = 'covered_car service_pistol modular_electricity_poles modular_street_seating fire_hydrant concrete_road_barrier concrete_road_barrier_02 trashbag metal_trash_can utility_box_01 utility_box_02 modular_chainlink_fence rollershutter_window_01 rollershutter_door exterior_aircon_unit modular_fire_escape cardboard_box_01 old_tyre water_manhole_cover modular_urban_apartments_facade'.split()
TEX = 'worn_asphalt asphalt_02 concrete_floor_worn_001 white_plaster_rough_01 painted_plaster_wall worn_cracked_plaster red_brick_03 painted_worn_brick concrete_wall_008 dirty_concrete'.split()
CHARS = 'Adults/Male_Adult_05 Adults/Male_Adult_08 Adults/Male_Adult_10 Adults/Male_Adult_12 Adults/Female_Adult_01 Adults/Female_Adult_13 Professions/Business_Male_03'.split()
ANIMS = 'xy/m_walk_drunk xy/m_walk_bruised xy/f_walk_injured xy/m_run_injured xy/f_run_injured xy/f_walk_drunk static/m_idle_drunk_01 static/m_idle_drunk_02'.split()
def model(n):
    f = json.loads(get(f'https://api.polyhaven.com/files/{n}'))['gltf']['1k']['gltf']
    d = f'{ROOT}/models/{n}'; save(f['url'], f'{d}/{n}.gltf')
    for k, v in f['include'].items(): save(v['url'], f'{d}/{k}')
def tex(n):
    f = json.loads(get(f'https://api.polyhaven.com/files/{n}'))
    for k, o in (('Diffuse', 'diff'), ('nor_gl', 'nor'), ('arm', 'arm')):
        if k in f: save(f[k]['1k']['jpg']['url'], f'{ROOT}/textures/{n}_{o}.jpg')
        else: print('eksik', n, k)
G = 'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master'
def char(p):
    n = p.split('/')[-1]; save(f'{G}/Assets/Avatars/{p}/Export/{n}.fbx', f'{ROOT}/chars/{n}/{n}.fbx')
    for t in [x for x in TREE if x.startswith(f'Assets/Avatars/{p}/Textures/') and x.endswith('.tga')]:
        b = t.split('/')[-1]; r = f'{RAW}/{b}'; o = f'{ROOT}/chars/{n}/' + b[:-4]
        o += '.png' if 'opacity' in b and 'color' in b else '.jpg'
        if os.path.exists(o): continue
        save(f'{G}/{t}', r)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', r, '-vf', "scale='min(1024,iw)':-1", '-q:v', '3', o])
TREE = [x['path'] for x in json.loads(get('https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/master?recursive=1'))['tree']]
with ThreadPoolExecutor(8) as ex:
    js = [ex.submit(model, m) for m in MODELS] + [ex.submit(tex, t) for t in TEX] + [ex.submit(char, c) for c in CHARS]
    js += [ex.submit(save, f'{G}/Assets/Animations/all_animations_max_motextr_{a}.max.fbx', f"{ROOT}/anims/{a.split('/')[1]}.fbx") for a in ANIMS]
    js.append(ex.submit(save, 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/2k/lonely_road_afternoon_puresky_2k.hdr', f'{ROOT}/hdri/sky.hdr'))
    js.append(ex.submit(save, 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/CarConcept/glTF-Binary/CarConcept.glb', f'{ROOT}/models/car.glb'))
    for j in js:
        try: j.result()
        except Exception as e: print('HATA', e)
