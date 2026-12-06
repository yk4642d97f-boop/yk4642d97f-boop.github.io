import { rand } from '../core.js';

/**
 * 宋乐器程序化合成声部
 *  - 琵琶 / 古筝 / 古琴 / 阮：Karplus-Strong 物理拨弦（分数延迟精确调音，按需生成并缓存）
 *  - 笛 / 箫：谐波表 + 气声 + 颤音 + 打音 / 滑音
 *  - 笙：簧片和声垫底
 *  - 编钟 / 碰铃 / 玻璃：非谐分音
 *  - 锣（小锣上滑、大锣下滑）、钹、堂鼓 / 板鼓 / 大鼓、拍板、梆子
 *  - 风声、嗖声、噼啪、水花、冰裂、弹簧、木枢吱呀、鸟鸣、人群喝彩
 * 所有函数签名统一为 (eng, dest, t, ...)，dest(node) 负责把声部接到总线。
 */

// ---------------------------------------------------------------- 拨弦
const KS = {
  pipa: { t60: 1.2, maxDur: 1.7, bright: 0.95, S: 0.36, pick: 0.12, pickAmt: 0.85 },
  zheng: { t60: 2.3, maxDur: 2.8, bright: 0.7, S: 0.5, pick: 0.18, pickAmt: 0.6 },
  qin: { t60: 3.1, maxDur: 3.5, bright: 0.3, S: 0.5, pick: 0.3, pickAmt: 0.4 },
  ruan: { t60: 1.7, maxDur: 2.1, bright: 0.5, S: 0.5, pick: 0.22, pickAmt: 0.5 },
};

export function ksBuffer(eng, kind, freq) {
  const key = `${kind}:${freq.toFixed(2)}`;
  const hit = eng.ksCache.get(key);
  if (hit) return hit;
  const spec = KS[kind] || KS.zheng;
  const ctx = eng.ctx;
  const sr = ctx.sampleRate;
  const t60 = spec.t60 * Math.pow(220 / freq, 0.28);
  const dur = Math.min(spec.maxDur, t60 * 1.1 + 0.15);
  const len = Math.max(256, Math.floor(sr * dur));
  const out = new Float32Array(len);
  const period = sr / freq;
  const exLen = Math.max(2, Math.round(period));

  // 激励：一段被"指甲 / 拨片位置"梳状滤过的噪声
  const ex = new Float32Array(exLen);
  let lp = 0;
  for (let i = 0; i < exLen; i++) {
    lp += (Math.random() * 2 - 1 - lp) * spec.bright;
    ex[i] = lp;
  }
  const pk = Math.max(1, Math.round(spec.pick * period));
  for (let i = exLen - 1; i >= pk; i--) ex[i] -= spec.pickAmt * ex[i - pk];
  let mean = 0;
  for (let i = 0; i < exLen; i++) mean += ex[i];
  mean /= exLen;
  for (let i = 0; i < exLen; i++) ex[i] -= mean;

  // 反馈环：两点加权平均（损耗滤波）+ 线性插值的分数延迟，使整环延迟恰好一个周期
  const g = Math.exp(Math.log(0.001) / (t60 * freq));
  const S = spec.S;
  const D = period - (1 - S);
  for (let n = 0; n < len; n++) {
    let y = n < exLen ? ex[n] : 0;
    const pos = n - D;
    if (pos >= 1) {
      const i0 = Math.floor(pos);
      const f = pos - i0;
      const a0 = out[i0];
      const a1 = out[i0 + 1];
      const b0 = out[i0 - 1];
      const yD = a0 + (a1 - a0) * f;
      const yD1 = b0 + (a0 - b0) * f;
      y += g * (S * yD + (1 - S) * yD1);
    }
    out[n] = y;
  }
  let peak = 0;
  for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(out[i]));
  const norm = peak > 0 ? 0.85 / peak : 1;
  const fade = Math.floor(sr * 0.008);
  for (let i = 0; i < len; i++) {
    out[i] *= norm;
    if (i > len - fade) out[i] *= (len - i) / fade;
  }
  const buf = ctx.createBuffer(1, len, sr);
  buf.copyToChannel(out, 0);
  eng.ksCache.set(key, buf);
  return buf;
}

