import * as THREE from 'three';
import { BIANHE } from './ScreenWorldsBuilder.js';

/**
 * 月洞里的那幅画 · 画中取楼（第一折到第二折）
 *
 * 揭幕时屏风只立三扇。樊楼三楼那道月洞里嵌着一幅圆画：一条冰封的河、一座虹桥——
 * 看上去只是一幅装饰（中国园林里叫"框景"：一道洞门把门外的景框成一幅画）。
 *
 * 《画中世界》最妙的那一手，是"框里还有框"：放大一幅画，里面有一扇窗 / 一页书，那扇窗本身又能整个拎出来，成了新的一格。
 * 这里把它拆开、再装回去：
 *   1) 把热菜扔进月洞里的画：镜头推进去——雪是会落的，菜落在了画里的冰上：画是活的。
 *   2) 画里的镜头往后一退：那座桥在一座楼里；那座楼顶上，也有一枚和屏风一模一样的金提手——画里的楼，就是一扇屏风。
 *   3) 伸手进画，捏住那枚金提手，把楼从画里"拎"出来：楼从月洞里探出身来，越拽越大，落进屏风让开的那道缝——三扇成了四扇。
 *   4) 月洞里只剩一片空白（画里的东西被拿走了）；终局闭环时，镜头正是从这道空了的月洞里退回戏台。
 *
 * 渲染：汴河那一扇真身收在台下很远处（镜头看不见），月洞里那幅圆画是一扇"传送门"——
 *   虚拟相机 = 主相机按"汴河真身 ← 画中位置"的相似变换搬过去，所以画里的世界分毫不差；
 *   伸手去拎的那一刻，把真身按同一个相似变换放到画里那座楼"看起来"在的位置（同一个缩放、同一处地方），
 *   于是从"画"换成"真东西"的那一帧，看不出任何接缝；之后它才真的从洞口里出来、变大、落位。
 */

/** 汴河局部：月洞画心对着的那一点（虹桥拱顶上方一点）与看得见的半径 */
export const MOON_ANCHOR = new THREE.Vector3(0, 6.3, 7.0);
export const MOON_RHO = 7.3;
/** 退一步看：整座汴河楼（连屏风框、顶上的金提手）都装进月洞里 */
export const HOUSE_ANCHOR = new THREE.Vector3(0, 11.9, 7.0);
export const HOUSE_RHO = 20.0;
/** 汴河那一扇顶上的金提手（屏风局部，拱的上半）：画里的楼，就从这儿拎出来 */
export const HANDLE_LOCAL = new THREE.Vector3(0, 24.4, 0.65);
/** 热菜掉进画里落在哪儿：右边引桥底下的冰面上（左边冻着那条篷船，别落在船顶上）；冰一化就沉进水里，满月的潮把它牵进月心 */
export const MOON_ARRIVAL = { x: 5.4, y: BIANHE.RIVER_Y + 0.42 + 0.22 };
const DRAG_Z = 3.4;

