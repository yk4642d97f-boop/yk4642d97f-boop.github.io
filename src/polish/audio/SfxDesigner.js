import { clamp, rand, pentaFreq } from '../core.js';
import * as V from './Voices.js';
import { buildPiyingHandlers } from './PiyingSfx.js';

/**
 * 音效设计：每个游戏事件拆成「材质声 + 五声乐音 + 空间」三层，
 * 音高全部落在 D 宫五声上，跟背景音乐永远同调。
 * 未登记的事件（例如另一路新增的汴河音效）原样交还原版 SongAudio 播放。
 */
export class SfxDesigner {
  constructor(eng, music) {
    this.eng = eng;
    this.music = music;
    this.engine = null;
    this.lastCatch = -10;
    this.catchChain = 0;
    this.prevVy = 0;
    this.bowed = null;
    this.bowing = false;
    this.lastAimSnap = 0;
    this.lastTickIdx = -1;
    this.skipN = 0;
    this.handlers = buildHandlers(this);
    // 影戏台 / 锣鼓经 / 新机关（水、轮、锣、案上戏）
    Object.assign(this.handlers, buildPiyingHandlers(this));
  }

  /** 界面手感音 */
  ui(what) {
    if (!this.eng.canPlay) return;
    const eng = this.eng;
    const t = eng.now + 0.003;
    const d = (w) => this.d(w);
    switch (what) {
      case 'hover':
        V.woodblock(eng, d(0.05), t, { freq: 2300, vel: 0.03, decay: 0.03 });
        break;
      case 'click':
        V.woodblock(eng, d(0.1), t, { freq: 980, vel: 0.12, decay: 0.05 });
        V.pluck(eng, d(0.15), t, pentaFreq(5), { kind: 'pipa', vel: 0.09 });
        break;
      case 'start':
        V.woodblock(eng, d(0.15), t, { freq: 700, vel: 0.18, decay: 0.07 });
        break;
      case 'stamp':
        V.clapper(eng, d(0.2), t, { vel: 0.3 });
        V.drum(eng, d(0.2), t, { kind: 'tang', vel: 0.3 });
        V.gong(eng, d(0.35), t + 0.01, { kind: 'small', vel: 0.1 });
        break;
      case 'tick':
        V.woodblock(eng, d(0.05), t, { freq: 2600, vel: 0.03, decay: 0.02 });
        break;
      case 'count':
        V.bell(eng, d(0.4), t, pentaFreq(10), { kind: 'chime', vel: 0.06, decay: 0.9 });
        break;
      case 'open':
        V.whoosh(eng, d(0.15), t, { dur: 0.22, from: 600, to: 2200, vel: 0.06, pink: true });
        V.woodblock(eng, d(0.1), t + 0.05, { freq: 620, vel: 0.1 });
        break;
      case 'close':
        V.woodblock(eng, d(0.1), t, { freq: 760, vel: 0.1 });
        break;
      default:
        break;
    }
  }

  attach(engine) {
    this.engine = engine;
  }

  has(kind) {
    return Object.prototype.hasOwnProperty.call(this.handlers, kind);
  }

  /** 声部出口；wet 为混响送量 */
  d(wet = 0.15) {
    return (node) => this.eng.out('sfx', node, wet);
  }

  play(kind, param) {
    const h = this.handlers[kind];
    if (!h || !this.eng.canPlay) return;
    h(this.eng.now + 0.004, param);
  }

  /** 每帧：蓄力"绷弦"上行滑音 + 记录菜速度供落地力度使用 */
  update(dt, snap) {
    this.prevVy = snap.prevVy;
    if (!this.eng.canPlay) {
      if (this.bowing && this.bowed) this.bowed.release(this.eng.now);
      this.bowing = false;
      return;
    }
    const now = this.eng.now;
    if (snap.charging) {
      if (!this.bowed) this.bowed = new V.Bowed(this.eng, this.d(0.18));
      const r = clamp(snap.chargeRatio, 0, 1);
      const f = pentaFreq(-2) * Math.pow(2, r * 1.42);
      this.bowed.set(f, 0.01 + r * 0.042, now);
      this.bowing = true;
    } else if (this.bowing) {
      this.bowed?.release(now);
      this.bowing = false;
      this.lastTickIdx = -1;
    }
  }

