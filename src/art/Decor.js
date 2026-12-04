import * as THREE from 'three';
import { KP, PAT, PROJ, catenary } from './ClayKit.js';

/**
 * 参考图同源的装饰件库：全部以"在雕刻器当前坐标系原点"为锚点拼装。
 * 调用方用 S.push(pos, rot, scl) 定位，再调用这些函数，最后 S.pop()。
 */

export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 1000003) / 1000003;
  };
}

const lerp = (a, b, t) => a + (b - a) * t;
const _q = new THREE.Quaternion();
const _eul = new THREE.Euler();
const _up = new THREE.Vector3(0, 1, 0);

/** 让 +Y 轴对齐到方向 dir 的欧拉角 */
export function eulerFromDir(dir) {
  const d = new THREE.Vector3(dir[0], dir[1], dir[2]).normalize();
  _q.setFromUnitVectors(_up, d);
  _eul.setFromQuaternion(_q);
  return [_eul.x, _eul.y, _eul.z];
}

// ---------------------------------------------------------------------------
// 纸灯笼
// ---------------------------------------------------------------------------
const LANTERN_SKINS = {
  red: { color: KP.coral, color2: KP.coralDeep, pat: PAT.BANDS_V, patScale: 8 },
  chochin: { color: KP.white, color2: KP.coral, pat: PAT.CENTER_BAND, aspect: 0.17 },
  blueStripe: { color: KP.white, color2: KP.cobalt, pat: PAT.STRIPE_V, patScale: 5 },
  greenStripe: { color: KP.white, color2: KP.pineGreen, pat: PAT.STRIPE_V, patScale: 4 },
  gourd: { color: KP.butter, color2: KP.coral, pat: PAT.STRIPE_U, patScale: 7 },
  orange: { color: KP.orange, color2: KP.butter, pat: PAT.BANDS_V, patScale: 7 },
  peach: { color: 0xf7b08a, color2: KP.coral, pat: PAT.STRIPE_V, patScale: 6 },
  white: { color: KP.white, color2: KP.creamLight, pat: PAT.BANDS_V, patScale: 7 },
};

/** 吊挂纸灯笼。原点 = 挂钩点，灯体向下垂 */
export function lantern(S, { shape = 'round', skin = 'red', s = 1, glow = 0.55, tassel = true, hook = 0.1, capColor = KP.black } = {}) {
  const sk = LANTERN_SKINS[skin] || LANTERN_SKINS.red;
  const cap = { color: capColor, rough: 0.45, r: 0.01 };
  const paper = { ...sk, glow, rough: 0.62, seg: 18, sway: 0.2 };
  if (hook > 0) S.cyl(0.008 * s, 0.008 * s, hook * s, { color: KP.black, seg: 5 }, [0, -hook * s * 0.5, 0]);
  let y = -hook * s;
  if (shape === 'cyl') {
    const R = 0.17 * s;
    const H = 0.5 * s;
    S.puck(R * 0.98, 0.05 * s, { ...cap, seg: 16 }, [0, y - 0.025 * s, 0]);
    const prof = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      prof.push([R * (0.92 + 0.08 * Math.sin(t * Math.PI)), (t - 0.5) * H]);
    }
    S.lathe(prof, paper, [0, y - 0.05 * s - H / 2, 0]);
    y -= 0.05 * s + H;
    S.puck(R * 0.98, 0.05 * s, { ...cap, seg: 16 }, [0, y - 0.02 * s, 0]);
    y -= 0.05 * s;
  } else if (shape === 'gourd') {
    const R = 0.15 * s;
    S.puck(0.06 * s, 0.05 * s, cap, [0, y - 0.025 * s, 0]);
    const prof = [
      [0.04, 0.0],
      [0.55, 0.05],
      [0.85, 0.16],
      [0.62, 0.3],
      [0.55, 0.36],
      [0.9, 0.48],
      [1.0, 0.64],
      [0.85, 0.82],
      [0.45, 0.95],
      [0.04, 1.0],
    ].map(([r, yy]) => [r * R, yy * 0.62 * s]);
    S.lathe(prof.slice().reverse().map(([r, yy]) => [r, -yy]), paper, [0, y - 0.05 * s, 0]);
    y -= 0.05 * s + 0.62 * s;
    S.puck(0.06 * s, 0.04 * s, cap, [0, y, 0]);
  } else {
    // round / long
    const R = (shape === 'long' ? 0.18 : 0.23) * s;
    const H = (shape === 'long' ? 0.56 : 0.42) * s;
    S.puck(R * 0.42, 0.05 * s, cap, [0, y - 0.025 * s, 0]);
    const prof = [];
    for (let i = 0; i <= 12; i++) {
      const a = -0.43 * Math.PI + (i / 12) * 0.86 * Math.PI;
      prof.push([Math.cos(a) * R, Math.sin(a) * H * 0.5]);
    }
    S.lathe(prof, paper, [0, y - 0.05 * s - H * 0.5, 0]);
    y -= 0.05 * s + H;
    S.puck(R * 0.42, 0.05 * s, cap, [0, y - 0.02 * s, 0]);
    y -= 0.04 * s;
  }
  if (tassel) {
    const tc = skin === 'blueStripe' ? KP.cobalt : skin === 'greenStripe' ? KP.pineGreen : KP.coral;
    S.sphere(0.03 * s, { color: KP.gold, metal: 0.4, rough: 0.35, ws: 8, hs: 6 }, [0, y - 0.03 * s, 0]);
    S.cone(0.045 * s, 0.16 * s, { color: tc, seg: 8, rough: 0.9 }, [0, y - 0.13 * s, 0], [Math.PI, 0, 0]);
  }
}

/** 一串灯笼：两点之间悬链，灯笼按 skins 循环 */
export function lanternString(S, p0, p1, { sag = 0.5, count = 8, skins = ['chochin', 'red'], shapes = ['round'], s = 0.8, rope = KP.woodDeep, glow = 0.55, drop = 0.06 } = {}) {
  const pts = catenary(p0, p1, sag, 24);
  S.tube(pts, 0.012, { color: rope, rough: 0.9, rseg: 4, tseg: 36 });
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const x = lerp(p0[0], p1[0], t);
    const y = lerp(p0[1], p1[1], t) - Math.sin(t * Math.PI) * sag;
    const z = lerp(p0[2], p1[2], t);
    S.push([x, y - drop, z]);
    lantern(S, { shape: shapes[i % shapes.length], skin: skins[i % skins.length], s, glow, hook: 0.08 });
    S.pop();
  }
}

// ---------------------------------------------------------------------------
// 彩旗串
// ---------------------------------------------------------------------------
const BUNTING_COLORS = [KP.coral, KP.butter, KP.cobalt, KP.mint, KP.pink, KP.white, KP.orange, KP.pineGreen];

