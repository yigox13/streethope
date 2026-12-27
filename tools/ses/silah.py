# Silah sesleri: The Free Firearm Sound Library (CC0) kayıtlarından katmanlanır.
# Yakın mikrofon patlamayı, orta mesafe mikrofonu gövdeyi ve havayı verir; sokak yankısı ve alt vuruş sonradan eklenir.
# Kullanım: python silah.py "<kütüphane klasörü>" <çıkış klasörü>
import sys, subprocess, numpy as np
from pathlib import Path
SR = 48000; LIB, OUT = map(Path, sys.argv[1:3]); rng = np.random.default_rng(5)
def al(f, t, d):
    r = subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-ss', str(max(0, t - .004)), '-t', str(d), '-i', str(LIB / f), '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(r, np.float32).reshape(-1, 2).astype(np.float64); return x / (np.abs(x).max() + 1e-9)
def hiz(x, k): n = int(len(x) / k); i = np.arange(n) * k; return np.stack([np.interp(i, np.arange(len(x)), x[:, c]) for c in (0, 1)], 1)
def suz(x, lo=0, hi=1e9):
    F = np.fft.rfft(x, axis=0); f = np.fft.rfftfreq(len(x), 1 / SR)[:, None]; g = 1 / np.sqrt(1 + (f / hi) ** 4)
    if lo: g = g * (f / lo) ** 2 / np.sqrt(1 + (f / lo) ** 4)
    return np.fft.irfft(F * g, len(x), axis=0)
def zarf(x, w=.012): e = np.sqrt(np.convolve((x ** 2).mean(1), np.ones(int(w * SR)) / int(w * SR), 'same')) + 1e-6; return e[:, None]
def doldur(x, k=.55): e = zarf(x); return x * (e / e.max()) ** -k * np.minimum(1, (e / e.max()) / .004)  # kuyruğu öne çıkaran yukarı sıkıştırma
def sokak(n, sn, parlak):
    ir = np.zeros((n, 2)); t = np.arange(n) / SR
    for c in (0, 1): ir[:, c] = rng.standard_normal(n) * np.exp(-t * 6.9 / sn) * np.minimum(1, t / .05) * .012
    for d, g in [(.062, .5), (.094, .42), (.148, .36), (.21, .3), (.305, .24), (.43, .18), (.61, .12), (.86, .07)]:
        for c in (0, 1): i = int((d * (1 + rng.uniform(-.06, .06))) * SR); w = int(.004 * SR * (1 + d * 6)); ir[i:i + w, c] += g * np.hanning(w) * rng.standard_normal(w) * .22
    return suz(ir, 90, parlak)
def kat(x, ir): n = len(x) + len(ir); m = 1 << int(np.ceil(np.log2(n))); return np.fft.irfft(np.fft.rfft(x, m, axis=0) * np.fft.rfft(ir, m, axis=0), m, axis=0)
def yap(ad, yakin, orta, sure, hizk, gov, alt, yan, parlak, sat):
    n = int(sure * SR); y = np.zeros((n, 2)); t = np.arange(n) / SR
    def koy(x, g, at=0.): i = int(at * SR); m = min(n - i, len(x)); y[i:i + m] += x[:m] * g
    a = hiz(al(*yakin, .5), hizk); koy(a, 1); koy(suz(a, 60, 900), .8)
    b = doldur(hiz(al(*orta, min(1.5, sure)), hizk)); b /= np.abs(b).max(); koy(b * np.minimum(1, np.arange(len(b)) / 40)[:, None], gov)
    f0, f1, d, g = alt; p = np.cumsum(f1 + (f0 - f1) * np.exp(-t / (d * .22))) / SR * 2 * np.pi; y += (np.sin(p) * np.exp(-t / d) * g * np.minimum(1, t / .0015))[:, None]
    y = np.tanh(y * sat) / np.tanh(sat); w = kat(y * np.exp(-t / .16)[:, None], sokak(int(min(sure, 2.2) * SR), 1.3, parlak))[:n]; y += w / np.abs(w).max() * yan
    y = np.tanh(suz(y, 32, 17000) * 1.25); y *= (np.minimum(1, (sure - t) / (sure * .35)) ** 1.5)[:, None]; y *= .93 / np.abs(y).max()
    q = subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-b:a', '160k', '-ar', '44100', str(OUT / f'{ad}.mp3')], input=y.astype(np.float32).tobytes()); assert q.returncode == 0
    r = lambda a, b: 20 * np.log10(np.sqrt(np.mean(y[int(a * SR):int(b * SR)] ** 2)) + 1e-9); print(ad, *(f'{r(*z):.0f}' for z in [(0, .02), (.05, .15), (.2, .4), (.6, 1)]))
P, PM, W, X, XM, M = '1911/A_42P.wav', '1911/A_34P.wav', 'Tikka/W_29P.wav', 'Walther PPQ/X_39P.wav', 'Walther PPQ/X_31P.wav', 'Mosin Nagant/M_26P.wav'
yakinT, ortaT = [(.941), (5.002)], [1.542, 6.655]
for i in range(4): yap(f'pistol{i}', (P, yakinT[i % 2]), (PM, ortaT[i // 2]), 1.7, [1, 1.02, .985, 1.035][i], .62, (150, 46, .075, .75), .30, 5200, 1.9)
for i in range(4): yap(f'rifle{i}', (W, [.577, 5.665][i % 2]), (M, [1.138, 6.105, 10.743, 1.138][i]), 2.6, [1, .98, 1.02, .965][i], .8, (110, 30, .15, 1.05), .46, 4200, 2.4)
for i in range(2): yap(f'maya{i}', (P, yakinT[i]), (PM, ortaT[i]), 1.7, [.93, .915][i], .7, (125, 40, .09, .7), .34, 4200, 1.9)
for i in range(2): yap(f'polis{i}', (X, [1.407, 6.444][i]), (XM, [1.085, 5.243][i]), 1.5, [1.02, 1.05][i], .55, (175, 60, .06, .5), .28, 6000, 1.7)
