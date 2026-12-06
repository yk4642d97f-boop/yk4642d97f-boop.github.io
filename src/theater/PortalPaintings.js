import * as THREE from 'three';
import { KP, PAT, Sculptor, kitMaterial } from '../art/ClayKit.js';

/**
 * 画中画 · 入画（这一版玩法的核心）
 *
 * 每扇戏屏墙上挂一柄团扇画。扇面不是贴图，而是一扇"活窗"：
 * 里面实时显示屏风队列里"右边那一折戏"（末一折回到第一折），是一个缩小了 K 倍、仍在动的另一个世界。
 *  - 用真正的传送门渲染：虚拟相机 = 把主相机按"扇面 → 邻屏落点"的相似变换搬过去，再用斜近裁剪面贴着画框平面裁掉前景，
 *    所以从任何角度看扇面，里面的透视和视差都是对的——它真的是一扇窗。
 *  - 扇面里的那折戏自己也挂着团扇：嵌套的扇面取上一帧的画面平铺，于是画中有画、画中又有画。
 *  - 屏风一换序，扇面里画的就换成新的邻居：排画即是解谜。
 *  - 热菜扔进扇面 → 镜头一路钻进画里，穿过画面那一瞬间无缝换到那一折的真实世界（K 倍相似变换），墨线随之"画活"。
 */

export const PORTAL_K = 7.0; // 画中一寸 = 画外七寸
const ANCHOR_Z = 3.6; // 目标屏风前方的"画框平面"（屏风局部 z）：近裁剪面贴在这里，前景一概不入画
const RT_SIZE = 1024;

/** 团扇挂在各折里的位置（屏风局部）与半径 */
export const PORTAL_SPOTS = {
  // 樊楼的这一柄不再是团扇：它就是三楼那道月洞（圆洞半径 1.3），画嵌在洞里
  'leaf-fanlou': { x: 2.2, y: 18.0, z: -1.24, r: 1.27, moon: true },
  'leaf-bianhe': { x: 8.6, y: 10.2, z: -1.55, r: 1.55 },
  'leaf-jiguan': { x: -7.9, y: 13.6, z: -1.75, r: 1.6 },
  'leaf-dengshi': { x: -8.6, y: 19.2, z: -1.25, r: 1.45 },
};

/** 扇面中心对应到目标那一折的哪一点（屏风局部）：入画的落点 */
export const PORTAL_ANCHORS = {
  'leaf-fanlou': { x: 3.2, y: 16.4 },
  'leaf-bianhe': { x: 0.0, y: 11.4 },
  'leaf-jiguan': { x: -1.0, y: 9.8 },
  'leaf-dengshi': { x: -1.2, y: 10.4 },
};

const VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec2 vLocal;
  void main() {
    vUv = uv;
    vLocal = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAG = /* glsl */ `
  uniform sampler2D tPortal;
  uniform vec4 uRect;
  uniform vec2 uVp;
  uniform float uPortalPass;
  uniform float uLive;
  uniform float uFrost;
  uniform float uTime;
  uniform float uRipple;
  uniform float uReveal;
  uniform float uHasImage;
  uniform vec4 uClipRect;
  uniform float uClipOn;
  varying vec2 vUv;
  varying vec2 vLocal;
  float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  float noise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  void main() {
    // 圆画撑开成方屏那一下：只留屏风那一扇的方框之内（天圆地方）
    if (uClipOn > 0.5 && (vLocal.x < uClipRect.x || vLocal.y < uClipRect.y || vLocal.x > uClipRect.z || vLocal.y > uClipRect.w)) discard;
    vec2 c = vUv - 0.5;
    float r = length(c) * 2.0;
    vec2 dir = c / max(length(c), 1e-4);
    // 菜靠近 / 入画时扇面荡起涟漪
    float rip = uRipple * sin(r * 24.0 - uTime * 13.0) * (1.0 - r) * 0.03;
    vec2 suv = uPortalPass > 0.5 ? vUv : (gl_FragCoord.xy - uRect.xy) / max(uRect.zw, vec2(1.0));
    suv += dir * rip;
    vec3 col = texture2D(tPortal, clamp(suv, 0.002, 0.998) * uVp).rgb;
    col = min(max(col, vec3(0.0)), vec3(64.0));
    // 绢本：略降饱和、泛暖、四周洇一圈淡墨；越"入画"越还原成真实的颜色
    float paint = 1.0 - uLive;
    float lum = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(col, mix(vec3(lum), col, 0.8) * vec3(1.04, 0.98, 0.86), paint * 0.75);
    float edge = smoothstep(0.62, 1.0, r);
    col = mix(col, col * vec3(0.6, 0.55, 0.5) + vec3(0.04, 0.035, 0.03), edge * 0.5 * paint);
    col *= 1.0 + (noise(vUv * 160.0) - 0.5) * 0.08 * paint;
    // 目标那一折还睡着：扇面结霜
    vec3 frost = vec3(0.84, 0.91, 0.98) * (0.9 + 0.1 * noise(vUv * 36.0 + 3.0));
    col = mix(col, frost, uFrost * 0.88);
    // 还没有画面 / 刚亮起：从扇心晕开
    col = mix(vec3(0.95, 0.9, 0.78), col, uHasImage);
    float bloom = smoothstep(uReveal * 1.25 - 0.2, uReveal * 1.25, r + (noise(vUv * 9.0) - 0.5) * 0.18);
    col = mix(col, vec3(0.96, 0.92, 0.8), bloom);
    gl_FragColor = vec4(col, 1.0);
  }
`;

function buildFanFrame(r, moon = false) {
  const S = new Sculptor();
  if (moon) {
    // 月洞里只衬一道细金口（洞口本身的朱圈是樊楼墙上的）
    S.torus(r + 0.02, 0.04, { color: KP.gold, metal: 0.5, rough: 0.3, tseg: 64, rseg: 6 }, [0, 0, 0.03]);
    return S.build(kitMaterial(), { name: 'portal-moon-rim', cast: false });
  }
  // 朱漆扇框 + 金线 + 扇柄 + 流苏（团扇）
  S.torus(r + 0.12, 0.13, { color: KP.coralDeep, rough: 0.4, tseg: 64, rseg: 10 });
  S.torus(r + 0.29, 0.045, { color: KP.gold, metal: 0.5, rough: 0.3, tseg: 64, rseg: 6 });
  S.torus(r - 0.02, 0.035, { color: KP.gold, metal: 0.5, rough: 0.3, tseg: 64, rseg: 6 }, [0, 0, 0.04]);
  S.cyl(0.075, 0.09, 1.5, { color: KP.woodDark, color2: KP.gold, pat: PAT.BANDS_V, patScale: 5, seg: 10 }, [0, -r - 0.95, 0.02]);
  S.sphere(0.13, { color: KP.gold, metal: 0.5, ws: 10, hs: 8 }, [0, -r - 1.75, 0.02]);
  S.cone(0.14, 0.62, { color: KP.coral, color2: KP.gold, pat: PAT.STRIPE_V, patScale: 6, seg: 10, sway: 0.6 }, [0, -r - 2.12, 0.02], [Math.PI, 0, 0]);
  // 扇面四角的小云头
  for (const a of [0.78, 2.36, 3.93, 5.5]) {
    S.sphere(0.12, { color: KP.gold, metal: 0.4, ws: 8, hs: 6 }, [Math.cos(a) * (r + 0.12), Math.sin(a) * (r + 0.12), 0.1]);
  }
  return S.build(kitMaterial(), { name: 'portal-fan-frame', cast: false });
}

export class PortalPaintings {
  constructor(screenSystem) {
    this.ss = screenSystem;
    this.entries = new Map();
    this.portalPass = { value: 0 };
    this.time = { value: 0 };
    this.enabled = false;
    this._size = new THREE.Vector2();
    this._m = new THREE.Matrix4();
    this._m2 = new THREE.Matrix4();
    this._s = new THREE.Vector3();
    this._v = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._plane = new THREE.Plane();
    this._clip = new THREE.Vector4();
    this._qv = new THREE.Vector4();
    this._corner = new THREE.Vector3();
    let parity = 0;
    for (const [leafId, spot] of Object.entries(PORTAL_SPOTS)) {
      const leaf = screenSystem.leaves.get(leafId);
      if (!leaf) continue;
      const group = new THREE.Group();
      group.name = `portal-${leafId}`;
      group.position.set(spot.x, spot.y, spot.z);
      group.visible = false;
      const frame = buildFanFrame(spot.r, Boolean(spot.moon));
      group.add(frame);
      // 扇框外一圈会呼吸的金晕：醒着的扇面在剧场远景里也找得到
      const haloMat = new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      const halo = new THREE.Mesh(new THREE.RingGeometry(spot.r + 0.3, spot.r + 0.95, 64), haloMat);
      halo.position.z = -0.03;
      halo.userData.inkFx = true;
      group.add(halo);
      const rts = [0, 1].map(
        () =>
          new THREE.WebGLRenderTarget(RT_SIZE, RT_SIZE, {
            type: THREE.HalfFloatType,
            minFilter: THREE.LinearFilter,
            magFilter: THREE.LinearFilter,
            depthBuffer: true,
          })
      );
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          tPortal: { value: rts[0].texture },
          uRect: { value: new THREE.Vector4(0, 0, 1, 1) },
          uVp: { value: new THREE.Vector2(1, 1) },
          uPortalPass: this.portalPass,
          uLive: { value: 0 },
          uFrost: { value: 1 },
          uTime: this.time,
          uRipple: { value: 0 },
          uReveal: { value: 0 },
          uHasImage: { value: 0 },
          uClipRect: { value: new THREE.Vector4(-1e4, -1e4, 1e4, 1e4) },
          uClipOn: { value: 0 },
        },
        vertexShader: VERT,
        fragmentShader: FRAG,
      });
      mat.name = 'portal-silk';
      const disc = new THREE.Mesh(new THREE.CircleGeometry(spot.r, 72), mat);
      disc.name = `portal-silk-${leafId}`;
      disc.position.z = 0.02;
      disc.userData.inkKeep = true;
      group.add(disc);
      leaf.leafGroup.add(group);
      const cam = new THREE.PerspectiveCamera();
      this.entries.set(leafId, {
        leafId,
        spot,
        group,
        disc,
        mat,
        rts,
        cur: 0,
        cam,
        destId: null,
        awake: false,
        shown: false,
        reveal: 0,
        live: 0,
        liveTarget: 0,
        rippleBoost: 0,
        frame,
        ripple: 0,
        frost: 1,
        onScreen: false,
        hasImage: false,
        diving: false,
        parity: parity++ % 2,
        rect: new THREE.Vector4(),
        halo,
        haloMat,
      });
    }
  }

  /**
   * 终局闭环：让某柄团扇不再通往邻屏，而是通往任意一处世界（例如老秀才的书房）。
   * @param {string|null} leafId
   * @param {{matrix: THREE.Matrix4, planePoint: THREE.Vector3, planeNormal: THREE.Vector3, scale: number}|null} ov
   *   matrix：外（扇面所在世界）→ 内（画中世界）的相似变换；plane*：画中世界里的近裁剪面（法线指向可见一侧）
   */
  setOverride(leafId, ov) {
    this.override = leafId && ov ? { leafId, ...ov } : null;
    if (this.override) {
      const e = this.entries.get(leafId);
      if (e) {
        // 这一帧就得画出来（本帧的 update 已经跑过了）：否则第一帧扇面是一片纸色——"闪"一下白
        e.reveal = 1;
        e.frost = 0;
        e.destId = '__override__';
        e.shown = true;
        e.awake = true;
        e.group.visible = true;
        e.hasImage = false;
        const u = e.mat.uniforms;
        u.uFrost.value = 0;
        u.uReveal.value = 1;
        this.enabled = true;
      }
    }
  }

  /** 每帧更新覆盖变换（不重置显隐 / 画面状态）：月洞里那幅画边拖边放大时用 */
  updateOverride(leafId, ov) {
    if (!this.override || this.override.leafId !== leafId) {
      this.setOverride(leafId, ov);
      return;
    }
    this.override.matrix = ov.matrix;
    this.override.planePoint = ov.planePoint;
    this.override.planeNormal = ov.planeNormal;
    this.override.scale = ov.scale;
  }

  /** 屏风队列里"右边那一折"（只在已解锁的屏风里循环） */
  destinationOf(leafId, theaterWave) {
    const ss = this.ss;
    const unlocked = [];
    for (let s = 0; s < 4; s++) if (ss.isSlotUnlocked(s, theaterWave)) unlocked.push(s);
    if (unlocked.length < 2) return null;
    const slot = ss.getSlotIndex(leafId);
    const k = unlocked.indexOf(slot);
    if (k < 0) return null;
    return ss.slots[unlocked[(k + 1) % unlocked.length]];
  }

  get(leafId) {
    return this.entries.get(leafId);
  }

  /** 扇面 → 邻屏落点 的相似变换（世界坐标）：T = W_B · Trans(anchor) · Scale(K) · Trans(-spot) · W_A⁻¹ */
  transformOf(e, out = new THREE.Matrix4()) {
    if (this.override && this.override.leafId === e.leafId) return out.copy(this.override.matrix);
    const A = this.ss.leaves.get(e.leafId).leafGroup;
    const B = this.ss.leaves.get(e.destId).leafGroup;
    A.updateWorldMatrix(true, false);
    B.updateWorldMatrix(true, false);
    const an = PORTAL_ANCHORS[e.destId];
    out.makeTranslation(-e.spot.x, -e.spot.y, -(e.spot.z + 0.02));
    this._m2.makeScale(PORTAL_K, PORTAL_K, PORTAL_K);
    out.premultiply(this._m2);
    this._m2.makeTranslation(an.x, an.y, ANCHOR_Z);
    out.premultiply(this._m2);
    out.premultiply(B.matrixWorld);
    this._m2.copy(A.matrixWorld).invert();
    out.multiply(this._m2);
    return out;
  }

  /** 扇面圆心 / 法线（世界） */
  worldCenter(e, out = new THREE.Vector3()) {
    e.disc.updateWorldMatrix(true, false);
    return out.setFromMatrixPosition(e.disc.matrixWorld);
  }

  worldNormal(e, out = new THREE.Vector3()) {
    e.disc.getWorldQuaternion(this._q);
    return out.set(0, 0, 1).applyQuaternion(this._q).normalize();
  }

  /** 热菜入画后在目标那一折的落点（屏风局部） */
  arrivalFor(e, dishX, dishY) {
    const an = PORTAL_ANCHORS[e.destId];
    const k = PORTAL_K * 0.55;
    return {
      leafId: e.destId,
      x: THREE.MathUtils.clamp(an.x + (dishX - e.spot.x) * k, -9.5, 9.5),
      y: THREE.MathUtils.clamp(an.y + (dishY - e.spot.y) * k, 3.0, 18.5),
    };
  }

  /**
   * 每帧（逻辑）更新：决定谁挂出来、通往哪一折、醒没醒，以及亮起 / 涟漪 / 入画的淡入淡出。
   * @param {object} ctx { theaterWave, inTheater, isAwake(leafId), dishLeafId, dishX, dishY }
   */
  update(dt, ctx) {
    this.time.value += dt;
    const ov = this.override;
    this.enabled = (ctx.inTheater && ctx.theaterWave >= 1) || Boolean(ov);
    for (const e of this.entries.values()) {
      if (ov && ov.leafId === e.leafId) {
        e.destId = '__override__';
        e.shown = true;
        e.awake = true;
      } else {
        const unlocked = !ov && this.enabled && this.ss.isLeafUnlocked(e.leafId, ctx.theaterWave);
        e.destId = unlocked ? this.destinationOf(e.leafId, ctx.theaterWave) : null;
        e.shown = unlocked && Boolean(e.destId);
        e.awake = e.shown && ctx.isAwake(e.leafId) && ctx.isAwake(e.destId);
      }
      e.group.visible = e.shown || e.reveal > 0.01;
      e.reveal += ((e.shown ? 1 : 0) - e.reveal) * Math.min(1, dt * (e.shown ? 1.1 : 4));
      e.frost += ((e.awake ? 0 : 1) - e.frost) * Math.min(1, dt * 3);
      // 菜在同一折、离扇面近：扇面先荡一荡，邀它进来
      let near = 0;
      if (e.awake && ctx.dishLeafId === e.leafId) {
        const d = Math.hypot(ctx.dishX - e.spot.x, ctx.dishY - e.spot.y);
        near = THREE.MathUtils.clamp(1 - (d - e.spot.r) / 4, 0, 1) * 0.6;
      }
      const wantRipple = e.diving ? 1 : Math.max(near, e.rippleBoost || 0);
      e.ripple += (wantRipple - e.ripple) * Math.min(1, dt * 5);
      if (!e.diving) e.live += ((e.liveTarget || 0) - e.live) * Math.min(1, dt * 2.2);
      const breath = 0.5 + 0.5 * Math.sin(this.time.value * 2.6 + e.parity * 1.7);
      const haloWant = e.awake ? 0.1 + 0.12 * breath + near * 0.35 + (e.diving ? 0.4 : 0) : 0;
      e.haloMat.opacity += (haloWant * e.reveal - e.haloMat.opacity) * Math.min(1, dt * 4);
      e.halo.scale.setScalar(1 + 0.04 * breath + near * 0.08);
      const u = e.mat.uniforms;
      u.uFrost.value = e.frost;
      u.uRipple.value = e.ripple;
      u.uReveal.value = e.reveal;
      u.uLive.value = e.live;
      u.uHasImage.value = e.hasImage ? 1 : 0;
    }
  }

  /** 每帧渲染前调用：把每柄可见团扇里的那一折画进它自己的渲染目标 */
  render(renderer, scene, mainCam) {
    if (!this.enabled) return;
    renderer.getDrawingBufferSize(this._size);
    const W = this._size.x;
    const H = this._size.y;
    mainCam.updateMatrixWorld();
    const todo = [];
    for (const e of this.entries.values()) {
      e.onScreen = false;
      if (!e.group.visible || !e.awake || !e.destId) continue;
      // 扇面外接正方形投到屏幕上的像素框
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      let behind = false;
      e.disc.updateWorldMatrix(true, false);
      for (const [cx, cy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        this._corner.set(cx * e.spot.r, cy * e.spot.r, 0).applyMatrix4(e.disc.matrixWorld);
        this._corner.applyMatrix4(mainCam.matrixWorldInverse);
        if (this._corner.z > -mainCam.near) {
          behind = true;
          break;
        }
        this._corner.applyMatrix4(mainCam.projectionMatrix);
        const px = (this._corner.x * 0.5 + 0.5) * W;
        const py = (1 - (this._corner.y * 0.5 + 0.5)) * H;
        x0 = Math.min(x0, px);
        y0 = Math.min(y0, py);
        x1 = Math.max(x1, px);
        y1 = Math.max(y1, py);
      }
      if (behind) continue;
      x0 = Math.max(0, Math.floor(x0) - 2);
      y0 = Math.max(0, Math.floor(y0) - 2);
      x1 = Math.min(W, Math.ceil(x1) + 2);
      y1 = Math.min(H, Math.ceil(y1) + 2);
      const bw = x1 - x0;
      const bh = y1 - y0;
      if (bw < 6 || bh < 6) continue;
      e.onScreen = true;
      e.rect.set(x0, y0, bw, bh);
      todo.push(e);
    }
    if (todo.length === 0) return;

    const prevTarget = renderer.getRenderTarget();
    const prevAutoShadow = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    const fog = scene.fog;
    const fogD = fog && fog.density !== undefined ? fog.density : null;
    this.portalPass.value = 1;
    try {
      for (const e of todo) {
        const [x0, y0, bw, bh] = [e.rect.x, e.rect.y, e.rect.z, e.rect.w];
        const T = this.transformOf(e, this._m);
        // 虚拟相机：主相机按相似变换搬到那一折前面（只取旋转与平移；尺度体现在远近裁剪面上）
        const cam = e.cam;
        cam.copy(mainCam, false);
        this._m2.multiplyMatrices(T, mainCam.matrixWorld);
        this._m2.decompose(cam.position, cam.quaternion, this._s);
        const kk = this.override && this.override.leafId === e.leafId ? this.override.scale : PORTAL_K;
        cam.near = mainCam.near * kk;
        cam.far = mainCam.far * kk * 1.4;
        cam.setViewOffset(W, H, x0, y0, bw, bh);
        cam.updateMatrixWorld(true);
        this._applyObliqueNear(e, cam);
        const sc = Math.min(1, RT_SIZE / Math.max(bw, bh));
        const vw = Math.max(2, Math.round(bw * sc));
        const vh = Math.max(2, Math.round(bh * sc));
        const next = e.rts[1 - e.cur];
        next.viewport.set(0, 0, vw, vh);
        next.scissor.set(0, 0, vw, vh);
        next.scissorTest = true;
        renderer.setRenderTarget(next);
        if (fogD !== null) fog.density = fogD / kk;
        renderer.render(scene, cam);
        e.cur = 1 - e.cur;
        const u = e.mat.uniforms;
        u.tPortal.value = next.texture;
        u.uRect.value.set(x0, H - (y0 + bh), bw, bh);
        u.uVp.value.set(vw / RT_SIZE, vh / RT_SIZE);
        if (!e.hasImage) {
          e.hasImage = true;
          u.uHasImage.value = 1;
        }
      }
    } finally {
      this.portalPass.value = 0;
      if (fogD !== null) fog.density = fogD;
      renderer.shadowMap.autoUpdate = prevAutoShadow;
      renderer.setRenderTarget(prevTarget);
    }
  }

  /** 斜近裁剪面：把近裁剪面换成目标那一折的"画框平面"，画框前的东西一概不入画 */
  _applyObliqueNear(e, cam) {
    if (this.override && this.override.leafId === e.leafId) {
      this._plane.setFromNormalAndCoplanarPoint(this.override.planeNormal, this.override.planePoint);
    } else {
      const B = this.ss.leaves.get(e.destId).leafGroup;
      const an = PORTAL_ANCHORS[e.destId];
      const p = this._v.set(an.x, an.y, ANCHOR_Z).applyMatrix4(B.matrixWorld);
      B.getWorldQuaternion(this._q);
      const n = this._corner.set(0, 0, -1).applyQuaternion(this._q).normalize(); // 可见一侧：往屏风里
      this._plane.setFromNormalAndCoplanarPoint(n, p);
    }
    this._plane.applyMatrix4(cam.matrixWorldInverse);
    const clip = this._clip.set(this._plane.normal.x, this._plane.normal.y, this._plane.normal.z, this._plane.constant);
    const pm = cam.projectionMatrix;
    const q = this._qv;
    q.x = (Math.sign(clip.x) + pm.elements[8]) / pm.elements[0];
    q.y = (Math.sign(clip.y) + pm.elements[9]) / pm.elements[5];
    q.z = -1.0;
    q.w = (1.0 + pm.elements[10]) / pm.elements[14];
    clip.multiplyScalar(2.0 / clip.dot(q));
    pm.elements[2] = clip.x;
    pm.elements[6] = clip.y;
    pm.elements[10] = clip.z + 1.0;
    pm.elements[14] = clip.w;
    cam.projectionMatrixInverse.copy(pm).invert();
  }

  /** 把一个世界姿态（相机）按某柄团扇的传送变换搬过去（入画那一瞬） */
  teleportPose(e, position, quaternion) {
    const T = this.transformOf(e, this._m);
    this._m2.compose(position, quaternion, this._s.set(1, 1, 1));
    this._m2.premultiply(T);
    this._m2.decompose(position, quaternion, this._s);
  }

  reset() {
    for (const e of this.entries.values()) {
      e.reveal = 0;
      e.live = 0;
      e.liveTarget = 0;
      e.rippleBoost = 0;
      e.ripple = 0;
      e.frost = 1;
      e.diving = false;
      e.hasImage = false;
      e.group.visible = false;
      e.mat.uniforms.uHasImage.value = 0;
    }
    this.enabled = false;
    this.override = null;
  }
}