export function bunting(S, p0, p1, { sag = 0.5, count = 12, colors = BUNTING_COLORS, size = 0.32, rope = KP.woodDeep, sway = 0.6, seed = 1 } = {}) {
  const pts = catenary(p0, p1, sag, 24);
  S.tube(pts, 0.011, { color: rope, rough: 0.9, rseg: 4, tseg: 36 });
  const tri = new THREE.Shape();
  tri.moveTo(-size * 0.5, 0);
  tri.lineTo(size * 0.5, 0);
  tri.lineTo(0, -size * 1.2);
  tri.closePath();
  const dx = p1[0] - p0[0];
  const dz = p1[2] - p0[2];
  const yaw = -Math.atan2(dz, dx);
  const horiz = Math.hypot(dx, dz);
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const x = lerp(p0[0], p1[0], t);
    const y = lerp(p0[1], p1[1], t) - Math.sin(t * Math.PI) * sag;
    const z = lerp(p0[2], p1[2], t);
    const dy = p1[1] - p0[1] - Math.PI * Math.cos(t * Math.PI) * sag;
    const roll = Math.atan2(dy, horiz);
    S.extrude(tri, 0.014, { color: colors[(i + seed) % colors.length], rough: 0.88, sway, curveSeg: 1 }, [x, y, z], [0, yaw, roll, 'YZX']);
  }
}

// ---------------------------------------------------------------------------
// 条纹遮阳篷 + 波浪垂边
// ---------------------------------------------------------------------------
function scallopShape(x0, w, h, n) {
  const sh = new THREE.Shape();
  sh.moveTo(x0, 0);
  sh.lineTo(x0 + w, 0);
  sh.lineTo(x0 + w, -h);
  const sw = w / n;
  for (let k = n - 1; k >= 0; k--) {
    const cx = x0 + (k + 0.5) * sw;
    sh.absarc(cx, -h, sw / 2, 0, Math.PI, true);
  }
  sh.closePath();
  return sh;
}

/** 波浪垂边（门楣、遮阳篷、戏台台口） 原点 = 上沿中点，面朝 +Z */
export function valance(S, w, h, { stripe = 0.3, c1 = KP.coral, c2 = KP.white, scallops = true, depth = 0.04, sway = 0 } = {}) {
  const n = Math.max(1, Math.round(w / stripe));
  const sw = w / n;
  const x0 = 0.5 * sw;
  const sh = scallops ? scallopShape(x0, w, h, n) : (() => {
    const r = new THREE.Shape();
    r.moveTo(x0, 0);
    r.lineTo(x0 + w, 0);
    r.lineTo(x0 + w, -h);
    r.lineTo(x0, -h);
    r.closePath();
    return r;
  })();
  S.extrude(sh, depth, { color: c1, color2: c2, pat: PAT.STRIPE_U, patScale: 1 / (2 * sw), rough: 0.86, curveSeg: 8, sway }, [-(x0 + w / 2), 0, 0]);
  // 垂边上沿的滚边
  S.box(w + 0.04, 0.06, depth + 0.04, { r: 0.02, color: c2 === KP.white ? c1 : c2, rough: 0.8 }, [0, 0, 0]);
}

/** 斜挑遮阳篷 原点 = 贴墙上沿中点 */
export function awning(S, { w = 3, depth = 1.1, slope = 0.38, stripe = 0.32, c1 = KP.coral, c2 = KP.white, valH = 0.3, poles = false, poleH = 2.2 } = {}) {
  const n = Math.max(1, Math.round(w / stripe));
  const sw = w / n;
  const x0 = 0.5 * sw;
  const len = depth / Math.cos(slope);
  const slab = new THREE.Shape();
  slab.moveTo(x0, 0);
  slab.lineTo(x0 + w, 0);
  slab.lineTo(x0 + w, len);
  slab.lineTo(x0, len);
  slab.closePath();
  S.push([0, 0, 0], [Math.PI / 2 + slope, 0, 0]);
  S.extrude(slab, 0.05, { color: c1, color2: c2, pat: PAT.STRIPE_U, patScale: 1 / (2 * sw), rough: 0.86, curveSeg: 1 }, [-(x0 + w / 2), 0, 0]);
  S.pop();
  const yF = -Math.sin(slope) * len;
  const zF = Math.cos(slope) * len;
  S.push([0, yF, zF]);
  valance(S, w, valH, { stripe: sw, c1, c2, depth: 0.035 });
  S.pop();
  // 撑杆
  S.cyl(0.03, 0.03, len, { color: KP.woodDark, seg: 6 }, [-w / 2 + 0.05, yF / 2, zF / 2], [Math.PI / 2 + slope, 0, 0]);
  S.cyl(0.03, 0.03, len, { color: KP.woodDark, seg: 6 }, [w / 2 - 0.05, yF / 2, zF / 2], [Math.PI / 2 + slope, 0, 0]);
  if (poles) {
    for (const sx of [-1, 1]) {
      S.cyl(0.045, 0.05, poleH, { color: KP.woodDark, seg: 8 }, [sx * (w / 2 - 0.08), yF - poleH / 2, zF - 0.05]);
    }
  }
}

