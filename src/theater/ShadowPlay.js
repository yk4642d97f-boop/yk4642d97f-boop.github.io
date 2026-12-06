import * as THREE from 'three';

/**
 * 影戏 · 以影为实
 *
 * 宋仁宗时汴京瓦舍始有"影人"。这里把它反过来用：
 *   灯在画外，影人在灯与戏屏之间——影子落在画面上，画中人分不出那是影还是墨，于是它就是一笔实墨。
 *
 * 全部按真实小孔投影算：影子中心 S = L + t (P - L)，t 由灯、影人、画面平面三者决定。
 *   - 影人离灯越近：放大倍数越大，影子越大、越低、越虚（半影变宽）；
 *   - 影人贴近画面：影子越小、越高、越锐利。
 * 影子来自画外，所以它不认画框 —— 它可以横跨两折戏屏，把热菜捎过接缝（影不受框）。
 */

export const SHADOW_LAMP = {
  lampY: 27.2,
  lampZ: 13.0,
  hang: 5.8, // 影人挂在灯下的竖直距离
  minShadowY: 1.4,
  maxShadowY: 19.2,
  puppetW: 1.9,
  puppetH: 0.95,
  clipX: 11.92,
};

/** 由"想要的影子中心高度"反推影人离灯的深度（玩家用 W/S 线性调高低，物理仍是真投影） */
export function puppetZForShadowY(shadowY) {
  const k = (SHADOW_LAMP.lampY - shadowY) / SHADOW_LAMP.hang;
  return SHADOW_LAMP.lampZ - SHADOW_LAMP.lampZ / Math.max(1.0001, k);
}

let _cloudTex = null;
/**
 * 皮影「如意祥云」：驴皮染色 + 镂空刻花。一张画布两用——
 *   RGB 是影人正面的染色皮子，A 是投影遮罩（镂空处透光，影子里就是一个个小亮孔）。
 */
