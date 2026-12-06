import { clamp, damp, lerp, rand, pentaFreq, reportError } from '../core.js';
import { pluck, tremolo, flute, sheng, bell, gong, cymbal, drum, clapper, woodblock } from './Voices.js';
import { SCORES } from './Scores.js';

/**
 * 自适应宋乐导演
 *  - 前瞻调度（Web Audio 时钟），十六分音符为最小格
 *  - 曲目：title 封面 / fanlou 樊楼 / theater 剧场 / finale 终局 / ending 谢幕
 *  - 声部按"层"混音，随楼层、看客、冷暖、子弹时间实时增减
 *  - 子弹时间：乐队真的放慢 + 低通闷住；导引卷轴打开时压低
 */
const LOOKAHEAD = 0.14;
const LAYERS = ['lead', 'lead2', 'accomp', 'bass', 'perc', 'drums', 'gongs', 'pad', 'bells', 'stinger'];
const CUE_BPM = { title: 64, fanlou: 112, theater: 72, finale: 132, ending: 58 };

export class MusicDirector {
  constructor(eng) {
    this.eng = eng;
    const ctx = eng.ctx;
    this.out = ctx.createGain();
    this.out.connect(eng.buses.music.input);
    this.layers = {};
    this.layerVal = {};
    for (const name of LAYERS) {
      const g = ctx.createGain();
      g.gain.value = name === 'stinger' ? 1 : 0;
      g.connect(this.out);
      this.layers[name] = g;
      this.layerVal[name] = g.gain.value;
    }
    this.cueName = null;
    this.step = 0;
    this.nextTime = 0;
    this.bpm = 100;
    this.bpmTarget = 100;
    this.tempo = 1;
    this.part = 'A1';
    this.params = { floor: 1, tier: 0, warm: false, cold: 0, bullet: 0, guide: 0 };
    this._lastCutoff = 0;
    this._lastLevel = -1;
    this._pendingCue = null;
    this._dests = {};
    for (const name of LAYERS) this._dests[name] = (node) => node.connect(this.layers[name]);
  }

  D(layer) {
    return this._dests[layer];
  }

  on(layer) {
    return this.layerVal[layer] > 0.02;
  }

  /** 切曲：delay 秒后从第 0 步起奏（期间旧曲余音自然衰减） */
  setCue(name, delay = 0) {
    if (name === this.cueName && !this._pendingCue) return;
    const now = this.eng.now;
    if (delay > 0) {
      this._pendingCue = { name, at: now + delay };
      this.cueName = null;
      return;
    }
    this._pendingCue = null;
    this.cueName = name;
    this.step = 0;
    this.nextTime = Math.max(this.nextTime, now + 0.04);
    if (name) {
      this.bpmTarget = CUE_BPM[name] || 100;
      this.bpm = this.bpmTarget;
    }
  }

  update(dt, p) {
    Object.assign(this.params, p);
    const eng = this.eng;
    if (!eng.ready) return;
    const now = eng.now;
    if (this._pendingCue && now >= this._pendingCue.at) {
      const { name } = this._pendingCue;
      this._pendingCue = null;
      this.cueName = null;
      this.setCue(name);
      this.nextTime = Math.max(now + 0.02, this.nextTime);
    }

    // 子弹时间：放慢 + 闷；导引打开：压低；菜凉：更暗
    const bp = this.params.bullet;
    const tempoTarget = 1 - 0.42 * bp;
    this.tempo = damp(this.tempo, tempoTarget, tempoTarget < this.tempo ? 12 : 5, dt);
    if (this.cueName === 'theater') {
      const tier = this.params.tier;
      this.bpmTarget = [70, 80, 88, 96][clamp(tier, 0, 3)];
    }
    this.bpm = damp(this.bpm, this.bpmTarget, 0.8, dt);

    const m = eng.buses.music;
    const oct = 4.3 * bp + 1.4 * this.params.guide + 1.1 * this.params.cold;
    const cutoff = 18000 / Math.pow(2, oct);
    if (Math.abs(cutoff - this._lastCutoff) / Math.max(1, this._lastCutoff) > 0.02) {
      m.filter.frequency.setTargetAtTime(cutoff, now, 0.05);
      this._lastCutoff = cutoff;
    }
    const level = (1 - 0.28 * bp) * (1 - 0.45 * this.params.guide);
    if (Math.abs(level - this._lastLevel) > 0.01) {
      m.level.gain.setTargetAtTime(level, now, 0.08);
      this._lastLevel = level;
    }

    // 声部混音
    const mix = this._mix();
    for (const name of LAYERS) {
      if (name === 'stinger') continue;
      const target = mix[name] || 0;
      if (Math.abs(target - this.layerVal[name]) > 0.01) {
        this.layers[name].gain.setTargetAtTime(target, now, target > this.layerVal[name] ? 0.35 : 0.6);
        this.layerVal[name] = target;
      }
    }

    this.tick();
  }