function panNode(eng, node, pan) {
  if (!pan) return node;
  const p = eng.ctx.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, pan));
  node.connect(p);
  return p;
}

/** 单次拨弦：支持滑入、按音（推弦）、揉弦与止音 */
export function pluck(eng, dest, t, freq, o = {}) {
  const ctx = eng.ctx;
  const buf = ksBuffer(eng, o.kind || 'zheng', freq);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const pr = src.playbackRate;
  pr.setValueAtTime(1, t);
  if (o.slideFrom) {
    pr.setValueAtTime(Math.pow(2, o.slideFrom / 1200), t);
    pr.linearRampToValueAtTime(1, t + (o.slideTime || 0.08));
  }
  if (o.bend) {
    const at = t + (o.bendAt ?? 0.12);
    pr.setValueAtTime(1, at);
    pr.linearRampToValueAtTime(Math.pow(2, o.bend / 1200), at + (o.bendTime ?? 0.14));
  }
  let end = t + buf.duration / Math.max(0.5, o.bend > 0 ? Math.pow(2, o.bend / 1200) : 1);
  if (o.vibrato) {
    const lfo = ctx.createOscillator();
    lfo.frequency.value = o.vibrato;
    const lg = ctx.createGain();
    lg.gain.setValueAtTime(0, t);
    lg.gain.linearRampToValueAtTime(0.011, t + 0.35);
    lfo.connect(lg);
    lg.connect(pr);
    lfo.start(t);
    lfo.stop(end);
  }
  const amp = ctx.createGain();
  const vel = o.vel ?? 0.6;
  amp.gain.setValueAtTime(vel, t);
  if (o.dur && o.damp) {
    amp.gain.setValueAtTime(vel, t + o.dur);
    amp.gain.setTargetAtTime(0.0001, t + o.dur, o.damp);
    end = Math.min(end, t + o.dur + o.damp * 7);
  }
  src.connect(amp);
  dest(panNode(eng, amp, o.pan));
  src.start(t);
  src.stop(end);
}

/** 琵琶轮指：同一根弦快速反复弹拨 */
export function tremolo(eng, dest, t, freq, dur, o = {}) {
  const rate = o.rate ?? 0.062;
  const vel = o.vel ?? 0.45;
  const n = Math.max(2, Math.floor(dur / rate));
  for (let i = 0; i < n; i++) {
    const tt = t + i * rate + (i ? rand(-0.004, 0.004) : 0);
    const swell = i === 0 ? 1 : 0.62 + 0.25 * Math.sin((i / n) * Math.PI);
    pluck(eng, dest, tt, freq, {
      kind: o.kind || 'pipa',
      vel: vel * swell * (i % 2 ? 0.86 : 1),
      dur: i === n - 1 ? Math.max(rate * 2, 0.25) : rate * 1.5,
      damp: i === n - 1 ? 0.18 : 0.025,
      pan: o.pan,
    });
  }
}

