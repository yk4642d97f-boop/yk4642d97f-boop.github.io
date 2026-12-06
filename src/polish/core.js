/**
 * 热菜不能凉 · 打磨层（polish layer）公共工具
 *
 * 打磨层完全不改动游戏原有源码：只通过 main.js 暴露的
 * window.__FANLOU_ENGINE__ / window.__FANLOU_DEBUG__ 句柄在运行时挂接。
 * 这里放事件总线、设置存档、弹簧与若干数学小工具。
 */

const errorCounts = new Map();

export function reportError(where, err) {
  const n = (errorCounts.get(where) || 0) + 1;
  errorCounts.set(where, n);
  if (n <= 2) console.warn(`[polish] ${where}:`, err);
}

export function errorCount(where) {
  return errorCounts.get(where) || 0;
}

/** 包一层 try/catch：打磨层任何意外都不允许冒泡进游戏主循环 */
export function guard(where, fn) {
  return (...args) => {
    try {
      return fn(...args);
    } catch (err) {
      reportError(where, err);
      return undefined;
    }
  };
}

export class EventBus {
  constructor() {
    this.map = new Map();
  }

  on(type, fn) {
    if (!this.map.has(type)) this.map.set(type, new Set());
    this.map.get(type).add(fn);
    return () => this.map.get(type)?.delete(fn);
  }

  emit(type, ...args) {
    const set = this.map.get(type);
    if (!set) return;
    for (const fn of set) {
      try {
        fn(...args);
      } catch (err) {
        reportError(`bus:${type}`, err);
      }
    }
  }
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (arr) => arr[(Math.random() * arr.length) | 0];

export function smoothstep(a, b, v) {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/** 帧率无关的指数趋近 */
export function damp(cur, target, rate, dt) {
  return target + (cur - target) * Math.exp(-rate * dt);
}

/** 二阶弹簧（半隐式欧拉，大步长自动细分） */
export class Spring {
  constructor(stiffness = 170, damping = 16) {
    this.k = stiffness;
    this.c = damping;
    this.x = 0;
    this.v = 0;
  }

  kick(v) {
    this.v += v;
  }

  step(dt) {
    let left = Math.min(dt, 0.1);
    while (left > 0) {
      const h = Math.min(left, 1 / 120);
      const a = -this.k * this.x - this.c * this.v;
      this.v += a * h;
      this.x += this.v * h;
      left -= h;
    }
    if (Math.abs(this.x) < 1e-5 && Math.abs(this.v) < 1e-4) {
      this.x = 0;
      this.v = 0;
    }
    return this.x;
  }

  reset() {
    this.x = 0;
    this.v = 0;
  }
}

const SETTINGS_KEY = 'fanlou_polish_settings_v1';
const DEFAULTS = {
  music: 0.75,
  sfx: 0.9,
  amb: 0.6,
  cameraFx: true,
  reduceShake: false,
  rumble: true,
};

export const Settings = {
  data: { ...DEFAULTS },
  listeners: new Set(),
  load() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        for (const k of Object.keys(DEFAULTS)) {
          if (typeof parsed[k] === typeof DEFAULTS[k]) this.data[k] = parsed[k];
        }
      }
    } catch {
      /* 隐私模式下 localStorage 不可用，用默认值即可 */
    }
    return this.data;
  },
  save() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.data));
    } catch {
      /* ignore */
    }
  },
  set(key, value) {
    this.data[key] = value;
    this.save();
    for (const fn of this.listeners) {
      try {
        fn(key, value, this.data);
      } catch (err) {
        reportError('settings', err);
      }
    }
  },
  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  },
};

/* ------------------------------------------------------------------
 * 五声音阶（D 宫）：全局统一调性，音乐与音效同调，叠在一起永远和谐
 * 下标 idx 按五声音级计：0=宫(D4) 1=商(E4) 2=角(F#4) 3=徵(A4) 4=羽(B4) 5=宫'(D5)…
 * ------------------------------------------------------------------ */
export const KEY_ROOT_MIDI = 62;
const PENTA_SEMIS = [0, 2, 4, 7, 9];

export function pentaMidi(idx, root = KEY_ROOT_MIDI) {
  const oct = Math.floor(idx / 5);
  const deg = ((idx % 5) + 5) % 5;
  return root + PENTA_SEMIS[deg] + oct * 12;
}

export function midiFreq(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

export function pentaFreq(idx, root = KEY_ROOT_MIDI) {
  return midiFreq(pentaMidi(idx, root));
}