  tick() {
    const eng = this.eng;
    if (!this.cueName || !eng.canPlay) return;
    const now = eng.now;
    if (this.nextTime < now - 0.3) this.nextTime = now + 0.05;
    let guard = 0;
    while (this.nextTime < now + LOOKAHEAD && guard++ < 24) {
      const sd = 60 / (this.bpm * this.tempo) / 4;
      try {
        this._schedule(this.step, this.nextTime, sd);
      } catch (err) {
        reportError('music', err);
      }
      this.nextTime += sd;
      this.step += 1;
    }
  }

  _mix() {
    const p = this.params;
    switch (this.cueName) {
      case 'title':
        return { lead: 1, lead2: 0.9, bass: 0.85, bells: 0.8, pad: 0.35 };
      case 'fanlou': {
        const f = p.floor;
        const warmth = 1 - p.cold;
        return {
          lead: 1,
          lead2: f >= 2 ? 0.85 : this.part === 'A1' ? 0 : 0.6,
          accomp: 0.85,
          bass: 0.85,
          perc: 0.9,
          drums: f >= 3 ? 0.9 : f >= 2 ? 0.5 : 0,
          pad: (f >= 2 ? 0.7 : 0.45) * warmth,
          bells: p.cold * 0.9,
        };
      }
      case 'theater': {
        const t = p.tier;
        const warm = p.warm;
        return {
          lead: 1,
          lead2: t >= 2 ? 0.8 : !warm ? 0.75 : 0.35,
          accomp: t >= 1 || warm ? 0.8 : 0,
          bass: 0.85,
          perc: t >= 1 ? 0.75 : p.piying ? 0.6 : 0,
          drums: t >= 2 ? 0.8 : 0,
          gongs: t >= 3 ? 0.85 : t >= 2 ? 0.4 : 0,
          pad: warm ? 0.6 : 0.3,
          bells: warm ? 0.15 : 0.7,
        };
      }
      case 'finale':
        return { lead: 1, lead2: 1, accomp: 0.8, bass: 0.9, perc: 0.9, drums: 0.9, gongs: 1, pad: 0.5 };
      case 'ending':
        return { lead: 1, lead2: 0.85, bass: 0.8, pad: 0.7, bells: 0.6 };
      default:
        return {};
    }
  }

  _schedule(step, t, sd) {
    switch (this.cueName) {
      case 'title':
        return this._title(step, t, sd, false);
      case 'ending':
        return this._title(step, t, sd, true);
      case 'fanlou':
        return this._fanlou(step, t, sd);
      case 'theater':
        return this._theater(step, t, sd);
      case 'finale':
        return this._finale(step, t, sd);
      default:
        return undefined;
    }
  }

  // ------------------------------------------------------------ 封面 / 谢幕
  _title(step, t, sd, ending) {
    const eng = this.eng;
    const Q = SCORES.titleQin;
    const X = SCORES.titleXiao;
    const s = step % Q.total;
    const bar = (s / 16) | 0;
    const sib = s % 16;
    const root = Q.roots[bar];
    for (const n of Q.at(s)) {
      const f = pentaFreq(n.idx);
      const dur = n.dur * sd;
      if (ending) {
        pluck(eng, this.D('lead'), t, f, { kind: 'zheng', vel: 0.5, slideFrom: n.scoop ? -150 : 0, bend: n.fall ? -120 : 0, bendAt: dur * 0.6, vibrato: n.trem ? 5.2 : 0 });
      } else {
        pluck(eng, this.D('lead'), t, f, { kind: 'qin', vel: 0.62, slideFrom: n.scoop ? -200 : 0, slideTime: 0.16, bend: n.fall ? -200 : 0, bendAt: dur * 0.55, bendTime: 0.3, vibrato: n.trem ? 4.6 : 0 });
      }
    }
    if (this.on('lead2')) {
      for (const n of X.at(s)) {
        flute(eng, this.D('lead2'), t, pentaFreq(n.idx), n.dur * sd * 0.94, { kind: 'xiao', vel: 0.22, scoop: true, pan: 0.2 });
      }
    }
    if (sib === 0 && this.on('bass')) {
      pluck(eng, this.D('bass'), t, pentaFreq(root), { kind: 'qin', vel: 0.4, pan: -0.1 });
    }
    if (sib === 8 && bar % 2 === 1 && this.on('bells')) {
      bell(eng, this.D('bells'), t, pentaFreq(root + 17), { kind: 'chime', vel: 0.045, decay: 2.6, strike: false, pan: rand(-0.4, 0.4) });
    }
    if (sib === 0 && bar % 4 === 0 && this.on('pad')) {
      sheng(eng, this.D('pad'), t, [pentaFreq(root + 5), pentaFreq(root + 8)], sd * 32, { vel: 0.16, attack: 1.2, release: 1.4, cutoff: 1500 });
    }
  }

