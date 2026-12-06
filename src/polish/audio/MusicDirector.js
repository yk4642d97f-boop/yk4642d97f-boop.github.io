import { clamp, damp, rand, pentaFreq, midiFreq, reportError } from '../core.js';
import {
  pluck,
  tremolo,
  flute,
  sheng,
  bell,
  gong,
  gongSwell,
  cymbal,
  drum,
  clapper,
  woodblock,
  erhu,
  ErhuLine,
  yangqin,
  yangqinRoll,
  horn,
  strings,
  brush,
  whoosh,
} from './Voices.js';
import { SONGS, THEATER_CHORUS_POS, locate, chordAt, nextChord } from './Scores.js';

/**
 * 音乐导演 · 时代曲 × 宋乐
 *
 * 梦里的戏班不分朝代：琵琶、筝、箫、笙、锣鼓是宋家班子，
 * 扬琴（走了音的酒吧钢琴味）、二胡（会滑会推的蓝调嗓子）、阮的走句低音、竹刷与弱音唢呐，是老上海 / 老香港夜总会里那支乐队。
 * 全部旋律原创：主题《月光谣》（抒情慢板）、序幕《打工仔》（shuffle 蓝调）、舞龙《闹龙》。
 *
 *  - 前瞻调度（Web Audio 时钟），十六分音符为最小格；swing 只推后拍的八分音符
 *  - 曲目：title 封面 / fanlou 樊楼 / theater 剧场 / dragon 舞龙 / finale 终局 / ending 谢幕
 *  - 声部按"层"混音，随楼层、看客、冷暖、子弹时间、画中、拎画实时增减
 *  - "时刻"（moment）：月满 → 剧场音乐在下一拍跳进副歌、二胡独唱；画落位 → 乐队在下一拍从头齐奏；秀才醒 → 谢幕曲跳进副歌
 *  - 拎画：一把常驻的二胡跟着拎的远近一级级往上拉，每上一级扬琴点一下
 */
const LOOKAHEAD = 0.14;
const LAYERS = ['lead', 'lead2', 'accomp', 'keys', 'bass', 'perc', 'drums', 'gongs', 'pad', 'bells', 'stinger', 'pull'];
const FIXED = new Set(['stinger', 'pull']);
const CUE_BPM = { title: 68, fanlou: 112, theater: 64, finale: 124, ending: 70, dragon: 136 };
const THEATER_BPM = [64, 70, 84, 92];
// 拎画的五声阶梯：D4（二胡空弦）→ F#6
const PULL_LADDER = [62, 64, 66, 69, 71, 74, 76, 78, 81, 83, 86, 88, 90];
const F = (m) => midiFreq(m);

/** 不低于 lo 的第一个音高类为 pc 的音 */
function placePc(pc, lo) {
  return lo + ((((pc - lo) % 12) + 12) % 12);
}

/** 低音区的根音：E2–D#3 */
function bassMidi(ch) {
  return placePc(ch.pc, 40);
}

/** "空心"和弦（三音 + 七音 / 六音 + 九音）：爵士钢琴、时代曲乐队里最常见的那种轻巧和弦 */
function shellVoicing(ch, lo = 62) {
  const r = ch.pc;
  const sev = ch.seventh || (ch.minor ? 10 : 9);
  const a = placePc((r + ch.third) % 12, lo);
  const b = placePc((r + sev) % 12, a + 1);
  const c = placePc((r + 2) % 12, b + 1);
  return [a, b, c];
}

/** 密集三和弦（垫底用） */
function triad(ch, lo = 60) {
  const a = placePc(ch.pc, lo);
  return [a, placePc((ch.pc + ch.third) % 12, a + 1), placePc((ch.pc + 7) % 12, a + 1)].sort((x, y) => x - y);
}

/** 分解和弦的八个八分音 */
function arpTones(ch, lo = 50) {
  const R = placePc(ch.pc, lo);
  const T = R + ch.third;
  const V = R + 7;
  return [R, V, R + 12, T + 12, V + 12, T + 12, R + 12, V];
}

/** 平行四度：上面那个音往下一个纯四度；落在属七和弦的大七度（或小和弦的大三度）上就收成大三度 */
function fourthBelow(m, ch) {
  const low = m - 5;
  const pc = ((low % 12) + 12) % 12;
  if (ch.dom && pc === (ch.pc + 11) % 12) return m - 4;
  if (ch.minor && pc === (ch.pc + 4) % 12) return m - 4;
  return low;
}

export class MusicDirector {
  constructor(eng) {
    this.eng = eng;
    const ctx = eng.ctx;
    this.out = ctx.createGain();
    this.out.connect(eng.buses.music.input);
    // 不进低通的那一路（画里传出来的八音盒）：直接接在音乐总线的低通之后
    this.clear = ctx.createGain();
    this.clear.gain.value = 0.9;
    this.clear.connect(eng.buses.music.level);
    this.clearDest = (node) => node.connect(this.clear);
    this.layers = {};
    this.layerVal = {};
    for (const name of LAYERS) {
      const g = ctx.createGain();
      g.gain.value = FIXED.has(name) ? 1 : 0;
      g.connect(this.out);
      this.layers[name] = g;
      this.layerVal[name] = g.gain.value;
    }
    this.cueName = null;
    this.step = 0;
    this.pos = 0;
    this.nextTime = 0;
    this.bpm = 100;
    this.bpmTarget = 100;
    this.tempo = 1;
    this.part = 'A1';
    this.params = { floor: 1, tier: 0, warm: false, cold: 0, bullet: 0, guide: 0, piying: 0, painting: 0, pull: 0, pullState: 'off', woke: false, dragon: false };
    this._lastCutoff = 0;
    this._lastLevel = -1;
    this._pendingCue = null;
    this._jump = null;
    this._holdUntil = 0;
    this._revealAt = -100;
    this._featureBars = 0;
    this._boostBars = 0;
    this._lastMoon = -100;
    this.tl = 0;
    this.pullVoice = null;
    this.pullStep = -1;
    this._pullStart = 0;
    this._dests = {};
    for (const name of LAYERS) this._dests[name] = (node) => node.connect(this.layers[name]);
  }

  D(layer) {
    return this._dests[layer];
  }

  on(layer) {
    return this.layerVal[layer] > 0.02;
  }

  /** 切曲：delay 秒后从 startPos 起奏（期间旧曲余音自然衰减） */
  setCue(name, delay = 0, startPos = 0) {
    if (name === this.cueName && !this._pendingCue) return;
    const now = this.eng.now;
    if (delay > 0) {
      this._pendingCue = { name, at: now + delay, startPos };
      this.cueName = null;
      return;
    }
    this._pendingCue = null;
    this.cueName = name;
    this.step = 0;
    this.pos = startPos;
    this._jump = null;
    this.nextTime = Math.max(this.nextTime, now + 0.04);
    if (name) {
      this.bpmTarget = name === 'theater' ? THEATER_BPM[this._theaterLevel()] : CUE_BPM[name] || 100;
      this.bpm = this.bpmTarget;
    }
  }