// ---------------------------------------------------------------- 吹管
export function flute(eng, dest, t, freq, dur, o = {}) {
  const ctx = eng.ctx;
  const kind = o.kind || 'dizi';
  const isXiao = kind === 'xiao';
  const vel = o.vel ?? 0.35;
  const osc = ctx.createOscillator();
  osc.setPeriodicWave(eng.waves[kind] || eng.waves.dizi);
  const f = osc.frequency;
  if (o.grace) {
    f.setValueAtTime(freq * Math.pow(2, o.grace / 12), t);
    f.setValueAtTime(freq, t + 0.05);
  } else if (o.scoop) {
    f.setValueAtTime(freq * 0.94, t);
    f.exponentialRampToValueAtTime(freq, t + 0.085);
  } else {
    f.setValueAtTime(freq, t);
  }
  if (o.slideTo) {
    f.setValueAtTime(freq, t + dur * 0.55);
    f.exponentialRampToValueAtTime(o.slideTo, t + dur);
  }
  const rel = isXiao ? 0.09 : 0.055;
  const end = t + dur + rel * 6;

  if (dur > 0.22 && o.vib !== 0) {
    const lfo = ctx.createOscillator();
    lfo.frequency.value = (isXiao ? 4.4 : 5.7) + rand(-0.3, 0.3);
    const lg = ctx.createGain();
    const depth = freq * (isXiao ? 0.009 : 0.012) * (o.vib ?? 1);
    lg.gain.setValueAtTime(0, t);
    lg.gain.setValueAtTime(0, t + Math.min(0.2, dur * 0.35));
    lg.gain.linearRampToValueAtTime(depth, t + Math.min(dur, 0.6));
    lfo.connect(lg);
    lg.connect(f);
    lfo.start(t);
    lfo.stop(end);
  }

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = isXiao ? 2500 : 6200;
  lp.Q.value = 0.3;
  const amp = ctx.createGain();
  const att = isXiao ? 0.09 : 0.04;
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.linearRampToValueAtTime(vel, t + att);
  amp.gain.setTargetAtTime(vel * 0.8, t + att, 0.16);
  amp.gain.setTargetAtTime(0.0001, t + Math.max(att + 0.01, dur), rel);
  osc.connect(lp);
  lp.connect(amp);

  // 气声与起音"噗"
  const ns = eng.noiseSource(eng.noise, true);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = Math.min(9000, freq * (isXiao ? 1.6 : 2.4));
  bp.Q.value = isXiao ? 0.9 : 1.4;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.0001, t);
  ng.gain.linearRampToValueAtTime(vel * (isXiao ? 0.4 : 0.55), t + 0.016);
  ng.gain.setTargetAtTime(vel * (isXiao ? 0.2 : 0.085), t + 0.02, 0.04);
  ng.gain.setTargetAtTime(0.0001, t + dur, rel);
  ns.connect(bp);
  bp.connect(ng);

  const out = ctx.createGain();
  amp.connect(out);
  ng.connect(out);
  dest(panNode(eng, out, o.pan));
  osc.start(t);
  osc.stop(end);
  ns.start(t, Math.random() * 2);
  ns.stop(end);
}

// ---------------------------------------------------------------- 笙
export function sheng(eng, dest, t, freqs, dur, o = {}) {
  const ctx = eng.ctx;
  const vel = (o.vel ?? 0.12) / Math.max(1, freqs.length * 1.3);
  const att = o.attack ?? 0.24;
  const rel = o.release ?? 0.45;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = o.cutoff ?? 2100;
  lp.Q.value = 0.4;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.linearRampToValueAtTime(vel, t + att);
  amp.gain.setValueAtTime(vel, t + Math.max(att + 0.01, dur));
  amp.gain.setTargetAtTime(0.0001, t + Math.max(att + 0.01, dur), rel / 3);
  const end = t + dur + rel * 2;
  for (const fq of freqs) {
    for (const det of [-5, 5]) {
      const osc = ctx.createOscillator();
      osc.setPeriodicWave(eng.waves.sheng);
      osc.frequency.value = fq;
      osc.detune.value = det + rand(-2, 2);
      osc.connect(lp);
      osc.start(t);
      osc.stop(end);
    }
  }
  lp.connect(amp);
  dest(panNode(eng, amp, o.pan));
}

// ---------------------------------------------------------------- 钟磬
const BELLS = {
  chime: [[1, 1, 1], [2.76, 0.32, 0.45], [5.4, 0.16, 0.28], [8.93, 0.07, 0.16]],
  bronze: [[0.5, 0.45, 1.25], [1, 1, 1], [1.19, 0.28, 0.75], [1.5, 0.22, 0.6], [2.0, 0.32, 0.5], [2.74, 0.14, 0.34], [3.76, 0.09, 0.22]],
  glass: [[1, 1, 1], [2.32, 0.42, 0.5], [4.25, 0.24, 0.3], [6.63, 0.12, 0.2]],
};

