// Silah, zombi, adım ve helikopter sesleri gerçek kayıt (CC0); küçük mekanik sesler ve rüzgâr WebAudio ile üretilir.
import { rand, clamp } from './util.js';
import { SES } from './sesler.js';
const GUNS = {
  pistol: { n: 4, g: 1.05, wet: .12, low: [120, 44, .1, .5], snap: [3600, .02, .14], act: [2500, .035, .5], duck: .5 },
  rifle: { n: 4, g: 1.35, wet: .2, low: [78, 27, .26, .9], snap: [2600, .03, .2], duck: .32 },
  maya: { g: .9, wet: .3, low: [100, 36, .14, .6], snap: [2300, .03, .12] },
  polis: { g: .8, wet: .3, low: [180, 70, .08, .3], snap: [4300, .02, .15] },
  sus: { g: .75, wet: .12, low: [190, 80, .06, .28], snap: [5200, .02, .05], act: [2500, .045, .8] },
  tsus: { g: .95, wet: .22, low: [110, 40, .16, .6], snap: [3000, .03, .08], echo: [[.2, .08]] },
};
export class Sound {
  constructor() { this.on = false; this.b = {}; this.loops = {}; const N = this.names = ['pistol0', 'pistol1', 'pistol2', 'pistol3', 'rifle0', 'rifle1', 'rifle2', 'rifle3', 'maya0', 'maya1', 'polis0', 'polis1', 'sus0', 'sus1', 'tsus0', 'tsus1', 'heli', 'engine', 'amb', 'door', 'glass', 'boom', 'tema', 'gerilim', 'kesif', 'savas', ...Array.from({ length: 24 }, (_, i) => 'z' + (i + 1)), ...Array.from({ length: 6 }, (_, i) => 'step' + i), ...Object.values(SES).map(v => v[0])]; this.raw = Promise.all(N.map(n => fetch(import.meta.env.BASE_URL + 'assets/snd/' + n + '.mp3').then(r => r.arrayBuffer()).catch(() => null))); }
  play(n, { pos, g = 1, rate = 1, wet = .2, loop = false, at = 0, lp, bus } = {}) { if (!this.on || !this.b[n]) return null; const s = this.c.createBufferSource(); s.buffer = this.b[n]; s.playbackRate.value = rate; s.loop = loop; const o = this.out(pos, wet, bus); o.gain.value = g; if (lp) { const f = this.c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; s.connect(f).connect(o); } else s.connect(o); s.start(0, at); return { s, o, stop: (t = .3) => { const c = this.c.currentTime; o.gain.cancelScheduledValues(c); o.gain.setValueAtTime(o.gain.value, c); o.gain.linearRampToValueAtTime(0, c + t); s.stop(c + t + .05); } }; }
  music(n, vol = .5, fade = 2) { if (!this.on) { this.want = [n, vol, fade]; return; } this.mv = vol; if (this.fg) vol = 0; /* saldırı müziği sürüyor: altta sessizce hazır bekler */ if (this.mn === n) { this.m?.o.gain.linearRampToValueAtTime(vol, this.c.currentTime + fade); return; } this.m?.stop(fade); this.mn = n; this.m = null; if (!n) return; this.m = this.play(n, { g: 0, wet: 0, loop: n !== 'tema', bus: this.mbus }); if (this.m) { const o = this.m.o.gain, t = this.c.currentTime; o.setValueAtTime(0, t); o.linearRampToValueAtTime(vol, t + fade); } }
  // Saldırı müziği: k tehdidin büyüklüğü (0-1). Tehdit arttıkça süzgeç açılır ve ses yükselir; 0 olunca önceki müziğe dönülür.
  fight(k, fade = 3) {
    if (!this.on || !this.b.savas) return; const c = this.c, t = c.currentTime, set = (p, v, d) => { p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(v, t + d); };
    if (k <= 0) { if (!this.fg) return; this.fg.p.stop(fade); this.fg = null; if (this.m) set(this.m.o.gain, this.mv ?? .3, fade + 1); return; }
    if (!this.fg) { const f = c.createBiquadFilter(), v = c.createGain(); f.type = 'lowpass'; f.frequency.value = 700; v.gain.value = .3; f.connect(v).connect(this.mbus); this.fg = { f, v, p: this.play('savas', { g: 0, wet: 0, loop: true, bus: f }) }; set(this.fg.p.o.gain, 1, .35); if (this.m) set(this.m.o.gain, 0, .8); this.boom(); }
    this.fg.f.frequency.setTargetAtTime(500 * 32 ** k, t, .4); this.fg.v.gain.setTargetAtTime(.3 + .32 * k, t, .4);
  }
  boom() { const o = this.out(null, .5); this.tone(o, { dur: 1.1, f: 74, f2: 27, g: .8 }); this.burst(o, { dur: .5, f: 300, f2: 70, type: 'lowpass', g: .8 }); }
  // Kalabalığın geldiğini haber veren uzak çığlıklar
  scream(p) { if (!this.on) return; for (let i = 0; i < 5; i++) setTimeout(() => this.on && this.play('z' + [1, 8, 12, 14, 20][i], { pos: p && { x: p.x + rand(-6, 6), y: 2, z: p.z + rand(-6, 6) }, g: p ? 7 : .5, rate: rand(1.05, 1.4), wet: 1.6 }), i * rand(90, 260)); }
  // Araba: ateşleme darbelerinden kurulan iki motor kaydı (düşük ve yüksek devir), yol uğultusu ve lastik çığlığı
  engineBuf(rpm, cyl = 6) {
    const c = this.c, sr = c.sampleRate, cyc = 120 / rpm, n = 14, L = Math.round(cyc * n * sr), b = c.createBuffer(1, L, sr), d = b.getChannelData(0), R = [[84, 26, 1], [173, 40, .7], [355, 70, .42], [720, 130, .2]], amp = Array.from({ length: cyl }, () => rand(.78, 1.1));
    for (let k = 0; k < n * cyl; k++) { const s = (k / cyl + rand(-.006, .006)) * cyc * sr | 0, a = amp[k % cyl] * rand(.9, 1.08), len = Math.min(L, sr * .09 | 0); let lp = 0; for (let i = 0; i < len; i++) { const t = i / sr; lp += ((Math.random() * 2 - 1) - lp) * .3; let v = lp * Math.exp(-t * 130) * .7; for (const [f, q, g] of R) v += Math.sin(6.2832 * f * t) * Math.exp(-t * q) * g; d[(s + i + L) % L] += v * a * Math.min(1, t * 1800); } }
    let m = 0; for (const x of d) m = Math.max(m, Math.abs(x)); for (let i = 0; i < L; i++) d[i] = Math.tanh(d[i] / m * 1.7); return { b, rpm };
  }
  engines() { return this.eb ??= [this.engineBuf(1300), this.engineBuf(3400)]; }
  car() {
    if (!this.on) return null; const c = this.c, E = this.engines(), bus = c.createGain(), lp = c.createBiquadFilter(), g = [], src = []; lp.type = 'lowpass'; lp.frequency.value = 700; lp.connect(bus); bus.gain.value = 0; bus.connect(this.master); for (const e of E) { const s = c.createBufferSource(), v = c.createGain(); s.buffer = e.b; s.loop = true; v.gain.value = 0; s.connect(v).connect(lp); s.start(); src.push(s); g.push(v); }
    const nz = (type, f, q) => { const s = this.src(true), b = c.createBiquadFilter(), v = c.createGain(); b.type = type; b.frequency.value = f; b.Q.value = q; v.gain.value = 0; s.connect(b).connect(v).connect(bus); s.start(0, Math.random()); src.push(s); return { b, v }; }, road = nz('lowpass', 240, .6), wind = nz('bandpass', 900, .5), sk = nz('bandpass', 1050, 9), sk2 = nz('bandpass', 1630, 12); bus.gain.linearRampToValueAtTime(1, c.currentTime + .25);
    const to = (p, v, k = .04) => p.setTargetAtTime(v, c.currentTime, k); return {
      set: (rpm, load, v, slip) => { E.forEach((e, i) => to(src[i].playbackRate, rpm / e.rpm, .03)); const h = clamp((rpm - 1500) / 1700, 0, 1), a = .26 + .3 * load; to(g[0].gain, a * Math.cos(h * 1.571)); to(g[1].gain, a * Math.sin(h * 1.571)); to(lp.frequency, 380 + rpm * .28 + load * 1900); to(road.v.gain, Math.min(.5, v * .017)); to(wind.v.gain, Math.min(.12, v * v * .00014)); to(sk.v.gain, slip * .95, .05); to(sk2.v.gain, slip * .7, .05); to(sk.b.frequency, 900 + slip * 260 + Math.sin(c.currentTime * 21) * 40, .02); },
      stop: () => { to(bus.gain, 0, .15); for (const s of src) s.stop(c.currentTime + .9); } };
  }
  crash(p, k) { if (!this.on) return; const o = this.out(p, .3); this.tone(o, { dur: .2, f: 82, f2: 34, g: 1.4 * k }); this.burst(o, { dur: .32, f: 900, f2: 220, type: 'lowpass', g: 2 * k }); for (const f of [410, 660, 1130, 1870]) this.tone(o, { dur: rand(.12, .4), f: f * rand(.95, 1.05), g: .16 * k, type: 'triangle' }); if (k > .7) this.play('glass', { pos: p, g: .9 * k, rate: rand(.85, 1.1) }); }
  // Replik: konuşan kişi sahnedeyse sesi onun yerinden gelir, müzik o sırada biraz kısılır.
  talk(text, pos) {
    const v = SES[text]; this.voice?.stop(.08); this.voice = null; if (!v || !this.on || !this.b[v[0]]) return null; const c = this.c, d = v[1], s = c.createBufferSource(), g = c.createGain(), w = c.createGain(); s.buffer = this.b[v[0]]; g.gain.value = 1.15; w.gain.value = pos ? .16 : .05; let e = g; s.connect(g);
    if (pos) { const p = e = c.createPanner(); p.panningModel = 'HRTF'; p.refDistance = 7; p.rolloffFactor = .7; p.setPosition(pos.x, (pos.y ?? 0) + 1.6, pos.z); g.connect(p); } e.connect(this.master); e.connect(w).connect(this.rev); s.start();
    const m = this.mbus.gain, T = c.currentTime; m.cancelScheduledValues(T); m.setValueAtTime(m.value, T); m.linearRampToValueAtTime(.5, T + .2); m.setValueAtTime(.5, T + d); m.linearRampToValueAtTime(1, T + d + .9);
    return this.voice = { s, d, env: v[2], stop: (t = .1) => { const q = c.currentTime; g.gain.cancelScheduledValues(q); g.gain.setValueAtTime(g.gain.value, q); g.gain.linearRampToValueAtTime(0, q + t); s.stop(q + t + .02); } };
  }
  loop(id, n, o) { if (this.loops[id] || !this.on) return this.loops[id]; return this.loops[id] = this.play(n, { ...o, loop: true }); }
  endLoop(id, t = 1) { this.loops[id]?.stop(t); delete this.loops[id]; }
  volume(v) { this.vol = v; if (this.on) this.master.gain.value = v; }
  silence() { for (const k in this.loops) this.endLoop(k, .4); this.voice?.stop(.2); this.voice = null; }
  start() {
    if (this.on) { this.c.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; const c = this.c = new C(); this.on = true;
    this.master = c.createGain(); this.master.gain.value = this.vol ?? .8; const comp = c.createDynamicsCompressor(); comp.threshold.value = -10; comp.ratio.value = 4; comp.attack.value = .006; comp.release.value = .16; this.master.connect(comp).connect(c.destination); this.mbus = c.createGain(); this.dk = c.createGain(); this.mbus.connect(this.dk).connect(this.master);
    const n = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ir = c.createBuffer(2, c.sampleRate * 1.9, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const q = ir.getChannelData(ch); for (let i = 0; i < q.length; i++) { const t = i / c.sampleRate; q[i] = (Math.random() * 2 - 1) * Math.exp(-t * 3.6) * (t < .02 ? .2 : 1); } for (const [t, g] of [[.09, .8], [.16, .6], [.27, .45]]) q[(t * (1 + ch * .07) * c.sampleRate) | 0] += g * 6; }
    this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = .5; this.rev.connect(rg).connect(this.master);
    // rüzgâr + uzak şehir uğultusu
    const w = this.src(true), f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 260; f.Q.value = .5; const g = c.createGain(); g.gain.value = .06; w.connect(f).connect(g).connect(this.master); w.start(); const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = .09; lg.gain.value = .03; l.connect(lg).connect(g.gain); l.start();
    this.engines(); /* ilk binişte takılmasın */ this.heart = 0; this.amb = null;
    this.ready = this.raw.then(l => Promise.all(l.map((a, i) => a && c.decodeAudioData(a).then(b => { this.b[this.names[i]] = b; }, () => {})))).then(() => { this.play('amb', { g: .22, wet: 0, loop: true, bus: this.dk }); if (this.want) this.music(...this.want); });
  }
  src(loop) { const s = this.c.createBufferSource(); s.buffer = this.noise; s.loop = !!loop; return s; }
  listener(p, f) { if (!this.on) return; const l = this.c.listener; if (l.positionX) { l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z; l.forwardX.value = f.x; l.forwardY.value = f.y; l.forwardZ.value = f.z; } else { l.setPosition(p.x, p.y, p.z); l.setOrientation(f.x, f.y, f.z, 0, 1, 0); } }
  out(pos, wet = .2, bus = this.master) { const g = this.c.createGain(); if (pos) { const p = this.c.createPanner(); p.panningModel = 'HRTF'; p.refDistance = 2.5; p.rolloffFactor = 1.3; p.setPosition(pos.x, pos.y ?? 1.5, pos.z); g.connect(p); p.connect(this.master); if (wet) { const w = this.c.createGain(); w.gain.value = wet; p.connect(w).connect(this.rev); } } else { g.connect(bus); if (wet) { const w = this.c.createGain(); w.gain.value = wet; g.connect(w).connect(this.rev); } } return g; }
  burst(o, { t = 0, dur = .1, f = 1000, q = .7, type = 'bandpass', g = 1, f2, a = .001 }) { const c = this.c, T = c.currentTime + t, s = this.src(), b = c.createBiquadFilter(), e = c.createGain(); b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, T); if (f2) b.frequency.exponentialRampToValueAtTime(f2, T + dur); e.gain.setValueAtTime(0, T); e.gain.linearRampToValueAtTime(g, T + a); e.gain.exponentialRampToValueAtTime(.0008, T + dur); s.connect(b).connect(e).connect(o); s.start(T, Math.random()); s.stop(T + dur + .02); }
  tone(o, { t = 0, dur = .1, f = 200, f2, g = .5, type = 'sine' }) { const c = this.c, T = c.currentTime + t, s = c.createOscillator(), e = c.createGain(); s.type = type; s.frequency.setValueAtTime(f, T); if (f2) s.frequency.exponentialRampToValueAtTime(f2, T + dur); e.gain.setValueAtTime(g, T); e.gain.exponentialRampToValueAtTime(.0008, T + dur); s.connect(e).connect(o); s.start(T); s.stop(T + dur + .02); }
  // Her silahın kendi kaydı ve kendi katmanları vardır: tabanca kuru ve tok, tüfek derin ve uzun yankılı, Maya'nın .45'liği ağır, polisinki ince.
  shot(kind = 'pistol', pos) {
    if (!this.on) return; const W = GUNS[kind], n = kind + (this.gi = ((this.gi || 0) + 1 + (Math.random() * ((W.n || 2) - 1) | 0)) % (W.n || 2)); /* silah sesi öne çıksın: müzik ve ortam bir an geri çekilir */ if (!pos && W.duck) { const q = this.dk.gain, t = this.c.currentTime; q.cancelScheduledValues(t); q.setValueAtTime(W.duck, t); q.setTargetAtTime(1, t + .09, .22); } if (this.b[n]) this.play(n, { pos, g: W.g * (pos ? 2 : 1), rate: rand(.975, 1.025), wet: W.wet }); const o = this.out(pos, W.wet * .6); this.tone(o, { dur: W.low[2], f: W.low[0], f2: W.low[1], g: W.low[3] }); this.burst(o, { dur: W.snap[1], f: W.snap[0], q: .4, type: 'highpass', g: W.snap[2] });
    if (W.echo) for (const [t, g] of W.echo) this.burst(this.out(pos, .7), { t, dur: .5, f: 620, f2: 170, q: .5, type: 'lowpass', g, a: .03 }); if (W.act) this.metal(W.act, .04, pos ? .1 : .3);
  }
  click(t = 0, f = 2200, g = .3) { if (!this.on) return; const o = this.out(null, .06); this.burst(o, { t, dur: .035, f, q: 3, g }); this.tone(o, { t, dur: .03, f: f * .55, g: g * .22, type: 'square' }); }
  // Metal parça sesi: vuruş gürültüsü ve birbirine tam uymayan çınlamalar
  metal([f, dur, body], t = 0, g = .4) { if (!this.on) return; const o = this.out(null, .1); this.burst(o, { t, dur: .022, f: f * 1.6, q: .9, g: g * 1.3 }); this.burst(o, { t: t + .004, dur: dur * .8, f: f * .45, q: 1.2, g: g * body }); for (const [k, a] of [[1, .2], [1.47, .13], [2.09, .09], [2.76, .05]]) this.tone(o, { t, dur: dur * (1.2 - k * .2), f: f * k * rand(.985, 1.015), g: g * a }); }
  slide(t, f, f2, dur, g) { if (!this.on) return; this.burst(this.out(null, .06), { t, dur, f, f2, q: 1.6, g, a: dur * .3 }); }
  reload(k, w = 'pistol') {
    if (!this.on) return; if (w === 'rifle') { ({ out: () => { this.metal([720, .09, 1.2], 0, .45); }, in: () => { this.metal([620, .1, 1.4], 0, .55); }, rack: () => { this.bolt('up'); this.bolt('back', .12); this.bolt('home', .34); }, up: () => { this.slide(0, 500, 900, .16, .25); this.metal([540, .1, 1.5], .13, .4); }, down: () => { this.slide(0, 900, 400, .18, .25); this.metal([480, .09, 1.5], .1, .35); } })[k](); return; }
    ({ out: () => { this.metal([1900, .05, .7], 0, .4); this.slide(.03, 1500, 800, .12, .3); }, in: () => { this.slide(0, 900, 1700, .07, .3); this.metal([1350, .06, 1.1], .06, .55); }, rack: () => { this.slide(0, 1400, 2600, .1, .4); this.metal([2300, .05, .8], .13, .6); }, up: () => { this.slide(0, 700, 1300, .12, .2); this.metal([2100, .045, .6], .1, .3); }, down: () => { this.metal([1500, .05, .8], 0, .3); this.slide(.03, 1200, 500, .14, .2); } })[k]();
  }
  // Tüfeğin mekanizması: kol kalkar, geri çekilir, kapanır; mermi tek tek oturur
  bolt(k, t = 0) { if (!this.on) return; ({ up: () => { this.metal([980, .06, 1], t, .45); }, back: () => { this.slide(t, 700, 1500, .13, .4); this.metal([760, .1, 1.3], t + .1, .5); }, home: () => { this.slide(t, 1500, 800, .1, .4); this.metal([640, .11, 1.5], t + .08, .6); this.metal([1150, .05, .9], t + .17, .4); }, round: () => { this.slide(t, 800, 1300, .05, .25); this.metal([1500, .05, 1], t + .04, .45); } })[k](); }
  shell(p) { if (!this.on) return; const o = this.out(p, .1); const f = rand(3600, 5200); this.tone(o, { dur: .09, f, g: .16 }); this.tone(o, { dur: .06, f: f * 1.51, g: .08 }); }
  hit(p, head) { if (!this.on) return; const o = this.out(p, .1); this.burst(o, { dur: .09, f: 700, f2: 180, type: 'lowpass', g: 1.9 }); this.burst(o, { t: .015, dur: head ? .22 : .12, f: head ? 1500 : 900, q: 1.4, g: head ? 1.5 : .8 }); if (head) this.tone(o, { dur: .07, f: 420, f2: 90, g: .8, type: 'triangle' }); }
  impact(p, metal) { if (!this.on) return; const o = this.out(p, .3); if (metal) { const f = rand(1400, 2600); this.tone(o, { dur: .28, f, f2: f * .93, g: .4, type: 'triangle' }); this.burst(o, { dur: .05, f: 4500, g: .8 }); } else this.burst(o, { dur: .11, f: 1300, f2: 400, g: 1.2 }); }
  step(run, pos) { if (!this.on) return; const n = 'step' + ((this.sk = ((this.sk || 0) + 1 + (Math.random() * 2 | 0)) % 6)); if (this.b[n]) { this.play(n, { pos, g: run ? .5 : .28, rate: rand(.9, 1.1), wet: .08 }); return; } const o = this.out(null, .08); this.burst(o, { dur: .075, f: rand(260, 420), type: 'lowpass', g: run ? .42 : .24 }); this.burst(o, { t: .015, dur: .06, f: rand(2200, 3400), q: .8, g: run ? .08 : .045 }); }
  thud(p) { if (!this.on) return; const o = this.out(p, .15); this.tone(o, { dur: .16, f: 95, f2: 38, g: 1 }); this.burst(o, { dur: .13, f: 420, type: 'lowpass', g: .9 }); }
  groan(p, kind = 0, pitch = 1) {
    if (!this.on) return; const T0 = this.c.currentTime; this.gq = (this.gq || []).filter(t => t > T0); if (this.gq.length > (kind ? 11 : 6)) return; this.gq.push(T0 + 1.1); /* kalabalıkta sesler çamura dönmesin */ { const a = kind === 2 ? [4, 6, 7, 10, 18, 21] : kind ? [1, 2, 8, 12, 14, 15, 20] : [9, 13, 16, 17, 19, 22, 23]; if (this.b.z1) { this.play('z' + a[(Math.random() * a.length) | 0], { pos: p, g: kind ? 1.25 : .7, rate: (pitch > 1.3 ? 1.22 : pitch) * rand(.8, .98), wet: .35 }); return; } } const c = this.c, T = c.currentTime, dur = kind === 2 ? .75 : rand(.9, 2), o = this.out(p, .35), e = c.createGain(), f0 = rand(62, 92) * pitch * (kind ? 1.45 : 1);
    e.gain.setValueAtTime(0, T); e.gain.linearRampToValueAtTime(kind ? .85 : .5, T + dur * .2); e.gain.exponentialRampToValueAtTime(.001, T + dur);
    const mix = c.createGain(); for (const d of [1, 1.013, .503]) { const s = c.createOscillator(); s.type = 'sawtooth'; s.frequency.setValueAtTime(f0 * d, T); for (let k = 1; k < 8; k++) s.frequency.linearRampToValueAtTime(f0 * d * rand(.82, 1.22) * (kind ? 1.2 : 1 - k * .03), T + dur * k / 7); s.connect(mix); s.start(T); s.stop(T + dur); }
    const am = c.createGain(), lfo = c.createOscillator(), lg = c.createGain(); am.gain.value = .55; lfo.type = 'sawtooth'; lfo.frequency.value = rand(19, 32); lg.gain.value = .45; lfo.connect(lg).connect(am.gain); lfo.start(T); lfo.stop(T + dur); mix.connect(am);
    const br = this.src(), bg = c.createGain(); bg.gain.value = kind ? 1.2 : .7; br.connect(bg).connect(am); br.start(T, Math.random()); br.stop(T + dur);
    for (const [f, q, g] of [[rand(420, 640), 5, 1], [rand(900, 1250), 7, .6], [2500, 6, .28]]) { const b = c.createBiquadFilter(), bg2 = c.createGain(); b.type = 'bandpass'; b.frequency.setValueAtTime(f, T); b.frequency.linearRampToValueAtTime(f * rand(.7, 1.25), T + dur); b.Q.value = q; bg2.gain.value = g; am.connect(b).connect(bg2).connect(e); } e.connect(o);
  }
  whoosh() { if (!this.on) return; const o = this.out(null, .1); this.burst(o, { dur: .22, f: 500, f2: 1900, q: 1.1, g: .5, a: .08 }); }
  static(d = 1, g = .12) { if (!this.on) return; const o = this.out(null, 0); this.burst(o, { dur: d, f: 2400, q: .6, g, a: .02 }); this.burst(o, { dur: .06, f: 1200, q: 4, g: g * 3 }); }
  hurt() { if (!this.on) return; const o = this.out(null, .1); this.tone(o, { dur: .2, f: 130, f2: 60, g: .9 }); this.burst(o, { dur: .16, f: 600, type: 'lowpass', g: 1.1 }); }
  beat(dt, hp) { if (!this.on || hp > 40) return; this.heart -= dt; if (this.heart <= 0) { this.heart = clamp(hp / 55, .45, .9); const o = this.out(null, 0); this.tone(o, { dur: .13, f: 58, f2: 38, g: .8 }); this.tone(o, { t: .17, dur: .11, f: 52, f2: 36, g: .55 }); } }
  sting() { if (!this.on) return; const o = this.out(null, .8); for (const f of [55, 58.3, 82.4]) this.tone(o, { dur: 2.6, f, f2: f * .97, g: .2, type: 'sawtooth' }); }
}