// ---------------------------------------------------------------------------
// 窗：钴蓝百叶 + 白框 + 花箱
// ---------------------------------------------------------------------------
export function shutterWindow(S, { w = 1.2, h = 1.6, frame = KP.white, glass = 0x2a4a8a, shutter = KP.cobalt, shutterDeep = KP.cobaltDeep, open = 0.18, sill = true, flowers = true, panesX = 2, panesY = 3, arch = false, seed = 3 } = {}) {
  const r = rng(seed);
  S.box(w, h, 0.06, { r: 0.01, color: glass, color2: frame, pat: PAT.GRID, patScale: panesY, aspect: (panesX / panesY), rough: 0.25 }, [0, 0, -0.03]);
  // 玻璃上一道斜高光（让窗不是死黑）
  S.box(w * 0.18, h * 0.9, 0.01, { r: 0.004, color: 0x7fa7e0, rough: 0.2 }, [-w * 0.18, 0, 0.005], [0, 0, 0.22]);
  const ft = 0.08;
  S.box(w + ft * 2, ft, 0.12, { r: 0.025, color: frame }, [0, h / 2 + ft / 2, 0.03]);
  S.box(w + ft * 2, ft, 0.12, { r: 0.025, color: frame }, [0, -h / 2 - ft / 2, 0.03]);
  S.box(ft, h, 0.12, { r: 0.025, color: frame }, [-w / 2 - ft / 2, 0, 0.03]);
  S.box(ft, h, 0.12, { r: 0.025, color: frame }, [w / 2 + ft / 2, 0, 0.03]);
  // 檐口小楣
  S.box(w + 0.36, 0.1, 0.22, { r: 0.03, color: frame }, [0, h / 2 + 0.16, 0.06]);
  if (arch) {
    S.torus(w * 0.5 + 0.04, 0.045, { color: frame, arc: Math.PI, tseg: 16 }, [0, h / 2, 0.03]);
  }
  // 百叶
  for (const side of [-1, 1]) {
    S.push([side * (w / 2 + ft), 0, 0.06], [0, side < 0 ? open : -open, 0]);
    S.box(w / 2, h, 0.05, { r: 0.015, color: shutter, color2: shutterDeep, pat: PAT.BANDS_V, patScale: Math.round(h / 0.11) }, [side * (w / 4 + 0.01), 0, 0]);
    S.box(w / 2 + 0.02, 0.06, 0.07, { r: 0.02, color: shutter }, [side * (w / 4 + 0.01), h / 2 - 0.03, 0]);
    S.box(w / 2 + 0.02, 0.06, 0.07, { r: 0.02, color: shutter }, [side * (w / 4 + 0.01), -h / 2 + 0.03, 0]);
    S.box(w / 2 + 0.02, 0.05, 0.07, { r: 0.02, color: shutter }, [side * (w / 4 + 0.01), 0, 0]);
    S.pop();
  }
  if (sill) {
    S.box(w + 0.3, 0.08, 0.24, { r: 0.03, color: frame }, [0, -h / 2 - 0.12, 0.1]);
    if (flowers) {
      S.box(w * 0.92, 0.2, 0.2, { r: 0.04, color: KP.terracotta, color2: KP.cream, pat: PAT.BANDS_V, patScale: 1 }, [0, -h / 2 - 0.26, 0.16]);
      const cols = [KP.coral, KP.pink, KP.white, KP.butter, KP.rose];
      const n = Math.max(4, Math.round(w / 0.16));
      for (let i = 0; i < n; i++) {
        const fx = -w * 0.42 + (i / (n - 1)) * w * 0.84;
        S.sphere(0.08 + r() * 0.03, { color: KP.leaf, ws: 8, hs: 6, sway: 0.3 }, [fx, -h / 2 - 0.12, 0.17 + r() * 0.04], null, [1, 0.8, 1]);
        if (r() > 0.25) S.sphere(0.05 + r() * 0.02, { color: cols[i % cols.length], ws: 8, hs: 6, sway: 0.3 }, [fx + (r() - 0.5) * 0.05, -h / 2 - 0.05 + r() * 0.05, 0.22]);
      }
    }
  }
}

/** 宋式直棂 / 方格槅扇窗（钴蓝木格 + 米纸） */
export function latticeWindow(S, { w = 1.6, h = 1.4, frame = KP.cobalt, paper = 0xfff3d6, cells = 5, glow = 0, round = false } = {}) {
  if (round) {
    S.puck(w / 2, 0.06, { color: paper, color2: frame, pat: PAT.GRID, patScale: cells, glow, rough: 0.8, seg: 32 }, [0, 0, -0.02], [Math.PI / 2, 0, 0]);
    S.torus(w / 2 + 0.03, 0.07, { color: frame, tseg: 36 }, [0, 0, 0.02]);
    return;
  }
  S.box(w, h, 0.05, { r: 0.01, color: paper, color2: frame, pat: PAT.GRID, patScale: cells, aspect: w / h, glow, rough: 0.8 }, [0, 0, -0.02]);
  const ft = 0.09;
  S.box(w + ft * 2, ft, 0.1, { r: 0.025, color: frame }, [0, h / 2 + ft / 2, 0.02]);
  S.box(w + ft * 2, ft, 0.1, { r: 0.025, color: frame }, [0, -h / 2 - ft / 2, 0.02]);
  S.box(ft, h, 0.1, { r: 0.025, color: frame }, [-w / 2 - ft / 2, 0, 0.02]);
  S.box(ft, h, 0.1, { r: 0.025, color: frame }, [w / 2 + ft / 2, 0, 0.02]);
}

// ---------------------------------------------------------------------------
// 木构：柱 / 斗拱 / 栏杆
// ---------------------------------------------------------------------------
export function column(S, h, { r = 0.17, color = KP.coral, base = KP.stoneGrey, capital = KP.gold, seg = 16 } = {}) {
  S.puck(r * 1.65, 0.16, { color: base, seg, rough: 0.9 }, [0, 0.08, 0]);
  S.cyl(r * 0.92, r, h - 0.3, { color, seg, rough: 0.6 }, [0, 0.16 + (h - 0.3) / 2, 0]);
  S.torus(r * 0.98, 0.035, { color: capital, metal: 0.5, rough: 0.35, tseg: seg }, [0, h - 0.2, 0], [Math.PI / 2, 0, 0]);
  S.torus(r * 1.02, 0.03, { color: capital, metal: 0.5, rough: 0.35, tseg: seg }, [0, 0.3, 0], [Math.PI / 2, 0, 0]);
}

/** 柱头斗拱（彩画：金斗、青绿拱、钴蓝枋、朱红昂） 原点 = 柱顶 */
export function bracketSet(S, { w = 1.3, depth = 0.5 } = {}) {
  S.box(0.42, 0.18, 0.42, { r: 0.04, color: KP.gold, metal: 0.25, rough: 0.45 }, [0, 0.09, 0]);
  S.box(w, 0.17, depth * 0.62, { r: 0.05, color: KP.teal, color2: KP.white, pat: PAT.CENTER_BAND, aspect: 0.08 }, [0, 0.265, 0]);
  for (const sx of [-1, 1]) {
    S.box(0.24, 0.14, 0.3, { r: 0.035, color: KP.gold, metal: 0.25, rough: 0.45 }, [sx * (w / 2 - 0.12), 0.42, 0]);
    S.box(0.2, 0.1, 0.36, { r: 0.03, color: KP.coral }, [sx * (w / 2 + 0.04), 0.3, 0.02], [0, 0, sx * -0.35]);
  }
  S.box(w * 1.25, 0.15, depth * 0.75, { r: 0.05, color: KP.cobalt, color2: KP.white, pat: PAT.CENTER_BAND, aspect: 0.07 }, [0, 0.565, 0]);
  S.box(0.3, 0.14, 0.34, { r: 0.04, color: KP.gold, metal: 0.25, rough: 0.45 }, [0, 0.42, 0]);
}

