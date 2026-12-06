import * as THREE from 'three';
import { SHADOW_LAMP, createPiyingCloudTexture } from './ShadowPlay.js';
import {
  createPiyingBridgeTexture,
  createPiyingFigureTexture,
  createPiyingArmTexture,
  createPiyingDragonTexture,
  bridgeDeckV,
} from './PiyingTextures.js';

/**
 * 影戏台 · 一盏灯、几件影人（取代旧的单朵影云）
 *
 * 规矩全部照真皮影来：
 *  - 灯是定的，影人在灯与"亮子"（这里就是四扇戏屏的画面）之间移动；影 = 灯心 + k·(影人 − 灯心)，k 由远近决定。
 *  - 贴影为实：影人贴近画面（k 小）时影子小、清、实——画里的东西分不出那是影还是墨，就能踩；
 *    离影为虚：影人往灯那边退（k 大）时影子大、虚、发颤——看得见、踩不住。
 *  - 一手主签（鼠标拖 / WASD 走位，滚轮 / Z X 进退）、一手手签（Q / E 抬臂、松手落槌）、抖签（右键 / J）、转身（F）。
 *  - 影子从画外来，不认画框：可以横跨两折，把站在上面的东西捎过接缝。
 *
 * 影人从哪来：每救活一折，那折里最要紧的一样东西就被"剪"下来，变成一件皮影挂到灯下——
 *   樊楼的祥云、汴河的虹桥、机关坊的报时木人、灯市的龙。下一折的谜，要用上一折剪下来的影人去解。
 */

export const LAMP_Y = SHADOW_LAMP.lampY;
export const LAMP_Z = SHADOW_LAMP.lampZ;
export const K_MIN = 1.22; // 贴着画面
export const K_SOLID = 2.55; // 超过这个远近，影子就虚了
export const K_MAX = 3.6;
const CLIP_X = 11.92;

/** 影人定义（尺寸为影人本身的大小；投到画上要乘 k） */
export const PUPPETS = {
  cloud: {
    id: 'cloud',
    name: '祥云',
    w: 3.6,
    h: 1.8,
    surface: 'flat',
    tex: () => createPiyingCloudTexture(),
  },
  bridge: {
    id: 'bridge',
    name: '虹桥',
    w: 7.0,
    h: 2.19,
    surface: 'arch',
    tex: () => createPiyingBridgeTexture(),
  },
  figure: {
    id: 'figure',
    name: '木人',
    w: 2.0,
    h: 4.0,
    surface: 'head',
    tex: () => createPiyingFigureTexture(),
    arm: {
      w: 0.8,
      h: 2.0,
      tex: () => createPiyingArmTexture(),
      // 肩头枢轴：身子归一化坐标 / 手臂归一化坐标
      bodyPivot: [0.086, 0.139],
      armPivot: [0.0, 0.431],
      mallet: [0.008, -0.388],
      malletR: 0.3,
    },
  },
  dragon: {
    id: 'dragon',
    name: '龙',
    w: 6.4,
    h: 2.4,
    surface: 'none',
    tex: () => createPiyingDragonTexture(),
  },
};

export const PUPPET_ORDER = ['cloud', 'bridge', 'figure', 'dragon'];

/**
 * 终局"四影亮相"：四件影人的彩影一齐落回各自出身的那一折（屏风局部坐标、影宽）。
 * 合卷那一帧会被拷进书房的屏风——书房里那四块"留白"，就是这四个影子的位置与轮廓，分毫不差。
 */
export const TABLEAU = [
  { id: 'cloud', leafId: 'leaf-fanlou', x: -6.6, y: 17.2, w: 6.6 },
  // 虹桥的影子正正压在汴河那座桥上：桥洞对桥洞（桥洞圆心 = 河面上的月心，半径 = 拱券中线）
  { id: 'bridge', leafId: 'leaf-bianhe', x: 0, y: 3.8 + 0.48 * ((3.525 / 0.289) * 2.19 / 7.0), w: 3.525 / 0.289 },
  { id: 'figure', leafId: 'leaf-jiguan', x: 5.0, y: 7.6, w: 3.4 },
  { id: 'dragon', leafId: 'leaf-dengshi', x: 2.4, y: 17.0, w: 10.4 },
];

function surfaceV(type, u) {
  if (type === 'flat') return Math.abs(u) <= 0.41 ? 0.27 : null;
  if (type === 'arch') return Math.abs(u) <= 0.49 ? bridgeDeckV(u) : null;
  if (type === 'head') return u >= -0.1 && u <= 0.2 ? 0.43 : null;
  return null;
}

function surfaceSlope(type, u) {
  if (type !== 'arch') return 0;
  const e = 0.004;
  return (bridgeDeckV(u + e) - bridgeDeckV(u - e)) / (2 * e);
}

