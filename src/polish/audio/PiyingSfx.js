import { clamp, rand, pentaFreq } from '../core.js';
import * as V from './Voices.js';

/**
 * 影戏台 · 锣鼓经与新机关的声音
 *
 * 戏台上不说话的那套指挥是"锣鼓经"：每个字就是一种打法——
 *   仓 = 大锣 + 铙钹（+ 鼓）齐击    才 = 铙钹    七 = 铙钹闷击（捂住）
 *   台 = 小锣    令 = 小锣轻击    大 = 单皮鼓（板鼓）一击    冬 = 堂鼓
 * 常用的几套：
 *   【四击头】 大大 | 仓 才 | 七 才 | 仓——        亮相、收势
 *   【凤点头】 大 八 大 | 仓                        短促的一顿
 *   【急急风】 大大大大……仓仓仓仓                    紧张、赶路
 *   【小锣抽头】 台 七 台 七 | 台                    轻巧、提醒
 *   【撕边】   大锣边上一阵碎击                       悬念、"就是那儿"
 * 本作里的"无字引导"用的就是这套：叫一声（小锣）、越来越近（撕边）、做成了（四击头）。
 */

export const SYL = {
  cang(eng, D, t, v = 1, pan = 0) {
    V.gong(eng, D, t, { kind: 'big', vel: 0.3 * v, decay: 2.0, pan });
    V.cymbal(eng, D, t, { vel: 0.18 * v, decay: 0.75, pan });
    V.drum(eng, D, t, { kind: 'tang', vel: 0.36 * v, pan });
  },
  kuang(eng, D, t, v = 1, pan = 0) {
    V.gong(eng, D, t, { kind: 'big', vel: 0.42 * v, decay: 3.2, freq: 124, pan });
    V.cymbal(eng, D, t + 0.004, { vel: 0.14 * v, decay: 0.9, pan });
  },
  cai(eng, D, t, v = 1, pan = 0) {
    V.cymbal(eng, D, t, { vel: 0.2 * v, decay: 0.42, pan });
  },
  qi(eng, D, t, v = 1, pan = 0) {
    V.cymbal(eng, D, t, { vel: 0.13 * v, decay: 0.09, pan });
    V.noiseHit(eng, D, t, { type: 'lowpass', freq: 1800, vel: 0.05 * v, decay: 0.03 });
  },
  tai(eng, D, t, v = 1, pan = 0) {
    V.gong(eng, D, t, { kind: 'small', vel: 0.22 * v, freq: 690, decay: 0.75, pan });
  },
  ling(eng, D, t, v = 1, pan = 0) {
    V.gong(eng, D, t, { kind: 'small', vel: 0.1 * v, freq: 720, decay: 0.5, pan });
  },
  da(eng, D, t, v = 1, pan = 0) {
    V.drum(eng, D, t, { kind: 'ban', vel: 0.3 * v, pan });
  },
  dong(eng, D, t, v = 1, pan = 0) {
    V.drum(eng, D, t, { kind: 'big', vel: 0.36 * v, pan });
  },
};

/** 一串锣鼓字：[字, 拍位]；beat 是一拍的秒数 */
export const PATTERNS = {
  sijitou: [['da', 0], ['da', 0.5], ['cang', 1], ['cai', 2], ['qi', 3], ['cai', 4], ['cang', 5]],
  fengdiantou: [['da', 0], ['da', 0.34], ['da', 0.67], ['cang', 1]],
  xiaoluo: [['tai', 0], ['qi', 0.5], ['tai', 1], ['qi', 1.5], ['tai', 2]],
  jijifeng: [['da', 0], ['da', 0.25], ['da', 0.5], ['da', 0.75], ['da', 1], ['da', 1.2], ['da', 1.38], ['da', 1.52], ['cang', 1.7], ['cang', 2.1], ['cang', 2.5]],
};

export function playPattern(eng, D, t0, name, beat = 0.2, vel = 1, pan = 0) {
  const seq = PATTERNS[name];
  if (!seq) return 0;
  for (const [syl, at] of seq) SYL[syl]?.(eng, D, t0 + at * beat, vel, pan);
  return seq[seq.length - 1][1] * beat;
}

const DESK_SYL = ['cang', 'cai', 'qi', 'cai', 'cang'];