  /** 揭幕那一句唱完之前，剧场音乐先别进 */
  holdLeft() {
    return Math.max(0, this._holdUntil - this.eng.now);
  }

  /** 揭幕刚唱过《月光谣》头两小节：剧场从第三小节接着往下奏 */
  revealStartPos() {
    return this.eng.now - this._revealAt < 14 ? 32 : 0;
  }

  update(dt, p) {
    Object.assign(this.params, p);
    const eng = this.eng;
    if (!eng.ready) return;
    const now = eng.now;
    if (this._pendingCue && now >= this._pendingCue.at) {
      const { name, startPos } = this._pendingCue;
      this._pendingCue = null;
      this.cueName = null;
      this.setCue(name, 0, startPos);
      this.nextTime = Math.max(now + 0.02, this.nextTime);
    }

    // 子弹时间：放慢 + 闷；导引打开：压低；菜凉：更暗；镜头推进画里：整支乐队像隔着一层绢
    const bp = this.params.bullet;
    const tempoTarget = 1 - 0.42 * bp;
    this.tempo = damp(this.tempo, tempoTarget, tempoTarget < this.tempo ? 12 : 5, dt);
    if (this.cueName === 'theater') this.bpmTarget = THEATER_BPM[this.tl];
    this.bpm = damp(this.bpm, this.bpmTarget, 0.8, dt);

    const m = eng.buses.music;
    const oct = 4.3 * bp + 1.4 * this.params.guide + 1.1 * this.params.cold + 1.7 * (this.params.painting || 0);
    const cutoff = 18000 / Math.pow(2, oct);
    if (Math.abs(cutoff - this._lastCutoff) / Math.max(1, this._lastCutoff) > 0.02) {
      m.filter.frequency.setTargetAtTime(cutoff, now, 0.08);
      this._lastCutoff = cutoff;
    }
    const level = (1 - 0.28 * bp) * (1 - 0.45 * this.params.guide);
    if (Math.abs(level - this._lastLevel) > 0.01) {
      m.level.gain.setTargetAtTime(level, now, 0.08);
      this._lastLevel = level;
    }

    // 声部混音（序幕一楼、谢幕书案上声部稀，整体抬一点，和音效的比例跟旧曲一致）
    const mix = this._mix();
    const trim = this.cueName === 'fanlou' ? [1.3, 1.3, 1.15, 1.1][clamp(this.params.floor | 0, 0, 3)] : this.cueName === 'ending' && !this.params.woke ? 1.2 : 1;
    for (const name of LAYERS) {
      if (FIXED.has(name)) continue;
      const target = (mix[name] || 0) * trim;
      if (Math.abs(target - this.layerVal[name]) > 0.01) {
        this.layers[name].gain.setTargetAtTime(target, now, target > this.layerVal[name] ? 0.35 : 0.6);
        this.layerVal[name] = target;
      }
    }

    try {
      this._updatePull();
    } catch (err) {
      reportError('music', err);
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
      // "时刻"在拍点上跳段
      if (this._jump && this._jump.cue === this.cueName && this.pos % this._jump.grid === 0) {
        this.pos = this._jump.to;
        this._jump = null;
      }
      try {
        this._schedule(this.pos, this.nextTime, sd);
      } catch (err) {
        reportError('music', err);
      }
      this.nextTime += sd;
      this.step += 1;
      this.pos += 1;
    }
  }

  /** 剧场此刻该奏到第几层：0 空台落雪 / 1 有了人气 / 2 摇摆起来 / 3 满堂 */
  _theaterLevel() {
    const p = this.params;
    let lvl = clamp(p.tier | 0, 0, 3);
    if (p.warm) lvl = Math.max(2, lvl);
    if (this._boostBars > 0) lvl = Math.min(3, lvl + 1);
    // 月满那一段：不管台下多热闹，都收成一支 swing 慢板，让二胡把副歌唱出来
    if (this._featureBars > 0) lvl = 2;
    return lvl;
  }

  _mix() {
    const p = this.params;
    switch (this.cueName) {
      case 'title':
        return { lead: 1, lead2: 0.85, accomp: 0.7, keys: 0.7, bass: 0.75, pad: 0.6, bells: 0.7 };
      case 'fanlou': {
        const f = p.floor;
        const warmth = 1 - p.cold;
        return {
          lead: 1,
          lead2: 0.9,
          keys: 0.9,
          accomp: f >= 2 ? 0.85 : 0,
          bass: 0.85,
          perc: 0.8,
          drums: f >= 3 ? 0.85 : f >= 2 ? 0.6 : 0,
          gongs: f >= 3 ? 0.6 : f >= 2 ? 0.3 : 0,
          pad: (f >= 3 ? 0.55 : f >= 2 ? 0.4 : 0) * warmth,
          bells: p.cold * 0.9,
        };
      }
      case 'theater': {
        const lvl = this.tl;
        const pulling = p.pullState === 'drag' || p.pullState === 'settle';
        const thin = pulling ? 0.28 : 1;
        const pv = 1 - 0.35 * clamp(p.painting || 0, 0, 1);
        const k = thin * pv;
        return {
          lead: 1 * k,
          lead2: (lvl >= 2 ? 0.8 : 0.7) * k,
          accomp: (lvl === 0 ? 0.75 : 0.7) * k,
          keys: (lvl >= 1 ? 0.75 : 0) * k,
          bass: 0.85 * (pulling ? 0.55 : 1) * pv,
          perc: (lvl >= 1 || p.piying ? 0.75 : 0) * k,
          drums: (lvl >= 2 ? 0.75 : 0) * k,
          gongs: (lvl >= 3 ? 0.8 : lvl >= 2 ? 0.35 : 0) * k,
          pad: (lvl >= 2 ? 0.6 : 0.4) * (pulling ? 0.7 : 1) * pv,
          bells: (lvl >= 2 ? 0.15 : 0.7) * k,
        };
      }
      case 'dragon':
        return { lead: 1, lead2: 0.85, accomp: 0.7, keys: 0.75, bass: 0.85, perc: 0.75, drums: 0.8, gongs: 0.75, pad: 0.4 };
      case 'finale':
        return { lead: 1, lead2: 1, accomp: 0.8, keys: 0.8, bass: 0.9, perc: 0.9, drums: 0.9, gongs: 1, pad: 0.55 };
      case 'ending': {
        const w = p.woke ? 1 : 0;
        return { lead: 1, lead2: 0.6 + 0.3 * w, accomp: 0.6, keys: 0.75, bass: 0.75, perc: 0.55 * w, drums: 0, pad: 0.6 + 0.15 * w, bells: 0.6 };
      }
      default:
        return {};
    }
  }