/** 寻杖栏杆，沿 X 轴从 x0 到 x1（原点在地面） */
export function railing(S, x0, x1, { h = 0.66, rail = KP.coral, post = KP.coral, cap = KP.gold, baluster = KP.cream, spacing = 0.95 } = {}) {
  const len = x1 - x0;
  const cx = (x0 + x1) / 2;
  S.box(len, 0.07, 0.1, { r: 0.03, color: rail }, [cx, h, 0]);
  S.box(len, 0.06, 0.08, { r: 0.025, color: rail }, [cx, h * 0.42, 0]);
  S.box(len, 0.08, 0.12, { r: 0.03, color: rail }, [cx, 0.04, 0]);
  const n = Math.max(1, Math.round(len / spacing));
  for (let i = 0; i <= n; i++) {
    const x = x0 + (i / n) * len;
    S.box(0.09, h + 0.06, 0.09, { r: 0.03, color: post }, [x, (h + 0.06) / 2, 0]);
    S.sphere(0.065, { color: cap, metal: 0.45, rough: 0.35, ws: 10, hs: 8 }, [x, h + 0.1, 0]);
    if (i < n) {
      const segLen = len / n;
      const bn = Math.max(2, Math.round(segLen / 0.17));
      for (let b = 1; b < bn; b++) {
        const bx = x + (b / bn) * segLen;
        S.cyl(0.018, 0.018, h * 0.42 - 0.08, { color: baluster, seg: 6 }, [bx, 0.08 + (h * 0.42 - 0.08) / 2, 0]);
      }
      // 上段：宋式"卧棂"小方格
      S.box(segLen * 0.7, h * 0.36, 0.03, { r: 0.008, color: KP.cream, color2: rail, pat: PAT.GRID, patScale: 2, aspect: 3 }, [x + segLen / 2, h * 0.71, 0]);
    }
  }
}