  // ------------------------------------------------------------ 樊楼
  _fanlou(step, t, sd) {
    const eng = this.eng;
    const A = SCORES.fanlouA;
    const B = SCORES.fanlouB;
    const formLen = A.total * 2 + B.total;
    const s = step % formLen;
    let sec = A;
    let local = s;
    if (s >= A.total && s < A.total + B.total) {
      sec = B;
      local = s - A.total;
      this.part = 'B';
    } else if (s >= A.total + B.total) {
      local = s - A.total - B.total;
      this.part = 'A2';
    } else {
      this.part = 'A1';
    }
    const bar = (local / 8) | 0;
    const sib = local % 8;
    const root = sec.roots[bar];
    const p = this.params;

    for (const n of sec.at(local)) {
      const f = pentaFreq(n.idx);
      const dur = n.dur * sd;
      if (n.trem && n.dur >= 4) {
        tremolo(eng, this.D('lead'), t, f, dur * 0.9, { vel: 0.3, pan: -0.18 });
      } else {
        pluck(eng, this.D('lead'), t, f, { kind: 'pipa', vel: sib === 0 ? 0.46 : 0.38, dur, damp: 0.14, pan: -0.18, slideFrom: n.scoop ? -100 : 0 });
      }
      if (this.on('lead2')) {
        const hi = n.idx + 5 <= 10 ? n.idx + 5 : n.idx;
        flute(eng, this.D('lead2'), t, pentaFreq(hi), dur * 0.95, {
          kind: 'dizi',
          vel: 0.15,
          grace: n.grace || (n.dur >= 4 && Math.random() < 0.4) ? 2 : 0,
          scoop: n.scoop,
          vib: n.trem ? 1.3 : 0.8,
          pan: 0.22,
        });
      }
      if (this.on('bells') && n.dur >= 2 && Math.random() < 0.55) {
        bell(eng, this.D('bells'), t + sd, pentaFreq(n.idx + 10), { kind: 'glass', vel: 0.04, decay: 1.1, strike: false, pan: rand(-0.5, 0.5) });
      }
    }

    // 古筝分解和弦（八分）
    if (sib % 2 === 0 && this.on('accomp')) {
      const pat = [-5, -2, 0, -2];
      pluck(eng, this.D('accomp'), t, pentaFreq(root + pat[sib / 2]), { kind: 'zheng', vel: sib === 0 ? 0.3 : 0.21, pan: 0.28 });
    } else if (p.floor >= 3 && sib % 2 === 1 && this.on('accomp')) {
      pluck(eng, this.D('accomp'), t, pentaFreq(root + 3), { kind: 'zheng', vel: 0.1, pan: 0.32 });
    }

    // 阮：根音 + 五度
    if (this.on('bass')) {
      const low = root >= 0 ? root - 10 : root - 5;
      if (sib === 0) pluck(eng, this.D('bass'), t, pentaFreq(low), { kind: 'ruan', vel: 0.55 });
      else if (sib === 4) pluck(eng, this.D('bass'), t, pentaFreq(low + 3), { kind: 'ruan', vel: 0.3 });
    }

    // 拍板 + 梆子"眼"，乐句尾板鼓加花
    if (this.on('perc')) {
      if (sib === 0) clapper(eng, this.D('perc'), t, { vel: 0.26 });
      if (sib === 4) woodblock(eng, this.D('perc'), t, { freq: 1250, vel: 0.12, decay: 0.05, pan: 0.3 });
      if (bar % 4 === 3 && sib >= 4) drum(eng, this.D('perc'), t, { kind: 'ban', vel: sib === 4 ? 0.28 : 0.2 });
    }

    // 堂鼓（二楼起）
    if (this.on('drums')) {
      if (sib === 0) drum(eng, this.D('drums'), t, { kind: 'tang', vel: 0.4 });
      if (sib === 6 && bar % 2 === 1) drum(eng, this.D('drums'), t, { kind: 'tang', vel: 0.26, pitch: 1.12 });
      if (p.floor >= 3 && (sib === 3 || sib === 7)) drum(eng, this.D('drums'), t, { kind: 'ban', vel: 0.11 });
    }

    // 笙：两小节一换的和声垫
    if (sib === 0 && bar % 2 === 0 && this.on('pad')) {
      sheng(eng, this.D('pad'), t, [pentaFreq(root), pentaFreq(root + 3), pentaFreq(root + 5)], sd * 16 * 0.96, { vel: 0.26, attack: 0.3, release: 0.4 });
    }
  }

