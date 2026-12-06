import * as THREE from 'three';
import { KP, PAT, Sculptor, kitMaterial } from '../art/ClayKit.js';
import { figure } from '../art/Figures.js';
import { createBrushRingTexture } from '../world/ProceduralTextures.js';

/**
 * 画中人出画（典出唐·杜荀鹤《松窗杂记》"真真"：画屏上的女子应唤而出）
 *
 * 一折戏屏被救活，戏里的人就一脚迈出画面，跳下屏风脚，走到台口坐下看戏。
 * 他们是今晚的头几位看客 —— 戏演活了，戏中人也想看一回戏。
 *
 * 关键细节（"从画面中走出来"）：
 *  - 出画前整个人挂在那扇屏风自己的坐标系里：屏风怎么滑、怎么折，他就跟着怎么走；方向永远沿画面的法线。
 *  - 救活那一刻四扇屏风正在重排，所以先等屏风落定，期间画里的人照常待在画里。
 *  - 船家：用与画中船家完全相同的那份几何体无缝顶替，转身、从船头踏上化冻的河面，凌波朝画面走来；
 *    报时木人 / 灯匠：先从背景壁画里"由扁变圆"地走出来（画中画），再朝画面走来。
 *  - 跨过画面那一瞬间荡开一圈墨晕，身形由画中比例长到台上比例；跨过去之后才脱离屏风，跳下台基。
 */

const STAGE_Y = -1.65;
const LIP_Z = 20.6;
const SEATS = { ferryman: -9.0, timekeeper: 3.0, lanternMaker: 15.0 };
/** 画面（画心前的霜纸 / 玻璃）在屏风局部坐标里的 z */
export const PICTURE_PLANE_Z = 2.4;
const PAINT_SCALE = 0.78;
const STAGE_SCALE = 1.34;
const WALK_SPEED = 1.75;

const smooth = (t) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

function buildFerryman() {
  const S = new Sculptor();
  const a = figure(S, { robe: KP.cobalt, robe2: KP.white, robePat: PAT.STRIPE_V, robePatScale: 6, hat: 'straw', hairStyle: 'topknot', arms: 'hold', face: 'smile', skin: KP.skinTan });
  S.cyl(0.03, 0.03, 3.0, { color: KP.woodLight, seg: 6 }, [a.hands.R[0], a.hands.R[1] - 0.1, a.hands.R[2]], [0.18, 0, 0.12]);
  return S.build(kitMaterial(), { name: 'resident-ferryman' });
}

/** 水运仪象台的报时木人：木色脸、朱袍、捧时辰牌 */
function buildTimekeeper() {
  const S = new Sculptor();
  const a = figure(S, { robe: KP.coral, robe2: KP.gold, robePat: PAT.DOTS_SMALL, robePatScale: 9, sash: KP.gold, hat: 'futou', hatColor: KP.lacquer, arms: 'front', face: 'calm', skin: KP.woodLight });
  const hx = (a.hands.L[0] + a.hands.R[0]) * 0.5;
  const hy = (a.hands.L[1] + a.hands.R[1]) * 0.5;
  const hz = (a.hands.L[2] + a.hands.R[2]) * 0.5;
  S.box(0.42, 0.62, 0.05, { r: 0.03, color: KP.paper, color2: KP.ink, pat: PAT.CENTER_BAND, aspect: 0.2 }, [hx, hy + 0.22, hz + 0.08]);
  S.box(0.48, 0.1, 0.07, { r: 0.03, color: KP.coralDeep }, [hx, hy + 0.56, hz + 0.08]);
  S.sphere(0.05, { color: KP.gold, metal: 0.5, ws: 8, hs: 6 }, [hx, hy + 0.64, hz + 0.08]);
  return S.build(kitMaterial(), { name: 'resident-timekeeper' });
}