  _schedule(pos, t, sd) {
    switch (this.cueName) {
      case 'title':
        return this._ballad(pos, t, sd, 'title');
      case 'ending':
        return this._ballad(pos, t, sd, 'ending');
      case 'fanlou':
        return this._blues(pos, t, sd);
      case 'theater':
        return this._theater(pos, t, sd);
      case 'dragon':
        return this._dragon(pos, t, sd);
      case 'finale':
        return this._finale(pos, t, sd);
      default:
        return undefined;
    }
  }

  // ------------------------------------------------------------ 演奏小工具
  /** 二胡奏谱上的一个音：同一口气里相邻小音程带滑音，标了 / 的从下面推上来，标了 \ 的尾音下掉 */
  _erhuNote(dest, t, n, sd, o = {}) {
    const oct = (o.oct || 0) * 12;
    const iv = n.prevMidi ? n.midi - n.prevMidi : 99;
    const slide = n.gap === 0 && iv !== 0 && Math.abs(iv) <= 5;
    erhu(this.eng, dest, t, F(n.midi + oct), n.dur * sd * (o.legato ?? 0.97), {
      vel: o.vel ?? 0.12,
      bright: o.bright,
      from: slide ? F(n.prevMidi + oct) : 0,
      glide: Math.abs(iv) <= 2 ? 0.055 : 0.085,
      scoop: n.scoop ? 160 : 0,
      fall: n.fall ? 230 : 0,
      vib: n.trem ? 1.35 : n.dur >= 6 ? 1 : 0.55,
      attack: n.accent ? 0.04 : 0.07,
      pan: o.pan ?? -0.08,
    });
  }

  /** 琵琶奏谱上的一个音：长音轮指，标了 / 的推弦滑入 */
  _pipaNote(dest, t, n, sd, o = {}) {
    const f = F(n.midi + (o.oct || 0) * 12);
    const dur = n.dur * sd;
    const vel = o.vel ?? 0.36;
    if (n.trem && n.dur >= 4) {
      tremolo(this.eng, dest, t, f, dur * 0.92, { vel: vel * 0.72, pan: o.pan });
    } else {
      pluck(this.eng, dest, t, f, {
        kind: 'pipa',
        vel,
        dur,
        damp: 0.12,
        pan: o.pan,
        slideFrom: n.scoop ? -150 : 0,
        slideTime: 0.07,
        bend: n.fall ? -160 : 0,
        bendAt: dur * 0.6,
        bendTime: 0.12,
      });
    }
  }

  /** 走句低音：一拍根音，二拍三音或五音，三拍五音，四拍从半音外"接"下一个和弦的根音 */
  _walk(F0, pos, sib, ch) {
    const beat = (sib / 4) | 0;
    const R = bassMidi(ch);
    if (beat === 0) return R;
    if (beat === 1) return ((pos / 16) | 0) % 2 ? R + 7 : R + ch.third;
    if (beat === 2) return R + 7;
    const nc = nextChord(F0, pos);
    const NR = bassMidi(nc);
    return NR + (NR > R + 6 ? -1 : 1);
  }

  _zhengGliss(dest, t, lo = -5, n = 12, vel = 0.11, step = 0.034) {
    for (let i = 0; i < n; i++) pluck(this.eng, dest, t + i * step, pentaFreq(lo + i), { kind: 'zheng', vel: vel + i * 0.005, pan: -0.45 + (i / n) * 0.9 });
  }

  // ------------------------------------------------------------ 封面 / 谢幕：《月光谣》
  _ballad(pos, t, sd, mode) {
    const eng = this.eng;
    const p = this.params;
    const L = locate(SONGS.moon, pos);
    const { sec, local, bar, sib, pass } = L;
    const ch = chordAt(sec, bar, sib);
    const isB = sec.name === 'moonB';
    const woke = mode === 'ending' && p.woke;
    const second = pass % 2 === 1;
    const swing = woke ? 0.45 : 0;
    const so = (s) => (swing && s % 4 === 2 ? swing * sd * 0.6667 : 0);
    const tt = t + so(sib);

    // —— 主旋律（二胡在高八度——它最甜的那一段；箫在原调） ——
    for (const n of sec.mel.at(local)) {
      if (mode === 'title') {
        if (!second) this._erhuNote(this.D('lead'), tt, n, sd, { vel: 0.14, oct: 1 });
        else flute(eng, this.D('lead'), tt, F(n.midi), n.dur * sd * 0.95, { kind: 'xiao', vel: 0.11, scoop: n.scoop, vib: n.trem ? 1.3 : 1 });
      } else if (!woke && !isB && !second) {
        // 谢幕第一段：扬琴轻轻奏旋律（像书案上一只八音盒）
        if (n.trem || n.dur >= 8) yangqinRoll(eng, this.D('lead'), tt, F(n.midi + 12), n.dur * sd * 0.9, { vel: 0.25, strings: 2, detune: 5, pan: -0.1 });
        else yangqin(eng, this.D('lead'), tt, F(n.midi + 12), { vel: 0.36, strings: 2, detune: 5, pan: -0.1 });
      } else {
        this._erhuNote(this.D('lead'), tt, n, sd, { vel: woke ? 0.13 : 0.12, oct: 1 });
      }
    }
    // —— 第二遍 / 醒来以后：对位声部（封面里中胡在原调拉对位，谢幕里笛子高八度吹）——
    if ((second || woke) && sec.alt && this.on('lead2')) {
      for (const n of sec.alt.at(local)) {
        if (mode === 'title') this._erhuNote(this.D('lead2'), tt, n, sd, { vel: 0.06, pan: 0.2, bright: 3000 });
        else flute(eng, this.D('lead2'), tt, F(n.midi + 12), n.dur * sd * 0.95, { kind: 'dizi', vel: 0.09, pan: 0.22, vib: 0.8 });
      }
    }

    // —— 扬琴：分解和弦（醒来以后换成 Charleston 空心和弦）——
    if (this.on('keys')) {
      if (woke) {
        if (sib === 0 || sib === 6) {
          for (const m of shellVoicing(ch, 62)) yangqin(eng, this.D('keys'), tt + rand(0, 0.006), F(m), { vel: 0.085, strings: 2, detune: 6, dur: sd * 2.6, damp: 0.1, tick: false, pan: 0.25 });
        }
      } else if (sib % 2 === 0) {
        const arp = arpTones(ch, 50);
        const k = (sib / 2) % 8;
        const soft = mode === 'ending' && !woke;
        yangqin(eng, this.D('keys'), t, F(arp[k]), { vel: (k === 0 ? 0.15 : 0.1) * (soft ? 1.25 : 1), strings: 2, detune: 4, pan: 0.25, tick: k === 0 });
      }
    }
    // —— 阮：一、三拍（醒来以后走句）——
    if (this.on('bass')) {
      if (woke && sib % 4 === 0) {
        pluck(eng, this.D('bass'), t, F(this._walk(SONGS.moon, pos, sib, ch)), { kind: 'ruan', vel: sib === 0 ? 0.5 : 0.38, dur: sd * 3.4, damp: 0.1 });
      } else if (!woke && (sib === 0 || sib === 8)) {
        const R = bassMidi(ch);
        pluck(eng, this.D('bass'), t, F(sib === 0 ? R : R + 7), { kind: 'ruan', vel: sib === 0 ? 0.55 : 0.34, pan: -0.05 });
      }
    }
    // —— 胡琴群：每个和弦铺一层 ——
    const halfBar = sec.chords[bar].length === 2;
    if (this.on('pad') && (sib === 0 || (halfBar && sib === 8))) {
      strings(eng, this.D('pad'), t, triad(ch, 62).map(F), sd * (halfBar ? 8 : 16) * 0.98, { vel: woke ? 0.13 : mode === 'ending' ? 0.14 : 0.1, attack: 0.5, release: 0.9, cutoff: 2200 });
    }
    // —— 乐句尾：古筝一把上行刮奏 ——
    if (this.on('accomp') && bar % 4 === 3 && sib === 10) this._zhengGliss(this.D('accomp'), t, -3, 11, 0.09);
    // —— 钢片琴：句中一点亮 ——
    if (this.on('bells') && bar % 2 === 1 && sib === 8) {
      bell(eng, this.D('bells'), t, F(placePc((ch.pc + ch.third) % 12, 86)), { kind: 'celesta', vel: 0.05, decay: 1.6, strike: false, pan: rand(-0.4, 0.4) });
    }
    // —— 醒来以后：竹刷与碰铃的 swing ——
    if (woke && this.on('perc')) {
      if (sib === 4 || sib === 12) brush(eng, this.D('perc'), t, { vel: 0.05, dur: 0.2 });
      if (sib % 4 === 0) cymbal(eng, this.D('perc'), t, { vel: 0.022, decay: 0.3, pan: 0.35 });
      if (sib === 6 || sib === 14) cymbal(eng, this.D('perc'), tt, { vel: 0.016, decay: 0.2, pan: 0.35 });
    }
  }

