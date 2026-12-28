"""Hikâyedeki bütün replikleri duygusuyla seslendirir.
Kişilerin sesi Supertonic 3 (OpenRAIL-M) ile üretilen kısa örneklerden gelir, oyunculuğu Chatterbox Multilingual (MIT) yapar.
Kurulum: python3 -m venv v && v/bin/pip install supertonic==1.3.1 'tokenizers>=1'   (ffmpeg gerekir, modeller için duygu.py'ye bak)
Kullanım: v/bin/python tools/ses/uret.py <chatterbox klasörü> [supertonic klasörü]
Çıktı: public/assets/snd/v_*.mp3 ve src/sesler.js (replik -> dosya, süre, ağız hareketi)."""
import json, os, re, subprocess, sys, tempfile, hashlib, pathlib
import numpy as np, soundfile as sf
from supertonic import TTS
from duygu import Duygu
KOK = pathlib.Path(__file__).resolve().parents[2]; SND = KOK / 'public/assets/snd'
# örnek ses, saniyede harf, perde, duygu
KADRO = {'Cem': ('M2', 13, 1.06, .65), 'Maya': ('F4', 14, .94, .7), 'Elif': ('F5', 13, 1.1, .85), 'Telsiz': ('F5', 13.6, 1.1, .8), 'Yayın': ('F3', 13, 1.0, .4),
  'Deniz': ('F1', 13.6, 1.0, .75), 'Nehir': ('F1', 13.6, 1.0, .75), 'Kaan': ('M1', 13.6, .98, .8), 'Yusuf': ('M4', 12.4, .92, .7)}
ORNEK = 'Buradan hemen çıkmamız lazım, anlıyor musun? Geliyorlar! Çabuk ol, kapıyı kapat. Seni burada bırakmam, söz veriyorum.'
# sahnedeki hâle göre ayar: repliğin başı -> duygu
DUYGU = {'Elif... dayan': .5, 'Isırılmadım': .85, 'Olduğun yerde kal': .9, 'Bu ses... arkandalar': 1.2, 'Pompanın': 1.1, 'Kapıya geliyorlar': 1.1, 'Kapıda ışık': 1.05, 'Abi! Motorun': 1.15, 'Işığa geliyorlar': 1.15, 'Açıldı': 1.25,
  'Geldin. Gerçekten': .8, 'Hayır. Abi': 1.1, 'Bu şehirde hâlâ': .5, 'Bir koltuk yeter': .55, 'Yalnız kalmaz': .5, 'Kapıları kapattık': 1.0, 'Bunu dinliyorsan': .9, 'Yok, hayır': 1.15, 'Seni bekleyeceğim': .8, 'Yirmi iki gün': .5,
  'Kanalın içi': 1.2, 'Yokuşu çık': 1.2, 'Olduğunuz yerde': 1.0, 'Kaan, indir': 1.05, 'Elif yaşıyor': .95, 'Kapıda hareket': 1.2, 'Kapıyı kapatmam': 1.15, 'Kapandı': 1.2, 'Burada binlerce': .5, 'Yayın bütün': 1.15, 'Elif, oradaysan': .95, 'Abi? Abi': 1.15, 'Elif! Benim': 1.2, 'Beklerim': .7, 'Motor soğuk': 1.2, 'Buradan geçemezler': 1.2, 'Çalıştı! Atlayın': 1.25, 'Ben hiç': .55, 'Benim Elif': .7}
TEMIZ = 'highpass=f=75,acompressor=threshold=-22dB:ratio=3:attack=8:release=120:makeup=3,treble=g=1.5:f=6500'
TELSIZ = 'highpass=f=380,highpass=f=380,lowpass=f=2900,lowpass=f=2900,acompressor=threshold=-26dB:ratio=8:attack=3:makeup=8,acrusher=bits=9:mix=.35:mode=log'
TELEFON = 'highpass=f=320,lowpass=f=3300,acompressor=threshold=-24dB:ratio=5:makeup=6'
OKU = [('Hope', 'Houp'), ('Flower', 'Flavır'), ('Pico', 'Piko'), ('Los Angeles', 'Los Encılıs'), ('...', ', ')]
s = (KOK / 'src/story.js').read_text()
L = [(m[1], m[2]) for m in re.finditer(r"say\('([^']+)', '([^']+)'", s)] + [('Maya', m[1]) for m in re.finditer(r"wave\(\d+, '([^']+)'", s)] + [('Elif*', m[1]) for m in re.finditer(r"\['([^']+)'(?:, [\d.]+)?\]", s[s.index('const E = '):s.index('const E = ') + 900])]
t = TTS(model_dir=sys.argv[2], auto_download=False) if len(sys.argv) > 2 else TTS(); D = Duygu(sys.argv[1]); np.random.seed(7); out = {}
# değişmeyen replikler yeniden üretilmez; hepsini yenilemek için HEPSI=1
eski = {} if os.environ.get('HEPSI') else json.loads((KOK / 'src/sesler.js').read_text().split('export const SES = ')[1].rstrip().rstrip(';'))
def kirp(w, e=.012):
    k = np.where(np.abs(w) > e * max(.3, np.abs(w).max()))[0]; return w[max(0, k[0] - 700):k[-1] + 3000]
