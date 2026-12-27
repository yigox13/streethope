// Saldırı müziği: koddan üretilir, 27,8 saniyelik kesintisiz döngü. Kullanım: node tools/ses/savas.mjs cikis.wav
import fs from 'node:fs'; const SR = 44100, BPM = 138, B = 60 / BPM, BARS = 16, LEN = BARS * 4 * B, TAIL = 3.5; let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const N = (LEN + TAIL) * SR | 0, mk = () => [new Float32Array(N), new Float32Array(N)], hz = m => 440 * 2 ** ((m - 69) / 12), dr = mk(), bs = mk(), st = mk(), hi = mk();
const add = (b, t, d, f, pan = 0) => { const s = t * SR | 0, n = d * SR | 0; for (let i = 0; i < n && s + i < N; i++) { const v = f(i / SR, i); b[0][s + i] += v * (1 - pan) * .7; b[1][s + i] += v * (1 + pan) * .7; } };
// büyük davul: alçalan sinüs, deri gürültüsü ve tok gövde
const drum = (t, v, f0 = 52, pan = 0) => { let l = 0, p = 0; add(dr, t, .9, T => { p += 6.2832 * (f0 + 95 * Math.exp(-T * 38)) / SR; l += ((rnd() * 2 - 1) - l) * .16; return (Math.tanh(Math.sin(p) * 1.8) * Math.exp(-T * 6) + l * Math.exp(-T * 30) * 1.5) * v; }, pan); };
const clang = (t, v, pan) => { const fs = [311, 467, 733, 1187, 1741, 2673].map(f => f * (1 + rnd() * .02)); add(dr, t, 1.1, T => fs.reduce((a, f, i) => a + Math.sin(6.2832 * f * T + i) * Math.exp(-T * (5 + i * 2.2)) / (1 + i * .5), 0) * v * .3 + (rnd() * 2 - 1) * Math.exp(-T * 70) * v * .6, pan); };
const hat = (t, v, pan) => { let a = 0; add(dr, t, .07, T => { const x = rnd() * 2 - 1, y = x - a; a = x; return y * Math.exp(-T * 75) * v; }, pan); };
// bozuk bas ve sert yaylılar: süzgeçli testere dişi
const saw = (b, t, d, m, v, cut, drive, pan = 0, det = .06) => { const f = [-det, 0, det].map(x => hz(m + x)), ph = f.map(() => rnd()); let l1 = 0, l2 = 0; add(b, t, d, T => { let x = 0; for (let i = 0; i < 3; i++) { ph[i] = (ph[i] + f[i] / SR) % 1; x += ph[i] * 2 - 1; } const c = Math.min(.9, cut * (.35 + .65 * Math.exp(-T * 9))); l1 += (x * .4 - l1) * c; l2 += (l1 - l2) * c; return Math.tanh(l2 * drive) * v * Math.min(1, T * 260) * Math.min(1, (d - T) * 60); }, pan); };
const root = [26, 26, 26, 27, 26, 26, 29, 27, 26, 26, 31, 30, 26, 29, 27, 25];
for (let k = 0; k < BARS; k++) {
  const t = k * 4 * B, r = root[k], hot = k >= 8, end = k % 4 === 3;
  for (const [q, v] of [[0, 1], [.75, .5], [1.5, .75], [2, .95], [2.75, .55], [3.25, .5], [3.5, .8]]) drum(t + q * B, v, 50); if (hot) for (const q of [.5, 1, 2.5, 3]) drum(t + q * B, .42, 88, q % 1 ? .4 : -.4);
  if (end) for (let i = 0; i < 8; i++) drum(t + (2 + i * .25) * B, .4 + i * .07, 70 + i * 5, i % 2 ? .5 : -.5); clang(t + B, .34, .3); clang(t + 3 * B, .42, -.3); for (let i = 0; i < 16; i++) hat(t + i * B / 4, i % 4 === 2 ? .22 : .1, i % 2 ? .35 : -.35);
  for (let i = 0; i < 16; i++) { if (i % 8 === 7 && !hot) continue; saw(bs, t + i * B / 4, B / 4 * .92, r + (i % 16 === 14 ? 1 : i % 8 === 6 ? 12 : 0), i % 4 ? .5 : .72, .12, 3.2); }
  const fig = [0, 0, 3, 0, 1, 0, 6, 1]; for (let i = 0; i < 8; i++) { const m = r + 36 + fig[(i + (k % 2) * 2) % 8]; saw(st, t + i * B / 2, B / 2 * .6, m, .36, .3, 1.7, -.45); if (hot) saw(st, t + i * B / 2 + B / 4, B / 4 * .7, m + (i % 3 ? 12 : 13), .25, .36, 1.6, .45); }
}
// tiz uyumsuz küme: titreyerek yükselir
for (const [k, d, ns] of [[0, 4, [74, 75]], [4, 4, [74, 75, 80]], [8, 4, [77, 78, 83]], [12, 4, [80, 81, 86, 87]]]) for (const m of ns) for (const c of [-.09, .08]) { const f = hz(m + c), D = d * 4 * B; let p = rnd(), l = 0; add(hi, k * 4 * B, D, T => { p = (p + f * (1 + .004 * Math.sin(T * 37 + m)) / SR) % 1; l += ((p * 2 - 1) - l) * .22; const u = T / D; return l * u * u * (.55 + .45 * Math.sin(6.2832 * T / (B / 4))) * .13 * Math.min(1, (D - T) * 25); }, c * 7); }
// yankı ve birleştirme: basın davula yer açması için kısa kısılma
const rev = (b, wet) => { const D = [1557, 1617, 1491, 1422, 1277, 1356].map(x => x * 2.1 | 0); for (let c = 0; c < 2; c++) { const q = D.map(d => ({ d: new Float32Array(d + c * 53), p: 0, l: 0 })), dry = b[c].slice(); for (let i = 0; i < N; i++) { let s = 0; for (const e of q) { const y = e.d[e.p]; e.l += (y - e.l) * .4; e.d[e.p] = dry[i] * .13 + e.l * .8; e.p = (e.p + 1) % e.d.length; s += y; } b[c][i] = dry[i] + s * wet; } } };
rev(dr, .5); rev(st, .6); rev(hi, .8); const L = LEN * SR | 0, out = mk().map(() => new Float32Array(L));
for (let c = 0; c < 2; c++) for (let i = 0; i < N; i++) { const T = (i / SR) % (2 * B), d = 1 - .45 * Math.exp(-T * 9); out[c][i % L] += dr[c][i] * .85 + bs[c][i] * .62 * d + st[c][i] * .8 * d + hi[c][i]; }
for (const c of out) for (let i = 0; i < L; i++) c[i] = Math.tanh(c[i] * .95); const o = Buffer.alloc(44 + L * 4); o.write('RIFF', 0); o.writeUInt32LE(36 + L * 4, 4); o.write('WAVEfmt ', 8); o.writeUInt32LE(16, 16); o.writeUInt16LE(1, 20); o.writeUInt16LE(2, 22); o.writeUInt32LE(SR, 24); o.writeUInt32LE(SR * 4, 28); o.writeUInt16LE(4, 32); o.writeUInt16LE(16, 34); o.write('data', 36); o.writeUInt32LE(L * 4, 40);
for (let i = 0; i < L; i++) for (let c = 0; c < 2; c++) o.writeInt16LE(out[c][i] * 30000 | 0, 44 + i * 4 + c * 2); fs.writeFileSync(process.argv[2], o); console.log((L / SR).toFixed(2) + ' sn');