  // ------------------------------------------------------------ 剧场
  _theater(step, t, sd) {
    const eng = this.eng;
    const p = this.params;
    const S = p.warm ? SCORES.theaterWarm : SCORES.theaterCold;
    const s = step % S.total;
    const bar = (s / 16) | 0;
    const sib = s % 16;
    const root = S.roots[bar];
    const tier = p.tier;
    const sparse = !p.warm && tier === 0;

    for (const n of S.at(s)) {
      const f = pentaFreq(n.idx);
      const dur = n.dur * sd;
      if (sparse) {
        pluck(eng, this.D('lead'), t, f, { kind: 'qin', vel: 0.6, slideFrom: n.scoop ? -200 : 0, slideTime: 0.15, vibrato: n.trem ? 4.6 : 0 });
        if (bar >= 4 && this.on('lead2')) flute(eng, this.D('lead2'), t, f, dur * 0.95, { kind: 'xiao', vel: 0.18, scoop: n.scoop });
      } else {
        if (n.trem && n.dur >= 6) tremolo(eng, this.D('lead'), t, f, dur * 0.9, { vel: 0.3, pan: -0.15 });
        else pluck(eng, this.D('lead'), t, f, { kind: 'pipa', vel: 0.42, dur, damp: 0.2, pan: -0.15, slideFrom: n.scoop ? -100 : 0 });
        if (this.on('lead2')) {
          const hi = tier >= 2 ? n.idx + 5 : n.idx;
          flute(eng, this.D('lead2'), t, pentaFreq(Math.min(hi, 11)), dur * 0.95, { kind: tier >= 2 ? 'dizi' : 'xiao', vel: tier >= 2 ? 0.15 : 0.17, grace: tier >= 2 && n.dur >= 8 ? 2 : 0, scoop: n.scoop, pan: 0.2 });
        }
      }
      if (this.on('bells') && !p.warm && Math.random() < 0.35) {
        bell(eng, this.D('bells'), t + sd * 2, pentaFreq(n.idx + 10), { kind: 'glass', vel: 0.035, decay: 1.5, strike: false, pan: rand(-0.6, 0.6) });
      }
    }

    // 低音：冷时琴的空五度，暖时阮
    if (this.on('bass')) {
      if (sparse) {
        if (sib === 0) {
          pluck(eng, this.D('bass'), t, pentaFreq(root - 5), { kind: 'qin', vel: 0.4 });
          pluck(eng, this.D('bass'), t + 0.03, pentaFreq(root - 2), { kind: 'qin', vel: 0.22 });
        }
      } else {
        const low = root >= 0 ? root - 10 : root - 5;
        if (sib === 0) pluck(eng, this.D('bass'), t, pentaFreq(low), { kind: 'ruan', vel: 0.55 });
        if (sib === 8) pluck(eng, this.D('bass'), t, pentaFreq(low + 3), { kind: 'ruan', vel: 0.32 });
      }
    }

    // 古筝流水
    if (this.on('accomp') && sib % 2 === 0) {
      const pat = tier >= 2 ? [-5, -2, 0, 3, 5, 3, 0, -2] : [-5, -2, 0, -2, -5, -2, 0, -2];
      pluck(eng, this.D('accomp'), t, pentaFreq(root + pat[sib / 2]), { kind: 'zheng', vel: sib === 0 ? 0.26 : 0.17, pan: 0.3 });
    }

    if (this.on('perc')) {
      if (sib === 0) clapper(eng, this.D('perc'), t, { vel: 0.22 });
      if (sib === 8) woodblock(eng, this.D('perc'), t, { freq: 1180, vel: 0.1, decay: 0.05, pan: 0.3 });
      // 影戏灯一亮，台后的影戏班子就起了：碗碗（小铜碗，华县皮影"碗碗腔"的名字就从它来）点在后半拍，梆子垫着
      if (p.piying) {
        if (sib === 4 || sib === 12) bell(eng, this.D('perc'), t, pentaFreq(sib === 4 ? 15 : 13), { kind: 'glass', vel: 0.05, decay: 0.32, pan: -0.25 });
        if (sib === 6 || sib === 14) woodblock(eng, this.D('perc'), t, { freq: 1680, vel: 0.07, decay: 0.035, pan: 0.35 });
      }
    }
    if (this.on('drums')) {
      if (sib === 0) drum(eng, this.D('drums'), t, { kind: 'tang', vel: 0.38 });
      if (sib === 10) drum(eng, this.D('drums'), t, { kind: 'tang', vel: 0.24, pitch: 1.1 });
      if (bar % 4 === 3 && sib >= 12) drum(eng, this.D('drums'), t, { kind: 'ban', vel: 0.12 + (sib - 12) * 0.04 });
    }
    if (this.on('gongs')) {
      if (sib === 0 && bar % 2 === 0) {
        gong(eng, this.D('gongs'), t, { kind: 'big', vel: tier >= 3 ? 0.2 : 0.12 });
        cymbal(eng, this.D('gongs'), t, { vel: 0.1, decay: 0.9 });
      }
      if (sib === 8 && tier >= 3) gong(eng, this.D('gongs'), t, { kind: 'small', vel: 0.12 });
    }
    if (sib === 0 && bar % 2 === 0 && this.on('pad')) {
      sheng(eng, this.D('pad'), t, [pentaFreq(root), pentaFreq(root + 3), pentaFreq(root + 5)], sd * 32 * 0.96, { vel: p.warm ? 0.26 : 0.18, attack: 0.6, release: 0.8, cutoff: p.warm ? 2300 : 1400 });
    }
  }

