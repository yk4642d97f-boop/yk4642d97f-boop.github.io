import { clamp, lerp, rand, pick, pentaFreq } from '../core.js';
import * as V from './Voices.js';

/**
 * 环境声床：
 *  - 樊楼：市井人声（三段共振峰噪声，随机起伏）、后厨灶火（低吼 + 炭火噼啪）、远处鸟鸣、檐下风铃
 *  - 剧场：空台风雪（带通呼啸，随剧场回暖减弱）、木构吱呀、随人数增长的看客低语
 *  - 终局 / 谢幕：满堂人声 + 零星爆竹
 */
export class Ambience {
  constructor(eng) {
    this.eng = eng;
    this.beds = null;
    this.timers = { bird: rand(2, 5), chime: rand(5, 9), creak: rand(6, 12), crack: rand(1, 2), murmur: 0, gust: rand(5, 9) };
    this.p = { scene: 'title', floor: 1, warmth: 0, audience: 0, bullet: 0, snow: false };
    this._last = {};
    this._lastCut = 0;
  }

  _dest() {
    return (node) => this.eng.out('amb', node);
  }

  _build() {
    const eng = this.eng;
    const ctx = eng.ctx;
    const dest = this._dest();
    const beds = {};

    {
      const g = ctx.createGain();
      g.gain.value = 0;
      dest(g);
      const src = eng.noiseSource(eng.pink, true);
      const bands = [[320, 1.1], [780, 1.4], [2100, 1.8]].map(([f, q]) => {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = f;
        bp.Q.value = q;
        const bg = ctx.createGain();
        bg.gain.value = 0.5;
        src.connect(bp);
        bp.connect(bg);
        bg.connect(g);
        return bg;
      });
      src.start();
      beds.market = { gain: g, bands };
    }

    {
      const g = ctx.createGain();
      g.gain.value = 0;
      dest(g);
      const roar = eng.noiseSource(eng.brown, true);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 340;
      const rg = ctx.createGain();
      rg.gain.value = 0.7;
      roar.connect(lp);
      lp.connect(rg);
      rg.connect(g);
      const cr = ctx.createBufferSource();
      cr.buffer = eng.crackleBuf;
      cr.loop = true;
      cr.playbackRate.value = 0.8;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1500;
      const cg = ctx.createGain();
      cg.gain.value = 0.45;
      cr.connect(hp);
      hp.connect(cg);
      cg.connect(g);
      roar.start();
      cr.start();
      beds.fire = { gain: g };
    }

    {
      const g = ctx.createGain();
      g.gain.value = 0;
      dest(g);
      const src = eng.noiseSource(eng.pink, true);
      for (const [f, q, depth, rate, amp] of [[430, 3.5, 170, 0.085, 1], [980, 5, 300, 0.061, 0.45]]) {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = f;
        bp.Q.value = q;
        const lfo = ctx.createOscillator();
        lfo.frequency.value = rate;
        const lg = ctx.createGain();
        lg.gain.value = depth;
        lfo.connect(lg);
        lg.connect(bp.frequency);
        const bg = ctx.createGain();
        bg.gain.value = amp * 1.6;
        src.connect(bp);
        bp.connect(bg);
        bg.connect(g);
        lfo.start();
      }
      src.start();
      beds.wind = { gain: g };
    }

    {
      const g = ctx.createGain();
      g.gain.value = 0;
      dest(g);
      const mod = ctx.createGain();
      mod.gain.value = 0.8;
      mod.connect(g);
      const src = eng.noiseSource(eng.pink, true);
      for (const [f, q, a] of [[480, 0.9, 1], [1250, 1.3, 0.6], [2600, 2, 0.2]]) {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = f;
        bp.Q.value = q;
        const bg = ctx.createGain();
        bg.gain.value = a;
        src.connect(bp);
        bp.connect(bg);
        bg.connect(mod);
      }
      src.start();
      beds.crowd = { gain: g, mod };
    }
    this.beds = beds;
  }

