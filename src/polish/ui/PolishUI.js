import * as THREE from 'three';
import { Settings, clamp } from '../core.js';

/**
 * 界面细节：
 *  - 世界坐标水墨飘字（妙手 / 凉了 / 回温）与正中朱印（上楼、救活戏屏）
 *  - 温度条：瞬时升降飘出 +N° / −N° 小签；菜凉结霜打颤、滚烫时金光闪动
 *  - 封面竖排标题逐字"落笔"
 *  - 谢幕戏单：数字滚动计数、印章盖下
 *  - 按钮木质手感音（悬停轻敲、按下木响）
 *  - 设置卷（Esc / 齿轮按钮）：音乐 / 音效 / 环境音量、镜头动效、减弱震屏、手柄震动
 */
const FLOOR_NAMES = ['', '一樓', '二樓', '三樓'];
const FLOOR_LABELS = ['', '後廚灶台', '傳菜溫竈', '廊下炭爐'];

export class PolishUI {
  constructor({ engine, camera, bus }) {
    this.engine = engine;
    this.camera = camera;
    this.bus = bus;
    this.v = new THREE.Vector3();
    this.hud = document.getElementById('hud');
    this.tempEl = document.getElementById('temp-value');
    this.layer = document.createElement('div');
    this.layer.className = 'pl-layer';
    document.body.appendChild(this.layer);
    this.lastTemp = null;
    this.tempAcc = 0;
    this.tempAccTimer = 0;
    this.warmTimer = 0;
    this.coldWarnAt = -99;
    this.wasCold = false;
    this.time = 0;
    this.settingsOpen = false;
    this._pausedBySettings = false;
    this._chipCount = 0;
    this._lastStampAt = -99;

    this._splitTitle();
    this._buildSettings();
    this._bindButtons();
    this._watchEnding();
  }

  // ------------------------------------------------------------ 飘字与印章
  popWorld(main, sub, worldPos, style = 'gold') {
    const p = this.v.copy(worldPos).project(this.camera);
    if (p.z > 1) return;
    const x = (p.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-p.y * 0.5 + 0.5) * window.innerHeight;
    const el = document.createElement('div');
    el.className = `pl-pop pl-pop--${style}`;
    el.style.left = `${clamp(x, 80, window.innerWidth - 80)}px`;
    el.style.top = `${clamp(y - 40, 90, window.innerHeight - 60)}px`;
    el.innerHTML = `<span class="pl-pop-main">${main}</span>${sub ? `<span class="pl-pop-sub">${sub}</span>` : ''}`;
    this.layer.appendChild(el);
    setTimeout(() => el.remove(), 1300);
  }