function createShadowMaterial(tex) {
  return new THREE.ShaderMaterial({
    uniforms: {
      map: { value: tex },
      uInk: { value: new THREE.Color(0x141a3c) },
      uOpacity: { value: 0.0 },
      uBlur: { value: 0.002 },
      uTime: { value: 0 },
      uDye: { value: 0.82 },
      uGhost: { value: 0 },
      uGlow: { value: 0 },
      uFlash: { value: 0 },
      uPart: { value: new THREE.Matrix4() },
      uClip: { value: CLIP_X },
    },
    vertexShader: /* glsl */ `
      uniform mat4 uPart;
      varying vec2 vUv;
      varying vec2 vLocal;
      void main() {
        vUv = uv;
        vLocal = (uPart * vec4(position, 1.0)).xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      uniform vec3 uInk;
      uniform float uOpacity;
      uniform float uBlur;
      uniform float uTime;
      uniform float uDye;
      uniform float uGhost;
      uniform float uGlow;
      uniform float uFlash;
      uniform float uClip;
      varying vec2 vUv;
      varying vec2 vLocal;
      void main() {
        if (abs(vLocal.x) > uClip || vLocal.y < -0.6 || vLocal.y > 22.6) discard;
        // 半影：影人离灯越近（离画越远），灯焰的大小让边缘越虚
        vec4 c0 = texture2D(map, vUv);
        float a = c0.a * 0.36;
        a += texture2D(map, vUv + vec2(uBlur, 0.0)).a * 0.16;
        a += texture2D(map, vUv - vec2(uBlur, 0.0)).a * 0.16;
        a += texture2D(map, vUv + vec2(0.0, uBlur * 2.0)).a * 0.16;
        a += texture2D(map, vUv - vec2(0.0, uBlur * 2.0)).a * 0.16;
        float m = smoothstep(0.24, 0.7, a);
        if (m < 0.01) discard;
        // 皮子染色是半透的：投到画上的是"彩影"——浅色处透出染色，深色（墨线、黑皮）处是浓影
        //（亮度按显示空间算：贴图在着色器里已解码成线性，饱和的中间色线性亮度很低，会被当成墨）
        float lum = dot(sqrt(max(c0.rgb, vec3(0.0))), vec3(0.299, 0.587, 0.114));
        float trans = smoothstep(0.12, 0.7, lum) * uDye;
        float flick = 0.5 + 0.5 * sin(uTime * 7.3 + vUv.x * 5.0) * sin(uTime * 3.1);
        vec3 dye = c0.rgb * (0.86 + 0.08 * flick);
        vec3 col = mix(uInk, dye, trans);
        // "这片是你的"：只在影子的边上描一道细金（不往影心里加光——影子是挡了灯的地方，得是暗的）
        float rim = smoothstep(0.16, 0.42, a) * (1.0 - smoothstep(0.5, 0.92, a));
        col = mix(col, vec3(1.0, 0.86, 0.52), clamp(rim * uGlow * 2.2, 0.0, 0.9));
        // 对位锁定那一下：整片亮一下
        col += vec3(1.0, 0.82, 0.45) * uFlash * 0.45;
        // 离影为虚：整片发颤、变淡
        float ghost = 1.0 - uGhost * (0.55 + 0.2 * sin(uTime * 13.0 + vUv.y * 9.0));
        gl_FragColor = vec4(col, max(m, rim * uGlow) * uOpacity * ghost);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/** 影人本体（画外那一片皮子）的材质：染色皮面 + 灯从后面透过来的暖光 */
function createLeatherMaterial(tex) {
  return new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.32, side: THREE.DoubleSide, color: 0xfff1d8 });
}

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();

export class PuppetTheater {
  /**
   * @param {import('./FoldingScreenSystem.js').FoldingScreenSystem} screenSystem
   * @param {object} lamp  外部机关对象（GrandTheater 里的 rig-shadowlamp，含 mesh / wx）
   */
  constructor(screenSystem, lamp) {
    this.ss = screenSystem;
    this.lamp = lamp;
    this.owned = new Set();
    this.active = null;
    this.serial = 0;
    this.k = 1.6;
    this.washed = 0;
    this.beamTarget = new THREE.Vector3();
    this.strikeTargets = [];
    this.hits = [];
    this.ctl = { sx: 0, sy: 10, k: 1.6, flip: 1, armHeld: false, dragging: false, tsx: 0, tsy: 10 };
    this.state = { sx: 0, sy: 10, k: 1.6, vx: 0, vy: 0, arm: 0, armVel: 0, flick: 0, swap: 1, swapFrom: null, flipVis: 1 };
    this.acquireFx = null;
    this.lastSwingSpeed = 0;
    this.highlight = 0;
    this.hl = 0;
    this.flash = 0;
    this.snap = null;
    this.snapped = false;
    this.snapT = 0;
    this._wasDragging = false;
    this.zP = -0.22;
    this._L = new THREE.Vector3();
    this._C = new THREE.Vector3();
    this._out = new THREE.Vector3();

    // —— 每件影人：画外的皮子（挂在灯下）+ 每一折画面上的一份影子 ——
    this.rig = new THREE.Group();
    this.rig.name = 'puppet-rig';
    lamp.mesh.add(this.rig);
    this.rodMat = new THREE.MeshBasicMaterial({ color: 0x3a2a22 });
    this.entries = {};
    for (const id of PUPPET_ORDER) {
      const def = PUPPETS[id];
      const tex = def.tex();
      const body = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), createLeatherMaterial(tex));
      body.scale.set(def.w, def.h, 1);
      body.userData.inkFx = true;
      const g = new THREE.Group();
      g.add(body);
      let arm = null;
      let armPivot = null;
      if (def.arm) {
        armPivot = new THREE.Group();
        armPivot.position.set(def.arm.bodyPivot[0] * def.w, def.arm.bodyPivot[1] * def.h, 0.02);
        arm = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), createLeatherMaterial(def.arm.tex()));
        arm.scale.set(def.arm.w, def.arm.h, 1);
        arm.position.set(-def.arm.armPivot[0] * def.arm.w, -def.arm.armPivot[1] * def.arm.h, 0);
        arm.userData.inkFx = true;
        armPivot.add(arm);
        g.add(armPivot);
      }
      // 签子：主签接在颈 / 中心，手签接在手上，朝台下斜伸出去（签手在画外看不见）
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 7, 5), this.rodMat);
      rod.position.set(0, -3.5, 0.6);
      rod.rotation.x = -0.18;
      g.add(rod);
      let armRod = null;
      if (def.arm) {
        armRod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 6, 5), this.rodMat);
        g.add(armRod);
      }
      g.visible = false;
      this.rig.add(g);

      const shadows = new Map();
      for (const [leafId, leaf] of screenSystem.leaves) {
        const parts = [];
        const mk = (t) => {
          const mat = createShadowMaterial(t);
          const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
          m.visible = false;
          m.frustumCulled = false;
          m.renderOrder = 2;
          m.userData.inkFx = true;
          leaf.leafGroup.add(m);
          return { mesh: m, mat };
        };
        parts.push(mk(tex));
        if (def.arm) parts.push(mk(arm.material.map));
        shadows.set(leafId, {
          parts,
          info: { visible: false, solid: false, cx: 0, cy: 0, sw: 1, sh: 1, flip: 1, top: 0, x0: 0, x1: 0, w: 0, h: 0, kL: 1, mallet: null },
          prev: { valid: false, cx: 0, cy: 0, sw: 1, sh: 1, flip: 1 },
        });
      }
      this.entries[id] = { def, group: g, body, arm, armPivot, rod, armRod, shadows, rackPos: new THREE.Vector3(), rackT: 0 };
    }

    // 剪影出画的那一片（飞向灯下）
    this.flyMat = new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, color: 0xffffff });
    this.fly = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.flyMat);
    this.fly.visible = false;
    this.fly.renderOrder = 6;
    this.fly.userData.inkFx = true;
    this.flyHalo = new THREE.Mesh(
      new THREE.RingGeometry(0.52, 0.62, 48),
      new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
    );
    this.fly.add(this.flyHalo);
  }

  /** 场景根（剪影飞行用世界坐标） */
  attachFlyTo(scene) {
    scene.add(this.fly);
  }

  // ---------------------------------------------------------------------------
  // 终局：四影亮相
  // ---------------------------------------------------------------------------
  _buildTableau() {
    this.tableau = TABLEAU.map((t, i) => {
      const def = PUPPETS[t.id];
      const mat = createShadowMaterial(this.entries[t.id].body.material.map);
      const h = (t.w * def.h) / def.w;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      mesh.scale.set(t.w, h, 1);
      mesh.position.set(t.x, t.y, -0.2);
      mesh.renderOrder = 2;
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.userData.inkFx = true;
      this.ss.leaves.get(t.leafId).leafGroup.add(mesh);
      mesh.updateMatrix();
      mat.uniforms.uPart.value.copy(mesh.matrix);
      mat.uniforms.uDye.value = 0.9;
      mat.uniforms.uBlur.value = 0.0016;
      return { ...t, i, h, mesh, mat };
    });
    this.tableauT = -1;
  }

  /** 合卷时：四个影子一齐落进画里（锣鼓"亮相"） */
  beginTableau() {
    if (!this.tableau) this._buildTableau();
    this.tableauT = 0;
    for (const t of this.tableau) {
      t.mesh.visible = true;
      t.mat.uniforms.uOpacity.value = 0;
    }
  }

  updateTableau(dt, elapsed) {
    if (!this.tableau || this.tableauT < 0) return;
    this.tableauT += dt;
    for (const t of this.tableau) {
      const k = THREE.MathUtils.clamp((this.tableauT - 0.25 - t.i * 0.22) / 0.7, 0, 1);
      const e = k * k * (3 - 2 * k);
      const u = t.mat.uniforms;
      u.uOpacity.value = 0.94 * e;
      u.uTime.value = elapsed;
      u.uFlash.value = Math.max(0, 1 - Math.abs(k - 0.55) * 3) * 0.6;
      t.mesh.scale.set(t.w * (1.08 - 0.08 * e), t.h * (1.08 - 0.08 * e), 1);
      t.mesh.updateMatrix();
      u.uPart.value.copy(t.mesh.matrix);
    }
  }

  hideTableau() {
    if (!this.tableau) return;
    this.tableauT = -1;
    for (const t of this.tableau) {
      t.mesh.visible = false;
      t.mat.uniforms.uOpacity.value = 0;
    }
  }

  /** 每个影子此刻在画面里占的那一块（0..1 的画面坐标，左下为原点）——拷帧那一刻量，书房的留白照着它挖 */
  tableauRects(camera) {
    if (!this.tableau) return null;
    const out = [];
    const p = new THREE.Vector3();
    for (const t of this.tableau) {
      t.mesh.scale.set(t.w, t.h, 1);
      t.mesh.updateMatrixWorld(true);
      let u0 = Infinity;
      let v0 = Infinity;
      let u1 = -Infinity;
      let v1 = -Infinity;
      for (const [cx, cy] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) {
        p.set(cx, cy, 0).applyMatrix4(t.mesh.matrixWorld).project(camera);
        const u = (p.x + 1) / 2;
        const v = (p.y + 1) / 2;
        u0 = Math.min(u0, u);
        v0 = Math.min(v0, v);
        u1 = Math.max(u1, u);
        v1 = Math.max(v1, v);
      }
      out.push({ puppet: t.id, leafId: t.leafId, u0, v0, u1, v1 });
    }
    return out;
  }

  reset() {
    this.hideTableau();
    this.owned.clear();
    this.active = null;
    this.strikeTargets.length = 0;
    this.hits.length = 0;
    this.acquireFx = null;
    this.fly.visible = false;
    Object.assign(this.ctl, { sx: 0, sy: 10, k: 1.6, flip: 1, armHeld: false, dragging: false, tsx: 0, tsy: 10 });
    Object.assign(this.state, { sx: 0, sy: 10, k: 1.6, vx: 0, vy: 0, arm: 0, armVel: 0, flick: 0, swap: 1, swapFrom: null, flipVis: 1 });
    this.snap = null;
    this.snapped = false;
    this.snapT = 0;
    this._wasDragging = false;
    this.hideAll();
  }

  /**
   * 《画中世界》式的对位"档"：影子整个落进一个档位（位置、远近一起，一步到位），
   * 之后就严丝合缝地待在那儿、不跟着手抖；提着签子把手拔远了（> release）才出来。
   * @param {{x:number,y:number,k:number,release:number}} pose 目标点（画面平面上的影心）与远近
   */
  engageSnap(pose) {
    this.snap = { release: 4, ...pose };
    this.snapped = true;
    this.snapT = 0;
  }

  /** 档位本身在挪（屏风折着、灯在跟）：只更新落点，不重新计时 */
  updateSnapPose(pose) {
    if (this.snap) Object.assign(this.snap, pose);
  }

  /** 出档：pulled = 被手拔出来（影子回到手上）；否则就地停在档位上 */
  releaseSnap(pulled = false) {
    if (this.snap && !pulled) {
      this.ctl.tsx = this.snap.x;
      this.ctl.tsy = this.snap.y;
      this.ctl.k = THREE.MathUtils.clamp(this.snap.k, K_MIN, K_MAX);
    }
    this.snap = null;
    this.snapped = false;
    this.snapT = 0;
  }

  has(id) {
    return this.owned.has(id);
  }

  acquire(id, { select = true } = {}) {
    if (!PUPPETS[id]) return;
    this.owned.add(id);
    if (select || !this.active) this.setActive(id);
  }

  /** 换影人：旧的升回灯侧挂架，新的落到灯下 */
  setActive(id) {
    if (!this.owned.has(id) || this.active === id) return false;
    this.state.swapFrom = this.active;
    this.active = id;
    this.state.swap = 0;
    this.state.arm = 0;
    this.state.armVel = 0;
    this.ctl.armHeld = false;
    for (const sh of Object.values(this.entries)) for (const s of sh.shadows.values()) s.prev.valid = false;
    return true;
  }

  cycle(dir = 1) {
    const list = PUPPET_ORDER.filter((id) => this.owned.has(id) && id !== 'dragon');
    if (list.length < 2) return false;
    const i = Math.max(0, list.indexOf(this.active));
    return this.setActive(list[(i + dir + list.length) % list.length]);
  }

  /** 玩家想把影子投到哪（世界坐标，画面平面上） */
  setTarget(wx, wy) {
    this.ctl.tsx = THREE.MathUtils.clamp(wx, -52, 52);
    this.ctl.tsy = THREE.MathUtils.clamp(wy, 1.2, 21.2);
  }

  nudge(dx, dy) {
    this.setTarget(this.ctl.tsx + dx, this.ctl.tsy + dy);
  }

  setDepth(k) {
    this.ctl.k = THREE.MathUtils.clamp(k, K_MIN, K_MAX);
  }

  adjustDepth(dk) {
    this.setDepth(this.ctl.k + dk);
  }

  flip() {
    this.ctl.flip *= -1;
    for (const e of Object.values(this.entries)) for (const s of e.shadows.values()) s.prev.valid = false;
  }

  flick() {
    if (this.state.flick > 0) return false;
    this.state.flick = 0.42;
    return true;
  }

  get solidNow() {
    return this.state.k <= K_SOLID && this.state.flick <= 0.05 && this.state.swap >= 1;
  }

  /** 屏风局部平面上的投影点（null 表示投不上） */
  _project(leafId, qx, qy, qz, leaf, zLocal = -0.22) {
    const L = this._L;
    const rot = leaf.curRotY;
    const nx = Math.sin(rot);
    const nz = Math.cos(rot);
    const C = this.ss.leafToWorld(leafId, 0, 0, zLocal, this._C);
    const dx = qx - L.x;
    const dy = qy - L.y;
    const dz = qz - L.z;
    const denom = nx * dx + nz * dz;
    if (Math.abs(denom) < 1e-4) return null;
    const t = (nx * (C.x - L.x) + nz * (C.z - L.z)) / denom;
    if (!(t > 1.0)) return null;
    return this.ss.worldToLeaf(leafId, L.x + dx * t, L.y + dy * t, L.z + dz * t, this._out);
  }

  /**
   * @param {object} p { active, possessed, elapsed, isLeafAwake(id) }
   */
  update(dt, p) {
    const st = this.state;
    const ctl = this.ctl;
    this.serial += 1;
    if (st.flick > 0) st.flick = Math.max(0, st.flick - dt);
    if (st.swap < 1) st.swap = Math.min(1, st.swap + dt * 2.6);
    st.flipVis += (ctl.flip - st.flipVis) * Math.min(1, dt * 14);

    this.hl += ((this.highlight ? 1 : 0) - this.hl) * Math.min(1, dt * 10);
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 1.6);
    // —— 对位档：手拔远了才出来 ——
    const sn = this.snap;
    if (sn && this.snapped && ctl.dragging && Math.hypot(ctl.tsx - sn.x, ctl.tsy - sn.y) > sn.release) this.releaseSnap(true);
    if (this.snapped) this.snapT += dt;
    // 松手那一下：顺着手的去势滑一小段再停（不回弹）
    if (this._wasDragging && !ctl.dragging && !this.snapped) {
      ctl.tsx = THREE.MathUtils.clamp(ctl.tsx + THREE.MathUtils.clamp(st.vx * 0.07, -2.6, 2.6), -52, 52);
      ctl.tsy = THREE.MathUtils.clamp(ctl.tsy + THREE.MathUtils.clamp(st.vy * 0.07, -2.6, 2.6), 1.2, 21.2);
    }
    this._wasDragging = ctl.dragging;
    const snapNow = this.snapped && this.snap;
    const tx = snapNow ? this.snap.x : ctl.tsx;
    const ty = snapNow ? this.snap.y : ctl.tsy;
    const tk = snapNow ? this.snap.k : ctl.k;
    if (snapNow || ctl.dragging) {
      // 主签提在手里：影子"粘手"（只留 14ms 的平滑吃掉鼠标采样的抖，几乎没有拖拽滞后）；落进档位：150ms 滑进去
      const tau = snapNow ? 0.05 : 0.014;
      const g = 1 - Math.exp(-dt / tau);
      const nx = st.sx + (tx - st.sx) * g;
      const ny = st.sy + (ty - st.sy) * g;
      if (dt > 0) {
        const kv = 1 - Math.exp(-dt / 0.06);
        st.vx += ((nx - st.sx) / dt - st.vx) * kv;
        st.vy += ((ny - st.sy) / dt - st.vy) * kv;
      }
      st.sx = nx;
      st.sy = ny;
    } else {
      // 松手之后 / WASD 推着走：一根带分量的临界阻尼弹簧
      const stiff = 140;
      const damp = 2 * Math.sqrt(stiff);
      st.vx += ((tx - st.sx) * stiff - st.vx * damp) * dt;
      st.vy += ((ty - st.sy) * stiff - st.vy * damp) * dt;
      st.sx += st.vx * dt;
      st.sy += st.vy * dt;
    }
    st.k += (tk - st.k) * (1 - Math.exp(-dt * (snapNow ? 16 : 9)));
    // 皮子的"分量"在摆上看：签子拖得快，皮子往后一斜（影子跟着斜一点点，菜站得住）
    const tiltWant = THREE.MathUtils.clamp(-st.vx * 0.0065, -0.32, 0.32);
    this.tilt = (this.tilt || 0) + (tiltWant - (this.tilt || 0)) * (1 - Math.exp(-dt * 10));
    const flickK = st.flick > 0 ? Math.sin((st.flick / 0.42) * Math.PI) * 0.9 : 0;
    const kNow = st.k + flickK;
    this.k = kNow;

    // 手签：按住抬臂、松手落槌（落槌是一下又快又狠的弧线）
    // 久不动手签时，签手会自己"活动活动"木人的胳膊（示范：这条胳膊是能动的）
    if (this.active === 'figure') {
      this.armIdle = ctl.armHeld ? 0 : (this.armIdle || 0) + dt;
      const demo = p.possessed && this.armIdle > 6 ? Math.max(0, Math.sin((this.armIdle - 6) * 1.6)) * 0.9 : 0;
      const want = ctl.armHeld ? 2.35 : -0.15 + demo;
      const rate = ctl.armHeld ? 9 : 30;
      const prev = st.arm;
      st.arm += (want - st.arm) * Math.min(1, dt * rate);
      st.armVel = dt > 0 ? (st.arm - prev) / dt : 0;
    } else {
      st.arm = 0;
      st.armVel = 0;
    }

    // 灯沿着灯轨跟到影子正上方（灯稍慢半拍）
    const lamp = this.lamp;
    lamp.wx += (st.sx - lamp.wx) * Math.min(1, dt * 3.2);
    this._L.set(lamp.wx, LAMP_Y, LAMP_Z);

    const def = this.active ? PUPPETS[this.active] : null;
    const show = p.active && Boolean(def);
    // 影子落在哪一层：手下那一折醒着 → 落进画里；还睡着 → 落在前面那层霜纸上。
    // 影人的远近按"那一层"来算，影心才正好落在手指着的地方（霜纸离灯近，按画面算的话影子会跑到手上头去）
    const zWant = this._planeZAt(st.sx, st.sy, p);
    this.zP += (zWant - this.zP) * (1 - Math.exp(-dt / 0.03));
    // 影人位置：S = L + k(P − L)  →  P = L + (S − L)/k（S 在手下那一层上）
    const px = lamp.wx + (st.sx - lamp.wx) / kNow;
    const py = LAMP_Y + (st.sy - LAMP_Y) / kNow - (1 - st.swap) * 3.0;
    const pz = LAMP_Z + (this.zP - LAMP_Z) / kNow;
    this.puppetWorld = _w.set(px, py, pz).clone();

    // —— 画外的皮子 ——
    for (const id of PUPPET_ORDER) {
      const e = this.entries[id];
      const isActive = show && id === this.active;
      const onRack = p.active && this.owned.has(id) && !isActive;
      e.group.visible = isActive || onRack;
      if (isActive) {
        e.group.position.set(px - lamp.wx, py - LAMP_Y, pz - LAMP_Z);
        e.group.scale.set(st.flipVis, 1, 1);
        e.group.rotation.set(0, 0, Math.sin(p.elapsed * 2.1) * 0.03 + this.tilt);
        if (e.armPivot) e.armPivot.rotation.z = st.arm;
        if (e.armRod && e.arm) {
          // 手签接在手腕处
          const a = e.def.arm;
          const hand = _v.set(0, -0.15 * a.h, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), st.arm).add(e.armPivot.position);
          e.armRod.position.set(hand.x, hand.y - 3.0, 0.5);
          e.armRod.rotation.set(-0.16, 0, 0);
        }
        e.rod.visible = true;
      } else if (onRack) {
        // 灯侧挂架：一排小影人轻轻晃
        const idx = PUPPET_ORDER.indexOf(id);
        const side = idx % 2 === 0 ? -1 : 1;
        const slot = Math.floor(idx / 2);
        e.group.position.set(side * (1.9 + slot * 1.15), -1.9 - slot * 0.25, 0.2);
        // 眼下要用的那一件：在挂架上一跳一跳
        const want = this.wanted === id ? 1 : 0;
        e.group.scale.setScalar(0.32 * (1 + want * (0.25 + 0.15 * Math.sin(p.elapsed * 6))));
        e.group.rotation.set(0, 0, Math.sin(p.elapsed * 1.7 + idx) * 0.08);
        if (e.armPivot) e.armPivot.rotation.z = 0;
        e.rod.visible = false;
        if (e.armRod) e.armRod.visible = false;
      }
      if (e.armRod) e.armRod.visible = isActive;
    }

    // —— 每一折画面上的影子 ——
    const solidNow = this.solidNow;
    for (const id of PUPPET_ORDER) {
      const e = this.entries[id];
      const isActive = show && id === this.active;
      for (const [leafId, sh] of e.shadows) {
        const info = sh.info;
        sh.prev.valid = info.solid;
        sh.prev.cx = info.cx;
        sh.prev.cy = info.cy;
        sh.prev.sw = info.sw;
        sh.prev.sh = info.sh;
        sh.prev.flip = info.flip;
        const leaf = this.ss.leaves.get(leafId);
        if (!isActive || !leaf || !leaf.leafGroup.visible || this.ss.isPocketed?.(leafId)) {
          info.visible = false;
          info.solid = false;
          for (const part of sh.parts) part.mesh.visible = false;
          continue;
        }
        // 这折画还睡着（整张结了霜）：影子先落在那层霜纸上；醒着的画，影子直接落进画里
        const awakeNow = p.isLeafAwake(leafId);
        const frosted = !awakeNow && Boolean(leaf.frame?.frostVeil?.visible && leaf.frame.frostVeilMat.opacity > 0.12);
        const zLocal = frosted ? 2.42 : -0.22;
        const c = this._project(leafId, px, py, pz, leaf, zLocal);
        if (!c) {
          info.visible = false;
          info.solid = false;
          for (const part of sh.parts) part.mesh.visible = false;
          continue;
        }
        const zPlane = leaf.curZ + zLocal;
        const kL = (LAMP_Z - zPlane) / Math.max(0.3, LAMP_Z - pz);
        const sw = def.w * kL;
        const shh = def.h * kL;
        const cx = c.x;
        const cy = c.y;
        const overlap = cx + sw * 0.5 > -CLIP_X && cx - sw * 0.5 < CLIP_X && cy + shh * 0.5 > -0.6 && cy - shh * 0.5 < 22.6;
        const awake = p.isLeafAwake(leafId);
        info.visible = overlap;
        info.cx = cx;
        info.cy = cy;
        info.sw = sw;
        info.sh = shh;
        info.w = sw;
        info.h = shh;
        info.kL = kL;
        info.flip = ctl.flip;
        info.type = def.surface;
        info.solid = overlap && awake && solidNow && def.surface !== 'none';
        // 旧接口（引导 / 镜头用）：平台的大致上沿与左右
        info.top = cy + 0.3 * shh;
        info.x0 = cx - sw * 0.45;
        info.x1 = cx + sw * 0.45;
        info.mallet = null;

        const body = sh.parts[0];
        body.mesh.visible = overlap;
        if (overlap) {
          body.mesh.position.set(cx, cy, zLocal);
          body.mesh.scale.set(sw * st.flipVis, shh, 1);
          body.mesh.rotation.set(0, 0, Math.sin(p.elapsed * 2.1) * 0.03 + this.tilt * 0.18);
          body.mesh.updateMatrix();
          this._syncShadowMat(body.mat, body.mesh, p, kL, awake);
        } else {
          body.mat.uniforms.uOpacity.value = 0;
        }
        if (def.arm && sh.parts[1]) {
          const a = def.arm;
          const armPart = sh.parts[1];
          armPart.mesh.visible = overlap;
          if (overlap) {
            const f = st.flipVis;
            // 肩头在影子里的位置
            const pvx = cx + a.bodyPivot[0] * sw * f;
            const pvy = cy + a.bodyPivot[1] * shh;
            const ang = st.arm * Math.sign(f || 1);
            const ca = Math.cos(ang);
            const sa = Math.sin(ang);
            const aw = a.w * kL;
            const ah = a.h * kL;
            // 手臂中心 = 枢轴 + R·(−pivot)
            const ox = -a.armPivot[0] * aw * f;
            const oy = -a.armPivot[1] * ah;
            armPart.mesh.position.set(pvx + ox * ca - oy * sa, pvy + ox * sa + oy * ca, zLocal + 0.01);
            armPart.mesh.scale.set(aw * f, ah, 1);
            armPart.mesh.rotation.set(0, 0, ang);
            armPart.mesh.updateMatrix();
            this._syncShadowMat(armPart.mat, armPart.mesh, p, kL, awake);
            // 槌头
            const mx = (a.mallet[0] - a.armPivot[0]) * aw * f;
            const my = (a.mallet[1] - a.armPivot[1]) * ah;
            info.mallet = { x: pvx + mx * ca - my * sa, y: pvy + mx * sa + my * ca, r: a.malletR * kL, speed: Math.abs(st.armVel) * Math.hypot(mx, my), down: st.armVel < -4 };
          } else {
            armPart.mat.uniforms.uOpacity.value = 0;
          }
        }
      }
    }

    // 光束：从灯指向影子
    this.beamTarget.set(st.sx, st.sy, 0);
    this._swingCheck(p);
    this._updateAcquire(dt, p);
  }

  /** 世界坐标 (wx, wy) 底下那一折的投影层在世界里的 z（醒着 = 画面，睡着 = 霜纸；折着的屏风按那一处的深度） */
  _planeZAt(wx, wy, p) {
    let best = null;
    let bestD = Infinity;
    for (const [leafId, leaf] of this.ss.leaves) {
      if (!leaf.leafGroup.visible || this.ss.isPocketed?.(leafId)) continue;
      const d = Math.abs(wx - (this.ss.assemblyOffsetX + leaf.curX));
      if (d < bestD) {
        bestD = d;
        best = leafId;
      }
    }
    if (!best || bestD > 14) return -0.22;
    const leaf = this.ss.leaves.get(best);
    const awake = p.isLeafAwake ? p.isLeafAwake(best) : true;
    const frosted = !awake && Boolean(leaf.frame?.frostVeil?.visible && leaf.frame.frostVeilMat.opacity > 0.12);
    const lp = this.ss.worldToLeaf(best, wx, wy, 0, _v);
    return this.ss.leafToWorld(best, THREE.MathUtils.clamp(lp.x, -12, 12), lp.y, frosted ? 2.42 : -0.22, _v).z;
  }

  _syncShadowMat(mat, mesh, p, kL, awake) {
    const u = mat.uniforms;
    u.uPart.value.copy(mesh.matrix);
    u.uTime.value = p.elapsed;
    u.uBlur.value = THREE.MathUtils.clamp((kL - 1.15) * 0.0046, 0.0012, 0.02);
    const ghost = THREE.MathUtils.clamp((this.state.k - K_SOLID) / 0.6, 0, 1);
    u.uGhost.value = ghost;
    u.uGlow.value = (p.possessed ? 0.22 + 0.12 * Math.sin(p.elapsed * 3) : 0) + this.hl * 0.55 + (this.snapped ? 0.5 : 0);
    u.uFlash.value = this.flash;
    const flickFade = this.state.flick > 0 ? Math.sin((this.state.flick / 0.42) * Math.PI) : 0;
    const target = (awake ? 0.86 : 0.62) * (1 - 0.75 * flickFade) * this.state.swap;
    u.uOpacity.value += (target - u.uOpacity.value) * Math.min(1, 0.2 + 0.6);
  }

  /** 落槌：槌头的影子扫过热菜 / 扫过画里的锣、钟 —— 都算打中 */
  _swingCheck(p) {
    this.hits.length = 0;
    if (this.active !== 'figure') return;
    const e = this.entries.figure;
    for (const [leafId, sh] of e.shadows) {
      const m = sh.info.mallet;
      if (!m || !sh.info.visible || !m.down) continue;
      const awake = p.isLeafAwake(leafId);
      for (const t of this.strikeTargets) {
        if (t.leafId !== leafId || t.cooldown > 0) continue;
        if (!awake && !t.allowAsleep) continue;
        if (Math.hypot(m.x - t.x, m.y - t.y) < t.r + m.r) {
          t.cooldown = 0.6;
          this.hits.push({ leafId, target: t, x: m.x, y: m.y, speed: m.speed });
        }
      }
    }
    for (const t of this.strikeTargets) if (t.cooldown > 0) t.cooldown -= 1 / 60;
  }

  /** 槌头在某一折里的位置（给热菜碰撞用） */
  malletIn(leafId) {
    if (this.active !== 'figure') return null;
    const sh = this.entries.figure.shadows.get(leafId);
    return sh && sh.info.visible ? sh.info.mallet : null;
  }

  addStrikeTarget(t) {
    this.strikeTargets.push({ cooldown: 0, ...t });
  }

  getPlatform(leafId) {
    if (!this.active) return null;
    const sh = this.entries[this.active].shadows.get(leafId);
    return sh ? sh.info : null;
  }

  getPrev(leafId) {
    if (!this.active) return null;
    const sh = this.entries[this.active].shadows.get(leafId);
    return sh ? sh.prev : null;
  }

  /** 屏风局部 x 处的影面高度（不实 / 不在影上返回 null） */
  surfaceAt(leafId, x) {
    const info = this.getPlatform(leafId);
    if (!info || !info.solid) return null;
    const u = (x - info.cx) / (info.sw * (info.flip || 1));
    const v = surfaceV(info.type, u);
    return v === null ? null : info.cy + v * info.sh;
  }

  /** 从上往下落到影子上：站住 */
  tryLand(d) {
    return this._landWithin(d, 0.75, 0.9, 1.6);
  }

  /** 提着签子把影子"兜"到菜底下：菜在影子上沿附近（哪怕正搁在别的器物上）就被托起来 */
  scoop(d) {
    return this._landWithin(d, 1.5, 1.0, 3.0);
  }

  _landWithin(d, below, above, maxVy) {
    const info = this.getPlatform(d.leafId);
    if (!info || !info.solid) return false;
    if (d.vy > maxVy) return false;
    const u = (d.x - info.cx) / (info.sw * (info.flip || 1));
    const v = surfaceV(info.type, u);
    if (v === null) return false;
    const top = info.cy + v * info.sh;
    if (d.y < top - below || d.y > top + above) return false;
    d.onShadow = true;
    d.shadowU = u;
    d.y = top + 0.2;
    d.vx = 0;
    d.vy = 0;
    d.underwater = false;
    this._rideSerial = this.serial;
    return true;
  }

  /**
   * 站在影子上：保持在影人身上的相对位置（影子动、缩放、转身，菜都跟着）；
   * 虹桥的弧面会让菜顺坡溜；越过画框就换到隔壁那折（影不受框）。
   * hooks: { canEnter(leafId), onCross(worldPos, nextLeafId), cool(dt) }
   * 返回 false 表示已经掉下去了。
   */
  ride(d, dt, hooks) {
    const info = this.getPlatform(d.leafId);
    if (!info || !info.solid || d.onHostId || d.leafId === 'outer') {
      d.onShadow = false;
      return false;
    }
    if (d.shadowU === undefined || d.shadowU === null) d.shadowU = (d.x - info.cx) / (info.sw * (info.flip || 1));
    // 弧面顺坡：坡度换成沿 u 的速度
    if (info.type === 'arch') {
      const slope = surfaceSlope('arch', d.shadowU) * (info.sh / Math.max(0.2, info.sw));
      d.shadowSlide = (d.shadowSlide || 0) + -slope * 9.0 * dt;
      d.shadowSlide *= Math.exp(-dt * 1.6);
      d.shadowU += (d.shadowSlide * dt) / Math.max(0.5, info.sw);
    } else {
      d.shadowSlide = 0;
    }
    let v = surfaceV(info.type, d.shadowU);
    if (v === null) {
      d.onShadow = false;
      d.vx = (d.shadowSlide || 0) * (info.flip || 1);
      d.vy = 0.5;
      d.shadowU = null;
      return false;
    }
    d.x = info.cx + d.shadowU * info.sw * (info.flip || 1);
    d.y = info.cy + v * info.sh + 0.2;
    d.vx = 0;
    d.vy = 0;
    hooks.cool?.(dt);
    if (!d.onShadow) return false;
    if (Math.abs(d.x) > 11.65) {
      const dir = d.x > 0 ? 1 : -1;
      const nextId = this.ss.neighborOf ? this.ss.neighborOf(d.leafId, dir) : null;
      if (nextId && hooks.canEnter(nextId)) {
        const wp = this.ss.leafToWorld(d.leafId, d.x, d.y, 0, new THREE.Vector3());
        const lp = this.ss.worldToLeaf(nextId, wp.x, wp.y, wp.z, new THREE.Vector3());
        d.leafId = nextId;
        d.x = THREE.MathUtils.clamp(lp.x, -11.6, 11.6);
        const ni = this.getPlatform(nextId);
        if (ni && ni.solid) {
          d.shadowU = (d.x - ni.cx) / (ni.sw * (ni.flip || 1));
          const nv = surfaceV(ni.type, d.shadowU);
          if (nv !== null) d.y = ni.cy + nv * ni.sh + 0.2;
          else d.onShadow = false;
        } else {
          d.onShadow = false;
        }
        hooks.onCross?.(wp, nextId);
      } else {
        // 隔壁那折还睡着（或者根本没有）：影子过去了，菜过不去，被画框挡回来
        d.onShadow = false;
        d.shadowU = null;
        d.x = dir * 11.4;
        d.vx = -dir * 2.2;
        d.vy = 1.2;
      }
    }
    return d.onShadow;
  }

  /** 对位锁定的那一下：影子亮一亮 */
  lockFlash() {
    this.flash = 1;
  }

  hideAll() {
    for (const e of Object.values(this.entries)) {
      e.group.visible = false;
      for (const sh of e.shadows.values()) {
        sh.info.visible = false;
        sh.info.solid = false;
        sh.prev.valid = false;
        for (const part of sh.parts) {
          part.mesh.visible = false;
          part.mat.uniforms.uOpacity.value = 0;
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 剪影出画：画里那样东西的剪影从画面上揭下来，飞到灯下变成一件皮影
  // ---------------------------------------------------------------------------
  playAcquire(id, fromWorld, fromW, onDone) {
    const def = PUPPETS[id];
    if (!def) return;
    this.flyMat.map = def.tex();
    this.flyMat.needsUpdate = true;
    this.fly.visible = true;
    this.fly.position.copy(fromWorld);
    const aspect = def.h / def.w;
    this.fly.scale.set(fromW, fromW * aspect, 1);
    this.acquireFx = { id, t: 0, from: fromWorld.clone(), fromW, aspect, onDone, done: false };
  }

  get acquiring() {
    return Boolean(this.acquireFx && !this.acquireFx.done);
  }

  _updateAcquire(dt, p) {
    const fx = this.acquireFx;
    if (!fx || fx.done) return;
    fx.t += dt;
    const T_PEEL = 1.0;
    const T_FLY = 1.5;
    const lampPos = this.lamp.mesh.position;
    const to = _v.set(lampPos.x + 1.9, lampPos.y - 2.0, lampPos.z + 0.3);
    if (fx.t < T_PEEL) {
      // 揭：剪影从画面上微微翘起、发亮
      const k = fx.t / T_PEEL;
      this.fly.position.set(fx.from.x, fx.from.y + Math.sin(k * Math.PI * 0.5) * 0.8, fx.from.z + k * 2.2);
      this.fly.rotation.set(-0.25 * Math.sin(k * Math.PI), 0, Math.sin(k * 9) * 0.04);
      this.fly.scale.set(fx.fromW, fx.fromW * fx.aspect, 1);
      this.flyMat.opacity = 0.35 + 0.65 * k;
      this.flyHalo.material.opacity = 0.8 * k;
    } else {
      const k = Math.min(1, (fx.t - T_PEEL) / T_FLY);
      const e = k * k * (3 - 2 * k);
      const from = _w.set(fx.from.x, fx.from.y + 0.8, fx.from.z + 2.2);
      const mid = new THREE.Vector3((from.x + to.x) / 2, Math.max(from.y, to.y) + 6, (from.z + to.z) / 2 + 3);
      // 二次贝塞尔
      const a = 1 - e;
      this.fly.position.set(a * a * from.x + 2 * a * e * mid.x + e * e * to.x, a * a * from.y + 2 * a * e * mid.y + e * e * to.y, a * a * from.z + 2 * a * e * mid.z + e * e * to.z);
      const wNow = THREE.MathUtils.lerp(fx.fromW, PUPPETS[fx.id].w * 0.9, e);
      this.fly.scale.set(wNow, wNow * fx.aspect, 1);
      this.fly.rotation.set(0, Math.sin(e * Math.PI) * 0.6, Math.sin(e * Math.PI * 2) * 0.2);
      this.flyHalo.material.opacity = 0.8 * (1 - e * 0.6);
      if (k >= 1) {
        fx.done = true;
        this.fly.visible = false;
        this.acquire(fx.id, { select: true });
        fx.onDone?.();
      }
    }
  }
}