  // ------------------------------------------------------------ 樊楼：《打工仔》
  _blues(pos, t, sd) {
    const eng = this.eng;
    const p = this.params;
    const L = locate(SONGS.blues, pos);
    const { sec, local, bar, sib, si } = L;
    const ch = chordAt(sec, bar, sib);
    const f = p.floor;
    // shuffle：后半拍的八分推到接近三连音的位置（"咚—哒 咚—哒"的跑堂步子）
    const so = (s) => (s % 4 === 2 ? 0.85 * sd * 0.6667 : 0);
    const tt = t + so(sib);
    const isA = si === 0;
    this.part = isA ? 'A' : 'B';

    // —— 旋律：A 遍琵琶在低处叫、二胡在高处应；B 遍扬琴平行四度、琵琶在长音里塞过门 ——
    if (isA) {
      for (const n of sec.mel.at(local)) this._pipaNote(this.D('lead'), tt, n, sd, { vel: 0.5, pan: -0.2 });
      if (this.on('lead2')) for (const n of sec.resp.at(local)) this._erhuNote(this.D('lead2'), tt, n, sd, { vel: 0.14, pan: 0.18, oct: 1 });
    } else {
      for (const n of sec.mel.at(local)) {
        const hi = F(n.midi);
        const lo = F(fourthBelow(n.midi, ch));
        const dur = n.dur * sd;
        if (n.trem && n.dur >= 6) {
          yangqinRoll(eng, this.D('lead'), tt, hi, dur * 0.9, { vel: 0.29, strings: 3, detune: 9, pan: -0.15 });
          yangqinRoll(eng, this.D('lead'), tt + 0.012, lo, dur * 0.9, { vel: 0.22, strings: 3, detune: 9, pan: -0.15 });
        } else {
          yangqin(eng, this.D('lead'), tt, hi, { vel: 0.36, strings: 3, detune: 9, dur, damp: 0.34, pan: -0.15 });
          yangqin(eng, this.D('lead'), tt + 0.004, lo, { vel: 0.28, strings: 3, detune: 9, dur, damp: 0.34, pan: -0.15, tick: false });
        }
      }
      if (this.on('lead2')) for (const n of sec.fill.at(local)) this._pipaNote(this.D('lead2'), tt, n, sd, { vel: 0.38, pan: 0.22 });
    }

    // —— 扬琴伴奏：A 遍 Charleston（一拍 + 二拍后半），B 遍二、四拍反拍 ——
    if (this.on('keys')) {
      const hits = isA ? sib === 0 || sib === 6 : sib === 4 || sib === 12;
      if (hits) {
        const tk = isA ? tt : t;
        for (const m of shellVoicing(ch, 62)) yangqin(eng, this.D('keys'), tk + rand(0, 0.007), F(m), { vel: 0.15, strings: 2, detune: 8, dur: sd * 2.4, damp: 0.07, pan: 0.28, tick: false });
      }
    }

    // —— 弱音唢呐：跑堂的"嘿！"（二楼起 B 遍、三楼两遍都有）——
    const punchOn = this.on('accomp') && (isA ? f >= 3 : f >= 2);
    if (punchOn && (((bar === 3 || bar === 7) && sib === 14) || (bar === 11 && (sib === 6 || sib === 14)))) {
      const v = shellVoicing(ch, 64);
      horn(eng, this.D('accomp'), tt, v.map(F), sd * 1.7, { vel: 0.14, pan: 0.1 });
    }
    if (punchOn && bar === 0 && local === 0) horn(eng, this.D('accomp'), t, shellVoicing(ch, 64).map(F), sd * 3, { vel: 0.12 });

    // —— 阮：boogie 走句（一楼起就走四分音符，一楼轻些；三楼最后四小节加八分）——
    if (this.on('bass')) {
      const R = bassMidi(ch);
      const pat = bar % 2 === 0 ? [0, 4, 7, 9] : [10, 9, 7, 4];
      if (sib % 4 === 0) {
        const k = sib / 4;
        const soft = f >= 2 ? 1 : 0.85;
        pluck(eng, this.D('bass'), t, F(R + pat[k]), { kind: 'ruan', vel: (k === 0 ? 0.56 : 0.43) * soft, dur: sd * 3.3, damp: 0.08 });
      }
      if (f >= 3 && bar >= 8 && sib % 4 === 2) pluck(eng, this.D('bass'), tt, F(R + pat[(sib - 2) / 4]), { kind: 'ruan', vel: 0.28, dur: sd * 1.4, damp: 0.06 });
    }

    // —— 鼓板：碰钹"叮—叮嗒"、二四拍拍板（二楼起加竹刷）——
    if (this.on('perc')) {
      if (sib % 4 === 0) cymbal(eng, this.D('perc'), t, { vel: 0.036, decay: 0.28, pan: 0.35 });
      if (sib === 6 || sib === 14) cymbal(eng, this.D('perc'), tt, { vel: 0.024, decay: 0.18, pan: 0.35 });
      if (sib === 4 || sib === 12) {
        clapper(eng, this.D('perc'), t, { vel: 0.24, pan: -0.1 });
        if (f >= 2) brush(eng, this.D('perc'), t, { vel: 0.06, dur: 0.18 });
      }
    }
    if (this.on('drums')) {
      if (sib === 0 || sib === 8) drum(eng, this.D('drums'), t, { kind: 'tang', vel: 0.36, pitch: 0.9 });
      if (f >= 3 && sib === 14) drum(eng, this.D('drums'), tt, { kind: 'soft', vel: 0.16 });
      if (bar === 11 && sib === 12) {
        for (let i = 0; i < 3; i++) drum(eng, this.D('drums'), t + (i * sd * 4) / 3, { kind: 'ban', vel: 0.14 + i * 0.05 });
      }
    }
    if (this.on('gongs') && local === 0) {
      gong(eng, this.D('gongs'), t, { kind: 'small', vel: 0.14 });
      cymbal(eng, this.D('gongs'), t, { vel: 0.08, decay: 0.8 });
    }
    // —— 笙：三音七音的长垫 ——
    if (this.on('pad') && sib === 0) {
      const v = shellVoicing(ch, 62).slice(0, 2);
      sheng(eng, this.D('pad'), t, v.map(F), sd * 16 * 0.96, { vel: 0.2, attack: 0.25, release: 0.4, cutoff: 1900 });
    }
    // —— 菜凉了：冷冷的玻璃铃 ——
    if (this.on('bells') && sib % 8 === 0 && Math.random() < 0.6) {
      bell(eng, this.D('bells'), tt + sd, pentaFreq(10 + ((Math.random() * 4) | 0)), { kind: 'glass', vel: 0.04, decay: 1.2, strike: false, pan: rand(-0.5, 0.5) });
    }
  }

