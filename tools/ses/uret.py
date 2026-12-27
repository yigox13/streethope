"""Hikâyedeki bütün replikleri seslendirir.
Kurulum: python3 -m venv v && v/bin/pip install supertonic==1.3.1  (Supertonic 3 modeli ilk çalıştırmada iner, 415 MB, OpenRAIL-M)
Kullanım: v/bin/python tools/ses/uret.py [model klasörü]   (ffmpeg gerekir)
Çıktı: public/assets/snd/v_*.mp3 ve src/sesler.js (replik -> dosya, süre, ağız hareketi)."""
import json, re, subprocess, sys, tempfile, hashlib, pathlib
import numpy as np, soundfile as sf
from supertonic import TTS
KOK = pathlib.Path(__file__).resolve().parents[2]; SND = KOK / 'public/assets/snd'
# ses, saniyede harf, perde
KADRO = {'Cem': ('M2', 12.8, 1.06), 'Maya': ('F4', 13.8, .94), 'Elif': ('F5', 12.4, 1.1), 'Telsiz': ('F5', 13.6, 1.1), 'Yayın': ('F3', 13, 1.0)}
TEMIZ = 'highpass=f=75,acompressor=threshold=-22dB:ratio=3:attack=8:release=120:makeup=3,treble=g=1.5:f=6500'
TELSIZ = 'highpass=f=380,highpass=f=380,lowpass=f=2900,lowpass=f=2900,acompressor=threshold=-26dB:ratio=8:attack=3:makeup=8,acrusher=bits=9:mix=.35:mode=log'
TELEFON = 'highpass=f=320,lowpass=f=3300,acompressor=threshold=-24dB:ratio=5:makeup=6'
OKU = [('Hope', 'Houp'), ('Flower', 'Flavır'), ('Pico', 'Piko'), ('Los Angeles', 'Los Encılıs'), ('...', ', ')]
s = (KOK / 'src/story.js').read_text()
L = [(m[1], m[2]) for m in re.finditer(r"say\('([^']+)', '([^']+)'", s)] + [('Maya', m[1]) for m in re.finditer(r"wave\(\d+, '([^']+)'", s)] + [('Elif*', m[1]) for m in re.finditer(r"\['([^']+)'(?:, [\d.]+)?\]", s[s.index('const E = '):s.index('const E = ') + 900])]
t = TTS(model_dir=sys.argv[1], auto_download=False) if len(sys.argv) > 1 else TTS(); sr = t.sample_rate; np.random.seed(7); out = {}
for who, text in dict.fromkeys(L):
    tel = who == 'Elif*'; who = who.strip('*'); v, tempo, perde = KADRO[who]; bagir = '!' in text and who != 'Telsiz'; soz = text
    for a, b in OKU: soz = soz.replace(a, b)
    soz = soz.strip(' ,'); al = []
    ton = perde * (1.03 if bagir else 1); st = t.get_voice_style(v)
    def soyle(hiz, adim):
        w = np.squeeze(t.synthesize(soz, voice_style=st, lang='tr', total_steps=adim, speed=hiz)[0]); k = np.where(np.abs(w) > .008)[0]
        return w[max(0, k[0] - 1100):k[-1] + 4400]
    hedef = len(text) / (tempo + (2.4 if bagir else 0) - (1.6 if len(text) < 26 else 0)) + .12 * len(re.findall(r'[.!?] ', text)); hiz = 1.0
    for _ in range(2): hiz = float(np.clip(hiz * len(soyle(hiz, 3)) / sr / ton / hedef, .7, 1.3))
    al = [soyle(hiz, 14) for _ in range(3)]
    w = sorted(al, key=len)[1]; ad = 'v_' + who.lower().replace('ı', 'i') + '_' + hashlib.md5((who + text).encode()).hexdigest()[:6]
    with tempfile.TemporaryDirectory() as d:
        sf.write(d + '/a.wav', w, sr); fx = TELSIZ if who in ('Telsiz', 'Yayın') else TELEFON if tel else TEMIZ
        subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-i', d + '/a.wav', '-af', f'asetrate={int(sr * ton)},aresample=44100,{fx},loudnorm=I=-17:TP=-1.5:LRA=7,aresample=44100,afade=t=in:d=0.01', '-ac', '1', '-b:a', '96k', str(SND / (ad + '.mp3'))], check=True)
        subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-i', str(SND / (ad + '.mp3')), d + '/b.wav'], check=True); x, r = sf.read(d + '/b.wav')
    n = r // 25; e = np.array([np.sqrt((x[i:i + n] ** 2).mean()) for i in range(0, len(x), n)]); e = np.clip(e / np.percentile(e, 92) * 8, 0, 9).astype(int); out[text] = [ad, round(len(x) / r, 2), ''.join(map(str, e))]
    print(f'{who:7}{len(x) / r:5.2f} sn {len(text) / (len(x) / r):5.1f} harf/sn hız {hiz:.2f} alımlar {[round(len(a) / sr, 2) for a in al]}  {text}', flush=True)
for f in SND.glob('v_*.mp3'):
    if f.stem not in {v[0] for v in out.values()}: f.unlink()
(KOK / 'src/sesler.js').write_text('// tools/ses/uret.py üretir: replik -> [dosya, süre, saniyede 25 ağız açıklığı]\nexport const SES = ' + json.dumps(out, ensure_ascii=False, indent=0) + ';\n')