// ---------------------------------------------------------------------------
// 曲面筒瓦屋顶（宋式举折 + 翼角起翘）
// ---------------------------------------------------------------------------
function surfaceGeo(nu, nv, fn, flip = false) {
  const pos = [];
  const uv = [];
  const idx = [];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const u = i / nu;
      const v = j / nv;
      const p = fn(u, v);
      pos.push(p[0], p[1], p[2]);
      uv.push(u, v);
    }
  }
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i;
      const b = a + 1;
      const c = a + nu + 2;
      const d = a + nu + 1;
      if (flip) idx.push(a, c, b, a, d, c);
      else idx.push(a, b, c, a, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * 歇山 / 庑殿式正面坡屋顶。原点 = 檐口中心（y=0, z=0 为前檐线）
 * W: 檐口半宽  Rh: 正脊半长  H: 举高  D: 前檐到正脊的进深
 */
export function tiledRoof(S, {
  W = 12.6,
  Rh = 6.4,
  H = 2.9,
  D = 3.2,
  back = 2.6,
  lift = 0.75,
  tile = KP.coral,
  tileDeep = KP.coralDeep,
  tileStep = 0.42,
  ridgeColor = KP.coralDeep,
  soffit = KP.cobalt,
  ornament = KP.gold,
  rafters = true,
  bells = true,
  seed = 7,
} = {}) {
  const r = rng(seed);
  const yAt = (v) => H * Math.pow(v, 1.7);
  const zAt = (v) => -D * v;
  const hwAt = (v) => W + (Rh - W) * v;
  const liftAt = (u, v) => lift * Math.pow(Math.abs(u), 6) * Math.pow(1 - v, 1.6);
  const P = (u, v) => [u * hwAt(v), yAt(v) + liftAt(u, v), zAt(v)];

  // 前坡底瓦面
  S.add(surfaceGeo(64, 14, (u, v) => P(u * 2 - 1, v)), { color: tileDeep, rough: 0.7 });
  // 檐下望板（自下而上可见），刷钴蓝
  S.add(
    surfaceGeo(64, 3, (u, v) => {
      const uu = u * 2 - 1;
      const vv = v * 0.32;
      const p = P(uu, vv);
      return [p[0] * 0.995, p[1] - 0.16 - v * 0.05, p[2] + 0.02];
    }, true),
    { color: soffit, rough: 0.8 }
  );
  // 檐口封檐板
  S.add(
    surfaceGeo(64, 1, (u, v) => {
      const p = P(u * 2 - 1, 0);
      return [p[0], p[1] - v * 0.18, p[2] + 0.02];
    }, true),
    { color: KP.cream, rough: 0.8 }
  );
  // 后坡 + 两山坡（双面缠绕，任何角度都不会漏底）
  const backAt = (uu, v) => [uu * lerp(Rh, W * 0.92, v), H - (H * 0.85) * Math.pow(v, 1.2), -D - back * v];
  for (const flip of [false, true]) {
    S.add(surfaceGeo(32, 6, (u, v) => backAt(u * 2 - 1, v), flip), { color: tileDeep, rough: 0.75 });
    for (const sgn of [-1, 1]) {
      S.add(
        surfaceGeo(8, 8, (u, v) => {
          const front = P(sgn, v);
          const bk = backAt(sgn, 1 - v);
          return [lerp(front[0], bk[0], u), lerp(front[1], bk[1], u), lerp(front[2], bk[2], u)];
        }, flip),
        { color: tileDeep, rough: 0.75 }
      );
    }
  }

  // 筒瓦垄
  for (let x = -W + tileStep * 0.5; x <= W - tileStep * 0.4; x += tileStep) {
    const ax = Math.abs(x);
    const vmax = ax <= Rh ? 1 : (W - ax) / (W - Rh);
    if (vmax < 0.05) continue;
    const pts = [];
    const n = Math.max(3, Math.round(12 * vmax));
    for (let k = 0; k <= n; k++) {
      const v = (k / n) * vmax * 0.985;
      const u = x / hwAt(v);
      const p = P(u, v);
      pts.push([p[0], p[1] + 0.07, p[2] + 0.01]);
    }
    const shade = r() < 0.3 ? KP.coralLight : tile;
    S.tube(pts, 0.11, { color: shade, rough: 0.55, rseg: 6, tseg: n * 2 });
    // 瓦当
    const p0 = P(x / W, 0);
    const p1 = P(x / hwAt(0.04), 0.04);
    const dir = [p0[0] - p1[0], p0[1] - p1[1], p0[2] - p1[2]];
    S.puck(0.13, 0.07, { color: KP.coralDeep, rough: 0.5, seg: 12, bevel: 0.025 }, [p0[0], p0[1] + 0.07, p0[2] + 0.03], eulerFromDir(dir));
    S.sphere(0.04, { color: ornament, metal: 0.4, rough: 0.35, ws: 8, hs: 6 }, [p0[0], p0[1] + 0.06, p0[2] + 0.08]);
  }

  // 垂脊 / 戗脊
  for (const sgn of [-1, 1]) {
    const pts = [];
    for (let k = 0; k <= 14; k++) {
      const v = k / 14;
      const p = P(sgn, v);
      pts.push([p[0] - sgn * 0.05, p[1] + 0.16, p[2]]);
    }
    S.tube(pts, 0.16, { color: ridgeColor, rough: 0.5, rseg: 8, tseg: 40 });
    // 翼角卷草 + 走兽
    const tip = P(sgn, 0);
    S.torus(0.22, 0.07, { color: ornament, metal: 0.45, rough: 0.35, arc: Math.PI * 1.3, tseg: 14 }, [tip[0] + sgn * 0.12, tip[1] + 0.42, tip[2] + 0.05], [0, 0, sgn > 0 ? -0.4 : Math.PI + 0.4]);
    for (let k = 1; k <= 3; k++) {
      const p = P(sgn, k * 0.09);
      S.sphere(0.1, { color: KP.coralDeep, ws: 8, hs: 6 }, [p[0] - sgn * 0.05, p[1] + 0.36, p[2]], null, [1, 1.2, 1]);
      S.sphere(0.05, { color: ornament, metal: 0.4, ws: 8, hs: 6 }, [p[0] - sgn * 0.05, p[1] + 0.52, p[2] + 0.04]);
    }
    if (bells) {
      S.cyl(0.01, 0.01, 0.4, { color: KP.black, seg: 4 }, [tip[0], tip[1] - 0.2, tip[2] + 0.05]);
      S.lathe([[0.0, 0.0], [0.11, 0.0], [0.1, 0.06], [0.07, 0.2], [0.03, 0.25], [0.0, 0.26]], { color: ornament, metal: 0.5, rough: 0.3, seg: 10 }, [tip[0], tip[1] - 0.68, tip[2] + 0.05]);
    }
  }

  // 正脊 + 鸱吻 + 宝珠
  const ridgeY = H + 0.16;
  const ridgeZ = -D;
  S.box(Rh * 2 + 0.4, 0.44, 0.5, { r: 0.12, color: ridgeColor, rough: 0.5 }, [0, ridgeY + 0.1, ridgeZ]);
  S.box(Rh * 2 + 0.2, 0.1, 0.54, { r: 0.04, color: KP.cream, color2: KP.cobalt, pat: PAT.DOTS_SMALL, patScale: 2, aspect: 18 }, [0, ridgeY - 0.02, ridgeZ]);
  for (const sgn of [-1, 1]) {
    S.push([sgn * (Rh + 0.15), ridgeY + 0.3, ridgeZ], [0, 0, 0], [sgn, 1, 1]);
    S.puck(0.26, 0.5, { color: ornament, metal: 0.45, rough: 0.35, seg: 14 }, [0, 0.1, 0], [0, 0, 0]);
    S.torus(0.32, 0.12, { color: ornament, metal: 0.45, rough: 0.35, arc: Math.PI * 1.15, tseg: 16 }, [-0.1, 0.55, 0], [0, 0, -0.2]);
    S.sphere(0.12, { color: KP.coral, ws: 10, hs: 8 }, [-0.38, 0.62, 0]);
    S.cone(0.09, 0.32, { color: ornament, metal: 0.4, seg: 8 }, [0.12, 0.95, 0], [0, 0, -0.4]);
    S.pop();
  }
  S.puck(0.22, 0.12, { color: ornament, metal: 0.5, rough: 0.3, seg: 14 }, [0, ridgeY + 0.38, ridgeZ]);
  S.sphere(0.26, { color: ornament, metal: 0.55, rough: 0.28, ws: 16, hs: 12 }, [0, ridgeY + 0.66, ridgeZ]);
  S.cone(0.12, 0.38, { color: KP.coral, seg: 10 }, [0, ridgeY + 1.02, ridgeZ]);

  // 檐椽头（青绿彩画）
  if (rafters) {
    for (let x = -W + 0.4; x <= W - 0.4; x += 0.34) {
      const u = x / W;
      const p = P(u, 0);
      S.cyl(0.06, 0.06, 0.55, { color: KP.teal, seg: 8 }, [p[0], p[1] - 0.27, p[2] - 0.22], [Math.PI / 2 - 0.25, 0, 0]);
      S.puck(0.066, 0.03, { color: KP.white, color2: KP.cobalt, pat: PAT.CENTER_BAND, aspect: 0.25, seg: 10, bevel: 0.01 }, [p[0], p[1] - 0.2, p[2] + 0.04], [Math.PI / 2 - 0.25, 0, 0]);
    }
  }
}

/** 侧檐小披檐（腰檐） 原点 = 檐根中点，向 dir(-1/1) 外挑 */
export function sideEave(S, { len = 4.8, out = 1.4, drop = 0.35, dir = 1, tile = KP.coral, tileDeep = KP.coralDeep } = {}) {
  const slope = Math.atan2(drop, out);
  const L = Math.hypot(out, drop);
  S.push([dir * out / 2, -drop / 2, 0], [0, 0, -dir * slope]);
  S.box(L + 0.1, 0.12, len, { r: 0.04, color: tileDeep }, [0, 0, 0]);
  const n = Math.round(len / 0.4);
  for (let i = 0; i <= n; i++) {
    const z = -len / 2 + (i / n) * len;
    S.cyl(0.09, 0.09, L, { color: tile, seg: 6 }, [0, 0.08, z], [0, 0, Math.PI / 2]);
    S.puck(0.1, 0.05, { color: KP.coralDeep, seg: 10, bevel: 0.02 }, [dir * L / 2, 0.08, z], [0, 0, Math.PI / 2]);
  }
  S.pop();
}

// ---------------------------------------------------------------------------
// 植物：云片松 / 樱花 / 圆树 / 盆栽
// ---------------------------------------------------------------------------
function blob(S, r, color, pos, scl, { sway = 0.35, color2, pat = PAT.SPRINKLE, patScale = 5 } = {}) {
  S.sphere(r, { color, color2: color2 ?? color, pat, patScale, ws: 14, hs: 10, rough: 0.95, sway }, pos, null, scl);
}

/** 参考图里的蓝 / 绿云片造型松（niwaki） 原点 = 树根 */
export function cloudPine(S, { h = 4.5, colorA = KP.pineBlue, colorB = KP.pineGreen, seed = 11, padScale = 1, trunk = KP.woodDark } = {}) {
  const r = rng(seed);
  const pts = [[0, 0, 0]];
  let x = 0;
  for (let i = 1; i <= 5; i++) {
    x += (r() - 0.5) * 0.7;
    pts.push([x, (i / 5) * h, (r() - 0.5) * 0.3]);
  }
  S.tube(pts, 0.13 * padScale, { color: trunk, rough: 0.9, rseg: 7, tseg: 24 });
  S.puck(0.3 * padScale, 0.12, { color: trunk, seg: 10 }, [0, 0.05, 0]);
  const pads = 4 + Math.floor(r() * 2);
  for (let i = 0; i < pads; i++) {
    const t = 0.35 + (i / (pads - 1)) * 0.65;
    const base = pts[Math.min(5, Math.round(t * 5))];
    const side = i % 2 === 0 ? -1 : 1;
    const px = base[0] + side * (0.45 + r() * 0.6) * padScale * (i === pads - 1 ? 0 : 1);
    const py = t * h + 0.1;
    const pz = (r() - 0.5) * 0.4;
    S.tube([[base[0], py - 0.25, base[2]], [(base[0] + px) / 2, py - 0.1, pz * 0.5], [px, py, pz]], 0.06 * padScale, { color: trunk, rseg: 5, tseg: 6 });
    const col = i % 2 === 0 ? colorA : colorB;
    const lighter = new THREE.Color(col).lerp(new THREE.Color(0xffffff), 0.25).getHex();
    const sc = (0.9 + r() * 0.5) * padScale * (i === pads - 1 ? 0.75 : 1);
    blob(S, 0.62 * sc, col, [px, py, pz], [1.35, 0.5, 1.0], { color2: lighter });
    blob(S, 0.45 * sc, col, [px + 0.55 * sc, py - 0.05, pz + 0.1], [1.2, 0.45, 1.0], { color2: lighter });
    blob(S, 0.42 * sc, col, [px - 0.5 * sc, py - 0.04, pz - 0.05], [1.2, 0.45, 1.0], { color2: lighter });
    blob(S, 0.36 * sc, col, [px + 0.1, py + 0.18 * sc, pz], [1.3, 0.5, 1.0], { color2: lighter });
  }
}

/** 樱花 / 梅树 */
export function blossomTree(S, { h = 3.6, color = KP.blossom, color2 = KP.rose, seed = 5, spread = 1.4 } = {}) {
  const r = rng(seed);
  S.tube([[0, 0, 0], [0.1, h * 0.4, 0], [-0.15, h * 0.7, 0.05]], 0.12, { color: KP.woodDeep, rseg: 7, tseg: 12 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + r();
    S.tube([[0, h * 0.5, 0], [Math.cos(a) * spread * 0.5, h * 0.72, Math.sin(a) * 0.4], [Math.cos(a) * spread, h * 0.85, Math.sin(a) * 0.6]], 0.05, { color: KP.woodDeep, rseg: 5, tseg: 8 });
  }
  for (let i = 0; i < 11; i++) {
    const a = r() * Math.PI * 2;
    const rr = r() * spread;
    blob(S, 0.45 + r() * 0.35, i % 3 === 0 ? 0xfad3de : color, [Math.cos(a) * rr, h * (0.78 + r() * 0.3), Math.sin(a) * rr * 0.6], [1, 0.85, 1], { color2: color2, pat: PAT.DOTS_SMALL, patScale: 7 });
  }
}

/** 远山上的棒棒糖圆树 */
export function roundTree(S, { h = 1.2, r = 0.55, color = KP.leaf, trunk = KP.woodDark } = {}) {
  S.cyl(0.07, 0.09, h, { color: trunk, seg: 6 }, [0, h / 2, 0]);
  S.sphere(r, { color, ws: 12, hs: 9, rough: 0.95 }, [0, h + r * 0.7, 0], null, [1, 1.1, 1]);
}

/** 盆栽小云松（室内） */
export function bonsai(S, { s = 1, pot = KP.cobalt, seed = 9 } = {}) {
  S.lathe([[0.0, 0], [0.22, 0], [0.26, 0.04], [0.3, 0.26], [0.33, 0.3], [0.0, 0.3]].map(([a, b]) => [a * s, b * s]), { color: pot, color2: KP.white, pat: PAT.BANDS_V, patScale: 2, rough: 0.35, seg: 16 });
  S.push([0, 0.28 * s, 0], null, s * 0.32);
  cloudPine(S, { h: 2.4, seed, padScale: 0.9 });
  S.pop();
}

/** 花盆（蓝白瓷盆 + 红花） */
export function flowerPot(S, { s = 1, pot = KP.cobalt, flower = KP.coral, seed = 4 } = {}) {
  const r = rng(seed);
  S.lathe([[0.0, 0], [0.17, 0], [0.2, 0.05], [0.24, 0.32], [0.27, 0.36], [0.0, 0.36]].map(([a, b]) => [a * s, b * s]), { color: KP.white, color2: pot, pat: PAT.STRIPE_V, patScale: 3, rough: 0.35, seg: 16 });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    S.sphere(0.12 * s, { color: KP.leaf, ws: 8, hs: 6, sway: 0.25 }, [Math.cos(a) * 0.13 * s, 0.42 * s + r() * 0.08 * s, Math.sin(a) * 0.1 * s], null, [1, 0.7, 1]);
  }
  for (let i = 0; i < 5; i++) {
    const a = r() * Math.PI * 2;
    S.sphere(0.065 * s, { color: i % 2 ? flower : KP.white, ws: 8, hs: 6, sway: 0.25 }, [Math.cos(a) * 0.12 * s, 0.55 * s + r() * 0.06 * s, Math.sin(a) * 0.1 * s + 0.04 * s]);
  }
}

// ---------------------------------------------------------------------------
// 陶瓷 / 器皿 / 水果
// ---------------------------------------------------------------------------
export function bowl(S, { r = 0.22, color = KP.lilac, color2 = KP.white, pat = PAT.BANDS_V, patScale = 2, foot = true } = {}) {
  const prof = [[0.0, 0.0], [0.45, 0.0], [0.5, 0.06], [0.42, 0.08], [0.7, 0.3], [0.95, 0.62], [1.0, 0.7], [0.93, 0.7], [0.88, 0.62], [0.0, 0.3]].map(([a, b]) => [a * r, b * r]);
  S.lathe(prof, { color, color2, pat, patScale, rough: 0.3, seg: 20 });
}

export function vase(S, { h = 0.6, r = 0.2, color = KP.cobalt, color2 = KP.white, pat = PAT.BANDS_V, patScale = 3, shape = 'meiping' } = {}) {
  let prof;
  if (shape === 'jar') {
    prof = [[0, 0], [0.55, 0], [0.8, 0.15], [1.0, 0.45], [0.92, 0.75], [0.6, 0.92], [0.55, 1.0], [0.6, 1.02], [0, 1.02]];
  } else if (shape === 'ewer') {
    prof = [[0, 0], [0.6, 0], [0.9, 0.2], [1.0, 0.45], [0.75, 0.7], [0.35, 0.82], [0.3, 1.0], [0.38, 1.05], [0, 1.05]];
  } else {
    prof = [[0, 0], [0.5, 0], [0.55, 0.1], [0.72, 0.45], [1.0, 0.75], [0.8, 0.9], [0.3, 0.95], [0.3, 1.02], [0.36, 1.05], [0, 1.05]];
  }
  S.lathe(prof.map(([a, b]) => [a * r, b * h]), { color, color2, pat, patScale, rough: 0.28, seg: 20 });
}

export function plateDisc(S, { r = 0.3, color = KP.white, color2 = KP.cobalt } = {}) {
  S.lathe([[0, 0], [0.7, 0], [0.75, 0.03], [1.0, 0.1], [0.97, 0.12], [0.7, 0.06], [0, 0.05]].map(([a, b]) => [a * r, b * r]), { color, color2, pat: PAT.BANDS_V, patScale: 2, rough: 0.3, seg: 22 });
}

export function teapot(S, { s = 1, color = KP.white, color2 = KP.cobalt } = {}) {
  S.lathe([[0, 0], [0.1, 0], [0.16, 0.05], [0.18, 0.12], [0.15, 0.2], [0.08, 0.23], [0, 0.24]].map(([a, b]) => [a * s, b * s]), { color, color2, pat: PAT.DOTS_SMALL, patScale: 6, aspect: 2, rough: 0.3, seg: 18 });
  S.sphere(0.03 * s, { color: color2, ws: 8, hs: 6 }, [0, 0.26 * s, 0]);
  S.tube([[0.15 * s, 0.1 * s, 0], [0.24 * s, 0.14 * s, 0], [0.28 * s, 0.22 * s, 0]], 0.022 * s, { color, rseg: 6, tseg: 8 });
  S.torus(0.07 * s, 0.015 * s, { color, arc: Math.PI, tseg: 10 }, [-0.17 * s, 0.13 * s, 0], [0, 0, Math.PI / 2]);
}

export function fruitPile(S, { kind = 'orange', count = 9, r = 0.11, spread = 0.36, seed = 2 } = {}) {
  const rr = rng(seed);
  const col = kind === 'lemon' ? KP.lemon : kind === 'peach' ? 0xf7a48a : kind === 'apple' ? KP.red : KP.orange;
  let i = 0;
  for (let layer = 0; layer < 3 && i < count; layer++) {
    const n = Math.max(1, Math.round((3 - layer) * 2.2));
    for (let k = 0; k < n && i < count; k++, i++) {
      const a = (k / n) * Math.PI * 2 + layer;
      const d = spread * (1 - layer * 0.45) * (n > 1 ? 1 : 0);
      S.sphere(r * (0.9 + rr() * 0.2), { color: col, color2: new THREE.Color(col).multiplyScalar(0.85).getHex(), pat: PAT.SPRINKLE, patScale: 14, ws: 10, hs: 8, rough: 0.5 }, [Math.cos(a) * d * 0.5, r + layer * r * 1.5, Math.sin(a) * d * 0.35], null, kind === 'lemon' ? [1.25, 1, 1] : null);
    }
  }
}

export function basket(S, { w = 0.7, h = 0.32, d = 0.5, color = KP.honey } = {}) {
  S.box(w, h, d, { r: 0.08, color, color2: color, pat: PAT.WEAVE, patScale: 7, aspect: w / h }, [0, h / 2, 0]);
  S.torus(Math.min(w, d) * 0.45, 0.025, { color: KP.woodDark, arc: Math.PI, tseg: 12 }, [0, h, 0], [0, 0, 0]);
}

// ---------------------------------------------------------------------------
// 街景：房屋立面、市集摊位
// ---------------------------------------------------------------------------
/** 参考图同款：奶油黄墙 + 钴蓝百叶 + 珊瑚红瓦的小楼 原点 = 地面中心，面朝 +Z */
export function house(S, {
  w = 6,
  h = 6.5,
  d = 4,
  wall = KP.wallYellow,
  trim = KP.white,
  shutter = KP.cobalt,
  roof = KP.coral,
  roofDeep = KP.coralDeep,
  floors = 2,
  cols = 2,
  door = true,
  balcony = false,
  chimney = true,
  seed = 21,
  awningColors = null,
} = {}) {
  const r = rng(seed);
  S.box(w, h, d, { r: 0.08, color: wall, rough: 0.9 }, [0, h / 2, -d / 2]);
  S.box(w + 0.1, 0.5, d + 0.1, { r: 0.06, color: trim, rough: 0.85 }, [0, 0.25, -d / 2]);
  S.box(w + 0.16, 0.18, d + 0.16, { r: 0.05, color: trim }, [0, h - 0.09, -d / 2]);
  const fh = (h - 0.6) / floors;
  for (let f = 0; f < floors; f++) {
    const cy = 0.6 + fh * (f + 0.55);
    for (let c = 0; c < cols; c++) {
      const cx = -w / 2 + (w / cols) * (c + 0.5);
      if (f === 0 && door && c === Math.floor(cols / 2)) {
        S.box(1.0, 1.9, 0.08, { r: 0.04, color: shutter, color2: KP.cobaltDeep, pat: PAT.BANDS_V, patScale: 6 }, [cx, 0.95 + 0.25, 0.02]);
        S.torus(0.5, 0.06, { color: trim, arc: Math.PI, tseg: 14 }, [cx, 2.15, 0.04]);
        if (awningColors) {
          S.push([cx, 2.55, 0.05]);
          awning(S, { w: 1.7, depth: 0.7, c1: awningColors[0], c2: awningColors[1], stripe: 0.24, valH: 0.2 });
          S.pop();
        }
        continue;
      }
      S.push([cx, cy, 0.0]);
      shutterWindow(S, { w: 0.85, h: Math.min(1.3, fh * 0.55), shutter, frame: trim, seed: seed + f * 7 + c, flowers: r() > 0.35, open: 0.12 + r() * 0.2 });
      S.pop();
    }
    if (balcony && f > 0) {
      S.box(w * 0.8, 0.12, 0.8, { r: 0.04, color: trim }, [0, 0.6 + fh * f + 0.06, 0.4]);
      S.push([0, 0.6 + fh * f + 0.1, 0.75]);
      railing(S, -w * 0.4, w * 0.4, { h: 0.5, rail: shutter, post: shutter, cap: KP.white, spacing: 0.7 });
      S.pop();
    }
  }
  // 两坡屋顶
  const rh = Math.min(2.2, w * 0.32);
  const half = d / 2 + 0.45;
  const slopeLen = Math.hypot(half, rh);
  const ang = Math.atan2(rh, half);
  for (const sz of [-1, 1]) {
    S.push([0, h + rh / 2, -d / 2 + sz * half / 2], [sz * ang, 0, 0]);
    S.box(w + 0.7, 0.16, slopeLen + 0.1, { r: 0.05, color: roofDeep }, [0, 0, 0]);
    const n = Math.round((w + 0.6) / 0.36);
    for (let i = 0; i <= n; i++) {
      const x = -(w + 0.6) / 2 + (i / n) * (w + 0.6);
      S.cyl(0.085, 0.085, slopeLen + 0.08, { color: r() < 0.25 ? KP.coralLight : roof, seg: 6 }, [x, 0.1, 0], [Math.PI / 2, 0, 0]);
    }
    S.pop();
  }
  // 山墙
  const gable = new THREE.Shape();
  gable.moveTo(-half + 0.45, 0);
  gable.lineTo(half - 0.45, 0);
  gable.lineTo(0, rh - 0.1);
  gable.closePath();
  for (const sx of [-1, 1]) {
    S.extrude(gable, 0.12, { color: wall, rough: 0.9 }, [sx * (w / 2 - 0.06), h, -d / 2], [0, Math.PI / 2, 0]);
  }
  S.box(w + 0.8, 0.2, 0.26, { r: 0.08, color: roofDeep }, [0, h + rh + 0.04, -d / 2]);
  if (chimney) {
    S.box(0.5, 1.0, 0.5, { r: 0.05, color: KP.cream }, [w * 0.25, h + rh * 0.6 + 0.4, -d / 2 - 0.4]);
    S.box(0.62, 0.14, 0.62, { r: 0.04, color: KP.coralDeep }, [w * 0.25, h + rh * 0.6 + 0.95, -d / 2 - 0.4]);
    S.cyl(0.09, 0.09, 0.3, { color: KP.terracotta, seg: 8 }, [w * 0.25 - 0.12, h + rh * 0.6 + 1.15, -d / 2 - 0.4]);
    S.cyl(0.09, 0.09, 0.3, { color: KP.terracotta, seg: 8 }, [w * 0.25 + 0.12, h + rh * 0.6 + 1.15, -d / 2 - 0.4]);
  }
}

/** 市集摊位：条纹篷 + 条纹桌裙 + 货品 原点 = 地面中心 */
export function marketStall(S, { w = 3, c1 = KP.coral, c2 = KP.white, cloth = KP.cobalt, goods = 'fruit', seed = 31, sign = true } = {}) {
  const r = rng(seed);
  const tableH = 0.9;
  S.box(w, 0.1, 1.0, { r: 0.03, color: KP.woodLight }, [0, tableH, 0]);
  S.box(w, tableH - 0.1, 0.9, { r: 0.04, color: KP.white, color2: cloth, pat: PAT.STRIPE_V, patScale: 4 }, [0, (tableH - 0.1) / 2, 0.02]);
  for (const sx of [-1, 1]) {
    S.box(0.1, 2.6, 0.1, { r: 0.03, color: KP.woodDark }, [sx * (w / 2 - 0.08), 1.3, -0.4]);
    S.box(0.09, 2.2, 0.09, { r: 0.03, color: KP.woodDark }, [sx * (w / 2 - 0.08), 1.1, 0.45]);
  }
  S.push([0, 2.65, -0.45]);
  awning(S, { w: w + 0.3, depth: 1.25, slope: 0.32, c1, c2, stripe: 0.3, valH: 0.26 });
  S.pop();
  if (goods === 'fruit') {
    for (let i = 0; i < 3; i++) {
      S.push([-w / 3 + (i * w) / 3, tableH + 0.05, 0.1]);
      basket(S, { w: 0.62, h: 0.2, d: 0.48, color: KP.honey });
      S.push([0, 0.12, 0]);
      fruitPile(S, { kind: ['orange', 'lemon', 'peach'][i % 3], count: 8, seed: seed + i });
      S.pop();
      S.pop();
    }
  } else if (goods === 'pottery') {
    const cols = [KP.lilac, KP.coral, KP.mint, KP.butter, KP.cobalt, KP.pink];
    for (let i = 0; i < 6; i++) {
      S.push([-w / 2 + 0.3 + (i / 5) * (w - 0.6), tableH + 0.05, 0.1 + (i % 2) * 0.15]);
      if (i % 2 === 0) vase(S, { h: 0.5 + r() * 0.3, r: 0.16, color: cols[i % cols.length], color2: KP.white, shape: i % 4 === 0 ? 'jar' : 'meiping' });
      else bowl(S, { r: 0.2, color: cols[i % cols.length], color2: KP.white });
      S.pop();
    }
  } else if (goods === 'flowers') {
    for (let i = 0; i < 4; i++) {
      S.push([-w / 2 + 0.4 + (i / 3) * (w - 0.8), tableH + 0.05, 0.1]);
      flowerPot(S, { s: 1.1, pot: [KP.cobalt, KP.coral, KP.teal, KP.purple][i], flower: [KP.coral, KP.butter, KP.pink, KP.white][i], seed: seed + i });
      S.pop();
    }
  } else if (goods === 'lanterns') {
    for (let i = 0; i < 5; i++) {
      S.push([-w / 2 + 0.3 + (i / 4) * (w - 0.6), 2.3, 0.3]);
      lantern(S, { shape: ['round', 'cyl', 'gourd'][i % 3], skin: ['red', 'blueStripe', 'gourd', 'chochin', 'greenStripe'][i], s: 0.7, glow: 0.4 });
      S.pop();
    }
  }
  if (sign) {
    S.puck(0.32, 0.06, { color: KP.white, color2: c1, pat: PAT.CENTER_BAND, aspect: 0.2, seg: 20 }, [w / 2 + 0.2, 2.0, 0.5], [Math.PI / 2, 0, 0]);
    S.torus(0.33, 0.035, { color: c1, tseg: 20 }, [w / 2 + 0.2, 2.0, 0.53]);
  }
}

/** 汴河木栈道 / 码头灯柱 */
export function lampPost(S, { h = 2.6, skin = 'chochin' } = {}) {
  S.puck(0.16, 0.12, { color: KP.stoneGrey, seg: 10 }, [0, 0.06, 0]);
  S.cyl(0.05, 0.06, h, { color: KP.woodDark, seg: 8 }, [0, h / 2, 0]);
  S.box(0.6, 0.06, 0.06, { r: 0.02, color: KP.woodDark }, [0.25, h - 0.05, 0]);
  S.push([0.5, h - 0.08, 0]);
  lantern(S, { shape: 'round', skin, s: 0.75, glow: 0.6 });
  S.pop();
}