export function bell(eng, dest, t, freq, o = {}) {
  const ctx = eng.ctx;
  const parts = BELLS[o.kind || 'chime'];
  const decay = o.decay ?? 1.6;
  const out = ctx.createGain();
  out.gain.value = o.vel ?? 0.25;
  for (const [r, a, dm] of parts) {
    const fq = freq * r;
    if (fq > 15000) continue;
    const osc = ctx.createOscillator();
    osc.frequency.value = fq;
    if (o.detune) osc.detune.value = rand(-o.detune, o.detune);
    const g = ctx.createGain();
    const d = Math.max(0.05, decay * dm);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(a, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    osc.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + d + 0.03);
  }
  if (o.strike !== false) {
    noiseHit(eng, (n) => n.connect(out), t, { freq: Math.min(9000, freq * 3), q: 1.2, vel: 0.22, decay: 0.03 });
  }
  dest(panNode(eng, out, o.pan));
}

// ---------------------------------------------------------------- 锣钹鼓板
export function gong(eng, dest, t, o = {}) {
  const ctx = eng.ctx;
  const big = o.kind === 'big';
  const f0 = o.freq ?? (big ? 138 : 540);
  const parts = big
    ? [[1, 1, 1], [1.51, 0.6, 0.8], [1.98, 0.5, 0.7], [2.43, 0.38, 0.55], [3.12, 0.3, 0.45], [4.07, 0.2, 0.35], [5.21, 0.12, 0.3]]
    : [[1, 1, 1], [1.47, 0.42, 0.6], [2.09, 0.3, 0.45], [2.56, 0.16, 0.35]];
  const decay = o.decay ?? (big ? 3.4 : 1.0);
  const glide = o.glide ?? (big ? 0.955 : 1.1);
  const glideT = big ? 1.6 : 0.24;
  const out = ctx.createGain();
  out.gain.value = o.vel ?? 0.4;
  for (const [r, a, dm] of parts) {
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(f0 * r, t);
    osc.frequency.exponentialRampToValueAtTime(f0 * r * glide, t + glideT);
    const g = ctx.createGain();
    const d = decay * dm;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(a, t + (big ? 0.014 : 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    osc.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + d + 0.05);
  }
  // 锣面"沙"的泛音冲刷
  const ns = eng.noiseSource(eng.noise, true);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = big ? 2600 : 3300;
  bp.Q.value = 0.7;
  const ng = ctx.createGain();
  if (big) {
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.linearRampToValueAtTime(0.32, t + 0.07);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + decay * 0.7);
  } else {
    ng.gain.setValueAtTime(0.45, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
  }
  ns.connect(bp);
  bp.connect(ng);
  ng.connect(out);
  ns.start(t, Math.random() * 2);
  ns.stop(t + (big ? decay * 0.75 : 0.2));
  dest(panNode(eng, out, o.pan));
}

export function cymbal(eng, dest, t, o = {}) {
  const ctx = eng.ctx;
  const vel = o.vel ?? 0.22;
  const decay = o.decay ?? 0.7;
  const ns = eng.noiseSource(eng.noise, true);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 2800;
  const pk = ctx.createBiquadFilter();
  pk.type = 'peaking';
  pk.frequency.value = 5400;
  pk.gain.value = 6;
  pk.Q.value = 1.2;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vel, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  ns.connect(hp);
  hp.connect(pk);
  pk.connect(g);
  const out = ctx.createGain();
  g.connect(out);
  for (const fq of [3120, 4410, 5870, 7330]) {
    const osc = ctx.createOscillator();
    osc.frequency.value = fq * rand(0.98, 1.02);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, t);
    og.gain.linearRampToValueAtTime(vel * 0.06, t + 0.003);
    og.gain.exponentialRampToValueAtTime(0.0001, t + decay * 0.6);
    osc.connect(og);
    og.connect(out);
    osc.start(t);
    osc.stop(t + decay);
  }
  ns.start(t, Math.random() * 2);
  ns.stop(t + decay + 0.05);
  dest(panNode(eng, out, o.pan));
}

const DRUMS = {
  tang: { f0: 165, f1: 92, pd: 0.08, dec: 0.45, nf: 1100, nq: 0.8, na: 0.32, nd: 0.05 },
  ban: { f0: 520, f1: 430, pd: 0.018, dec: 0.085, nf: 3400, nq: 1.1, na: 0.55, nd: 0.025 },
  big: { f0: 86, f1: 44, pd: 0.2, dec: 1.35, nf: 700, nq: 0.6, na: 0.42, nd: 0.12 },
  soft: { f0: 112, f1: 68, pd: 0.1, dec: 0.3, nf: 500, nq: 0.7, na: 0.1, nd: 0.04 },
};

