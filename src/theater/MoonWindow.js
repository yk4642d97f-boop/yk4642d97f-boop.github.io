import * as THREE from 'three';
import { BIANHE } from './ScreenWorldsBuilder.js';
import { POCKET_POS } from './FoldingScreenSystem.js';
import { MoonLandscape } from './MoonLandscape.js';

/**
 * 月洞里的那幅画 · 画中取楼（第一折到第二折）
 *
 * 揭幕时屏风只立三扇。樊楼三楼那道月洞里嵌着一幅圆画：一条冰封的河、一座虹桥——
 * 看上去只是一幅装饰（中国园林里叫"框景"：一道洞门把门外的景框成一幅画）。
 *
 * 《画中世界》最妙的那一手，是"框里还有框"：放大一幅画，里面有一扇窗 / 一页书，那扇窗本身又能整个拎出来，成了新的一格。
 * 这里把它拆开、再装回去：
 *   1) 把热菜扔进月洞里的画：镜头推进去——雪是会落的，菜落在了画里的冰上：画是活的。
 *   2) 画里的镜头往后一退：那座桥在一座楼里，楼立在一整幅雪景山水里；楼顶上有一枚和屏风一模一样的金提手——画里的楼，就是一扇屏风。
 *   3) 伸手进画，捏住楼，往外一拽：楼先从纸面上"揭"起来（画里它站过的地方露出一块楼形的白），
 *      镜头跟着一路往后退——楼越拽越大、世界越退越远，在画面上它几乎一样大（画变成了世界）；
 *      退到看得见整座戏台时，屏风让开一道缝，楼挂在手下荡，靠近那道缝就"咔"地吸进去——三扇成了四扇。
 *   4) 月洞里只剩那幅雪景和楼形的一块白（画里的东西被拿走了）；终局闭环时，镜头正是从这道月洞里退回戏台。
 *
 * 渲染：汴河那一扇真身收在台下很远处（镜头看不见），四周铺着那幅雪景（MoonLandscape）；月洞里那幅圆画是一扇"传送门"——
 *   虚拟相机 = 主相机按"收纳处 ← 画中位置"的相似变换搬过去，所以画里的世界分毫不差。
 *   伸手去拎的那一刻：把真身按同一个相似变换放到画里那座楼"看起来"在的位置，再以相机为中心整体缩一点、挪到纸面前面
 *   （以视点为中心的等比缩放，透视投影下画面一个像素都不变）——于是从"画"换成"真东西"的那一帧没有接缝，
 *   而纸面上照的已经是"楼不在了"的那幅雪景。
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
/** 月洞特写时，圆画的直径占屏幕高度的比例 */
const CLOSE_FRAC = 0.58;
/** 楼从画里出来、镜头一路退到全台的时长（秒） */
const PULL_TIME = 1.7;
/** 拽到全台时楼的大小（落进缝里再长到 1） */
const S_END = 0.9;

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
    this.loopMode = false;
    this.anchor = MOON_ANCHOR.clone();
    this.rho = MOON_RHO;
    this.cam = { w: 0, pos: new THREE.Vector3(), look: new THREE.Vector3() };
    this.camW = 0;
    this.pullT = 0;
    this.pullProgress = 0;
    this._V = new THREE.Matrix4();
    this._T = new THREE.Matrix4();
    this._M = new THREE.Matrix4();
    this._P = new THREE.Matrix4();
    this._S = new THREE.Vector3();
    this._p = new THREE.Vector3();
    this._g = new THREE.Vector3();
    this._q = new THREE.Vector3();
    this._pos = new THREE.Vector3();
    this._quat = new THREE.Quaternion();
    this._eul = new THREE.Euler();
    this._plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -DRAG_Z);
    this.drag = { handle: new THREE.Vector3(), vel: new THREE.Vector3(), target: new THREE.Vector3(), offset: new THREE.Vector3(), swing: 0, swingVel: 0, turn: 0, scale: 1, z0: 0 };
    this.home = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), scale: 1 };
    // 纸面前的那个等价姿态（存成"月洞局部"，樊楼挪了位置也能算回来）
    this.front = { local: new THREE.Matrix4(), scale: 1 };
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
    // 楼从纸面上揭起来时落在画上的一片影（揭起来的那一瞬看得出"它离开了纸"）
    this.liftShadowMat = new THREE.MeshBasicMaterial({ map: this._shadowTex(), color: 0x2a2018, transparent: true, opacity: 0, depthWrite: false });
    this.liftShadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.liftShadowMat);
    this.liftShadow.position.z = 0.035;
    this.liftShadow.renderOrder = 3;
    this.liftShadow.visible = false;
    this.entry.group.add(this.liftShadow);
    // 揭起来那一下的一道金白闪光（画里的楼变成真东西：从画里的天光换进屋里的灯光，这一闪把换光的那一帧盖过去）
    this.flashMat = new THREE.MeshBasicMaterial({ map: this.liftShadowMat.map, color: 0xfff1c8, transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
    this.flash = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.flashMat);
    this.flash.position.z = 0.6;
    this.flash.renderOrder = 6;
    this.flash.visible = false;
    this.flash.userData.inkFx = true;
    this.entry.group.add(this.flash);
    this.flashT = 0;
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
    // 画外之景：收纳处四周那幅雪景山水（贴图是一笔笔画出来的，开场后空闲时再画，不拖慢加载）
    this.scape = null;
    this._scapeTimer = setTimeout(() => this._ensureScape(), 1400);
  }

  _ensureScape() {
    if (this.scape) return this.scape;
    clearTimeout(this._scapeTimer);
    try {
      this.scape = new MoonLandscape(this.e.scene, POCKET_POS);
    } catch (err) {
      console.warn('[MoonLandscape]', err);
      this.scape = null;
    }
    return this.scape;
  }

  _shadowTex() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 8, 64, 64, 62);
    grd.addColorStop(0, 'rgba(255,255,255,0.9)');
    grd.addColorStop(0.55, 'rgba(255,255,255,0.45)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.needsUpdate = true;
    return t;
  }

  get leaf() {
    return this.ss.leaves.get(this.leafId);
  }

  /** 月洞特写时相机离画面的距离（圆画直径约占屏高的 CLOSE_FRAC） */
  closeDist(camera) {
    const fov = THREE.MathUtils.degToRad(camera?.fov || 44);
    return this.entry.spot.r / (Math.tan(fov / 2) * CLOSE_FRAC);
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
    this.camW = 0;
    this.pullT = 0;
    this.pullProgress = 0;
    this.settle = null;
    this.inserted = false;
    this.loopMode = false;
    this.dishIn = false;
    this.revealSaid = false;
    this.landDip = 0;
    this.anchor.copy(MOON_ANCHOR);
    this.rho = MOON_RHO;
    this.glowMat.opacity = 0;
    this.slotMat.opacity = 0;
    this.slotFrame.visible = false;
    this.liftShadow.visible = false;
    this.liftShadowMat.opacity = 0;
    this.flashT = 0;
    this.flash.visible = false;
    this.ss.pocketHandle = false;
    if (this.scape) {
      this.scape.root.visible = false;
      this.scape.setHole(false);
      this.scape.holeT = 0;
    }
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
    const sc = this._ensureScape();
    if (sc) sc.root.visible = true;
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

  /** 收纳处（汴河那一扇在台下的位置）的世界矩阵：传送门始终照着这里——楼在，照见楼；楼被拎走了，照见那片雪景和留白 */
  _pocketMatrix(out) {
    return out.makeTranslation(this.ss.assemblyOffsetX + POCKET_POS.x, POCKET_POS.y, POCKET_POS.z);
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

  /** 每帧：按画此刻的位置 / 取景，算出"画里 → 收纳处"的相似变换交给画中画 */
  _syncPortal() {
    if (this.loopMode) return;
    const P = this._pocketMatrix(this._P);
    this._buildV();
    this._T.copy(this._V).invert().premultiply(P);
    const g = this._S.setFromMatrixScale(this.entry.disc.matrixWorld).x;
    this._pp = this._pp || new THREE.Vector3();
    this._pn = this._pn || new THREE.Vector3();
    this._pp.copy(this.anchor).applyMatrix4(P);
    this._pn.set(0, 0, -1).transformDirection(P);
    const ov = { matrix: this._T, planePoint: this._pp, planeNormal: this._pn, scale: 1 / (this._sigma() * g) };
    if (this.portals.updateOverride) this.portals.updateOverride('leaf-fanlou', ov);
    else this.portals.setOverride('leaf-fanlou', ov);
    if (this.scape) this.scape.root.position.setFromMatrixPosition(P);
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
  // 画中取楼：捏住画里那座楼，把楼从月洞里拎出来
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

  /** 纸面前那个等价姿态（世界）：由"月洞局部"算回来 */
  _frontWorld(outPos, outQuat) {
    this.entry.disc.updateWorldMatrix(true, false);
    this._M.multiplyMatrices(this.entry.disc.matrixWorld, this.front.local);
    this._M.decompose(outPos, outQuat, this._S);
    return this._S.x;
  }

  beginDrag(raycaster) {
    if (!this.canGrab()) return false;
    const leaf = this.leaf;
    const cam = this.e.cameraRef;
    // 楼的深度范围（局部 z 的最深处）：揭起来时整座楼都得在纸面前
    if (this._houseZMin === undefined) {
      leaf.leafGroup.updateWorldMatrix(true, true);
      const box = new THREE.Box3().setFromObject(leaf.leafGroup);
      this._houseZMin = Number.isFinite(box.min.z) ? box.min.z - leaf.leafGroup.getWorldPosition(new THREE.Vector3()).z : -2.0;
    }
    // 画里那座楼此刻"看起来"在哪、多大：真身就放到那儿（同一个相似变换）
    this._buildV();
    this._V.decompose(this.home.pos, this.home.quat, this._S);
    this.home.scale = this._S.x;
    // 以视点为中心整体缩放 s：画面不变，楼的最深处刚好落到纸面前一点
    let s = 1;
    if (cam) {
      const C = cam.position;
      const fwd = this._q.set(0, 0, -1).applyQuaternion(cam.quaternion);
      const dDisc = this.worldCenter(this._g).sub(C).dot(fwd);
      const back = this.virtualOf(HOUSE_ANCHOR.x, HOUSE_ANCHOR.y, this._houseZMin - 0.2, this._p);
      const dBack = back.sub(C).dot(fwd);
      if (dBack > 0.01 && dDisc > 0.05) s = THREE.MathUtils.clamp((dDisc - 0.05) / dBack, 0.2, 1);
      this._pos.copy(this.home.pos).sub(C).multiplyScalar(s).add(C);
    } else {
      this._pos.copy(this.home.pos);
    }
    const fs = this.home.scale * s;
    this.front.scale = fs;
    this._M.compose(this._pos, this.home.quat, this._S.set(fs, fs, fs));
    this.entry.disc.updateWorldMatrix(true, false);
    this.front.local.copy(this.entry.disc.matrixWorld).invert().multiply(this._M);
    leaf.manual = true;
    this._setHouse(this._pos, this.home.quat, fs);
    // 纸面照常显示：照见的已是"楼不在了"的雪景，楼站过的地方露出一块白
    this.entry.disc.visible = true;
    this.entry.rippleBoost = 0.6;
    this.scape?.setHole(true);
    this.flashT = 0.34;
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
    D.offset0 = D.offset.clone();
    D.target.copy(h);
    D.swing = 0;
    D.swingVel = 0;
    D.turn = 0;
    D.scale = fs;
    this.grabPoint = hitP.clone();
    this.grabT = 0;
    this.pullArmed = false;
    this.pullT = 0;
    this.camW = 0;
    this.pullProgress = 0;
    this.state = 'drag';
    this.t = 0;
    this.e.cb.onAudio?.('moonRingLift');
    return true;
  }

  /** 拖拽平面：楼一边出来一边往前挪（先贴着纸面，镜头退开了再挪到台前的拖拽平面） */
  _dragZ() {
    return THREE.MathUtils.lerp(this.drag.z0, DRAG_Z, smoother(this.camW));
  }

  dragTo(raycaster) {
    if (this.state !== 'drag') return;
    const D = this.drag;
    const z = this._dragZ();
    this._plane.normal.set(0, 0, 1);
    this._plane.constant = -z;
    const p = raycaster.ray.intersectPlane(this._plane, this._p);
    if (!p) return;
    this._lastRayP = this._lastRayP || new THREE.Vector3();
    this._lastRayP.copy(p);
    // 捏住楼的那一点跟着楼一起长大：手捏在哪儿，楼的那一处就一直在手下
    const k = D.scale / Math.max(1e-4, this.front.scale);
    D.target.set(p.x + D.offset0.x * k, p.y + D.offset0.y * k, z);
  }

  endDrag() {
    if (this.state !== 'drag') return;
    // 拽出来了（镜头已经退到能看见整座戏台）：一松手楼就自己落进缝里；还没拽出来就缩回画里
    if (this.camW >= 0.72) this._beginSettle();
    else this._beginReturn();
  }

  /** 让开的那道缝里，楼落定以后金提手该在的位置（世界） */
  _gapAnchor(out) {
    const G = this.ss.gapWorldMatrix(this._M);
    return out.copy(HANDLE_LOCAL).applyMatrix4(G);
  }

  _beginSettle() {
    if (!this.ss.gapOpen) this.ss.setGapOpen(true, this.e.theaterWave);
    const G = this.ss.gapWorldMatrix(this._M);
    const to = new THREE.Vector3().setFromMatrixPosition(G);
    const lg = this.leaf.leafGroup;
    const from = this._houseWorldPos(new THREE.Vector3());
    // 一道弧线：先往上一提（离开手），再落进缝里
    const ctrl = from.clone().lerp(to, 0.5);
    ctrl.y = Math.max(from.y, to.y) + 4.5;
    ctrl.z = Math.max(from.z, to.z) + 2.0;
    this.settle = {
      t: 0,
      dur: 0.7,
      fromPos: from,
      ctrl,
      fromQuat: lg.quaternion.clone(),
      fromScale: lg.scale.x,
      toPos: to,
      toQuat: new THREE.Quaternion(),
      toScale: 1,
      fromW: this.camW,
      mode: 'in',
    };
    this.state = 'settle';
    this.e.cb.onAudio?.('moonRingSnap');
  }

  _beginReturn() {
    const lg = this.leaf.leafGroup;
    // 先把缝合上（这时镜头还在远处，看得见屏风合拢）；楼回到纸面前那个等价姿态，再接回画里
    if (this.ss.gapOpen) this.ss.setGapOpen(false, this.e.theaterWave);
    this.settle = {
      t: 0,
      dur: 0.6,
      fromPos: this._houseWorldPos(new THREE.Vector3()),
      fromQuat: lg.quaternion.clone(),
      fromScale: lg.scale.x,
      fromW: this.camW,
      mode: 'back',
    };
    this.state = 'return';
    this.e.cb.onAudio?.('moonRingBack');
  }

  /** 终局闭环要借这道月洞看回书房：把圆画重新嵌回樊楼的月洞里（传送门改照书房，雪景收起） */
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
    this.loopMode = true;
    if (this.scape) this.scape.root.visible = false;
    this.glowMat.opacity = 0;
    if (e.mat.uniforms.uClipOn) e.mat.uniforms.uClipOn.value = 0;
  }

  /**
   * @param {number} dt
   * @param {THREE.Camera} camera
   * @returns {string|null} 事件：'absorbed'（菜进画了）| 'inserted'（楼排进屏风了）
   */
  update(dt, camera) {
    if (this.state === 'off') return null;
    const e = this.entry;
    if (this.state === 'done') {
      if (this.e.inkWant !== 1 && !this.loopMode) this.e.inkWant = 1;
      // 楼已排进屏风：月洞里留着那幅雪景和楼形的一块白（仍是一扇窗，跟着镜头有视差）
      if (this.landDip > 0) {
        const lf = this.leaf;
        if (lf && !lf.manual) lf.curY = -this.landDip;
        this.landDip = 0;
      }
      if (!this.loopMode) {
        this._syncPortal();
        this.scape?.update(dt);
      }
      return null;
    }
    this.t += dt;
    const el = this.e.elapsed;
    const leaf = this.leaf;
    let ev = null;
    this.scape?.update(dt);
    if (this.flashT > 0) {
      this.flashT = Math.max(0, this.flashT - dt);
      const k = this.flashT / 0.34;
      this.flash.visible = k > 0.001;
      this.flashMat.opacity = 0.95 * Math.pow(k, 1.4);
      const s = e.spot.r * (2.3 + (1 - k) * 1.2);
      this.flash.scale.set(s, s, 1);
    } else if (this.flash.visible) this.flash.visible = false;
    // 墨线：凑近月洞看画时收淡（画中画没有墨线），楼拽出来变成真东西时一笔笔回来
    const st = this.state;
    this.e.inkWant = st === 'inside' || (st === 'zoom' && this.t > 0.5) ? 0.3 : st === 'drag' || st === 'return' ? 0.3 + 0.7 * smoother(this.camW / 0.8) : 1;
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
      // 然后画里的镜头往后一退：桥在一座楼里，楼立在一整幅雪景里，楼顶上有一枚金提手（框里还有框）
      const T_IN = 0.95;
      const T_WAIT = 0.6;
      const T_REVEAL = 1.9;
      const T_HOLD = 0.4;
      const T_OUT = 0.9;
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
      // 推镜的终点比"等人去拎"的特写再近一点：推进去 → 画里退一步 → 镜头轻轻松回半步（呼吸感，不来回拉）
      const c = this.worldCenter(this._g);
      const Dc = this.closeDist(camera) * 0.8;
      this.cam.pos.set(c.x, c.y - 0.12, c.z + Dc);
      this.cam.look.set(c.x, c.y - 0.08, c.z);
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
      // 手放上去：纸面轻轻一鼓（像要被拎起来）
      e.rippleBoost = this.hover ? 0.35 : 0;
    } else if (this.state === 'drag') {
      this._updateDrag(dt);
    } else if (this.state === 'settle') {
      const S = this.settle;
      S.t += dt;
      const k0 = Math.min(1, S.t / S.dur);
      // 先快后快：被缝"吸"进去（加速落位，最后一下最快——"咔"）
      const k = k0 * k0 * (3 - 2 * k0) * 0.35 + k0 * k0 * 0.65;
      const a = (1 - k) * (1 - k);
      const b = 2 * (1 - k) * k;
      const c2 = k * k;
      this._pos.set(
        a * S.fromPos.x + b * S.ctrl.x + c2 * S.toPos.x,
        a * S.fromPos.y + b * S.ctrl.y + c2 * S.toPos.y,
        a * S.fromPos.z + b * S.ctrl.z + c2 * S.toPos.z
      );
      this._quat.slerpQuaternions(S.fromQuat, S.toQuat, smoother(k0 * 1.15));
      this._setHouse(this._pos, this._quat, THREE.MathUtils.lerp(S.fromScale, S.toScale, smoother(k0)));
      this.camW = THREE.MathUtils.lerp(S.fromW, 1, smoother(k0));
      this.pullProgress = 1;
      this.slotMat.opacity = 0.55 * (1 - k0) + 0.12;
      if (S.t >= S.dur) {
        this._releaseHouse();
        this.state = 'done';
        this.inserted = true;
        this.camW = 1;
        // 月洞里留着那幅雪景与楼形的一块白；画重新"像一幅画"（绢色略回来一点）
        e.liveTarget = 0.3;
        e.rippleBoost = 0.8;
        this.slotFrame.visible = false;
        this.glowMat.opacity = 0;
        this.ss.pocketHandle = false;
        this.liftShadow.visible = false;
        leaf.handleCall = 0;
        // 落进槽里往下一顿再弹回（引擎插好那一扇之后的下一帧施加）
        this.landDip = 0.42;
        if (this.e.lightPool) this.e.lightPool.focusPoints = [];
        ev = 'inserted';
      }
    } else if (this.state === 'return') {
      const S = this.settle;
      S.t += dt;
      const k = smoother(S.t / S.dur);
      // 没拽出来：楼缩回纸面前那个等价姿态（镜头同时推回月洞），再接回画里
      const fs = this._frontWorld(this._g, this._quat);
      this._pos.lerpVectors(S.fromPos, this._g, k);
      this._quat.slerpQuaternions(S.fromQuat, this._quat.clone(), k);
      this._setHouse(this._pos, this._quat, THREE.MathUtils.lerp(S.fromScale, fs, k));
      this.camW = THREE.MathUtils.lerp(S.fromW, 0, k);
      this.pullProgress = this.camW;
      this.slotMat.opacity = 0.3 * (1 - k);
      if (S.t >= S.dur) {
        this._releaseHouse();
        this.ss.syncLayoutTargets(this.e.theaterWave, true);
        this.scape?.setHole(false);
        this.state = 'inside';
        this.t = 0;
        this.camW = 0;
        this.pullT = 0;
        this.pullProgress = 0;
        this.slotFrame.visible = false;
        this.liftShadow.visible = false;
      }
    }
    // 让开的那道缝：一圈虚金框（镜头退开、缝让出来以后才看得见）
    if ((this.state === 'drag' || this.state === 'settle' || this.state === 'return') && this.ss.gapOpen) {
      const G = this.ss.gapWorldMatrix(this._M);
      this.slotFrame.visible = true;
      this.slotFrame.position.setFromMatrixPosition(G);
      this.slotFrame.position.z = 2.4;
      if (this.state === 'drag') {
        const near = THREE.MathUtils.clamp(1 - this.drag.handle.distanceTo(this._gapAnchor(this._g)) / 22, 0, 1);
        this.slotMat.opacity = (0.18 + near * 0.45 + 0.08 * Math.sin(el * 5)) * smoother((this.camW - 0.3) / 0.4);
      }
    } else if (this.state === 'drag') {
      this.slotFrame.visible = false;
    }
    this._syncPortal();
    return ev;
  }

  _updateDrag(dt) {
    const D = this.drag;
    const e = this.entry;
    this.grabT += dt;
    // 手一拽开（或捏住不放 0.55 秒），楼就开始"出来"：镜头一路退到全台（一口气、不跟手），楼跟着长大
    if (!this.pullArmed) {
      const moved = this._lastRayP ? Math.hypot(this._lastRayP.x - this.grabPoint.x, this._lastRayP.y - this.grabPoint.y) : 0;
      if (moved > e.spot.r * 0.16 || this.grabT > 0.55) {
        this.pullArmed = true;
        this.e.cb.onAudio?.('housePullStart');
      }
    }
    if (this.pullArmed) this.pullT = Math.min(1, this.pullT + dt / PULL_TIME);
    this.camW = smoother(this.pullT);
    this.pullProgress = this.camW;
    // 镜头退开一段、看得见邻屏了，屏风才让出那道缝（近景里樊楼不挪窝）
    if (this.camW > 0.32 && !this.ss.gapOpen) this.ss.setGapOpen(true, this.e.theaterWave);
    const z = this._dragZ();
    D.target.z = z;
    // 楼的大小：随镜头一起按对数长大（屏幕上几乎一样大，四周的世界却退开了）；捏起来那一下先轻轻一鼓
    const pop = 1 + 0.07 * Math.sin(Math.min(1, this.grabT / 0.32) * Math.PI);
    const sWant = this.front.scale * Math.pow(S_END / this.front.scale, this.camW) * pop;
    D.scale += (sWant - D.scale) * Math.min(1, dt * 14);
    // 金提手跟手：几乎没有拖拽滞后（30ms 平滑吃掉鼠标采样的抖）；"分量"交给下面挂着的楼去荡
    const g = 1 - Math.exp(-dt / 0.03);
    const nx = D.handle.x + (D.target.x - D.handle.x) * g;
    const ny = D.handle.y + (D.target.y - D.handle.y) * g;
    const nz = D.handle.z + (z - D.handle.z) * (1 - Math.exp(-dt / 0.05));
    const pvx = D.vel.x;
    const kv = 1 - Math.exp(-dt / 0.05);
    if (dt > 0) {
      D.vel.x += ((nx - D.handle.x) / dt - D.vel.x) * kv;
      D.vel.y += ((ny - D.handle.y) / dt - D.vel.y) * kv;
    }
    const ax = dt > 0 ? THREE.MathUtils.clamp((D.vel.x - pvx) / dt, -400, 400) : 0;
    D.handle.set(nx, ny, nz);
    // 挂在提手下荡（单摆）；横着拽时楼身微微侧过来——刚揭起来时还贴着纸，不荡
    const swingOn = smoother((this.camW - 0.08) / 0.3);
    const L = Math.max(0.6, HANDLE_LOCAL.y * D.scale);
    const acc = -(9.8 / L) * Math.sin(D.swing) - (ax / L) * 0.05 * swingOn - D.swingVel * 3.0;
    D.swingVel += acc * dt;
    D.swing = THREE.MathUtils.clamp(D.swing + D.swingVel * dt, -0.45, 0.45) * (0.2 + 0.8 * swingOn);
    D.turn += (THREE.MathUtils.clamp(-D.vel.x * 0.012, -0.35, 0.35) * swingOn - D.turn) * Math.min(1, dt * 6);
    // 姿态：从"画里的朝向"（与纸面一致）过渡到正对台口
    this._quat.setFromEuler(this._eul.set(0, D.turn, D.swing));
    this._frontWorld(this._g, this._pq || (this._pq = new THREE.Quaternion()));
    this._quat.premultiply(this._pq.clone().slerp(new THREE.Quaternion(), smoother(this.camW * 1.4)));
    const off = this._p.copy(HANDLE_LOCAL).multiplyScalar(D.scale).applyQuaternion(this._quat);
    this._pos.copy(D.handle).sub(off);
    this._setHouse(this._pos, this._quat, D.scale);
    // 揭起来那一瞬：画上落一片影，随楼离开纸面淡去
    const lift = Math.min(1, this.grabT / 0.25);
    const away = smoother(this.camW / 0.35);
    const shadowA = 0.42 * lift * (1 - away);
    this.liftShadow.visible = shadowA > 0.01;
    if (this.liftShadow.visible) {
      const sp = e.spot;
      this.liftShadowMat.opacity = shadowA;
      // 影比楼略大、往右下偏一点（光从左上来）
      const sz = sp.r * 1.25 * (1 + this.camW * 0.6);
      this.liftShadow.scale.set(sz, sz * 1.08, 1);
      this.liftShadow.position.set(sp.r * 0.06 * (1 + lift), -sp.r * 0.08 * (1 + lift), 0.035);
    }
    // 拽出来、靠近那道缝：吸进去（不必非得松手——对准了就"咔"）
    if (this.camW > 0.9) {
      const gap = this._gapAnchor(this._g);
      if (D.handle.distanceTo(gap) < 7.5) this._beginSettle();
    }
    // 冬天的楼：雪从楼顶簌簌往下掉（楼出了画才掉）
    if (this.camW > 0.15 && Math.random() < 0.4) {
      const w = D.scale * 24;
      this.e._spawnDrift?.(D.handle.x + (Math.random() - 0.5) * w, D.handle.y - D.scale * (2 + Math.random() * 4), D.handle.z + 0.5, 0xffffff, (Math.random() - 0.5) * 0.6, -1.0 - Math.random(), 1.3, 0.14 + D.scale * 0.35);
    }
    this.glowMat.opacity = 0.3 * (1 - away);
  }
}