  // ------------------------------------------------------------ 剧场：月光谣 → 过板 → 副歌
  _theater(pos, t, sd) {
    const eng = this.eng;
    const p = this.params;
    const L = locate(SONGS.theater, pos);
    const { sec, local, bar, sib } = L;
    const ch = chordAt(sec, bar, sib);
    if (sib === 0) {
      this.tl = this._theaterLevel();
      if (this._featureBars > 0) this._featureBars--;
      if (this._boostBars > 0) this._boostBars--;
    }
    const lvl = this.tl;
    const feat = this._featureBars > 0 && sec.name === 'moonB';
    const swing = lvl >= 2 ? 0.55 : 0;
    const so = (s) => (swing && s % 4 === 2 ? swing * sd * 0.6667 : 0);
    const tt = t + so(sib);
    const painting = clamp(p.painting || 0, 0, 1);

    // —— 主旋律：二胡在高八度（空台时远远地拉；满堂时琵琶在原调齐奏；月满那一段二胡独唱、弦乐托着）——
    for (const n of sec.mel.at(local)) {
      if (lvl === 0 && !feat) {
        // 空台落雪：二胡只拉每句的前半句（月光谣的残句），后半句留给空台、留给箫去应
        if (bar % 4 < 2) this._erhuNote(this.D('lead'), tt, n, sd, { vel: 0.11, oct: 1 });
      } else {
        this._erhuNote(this.D('lead'), tt, n, sd, { vel: feat ? 0.16 : 0.13, oct: 1 });
        if (!feat && lvl >= 3 && this.on('lead2')) this._pipaNote(this.D('lead2'), tt, n, sd, { vel: 0.26, pan: 0.2 });
      }
      // 画里传出来的八音盒：镜头推进月洞时，旋律高一个八度在钢片琴上响（不进低通）
      if (painting > 0.2) bell(eng, this.clearDest, tt, F(n.midi + 12), { kind: 'celesta', vel: 0.07 * painting, decay: 1.5, strike: false, pan: 0.12 });
      // 空台的冷：旋律后面拖一颗玻璃铃
      if (this.on('bells') && lvl <= 1 && Math.random() < 0.3) {
        bell(eng, this.D('bells'), tt + sd * 2, F(n.midi + 24), { kind: 'glass', vel: 0.03, decay: 1.5, strike: false, pan: rand(-0.6, 0.6) });
      }
    }

    // —— 对位：空台从第五小节起箫在原调远远应着；回暖后副歌里笛子高八度吹对位 ——
    if (sec.alt && this.on('lead2')) {
      for (const n of sec.alt.at(local)) {
        if (lvl === 0 && !feat && bar % 4 >= 2) flute(eng, this.D('lead2'), tt, F(n.midi), n.dur * sd * 0.95, { kind: 'xiao', vel: 0.11, scoop: n.scoop });
        else if (lvl >= 2 && sec.name === 'moonB') flute(eng, this.D('lead2'), tt, F(n.midi + 12), n.dur * sd * 0.93, { kind: 'dizi', vel: feat ? 0.07 : 0.085, pan: 0.22, vib: 0.8 });
      }
    }

    // —— 伴奏：按层 ——
    if (lvl === 0) {
      if ((sib === 0 || sib === 8) && this.on('accomp')) {
        const iv = sib === 0 ? 7 : ch.third;
        pluck(eng, this.D('accomp'), t, F(placePc((ch.pc + iv) % 12, 74)), { kind: 'zheng', vel: 0.12, pan: 0.3 });
      }
      if (sib === 0 && this.on('bass')) {
        const R = bassMidi(ch);
        pluck(eng, this.D('bass'), t, F(R), { kind: 'qin', vel: 0.36 });
        pluck(eng, this.D('bass'), t + 0.03, F(R + 7), { kind: 'qin', vel: 0.2 });
      }
    } else if (lvl === 1) {
      if (sib % 2 === 0 && this.on('keys')) {
        const arp = arpTones(ch, 50);
        const k = (sib / 2) % 8;
        yangqin(eng, this.D('keys'), t, F(arp[k]), { vel: k === 0 ? 0.12 : 0.08, strings: 2, detune: 5, pan: 0.25, tick: k === 0 });
      }
      if ((sib === 0 || sib === 8) && this.on('bass')) {
        const R = bassMidi(ch);
        pluck(eng, this.D('bass'), t, F(sib === 0 ? R : R + 7), { kind: 'ruan', vel: sib === 0 ? 0.5 : 0.32 });
      }
      if (this.on('perc')) {
        if (sib === 0) clapper(eng, this.D('perc'), t, { vel: 0.18 });
        if (sib === 8) woodblock(eng, this.D('perc'), t, { freq: 1180, vel: 0.09, decay: 0.05, pan: 0.3 });
      }
    } else {
      // swing：走句低音、扬琴 Charleston、碰钹"叮—叮嗒"、二四拍竹刷
      if (sib % 4 === 0 && this.on('bass')) {
        pluck(eng, this.D('bass'), t, F(this._walk(SONGS.theater, pos, sib, ch)), { kind: 'ruan', vel: sib === 0 ? 0.52 : 0.4, dur: sd * 3.4, damp: 0.1 });
      }
      if ((sib === 0 || sib === 6) && this.on('keys')) {
        for (const m of shellVoicing(ch, 62)) yangqin(eng, this.D('keys'), tt + rand(0, 0.006), F(m), { vel: 0.085, strings: 2, detune: 7, dur: sd * 2.5, damp: 0.09, pan: 0.28, tick: false });
      }
      if (this.on('perc')) {
        if (sib % 4 === 0) cymbal(eng, this.D('perc'), t, { vel: 0.026, decay: 0.3, pan: 0.35 });
        if (sib === 6 || sib === 14) cymbal(eng, this.D('perc'), tt, { vel: 0.018, decay: 0.2, pan: 0.35 });
        if (sib === 4 || sib === 12) brush(eng, this.D('perc'), t, { vel: 0.055, dur: 0.2 });
      }
      if (this.on('drums')) {
        if (sib === 0) drum(eng, this.D('drums'), t, { kind: 'soft', vel: 0.26 });
        if (bar % 4 === 3 && sib >= 12 && sib % 2 === 0) drum(eng, this.D('drums'), tt, { kind: 'ban', vel: 0.1 + (sib - 12) * 0.03 });
      }
      if (this.on('accomp') && bar % 4 === 3 && sib === 10) this._zhengGliss(this.D('accomp'), t, -2, 10, 0.08, 0.03);
    }
    if (lvl >= 3 && this.on('gongs')) {
      if (local === 0) {
        gong(eng, this.D('gongs'), t, { kind: 'big', vel: 0.16 });
        cymbal(eng, this.D('gongs'), t, { vel: 0.1, decay: 0.9 });
      } else if (sib === 0 && bar % 2 === 0) gong(eng, this.D('gongs'), t, { kind: 'small', vel: 0.1 });
    }
    // 影戏灯一亮，台后的影戏班子就起了：碗碗（小铜碗，华县皮影"碗碗腔"的名字就从它来）点在后半拍，梆子垫着
    if (p.piying && this.on('perc') && lvl <= 1) {
      if (sib === 4 || sib === 12) bell(eng, this.D('perc'), t, pentaFreq(sib === 4 ? 15 : 13), { kind: 'glass', vel: 0.05, decay: 0.32, pan: -0.25 });
      if (sib === 6 || sib === 14) woodblock(eng, this.D('perc'), t, { freq: 1680, vel: 0.07, decay: 0.035, pan: 0.35 });
    }
    // —— 垫底：空台是笙（冷），回暖后是胡琴群（暖）；月满那一段弦乐托得最厚 ——
    const halfBar = sec.chords[bar].length === 2;
    if (this.on('pad') && (sib === 0 || (halfBar && sib === 8))) {
      const len = sd * (halfBar ? 8 : 16) * 0.97;
      if (lvl >= 2 || feat) strings(eng, this.D('pad'), t, triad(ch, 62).map(F), len, { vel: feat ? 0.16 : 0.11, attack: 0.45, release: 0.8, cutoff: feat ? 2800 : 2200 });
      else sheng(eng, this.D('pad'), t, triad(ch, 62).map(F), len, { vel: 0.16, attack: 0.6, release: 0.8, cutoff: 1400 });
    }
  }