export function buildPiyingHandlers(self) {
  const eng = self.eng;
  const d = (w) => self.d(w);
  const P = (idx) => pentaFreq(idx);
  const music = () => self.music;
  const leather = (t, vel = 0.1) => {
    // 驴皮影人：薄皮子的"哗啦"一声 + 竹签磕碰
    V.noiseHit(eng, d(0.08), t, { type: 'bandpass', freq: 2400, q: 0.8, vel, attack: 0.01, decay: 0.12 });
    V.woodblock(eng, d(0.06), t + 0.01, { freq: 1900, vel: vel * 0.5, decay: 0.03 });
  };

  return {
    // —— 影人操作 ——
    puppetGrab(t) {
      leather(t, 0.12);
      V.pluck(eng, d(0.2), t, P(2), { kind: 'pipa', vel: 0.12 });
    },
    puppetDepth(t, k) {
      if (eng.now - (self._lastDepth || 0) < 0.07) return;
      self._lastDepth = eng.now;
      const idx = Math.round(clamp(9 - ((Number(k) || 1.6) - 1.2) * 4, 0, 9));
      V.flute(eng, d(0.25), t, P(idx), 0.12, { kind: 'xiao', vel: 0.06 });
    },
    puppetFlip(t) {
      V.whoosh(eng, d(0.15), t, { dur: 0.2, from: 900, to: 2600, vel: 0.07 });
      leather(t + 0.05, 0.1);
      V.clapper(eng, d(0.15), t + 0.12, { vel: 0.12 });
    },
    puppetSwap(t) {
      leather(t, 0.1);
      V.woodblock(eng, d(0.15), t + 0.06, { freq: 880, vel: 0.12 });
      V.pluck(eng, d(0.2), t + 0.08, P(5), { kind: 'zheng', vel: 0.14 });
    },
    puppetArmUp(t) {
      V.creak(eng, d(0.12), t, { dur: 0.18, freq: 160, vel: 0.06 });
      V.pluck(eng, d(0.15), t, P(3), { kind: 'pipa', vel: 0.1, dur: 0.1, damp: 0.05 });
    },
    puppetSwing(t) {
      V.whoosh(eng, d(0.12), t, { dur: 0.16, from: 2400, to: 500, vel: 0.09 });
    },
    malletHit(t) {
      V.drum(eng, d(0.15), t, { kind: 'ban', vel: 0.34 });
      V.woodblock(eng, d(0.15), t, { freq: 640, vel: 0.22, decay: 0.07 });
      V.pluck(eng, d(0.2), t + 0.01, P(6), { kind: 'pipa', vel: 0.2 });
    },
    shadowFlick(t) {
      V.whoosh(eng, d(0.12), t, { dur: 0.16, from: 700, to: 2200, vel: 0.07 });
      V.clapper(eng, d(0.12), t, { vel: 0.14 });
    },
    // 刻刀走过皮子：嚓嚓嚓三刀，影人揭起来；一串筝声往上
    puppetCut(t) {
      for (let i = 0; i < 3; i++) V.noiseHit(eng, d(0.06), t + i * 0.09, { type: 'highpass', freq: 5200, vel: 0.12, attack: 0.002, decay: 0.05 });
      for (let i = 0; i < 9; i++) V.pluck(eng, d(0.3), t + 0.3 + i * 0.045, P(i), { kind: 'zheng', vel: 0.12 + i * 0.012, pan: -0.4 + i * 0.1 });
      V.bell(eng, d(0.5), t + 0.75, P(12), { kind: 'chime', vel: 0.1, decay: 2.2 });
    },
    puppetHang(t) {
      V.woodblock(eng, d(0.2), t, { freq: 520, vel: 0.24, decay: 0.09 });
      SYL.tai(eng, d(0.3), t + 0.02, 0.8);
      V.bell(eng, d(0.45), t + 0.06, P(10), { kind: 'chime', vel: 0.09, decay: 1.6 });
    },
    // —— 画框 / 机关 ——
    frameBump(t) {
      if (eng.now - (self._lastBump || 0) < 0.25) return;
      self._lastBump = eng.now;
      V.woodblock(eng, d(0.15), t, { freq: 300, vel: 0.2, decay: 0.08 });
      V.noiseHit(eng, d(0.05), t, { type: 'lowpass', freq: 420, vel: 0.1, decay: 0.06 });
    },
    hatchOpen(t) {
      V.noiseHit(eng, d(0.12), t, { freq: 620, q: 1.6, vel: 0.32, attack: 0.03, decay: 0.24 });
      V.creak(eng, d(0.15), t, { dur: 0.3, freq: 110, vel: 0.09 });
      SYL.tai(eng, d(0.3), t + 0.25, 0.9);
      V.bell(eng, d(0.4), t + 0.28, P(8), { kind: 'chime', vel: 0.08, decay: 1.2 });
    },
    iceCrack(t) {
      V.crackle(eng, d(0.2), t, { dur: 0.5, vel: 0.12, hp: 2200 });
      V.creak(eng, d(0.2), t, { dur: 0.4, freq: 70, vel: 0.06 });
      [12, 10, 13].forEach((idx, i) => V.bell(eng, d(0.5), t + 0.08 + i * 0.12, P(idx), { kind: 'glass', vel: 0.04, decay: 1.4, strike: false }));
    },
    waterCross(t) {
      V.splash(eng, d(0.25), t, { vel: 0.22 });
      [0, 2, 3, 5, 7].forEach((idx, i) => V.flute(eng, d(0.3), t + 0.05 + i * 0.06, P(idx + 5), i === 4 ? 0.4 : 0.07, { kind: 'dizi', vel: 0.12 }));
    },
    waterLink(t) {
      V.noiseHit(eng, d(0.3), t, { type: 'lowpass', freq: 600, freqTo: 2400, vel: 0.22, attack: 0.15, decay: 1.4 });
      for (let i = 0; i < 14; i++) V.pluck(eng, d(0.35), t + 0.1 + i * 0.035, P(i - 3), { kind: 'zheng', vel: 0.12 + i * 0.008, pan: -0.6 + i * 0.09 });
      SYL.cang(eng, d(0.4), t + 0.62, 0.9);
      music()?.stinger('revive');
    },
    // 擒纵：咔——嗒（水运仪象台的天衡放过一格）
    wheelTick(t) {
      V.woodblock(eng, d(0.15), t, { freq: 1500, vel: 0.13, decay: 0.03 });
      V.woodblock(eng, d(0.18), t + 0.09, { freq: 820, vel: 0.17, decay: 0.06 });
      if (Math.random() < 0.5) V.bell(eng, d(0.3), t + 0.05, P(Math.floor(rand(10, 14))), { kind: 'glass', vel: 0.02, decay: 0.5, strike: false });
    },
    wheelLock(t) {
      playPattern(eng, d(0.4), t, 'sijitou', 0.17, 1);
      V.bell(eng, d(0.6), t + 0.9, P(5), { kind: 'bronze', vel: 0.16, decay: 2.6 });
      V.bell(eng, d(0.6), t + 0.95, P(10), { kind: 'chime', vel: 0.1, decay: 2.2 });
      eng.duckMusic(0.55, 0.8, 1.0);
    },
    bucketCatch(t) {
      V.splash(eng, d(0.2), t, { vel: 0.12 });
      V.woodblock(eng, d(0.12), t + 0.02, { freq: 520, vel: 0.12 });
    },
    bucketTip(t) {
      V.splash(eng, d(0.25), t, { vel: 0.18 });
      V.whoosh(eng, d(0.15), t, { dur: 0.25, from: 500, to: 1500, vel: 0.06 });
    },
    // 开市锣：第一声"匡——"，满街都醒了
    gongStrike(t, first) {
      if (first) {
        SYL.kuang(eng, d(0.5), t, 1.2);
        playPattern(eng, d(0.35), t + 0.6, 'jijifeng', 0.16, 0.7);
        V.crowdCheer(eng, d(0.35), t + 0.5, { dur: 2.6, vel: 0.22 });
        eng.duckMusic(0.5, 1.2, 1.4);
      } else {
        SYL.kuang(eng, d(0.4), t, 0.55);
      }
    },
    // —— 无字导演 ——
    cueCall(t, p) {
      const pan = clamp(Number(p?.pan) || 0, -0.9, 0.9);
      SYL.tai(eng, d(0.45), t, 0.45, pan);
      SYL.ling(eng, d(0.45), t + 0.24, 0.55, pan);
    },
    cueWarm(t, p) {
      const w = clamp(Number(p?.warm) || 0, 0, 1);
      const pan = clamp(Number(p?.pan) || 0, -0.9, 0.9);
      // 撕边：越近越密越高
      V.gong(eng, d(0.3), t, { kind: 'small', vel: 0.04 + w * 0.06, freq: 640 + w * 240, decay: 0.25, pan });
    },
    cueDone(t) {
      playPattern(eng, d(0.35), t, 'fengdiantou', 0.13, 0.75);
    },
    cueHand(t) {
      playPattern(eng, d(0.35), t, 'xiaoluo', 0.15, 0.5);
    },
    // —— 舞龙 ——
    danceRing(t, i) {
      const n = Number(i) || 0;
      if (n % 2 === 0) SYL.cang(eng, d(0.35), t, 0.7);
      else SYL.cai(eng, d(0.3), t, 1);
      V.pluck(eng, d(0.25), t, P(3 + n), { kind: 'pipa', vel: 0.24 });
      V.bell(eng, d(0.4), t + 0.03, P(8 + n), { kind: 'chime', vel: 0.08, decay: 1.2 });
    },
    danceMiss(t) {
      SYL.qi(eng, d(0.2), t, 0.6);
    },
    // —— 案上戏 ——
    deskBegin(t) {
      music()?.setCue('ending', 0.4);
      V.pluck(eng, d(0.4), t, P(-5), { kind: 'qin', vel: 0.3 });
      V.pluck(eng, d(0.4), t + 0.5, P(0), { kind: 'qin', vel: 0.24 });
    },
    deskLift(t) {
      V.whoosh(eng, d(0.15), t, { dur: 0.2, from: 500, to: 1600, vel: 0.06 });
      V.woodblock(eng, d(0.12), t, { freq: 1100, vel: 0.1, decay: 0.04 });
    },
    deskPut(t) {
      V.woodblock(eng, d(0.12), t, { freq: 420, vel: 0.16, decay: 0.07 });
    },
    shadowLock(t, p) {
      const voice = p?.voice || 'zheng';
      const n = clamp(Number(p?.n) || 1, 1, 4);
      SYL.tai(eng, d(0.35), t, 0.9);
      if (voice === 'flute') [5, 7, 8, 10].forEach((idx, i) => V.flute(eng, d(0.35), t + 0.06 + i * 0.11, P(idx), i === 3 ? 0.7 : 0.1, { kind: 'dizi', vel: 0.16, grace: i === 3 ? 2 : 0 }));
      else if (voice === 'zheng') for (let i = 0; i < 8; i++) V.pluck(eng, d(0.35), t + 0.05 + i * 0.04, P(i + 2), { kind: 'zheng', vel: 0.16 });
      else if (voice === 'bells') [5, 8, 10, 12].forEach((idx, i) => V.bell(eng, d(0.5), t + 0.05 + i * 0.12, P(idx), { kind: 'bronze', vel: 0.12, decay: 2.0 }));
      else V.sheng(eng, d(0.4), t + 0.05, [P(0), P(3), P(5), P(8)], 1.6, { vel: 0.3, attack: 0.15, release: 0.8, cutoff: 2600 });
      V.bell(eng, d(0.5), t + 0.4, P(9 + n), { kind: 'chime', vel: 0.08, decay: 1.8 });
    },
    luoguStart(t) {
      music()?.setCue(null);
      playPattern(eng, d(0.35), t, 'jijifeng', 0.13, 0.75);
    },
    luoguBeat(t, p) {
      const syl = p?.syl || 'cai';
      SYL[syl]?.(eng, d(0.35), t, 0.9);
    },
    luoguGhost(t, p) {
      // 轮到你了：乐队只"哼"一下暗拍（一下极轻的板），字由你拍出来
      V.woodblock(eng, d(0.15), t, { freq: p?.idx === 4 ? 620 : 1200, vel: 0.06, decay: 0.03 });
    },
    xingmu(t) {
      // 醒木：一块硬木拍在案上——"啪！"
      V.clapper(eng, d(0.25), t, { vel: 0.4 });
      V.woodblock(eng, d(0.2), t, { freq: 360, vel: 0.3, decay: 0.06 });
    },
    beatHit(t, idx) {
      const syl = DESK_SYL[clamp(Number(idx) || 0, 0, 4)];
      SYL[syl]?.(eng, d(0.4), t, 1.1);
    },
    beatMiss(t) {
      V.noiseHit(eng, d(0.05), t, { type: 'lowpass', freq: 300, vel: 0.12, decay: 0.06 });
    },
    wakeSlam(t) {
      SYL.cang(eng, d(0.45), t, 1.4);
      V.clapper(eng, d(0.3), t, { vel: 0.5 });
      V.crowdCheer(eng, d(0.35), t + 0.25, { dur: 2.8, vel: 0.24 });
      V.sheng(eng, d(0.45), t + 0.3, [P(0), P(3), P(5), P(7), P(10)], 3.2, { vel: 0.36, attack: 0.5, release: 1.6, cutoff: 2800 });
      V.bell(eng, d(0.6), t + 0.6, P(12), { kind: 'chime', vel: 0.12, decay: 3.0 });
      eng.duckMusic(0.4, 1.6, 1.8);
    },

    // —— 月洞里的那幅画（第一折 → 第二折） ——
    // 热菜一头扎进画里：一声"咻"往里收，筝一路往下滑，画心"叮"地合上
    moonWindowEnter(t) {
      V.whoosh(eng, d(0.2), t, { dur: 0.42, from: 2600, to: 420, vel: 0.1 });
      for (let i = 0; i < 7; i++) V.pluck(eng, d(0.3), t + 0.04 + i * 0.05, P(9 - i), { kind: 'zheng', vel: 0.12, pan: 0.3 - i * 0.08 });
      V.bell(eng, d(0.5), t + 0.42, P(7), { kind: 'chime', vel: 0.11, decay: 1.8 });
    },
    // 画活了：画里的雪落下来（一串冷冷的玻璃铃），笛子一口气
    moonWindowAlive(t) {
      [12, 14, 11, 13, 10].forEach((idx, i) => V.bell(eng, d(0.55), t + 0.1 + i * 0.16, P(idx), { kind: 'glass', vel: 0.05, decay: 1.6, strike: false }));
      V.flute(eng, d(0.4), t + 0.25, P(7), 1.1, { kind: 'dizi', vel: 0.1, grace: 2 });
    },
    // 画顶的金环在叫你：轻轻一"叮"（像挂着的铜环被风碰了一下）
    moonRingCall(t) {
      V.bell(eng, d(0.45), t, P(10), { kind: 'chime', vel: 0.08, decay: 1.2 });
      SYL.ling(eng, d(0.4), t + 0.18, 0.6, 0.2);
    },
    moonRingLift(t) {
      V.creak(eng, d(0.15), t, { dur: 0.22, freq: 150, vel: 0.07 });
      V.woodblock(eng, d(0.15), t + 0.02, { freq: 980, vel: 0.12, decay: 0.05 });
      V.pluck(eng, d(0.25), t + 0.05, P(4), { kind: 'pipa', vel: 0.14 });
    },
    // 画落进让开的缝里：榫卯"咔"一声扣上，一记堂鼓
    moonRingSnap(t) {
      V.woodblock(eng, d(0.2), t, { freq: 640, vel: 0.28, decay: 0.08 });
      V.drum(eng, d(0.25), t + 0.03, { kind: 'tang', vel: 0.28 });
      V.whoosh(eng, d(0.15), t, { dur: 0.3, from: 400, to: 1800, vel: 0.06 });
    },
    moonRingBack(t) {
      V.woodblock(eng, d(0.15), t, { freq: 420, vel: 0.14, decay: 0.07 });
    },
    // 三扇成了四扇：四击头 + 一串编钟往上走 + 满堂一声好
    leafInserted(t) {
      playPattern(eng, d(0.4), t, 'sijitou', 0.15, 1);
      [0, 2, 4, 5, 7, 9].forEach((idx, i) => V.bell(eng, d(0.55), t + 0.15 + i * 0.09, P(idx + 3), { kind: 'bronze', vel: 0.1, decay: 2.0 }));
      V.crowdCheer(eng, d(0.35), t + 0.7, { dur: 2.0, vel: 0.18 });
      eng.duckMusic(0.55, 1.0, 1.2);
    },
    // —— 春暖 · 冬寒两块匾 ——
    plaqueLift(t, kind) {
      V.woodblock(eng, d(0.15), t, { freq: kind === 'spring' ? 760 : 560, vel: 0.16, decay: 0.06 });
      V.creak(eng, d(0.12), t + 0.02, { dur: 0.18, freq: 120, vel: 0.05 });
    },
    plaqueSwapStart(t) {
      V.whoosh(eng, d(0.2), t, { dur: 0.5, from: 600, to: 2200, vel: 0.08 });
    },
    plaqueBack(t) {
      V.woodblock(eng, d(0.15), t, { freq: 380, vel: 0.14, decay: 0.07 });
    },
    // 匾一对调，节气就换了：樊楼那头一串冷铃（冬），汴河这头一管暖笛往上爬（春），最后"仓"
    plaqueSwap(t) {
      [13, 11, 12, 10].forEach((idx, i) => V.bell(eng, d(0.55), t + i * 0.1, P(idx), { kind: 'glass', vel: 0.06, decay: 1.4, strike: false, pan: -0.5 }));
      [0, 2, 4, 7, 9, 12].forEach((idx, i) => V.flute(eng, d(0.4), t + 0.35 + i * 0.12, P(idx + 2), i === 5 ? 0.9 : 0.14, { kind: 'dizi', vel: 0.14, grace: i === 5 ? 2 : 0, pan: 0.4 }));
      SYL.cang(eng, d(0.4), t + 1.15, 0.85);
      music()?.stinger?.('revive');
    },
    // —— 屏风一折，河掉头 ——
    hingeUnfold(t) {
      V.woodblock(eng, d(0.15), t, { freq: 520, vel: 0.14, decay: 0.06 });
      V.creak(eng, d(0.12), t, { dur: 0.25, freq: 100, vel: 0.06 });
    },
    riverTurn(t) {
      V.noiseHit(eng, d(0.3), t, { type: 'lowpass', freq: 380, freqTo: 1900, vel: 0.2, attack: 0.25, decay: 1.6 });
      for (let i = 0; i < 10; i++) V.pluck(eng, d(0.35), t + 0.2 + i * 0.05, P(i - 2), { kind: 'zheng', vel: 0.11 + i * 0.006, pan: -0.5 + i * 0.1 });
      V.bell(eng, d(0.5), t + 0.8, P(9), { kind: 'chime', vel: 0.08, decay: 1.6 });
    },
    // —— 对位 ——
    // 影子落进那一档："咔"——像榫头扣进卯眼，再一声小锣
    puppetSnap(t) {
      V.woodblock(eng, d(0.15), t, { freq: 1350, vel: 0.2, decay: 0.035 });
      V.woodblock(eng, d(0.18), t + 0.05, { freq: 700, vel: 0.16, decay: 0.06 });
      SYL.tai(eng, d(0.3), t + 0.06, 0.55);
    },
    deskSnap(t) {
      V.woodblock(eng, d(0.15), t, { freq: 1200, vel: 0.16, decay: 0.035 });
      V.bell(eng, d(0.4), t + 0.04, P(11), { kind: 'chime', vel: 0.06, decay: 0.9 });
    },
    // 合卷时四影亮相：一套四击头，笙托一个大和弦
    tableau(t) {
      playPattern(eng, d(0.4), t + 0.2, 'sijitou', 0.16, 0.95);
      V.sheng(eng, d(0.45), t + 0.5, [P(0), P(4), P(7), P(9)], 2.6, { vel: 0.3, attack: 0.4, release: 1.4, cutoff: 2600 });
    },
    // —— 泼墨 ——
    // 四影归位、人还睡着：琴弹一个低音，墨池里"嘀嗒"一滴
    inkReady(t) {
      V.pluck(eng, d(0.4), t, P(-5), { kind: 'qin', vel: 0.26 });
      V.bell(eng, d(0.45), t + 0.5, P(12), { kind: 'glass', vel: 0.05, decay: 0.8, strike: false });
      V.splash(eng, d(0.15), t + 0.52, { vel: 0.05 });
    },
    // 砚台一翻：石头磕在案上"笃"，墨"哗"地泼开
    inkTip(t) {
      V.woodblock(eng, d(0.2), t, { freq: 260, vel: 0.32, decay: 0.09 });
      V.drum(eng, d(0.2), t + 0.02, { kind: 'soft', vel: 0.22 });
      V.splash(eng, d(0.3), t + 0.08, { vel: 0.3 });
      V.whoosh(eng, d(0.2), t + 0.06, { dur: 0.35, from: 1800, to: 500, vel: 0.08 });
    },
  };
}