for kim, (v, _, perde, _) in KADRO.items(): # kişinin örnek kaydı
    w = np.squeeze(t.synthesize(ORNEK, voice_style=t.get_voice_style(v), lang='tr', total_steps=14, speed=1.0)[0]); n = int(len(w) * 24000 / t.sample_rate / perde); D.tani(kim, np.interp(np.linspace(0, len(w) - 1, n), np.arange(len(w)), w)[:24000 * 10])
sr = 24000; ton = 1
for who, text in dict.fromkeys(L):
    tel = who == 'Elif*'; who = who.strip('*')
    if text in eski and (SND / (eski[text][0] + '.mp3')).exists() and eski[text][0].startswith('v_' + who.lower().replace('ı', 'i') + '_'): out[text] = eski[text]; continue
    v, tempo, _, duygu = KADRO[who]; bagir = '!' in text; soz = text
    for a, b in OKU: soz = soz.replace(a, b)
    soz = soz.replace('’', '').strip(' ,'); duygu = next((d for b, d in DUYGU.items() if text.startswith(b)), duygu + (.3 if bagir else 0))
    hedef = len(text) / (tempo + (1.5 if bagir else 0)) + .15 * len(re.findall(r'[.!?] ', text)) + .25; al = []
    for n in range(8): # takılan ya da yarım kalan alımlar elenir
        w, bitti = D.soyle(who, soz, duygu, .7, n, int(hedef * 25 * 2.2) + 20); w = kirp(w); oran = len(w) / sr / hedef
        if bitti and .6 < oran < 1.6: al.append(w)
        if len(al) == 2: break
    if not al: raise SystemExit('Olmadı: ' + text)
    w = min(al, key=lambda a: abs(np.log(len(a) / sr / hedef))); ad = 'v_' + who.lower().replace('ı', 'i') + '_' + hashlib.md5((who + text).encode()).hexdigest()[:6]
    with tempfile.TemporaryDirectory() as d:
        sf.write(d + '/a.wav', w, sr); fx = TELSIZ if who in ('Telsiz', 'Yayın', 'Nehir') else TELEFON if tel else TEMIZ
        subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-i', d + '/a.wav', '-af', f'asetrate={int(sr * ton)},aresample=44100,{fx},loudnorm=I=-17:TP=-1.5:LRA=7,aresample=44100,afade=t=in:d=0.01', '-ac', '1', '-b:a', '96k', str(SND / (ad + '.mp3'))], check=True)
        subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-i', str(SND / (ad + '.mp3')), d + '/b.wav'], check=True); x, r = sf.read(d + '/b.wav')
    n = r // 25; e = np.array([np.sqrt((x[i:i + n] ** 2).mean()) for i in range(0, len(x), n)]); e = np.clip(e / np.percentile(e, 92) * 8, 0, 9).astype(int); out[text] = [ad, round(len(x) / r, 2), ''.join(map(str, e))]
    print(f'{who:7}{len(x) / r:5.2f} sn {len(text) / (len(x) / r):5.1f} harf/sn duygu {duygu:.2f} hedef {hedef:.2f} alımlar {[round(len(a) / sr, 2) for a in al]}  {text}', flush=True)
for f in SND.glob('v_*.mp3'):
    if f.stem not in {v[0] for v in out.values()}: f.unlink()
(KOK / 'src/sesler.js').write_text('// tools/ses/uret.py üretir: replik -> [dosya, süre, saniyede 25 ağız açıklığı]\nexport const SES = ' + json.dumps(out, ensure_ascii=False, indent=0) + ';\n')