export function drum(eng, dest, t, o = {}) {
  const ctx = eng.ctx;
  const s = DRUMS[o.kind || 'tang'];
  const vel = o.vel ?? 0.6;
  const pitch = o.pitch ?? 1;
  const out = ctx.createGain();
  out.gain.value = 1;
  const osc = ctx.createOscillator();
  osc.frequency.setValueAtTime(s.f0 * pitch, t);
  osc.frequency.exponentialRampToValueAtTime(s.f1 * pitch, t + s.pd);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vel, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + s.dec);
  osc.connect(g);
  g.connect(out);
  osc.start(t);
  osc.stop(t + s.dec + 0.02);

  const o2 = ctx.createOscillator();
  o2.type = 'triangle';
  o2.frequency.setValueAtTime(s.f0 * 1.6 * pitch, t);
  o2.frequency.exponentialRampToValueAtTime(s.f1 * 1.6 * pitch, t + s.pd);
  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(0.0001, t);
  g2.gain.linearRampToValueAtTime(vel * 0.22, t + 0.002);
  g2.gain.exponentialRampToValueAtTime(0.0001, t + s.dec * 0.5);
  o2.connect(g2);
  g2.connect(out);
  o2.start(t);
  o2.stop(t + s.dec);

  noiseHit(eng, (n) => n.connect(out), t, { freq: s.nf, q: s.nq, vel: vel * s.na, decay: s.nd });
  dest(panNode(eng, out, o.pan));
}

/** 拍板：三片檀板合击（两次极近的脆响 + 木腔共鸣） */
export function clapper(eng, dest, t, o = {}) {
  const vel = o.vel ?? 0.35;
  const out = eng.ctx.createGain();
  noiseHit(eng, (n) => n.connect(out), t, { freq: 2300, q: 2.4, vel, decay: 0.04 });
  noiseHit(eng, (n) => n.connect(out), t + 0.0065, { freq: 2050, q: 2.2, vel: vel * 0.7, decay: 0.035 });
  const osc = eng.ctx.createOscillator();
  osc.frequency.value = 1180;
  const g = eng.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vel * 0.25, t + 0.001);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  osc.connect(g);
  g.connect(out);
  osc.start(t);
  osc.stop(t + 0.06);
  dest(panNode(eng, out, o.pan));
}

/** 梆子 / 木鱼 / 托盘木响 */
export function woodblock(eng, dest, t, o = {}) {
  const ctx = eng.ctx;
  const f = o.freq ?? 880;
  const vel = o.vel ?? 0.35;
  const dec = o.decay ?? 0.08;
  const out = ctx.createGain();
  const osc = ctx.createOscillator();
  osc.frequency.setValueAtTime(f, t);
  osc.frequency.exponentialRampToValueAtTime(f * 0.96, t + dec);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vel, t + 0.0012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
  osc.connect(g);
  g.connect(out);
  osc.start(t);
  osc.stop(t + dec + 0.02);
  const o2 = ctx.createOscillator();
  o2.frequency.value = f * 2.71;
  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(0.0001, t);
  g2.gain.linearRampToValueAtTime(vel * 0.28, t + 0.001);
  g2.gain.exponentialRampToValueAtTime(0.0001, t + dec * 0.45);
  o2.connect(g2);
  g2.connect(out);
  o2.start(t);
  o2.stop(t + dec);
  noiseHit(eng, (n) => n.connect(out), t, { freq: Math.min(9000, f * 2.2), q: 1.5, vel: vel * 0.5, decay: 0.012 });
  dest(panNode(eng, out, o.pan));
}

