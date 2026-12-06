import { Settings } from '../core.js';

/**
 * 打磨层音频底座：
 *   各声部 → 三条总线（音乐 / 音效 / 环境）→ 胶水压缩 → 主音量 → 限幅 → 扬声器
 *                    └────────────→ 木构厅堂混响（程序生成脉冲响应）──┘
 * 音乐总线自带低通与电平，用于子弹时间"闷下去"、导引卷轴打开时压低。
 * 支持注入 OfflineAudioContext 做离线渲染自检。
 */
const BASE = { music: 0.6, sfx: 0.95, amb: 0.5 };

export class SoundEngine {
  constructor({ context = null } = {}) {
    this.ctx = context;
    this.offline = Boolean(context && typeof OfflineAudioContext !== 'undefined' && context instanceof OfflineAudioContext);
    this.muted = false;
    this.ready = false;
    this.unlocked = this.offline;
    this.ksCache = new Map();
    this.waves = {};
    this.buses = {};
    this._suspendTimer = 0;
  }

  init() {
    if (this.ready) return true;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try {
        this.ctx = new AC({ latencyHint: 'interactive' });
      } catch {
        return false;
      }
    }
    const ctx = this.ctx;

    // —— 末端：主音量 → 限幅 → 扬声器 ——
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -3;
    this.limiter.knee.value = 0;
    this.limiter.ratio.value = 20;
    this.limiter.attack.value = 0.002;
    this.limiter.release.value = 0.1;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(this.limiter);
    this.limiter.connect(ctx.destination);

    // —— 胶水压缩：把乐器、音效、环境粘成一张"唱片" ——
    this.glue = ctx.createDynamicsCompressor();
    this.glue.threshold.value = -18;
    this.glue.knee.value = 12;
    this.glue.ratio.value = 2.4;
    this.glue.attack.value = 0.012;
    this.glue.release.value = 0.25;
    this.glue.connect(this.master);

    // —— 木构厅堂混响 ——
    this.reverbIn = ctx.createBiquadFilter();
    this.reverbIn.type = 'highpass';
    this.reverbIn.frequency.value = 190;
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this._makeImpulse(2.8);
    this.reverbOut = ctx.createGain();
    this.reverbOut.gain.value = 0.85;
    this.reverbIn.connect(this.reverb);
    this.reverb.connect(this.reverbOut);
    this.reverbOut.connect(this.glue);

    const s = Settings.data;

    // 音乐：input → 低通 → 电平 → 闪避 → 音量 → 胶水（+统一混响）
    const music = {
      input: ctx.createGain(),
      filter: ctx.createBiquadFilter(),
      level: ctx.createGain(),
      duck: ctx.createGain(),
      vol: ctx.createGain(),
      wet: ctx.createGain(),
    };
    music.filter.type = 'lowpass';
    music.filter.frequency.value = 18000;
    music.filter.Q.value = 0.5;
    music.vol.gain.value = BASE.music * s.music;
    music.wet.gain.value = 0.34;
    music.input.connect(music.filter);
    music.filter.connect(music.level);
    music.level.connect(music.duck);
    music.duck.connect(music.vol);
    music.vol.connect(this.glue);
    music.vol.connect(music.wet);
    music.wet.connect(this.reverbIn);

    // 音效：干声 → 音量 → 胶水；每个声部可单独送混响（wetIn → wetVol）
    const sfx = { input: ctx.createGain(), vol: ctx.createGain(), wetIn: ctx.createGain(), wetVol: ctx.createGain() };
    sfx.vol.gain.value = BASE.sfx * s.sfx;
    sfx.wetVol.gain.value = BASE.sfx * s.sfx;
    sfx.input.connect(sfx.vol);
    sfx.vol.connect(this.glue);
    sfx.wetIn.connect(sfx.wetVol);
    sfx.wetVol.connect(this.reverbIn);

    // 环境：input → 低通 → 音量 → 胶水（+少量混响）
    const amb = { input: ctx.createGain(), filter: ctx.createBiquadFilter(), vol: ctx.createGain(), wet: ctx.createGain() };
    amb.filter.type = 'lowpass';
    amb.filter.frequency.value = 16000;
    amb.vol.gain.value = BASE.amb * s.amb;
    amb.wet.gain.value = 0.22;
    amb.input.connect(amb.filter);
    amb.filter.connect(amb.vol);
    amb.vol.connect(this.glue);
    amb.vol.connect(amb.wet);
    amb.wet.connect(this.reverbIn);

    this.buses = { music, sfx, amb };

    // 共享素材
    this.noise = this._makeNoise(2.5, 'white');
    this.pink = this._makeNoise(2.5, 'pink');
    this.brown = this._makeNoise(3.0, 'brown');
    this.crackleBuf = this._makeCrackle(2.0);
    this.waves.dizi = this._wave([1, 0.42, 0.3, 0.14, 0.1, 0.06, 0.045, 0.03, 0.02]);
    this.waves.xiao = this._wave([1, 0.13, 0.05, 0.02]);
    this.waves.sheng = this._wave([1, 0.72, 0.5, 0.42, 0.3, 0.22, 0.16, 0.12, 0.09, 0.06]);
    this.waves.xiqin = this._wave([1, 0.58, 0.38, 0.27, 0.21, 0.17, 0.14, 0.11, 0.09, 0.07, 0.05, 0.04]);

