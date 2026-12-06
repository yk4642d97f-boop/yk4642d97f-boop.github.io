/**
 * 中国五声音阶（宫商角徵羽）Web Audio 程序化音效、触感反馈与分层随看客演化古乐合奏
 */
export class SongAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.pentatonic = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];
    this.ensembleTimer = 0;
    this.ensembleStep = 0;
  }

  _ensureCtx() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(flag) {
    this.muted = flag;
  }

  _pluck(freq, dur = 0.35, vol = 0.14, type = 'triangle', slideTo = null) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    }
    gain.gain.setValueAtTime(Math.max(0.0001, vol), t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur);
  }

  _noiseBurst(dur = 0.2, bandFreq = 1200, vol = 0.12, q = 1.2) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const bufSize = Math.max(256, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = bandFreq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  /**
   * 随台下看客人数渐进叠加的多层五声宋乐伴奏（tier 0: 孤琴 -> 1: 琵琶 -> 2: 竹笛 -> 3: 满堂锣鼓）
   */
  updateEnsemble(dt, warmthTier, active) {
    if (!active || this.muted || !this.ctx || this.ctx.state !== 'running') return;
    this.ensembleTimer -= dt;
    if (this.ensembleTimer > 0) return;

    const interval = warmthTier >= 3 ? 0.42 : warmthTier === 2 ? 0.54 : warmthTier === 1 ? 0.68 : 0.92;
    this.ensembleTimer = interval;
    const idx = this.ensembleStep % this.pentatonic.length;
    const baseNote = this.pentatonic[(idx * 3 + (this.ensembleStep >> 2)) % this.pentatonic.length];

    // Tier 0+: 清冷古琴散音
    if (this.ensembleStep % 2 === 0) {
      this._pluck(baseNote * 0.5, 0.95, 0.045, 'sine');
    }

    // Tier 1+: 琵琶清脆轮指拨弦
    if (warmthTier >= 1) {
      this._pluck(baseNote, 0.24, 0.038, 'triangle');
      if (this.ensembleStep % 3 === 1) {
        setTimeout(() => this._pluck(baseNote * 1.5, 0.2, 0.028, 'triangle'), 95);
      }
    }

    // Tier 2+: 竹笛悠扬五度长音
    if (warmthTier >= 2 && this.ensembleStep % 4 === 0) {
      this._pluck(baseNote * 1.5, 0.85, 0.032, 'sine');
    }

    // Tier 3: 满堂欢庆拍板与轻鼓
    if (warmthTier >= 3) {
      if (this.ensembleStep % 4 === 0) {
        this._pluck(110, 0.28, 0.06, 'sine', 52);
      }
      if (this.ensembleStep % 4 === 2) {
        this._noiseBurst(0.055, 2200, 0.03, 2.2);
      }
    }

    this.ensembleStep += 1;
  }

  play(kind, param = 1) {
    if (this.muted) return;
    const pickNote = () => this.pentatonic[Math.floor(Math.random() * this.pentatonic.length)];

    if (kind === 'bulletEnter') {
      this._pluck(660, 0.1, 0.09, 'triangle');
      this._pluck(330, 0.22, 0.08, 'sine');
      this._whoosh(0.28, 2400, 500, 0.05);
    } else if (kind === 'dash') {
      this._pluck(pickNote(), 0.22, 0.12, 'triangle');
    } else if (kind === 'possess') {
      const f = pickNote();
      this._pluck(f, 0.28, 0.14, 'triangle');
      setTimeout(() => this._pluck(f * 1.5, 0.26, 0.1, 'sine'), 50);
    } else if (kind === 'charge') {
      this._pluck(523.25, 0.09, 0.06, 'sine');
    } else if (kind === 'alert') {
      this._pluck(698.46, 0.11, 0.12, 'square');
    } else if (kind === 'steam') {
      this._noiseBurst(0.26, 1400, 0.16, 1.0);
    } else if (kind === 'drum') {
      this._pluck(145, 0.42, 0.35, 'sine', 48);
    } else if (kind === 'kick' || kind === 'toss') {
      this._pluck(220, 0.14, 0.14, 'sine');
      this._pluck(440, 0.12, 0.08, 'triangle');
    } else if (kind === 'checkpoint') {
      [261.63, 329.63, 392.0, 523.25].forEach((n, idx) => {
        setTimeout(() => this._pluck(n, 0.42, 0.13, 'triangle'), idx * 75);
      });
    } else if (kind === 'fail') {
      this._pluck(246.94, 0.22, 0.14, 'sawtooth');
      setTimeout(() => this._pluck(196.0, 0.3, 0.12, 'sawtooth'), 100);
    } else if (kind === 'ending') {
      [261.63, 293.66, 392.0, 523.25, 659.25, 783.99].forEach((n, idx) => {
        setTimeout(() => this._pluck(n, 0.95, 0.16, 'sine'), idx * 165);
      });
    } else if (kind === 'woodSlide') {
      this._noiseBurst(0.14, 420, 0.1, 2.5);
      this._pluck(148, 0.14, 0.08, 'triangle', 112);
    } else if (kind === 'mortiseLock') {
      this._pluck(190, 0.12, 0.2, 'triangle', 95);
      this._pluck(1180, 0.09, 0.1, 'sine');
    } else if (kind === 'hingeFold') {
      this._pluck(165, 0.2, 0.12, 'sawtooth', 235);
      setTimeout(() => this._pluck(587.33, 0.25, 0.09, 'triangle'), 40);
    } else if (kind === 'borderBreak') {
      const combo = Math.max(1, Math.min(8, Number(param) || 1));
      const scale = Math.pow(1.122, combo - 1);
      const base = this.pentatonic[(combo - 1) % this.pentatonic.length] * scale;
      this._pluck(base, 0.28, 0.15, 'triangle');
      setTimeout(() => this._pluck(base * 1.5, 0.32, 0.12, 'sine'), 45);
    } else if (kind === 'iceShatter') {
      this._noiseBurst(0.22, 3400, 0.18, 0.9);
      [880, 1174.66, 1567.98].forEach((f, idx) => {
        setTimeout(() => this._pluck(f, 0.22, 0.11, 'sine'), idx * 35);
      });
    } else if (kind === 'gearPinball') {
      this._pluck(880, 0.16, 0.14, 'triangle', 1046);
      this._pluck(1320, 0.12, 0.09, 'sine');
    } else if (kind === 'chimeBell') {
      const stack = Math.max(1, Math.min(3, Number(param) || 1));
      const notes = [392.0, 523.25, 659.25];
      const f = notes[stack - 1];
      this._pluck(f, 0.78, 0.18, 'sine');
      this._pluck(f * 2.0, 0.45, 0.09, 'triangle');
    } else if (kind === 'lanternPop') {
      const idx = Math.max(1, Math.min(12, Number(param) || 1));
      const f = this.pentatonic[(idx - 1) % this.pentatonic.length] * (idx > 6 ? 1.5 : 1.0);
      this._pluck(f, 0.26, 0.11, 'sine');
    } else if (kind === 'curtainSwish') {
      this._noiseBurst(0.28, 720, 0.13, 0.8);
    } else if (kind === 'bellowsGale') {
      this._noiseBurst(0.65, 920, 0.17, 0.7);
      this._pluck(196, 0.4, 0.08, 'sine', 293);
    } else if (kind === 'warDrum') {
      this._pluck(118, 0.65, 0.4, 'sine', 40);
      this._noiseBurst(0.18, 320, 0.22, 0.8);
    } else if (kind === 'crowdCheer') {
      this._noiseBurst(0.55, 1650, 0.11, 0.6);
      [392.0, 440.0, 523.25, 659.25].forEach((n, idx) => {
        setTimeout(() => this._pluck(n, 0.45, 0.1, 'triangle'), idx * 60);
      });
    } else if (kind === 'aimSnap') {
      this._pluck(1046.5, 0.07, 0.055, 'sine');
    } else if (kind === 'perfectRelay') {
      this._pluck(523.25, 0.18, 0.14, 'triangle');
      setTimeout(() => this._pluck(783.99, 0.24, 0.12, 'sine'), 40);
    } else if (kind === 'guidePing') {
      this._pluck(659.25, 0.22, 0.1, 'sine');
      setTimeout(() => this._pluck(987.77, 0.28, 0.09, 'triangle'), 55);
    } else if (kind === 'catch') {
      // 木托盘接住：一声短促木响 + 低音"噗"
      this._pluck(392.0, 0.1, 0.09, 'triangle');
      this._pluck(196.0, 0.14, 0.07, 'sine', 150);
      this._noiseBurst(0.05, 900, 0.06, 1.6);
    } else if (kind === 'land') {
      this._noiseBurst(0.07, 520, 0.08, 1.2);
      this._pluck(140, 0.12, 0.08, 'sine', 90);
    } else if (kind === 'splat') {
      this._noiseBurst(0.18, 380, 0.16, 0.9);
      this._pluck(120, 0.22, 0.13, 'sine', 55);
    } else if (kind === 'launch') {
      const full = Number(param) > 0;
      this._whoosh(full ? 0.3 : 0.2, 500, full ? 3200 : 2200, full ? 0.11 : 0.07);
      this._pluck(full ? 523.25 : 392.0, 0.12, 0.07, 'triangle', full ? 784 : 523);
    } else if (kind === 'chargeTick') {
      const r = Math.max(0, Math.min(1, Number(param) || 0));
      this._pluck(392 + r * 560, 0.05, 0.032, 'sine');
    } else if (kind === 'chargeFull') {
      this._pluck(1046.5, 0.18, 0.08, 'triangle');
      setTimeout(() => this._pluck(1568, 0.16, 0.05, 'sine'), 35);
    } else if (kind === 'riverThaw') {
      // 冰裂 → 水声
      this._noiseBurst(0.3, 3000, 0.16, 0.9);
      [1318.5, 1046.5, 880, 659.25].forEach((f, i) => setTimeout(() => this._pluck(f, 0.3, 0.07, 'sine'), 60 + i * 70));
      setTimeout(() => this._whoosh(0.8, 300, 900, 0.06), 200);
    } else if (kind === 'moonFull') {
      // 月圆：宫商角徵羽一记长和弦
      [392.0, 523.25, 659.25, 783.99].forEach((f, i) => setTimeout(() => this._pluck(f, 1.6, 0.07, 'sine'), i * 90));
      setTimeout(() => this._pluck(1567.98, 1.2, 0.035, 'triangle'), 420);
    } else if (kind === 'skip') {
      this._pluck(1174.66, 0.08, 0.06, 'sine', 1567.98);
      this._noiseBurst(0.05, 2600, 0.05, 2.0);
    } else if (kind === 'splash') {
      this._noiseBurst(0.32, 520, 0.16, 0.7);
      this._pluck(130, 0.25, 0.1, 'sine', 70);
    } else if (kind === 'moonPortal') {
      this._whoosh(0.7, 380, 3200, 0.08);
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => setTimeout(() => this._pluck(f, 0.5, 0.07, 'sine'), i * 80));
    } else if (kind === 'shadowLand') {
      // 落在影子上：像落在一张绷紧的皮影亮子上
      this._noiseBurst(0.09, 300, 0.09, 1.4);
      this._pluck(196, 0.16, 0.06, 'triangle', 165);
    } else if (kind === 'shadowFlick') {
      this._whoosh(0.22, 2200, 600, 0.06);
    } else if (kind === 'shadowCross') {
      this._pluck(293.66, 0.32, 0.1, 'triangle');
      setTimeout(() => this._pluck(440, 0.4, 0.08, 'sine'), 60);
    } else if (kind === 'eyeDot') {
      // 一点：笔锋落纸"嗒"的一声
      this._noiseBurst(0.06, 4200, 0.18, 1.8);
      this._pluck(1760, 0.18, 0.1, 'sine');
    } else if (kind === 'dragonRoar') {
      this._pluck(73.4, 2.2, 0.32, 'sine', 55);
      this._noiseBurst(0.6, 240, 0.2, 0.6);
      setTimeout(() => this._whoosh(1.2, 300, 2600, 0.1), 120);
      [587.33, 783.99, 1174.66].forEach((f, i) => setTimeout(() => this._pluck(f, 0.7, 0.06, 'triangle'), 300 + i * 110));
    } else if (kind === 'residentStep') {
      this._pluck(880, 0.08, 0.07, 'triangle');
      setTimeout(() => this._pluck(659.25, 0.1, 0.06, 'triangle'), 90);
      setTimeout(() => this._noiseBurst(0.05, 700, 0.06, 1.6), 600);
    } else if (kind === 'chongping') {
      // 定格：一声琴、一阵纸响，然后安静
      this._noiseBurst(0.5, 1800, 0.05, 0.5);
      this._pluck(220, 3.2, 0.13, 'sine');
      this._pluck(440, 2.4, 0.04, 'triangle');
      setTimeout(() => this._pluck(329.63, 2.6, 0.07, 'sine'), 900);
    } else if (kind === 'wake') {
      this._pluck(880, 1.8, 0.06, 'sine');
      this._pluck(1318.5, 1.4, 0.03, 'sine');
    }
  }

  /** 风声扫频（出手 / 入子弹时间） */
  _whoosh(dur = 0.25, fromFreq = 600, toFreq = 2400, vol = 0.08) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const bufSize = Math.max(256, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      const t = i / bufSize;
      data[i] = (Math.random() * 2 - 1) * Math.sin(t * Math.PI);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.4;
    const t0 = ctx.currentTime;
    filter.frequency.setValueAtTime(fromFreq, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, toFreq), t0 + dur);
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }
}