  // ------------------------------------------------------------ 终局锣鼓
  _finale(step, t, sd) {
    const eng = this.eng;
    const S = SCORES.finale;
    const s = step % S.total;
    const bar = (s / 8) | 0;
    const sib = s % 8;
    const root = S.roots[bar];

    for (const n of S.at(s)) {
      const f = pentaFreq(n.idx);
      const dur = n.dur * sd;
      if (n.trem && n.dur >= 4) tremolo(eng, this.D('lead'), t, f, dur * 0.9, { vel: 0.3, rate: 0.055, pan: -0.2 });
      else pluck(eng, this.D('lead'), t, f, { kind: 'pipa', vel: 0.4, dur, damp: 0.1, pan: -0.2 });
      flute(eng, this.D('lead2'), t, pentaFreq(Math.min(n.idx + 5, 11)), dur * 0.95, { kind: 'dizi', vel: 0.17, grace: n.grace || n.dur >= 4 ? 2 : 0, pan: 0.22 });
    }
    if (this.on('accomp')) {
      const pat = [-5, -2, 0, 3, 5, 3, 0, -2];
      pluck(eng, this.D('accomp'), t, pentaFreq(root + pat[sib]), { kind: 'zheng', vel: sib % 2 ? 0.12 : 0.2, pan: 0.3 });
    }
    if (this.on('bass')) {
      const low = root >= 0 ? root - 10 : root - 5;
      if (sib === 0) pluck(eng, this.D('bass'), t, pentaFreq(low), { kind: 'ruan', vel: 0.6 });
      if (sib === 4) pluck(eng, this.D('bass'), t, pentaFreq(low + 3), { kind: 'ruan', vel: 0.36 });
    }
    // 锣鼓经：仓 才 | 仓 才 | 令才 令才 | 仓 —
    const cang = () => {
      gong(eng, this.D('gongs'), t, { kind: 'big', vel: 0.16, decay: 2.2 });
      cymbal(eng, this.D('gongs'), t, { vel: 0.13, decay: 0.5 });
      drum(eng, this.D('drums'), t, { kind: 'tang', vel: 0.42 });
    };
    const cai = () => cymbal(eng, this.D('gongs'), t, { vel: 0.09, decay: 0.16 });
    const ling = () => gong(eng, this.D('gongs'), t, { kind: 'small', vel: 0.11 });
    const pb = bar % 4;
    if (pb <= 1) {
      if (sib === 0) cang();
      if (sib === 4) cai();
    } else if (pb === 2) {
      if (sib === 0 || sib === 4) ling();
      if (sib === 2 || sib === 6) cai();
    } else if (sib === 0) {
      cang();
    }
    if (this.on('perc')) {
      if (sib === 0) clapper(eng, this.D('perc'), t, { vel: 0.24 });
      if (sib % 2 === 1) drum(eng, this.D('perc'), t, { kind: 'ban', vel: 0.08 + (sib === 7 ? 0.06 : 0) });
    }
  }