function easeInOut(t) {
  const x = THREE.MathUtils.clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

function smoother(t) {
  const x = THREE.MathUtils.clamp(t, 0, 1);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

export class MoonWindow {
  constructor(engine) {
    this.e = engine;
    this.ss = engine.screenSystem;
    this.portals = engine.portals;
    this.entry = this.portals.get('leaf-fanlou');
    this.leafId = 'leaf-bianhe';
    this.state = 'off';
    this.t = 0;
    this.hover = false;
    this.inserted = false;
    this.anchor = MOON_ANCHOR.clone();
    this.rho = MOON_RHO;
    this.cam = { w: 0, pos: new THREE.Vector3(), look: new THREE.Vector3() };
    this._V = new THREE.Matrix4();
    this._T = new THREE.Matrix4();
    this._M = new THREE.Matrix4();
    this._S = new THREE.Vector3();
    this._p = new THREE.Vector3();
    this._g = new THREE.Vector3();
    this._pos = new THREE.Vector3();
    this._quat = new THREE.Quaternion();
    this._eul = new THREE.Euler();
    this._plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -DRAG_Z);
    this.drag = { handle: new THREE.Vector3(), vel: new THREE.Vector3(), target: new THREE.Vector3(), offset: new THREE.Vector3(), swing: 0, swingVel: 0, turn: 0, scale: 1, lift: 0, z0: 0, startDist: 1 };
    this.home = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), scale: 1 };
    this.settle = null;
    this.restLocal = new THREE.Vector3(this.entry.spot.x, this.entry.spot.y, this.entry.spot.z);
    // （旧版画顶的金环已拆：现在拎的是画里那座楼自己顶上的金提手；留个空组给老接口）
    this.ring = new THREE.Group();
    const r = this.entry.spot.r;
    // 抓取盒：整幅圆画（画里那座楼在哪儿都能捏住）
    this.hit = new THREE.Mesh(new THREE.BoxGeometry(2 * r + 0.3, 2 * r + 0.3, 1.2), new THREE.MeshBasicMaterial({ visible: false }));
    this.hit.position.set(0, 0, 0.2);
    this.entry.group.add(this.hit);
    // 画心那一圈"邀请"的金晕（菜靠近 / 画里的楼等人去拎时亮）
    this.glowMat = new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    this.glow = new THREE.Mesh(new THREE.RingGeometry(r + 0.05, r + 0.42, 64), this.glowMat);
    this.glow.position.z = 0.05;
    this.glow.userData.inkFx = true;
    this.entry.group.add(this.glow);
    // 屏风让开的那道缝：一圈虚的金框，告诉你"放这儿"
    this.slotMat = new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const slotShape = new THREE.Shape();
    slotShape.moveTo(-12.4, -0.6);
    slotShape.lineTo(12.4, -0.6);
    slotShape.lineTo(12.4, 23.2);
    slotShape.lineTo(-12.4, 23.2);
    slotShape.closePath();
    const hole = new THREE.Path();
    hole.moveTo(-11.9, -0.1);
    hole.lineTo(-11.9, 22.7);
    hole.lineTo(11.9, 22.7);
    hole.lineTo(11.9, -0.1);
    hole.closePath();
    slotShape.holes.push(hole);
    this.slotFrame = new THREE.Mesh(new THREE.ShapeGeometry(slotShape), this.slotMat);
    this.slotFrame.visible = false;
    this.slotFrame.userData.inkFx = true;
    this.slotFrame.renderOrder = 4;
    engine.scene.add(this.slotFrame);
  }

  get leaf() {
    return this.ss.leaves.get(this.leafId);
  }

  /** 楼的真身交还给屏风系统（不再由这里摆位） */
  _releaseHouse() {
    const leaf = this.leaf;
    if (!leaf) return;
    leaf.manual = false;
    leaf.leafGroup.quaternion.identity();
    leaf.leafGroup.scale.setScalar(1);
  }

  reset() {
    this._releaseHouse();
    this.state = 'off';
    this.t = 0;
    this.hover = false;
    this.cam.w = 0;
    this.settle = null;
    this.inserted = false;
    this.dishIn = false;
    this.revealSaid = false;
    this.anchor.copy(MOON_ANCHOR);
    this.rho = MOON_RHO;
    this.glowMat.opacity = 0;
    this.slotMat.opacity = 0;
    this.slotFrame.visible = false;
    this.ss.pocketHandle = false;
    const e = this.entry;
    const fan = this.ss.leaves.get('leaf-fanlou');
    if (e.group.parent !== fan.leafGroup) fan.leafGroup.add(e.group);
    e.group.position.copy(this.restLocal);
    e.group.rotation.set(0, 0, 0);
    e.group.scale.setScalar(1);
    e.mat.uniforms.uLive.value = 0;
    if (e.mat.uniforms.uClipOn) e.mat.uniforms.uClipOn.value = 0;
    e.liveTarget = 0;
    e.rippleBoost = 0;
    e.disc.visible = true;
    e.frame.visible = true;
    this.hit.visible = true;
    this.portals.setOverride(null, null);
  }

  /** 揭幕之后：月洞里挂上那幅"汴河"（画中画开始渲染） */
  begin() {
    if (this.state !== 'off') return;
    this.state = 'idle';
    this.t = 0;
    this.anchor.copy(MOON_ANCHOR);
    this.rho = MOON_RHO;
    this._syncPortal();
    this.entry.liveTarget = 0.12; // 看上去是一幅画（绢本、设色、略灰），可雪是会落的
    if (this.e.lightPool) this.e.lightPool.focusPoints = [this._pocketCenter(new THREE.Vector3())];
  }

  get active() {
    return this.state !== 'off' && this.state !== 'done';
  }

  /** 画还在月洞里、菜还没进去 */
  get waitingDish() {
    return this.state === 'idle';
  }

  /** 菜已经在画里了，等人把画里的楼拎出来 */
  get waitingPull() {
    return this.state === 'inside' || this.state === 'zoom';
  }

  get dragging() {
    return this.state === 'drag';
  }

  _pocketCenter(out) {
    return this.ss.leafToWorld(this.leafId, 0, 8, 0, out);
  }

  /** 画心（世界） */
  worldCenter(out = new THREE.Vector3()) {
    this.entry.disc.updateWorldMatrix(true, false);
    return out.setFromMatrixPosition(this.entry.disc.matrixWorld);
  }

  /** 金提手此刻在哪（世界）：楼还在画里时是"画里看起来"的位置，拎出来以后是真身上的位置 */
  ringWorld(out = new THREE.Vector3()) {
    const leaf = this.leaf;
    if (leaf?.manual) {
      leaf.leafGroup.updateWorldMatrix(true, false);
      return out.copy(HANDLE_LOCAL).applyMatrix4(leaf.leafGroup.matrixWorld);
    }
    return this.virtualOf(HANDLE_LOCAL.x, HANDLE_LOCAL.y, HANDLE_LOCAL.z, out);
  }

  /** 汴河局部的一点此刻在画里（主世界）的位置 */
  virtualOf(lx, ly, lz, out = new THREE.Vector3()) {
    this._buildV();
    return out.set(lx, ly, lz).applyMatrix4(this._V);
  }

  _sigma() {
    return this.entry.spot.r / this.rho;
  }

  _buildV() {
    const e = this.entry;
    e.disc.updateWorldMatrix(true, false);
    const s = this._sigma();
    this._V.makeTranslation(-this.anchor.x, -this.anchor.y, -this.anchor.z);
    this._M.makeScale(s, s, s);
    this._V.premultiply(this._M);
    this._V.premultiply(e.disc.matrixWorld);
    return this._V;
  }

  /** 每帧：按画此刻的位置 / 取景，算出"画里 → 汴河真身"的相似变换交给画中画 */
  _syncPortal() {
    const leaf = this.leaf;
    if (leaf.manual) return; // 楼已经拎出来了：画里只剩那片空（传送门照的是空了的那一处）
    leaf.leafGroup.updateWorldMatrix(true, false);
    this._buildV();
    this._T.copy(this._V).invert().premultiply(leaf.leafGroup.matrixWorld);
    const g = this._S.setFromMatrixScale(this.entry.disc.matrixWorld).x;
    this._pp = this._pp || new THREE.Vector3();
    this._pn = this._pn || new THREE.Vector3();
    this._pp.copy(this.anchor).applyMatrix4(leaf.leafGroup.matrixWorld);
    this._pn.set(0, 0, -1).transformDirection(leaf.leafGroup.matrixWorld);
    const ov = { matrix: this._T, planePoint: this._pp, planeNormal: this._pn, scale: 1 / (this._sigma() * g) };
    if (this.portals.updateOverride) this.portals.updateOverride('leaf-fanlou', ov);
    else this.portals.setOverride('leaf-fanlou', ov);
  }

  /**
   * 热菜碰到月洞里的画：返回 true 表示菜被画"收"进去了
   * @param {{x:number,y:number,vx:number,vy:number}} d 热菜（樊楼局部）
   */
  tryAbsorb(d) {
    if (this.state !== 'idle') return false;
    const sp = this.entry.spot;
    const dist = Math.hypot(d.x - sp.x, d.y - sp.y);
    if (dist > sp.r * 1.08) return false;
    this.state = 'entering';
    this.t = 0;
    this.dishFrom = this.e._getDishWorldPos(new THREE.Vector3());
    this.entry.rippleBoost = 1;
    this.e.cb.onAudio?.('moonWindowEnter');
    return true;
  }

  /** 菜在画里的落点（主世界里画中的位置）：给热菜缩进画里那一下用 */
  arrivalVirtual(out = new THREE.Vector3()) {
    return this.virtualOf(MOON_ARRIVAL.x, MOON_ARRIVAL.y, 0.05, out);
  }

  // ---------------------------------------------------------------------------
  // 画中取楼：捏住画里那座楼的金提手，把楼从月洞里拎出来
  // ---------------------------------------------------------------------------
  canGrab() {
    return this.state === 'inside';
  }

  pick(raycaster) {
    if (!this.canGrab()) return false;
    this.hit.updateWorldMatrix(true, false);
    return raycaster.intersectObject(this.hit, false).length > 0;
  }

  /** 把楼的真身摆到世界里的某处（屏风组装组只有一个 x 平移） */
  _setHouse(pos, quat, scale) {
    const lg = this.leaf.leafGroup;
    lg.position.set(pos.x - this.ss.assemblyOffsetX, pos.y, pos.z);
    lg.quaternion.copy(quat);
    lg.scale.setScalar(scale);
    lg.updateMatrixWorld(true);
  }

  _houseWorldPos(out) {
    const lg = this.leaf.leafGroup;
    return out.set(lg.position.x + this.ss.assemblyOffsetX, lg.position.y, lg.position.z);
  }

  beginDrag(raycaster) {
    if (!this.canGrab()) return false;
    const leaf = this.leaf;
    // 画里那座楼此刻"看起来"在哪、多大：真身就放到那儿（同一个相似变换）——换成真东西的那一帧分毫不差
    this._buildV();
    this._V.decompose(this.home.pos, this.home.quat, this._S);
    this.home.scale = this._S.x;
    leaf.manual = true;
    this._setHouse(this.home.pos, this.home.quat, this.home.scale);
    // 画面先藏起来（楼还在洞口里头，别让画面挡着它）；画面荡一下
    this.entry.disc.visible = false;
    this.entry.rippleBoost = 1;
    const D = this.drag;
    const h = this.ringWorld(this._p);
    D.handle.copy(h);
    D.z0 = h.z;
    D.vel.set(0, 0, 0);
    this._plane.normal.set(0, 0, 1);
    this._plane.constant = -h.z;
    const hitP = raycaster.ray.intersectPlane(this._plane, new THREE.Vector3()) || h.clone();
    D.offset.copy(h).sub(hitP);
    D.offset.z = 0;
    D.target.copy(h);
    D.swing = 0;
    D.swingVel = 0;
    D.turn = 0;
    D.lift = 0;
    D.scale = this.home.scale;
    this.ss.setGapOpen(true, this.e.theaterWave);
    D.startDist = Math.max(1, this._gapAnchor(this._g).distanceTo(h));
    this.state = 'drag';
    this.t = 0;
    this.e.cb.onAudio?.('moonRingLift');
    return true;
  }

  _dragZ() {
    return THREE.MathUtils.lerp(this.drag.z0, DRAG_Z, smoother(this.drag.lift));
  }

  dragTo(raycaster) {
    if (this.state !== 'drag') return;
    const D = this.drag;
    const z = this._dragZ();
    this._plane.normal.set(0, 0, 1);
    this._plane.constant = -z;
    const p = raycaster.ray.intersectPlane(this._plane, this._p);
    if (!p) return;
    D.target.copy(p).add(D.offset);
    D.target.z = z;
  }

  endDrag() {
    if (this.state !== 'drag') return;
    const gap = this._gapAnchor(this._g);
    const d = this.drag.handle.distanceTo(gap);
    const prog = 1 - d / this.drag.startDist;
    if (d < 10.5 || prog > 0.55) this._beginSettle();
    else this._beginReturn();
  }

  /** 让开的那道缝里，楼落定以后金提手该在的位置（世界） */
  _gapAnchor(out) {
    const G = this.ss.gapWorldMatrix(this._M);
    return out.copy(HANDLE_LOCAL).applyMatrix4(G);
  }

  _beginSettle() {
    const G = this.ss.gapWorldMatrix(this._M);
    const to = new THREE.Vector3().setFromMatrixPosition(G);
    const lg = this.leaf.leafGroup;
    this.settle = {
      t: 0,
      dur: 0.62,
      fromPos: this._houseWorldPos(new THREE.Vector3()),
      fromQuat: lg.quaternion.clone(),
      fromScale: lg.scale.x,
      toPos: to,
      toQuat: new THREE.Quaternion(),
      toScale: 1,
      mode: 'in',
    };
    this.state = 'settle';
    this.e.cb.onAudio?.('moonRingSnap');
  }

  _beginReturn() {
    const lg = this.leaf.leafGroup;
    this.settle = {
      t: 0,
      dur: 0.45,
      fromPos: this._houseWorldPos(new THREE.Vector3()),
      fromQuat: lg.quaternion.clone(),
      fromScale: lg.scale.x,
      toPos: this.home.pos.clone(),
      toQuat: this.home.quat.clone(),
      toScale: this.home.scale,
      mode: 'back',
    };
    this.state = 'return';
    this.ss.setGapOpen(false, this.e.theaterWave);
    this.e.cb.onAudio?.('moonRingBack');
  }

  /** 终局闭环要借这道月洞看回书房：把圆画重新嵌回樊楼的月洞里 */
  restoreForLoop() {
    const e = this.entry;
    const fan = this.ss.leaves.get('leaf-fanlou');
    if (e.group.parent !== fan.leafGroup) fan.leafGroup.add(e.group);
    e.group.position.copy(this.restLocal);
    e.group.rotation.set(0, 0, 0);
    e.group.scale.setScalar(1);
    e.group.visible = true;
    e.disc.visible = true;
    e.frame.visible = true;
    this.glowMat.opacity = 0;
    if (e.mat.uniforms.uClipOn) e.mat.uniforms.uClipOn.value = 0;
  }

  /**
   * @param {number} dt
   * @param {THREE.Camera} camera
   * @returns {string|null} 事件：'absorbed'（菜进画了）| 'inserted'（楼排进屏风了）
   */
  update(dt, camera) {
    if (this.state === 'off' || this.state === 'done') return null;
    this.t += dt;
    const e = this.entry;
    const el = this.e.elapsed;
    const leaf = this.leaf;
    let ev = null;
    // 画里那座楼顶上的金提手：楼露出来以后才亮出来（和屏风上的提手一模一样——一看就知道"能拎"）
    this.ss.pocketHandle = this.state !== 'idle' && this.state !== 'entering' && !(this.state === 'zoom' && this.t < 1.6);
    if (this.state === 'idle') {
      // 菜在三楼时，画心的金晕随菜靠近而亮
      const d = this.e.dish;
      let near = 0;
      if (d.leafId === 'leaf-fanlou') near = THREE.MathUtils.clamp(1 - (Math.hypot(d.x - e.spot.x, d.y - e.spot.y) - e.spot.r) / 6, 0, 1);
      this.glowMat.opacity = 0.12 + 0.1 * Math.sin(el * 2.4) + near * 0.4;
    } else if (this.state === 'entering') {
      // 热菜缩进画里：落到画中冰面那一点（画中的位置），然后真的搬进汴河
      const k = Math.min(1, this.t / 0.42);
      const to = this.arrivalVirtual(this._p);
      const dm = this.e.dishMesh;
      dm.position.lerpVectors(this.dishFrom, to, easeInOut(k));
      dm.position.z += Math.sin(k * Math.PI) * 0.6;
      const sNow = THREE.MathUtils.lerp(1, this._sigma() * this._S.setFromMatrixScale(e.disc.matrixWorld).x, easeInOut(k));
      dm.scale.setScalar(Math.max(0.05, sNow));
      this.glowMat.opacity = 0.6 * (1 - k) + 0.3;
      if (k >= 1) {
        this.state = 'zoom';
        this.t = 0;
        this.dishIn = true;
        e.liveTarget = 1;
        ev = 'absorbed';
      }
    } else if (this.state === 'zoom') {
      // 镜头推进月洞：画活了——雪在落，菜落在了画里的冰上；
      // 然后画里的镜头往后一退：桥在一座楼里，楼顶上有一枚金提手（框里还有框）
      const T_IN = 0.95;
      const T_WAIT = 0.6;
      const T_REVEAL = 1.7;
      const T_HOLD = 0.5;
      const T_OUT = 1.0;
      const tr = this.t - T_IN - T_WAIT;
      const rv = smoother(tr / T_REVEAL);
      // 取景：从桥心特写退到整座楼（按对数插值——"退一步"的感觉均匀）
      this.anchor.lerpVectors(MOON_ANCHOR, HOUSE_ANCHOR, rv);
      this.rho = MOON_RHO * Math.pow(HOUSE_RHO / MOON_RHO, rv);
      if (rv > 0.55 && !this.revealSaid) {
        this.revealSaid = true;
        this.e.cb.onAudio?.('moonRingCall');
        this.e._emitCommentary?.('moonHouseReveal', '');
      }
      let w;
      if (this.t < T_IN) w = smoother(this.t / T_IN);
      else if (tr < T_REVEAL + T_HOLD) w = 1;
      else w = 1 - smoother((tr - T_REVEAL - T_HOLD) / T_OUT);
      this.cam.w = w;
      const c = this.worldCenter(this._g);
      const fov = THREE.MathUtils.degToRad(camera.fov || 44);
      const Dc = (e.spot.r / Math.tan(fov / 2)) / 0.72;
      this.cam.pos.set(c.x, c.y, c.z + Dc);
      this.cam.look.copy(c);
      e.rippleBoost = Math.max(0, 1 - this.t / 1.2);
      this.glowMat.opacity = 0.25 + 0.15 * Math.sin(el * 3);
      if (tr >= T_REVEAL + T_HOLD + T_OUT) {
        this.cam.w = 0;
        this.state = 'inside';
        this.t = 0;
      }
    } else if (this.state === 'inside') {
      // 取景稳在"整座楼"（调试直跳过来时也会自己退到这儿）
      this.anchor.lerp(HOUSE_ANCHOR, Math.min(1, dt * 6));
      this.rho += (HOUSE_RHO - this.rho) * Math.min(1, dt * 6);
      // 画里那座楼的金提手一下一下地亮（和屏风上的提手同一种叫法），手放上去更亮
      const call = 0.5 + 0.5 * Math.sin(el * 3.4);
      leaf.handleCall = this.hover ? 1.6 : 0.5 + call * 0.9;
      this.glowMat.opacity = (this.hover ? 0.5 : 0.16) + call * 0.16;
    } else if (this.state === 'drag') {
      this._updateDrag(dt);
    } else if (this.state === 'settle' || this.state === 'return') {
      const S = this.settle;
      S.t += dt;
      const k = smoother(S.t / S.dur);
      this._pos.lerpVectors(S.fromPos, S.toPos, k);
      // 落位那一下：往前一探再嵌回去（像屏风扇板"啪"地嵌进槽里）
      if (S.mode === 'in') this._pos.z += Math.sin(k * Math.PI) * 1.6;
      this._quat.slerpQuaternions(S.fromQuat, S.toQuat, k);
      this._setHouse(this._pos, this._quat, THREE.MathUtils.lerp(S.fromScale, S.toScale, k));
      this.slotMat.opacity = this.state === 'settle' ? 0.5 * (1 - k) + 0.15 : 0.3 * (1 - k);
      if (S.t >= S.dur) {
        if (this.state === 'settle') {
          this._releaseHouse();
          this.state = 'done';
          this.inserted = true;
          this.portals.setOverride(null, null);
          e.reveal = 0;
          e.shown = false;
          e.group.visible = false;
          this.slotFrame.visible = false;
          this.glowMat.opacity = 0;
          this.ss.pocketHandle = false;
          leaf.handleCall = 0;
          if (this.e.lightPool) this.e.lightPool.focusPoints = [];
          ev = 'inserted';
        } else {
          // 没放进缝里：楼缩回画里去（画面重新接上传送门）
          this._releaseHouse();
          this.ss.syncLayoutTargets(this.e.theaterWave, true);
          e.disc.visible = true;
          this.state = 'inside';
          this.t = 0;
          this.slotFrame.visible = false;
        }
      }
    }
    // 让开的那道缝：一圈虚金框
    if (this.state === 'drag' || this.state === 'settle' || this.state === 'return') {
      const G = this.ss.gapWorldMatrix(this._M);
      this.slotFrame.visible = true;
      this.slotFrame.position.setFromMatrixPosition(G);
      this.slotFrame.position.z = 2.4;
      if (this.state === 'drag') {
        const near = THREE.MathUtils.clamp(1 - this.drag.handle.distanceTo(this._gapAnchor(this._g)) / 22, 0, 1);
        this.slotMat.opacity = 0.18 + near * 0.4 + 0.08 * Math.sin(el * 5);
      }
    }
    if (this.state !== 'done' && this.state !== 'off') this._syncPortal();
    return ev;
  }

  _updateDrag(dt) {
    const D = this.drag;
    const e = this.entry;
    // 先从洞口里探出来（往前挪到拖拽平面），再跟着手走
    D.lift = Math.min(1, D.lift + dt / 0.4);
    const z = this._dragZ();
    D.target.z = z;
    // 金提手跟手：几乎没有拖拽滞后（30ms 平滑吃掉鼠标采样的抖）；"分量"交给下面挂着的楼去荡
    const g = 1 - Math.exp(-dt / 0.03);
    const nx = D.handle.x + (D.target.x - D.handle.x) * g;
    const ny = D.handle.y + (D.target.y - D.handle.y) * g;
    const nz = D.handle.z + (z - D.handle.z) * (1 - Math.exp(-dt / 0.06));
    const pvx = D.vel.x;
    const kv = 1 - Math.exp(-dt / 0.05);
    if (dt > 0) {
      D.vel.x += ((nx - D.handle.x) / dt - D.vel.x) * kv;
      D.vel.y += ((ny - D.handle.y) / dt - D.vel.y) * kv;
    }
    const ax = dt > 0 ? THREE.MathUtils.clamp((D.vel.x - pvx) / dt, -400, 400) : 0;
    D.handle.set(nx, ny, nz);
    // 楼越靠近让开的那道缝越大（刚出洞口那一下先长一截）
    const gap = this._gapAnchor(this._g);
    const prog = THREE.MathUtils.clamp(1 - D.handle.distanceTo(gap) / D.startDist, 0, 1);
    const sLift = this.home.scale * (1 + 1.8 * smoother(D.lift));
    const want = THREE.MathUtils.lerp(sLift, 0.86, easeInOut(prog));
    D.scale += (want - D.scale) * Math.min(1, dt * 8);
    // 挂在提手下荡（单摆）；横着拽时楼身微微侧过来
    const L = Math.max(0.6, HANDLE_LOCAL.y * D.scale);
    const acc = -(9.8 / L) * Math.sin(D.swing) - (ax / L) * 0.05 - D.swingVel * 3.0;
    D.swingVel += acc * dt;
    D.swing = THREE.MathUtils.clamp(D.swing + D.swingVel * dt, -0.45, 0.45);
    D.turn += (THREE.MathUtils.clamp(-D.vel.x * 0.012, -0.35, 0.35) - D.turn) * Math.min(1, dt * 6);
    this._quat.setFromEuler(this._eul.set(0, D.turn, D.swing));
    const off = this._p.copy(HANDLE_LOCAL).multiplyScalar(D.scale).applyQuaternion(this._quat);
    this._pos.copy(D.handle).sub(off);
    this._setHouse(this._pos, this._quat, D.scale);
    // 楼一出洞口，月洞里只剩一片空白（画里的东西被拿走了）
    if (D.lift > 0.55 && !e.disc.visible) e.disc.visible = true;
    // 冬天的楼：雪从楼顶簌簌往下掉
    if (Math.random() < 0.4) {
      const w = D.scale * 24;
      this.e._spawnDrift?.(D.handle.x + (Math.random() - 0.5) * w, D.handle.y - D.scale * (2 + Math.random() * 4), D.handle.z + 0.5, 0xffffff, (Math.random() - 0.5) * 0.6, -1.0 - Math.random(), 1.3, 0.14 + D.scale * 0.35);
    }
    this.glowMat.opacity = 0.3;
  }
}