  update(dt, p) {
    const eng = this.eng;
    if (!eng.ready || !eng.canPlay) return;
    if (!this.beds) this._build();
    Object.assign(this.p, p);
    const s = this.p.scene;
    const now = eng.now;
    const floor = this.p.floor;
    const targets = {
      market: s === 'title' ? 0.3 : s === 'fanlou' ? clamp(0.28 - (floor - 1) * 0.08, 0.1, 0.3) : 0,
      fire: s === 'fanlou' ? (floor === 1 ? 0.34 : floor === 2 ? 0.1 : 0.04) : s === 'title' ? 0.07 : 0,
      wind:
        s === 'theater'
          ? lerp(0.5, 0.1, clamp(this.p.warmth, 0, 1)) * (this.p.snow ? 1.25 : 1)
          : s === 'reveal'
          ? 0.38
          : s === 'fanlou' && floor === 3
          ? 0.16
          : 0,
      crowd: s === 'theater' || s === 'finale' || s === 'ending' ? clamp(this.p.audience, 0, 1) * (s === 'finale' ? 0.7 : 0.42) : 0,
    };
    for (const [k, v] of Object.entries(targets)) {
      const bed = this.beds[k];
      if (!bed) continue;
      if (Math.abs((this._last[k] ?? -1) - v) > 0.005) {
        bed.gain.gain.setTargetAtTime(v, now, 0.9);
        this._last[k] = v;
      }
    }

    const cutoff = 16000 / Math.pow(2, 3.2 * this.p.bullet);
    if (Math.abs(this._lastCut - cutoff) / cutoff > 0.03) {
      eng.buses.amb.filter.frequency.setTargetAtTime(cutoff, now, 0.06);
      this._lastCut = cutoff;
    }

    const T = this.timers;
    T.murmur -= dt;
    if (T.murmur <= 0) {
      T.murmur = rand(0.35, 1.1);
      for (const bg of this.beds.market.bands) bg.gain.setTargetAtTime(rand(0.25, 0.85), now, 0.3);
      this.beds.crowd.mod.gain.setTargetAtTime(rand(0.55, 1.0), now, 0.4);
    }

    const dest = this._dest();
    if (s === 'title' || s === 'fanlou') {
      T.bird -= dt;
      if (T.bird <= 0) {
        T.bird = rand(3.5, 9);
        const pan = rand(-0.85, 0.85);
        V.chirp(eng, dest, now + 0.02, { vel: 0.03, pan });
        if (Math.random() < 0.4) V.chirp(eng, dest, now + rand(0.5, 0.9), { vel: 0.022, pan: -pan * 0.7 });
      }
      T.chime -= dt;
      if (T.chime <= 0) {
        T.chime = rand(6, 14);
        const n = 1 + ((Math.random() * 3) | 0);
        const pan = rand(-0.6, 0.6);
        for (let i = 0; i < n; i++) {
          V.bell(eng, dest, now + 0.02 + i * rand(0.12, 0.3), pentaFreq(pick([10, 11, 12, 13, 15])), { kind: 'chime', vel: 0.02, decay: 2.2, strike: false, pan });
        }
      }
    }
    if (s === 'theater') {
      T.creak -= dt;
      if (T.creak <= 0) {
        T.creak = rand(8, 16);
        V.creak(eng, dest, now + 0.02, { dur: rand(0.3, 0.6), freq: rand(60, 110), vel: 0.03 });
      }
      T.gust -= dt;
      if (T.gust <= 0 && this.beds.wind) {
        T.gust = rand(6, 12);
        const base = targets.wind;
        if (base > 0.05) {
          const g = this.beds.wind.gain.gain;
          g.setTargetAtTime(base * 1.8, now, 0.6);
          g.setTargetAtTime(base, now + 1.6, 1.0);
        }
      }
    }
    if (s === 'finale' || s === 'ending') {
      T.crack -= dt;
      if (T.crack <= 0) {
        T.crack = s === 'finale' ? rand(0.7, 2.0) : rand(3, 6);
        V.crackle(eng, dest, now + 0.02, { dur: rand(0.4, 1.1), vel: 0.11, hp: 1200, pan: rand(-0.8, 0.8) });
      }
    }
  }
}