  // ------------------------------------------------------------ 过门 / 点缀
  stinger(name, arg = 0) {
    const eng = this.eng;
    if (!eng.canPlay) return;
    const t0 = eng.now + 0.03;
    const D = this.D('stinger');
    if (name === 'intro') {
      // 板鼓由慢到快的"急急风"开场，落在一记"仓"上
      const times = [0, 0.15, 0.28, 0.39, 0.48, 0.56, 0.62, 0.67, 0.71, 0.745];
      times.forEach((dt, i) => drum(eng, D, t0 + dt, { kind: 'ban', vel: 0.14 + i * 0.025 }));
      const tc = t0 + 0.84;
      gong(eng, D, tc, { kind: 'big', vel: 0.3, decay: 2.6 });
      cymbal(eng, D, tc, { vel: 0.18, decay: 1.0 });
      drum(eng, D, tc, { kind: 'tang', vel: 0.55 });
      for (let i = 0; i <= 10; i++) pluck(eng, D, tc + 0.02 + i * 0.022, pentaFreq(i - 2), { kind: 'pipa', vel: 0.22 + i * 0.012, pan: -0.2 + i * 0.04 });
    } else if (name === 'reveal') {
      gong(eng, D, t0, { kind: 'big', vel: 0.36, decay: 4.0 });
      sheng(eng, D, t0 + 0.1, [pentaFreq(-5), pentaFreq(-2), pentaFreq(0), pentaFreq(1)], 3.2, { vel: 0.4, attack: 1.4, release: 1.6, cutoff: 1800 });
      for (let i = 0; i < 18; i++) pluck(eng, D, t0 + 0.6 + i * 0.038, pentaFreq(i - 5), { kind: 'zheng', vel: 0.16 + i * 0.006, pan: -0.5 + i * 0.055 });
      bell(eng, D, t0 + 1.35, pentaFreq(13), { kind: 'chime', vel: 0.09, decay: 3.2 });
    } else if (name === 'floorUp') {
      const top = 5 + arg * 2;
      for (let i = 0; i <= top; i++) pluck(eng, D, t0 + i * 0.026, pentaFreq(i), { kind: 'zheng', vel: 0.16 + i * 0.012, pan: -0.4 + i * 0.06 });
      const te = t0 + (top + 1) * 0.026;
      bell(eng, D, te, pentaFreq(top), { kind: 'chime', vel: 0.2, decay: 1.8 });
      clapper(eng, D, te, { vel: 0.3 });
    } else if (name === 'revive') {
      gong(eng, D, t0, { kind: 'small', vel: 0.28 });
      [5, 8, 10].forEach((idx, i) => bell(eng, D, t0 + 0.05 + i * 0.045, pentaFreq(idx), { kind: 'chime', vel: 0.14, decay: 2.2 }));
      [3, 4, 5].forEach((idx, i) => flute(eng, D, t0 + 0.12 + i * 0.13, pentaFreq(idx + 5), i === 2 ? 0.7 : 0.12, { kind: 'dizi', vel: 0.2, grace: i === 2 ? 2 : 0 }));
    } else if (name === 'finale') {
      [0, 0.3, 0.6].forEach((dt, i) => {
        gong(eng, D, t0 + dt, { kind: 'big', vel: 0.2 + i * 0.06, decay: 2.8 });
        cymbal(eng, D, t0 + dt, { vel: 0.16, decay: 0.9 });
        drum(eng, D, t0 + dt, { kind: 'big', vel: 0.5 });
      });
    } else if (name === 'fail') {
      flute(eng, D, t0, pentaFreq(2), 0.55, { kind: 'dizi', vel: 0.18, slideTo: pentaFreq(-1) });
      drum(eng, D, t0, { kind: 'soft', vel: 0.32 });
    }
  }
}