  // ------------------------------------------------------------ 舞龙：《闹龙》
  _dragon(pos, t, sd) {
    const eng = this.eng;
    const L = locate(SONGS.dragon, pos);
    const { sec, local, bar, sib } = L;
    const ch = chordAt(sec, bar, sib);
    const so = (s) => (s % 4 === 2 ? 0.5 * sd * 0.6667 : 0);
    const tt = t + so(sib);
    for (const n of sec.mel.at(local)) {
      const dur = n.dur * sd;
      flute(eng, this.D('lead'), tt, F(n.midi), dur * 0.9, { kind: 'dizi', vel: 0.14, grace: n.dur >= 4 ? 2 : 0, scoop: n.scoop, pan: -0.12 });
      if (this.on('lead2')) {
        yangqin(eng, this.D('lead2'), tt, F(n.midi - 12), { vel: 0.12, strings: 3, detune: 9, dur, damp: 0.18, pan: 0.18 });
        yangqin(eng, this.D('lead2'), tt + 0.004, F(fourthBelow(n.midi - 12, ch)), { vel: 0.09, strings: 3, detune: 9, dur, damp: 0.18, pan: 0.18, tick: false });
      }
    }
    if (this.on('bass')) {
      const R = bassMidi(ch);
      const pat = bar % 2 === 0 ? [0, 4, 7, 9] : [10, 9, 7, 4];
      if (sib % 2 === 0) pluck(eng, this.D('bass'), t + so(sib), F(R + pat[(sib / 4) | 0]), { kind: 'ruan', vel: sib % 4 === 0 ? 0.5 : 0.32, dur: sd * 1.6, damp: 0.06 });
    }
    if (this.on('keys') && (sib === 4 || sib === 12)) {
      for (const m of shellVoicing(ch, 62)) yangqin(eng, this.D('keys'), t + rand(0, 0.006), F(m), { vel: 0.09, strings: 2, detune: 8, dur: sd * 2, damp: 0.06, tick: false, pan: 0.3 });
    }
    // 舞龙锣鼓：咚 咚 锵 | 咚 咚 锵——
    if (this.on('drums')) {
      if (sib === 0 || sib === 8) drum(eng, this.D('drums'), t, { kind: 'big', vel: 0.4, pitch: 1.15 });
      if (sib === 2 || sib === 10) drum(eng, this.D('drums'), tt, { kind: 'big', vel: 0.28, pitch: 1.2 });
      if (sib % 2 === 1) drum(eng, this.D('drums'), t, { kind: 'ban', vel: 0.05 });
    }
    if (this.on('gongs')) {
      if (sib === 4 || sib === 12) {
        cymbal(eng, this.D('gongs'), t, { vel: 0.1, decay: 0.45 });
        gong(eng, this.D('gongs'), t, { kind: 'small', vel: 0.08 });
      }
      if (local === 0) gong(eng, this.D('gongs'), t, { kind: 'big', vel: 0.16, decay: 2.6 });
    }
    if (this.on('perc') && (sib === 6 || sib === 14)) woodblock(eng, this.D('perc'), tt, { freq: 1500, vel: 0.07, decay: 0.04, pan: 0.3 });
    if (this.on('pad') && sib === 0 && bar % 2 === 0) sheng(eng, this.D('pad'), t, triad(ch, 62).map(F), sd * 32 * 0.96, { vel: 0.15, attack: 0.3, release: 0.5, cutoff: 2400 });
  }