    if (!this.offline) {
      const unlock = () => {
        this.unlocked = true;
        this.resume();
      };
      for (const ev of ['pointerdown', 'keydown', 'touchstart']) {
        window.addEventListener(ev, unlock, { capture: true, passive: true });
      }
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) this.suspend();
        else if (this.unlocked) this.resume();
      });
      Settings.onChange(() => this.applyVolumes());
    }

    this.ready = true;
    return true;
  }

  get now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  /** 真正在出声（已解锁、未静音、上下文在跑） */
  get running() {
    return this.ready && !this.muted && this.ctx.state === 'running';
  }

  /** 可以排程新声音：已解锁、未静音、页面可见（resume 尚在途中也允许，声音会准时补上） */
  get canPlay() {
    if (!this.ready || this.muted) return false;
    if (this.offline) return true;
    return this.unlocked && !document.hidden && this.ctx.state !== 'closed';
  }

  applyVolumes() {
    if (!this.ready) return;
    const s = Settings.data;
    const t = this.ctx.currentTime;
    this.buses.music.vol.gain.setTargetAtTime(BASE.music * s.music, t, 0.06);
    this.buses.sfx.vol.gain.setTargetAtTime(BASE.sfx * s.sfx, t, 0.06);
    this.buses.sfx.wetVol.gain.setTargetAtTime(BASE.sfx * s.sfx, t, 0.06);
    this.buses.amb.vol.gain.setTargetAtTime(BASE.amb * s.amb, t, 0.06);
  }

  setMuted(flag) {
    this.muted = Boolean(flag);
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9, t, 0.04);
    if (this.offline) return;
    clearTimeout(this._suspendTimer);
    if (this.muted) {
      this._suspendTimer = setTimeout(() => {
        if (this.muted) this.ctx.suspend().catch(() => {});
      }, 260);
    } else {
      this.resume();
    }
  }

  resume() {
    if (!this.ready || this.offline || this.muted || document.hidden) return;
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  suspend() {
    if (!this.ready || this.offline) return;
    if (this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
  }

  /** 声部出口：dry 进总线；音效声部可另送混响 */
  out(bus, node, wet = 0) {
    const b = this.buses[bus];
    node.connect(b.input);
    if (wet > 0 && bus === 'sfx') {
      const g = this.ctx.createGain();
      g.gain.value = wet;
      node.connect(g);
      g.connect(b.wetIn);
    }
  }

  /** 重音时让音乐让一让（大鼓、喝彩、终局） */
  duckMusic(depth = 0.55, hold = 0.25, release = 0.8) {
    if (!this.ready) return;
    const g = this.buses.music.duck.gain;
    const t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(depth, t + 0.03);
    g.setValueAtTime(depth, t + 0.03 + hold);
    g.linearRampToValueAtTime(1, t + 0.03 + hold + release);
  }

  noiseSource(buf = this.noise, loop = true) {
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = loop;
    return src;
  }

  _wave(amps) {
    const real = new Float32Array(amps.length + 1);
    const imag = new Float32Array(amps.length + 1);
    for (let i = 0; i < amps.length; i++) imag[i + 1] = amps[i];
    return this.ctx.createPeriodicWave(real, imag);
  }

  _makeNoise(seconds, color) {
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buf = this.ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    if (color === 'pink') {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      }
    } else if (color === 'brown') {
      let last = 0;
      for (let i = 0; i < len; i++) {
        last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
        d[i] = last * 3.2;
      }
    } else {
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    // 首尾交叉淡化，循环播放不咔哒
    const fade = Math.floor(sr * 0.02);
    for (let i = 0; i < fade; i++) {
      const k = i / fade;
      d[i] = d[i] * k + d[len - fade + i] * (1 - k);
    }
    return buf;
  }

  /** 噼啪颗粒：炭火、爆竹、冰裂共用 */
  _makeCrackle(seconds) {
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buf = this.ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    const grains = Math.floor(seconds * 70);
    for (let g = 0; g < grains; g++) {
      const start = Math.floor(Math.random() * (len - sr * 0.01));
      const amp = Math.pow(Math.random(), 2.2) * 0.9 + 0.05;
      const f = 1800 + Math.random() * 5200;
      const dec = 0.0006 + Math.random() * 0.0022;
      const n = Math.floor(sr * dec * 5);
      for (let i = 0; i < n && start + i < len; i++) {
        const t = i / sr;
        d[start + i] += amp * Math.exp(-t / dec) * Math.sin(2 * Math.PI * f * t + g);
      }
    }
    return buf;
  }

  /** 程序生成的木构厅堂脉冲响应：早反射 + 越来越暗的扩散尾音 */
  _makeImpulse(seconds) {
    const ctx = this.ctx;
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buf = ctx.createBuffer(2, len, sr);
    const pre = Math.floor(sr * 0.016);
    const taps = [
      [0.009, 0.5], [0.017, 0.38], [0.026, 0.34], [0.038, 0.27],
      [0.052, 0.22], [0.069, 0.17], [0.088, 0.12], [0.11, 0.08],
    ];
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = pre; i < len; i++) {
        const t = (i - pre) / sr;
        const env = Math.exp((-t * 6.9) / (seconds * 0.82)) * Math.min(1, t / 0.03);
        const a = 0.62 * Math.exp(-t * 1.7) + 0.07;
        lp += (Math.random() * 2 - 1 - lp) * a;
        d[i] = lp * env;
      }
      for (const [tt, g] of taps) {
        const idx = pre + Math.floor((tt + (ch ? 0.0027 : 0)) * sr);
        if (idx < len) d[idx] += g * ((idx * 7919) % 2 ? -1 : 1);
      }
    }
    return buf;
  }
}
