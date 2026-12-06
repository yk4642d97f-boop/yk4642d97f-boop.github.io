import { Settings } from '../core.js';

/**
 * 手柄支持（标准映射）：
 *   左摇杆 / 十字键 → 方向（等同 WASD / 方向键）
 *   A → 蓄力出手（KeyJ）     RB / B → 子弹时间附身（Space）
 *   LT / RT → 托盘左右倾（Q / E）   View → 回灶（R）   Start → 设置卷
 *   封面按 A 开灶；谢幕按 A 重开；导引卷轴打开时 A / B 关闭
 * 打击感：接菜、落地、出手、破框、大鼓等事件触发双马达震动。
 */
const RUMBLE = {
  catch: [0.08, 0.28, 60],
  land: [0.16, 0.3, 70],
  splat: [0.5, 0.6, 150],
  launch: [0.2, 0.42, 90],
  launchFull: [0.4, 0.55, 110],
  borderBreak: [0.32, 0.55, 130],
  perfectRelay: [0.25, 0.75, 130],
  drum: [0.7, 0.5, 220],
  warDrum: [1.0, 0.8, 380],
  iceShatter: [0.3, 0.65, 170],
  crowdCheer: [0.35, 0.6, 420],
  fail: [0.6, 0.3, 220],
  chargeFull: [0.05, 0.3, 50],
  possess: [0.06, 0.25, 50],
  chimeBell: [0.2, 0.5, 160],
  mortiseLock: [0.3, 0.2, 80],
};

export class GamepadInput {
  constructor({ engine, ui }) {
    this.engine = engine;
    this.ui = ui;
    this.held = new Set();
    this.prevButtons = [];
    this.pad = null;
  }

  _current() {
    if (!navigator.getGamepads) return null;
    const pads = navigator.getGamepads();
    for (const p of pads) if (p && p.connected) return p;
    return null;
  }

  onSfx(kind, param) {
    if (!this.pad) return;
    const key = kind === 'launch' && Number(param) > 0 ? 'launchFull' : kind;
    const r = RUMBLE[key];
    if (r) this.rumble(r[0], r[1], r[2]);
  }

  rumble(strong, weak, ms) {
    if (!Settings.data.rumble || !this.pad) return;
    const act = this.pad.vibrationActuator;
    if (act?.playEffect) {
      act.playEffect('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) }).catch(() => {});
    }
  }

  update() {
    const gp = this._current();
    this.pad = gp;
    if (!gp) {
      if (this.held.size) for (const code of [...this.held]) this._up(code);
      this.prevButtons = [];
      return;
    }
    const b = (i) => Boolean(gp.buttons[i]?.pressed);
    const edge = (i) => b(i) && !this.prevButtons[i];
    const ax = gp.axes[0] || 0;
    const ay = gp.axes[1] || 0;
    const dead = 0.38;

    const settingsOpen = this.ui?.settingsOpen;
    const guideOpen = this.ui?._guideOpen?.();
    const ending = document.getElementById('ending-overlay');
    const endingShown = ending && !ending.classList.contains('hidden');

    if (edge(9)) this.ui?.toggleSettings();
    if (settingsOpen) {
      if (edge(1)) this.ui.toggleSettings(false);
      this._releaseAll();
    } else if (guideOpen) {
      if (edge(0) || edge(1)) document.getElementById('btn-guide-close')?.click();
      this._releaseAll();
    } else if (this.engine.state === 'title') {
      if (edge(0)) document.getElementById('btn-start')?.click();
      this._releaseAll();
    } else if (endingShown) {
      if (edge(0)) document.getElementById('btn-replay')?.click();
      if (edge(1)) document.getElementById('btn-ending-close')?.click();
      this._releaseAll();
    } else {
      const want = new Set();
      if (ax < -dead || b(14)) want.add('ArrowLeft');
      if (ax > dead || b(15)) want.add('ArrowRight');
      if (ay < -dead || b(12)) want.add('ArrowUp');
      if (ay > dead || b(13)) want.add('ArrowDown');
      if (b(0)) want.add('KeyJ');
      if (b(5) || b(1)) want.add('Space');
      if (b(6)) want.add('KeyQ');
      if (b(7)) want.add('KeyE');
      if (b(8)) want.add('KeyR');
      for (const code of want) if (!this.held.has(code)) this._down(code);
      for (const code of [...this.held]) if (!want.has(code)) this._up(code);
    }
    this.prevButtons = gp.buttons.map((x) => x.pressed);
  }

  _releaseAll() {
    for (const code of [...this.held]) this._up(code);
  }

  _down(code) {
    this.held.add(code);
    try {
      this.engine.onKeyDown(code);
    } catch {
      /* ignore */
    }
  }

  _up(code) {
    this.held.delete(code);
    try {
      this.engine.onKeyUp(code);
    } catch {
      /* ignore */
    }
  }
}