export function createPiyingCloudTexture() {
  if (_cloudTex) return _cloudTex;
  const W = 512;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');

  const lobes = [
    [150, 112, 60],
    [256, 88, 76],
    [362, 112, 60],
    [78, 158, 46],
    [434, 158, 46],
  ];
  const tails = [
    [128, 196, 24],
    [206, 204, 22],
    [306, 204, 22],
    [384, 196, 24],
  ];
  const silhouette = () => {
    g.beginPath();
    g.moveTo(70, 150);
    g.roundRect ? g.roundRect(64, 118, 384, 78, 39) : g.rect(64, 118, 384, 78);
    for (const [x, y, r] of [...lobes, ...tails]) {
      g.moveTo(x + r, y);
      g.arc(x, y, r, 0, Math.PI * 2);
    }
  };

  // 1) 皮面：橘红渐变 + 中段石绿腰带（皮影常用的红 / 绿 / 黄三色）
  const grad = g.createLinearGradient(0, 30, 0, 230);
  grad.addColorStop(0, '#f2a43a');
  grad.addColorStop(0.45, '#e2502f');
  grad.addColorStop(1, '#b8331f');
  g.fillStyle = grad;
  silhouette();
  g.fill('nonzero');
  g.save();
  g.beginPath();
  g.rect(64, 150, 384, 22);
  g.clip();
  g.fillStyle = '#2f9e86';
  silhouette();
  g.fill('nonzero');
  g.restore();

  // 2) 墨线勾边 + 云头卷纹
  g.strokeStyle = '#22182a';
  g.lineWidth = 6;
  g.lineJoin = 'round';
  for (const [x, y, r] of lobes) {
    g.beginPath();
    g.arc(x, y, r - 3, Math.PI * 0.95, Math.PI * 2.05);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(66, 196);
  g.lineTo(446, 196);
  g.stroke();

  // 3) 镂空（destination-out）：卷云螺旋、如意心、碎星孔
  g.globalCompositeOperation = 'destination-out';
  g.lineCap = 'round';
  const spiral = (cx, cy, r0, turns, dir = 1) => {
    g.beginPath();
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      const a = dir * t * turns * Math.PI * 2;
      const r = r0 * (1 - t * 0.85);
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  };
  g.lineWidth = 7;
  spiral(150, 112, 40, 1.6, 1);
  spiral(362, 112, 40, 1.6, -1);
  spiral(78, 158, 30, 1.4, -1);
  spiral(434, 158, 30, 1.4, 1);
  // 如意心
  g.lineWidth = 8;
  g.beginPath();
  g.moveTo(256, 120);
  g.bezierCurveTo(218, 92, 222, 54, 256, 66);
  g.bezierCurveTo(290, 54, 294, 92, 256, 120);
  g.stroke();
  g.beginPath();
  g.arc(256, 82, 9, 0, Math.PI * 2);
  g.fill();
  // 腰带上的一排小孔
  for (let i = 0; i < 13; i++) {
    g.beginPath();
    g.arc(96 + i * 27, 161, 4.5, 0, Math.PI * 2);
    g.fill();
  }
  // 碎星孔
  for (const [x, y, r] of [
    [196, 132, 6],
    [316, 132, 6],
    [120, 178, 5],
    [392, 178, 5],
    [256, 182, 7],
  ]) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  g.globalCompositeOperation = 'source-over';

  _cloudTex = new THREE.CanvasTexture(c);
  _cloudTex.colorSpace = THREE.SRGBColorSpace;
  _cloudTex.anisotropy = 4;
  return _cloudTex;
}

function createShadowMaterial(tex) {
  return new THREE.ShaderMaterial({
    uniforms: {
      map: { value: tex },
      uInk: { value: new THREE.Color(0x141a3c) },
      uTint: { value: new THREE.Color(0x7a2a3a) },
      uOpacity: { value: 0.0 },
      uCx: { value: 0 },
      uW: { value: 1 },
      uClip: { value: SHADOW_LAMP.clipX },
      uBlur: { value: 0.002 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uCx;
      uniform float uW;
      varying vec2 vUv;
      varying float vLocalX;
      void main() {
        vUv = uv;
        vLocalX = uCx + position.x * uW;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      uniform vec3 uInk;
      uniform vec3 uTint;
      uniform float uOpacity;
      uniform float uClip;
      uniform float uBlur;
      uniform float uTime;
      varying vec2 vUv;
      varying float vLocalX;
      void main() {
        if (abs(vLocalX) > uClip) discard;
        // 半影：影人离灯越近，灯焰的有限大小让边缘越虚
        float a = texture2D(map, vUv).a * 0.4;
        a += texture2D(map, vUv + vec2(uBlur, 0.0)).a * 0.15;
        a += texture2D(map, vUv - vec2(uBlur, 0.0)).a * 0.15;
        a += texture2D(map, vUv + vec2(0.0, uBlur * 2.0)).a * 0.15;
        a += texture2D(map, vUv - vec2(0.0, uBlur * 2.0)).a * 0.15;
        float m = smoothstep(0.28, 0.72, a);
        if (m < 0.01) discard;
        // 驴皮染色是半透的：影子不是死黑，而是透出一点胭脂色，且随灯焰轻轻颤
        float flick = 0.5 + 0.5 * sin(uTime * 7.3 + vUv.x * 5.0) * sin(uTime * 3.1);
        vec3 col = mix(uInk, uTint, 0.2 + 0.08 * flick);
        gl_FragColor = vec4(col, m * uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
  });
}

export class ShadowPlay {
  constructor(screenSystem) {
    this.screenSystem = screenSystem;
    this.tex = createPiyingCloudTexture();
    this.entries = new Map();
    this._L = new THREE.Vector3();
    this._P = new THREE.Vector3();
    this._C = new THREE.Vector3();
    this._out = new THREE.Vector3();
    this.beamTarget = new THREE.Vector3();
    this.k = 2;
    for (const [leafId, leaf] of screenSystem.leaves) {
      const mat = createShadowMaterial(this.tex);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 2;
      mesh.userData.inkFx = true;
      leaf.leafGroup.add(mesh);
      this.entries.set(leafId, {
        leafId,
        mesh,
        mat,
        info: { visible: false, solid: false, cx: 0, cy: 0, w: 0, h: 0, top: 0, x0: 0, x1: 0 },
        prev: { valid: false, cx: 0, top: 0, w: 1 },
      });
    }
  }

  /** 屏风局部平面上的投影点（null 表示投不上） */
  _project(leafId, qx, qy, qz, leaf) {
    const L = this._L;
    const rot = leaf.curRotY;
    const nx = Math.sin(rot);
    const nz = Math.cos(rot);
    const C = this.screenSystem.leafToWorld(leafId, 0, 0, 0, this._C);
    const dx = qx - L.x;
    const dy = qy - L.y;
    const dz = qz - L.z;
    const denom = nx * dx + nz * dz;
    if (Math.abs(denom) < 1e-4) return null;
    const t = (nx * (C.x - L.x) + nz * (C.z - L.z)) / denom;
    if (!(t > 1.0)) return null;
    return this.screenSystem.worldToLeaf(leafId, L.x + dx * t, L.y + dy * t, L.z + dz * t, this._out);
  }

  /**
   * @param {object} p
   *  active, lampX, puppetZ, elapsed, flick(0..1), spotX(null|number), isLeafAwake(leafId)
   */
  update(dt, p) {
    const { puppetW, puppetH, lampY, lampZ, hang } = SHADOW_LAMP;
    this._L.set(p.lampX, lampY, lampZ);
    this._P.set(p.lampX, lampY - hang, p.puppetZ);
    const P = this._P;
    this.serial = (this.serial || 0) + 1;
    // 光照在影子上就把它冲淡（光与影只能留一个）
    const washed = p.spotX === null || p.spotX === undefined ? 0 : THREE.MathUtils.clamp(1 - Math.abs(p.spotX - p.lampX) / 6.0, 0, 1);
    this.washed = washed;
    this.k = lampZ / Math.max(0.5, lampZ - p.puppetZ);
    this.beamTarget.set(p.lampX, lampY - hang * this.k, 0);

    for (const e of this.entries.values()) {
      const info = e.info;
      e.prev.valid = info.solid;
      e.prev.cx = info.cx;
      e.prev.top = info.top;
      e.prev.w = info.w || 1;
      if (!p.active) {
        info.visible = false;
        info.solid = false;
        e.mesh.visible = false;
        continue;
      }
      const leaf = this.screenSystem.leaves.get(e.leafId);
      if (!leaf || !leaf.leafGroup.visible) {
        info.visible = false;
        info.solid = false;
        e.mesh.visible = false;
        continue;
      }
      const l = this._project(e.leafId, P.x - puppetW / 2, P.y, P.z, leaf);
      const lx = l ? l.x : NaN;
      const r = this._project(e.leafId, P.x + puppetW / 2, P.y, P.z, leaf);
      const rx = r ? r.x : NaN;
      const t = this._project(e.leafId, P.x, P.y + puppetH / 2, P.z, leaf);
      const ty = t ? t.y : NaN;
      const b = this._project(e.leafId, P.x, P.y - puppetH / 2, P.z, leaf);
      const by = b ? b.y : NaN;
      if (!Number.isFinite(lx + rx + ty + by)) {
        info.visible = false;
        info.solid = false;
        e.mesh.visible = false;
        continue;
      }
      const cx = (lx + rx) * 0.5;
      const w = Math.abs(rx - lx);
      const cy = (ty + by) * 0.5;
      const h = Math.abs(ty - by);
      const overlap = cx + w * 0.5 > -SHADOW_LAMP.clipX && cx - w * 0.5 < SHADOW_LAMP.clipX && cy + h * 0.5 > -0.6 && cy - h * 0.5 < 22.6;
      const awake = p.isLeafAwake(e.leafId);
      info.visible = overlap;
      info.cx = cx;
      info.cy = cy;
      info.w = w;
      info.h = h;
      // 祥云上缘略低于云头：落脚面取云身上沿
      info.top = cy + h * 0.27;
      info.x0 = cx - w * 0.41;
      info.x1 = cx + w * 0.41;
      info.solid = overlap && awake && washed < 0.55 && p.flick < 0.2;
      e.mesh.visible = overlap;
      if (overlap) {
        e.mesh.position.set(cx, cy, -0.22);
        e.mesh.scale.set(w, h, 1);
        const u = e.mat.uniforms;
        u.uCx.value = cx;
        u.uW.value = w;
        u.uTime.value = p.elapsed;
        u.uBlur.value = THREE.MathUtils.clamp((this.k - 1.2) * 0.0042, 0.0012, 0.016);
        const target = (awake ? 0.8 : 0.28) * (1 - 0.72 * washed) * (1 - 0.8 * p.flick);
        u.uOpacity.value += (target - u.uOpacity.value) * Math.min(1, dt * 12);
      } else {
        e.mat.uniforms.uOpacity.value = 0;
      }
    }
  }

  getPlatform(leafId) {
    const e = this.entries.get(leafId);
    return e ? e.info : null;
  }

  getPrev(leafId) {
    const e = this.entries.get(leafId);
    return e ? e.prev : null;
  }

  hideAll() {
    for (const e of this.entries.values()) {
      e.mesh.visible = false;
      e.info.visible = false;
      e.info.solid = false;
      e.prev.valid = false;
      e.mat.uniforms.uOpacity.value = 0;
    }
  }
}