  firework(phase, x01 = 0.5, size = 1) {
    if (!this.eng.canPlay) return;
    const t = this.eng.now + 0.01;
    const pan = clamp((x01 - 0.5) * 1.6, -0.9, 0.9);
    if (phase === 'launch') {
      const ctx = this.eng.ctx;
      const osc = ctx.createOscillator();
      osc.frequency.setValueAtTime(rand(700, 900), t);
      osc.frequency.exponentialRampToValueAtTime(rand(1900, 2500), t + 0.75);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.018, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
      osc.connect(g);
      this.d(0.3)(g);
      osc.start(t);
      osc.stop(t + 0.85);
      V.whoosh(this.eng, this.d(0.2), t, { dur: 0.7, from: 400, to: 1800, vel: 0.05, pan });
    } else if (phase === 'burst') {
      V.boom(this.eng, this.d(0.5), t, { vel: 0.16 + 0.12 * size, pan });
    }
  }
}

function buildHandlers(self) {
  const eng = self.eng;
  const d = (w) => self.d(w);
  const P = (idx) => pentaFreq(idx);
  const engine = () => self.engine;

  return {
    bulletEnter(t) {
      V.whoosh(eng, d(0.35), t, { dur: 0.34, from: 3400, to: 360, vel: 0.11, q: 0.9, peak: 0.12 });
      V.drum(eng, d(0.25), t, { kind: 'soft', pitch: 1.5, vel: 0.26 });
      V.bell(eng, d(0.6), t + 0.02, P(10), { kind: 'glass', vel: 0.045, decay: 1.6, strike: false });
    },
    dash(t) {
      [3, 5, 7, 8].forEach((idx, i) => V.pluck(eng, d(0.25), t + i * 0.022, P(idx), { kind: 'zheng', vel: 0.15 + i * 0.02, pan: -0.2 + i * 0.12 }));
      V.whoosh(eng, d(0.2), t, { dur: 0.24, from: 600, to: 3200, vel: 0.08 });
    },
    possess(t) {
      V.pluck(eng, d(0.25), t, P(0), { kind: 'pipa', vel: 0.32 });
      V.pluck(eng, d(0.25), t + 0.014, P(3), { kind: 'pipa', vel: 0.22 });
      V.bell(eng, d(0.45), t + 0.02, P(10), { kind: 'chime', vel: 0.06, decay: 0.9 });
      V.noiseHit(eng, d(0.05), t, { type: 'lowpass', freq: 320, vel: 0.16, decay: 0.06 });
    },
    charge(t) {
      V.pluck(eng, d(0.15), t, P(-2), { kind: 'zheng', vel: 0.18 });
      self.lastTickIdx = -1;
    },
    chargeTick(t, r) {
      const idx = Math.round(clamp(Number(r) || 0, 0, 1) * 6);
      if (idx === self.lastTickIdx) return;
      self.lastTickIdx = idx;
      V.pluck(eng, d(0.12), t, P(idx), { kind: 'pipa', vel: 0.12 + idx * 0.012, dur: 0.1, damp: 0.06, pan: -0.1 + idx * 0.04 });
    },
    chargeFull(t) {
      V.bell(eng, d(0.4), t, P(10), { kind: 'chime', vel: 0.15, decay: 1.1 });
      V.bell(eng, d(0.4), t + 0.03, P(13), { kind: 'chime', vel: 0.07, decay: 0.9 });
      V.whoosh(eng, d(0.2), t, { dur: 0.25, from: 6000, to: 11000, vel: 0.03, type: 'highpass' });
    },
    launch(t, full) {
      const big = Number(full) > 0;
      V.whoosh(eng, d(0.18), t, { dur: big ? 0.36 : 0.28, from: 480, to: big ? 3400 : 2400, vel: big ? 0.2 : 0.13, peak: 0.3 });
      V.pluck(eng, d(0.2), t, P(big ? 5 : 3), { kind: 'pipa', vel: 0.26 });
      V.pluck(eng, d(0.2), t + 0.045, P(big ? 8 : 5), { kind: 'pipa', vel: 0.22 });
      if (big) {
        V.drum(eng, d(0.15), t, { kind: 'ban', vel: 0.22 });
        V.bell(eng, d(0.35), t + 0.05, P(12), { kind: 'glass', vel: 0.035, decay: 0.7, strike: false });
      }
    },
    steam(t) {
      V.noiseHit(eng, d(0.15), t, { type: 'highpass', freq: 2800, vel: 0.11, attack: 0.025, decay: 0.42 });
      V.whoosh(eng, d(0.1), t, { dur: 0.4, from: 900, to: 3800, vel: 0.06 });
      const ctx = eng.ctx;
      for (let i = 0; i < 5; i++) {
        const tt = t + rand(0.02, 0.32);
        const osc = ctx.createOscillator();
        const f = rand(300, 700);
        osc.frequency.setValueAtTime(f, tt);
        osc.frequency.exponentialRampToValueAtTime(f * 1.6, tt + 0.04);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, tt);
        g.gain.linearRampToValueAtTime(0.035, tt + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.05);
        osc.connect(g);
        d(0.05)(g);
        osc.start(tt);
        osc.stop(tt + 0.06);
      }
    },
    kick(t) {
      V.drum(eng, d(0.12), t, { kind: 'tang', pitch: 1.35, vel: 0.38 });
      V.noiseHit(eng, d(0.05), t, { type: 'lowpass', freq: 900, vel: 0.22, decay: 0.05 });
      V.pluck(eng, d(0.2), t + 0.01, P(5), { kind: 'pipa', vel: 0.18 });
    },
    toss(t) {
      V.whoosh(eng, d(0.12), t, { dur: 0.18, from: 700, to: 2300, vel: 0.08 });
      V.woodblock(eng, d(0.15), t, { freq: 700, vel: 0.15 });
      V.pluck(eng, d(0.18), t + 0.02, P(4), { kind: 'pipa', vel: 0.16 });
    },
    catch(t) {
      const en = engine();
      const host = en?.vessels?.find((v) => v.id === en.dish?.onHostId);
      const kind = host?.kind || '';
      const impact = clamp(-self.prevVy / 14, 0, 1);
      const now = eng.now;
      self.catchChain = now - self.lastCatch < 3.2 ? self.catchChain + 1 : 0;
      self.lastCatch = now;
      const idx = self.catchChain % 8;
      V.pluck(eng, d(0.22), t, P(idx), { kind: 'pipa', vel: 0.2 + 0.1 * impact, dur: 0.35, damp: 0.15 });
      materialHit(eng, d, t, kind, impact, idx);
      if (impact > 0.3) V.drum(eng, d(0.05), t, { kind: 'soft', vel: 0.16 + 0.3 * impact });
    },
    land(t) {
      const impact = clamp(-self.prevVy / 14, 0.15, 1);
      V.drum(eng, d(0.05), t, { kind: 'soft', vel: 0.22 + 0.25 * impact });
      V.noiseHit(eng, d(0.04), t, { type: 'lowpass', freq: 520, vel: 0.12 + 0.12 * impact, decay: 0.08 });
    },
    splat(t) {
      V.noiseHit(eng, d(0.12), t, { type: 'lowpass', freq: 1100, freqTo: 220, vel: 0.34, decay: 0.24 });
      V.drum(eng, d(0.08), t, { kind: 'soft', vel: 0.45 });
      V.crackle(eng, d(0.1), t + 0.02, { dur: 0.18, vel: 0.08, hp: 2500 });
      const ctx = eng.ctx;
      for (let i = 0; i < 5; i++) {
        const tt = t + rand(0.04, 0.28);
        const osc = ctx.createOscillator();
        const f = rand(800, 1900);
        osc.frequency.setValueAtTime(f, tt);
        osc.frequency.exponentialRampToValueAtTime(f * 1.7, tt + 0.045);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, tt);
        g.gain.linearRampToValueAtTime(0.04, tt + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.055);
        osc.connect(g);
        d(0.1)(g);
        osc.start(tt);
        osc.stop(tt + 0.06);
      }
    },
    checkpoint(t) {
      const en = engine();
      if (!en) return;
      if (en.state === 'reveal') return; // 揭幕由音乐导演的大锣接管
      if (en.isInTheater?.()) {
        [0, 3, 5].forEach((idx, i) => V.bell(eng, d(0.4), t + i * 0.06, P(idx + 5), { kind: 'chime', vel: 0.1, decay: 1.4 }));
        V.whoosh(eng, d(0.2), t, { dur: 0.5, from: 300, to: 1400, vel: 0.06, pink: true });
        return;
      }
      self.music?.stinger('floorUp', clamp(en.dish?.floor || 2, 1, 3));
    },
    fail(t) {
      self.music?.stinger('fail');
      V.noiseHit(eng, d(0.1), t, { type: 'lowpass', freq: 320, vel: 0.2, decay: 0.18 });
      V.woodblock(eng, d(0.2), t + 0.12, { freq: 1450, vel: 0.14, decay: 0.05 });
    },
    ending(t) {
      self.music?.stinger('finale');
      V.crowdCheer(eng, d(0.35), t + 0.1, { dur: 3.4, vel: 0.3 });
      eng.duckMusic(0.5, 0.6, 1.4);
    },
    woodSlide(t) {
      V.noiseHit(eng, d(0.12), t, { freq: 620, q: 1.6, vel: 0.42, attack: 0.03, decay: 0.2 });
      V.creak(eng, d(0.15), t, { dur: 0.24, freq: 120, vel: 0.1 });
    },
    mortiseLock(t) {
      V.woodblock(eng, d(0.2), t, { freq: 260, vel: 0.34, decay: 0.12 });
      V.woodblock(eng, d(0.15), t + 0.004, { freq: 1300, vel: 0.11, decay: 0.04 });
      V.clapper(eng, d(0.15), t + 0.01, { vel: 0.12 });
    },
    hingeFold(t) {
      V.creak(eng, d(0.2), t, { dur: 0.3, freq: 85, vel: 0.13 });
      V.woodblock(eng, d(0.2), t + 0.22, { freq: 420, vel: 0.28, decay: 0.1 });
      V.bell(eng, d(0.4), t + 0.24, P(5), { kind: 'chime', vel: 0.07, decay: 1.2 });
    },
    borderBreak(t, combo) {
      const c = clamp(Number(combo) || 1, 1, 9);
      V.noiseHit(eng, d(0.1), t, { type: 'highpass', freq: 2500, vel: 0.17, attack: 0.004, decay: 0.14 });
      V.crackle(eng, d(0.1), t, { dur: 0.14, vel: 0.12, hp: 3000 });
      V.whoosh(eng, d(0.2), t, { dur: 0.3, from: 700, to: 3800, vel: 0.1 });
      const idx = 3 + c;
      V.pluck(eng, d(0.25), t + 0.01, P(idx), { kind: 'pipa', vel: 0.26 });
      V.bell(eng, d(0.45), t + 0.02, P(idx + 5), { kind: 'chime', vel: 0.13 + c * 0.01, decay: 1.3 });
      if (c >= 3) V.gong(eng, d(0.35), t + 0.02, { kind: 'small', vel: 0.12 + c * 0.012 });
    },
    iceShatter(t) {
      V.shards(eng, d(0.35), t, { vel: 0.34, count: 12 });
      V.drum(eng, d(0.1), t, { kind: 'soft', vel: 0.3 });
    },
    gearPinball(t) {
      V.bell(eng, d(0.25), t, rand(560, 700), { kind: 'bronze', vel: 0.13, decay: 0.4 });
      V.woodblock(eng, d(0.15), t, { freq: 1800, vel: 0.1, decay: 0.04 });
      V.boing(eng, d(0.15), t + 0.01, { vel: 0.1, freq: 210 });
    },
    chimeBell(t, stack) {
      const s = clamp(Number(stack) || 1, 1, 3);
      const idx = [-2, 0, 3][s - 1];
      V.bell(eng, d(0.6), t, P(idx), { kind: 'bronze', vel: 0.3, decay: 3.2 });
      V.bell(eng, d(0.5), t + 0.01, P(idx + 10), { kind: 'chime', vel: 0.05, decay: 1.4 });
      if (s >= 3) V.gong(eng, d(0.4), t + 0.04, { kind: 'small', vel: 0.12 });
      eng.duckMusic(0.75, 0.2, 0.6);
    },
    lanternPop(t, n) {
      const i = clamp(Number(n) || 1, 1, 12);
      const ctx = eng.ctx;
      const osc = ctx.createOscillator();
      osc.frequency.setValueAtTime(720, t);
      osc.frequency.exponentialRampToValueAtTime(170, t + 0.07);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.1, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      osc.connect(g);
      d(0.1)(g);
      osc.start(t);
      osc.stop(t + 0.1);
      V.bell(eng, d(0.45), t + 0.01, P(3 + ((i - 1) % 8)), { kind: 'chime', vel: 0.09, decay: 1.3 });
      V.noiseHit(eng, d(0.1), t, { type: 'lowpass', freq: 1200, vel: 0.07, attack: 0.02, decay: 0.25 });
    },
    curtainSwish(t) {
      V.whoosh(eng, d(0.2), t, { dur: 0.55, from: 300, to: 1500, vel: 0.5, q: 0.6, pink: true });
      V.whoosh(eng, d(0.2), t + 0.12, { dur: 0.42, from: 1900, to: 600, vel: 0.26, q: 0.8, pink: true });
    },
    bellowsGale(t) {
      V.whoosh(eng, d(0.3), t, { dur: 1.5, from: 240, to: 950, vel: 0.46, q: 0.5, peak: 0.35, pink: true });
      V.whoosh(eng, d(0.3), t + 0.3, { dur: 1.3, from: 1200, to: 500, vel: 0.2, q: 0.7, pink: true });
      V.creak(eng, d(0.2), t, { dur: 0.5, freq: 70, vel: 0.12 });
    },
    warDrum(t) {
      V.drum(eng, d(0.35), t, { kind: 'big', vel: 0.8 });
      V.gong(eng, d(0.4), t + 0.01, { kind: 'big', vel: 0.26, decay: 3.4 });
      V.noiseHit(eng, d(0.2), t, { type: 'lowpass', freq: 220, vel: 0.4, decay: 0.6 });
      eng.duckMusic(0.45, 0.35, 1.1);
    },
    drum(t) {
      V.drum(eng, d(0.3), t, { kind: 'big', pitch: 1.25, vel: 0.62 });
      V.drum(eng, d(0.2), t, { kind: 'tang', vel: 0.3 });
      V.cymbal(eng, d(0.3), t, { vel: 0.07, decay: 0.45 });
      eng.duckMusic(0.62, 0.2, 0.7);
    },
    crowdCheer(t) {
      V.crowdCheer(eng, d(0.3), t, { dur: 2.4, vel: 0.3 });
      self.music?.stinger('revive');
      eng.duckMusic(0.6, 0.5, 1.2);
    },
    aimSnap(t) {
      const now = eng.now;
      if (now - self.lastAimSnap < 0.08) return;
      self.lastAimSnap = now;
      V.bell(eng, d(0.3), t, P(12), { kind: 'glass', vel: 0.05, decay: 0.28, strike: false });
      V.woodblock(eng, d(0.1), t, { freq: 2200, vel: 0.035, decay: 0.03 });
    },
    perfectRelay(t) {
      [5, 7, 8, 10].forEach((idx, i) => V.bell(eng, d(0.45), t + i * 0.026, P(idx), { kind: 'chime', vel: 0.12, decay: 1.3 }));
      V.whoosh(eng, d(0.25), t, { dur: 0.32, from: 1000, to: 6500, vel: 0.07 });
      V.pluck(eng, d(0.25), t, P(10), { kind: 'pipa', vel: 0.2 });
    },
    guidePing(t) {
      V.bell(eng, d(0.4), t, P(7), { kind: 'chime', vel: 0.09, decay: 1.1 });
      V.bell(eng, d(0.4), t + 0.08, P(10), { kind: 'chime', vel: 0.06, decay: 1.1 });
    },
    alert(t) {
      V.woodblock(eng, d(0.15), t, { freq: 1450, vel: 0.22, decay: 0.05 });
      V.woodblock(eng, d(0.15), t + 0.09, { freq: 1450, vel: 0.18, decay: 0.05 });
      V.drum(eng, d(0.05), t, { kind: 'soft', pitch: 1.6, vel: 0.14 });
    },

    // —— 《重屏·画里画外》新增事件 ——
    riverThaw(t) {
      V.shards(eng, d(0.4), t, { vel: 0.28, count: 9 });
      [12, 11, 10, 8, 7].forEach((idx, i) => V.bell(eng, d(0.5), t + 0.08 + i * 0.075, P(idx), { kind: 'glass', vel: 0.07, decay: 1.0, strike: false }));
      V.whoosh(eng, d(0.3), t + 0.2, { dur: 1.1, from: 2400, to: 420, vel: 0.08, q: 0.6, pink: true });
      V.splash(eng, d(0.3), t + 0.35, { vel: 0.12 });
    },
    moonFull(t) {
      [5, 6, 7, 8, 9, 10].forEach((idx, i) => V.bell(eng, d(0.65), t + i * 0.085, P(idx), { kind: 'chime', vel: 0.1, decay: 2.6 }));
      V.sheng(eng, d(0.4), t, [P(0), P(3), P(5), P(7)], 2.2, { vel: 0.3, attack: 0.5, release: 1.2, cutoff: 2400 });
      V.flute(eng, d(0.5), t + 0.45, P(10), 1.2, { kind: 'xiao', vel: 0.1 });
      eng.duckMusic(0.7, 0.6, 1.2);
    },
    skip(t) {
      const ctx = eng.ctx;
      const osc = ctx.createOscillator();
      osc.frequency.setValueAtTime(900, t);
      osc.frequency.exponentialRampToValueAtTime(2300, t + 0.05);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.06, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      osc.connect(g);
      d(0.2)(g);
      osc.start(t);
      osc.stop(t + 0.08);
      V.noiseHit(eng, d(0.1), t, { freq: 2600, q: 1.4, vel: 0.05, decay: 0.04 });
      V.pluck(eng, d(0.25), t, P(7 + (self.skipN++ % 4)), { kind: 'zheng', vel: 0.13 });
    },
    splash(t) {
      V.splash(eng, d(0.3), t, { vel: 0.32 });
      V.drum(eng, d(0.1), t, { kind: 'soft', pitch: 0.9, vel: 0.3 });
      V.whoosh(eng, d(0.25), t + 0.05, { dur: 0.6, from: 900, to: 160, vel: 0.08, type: 'lowpass', q: 0.7 });
    },
    moonPortal(t) {
      V.whoosh(eng, d(0.4), t, { dur: 0.75, from: 380, to: 3600, vel: 0.12, pink: true });
      [5, 7, 8, 10, 12].forEach((idx, i) => V.bell(eng, d(0.6), t + 0.05 + i * 0.07, P(idx), { kind: 'chime', vel: 0.1, decay: 1.8 }));
      V.gong(eng, d(0.5), t, { kind: 'small', vel: 0.1, glide: 1.25 });
    },
    shadowLand(t) {
      V.drum(eng, d(0.1), t, { kind: 'tang', pitch: 0.85, vel: 0.24 });
      V.noiseHit(eng, d(0.05), t, { type: 'lowpass', freq: 380, vel: 0.12, decay: 0.08 });
    },
    shadowFlick(t) {
      V.whoosh(eng, d(0.15), t, { dur: 0.24, from: 2400, to: 520, vel: 0.24 });
      V.noiseHit(eng, d(0.1), t, { freq: 1400, q: 0.8, vel: 0.16, decay: 0.06 });
    },
    shadowCross(t) {
      V.pluck(eng, d(0.3), t, P(0), { kind: 'pipa', vel: 0.28 });
      V.pluck(eng, d(0.3), t + 0.06, P(3), { kind: 'pipa', vel: 0.22 });
      V.whoosh(eng, d(0.25), t, { dur: 0.4, from: 500, to: 1800, vel: 0.06, pink: true });
      V.bell(eng, d(0.5), t + 0.08, P(10), { kind: 'glass', vel: 0.04, decay: 1.2, strike: false });
    },
    eyeDot(t) {
      V.noiseHit(eng, d(0.15), t, { freq: 4200, q: 1.8, vel: 0.16, decay: 0.05 });
      V.woodblock(eng, d(0.2), t, { freq: 1800, vel: 0.1, decay: 0.04 });
      V.bell(eng, d(0.6), t + 0.02, P(13), { kind: 'chime', vel: 0.12, decay: 1.6 });
    },
    dragonRoar(t) {
      V.drum(eng, d(0.4), t, { kind: 'big', vel: 0.75, pitch: 0.85 });
      V.gong(eng, d(0.5), t + 0.02, { kind: 'big', vel: 0.3, decay: 4.0 });
      V.noiseHit(eng, d(0.3), t, { type: 'lowpass', freq: 420, freqTo: 120, vel: 0.35, decay: 0.9 });
      V.whoosh(eng, d(0.35), t + 0.12, { dur: 1.3, from: 260, to: 2800, vel: 0.14, pink: true });
      [5, 8, 10].forEach((idx, i) => V.flute(eng, d(0.4), t + 0.35 + i * 0.12, P(idx + 5 > 12 ? idx : idx + 2), i === 2 ? 0.9 : 0.12, { kind: 'dizi', vel: 0.18, grace: i === 2 ? 2 : 0 }));
      eng.duckMusic(0.45, 0.8, 1.4);
    },
    residentStep(t) {
      V.pluck(eng, d(0.2), t, P(8), { kind: 'pipa', vel: 0.14 });
      V.pluck(eng, d(0.2), t + 0.09, P(6), { kind: 'pipa', vel: 0.12 });
      V.noiseHit(eng, d(0.1), t + 0.6, { freq: 900, q: 1.2, vel: 0.05, decay: 0.08 });
    },
    chongping(t) {
      V.pluck(eng, d(0.7), t, P(-7), { kind: 'qin', vel: 0.5 });
      V.pluck(eng, d(0.7), t + 0.02, P(-2), { kind: 'qin', vel: 0.3 });
      V.whoosh(eng, d(0.3), t, { dur: 0.6, from: 2200, to: 900, vel: 0.05, pink: true, q: 0.5 });
      V.pluck(eng, d(0.7), t + 0.9, P(1), { kind: 'qin', vel: 0.35, vibrato: 4.5 });
    },
    wake(t) {
      V.bell(eng, d(0.7), t, P(8), { kind: 'chime', vel: 0.09, decay: 2.2 });
      V.bell(eng, d(0.7), t + 0.06, P(11), { kind: 'chime', vel: 0.05, decay: 1.8 });
      V.flute(eng, d(0.5), t + 0.3, P(3), 1.4, { kind: 'xiao', vel: 0.1 });
    },
  };
}