// ---------------------------------------------------------------- 噪声类
/** 通用噪声冲击：滤波噪声 + 指数衰减 */
export function noiseHit(eng, dest, t, o = {}) {
  const ctx = eng.ctx;
  const ns = eng.noiseSource(o.buf || eng.noise, true);
  const filt = ctx.createBiquadFilter();
  filt.type = o.type || 'bandpass';
  filt.frequency.setValueAtTime(o.freq ?? 1200, t);
  if (o.freqTo) filt.frequency.exponentialRampToValueAtTime(o.freqTo, t + (o.decay ?? 0.1));
  filt.Q.value = o.q ?? 1;
  const g = ctx.createGain();
  const att = o.attack ?? 0.001;
  const dec = o.decay ?? 0.1;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(o.vel ?? 0.3, t + att);
  g.gain.exponentialRampToValueAtTime(0.0001, t + att + dec);
  ns.connect(filt);
  filt.connect(g);
  dest(panNode(eng, g, o.pan));
  ns.start(t, Math.random() * 2);
  ns.stop(t + att + dec + 0.03);
}

/** 嗖：带通扫频的风声 */
export function whoosh(eng, dest, t, o = {}) {
  const ctx = eng.ctx;
  const dur = o.dur ?? 0.3;
  const ns = eng.noiseSource(o.pink ? eng.pink : eng.noise, true);
  const filt = ctx.createBiquadFilter();
  filt.type = o.type || 'bandpass';
  filt.Q.value = o.q ?? 1.1;
  filt.frequency.setValueAtTime(o.from ?? 500, t);
  filt.frequency.exponentialRampToValueAtTime(Math.max(40, o.to ?? 2600), t + dur);
  const g = ctx.createGain();
  const peak = o.peak ?? 0.4;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(o.vel ?? 0.2, t + dur * peak);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  ns.connect(filt);
  filt.connect(g);
  dest(panNode(eng, g, o.pan));
  ns.start(t, Math.random() * 2);
  ns.stop(t + dur + 0.03);
}

/** 噼啪：炭火 / 爆竹尾音 / 冰裂 */
export function crackle(eng, dest, t, o = {}) {
  const ctx = eng.ctx;
  const dur = o.dur ?? 0.4;
  const src = ctx.createBufferSource();
  src.buffer = eng.crackleBuf;
  src.playbackRate.value = o.rate ?? rand(0.85, 1.25);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = o.hp ?? 900;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(o.vel ?? 0.3, t + 0.01);
  g.gain.setValueAtTime(o.vel ?? 0.3, t + dur * 0.5);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(hp);
  hp.connect(g);
  dest(panNode(eng, g, o.pan));
  src.start(t, Math.random() * Math.max(0, eng.crackleBuf.duration - dur - 0.1));
  src.stop(t + dur + 0.02);
}

/** 水花：低频"噗" + 扫频水声 + 几颗水珠 */
export function splash(eng, dest, t, o = {}) {
  const vel = o.vel ?? 0.3;
  whoosh(eng, dest, t, { dur: 0.42, from: 2600, to: 520, vel: vel * 0.8, q: 0.8, peak: 0.12 });
  noiseHit(eng, dest, t, { type: 'lowpass', freq: 380, vel: vel * 0.7, decay: 0.16 });
  for (let i = 0; i < 4; i++) {
    const tt = t + 0.05 + Math.random() * 0.3;
    const ctx = eng.ctx;
    const osc = ctx.createOscillator();
    const f = rand(900, 2200);
    osc.frequency.setValueAtTime(f, tt);
    osc.frequency.exponentialRampToValueAtTime(f * 1.9, tt + 0.05);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, tt);
    g.gain.linearRampToValueAtTime(vel * 0.12, tt + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.06);
    osc.connect(g);
    dest(g);
    osc.start(tt);
    osc.stop(tt + 0.07);
  }
}

/** 冰碴：一把玻璃小铃 + 冰裂噼啪 + 闷响 */
export function shards(eng, dest, t, o = {}) {
  const vel = o.vel ?? 0.3;
  const n = o.count ?? 10;
  for (let i = 0; i < n; i++) {
    const tt = t + Math.pow(Math.random(), 1.6) * 0.22;
    bell(eng, dest, tt, rand(1700, 5200), { kind: 'glass', vel: vel * rand(0.25, 0.6), decay: rand(0.2, 0.55), strike: false, pan: rand(-0.6, 0.6) });
  }
  crackle(eng, dest, t, { dur: 0.35, vel: vel * 0.9, hp: 2200 });
  noiseHit(eng, dest, t, { type: 'lowpass', freq: 520, vel: vel * 0.6, decay: 0.12 });
}