  // ------------------------------------------------------------ 终局：副歌齐奏 + 锣鼓经
  _finale(pos, t, sd) {
    const eng = this.eng;
    const L = locate(SONGS.chorus, pos);
    const { sec, local, bar, sib } = L;
    const ch = chordAt(sec, bar, sib);
    for (const n of sec.mel.at(local)) {
      const dur = n.dur * sd;
      if (n.dur >= 6) tremolo(eng, this.D('lead'), t, F(n.midi), dur * 0.9, { vel: 0.3, rate: 0.055, pan: -0.2 });
      else pluck(eng, this.D('lead'), t, F(n.midi), { kind: 'pipa', vel: 0.4, dur, damp: 0.1, pan: -0.2 });
      flute(eng, this.D('lead2'), t, F(n.midi + 12), dur * 0.95, { kind: 'dizi', vel: 0.15, grace: n.dur >= 4 ? 2 : 0, pan: 0.22 });
      if (this.on('keys')) yangqin(eng, this.D('keys'), t, F(fourthBelow(n.midi, ch)), { vel: 0.14, strings: 3, detune: 8, dur, damp: 0.15, pan: 0.1 });
    }
    if (this.on('accomp') && sib % 2 === 0) {
      const arp = arpTones(ch, 50);
      pluck(eng, this.D('accomp'), t, F(arp[(sib / 2) % 8] + 12), { kind: 'zheng', vel: sib % 4 ? 0.12 : 0.18, pan: 0.3 });
    }
    if (this.on('bass') && sib % 4 === 0) pluck(eng, this.D('bass'), t, F(this._walk(SONGS.chorus, pos, sib, ch)), { kind: 'ruan', vel: 0.55, dur: sd * 3.2, damp: 0.08 });
    // 锣鼓经：仓 才 仓 才 | 令 才 令 才 仓 七
    const cang = () => {
      gong(eng, this.D('gongs'), t, { kind: 'big', vel: 0.15, decay: 2.2 });
      cymbal(eng, this.D('gongs'), t, { vel: 0.12, decay: 0.5 });
      drum(eng, this.D('drums'), t, { kind: 'tang', vel: 0.4 });
    };
    const cai = () => cymbal(eng, this.D('gongs'), t, { vel: 0.085, decay: 0.16 });
    const ling = () => gong(eng, this.D('gongs'), t, { kind: 'small', vel: 0.1 });
    if (bar % 2 === 0) {
      if (sib === 0 || sib === 8) cang();
      if (sib === 4 || sib === 12) cai();
    } else {
      if (sib === 0 || sib === 4) ling();
      if (sib === 2 || sib === 6) cai();
      if (sib === 8) cang();
      if (sib === 12) cymbal(eng, this.D('gongs'), t, { vel: 0.07, decay: 0.07 });
    }
    if (this.on('perc')) {
      if (sib === 0) clapper(eng, this.D('perc'), t, { vel: 0.22 });
      if (sib % 2 === 1) drum(eng, this.D('perc'), t, { kind: 'ban', vel: 0.07 + (sib === 15 ? 0.06 : 0) });
    }
    if (this.on('pad') && sib === 0) strings(eng, this.D('pad'), t, triad(ch, 62).map(F), sd * 16 * 0.97, { vel: 0.14, attack: 0.2, release: 0.5, cutoff: 3000 });
  }

  // ------------------------------------------------------------ 拎画：二胡跟着手往上拉
  _updatePull() {
    const p = this.params;
    const eng = this.eng;
    const st = p.pullState;
    const active = (st === 'drag' || st === 'settle') && eng.canPlay;
    const now = eng.now;
    if (active && !this.pullVoice) {
      this.pullVoice = new ErhuLine(eng, this.D('pull'));
      this.pullStep = -1;
      this._pullStart = now;
    }
    if (!this.pullVoice) return;
    if (active) {
      const prog = st === 'settle' ? 1 : clamp(p.pull || 0, 0, 1);
      const k = Math.min(PULL_LADDER.length - 1, Math.floor(prog * (PULL_LADDER.length - 1) + 1e-4));
      const f = F(PULL_LADDER[k]);
      const want = 0.05 + 0.08 * prog;
      const fadeIn = clamp((now - this._pullStart) / 0.35, 0, 1);
      this.pullVoice.set(f, want * fadeIn, now, k > this.pullStep ? 0.07 : 0.14);
      if (k > this.pullStep) {
        // 每往上一级，扬琴点一下同一个音（亮一亮，告诉你"再往那边拎"）
        if (this.pullStep >= 0) yangqin(eng, this.D('pull'), now + 0.01, f * 2, { vel: 0.07 + 0.07 * prog, strings: 2, detune: 5, pan: rand(-0.3, 0.3) });
        this.pullStep = k;
      } else if (k < this.pullStep - 1) {
        this.pullStep = k;
      }
    } else {
      // 没拎到位就松手（楼缩回画里）：一弓往下滑；拎进去了：收弓，让给落位那一下
      const back = st === 'return' || st === 'inside';
      this.pullVoice.release(now, back ? 500 : 0);
      this.pullVoice = null;
      this.pullStep = -1;
    }
  }

  // ------------------------------------------------------------ 时刻：音乐在拍点上跟着戏走
  moment(name) {
    const now = this.eng.now;
    if (name === 'moon') {
      if (now - this._lastMoon < 40) return;
      this._lastMoon = now;
      if (this.cueName === 'theater') {
        this._jump = { cue: 'theater', to: THEATER_CHORUS_POS, grid: 4 };
        this._featureBars = 9;
      }
    } else if (name === 'house') {
      if (this.cueName === 'theater') {
        this._jump = { cue: 'theater', to: 0, grid: 4 };
        this._boostBars = 8;
      }
    } else if (name === 'wake') {
      if (this.cueName === 'ending') this._jump = { cue: 'ending', to: SONGS.moon.starts[1], grid: 4 };
    }
  }