  stamp(main, sub) {
    if (this.time - this._lastStampAt < 0.6) return;
    this._lastStampAt = this.time;
    const el = document.createElement('div');
    el.className = 'pl-stamp';
    el.innerHTML = `<div class="pl-seal"><b>${main}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
    this.layer.appendChild(el);
    this.bus.emit('ui', 'stamp');
    setTimeout(() => el.remove(), 1900);
  }

  tempChip(delta) {
    if (!this.tempEl || this.hud?.classList.contains('hidden')) return;
    const r = this.tempEl.getBoundingClientRect();
    const el = document.createElement('div');
    el.className = `pl-chip${delta < 0 ? ' down' : ''}`;
    el.textContent = `${delta > 0 ? '+' : '−'}${Math.abs(Math.round(delta))}°`;
    el.style.left = `${r.right + 10 + (this._chipCount % 2) * 6}px`;
    el.style.top = `${r.top - 2}px`;
    this._chipCount++;
    this.layer.appendChild(el);
    setTimeout(() => el.remove(), 1100);
  }

  onSfx(kind) {
    const e = this.engine;
    if (kind === 'perfectRelay' && e.dishMesh) {
      this.popWorld('妙手', '+8°', e.dishMesh.getWorldPosition(new THREE.Vector3()), 'gold');
    }
  }

  onFloorUp(floor) {
    if (floor >= 2 && floor <= 3) this.stamp(FLOOR_NAMES[floor], FLOOR_LABELS[floor]);
  }

  onRevive(leafId) {
    const leaf = this.engine.leavesMap?.[leafId];
    const name = leaf?.shortTitle || leaf?.title || '戲屏';
    this.stamp(name, '復甦');
  }

  // ------------------------------------------------------------ 每帧
  update(dt, s) {
    this.time += dt;
    const temp = s.temp;
    if (this.lastTemp === null) this.lastTemp = temp;
    const d = temp - this.lastTemp;
    this.lastTemp = temp;

    if (s.interactive) {
      // 瞬时温变（>2.5°/帧）攒成一枚小签
      if (Math.abs(d) > 2.5) {
        this.tempAcc += d;
        this.tempAccTimer = 0.12;
      }
      if (this.tempAccTimer > 0) {
        this.tempAccTimer -= dt;
        if (this.tempAccTimer <= 0 && Math.abs(this.tempAcc) >= 2.5) {
          this.tempChip(this.tempAcc);
          this.tempAcc = 0;
        }
      }
      if (d > 0.05) this.warmTimer = 0.25;
      else this.warmTimer = Math.max(0, this.warmTimer - dt);

      const cold = temp < 45;
      if (cold && !this.wasCold && this.time - this.coldWarnAt > 10 && e(this.engine)) {
        this.coldWarnAt = this.time;
        this.popWorld('涼了', '快去回溫', this.engine.dishMesh.getWorldPosition(new THREE.Vector3()), 'ice');
      } else if (!cold && this.wasCold && temp >= 60 && e(this.engine)) {
        this.popWorld('回溫', '', this.engine.dishMesh.getWorldPosition(new THREE.Vector3()), 'warm');
      }
      if (cold) this.wasCold = true;
      else if (temp >= 60) this.wasCold = false;
    } else {
      this.tempAcc = 0;
      this.warmTimer = 0;
      this.wasCold = false;
    }

    if (this.hud) {
      const cl = this.hud.classList;
      cl.toggle('pl-cold', s.interactive && temp < 45);
      cl.toggle('pl-freezing', s.interactive && temp < 25);
      cl.toggle('pl-hot', s.interactive && temp >= 96);
      cl.toggle('pl-warming', s.interactive && this.warmTimer > 0 && temp < 96);
    }
  }

  // ------------------------------------------------------------ 封面逐字落笔
  _splitTitle() {
    const h = document.querySelector('.vertical-title');
    if (!h || h.dataset.plSplit) return;
    const text = h.textContent;
    h.dataset.plSplit = '1';
    h.setAttribute('aria-label', text);
    h.textContent = '';
    [...text].forEach((ch, i) => {
      const span = document.createElement('span');
      span.className = 'pl-ch';
      span.style.setProperty('--i', String(i));
      span.textContent = ch;
      span.setAttribute('aria-hidden', 'true');
      h.appendChild(span);
    });
  }

  // ------------------------------------------------------------ 谢幕计数
  _watchEnding() {
    const overlay = document.getElementById('ending-overlay');
    if (!overlay) return;
    let wasHidden = overlay.classList.contains('hidden');
    const mo = new MutationObserver(() => {
      const hidden = overlay.classList.contains('hidden');
      if (wasHidden && !hidden) this._animateEnding(overlay);
      wasHidden = hidden;
    });
    mo.observe(overlay, { attributes: true, attributeFilter: ['class'] });
  }

  _animateEnding(overlay) {
    const seal = overlay.querySelector('#ending-seal');
    if (seal) {
      seal.classList.remove('pl-slam');
      void seal.offsetWidth;
      seal.classList.add('pl-slam');
      setTimeout(() => this.bus.emit('ui', 'stamp'), 260);
    }
    const strongs = [...overlay.querySelectorAll('.ending-stat-box strong')];
    strongs.forEach((el, idx) => {
      const m = /^(\D*?)(\d+)(.*)$/.exec(el.textContent.trim());
      if (!m) return;
      const [, pre, num, post] = m;
      const target = Number(num);
      const delay = 380 + idx * 160;
      const dur = 900;
      el.textContent = `${pre}0${post}`;
      el.classList.add('pl-counting');
      const t0 = performance.now() + delay;
      let lastShown = -1;
      const tick = (now) => {
        const t = clamp((now - t0) / dur, 0, 1);
        const v = Math.round(target * (1 - Math.pow(1 - t, 3)));
        if (v !== lastShown) {
          el.textContent = `${pre}${v}${post}`;
          if (t > 0 && v % Math.max(1, Math.ceil(target / 12)) === 0) this.bus.emit('ui', 'tick');
          lastShown = v;
        }
        if (t < 1) requestAnimationFrame(tick);
        else {
          el.classList.remove('pl-counting');
          el.classList.add('pl-counted');
          this.bus.emit('ui', 'count');
        }
      };
      requestAnimationFrame(tick);
    });
  }

  // ------------------------------------------------------------ 按钮手感音
  _bindButtons() {
    const sel = 'button, .leaf-badge, .pl-toggle, .pl-row input';
    let lastHover = null;
    document.addEventListener(
      'pointerover',
      (ev) => {
        const b = ev.target.closest?.(sel);
        if (b && b !== lastHover && !b.classList.contains('locked')) this.bus.emit('ui', 'hover');
        lastHover = b || null;
      },
      { passive: true }
    );
    document.addEventListener(
      'pointerdown',
      (ev) => {
        const b = ev.target.closest?.(sel);
        if (b && !b.classList.contains('locked')) this.bus.emit('ui', b.id === 'btn-start' ? 'start' : 'click');
      },
      { passive: true, capture: true }
    );
  }

  // ------------------------------------------------------------ 设置卷
  _buildSettings() {
    const wrap = document.createElement('div');
    wrap.id = 'pl-settings';
    wrap.className = 'pl-settings hidden';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-label', '设置');
    const s = Settings.data;
    const slider = (key, label) =>
      `<label class="pl-row"><span>${label}</span><input type="range" min="0" max="100" step="1" data-key="${key}" value="${Math.round(s[key] * 100)}"><em>${Math.round(s[key] * 100)}</em></label>`;
    const toggle = (key, label) =>
      `<label class="pl-toggle"><input type="checkbox" data-key="${key}" ${s[key] ? 'checked' : ''}><i></i><span>${label}</span></label>`;
    wrap.innerHTML = `
      <div class="pl-card">
        <div class="pl-card-title"><b>設置</b><span>Esc 返回</span></div>
        ${slider('music', '音樂')}
        ${slider('sfx', '音效')}
        ${slider('amb', '環境')}
        <div class="pl-toggles">
          ${toggle('cameraFx', '鏡頭動效')}
          ${toggle('reduceShake', '減弱震屏')}
          ${toggle('rumble', '手柄震動')}
        </div>
        <div class="pl-keys">
          <div><kbd>A</kbd><kbd>D</kbd> 推移器物　<kbd>W</kbd> 按住蓄力 · 鬆開出手</div>
          <div><kbd>空格</kbd> / 左鍵 按住慢放 · 選器物附身　右鍵 拖拽瞄準</div>
          <div><kbd>R</kbd> 回灶重來　手柄：搖桿移動 · A 蓄力 · RB 慢放 · Start 設置</div>
        </div>
        <button class="pl-close" type="button">繼續</button>
      </div>`;
    document.body.appendChild(wrap);
    this.settingsEl = wrap;

    wrap.addEventListener('input', (ev) => {
      const input = ev.target;
      const key = input.dataset?.key;
      if (!key) return;
      if (input.type === 'range') {
        const v = Number(input.value) / 100;
        Settings.set(key, v);
        const em = input.parentElement.querySelector('em');
        if (em) em.textContent = String(input.value);
      } else if (input.type === 'checkbox') {
        Settings.set(key, input.checked);
      }
    });
    wrap.addEventListener('pointerdown', (ev) => {
      if (ev.target === wrap) this.toggleSettings(false);
    });
    wrap.querySelector('.pl-close').addEventListener('click', () => this.toggleSettings(false));

    // 齿轮按钮放进原有的右上角按钮组
    const actions = document.querySelector('#hud .hud-actions');
    if (actions && !document.getElementById('pl-btn-settings')) {
      const btn = document.createElement('button');
      btn.id = 'pl-btn-settings';
      btn.className = 'circle-btn';
      btn.type = 'button';
      btn.setAttribute('aria-label', '设置');
      btn.innerHTML =
        '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"></circle><path d="M12 2.8v2.6M12 18.6v2.6M4.2 7.5l2.2 1.3M17.6 15.2l2.2 1.3M4.2 16.5l2.2-1.3M17.6 8.8l2.2-1.3"></path></svg>';
      btn.addEventListener('click', () => this.toggleSettings());
      actions.insertBefore(btn, actions.firstChild);
    }

    window.addEventListener(
      'keydown',
      (ev) => {
        if (ev.code === 'Escape') {
          if (this._guideOpen()) return;
          ev.stopImmediatePropagation();
          this.toggleSettings();
          return;
        }
        if (this.settingsOpen && !ev.target.closest?.('#pl-settings')) {
          ev.stopImmediatePropagation();
          if (ev.code === 'Space' || ev.code.startsWith('Arrow')) ev.preventDefault();
        }
      },
      { capture: true }
    );
  }

  _guideOpen() {
    const root = document.getElementById('guide-scroll-root');
    if (!root) return false;
    for (const child of root.children) {
      if (!child.classList.contains('hidden') && getComputedStyle(child).display !== 'none') return true;
    }
    return false;
  }

  toggleSettings(force) {
    const open = force === undefined ? !this.settingsOpen : Boolean(force);
    if (open === this.settingsOpen) return;
    this.settingsOpen = open;
    this.settingsEl.classList.toggle('hidden', !open);
    const e = this.engine;
    if (open) {
      e.releaseAllInputs?.();
      if (e.isInteractivePlay?.() && !e.guidePaused) {
        e.setGuidePaused?.(true);
        this._pausedBySettings = true;
      }
      this.bus.emit('ui', 'open');
    } else {
      if (this._pausedBySettings) e.setGuidePaused?.(this._guideOpen());
      this._pausedBySettings = false;
      this.bus.emit('ui', 'close');
    }
  }
}

function e(engine) {
  return Boolean(engine?.dishMesh);
}