/** 弹簧"嘣～" */
export function boing(eng, dest, t, o = {}) {
  const ctx = eng.ctx;
  const vel = o.vel ?? 0.22;
  const f = o.freq ?? 170;
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(f, t);
  osc.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.32);
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 17;
  const lg = ctx.createGain();
  lg.gain.setValueAtTime(f * 0.18, t);
  lg.gain.exponentialRampToValueAtTime(1, t + 0.4);
  lfo.connect(lg);
  lg.connect(osc.frequency);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vel, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
  osc.connect(g);
  dest(g);
  osc.start(t);
  osc.stop(t + 0.45);
  lfo.start(t);
  lfo.stop(t + 0.45);
}

/** 木枢吱呀：粘滑摩擦的脉冲串 */
export function creak(eng, dest, t, o = {}) {
  const ctx = eng.ctx;
  const dur = o.dur ?? 0.32;
  const vel = o.vel ?? 0.18;
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(o.freq ?? 95, t);
  osc.frequency.linearRampToValueAtTime((o.freq ?? 95) * 1.35, t + dur);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 950;
  bp.Q.value = 2.6;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vel, t + 0.03);
  g.gain.setValueAtTime(vel, t + dur * 0.7);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(bp);
  bp.connect(g);
  dest(g);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

/** 远处鸟鸣：几个快速上下滑的短音节 */
export function chirp(eng, dest, t, o = {}) {
  const ctx = eng.ctx;
  const n = o.syllables ?? 3 + ((Math.random() * 3) | 0);
  const base = o.freq ?? rand(2600, 3900);
  const vel = o.vel ?? 0.05;
  let tt = t;
  for (let i = 0; i < n; i++) {
    const d = rand(0.045, 0.09);
    const osc = ctx.createOscillator();
    const f = base * rand(0.92, 1.12);
    osc.frequency.setValueAtTime(f * 1.18, tt);
    osc.frequency.exponentialRampToValueAtTime(f * 0.82, tt + d * 0.6);
    osc.frequency.exponentialRampToValueAtTime(f * 1.05, tt + d);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, tt);
    g.gain.linearRampToValueAtTime(vel, tt + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, tt + d);
    osc.connect(g);
    dest(panNode(eng, g, o.pan));
    osc.start(tt);
    osc.stop(tt + d + 0.01);
    tt += d + rand(0.025, 0.07);
  }
}

/** 人群喝彩：元音共振峰噪声 + 一阵掌声 */
export function crowdCheer(eng, dest, t, o = {}) {
  const ctx = eng.ctx;
  const dur = o.dur ?? 2.2;
  const vel = o.vel ?? 0.3;
  const out = ctx.createGain();
  for (const [f, q, a] of [[520, 1.3, 1], [1150, 1.6, 0.7], [2500, 2.0, 0.32]]) {
    const ns = eng.noiseSource(eng.pink, true);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = f * rand(0.95, 1.05);
    bp.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vel * a, t + 0.28);
    g.gain.setTargetAtTime(0.0001, t + dur * 0.45, dur * 0.22);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = rand(5.5, 8.5);
    const lg = ctx.createGain();
    lg.gain.value = vel * a * 0.25;
    lfo.connect(lg);
    lg.connect(g.gain);
    ns.connect(bp);
    bp.connect(g);
    g.connect(out);
    ns.start(t, Math.random() * 2);
    ns.stop(t + dur * 1.6);
    lfo.start(t);
    lfo.stop(t + dur * 1.6);
  }
  claps(eng, (n) => n.connect(out), t + 0.1, { dur: dur * 0.9, vel: vel * 0.9 });
  dest(out);
}