function buildLanternMaker() {
  const S = new Sculptor();
  const a = figure(S, { robe: KP.butter, robe2: KP.coral, robePat: PAT.DOTS, robePatScale: 8, sash: KP.cobalt, hat: 'kerchief', hatColor: KP.coral, hatColor2: KP.white, hairStyle: 'topknot', arms: 'hold', face: 'smile' });
  const [x, y, z] = a.hands.R;
  S.cyl(0.02, 0.02, 0.9, { color: KP.woodDark, seg: 6 }, [x, y + 0.42, z], [0, 0, -0.35]);
  S.sphere(0.24, { color: KP.white, color2: KP.coral, pat: PAT.DOTS, patScale: 5, glow: 1.1, ws: 14, hs: 10 }, [x + 0.3, y + 0.72, z], null, [1.35, 0.85, 0.85]);
  S.cone(0.16, 0.26, { color: KP.coral, glow: 0.8, seg: 8 }, [x + 0.02, y + 0.72, z], [0, 0, Math.PI / 2]);
  return S.build(kitMaterial(), { name: 'resident-lantern-maker' });
}

function makeInkRing(color = 0xfff1c8) {
  const mat = new THREE.MeshBasicMaterial({ map: createBrushRingTexture('outer'), color, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  ring.visible = false;
  ring.renderOrder = 3;
  ring.userData.inkFx = true;
  return ring;
}

export class PaintedResidents {
  constructor(parent) {
    this.group = new THREE.Group();
    this.group.name = 'painted-residents';
    parent.add(this.group);
    this.walkers = new Map();
    const builders = { ferryman: buildFerryman, timekeeper: buildTimekeeper, lanternMaker: buildLanternMaker };
    for (const [kind, fn] of Object.entries(builders)) {
      const mesh = new THREE.Group();
      mesh.name = `resident-${kind}`;
      const body = fn();
      body.castShadow = true;
      mesh.add(body);
      mesh.visible = false;
      this.group.add(mesh);
      // 跨画面时的墨晕（大）、出壁画时的墨晕、踏水的涟漪
      const rings = [];
      for (let i = 0; i < 5; i++) {
        const r = makeInkRing(i === 0 ? 0xfff1c8 : i === 1 ? 0xffe6b0 : 0xe8fbff);
        this.group.add(r);
        rings.push({ mesh: r, t: -1, dur: 0.6, s0: 0.6, s1: 3.6, op: 0.9 });
      }
      this.walkers.set(kind, {
        kind,
        mesh,
        body,
        defaultBody: body,
        rings,
        active: false,
        legs: [],
        legIdx: 0,
        legT: 0,
        seated: false,
        phase: Math.random() * 6,
        opts: null,
        leafGroup: null,
        painted: null,
        crossed: false,
        rippleTimer: 0,
      });
    }
    /** 供引擎的镜头参考：画中人跨画框那几秒，镜头轻轻偏过去 */
    this.focus = { weight: 0, pos: new THREE.Vector3() };
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._q2 = new THREE.Quaternion();
    this._v = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._s = new THREE.Vector3();
    this._yAxis = new THREE.Vector3(0, 1, 0);
  }

  isOut(kind) {
    return Boolean(this.walkers.get(kind)?.active);
  }

  /**
   * @param {string} kind
   * @param {object} o
   *  - leafGroup: 屏风组（局部坐标 = 引擎里的 lx/ly/lz）
   *  - painted: 画里原有的那个人（船家）；给了就用同一份几何无缝顶替
   *  - startLocal: 没有 painted 时，从壁画里走出的起点（屏风局部）
   *  - walkY: 朝画面走时脚下的高度（船家踏水 = 河面高度）
   *  - settled(): 屏风是否已经落定
   *  - toWorld(lx, ly, lz, out): 屏风局部 -> 世界
   *  - onCross(): 跨过画面那一刻
   */
  spawn(kind, o) {
    const w = this.walkers.get(kind);
    if (!w || w.active || !o?.leafGroup) return false;
    w.active = true;
    w.seated = false;
    w.crossed = false;
    w.opts = o;
    w.leafGroup = o.leafGroup;
    w.painted = o.painted || null;
    w.mesh.visible = false;
    // 有画中原身就借用它的几何：替身与原身分毫不差
    w.mesh.remove(w.body);
    if (w.painted?.isMesh) {
      w.body = new THREE.Mesh(w.painted.geometry, w.painted.material);
      w.body.castShadow = true;
    } else {
      w.body = w.defaultBody;
    }
    w.body.position.set(0, 0, 0);
    w.body.rotation.set(0, 0, 0);
    w.body.scale.set(1, 1, 1);
    w.mesh.add(w.body);
    w.leafGroup.add(w.mesh);
    w.legs = [{ type: 'settle', dur: 2.6 }, { type: 'emerge', dur: w.painted ? 0.55 : 0.75 }, { type: 'walkOut' }, { type: 'detach' }, { type: 'hop', dur: 0.8 }, { type: 'walk' }, { type: 'sit', dur: 0.55 }];
    w.legIdx = 0;
    w.legT = 0;
    w.rippleTimer = 0;
    return true;
  }

  _fireRing(w, idx, worldPos, quat, { dur = 0.6, s0 = 0.6, s1 = 3.6, op = 0.9 } = {}) {
    const r = w.rings[idx];
    r.t = 0;
    r.dur = dur;
    r.s0 = s0;
    r.s1 = s1;
    r.op = op;
    r.mesh.position.copy(worldPos);
    r.mesh.quaternion.copy(quat);
    r.mesh.visible = true;
  }

  _leafPointToWorld(w, x, y, z, out) {
    out.set(x, y, z);
    w.leafGroup.updateWorldMatrix(true, false);
    return out.applyMatrix4(w.leafGroup.matrixWorld);
  }

  _beginLeg(w) {
    const leg = w.legs[w.legIdx];
    if (!leg) return;
    const m = w.mesh;
    const o = w.opts;
    if (leg.type === 'emerge') {
      if (w.painted) {
        // 用画中原身此刻的姿态（相对屏风）放置替身，然后才藏起原身
        w.leafGroup.updateWorldMatrix(true, false);
        w.painted.updateWorldMatrix(true, false);
        this._m.copy(w.leafGroup.matrixWorld).invert().multiply(w.painted.matrixWorld);
        this._m.decompose(m.position, m.quaternion, this._s);
        m.scale.setScalar(this._s.x);
        w.painted.visible = false;
      } else {
        const s = o.startLocal || this._v.set(0, 0, -1.95);
        m.position.copy(s);
        m.quaternion.identity();
        m.scale.set(PAINT_SCALE, PAINT_SCALE, PAINT_SCALE * 0.04);
        this._leafPointToWorld(w, s.x, s.y + 1.05, s.z - 0.12, this._v2);
        w.leafGroup.getWorldQuaternion(this._q);
        this._fireRing(w, 1, this._v2, this._q, { dur: 0.75, s0: 0.5, s1: 2.6, op: 0.85 });
      }
      leg.q0 = m.quaternion.clone();
      leg.y0 = m.position.y;
      m.visible = true;
    } else if (leg.type === 'walkOut') {
      leg.from = m.position.clone();
      leg.to = new THREE.Vector3(m.position.x, o.walkY ?? 0, PICTURE_PLANE_Z + 0.95);
      leg.dur = Math.max(0.6, leg.from.distanceTo(leg.to) / WALK_SPEED);
      leg.s0 = m.scale.x;
    } else if (leg.type === 'detach') {
      // 跨出画面了：脱离屏风，回到戏台的世界坐标
      this.group.attach(m);
      leg.dur = 0;
    } else if (leg.type === 'hop') {
      leg.from = m.position.clone();
      const lx = w.leafGroup.worldToLocal(this._v.copy(m.position)).x;
      const seatX = SEATS[w.kind] ?? 0;
      leg.to = o.toWorld ? o.toWorld(lx + (seatX > m.position.x ? 0.9 : -0.9), STAGE_Y, PICTURE_PLANE_Z + 2.4, new THREE.Vector3()) : this._leafPointToWorld(w, lx, STAGE_Y, PICTURE_PLANE_Z + 2.4, new THREE.Vector3());
      leg.to.y = STAGE_Y;
      leg.height = 0.9 + Math.max(0, leg.from.y - STAGE_Y) * 0.18;
    } else if (leg.type === 'walk') {
      leg.from = m.position.clone();
      leg.to = new THREE.Vector3(SEATS[w.kind] ?? 0, STAGE_Y, LIP_Z);
      leg.dur = Math.max(0.4, leg.from.distanceTo(leg.to) / 5.2);
    }
  }

  update(dt, elapsed, cheer = 0) {
    let focusW = 0;
    for (const w of this.walkers.values()) {
      for (const r of w.rings) {
        if (r.t < 0) continue;
        r.t += dt;
        const k = Math.min(1, r.t / r.dur);
        r.mesh.visible = k < 1;
        r.mesh.scale.setScalar(r.s0 + (r.s1 - r.s0) * (1 - Math.pow(1 - k, 2)));
        r.mesh.material.opacity = (1 - k) * r.op;
        if (k >= 1) r.t = -1;
      }
      if (!w.active) continue;
      const m = w.mesh;
      if (w.seated) {
        // 台口坐着看戏：轻轻晃脚、偶尔叫好
        const hop = cheer > 0.05 ? Math.abs(Math.sin(elapsed * 9 + w.phase)) * 0.5 * cheer : 0;
        m.position.y = STAGE_Y - 0.32 + hop;
        m.rotation.x = -0.12 + Math.sin(elapsed * 1.6 + w.phase) * 0.03;
        m.rotation.z = Math.sin(elapsed * 1.1 + w.phase) * 0.04;
        continue;
      }
      const leg = w.legs[w.legIdx];
      if (!leg) {
        w.seated = true;
        continue;
      }
      if (w.legT === 0 && !leg.begun) {
        leg.begun = true;
        this._beginLeg(w);
      }
      w.legT += dt;
      const dur = leg.dur ?? 0;
      const k = dur > 0 ? Math.min(1, w.legT / dur) : 1;
      let done = k >= 1;

      if (leg.type === 'settle') {
        done = Boolean(w.opts.settled?.()) || w.legT >= leg.dur;
      } else if (leg.type === 'emerge') {
        focusW = Math.max(focusW, smooth(k * 2));
        if (w.painted) {
          // 船家转身面向观众，从船头轻轻一跃
          this._q2.setFromAxisAngle(this._yAxis, 0);
          m.quaternion.slerpQuaternions(leg.q0, this._q2, smooth(k));
          m.position.y = leg.y0 + Math.sin(k * Math.PI) * 0.28;
        } else {
          // 从壁画里由扁变圆
          const e = smooth(k);
          m.scale.set(PAINT_SCALE, PAINT_SCALE, PAINT_SCALE * (0.04 + 0.96 * e));
          m.position.z = (w.opts.startLocal?.z ?? -1.95) + e * 0.25;
        }
      } else if (leg.type === 'walkOut') {
        focusW = 1;
        m.position.lerpVectors(leg.from, leg.to, k);
        // 先从船头 / 台阶上下来，再沿画面法线一路走出
        const stepK = smooth(k / 0.32);
        m.position.y = leg.from.y + (leg.to.y - leg.from.y) * stepK + Math.abs(Math.sin(w.legT * 10.5)) * 0.07;
        m.rotation.set(0, 0, Math.sin(w.legT * 10.5) * 0.05);
        // 越靠近画面，越从画中比例长到台上比例；跨过去的那一下长得最快
        const z = m.position.z;
        const g = smooth((z - (PICTURE_PLANE_Z - 0.7)) / 1.3);
        m.scale.setScalar(leg.s0 + (STAGE_SCALE - leg.s0) * g);
        if (w.kind === 'ferryman' && z < PICTURE_PLANE_Z - 0.1) {
          w.rippleTimer -= dt;
          if (w.rippleTimer <= 0) {
            w.rippleTimer = 0.32;
            this._leafPointToWorld(w, m.position.x, leg.to.y + 0.04, z, this._v2);
            this._q.setFromAxisAngle(this._v.set(1, 0, 0), -Math.PI / 2);
            w.leafGroup.getWorldQuaternion(this._q2);
            this._q.premultiply(this._q2);
            const idx = 2 + (Math.floor(w.legT / 0.32) % 3);
            this._fire(w, idx, this._v2, this._q);
          }
        }
        if (!w.crossed && z >= PICTURE_PLANE_Z) {
          w.crossed = true;
          this._leafPointToWorld(w, m.position.x, m.position.y + 1.0 * m.scale.y, PICTURE_PLANE_Z + 0.03, this._v2);
          w.leafGroup.getWorldQuaternion(this._q);
          this._fireRing(w, 0, this._v2, this._q, { dur: 0.7, s0: 0.8, s1: 4.6, op: 0.95 });
          w.opts.onCross?.();
        }
      } else if (leg.type === 'hop') {
        focusW = Math.max(focusW, 1 - k);
        m.position.lerpVectors(leg.from, leg.to, k);
        m.position.y += Math.sin(k * Math.PI) * leg.height;
        m.rotation.x = Math.sin(k * Math.PI) * -0.25;
        m.scale.setScalar(STAGE_SCALE);
      } else if (leg.type === 'walk') {
        m.position.lerpVectors(leg.from, leg.to, k);
        const dx = leg.to.x - leg.from.x;
        const dz = leg.to.z - leg.from.z;
        if (Math.abs(dx) + Math.abs(dz) > 0.01) {
          const yaw = Math.atan2(dx, dz);
          m.rotation.y += (yaw - m.rotation.y) * Math.min(1, dt * 10);
        }
        m.rotation.x = 0;
        m.position.y += Math.abs(Math.sin(w.legT * 11)) * 0.09;
        m.rotation.z = Math.sin(w.legT * 11) * 0.05;
      } else if (leg.type === 'sit') {
        m.rotation.y += (0 - m.rotation.y) * Math.min(1, dt * 8);
        m.position.y = STAGE_Y - 0.32 * k;
        m.rotation.x = -0.12 * k;
      }

      if (focusW > 0 && leg.type !== 'settle') {
        m.getWorldPosition(this.focus.pos);
      }
      if (done) {
        w.legIdx += 1;
        w.legT = 0;
      }
    }
    // 镜头偏向的权重平滑起落
    this.focus.weight += (focusW - this.focus.weight) * Math.min(1, dt * 3.2);
    if (this.focus.weight < 0.002) this.focus.weight = 0;
  }

  _fire(w, idx, pos, quat) {
    this._fireRing(w, idx, pos, quat, { dur: 0.9, s0: 0.25, s1: 1.5, op: 0.55 });
  }

  reset() {
    for (const w of this.walkers.values()) {
      w.active = false;
      w.seated = false;
      w.crossed = false;
      if (w.mesh.parent !== this.group) this.group.add(w.mesh);
      w.mesh.visible = false;
      w.mesh.position.set(0, 0, 0);
      w.mesh.rotation.set(0, 0, 0);
      w.mesh.scale.set(1, 1, 1);
      if (w.painted) w.painted.visible = true;
      w.painted = null;
      for (const r of w.rings) {
        r.t = -1;
        r.mesh.visible = false;
      }
      w.legs = [];
      w.opts = null;
      w.leafGroup = null;
    }
    this.focus.weight = 0;
  }
}