/** 接菜的材质声：蒸笼竹、托盘木、铜壶、藤篮、纸灯、冰、船、弹簧… */
function materialHit(eng, d, t, kind, impact, idx) {
  const vel = 0.75 + impact * 0.5;
  switch (kind) {
    case 'steamer':
      V.woodblock(eng, d(0.12), t, { freq: 640, vel: 0.24 * vel, decay: 0.07 });
      V.noiseHit(eng, d(0.05), t, { freq: 2600, q: 1.2, vel: 0.06 * vel, decay: 0.025 });
      break;
    case 'waiter':
    case 'official':
      V.woodblock(eng, d(0.12), t, { freq: 480, vel: 0.28 * vel, decay: 0.08 });
      V.bell(eng, d(0.3), t + 0.006, 2600 + idx * 60, { kind: 'glass', vel: 0.045 * vel, decay: 0.2, strike: false });
      break;
    case 'kettle':
      V.bell(eng, d(0.3), t, 820, { kind: 'bronze', vel: 0.1 * vel, decay: 0.55 });
      V.woodblock(eng, d(0.1), t, { freq: 300, vel: 0.18 * vel, decay: 0.08 });
      break;
    case 'pulley':
    case 'outerPulley':
      V.noiseHit(eng, d(0.08), t, { freq: 3000, q: 0.8, vel: 0.11 * vel, decay: 0.06 });
      V.creak(eng, d(0.1), t, { dur: 0.16, freq: 140, vel: 0.06 });
      V.woodblock(eng, d(0.1), t, { freq: 380, vel: 0.14 * vel, decay: 0.07 });
      break;
    case 'cuju':
      V.drum(eng, d(0.1), t, { kind: 'tang', pitch: 1.45, vel: 0.28 * vel });
      break;
    case 'acrobat':
      V.drum(eng, d(0.08), t, { kind: 'soft', vel: 0.3 * vel });
      V.noiseHit(eng, d(0.05), t, { type: 'lowpass', freq: 700, vel: 0.12 * vel, decay: 0.06 });
      break;
    case 'lantern':
    case 'kiteGlider':
      V.noiseHit(eng, d(0.12), t, { type: 'lowpass', freq: 950, vel: 0.13 * vel, decay: 0.1 });
      V.bell(eng, d(0.4), t, pentaFreq(idx + 10), { kind: 'chime', vel: 0.04, decay: 0.9, strike: false });
      break;
    case 'iceSled':
      V.bell(eng, d(0.35), t, 3100, { kind: 'glass', vel: 0.07 * vel, decay: 0.45, strike: false });
      V.woodblock(eng, d(0.1), t, { freq: 900, vel: 0.12 * vel, decay: 0.05 });
      break;
    case 'sailBoat':
    case 'waterWheel':
      V.woodblock(eng, d(0.15), t, { freq: 340, vel: 0.24 * vel, decay: 0.1 });
      V.splash(eng, d(0.2), t + 0.01, { vel: 0.11 * vel });
      break;
    case 'springStage':
      V.boing(eng, d(0.15), t, { vel: 0.15 * vel, freq: 160 });
      break;
    case 'pinballGear':
      V.bell(eng, d(0.25), t, 700, { kind: 'bronze', vel: 0.1 * vel, decay: 0.32 });
      break;
    case 'fireworkMortar':
      V.woodblock(eng, d(0.12), t, { freq: 300, vel: 0.22 * vel, decay: 0.09 });
      V.crackle(eng, d(0.1), t, { dur: 0.12, vel: 0.06, hp: 3000 });
      break;
    default:
      if (kind.startsWith('outer')) V.woodblock(eng, d(0.2), t, { freq: 220, vel: 0.3 * vel, decay: 0.14 });
      else V.woodblock(eng, d(0.12), t, { freq: 520, vel: 0.25 * vel, decay: 0.08 });
  }
}