export function clapsBuffer(eng) {
  if (eng._clapsBuf) return eng._clapsBuf;
  const ctx = eng.ctx;
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * 2.4);
  const buf = ctx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    const count = 150;
    for (let c = 0; c < count; c++) {
      const start = Math.floor(Math.random() * (len - sr * 0.03));
      const amp = 0.25 + Math.random() * 0.6;
      const n = Math.floor(sr * 0.018);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const env = Math.exp(-i / (sr * 0.0045));
        lp += (Math.random() * 2 - 1 - lp) * 0.55;
        d[start + i] += lp * env * amp;
      }
    }
  }
  eng._clapsBuf = buf;
  return buf;
}

export function claps(eng, dest, t, o = {}) {
  const ctx = eng.ctx;
  const dur = o.dur ?? 1.8;
  const src = ctx.createBufferSource();
  src.buffer = clapsBuffer(eng);
  src.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1500;
  bp.Q.value = 0.7;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(o.vel ?? 0.3, t + 0.15);
  g.gain.setTargetAtTime(0.0001, t + dur * 0.55, dur * 0.2);
  src.connect(bp);
  bp.connect(g);
  dest(g);
  src.start(t, Math.random() * 1.2);
  src.stop(t + dur * 1.5);
}

/** 爆竹 / 烟花炸响 */
export function boom(eng, dest, t, o = {}) {
  const ctx = eng.ctx;
  const vel = o.vel ?? 0.35;
  const osc = ctx.createOscillator();
  osc.frequency.setValueAtTime(72, t);
  osc.frequency.exponentialRampToValueAtTime(34, t + 0.5);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vel, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
  osc.connect(g);
  dest(panNode(eng, g, o.pan));
  osc.start(t);
  osc.stop(t + 0.95);
  noiseHit(eng, dest, t, { type: 'lowpass', freq: 1400, freqTo: 300, vel: vel * 0.9, decay: 0.5, pan: o.pan });
  if (o.crackle !== false) crackle(eng, dest, t + rand(0.12, 0.25), { dur: rand(0.5, 0.9), vel: vel * 0.55, hp: 1600, pan: o.pan });
}

/** 常驻的拉弦声部（奚琴）：蓄力时用来"绷紧"的上行滑音 */
export class Bowed {
  constructor(eng, dest) {
    const ctx = eng.ctx;
    this.eng = eng;
    this.osc = ctx.createOscillator();
    this.osc.setPeriodicWave(eng.waves.xiqin);
    this.osc.frequency.value = 220;
    this.lfo = ctx.createOscillator();
    this.lfo.frequency.value = 6.1;
    this.lg = ctx.createGain();
    this.lg.gain.value = 0;
    this.lfo.connect(this.lg);
    this.lg.connect(this.osc.frequency);
    this.lp = ctx.createBiquadFilter();
    this.lp.type = 'lowpass';
    this.lp.frequency.value = 1200;
    this.lp.Q.value = 0.9;
    this.amp = ctx.createGain();
    this.amp.gain.value = 0;
    this.ns = eng.noiseSource(eng.noise, true);
    this.nbp = ctx.createBiquadFilter();
    this.nbp.type = 'bandpass';
    this.nbp.frequency.value = 2600;
    this.nbp.Q.value = 0.8;
    this.ng = ctx.createGain();
    this.ng.gain.value = 0.06;
    this.osc.connect(this.lp);
    this.lp.connect(this.amp);
    this.ns.connect(this.nbp);
    this.nbp.connect(this.ng);
    this.ng.connect(this.amp);
    dest(this.amp);
    const t = ctx.currentTime;
    this.osc.start(t);
    this.lfo.start(t);
    this.ns.start(t);
    this.active = false;
  }

  set(freq, level, t) {
    this.osc.frequency.setTargetAtTime(freq, t, 0.035);
    this.lg.gain.setTargetAtTime(freq * 0.007, t, 0.25);
    this.lp.frequency.setTargetAtTime(700 + level * 9000, t, 0.06);
    this.amp.gain.setTargetAtTime(level, t, this.active ? 0.05 : 0.02);
    this.active = level > 0.001;
  }

  release(t) {
    this.amp.gain.cancelScheduledValues(t);
    this.amp.gain.setTargetAtTime(0, t, 0.045);
    this.active = false;
  }
}