  /** 游戏事件 → 音乐（由 index.js 的事件总线转来；音效本身仍由 SfxDesigner / PiyingSfx 出） */
  onEvent(kind, param) {
    switch (kind) {
      case 'moonWindowAlive':
        this.stinger('moonMotif');
        break;
      case 'leafInserted':
        this.stinger('houseLand');
        this.moment('house');
        break;
      case 'moonFull':
        this.moment('moon');
        break;
      case 'wake':
        this.moment('wake');
        break;
      case 'dragonRoar':
        if (this.params.dragon && this.cueName !== 'dragon') this.setCue('dragon', 0.9);
        break;
      default:
        break;
    }
    return param;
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
      // 菜送到了：先是乐队一记"嗒哒！"（唢呐 + 扬琴的 D9 空心和弦，阮一记低音）——打工仔的活儿干完了
      horn(eng, D, t0, [66, 72, 76].map(F), 0.3, { vel: 0.15 });
      for (const m of [66, 72, 76]) yangqin(eng, D, t0, F(m), { vel: 0.11, strings: 3, detune: 10, tick: false });
      pluck(eng, D, t0, F(38), { kind: 'ruan', vel: 0.55 });
      cymbal(eng, D, t0, { vel: 0.1, decay: 0.7 });
      // 揭幕：大锣涌上来 → 落锣，古筝一把从低刮到高，胡琴群铺开；二胡在高八度拉《月光谣》头一句
      gongSwell(eng, D, t0, { rise: 1.1, vel: 0.3, decay: 4.6 });
      const tg = t0 + 1.1;
      for (let i = 0; i < 16; i++) pluck(eng, D, tg + 0.02 + i * 0.032, pentaFreq(i - 5), { kind: 'zheng', vel: 0.12 + i * 0.006, pan: -0.5 + i * 0.065 });
      strings(eng, D, tg, [50, 57, 66, 69].map(F), 5.2, { vel: 0.17, attack: 1.1, release: 1.8, cutoff: 2200 });
      const q = 60 / 72 / 4;
      const phrase = [[78, 6], [76, 2], [78, 4], [81, 4], [83, 8]];
      let tt = tg + 0.5;
      let prev = 0;
      phrase.forEach(([m, d], i) => {
        const last = i === phrase.length - 1;
        erhu(eng, D, tt, F(m), d * q * (last ? 1.15 : 0.98), { vel: 0.14, from: prev && Math.abs(m - prev) <= 5 ? F(prev) : 0, vib: d >= 6 ? 1.25 : 0.6, release: last ? 0.5 : 0.13 });
        prev = m;
        tt += d * q;
      });
      bell(eng, D, tt - q * 6, F(95), { kind: 'celesta', vel: 0.06, decay: 2.2, strike: false });
      this._holdUntil = tt + 0.35;
      this._revealAt = eng.now;
    } else if (name === 'floorUp') {
      const top = 5 + arg * 2;
      for (let i = 0; i <= top; i++) pluck(eng, D, t0 + i * 0.026, pentaFreq(i), { kind: 'zheng', vel: 0.16 + i * 0.012, pan: -0.4 + i * 0.06 });
      const te = t0 + (top + 1) * 0.026;
      bell(eng, D, te, pentaFreq(top), { kind: 'chime', vel: 0.2, decay: 1.8 });
      clapper(eng, D, te, { vel: 0.3 });
      // 打工仔又上一层楼：扬琴一记平行四度"嗒—哒"
      yangqin(eng, D, te + 0.05, F(71), { vel: 0.16, strings: 3, detune: 9 });
      yangqin(eng, D, te + 0.05, F(66), { vel: 0.12, strings: 3, detune: 9, tick: false });
      yangqin(eng, D, te + 0.19, F(76), { vel: 0.2, strings: 3, detune: 9 });
      yangqin(eng, D, te + 0.19, F(71), { vel: 0.15, strings: 3, detune: 9, tick: false });
    } else if (name === 'revive') {
      gong(eng, D, t0, { kind: 'small', vel: 0.22 });
      [74, 78, 81, 86].forEach((m, i) => bell(eng, D, t0 + 0.04 + i * 0.07, F(m), { kind: 'celesta', vel: 0.085, decay: 1.8, strike: false }));
      [3, 4, 5].forEach((idx, i) => flute(eng, D, t0 + 0.12 + i * 0.13, pentaFreq(idx + 5), i === 2 ? 0.7 : 0.12, { kind: 'dizi', vel: 0.17, grace: i === 2 ? 2 : 0 }));
      yangqin(eng, D, t0 + 0.38, F(81), { vel: 0.13, strings: 3, detune: 8 });
      yangqin(eng, D, t0 + 0.38, F(76), { vel: 0.1, strings: 3, detune: 8, tick: false });
    } else if (name === 'moonMotif') {
      // 画活了：画里传出一支小曲——八音盒（钢片琴）奏《月光谣》的头五个音，箫在下面远远应一声（不进"画中"的低通）
      const C = this.clearDest;
      const motif = [[78, 0], [76, 0.42], [78, 0.62], [81, 1.0], [83, 1.4]];
      motif.forEach(([m, dt], i) => bell(eng, C, t0 + 0.2 + dt, F(m), { kind: 'celesta', vel: i === 4 ? 0.1 : 0.08, decay: i === 4 ? 2.4 : 1.4, strike: false, pan: 0.15 }));
      flute(eng, C, t0 + 0.9, F(66), 0.9, { kind: 'xiao', vel: 0.1, scoop: true });
      flute(eng, C, t0 + 1.85, F(71), 1.4, { kind: 'xiao', vel: 0.09 });
    } else if (name === 'houseLand') {
      // 画落进屏风：四击头（音效里）之后，乐队一记"打工仔"式的收尾——唢呐和扬琴齐"嗒"，琵琶顺着降七、降三滑下来，最后一个 6/9 和弦
      const tl = t0 + 0.82;
      const chord = [66, 69, 71, 76];
      horn(eng, D, tl, chord.map(F), 0.22, { vel: 0.17 });
      for (const m of chord) yangqin(eng, D, tl, F(m), { vel: 0.12, strings: 3, detune: 10, tick: false });
      const q = 60 / 140 / 2;
      const lick = [[74, 0], [72, 1], [71, 2], [69, 3], [65, 4], [62, 5.2]];
      lick.forEach(([m, k], i) => pluck(eng, D, tl + 0.3 + k * q, F(m), { kind: 'pipa', vel: 0.32, dur: q * 1.1, damp: 0.08, slideFrom: i === 4 ? -120 : 0, pan: -0.15 }));
      const tf = tl + 0.3 + 6.4 * q;
      horn(eng, D, tf, [62, 66, 69, 71, 76].map(F), 0.6, { vel: 0.16, wahHi: 1900 });
      strings(eng, D, tf, [50, 62, 66, 69, 71, 76].map(F), 2.2, { vel: 0.18, attack: 0.08, release: 1.4, cutoff: 3200 });
      pluck(eng, D, tf, F(38), { kind: 'ruan', vel: 0.6 });
      cymbal(eng, D, tf, { vel: 0.14, decay: 1.4 });
      gong(eng, D, tf + 0.02, { kind: 'small', vel: 0.14 });
      bell(eng, D, tf + 0.1, F(86), { kind: 'celesta', vel: 0.08, decay: 2.4, strike: false });
    } else if (name === 'finale') {
      [0, 0.3, 0.6].forEach((dt, i) => {
        gong(eng, D, t0 + dt, { kind: 'big', vel: 0.2 + i * 0.06, decay: 2.8 });
        cymbal(eng, D, t0 + dt, { vel: 0.16, decay: 0.9 });
        drum(eng, D, t0 + dt, { kind: 'big', vel: 0.5 });
      });
    } else if (name === 'fail') {
      flute(eng, D, t0, pentaFreq(2), 0.55, { kind: 'dizi', vel: 0.18, slideTo: pentaFreq(-1) });
      drum(eng, D, t0, { kind: 'soft', vel: 0.32 });
    } else if (name === 'whoosh') {
      whoosh(eng, D, t0, { dur: 0.6, from: 400, to: 2400, vel: 0.06, pink: true });
    }
  }
}
