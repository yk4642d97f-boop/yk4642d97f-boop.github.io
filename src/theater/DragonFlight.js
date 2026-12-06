import * as THREE from 'three';
import { KP, PAT, Sculptor, createKitMaterial } from '../art/ClayKit.js';
import { createSteamPuffTexture } from '../world/ProceduralTextures.js';

/**
 * 画龙点睛 · 破壁飞去（典出唐·张彦远《历代名画记》：张僧繇画龙不点睛，点之即雷电破壁，乘云上天）
 *
 * 鱼龙灯市里那盏"鳌山龙头主灯"一被点睛，就活成一条真龙 —— 一条会发光的丝绢灯笼龙：
 *  - 龙身是一整条连续的蛇身（不是一节一节的饼），每帧沿飞行路径重新弯折；
 *    金色绢面上画着鳞，竹篾骨架一圈圈透出来，灯火从里往外透亮，像舞龙灯却真的活了。
 *  - 朱红火焰背鳍、鹿角、长须（会随风飘的两条绸带）、四爪、肘火、火焰尾鳍；前面引着一颗火珠（龙戏珠）。
 *  - 它从画里背景壁画中抽身而出（画中画），穿过画面玻璃破画而出，前低后高地绕着四扇屏风兜一整圈，
 *    最后一头扎回画中，龙身一寸一寸没入壁画。热菜一直嵌在它的眼里，当了一回龙睛。
 *  - 壁画之后的那一截龙身每帧都被"收"到穿过壁画的那一点上（看不见），所以龙身真的是从画里抽出来的。
 */

const RINGS = 168;
const RADIAL = 20;
const BODY_LEN = 34;
const LEAF_HEAD_SCALE = 1.25;
const FLIGHT_HEAD_SCALE = 1.62;
const HEAD_NECK = 1.05; // 头组原点到颈接口（头局部单位）
const MURAL_Z = -2.2; // 屏风局部：背景壁画所在平面
const GLASS_Z = 2.4; // 屏风局部：画面（霜纸 / 玻璃）所在平面
const UP = new THREE.Vector3(0, 1, 0);

/** 头局部（模型朝 +X、上 +Y，+Z 为前眼一侧）里两只眼的中心 */
export const DRAGON_EYE_LOCAL = new THREE.Vector3(0.74, 0.44, 0.58);
export const DRAGON_EYE_OUT = new THREE.Vector3(0.32, 0.12, 0.94).normalize();
export { LEAF_HEAD_SCALE };

const sm = (t) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

function eulerFromUp(dir) {
  const q = new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize());
  const e = new THREE.Euler().setFromQuaternion(q);
  return [e.x, e.y, e.z];
}

/** 让形状的 +Y 指向 up、+X 贴着 side 的旋转（Euler） */
function basisEuler(up, side) {
  const y = up.clone().normalize();
  const x = side.clone().addScaledVector(y, -side.dot(y));
  if (x.lengthSq() < 1e-6) x.set(1, 0, 0).addScaledVector(y, -y.x);
  x.normalize();
  const z = new THREE.Vector3().crossVectors(x, y);
  const e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  return [e.x, e.y, e.z];
}

/** 一舌火焰的剪影（XY 平面，底在原点、尖朝 +Y，尖端向 +X 卷） */
function flameShape(w = 0.5, h = 1.4, curl = 0.35) {
  const s = new THREE.Shape();
  s.moveTo(-w * 0.5, 0);
  s.bezierCurveTo(-w * 0.62, h * 0.42, -w * 0.12 + curl * 0.35, h * 0.72, curl, h);
  s.bezierCurveTo(w * 0.12 + curl * 0.25, h * 0.62, w * 0.72, h * 0.36, w * 0.5, 0);
  s.quadraticCurveTo(0, -w * 0.16, -w * 0.5, 0);
  return s;
}

/** 在 pos 处放一舌火焰：尖朝 up，面贴 side，厚 depth */
function flame(S, pos, up, side, { w = 0.5, h = 1.4, curl = 0.35, depth = 0.07, color = KP.red, color2 = KP.gold, glow = 0.35, sway = 0.5 } = {}) {
  S.extrude(flameShape(w, h, curl), depth, { color, color2, pat: PAT.NONE, glow, rough: 0.55, curveSeg: 10, sway }, pos, basisEuler(up, side));
}

// ---------------------------------------------------------------------------
// 造型
// ---------------------------------------------------------------------------

/** 龙头（朝 +X）。灯市画里的龙头灯与飞出来的真龙共用同一份造型，点睛前后无缝衔接。 */
export function sculptDragonHead(S) {
  const GOLD = 0xf3a92c;
  const DEEP = 0xd9601c;
  const RED = 0xd9361f;
  const ORANGE = 0xf27d22;
  const CORAL = KP.coral;
  const CREAM = 0xfbe7b4;
  const IVORY = 0xf6e2b0;
  const WHITE = KP.white;
  const INK = KP.ink;
  const skin = { color: GOLD, color2: 0xe8902a, pat: PAT.DOTS, patScale: 6.5, glow: 0.12, rough: 0.48 };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  // 颅 + 额峰（"王"字额）
  S.sphere(0.95, { ...skin, ws: 30, hs: 22 }, [0, 0.12, 0], null, [1.16, 0.86, 0.94]);
  S.sphere(0.46, { color: DEEP, color2: RED, pat: PAT.STRIPE_V, patScale: 5, glow: 0.12, ws: 18, hs: 12 }, [0.36, 0.7, 0], null, [1.4, 0.42, 0.78]);
  // 上颌：由宽到窄，两团叠出吻部的起伏
  S.sphere(0.62, { ...skin, patScale: 6.5, ws: 24, hs: 16 }, [1.08, 0.04, 0], null, [1.3, 0.62, 0.98]);
  S.sphere(0.52, { ...skin, patScale: 6.5, ws: 22, hs: 14 }, [1.82, 0.04, 0], null, [1.12, 0.6, 0.86]);
  // 红唇线
  for (const sz of [-1, 1]) S.tube([[0.62, -0.22, sz * 0.55], [1.3, -0.3, sz * 0.52], [1.98, -0.24, sz * 0.42], [2.36, -0.02, sz * 0.3]], 0.065, { color: RED, glow: 0.15, rseg: 6 });
  // 如意鼻：一大团上翘的鼻头 + 两道鼻卷 + 鼻孔
  S.sphere(0.44, { color: CORAL, color2: RED, pat: PAT.CENTER_BAND, aspect: 0.25, glow: 0.14, ws: 20, hs: 16 }, [2.34, 0.28, 0], null, [0.76, 0.8, 1.32]);
  for (const sz of [-1, 1]) {
    S.torus(0.2, 0.06, { color: GOLD, glow: 0.15, tseg: 16, arc: Math.PI * 1.4 }, [2.46, 0.5, sz * 0.3], [0, sz * 0.5, 0.5]);
    S.sphere(0.1, { color: INK, ws: 8, hs: 6 }, [2.7, 0.24, sz * 0.24]);
  }
  // 上牙 + 弯獠牙
  for (const sz of [-1, 1]) {
    for (let k = 0; k < 6; k++) S.cone(0.055, 0.2, { color: WHITE, seg: 6 }, [0.82 + k * 0.24, -0.34, sz * (0.46 - k * 0.025)], [Math.PI, 0, 0]);
    S.tube([[2.02, -0.25, sz * 0.36], [2.12, -0.56, sz * 0.4], [2.02, -0.8, sz * 0.36]], 0.06, { color: WHITE, rseg: 6 });
  }
  // 口腔：灯火从喉中透出
  S.box(1.45, 0.48, 0.74, { r: 0.22, color: RED, glow: 0.75 }, [1.05, -0.46, 0], [0, 0, -0.16]);
  // 下颌（张口）+ 下牙 + 火焰须髯
  S.push([0.4, -0.42, 0], [0, 0, -0.32]);
  S.sphere(0.5, { color: CREAM, color2: GOLD, pat: PAT.STRIPE_U, patScale: 7, glow: 0.1, ws: 20, hs: 12 }, [0.95, -0.1, 0], null, [1.85, 0.34, 0.92]);
  for (const sz of [-1, 1]) {
    for (let k = 0; k < 5; k++) S.cone(0.05, 0.18, { color: WHITE, seg: 6 }, [0.5 + k * 0.26, 0.1, sz * 0.34]);
    S.cone(0.08, 0.38, { color: WHITE, seg: 8 }, [1.66, 0.12, sz * 0.28]);
  }
  // 须髯：三缕乳白，顺着下颌往后下方垂
  for (let k = 0; k < 3; k++) S.cone(0.11, 0.72 - k * 0.1, { color: CREAM, glow: 0.08, seg: 8, sway: 0.5 }, [0.42 + k * 0.34, -0.34, (k - 1) * 0.16], [0, 0, Math.PI - 0.55]);
  S.pop();
  // 舌
  S.tube([[0.6, -0.5, 0], [1.4, -0.58, 0.02], [2.0, -0.38, 0.12], [2.38, -0.64, 0.3]], 0.075, { color: CORAL, glow: 0.3, rseg: 6 });
  for (const sz of [-1, 1]) {
    // 眼：鼓起的灯笼眼 + 金眼睑 + 朱红眼圈
    S.sphere(0.31, { color: WHITE, color2: 0xfff2b0, pat: PAT.CENTER_BAND, aspect: 0.0, glow: 0.4, ws: 20, hs: 16 }, [0.74, 0.44, sz * 0.58]);
    S.sphere(0.34, { color: GOLD, color2: DEEP, pat: PAT.STRIPE_U, patScale: 5, glow: 0.1, ws: 18, hs: 10, thetaLength: Math.PI * 0.42 }, [0.72, 0.5, sz * 0.56], [0, 0, -0.25]);
    S.torus(0.3, 0.05, { color: RED, glow: 0.12, tseg: 24 }, [0.8, 0.45, sz * 0.64], [0, sz * 0.45, 0]);
    // 火焰眉：两舌向后上方卷
    flame(S, [0.62, 0.78, sz * 0.5], V(-0.55, 0.8, sz * 0.22), V(1, 0.4, 0), { w: 0.42, h: 1.05, curl: -0.38, color: RED, color2: ORANGE, glow: 0.18 });
    flame(S, [0.3, 0.86, sz * 0.56], V(-0.8, 0.6, sz * 0.3), V(1, 0.6, 0), { w: 0.36, h: 0.9, curl: -0.32, color: ORANGE, color2: GOLD, glow: 0.18 });
    // 鹿角：象牙色，主干 + 两枝
    S.tube([[0.05, 0.86, sz * 0.36], [-0.45, 1.46, sz * 0.52], [-1.05, 1.96, sz * 0.6], [-1.8, 2.12, sz * 0.54]], 0.13, { color: IVORY, color2: 0xe0bf7e, pat: PAT.BANDS_V, patScale: 4, rseg: 8 });
    S.tube([[-0.5, 1.5, sz * 0.52], [-0.32, 2.06, sz * 0.66], [-0.4, 2.38, sz * 0.7]], 0.08, { color: IVORY, rseg: 6 });
    S.tube([[-1.12, 1.96, sz * 0.6], [-1.02, 2.5, sz * 0.74], [-1.12, 2.8, sz * 0.78]], 0.075, { color: IVORY, rseg: 6 });
    for (const [x, y, z] of [[-1.8, 2.12, sz * 0.54], [-0.4, 2.38, sz * 0.7], [-1.12, 2.8, sz * 0.78]]) S.sphere(0.1, { color: CORAL, glow: 0.15, ws: 8, hs: 6 }, [x, y, z]);
    // 腮鳍：火焰
    flame(S, [-0.05, -0.12, sz * 0.82], V(-1, 0.15, sz * 0.55), V(0, 1, 0), { w: 0.5, h: 1.15, curl: 0.3, color: RED, color2: ORANGE, glow: 0.18 });
  }
  // 鬃：一圈火焰，从左侧经头顶到右侧，向后飘
  for (let k = 0; k < 9; k++) {
    const a = -1.3 + (k / 8) * 2.6;
    const cy = Math.cos(a);
    const cz = Math.sin(a);
    const pos = [-0.62, 0.15 + cy * 0.68, cz * 0.68];
    const h = 1.65 - Math.abs(a) * 0.28;
    flame(S, pos, V(-1, 0.5 * cy, 0.5 * cz), V(0, -cz, cy), { w: 0.62, h, curl: 0.42 * (k % 2 ? 1 : -1), depth: 0.09, color: k % 2 ? RED : ORANGE, color2: k % 2 ? ORANGE : GOLD, glow: 0.2, sway: 0.7 });
  }
}

/** 龙爪（局部：x 朝前、y 朝背、z 朝外侧） */
function sculptLeg(S) {
  const skin = { color: 0xf3a92c, color2: 0xe8902a, pat: PAT.DOTS, patScale: 6, glow: 0.1 };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  S.tube([[0, 0, 0], [0.18, -0.55, 0.1], [0.52, -0.95, 0.16]], 0.24, { ...skin, rseg: 10 });
  S.sphere(0.25, { ...skin, ws: 12, hs: 10 }, [0.52, -0.95, 0.16]);
  S.tube([[0.52, -0.95, 0.16], [0.95, -1.12, 0.18], [1.3, -1.05, 0.14]], 0.18, { ...skin, rseg: 10 });
  S.sphere(0.24, { color: 0xfbe7b4, glow: 0.08, ws: 14, hs: 10 }, [1.38, -1.04, 0.14], null, [1.2, 0.8, 1.1]);
  // 四爪：象牙色弯钩
  for (let k = 0; k < 4; k++) {
    const a = -0.75 + k * 0.5;
    const bx = 1.5 + Math.cos(a) * 0.14;
    const bz = 0.14 + Math.sin(a) * 0.22;
    S.cone(0.085, 0.42, { color: 0xf6e2b0, seg: 7 }, [bx + Math.cos(a) * 0.16, -1.16, bz + Math.sin(a) * 0.18], eulerFromUp(new THREE.Vector3(Math.cos(a) * 0.8, -1, Math.sin(a) * 0.7)));
  }
  // 肘火：三舌火焰向后飘
  for (let k = 0; k < 3; k++) {
    flame(S, [0.5, -0.92 + k * 0.06, 0.2 + k * 0.05], V(-1, 0.3 + k * 0.3, 0.15), V(0, 1, 0), { w: 0.42, h: 1.05 - k * 0.16, curl: 0.3, color: k % 2 ? 0xf27d22 : 0xd9361f, color2: 0xf3a92c, glow: 0.22, sway: 0.6 });
  }
}

function sculptTailFin(S) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  // 五舌火焰扇成尾鳍，在龙身平面里展开
  const fan = [
    [V(1, 1.15, 0), 2.6, 0.34],
    [V(1, 0.55, 0), 3.0, 0.28],
    [V(1, 0.05, 0), 3.2, 0.0],
    [V(1, -0.45, 0), 2.9, -0.28],
    [V(1, -0.95, 0), 2.4, -0.34],
  ];
  fan.forEach(([up, h, curl], k) => {
    flame(S, [0, 0, 0], up, V(0, 0, 1).cross(up), { w: 0.9, h, curl, depth: 0.09, color: k % 2 ? 0xf27d22 : 0xd9361f, color2: 0xf3a92c, glow: 0.3, sway: 0.5 });
  });
  S.sphere(0.3, { color: 0xf3a92c, glow: 0.2, ws: 12, hs: 10 }, [0.1, 0, 0]);
}

function sculptPearl(S) {
  S.sphere(0.62, { color: 0xffe2a0, color2: 0xf6a23a, pat: PAT.ZIGZAG, patScale: 3.2, glow: 0.55, ws: 24, hs: 18 });
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2;
    const dir = new THREE.Vector3(Math.cos(a), 0.55, Math.sin(a));
    S.cone(0.2, 0.9, { color: k % 2 ? KP.orange : KP.red, color2: KP.gold, pat: PAT.STRIPE_U, patScale: 3, glow: 0.45, seg: 7, sway: 0.6 }, [Math.cos(a) * 0.5, 0.24, Math.sin(a) * 0.5], eulerFromUp(dir));
  }
}

// ---------------------------------------------------------------------------
// 绢灯龙身材质：鳞、腹甲、竹篾骨、透出的灯火
// ---------------------------------------------------------------------------
function createSilkBodyMaterial() {
  const uniforms = { uDragonTime: { value: 0 }, uDragonGlow: { value: 1 } };
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.04, emissive: 0x000000 });
  mat.name = 'dragon-silk-body';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uDragonTime = uniforms.uDragonTime;
    shader.uniforms.uDragonGlow = uniforms.uDragonGlow;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aBody;\nvarying vec4 vBody;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBody = aBody;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uDragonTime;
        uniform float uDragonGlow;
        varying vec4 vBody;
        vec3 dragonEmissive;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float s = vBody.z;
          float cv = cos( vBody.y * 6.2831853 );
          // 鳞：沿身"鳞行"坐标 × 绕身 10 片，错行排布，鳞缘朝尾；大片、干净，黏土微缩的味道
          vec2 g = vec2( vBody.x, vBody.y * 10.0 );
          float row = floor( g.x );
          g.y += mod( row, 2.0 ) * 0.5;
          vec2 f = fract( g );
          float d = length( vec2( f.x * 1.0, ( f.y - 0.5 ) * 1.12 ) );
          float aa = fwidth( d ) * 1.2 + 0.01;
          float rimLine = smoothstep( 0.86 - aa, 0.9, d ) * ( 1.0 - smoothstep( 0.985, 1.0 + aa, d ) );
          float shade = smoothstep( 0.15, 0.95, d );
          // 分区配色：脊背朱红 → 两侧金 → 腹下乳白
          // （脊背的朱红要够亮：墨线成片会给暗部排线，太暗的红会被排成橄榄色）
          vec3 gold = vec3( 1.0, 0.68, 0.16 );
          vec3 deep = vec3( 0.97, 0.5, 0.12 );
          vec3 red = vec3( 0.95, 0.3, 0.12 );
          vec3 col = mix( gold, deep, smoothstep( 0.2, 1.0, s ) * 0.55 );
          col = mix( col, red, smoothstep( 0.18, 0.72, cv ) );
          // 鳞心亮、鳞缘暗，鳞缘一道深色勾线
          col *= 1.06 - 0.18 * shade;
          col = mix( col, col * 0.62, rimLine * 0.85 );
          // 腹甲：一节一节的乳白横甲
          float belly = smoothstep( -0.42, -0.7, cv );
          float pf = fract( vBody.w / 0.72 );
          float plateLine = smoothstep( 0.09, 0.0, pf ) + smoothstep( 0.91, 1.0, pf );
          vec3 cream = vec3( 1.0, 0.88, 0.6 );
          vec3 plate = mix( cream * ( 0.92 + 0.1 * smoothstep( 0.0, 0.6, pf ) ), vec3( 0.66, 0.34, 0.12 ), plateLine * 0.8 );
          col = mix( col, plate, belly );
          // 侧线：一道细金线把背与腹分开
          float side = smoothstep( 0.05, 0.0, abs( cv + 0.36 ) - 0.02 );
          col = mix( col, vec3( 1.0, 0.82, 0.36 ), side * 0.8 );
          diffuseColor.rgb = col;
          // 灯火：从腹甲与鳞心里透出的暖意，一口气沿身子缓缓流过
          float breath = 0.8 + 0.2 * sin( vBody.w * 0.33 - uDragonTime * 3.2 );
          dragonEmissive = col * uDragonGlow * breath * ( 0.16 + 0.12 * ( 1.0 - shade ) + belly * 0.22 ) * ( 1.0 - rimLine * 0.7 );
        }`
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += dragonEmissive;');
  };
  mat.customProgramCacheKey = () => 'dragon-silk-v1';
  mat.userData.dragon = uniforms;
  return mat;
}

/** 给动态管（龙须 / 背鳍）补上 ClayKit 材质要的顶点属性 */
function addKitAttributes(geo, count, { color = KP.coral, color2 = KP.gold, glow = 0.6, rough = 0.6, colorFn = null } = {}) {
  const c1 = new THREE.Color(color);
  const c2 = new THREE.Color(color2);
  const col = new Float32Array(count * 3);
  const col2 = new Float32Array(count * 3);
  const pat = new Float32Array(count * 4);
  const mat = new Float32Array(count * 4);
  const kuv = new Float32Array(count * 2);
  const tmp = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const c = colorFn ? colorFn(i, tmp.copy(c1)) : c1;
    col.set([c.r, c.g, c.b], i * 3);
    col2.set([c2.r, c2.g, c2.b], i * 3);
    pat.set([0, 1, 1, 0], i * 4);
    mat.set([rough, 0, glow, 0], i * 4);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aCol2', new THREE.BufferAttribute(col2, 3));
  geo.setAttribute('aPat', new THREE.BufferAttribute(pat, 4));
  geo.setAttribute('aMat', new THREE.BufferAttribute(mat, 4));
  geo.setAttribute('kitUv', new THREE.BufferAttribute(kuv, 2));
}

function tubeIndex(rings, radial) {
  const idx = [];
  for (let i = 0; i < rings - 1; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j;
      const b = a + 1;
      const c = a + radial + 1;
      const d = c + 1;
      // 逆时针朝外（i 越大越靠尾、j 绕"背 → 侧"）
      idx.push(a, b, c, b, d, c);
    }
  }
  return idx;
}

function bodyRadius(s) {
  const neck = 0.98;
  const chest = 1.5;
  if (s < 0.1) return neck + (chest - neck) * sm(s / 0.1);
  const t = (s - 0.1) / 0.9;
  return Math.max(0.06, chest * Math.pow(1 - t, 0.55) * (1 - 0.06 * Math.sin(t * 6.0)));
}

// ---------------------------------------------------------------------------
// 飞行
// ---------------------------------------------------------------------------
export class DragonFlight {
  constructor(parent) {
    this.group = new THREE.Group();
    this.group.name = 'dragon-flight';
    this.group.visible = false;
    parent.add(this.group);

    // —— 头 ——
    this.headMat = createKitMaterial({ emissive: 0xff7a1a, emissiveIntensity: 0.08, saturation: 1.35, name: 'flight-dragon-head' });
    this.partMat = createKitMaterial({ emissive: 0xff7a1a, emissiveIntensity: 0.06, saturation: 1.35, name: 'flight-dragon-parts' });
    this.head = new THREE.Group();
    const HS = new Sculptor();
    sculptDragonHead(HS);
    this.headMesh = HS.build(this.headMat, { name: 'flight-dragon-head' });
    this.headMesh.rotation.y = -Math.PI / 2; // 模型朝 +X，转成朝 +Z 以便按路径定向
    this.head.add(this.headMesh);
    const pupilMat = new THREE.MeshStandardMaterial({ color: 0x141a3c, roughness: 0.25, emissive: 0x2a1300, emissiveIntensity: 0.3 });
    // 后眼的墨瞳（前眼里嵌的是那碗热菜）
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), pupilMat);
    pupil.position.copy(DRAGON_EYE_LOCAL).setZ(-DRAGON_EYE_LOCAL.z).addScaledVector(new THREE.Vector3(DRAGON_EYE_OUT.x, DRAGON_EYE_OUT.y, -DRAGON_EYE_OUT.z), 0.27);
    this.headMesh.add(pupil);
    this.group.add(this.head);
    this.headScale = FLIGHT_HEAD_SCALE;

    // —— 龙身 ——
    this.bodyMat = createSilkBodyMaterial();
    const nV = RINGS * (RADIAL + 1);
    const bodyGeo = new THREE.BufferGeometry();
    this.bodyPos = new Float32Array(nV * 3);
    this.bodyNor = new Float32Array(nV * 3);
    const aBody = new Float32Array(nV * 4);
    this.ringS = new Float32Array(RINGS);
    this.ringR = new Float32Array(RINGS);
    let scaleU = 0;
    for (let i = 0; i < RINGS; i++) {
      const s = i / (RINGS - 1);
      const r = bodyRadius(s);
      this.ringS[i] = s;
      this.ringR[i] = r;
      if (i > 0) scaleU += (BODY_LEN / (RINGS - 1)) * (10 / (2 * Math.PI * Math.max(0.16, r)));
      for (let j = 0; j <= RADIAL; j++) {
        const v = i * (RADIAL + 1) + j;
        aBody.set([scaleU, j / RADIAL, s, s * BODY_LEN], v * 4);
      }
    }
    bodyGeo.setAttribute('position', new THREE.BufferAttribute(this.bodyPos, 3).setUsage(THREE.DynamicDrawUsage));
    bodyGeo.setAttribute('normal', new THREE.BufferAttribute(this.bodyNor, 3).setUsage(THREE.DynamicDrawUsage));
    bodyGeo.setAttribute('aBody', new THREE.BufferAttribute(aBody, 4));
    bodyGeo.setIndex(tubeIndex(RINGS, RADIAL));
    bodyGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.body = new THREE.Mesh(bodyGeo, this.bodyMat);
    this.body.frustumCulled = false;
    this.body.castShadow = true;
    this.body.name = 'flight-dragon-body';
    this.group.add(this.body);

    // —— 背鳍（一条随身弯折的火焰锯齿带）——
    const finGeo = new THREE.BufferGeometry();
    this.finPos = new Float32Array(RINGS * 2 * 3);
    this.finNor = new Float32Array(RINGS * 2 * 3);
    finGeo.setAttribute('position', new THREE.BufferAttribute(this.finPos, 3).setUsage(THREE.DynamicDrawUsage));
    finGeo.setAttribute('normal', new THREE.BufferAttribute(this.finNor, 3).setUsage(THREE.DynamicDrawUsage));
    addKitAttributes(finGeo, RINGS * 2, {
      color: KP.red,
      color2: KP.gold,
      glow: 0.7,
      colorFn: (i, c) => (i % 2 === 1 ? c.setHex(0xffb03a) : c.setHex(0xd8341c)),
    });
    const finIdx = [];
    for (let i = 0; i < RINGS - 1; i++) {
      const a = i * 2;
      finIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    finGeo.setIndex(finIdx);
    finGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.finMat = createKitMaterial({ side: THREE.DoubleSide, emissive: 0xff5a1a, emissiveIntensity: 0.12, saturation: 1.35, name: 'flight-dragon-fin' });
    this.fin = new THREE.Mesh(finGeo, this.finMat);
    this.fin.frustumCulled = false;
    this.fin.name = 'flight-dragon-fin';
    this.group.add(this.fin);
    this.finH = new Float32Array(RINGS);
    for (let i = 0; i < RINGS; i++) {
      const s = this.ringS[i];
      const env = sm((s - 0.015) / 0.06) * (1 - sm((s - 0.86) / 0.1));
      // 鲨鳍式火焰齿：缓升、陡落，一高一低交替
      const ph = (i % 8) / 8;
      const prof = ph < 0.72 ? Math.pow(ph / 0.72, 1.35) : 1 - (ph - 0.72) / 0.28;
      const alt = Math.floor(i / 8) % 2 ? 0.78 : 1.0;
      this.finH[i] = env * (0.42 + 0.78 * Math.pow(1 - s, 0.45)) * (0.16 + 0.84 * prof) * alt;
    }

    // —— 四爪 ——
    const LS = new Sculptor();
    sculptLeg(LS);
    const legGeo = LS.build(this.partMat).geometry;
    this.legs = [];
    for (const [s, side, sc, ph] of [
      [0.13, 1, 1.75, 0],
      [0.13, -1, 1.75, Math.PI],
      [0.55, 1, 1.45, Math.PI * 0.5],
      [0.55, -1, 1.45, Math.PI * 1.5],
    ]) {
      const pivot = new THREE.Group();
      const m = new THREE.Mesh(legGeo, this.partMat);
      m.castShadow = true;
      pivot.add(m);
      pivot.scale.set(sc, sc, -sc * side);
      this.group.add(pivot);
      this.legs.push({ ring: Math.round(s * (RINGS - 1)), side, pivot, mesh: m, phase: ph });
    }

    // —— 尾鳍 ——
    const TS = new Sculptor();
    sculptTailFin(TS);
    this.tailFin = TS.build(this.partMat, { name: 'flight-dragon-tail' });
    this.tailPivot = new THREE.Group();
    this.tailPivot.add(this.tailFin);
    this.group.add(this.tailPivot);

    // —— 龙须：两条会随风飘的绸带 ——
    this.whiskers = [];
    const WK = 15;
    const WR = 6;
    for (const sz of [-1, 1]) {
      const geo = new THREE.BufferGeometry();
      const n = WK * (WR + 1);
      const pos = new Float32Array(n * 3);
      const nor = new Float32Array(n * 3);
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage));
      addKitAttributes(geo, n, { color: KP.coral, color2: KP.gold, glow: 0.75, colorFn: (i, c) => c.lerp(new THREE.Color(KP.gold), Math.floor(i / (WR + 1)) / (WK - 1)) });
      geo.setIndex(tubeIndex(WK, WR));
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
      const mesh = new THREE.Mesh(geo, this.partMat);
      mesh.frustumCulled = false;
      this.group.add(mesh);
      const pts = [];
      const prev = [];
      for (let k = 0; k < WK; k++) {
        pts.push(new THREE.Vector3());
        prev.push(new THREE.Vector3());
      }
      this.whiskers.push({ side: sz, mesh, pos, nor, pts, prev, K: WK, R: WR, anchor: new THREE.Vector3(2.38, -0.02, sz * 0.44), seg: 0.34 });
    }

    // —— 火珠 ——
    const PS = new Sculptor();
    sculptPearl(PS);
    this.pearl = PS.build(createKitMaterial({ emissive: 0xffb040, emissiveIntensity: 0.22, saturation: 1.3, name: 'flight-dragon-pearl' }), { name: 'flight-dragon-pearl', cast: false });
    this.group.add(this.pearl);

    // —— 祥云 / 金粉 / 破画墨晕 ——
    const puff = createSteamPuffTexture();
    this.clouds = [];
    for (let i = 0; i < 64; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: 0xfff3dc, transparent: true, opacity: 0, depthWrite: false }));
      sp.visible = false;
      sp.userData.inkFx = true;
      this.group.add(sp);
      this.clouds.push({ sp, life: 0, max: 1, vx: 0, vy: 0, vz: 0, s0: 1, s1: 3 });
    }
    this.sparks = [];
    for (let i = 0; i < 48; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: 0xffd36b, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      sp.visible = false;
      sp.userData.inkFx = true;
      this.group.add(sp);
      this.sparks.push({ sp, life: 0, max: 1, vx: 0, vy: 0, vz: 0 });
    }
    this.ripples = [];
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(
        new THREE.RingGeometry(0.72, 1.0, 48),
        new THREE.MeshBasicMaterial({ color: i < 2 ? 0xffd36b : 0xfff1c8, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
      );
      m.visible = false;
      m.userData.inkFx = true;
      this.group.add(m);
      this.ripples.push({ m, t: -1, dur: 0.8, s0: 1, s1: 5, op: 0.9 });
    }

    // —— 运行态 ——
    this.done = true;
    this.U = 0;
    this.t = 0;
    this.sHead = 0;
    this.sStart = 0;
    this.sEnd = 1;
    this.sMuralIn = 0;
    this.lut = null;
    this.eyeWorld = new THREE.Vector3();
    this.headWorld = new THREE.Vector3();
    this.camPos = new THREE.Vector3(0, 20, 80);
    this.camLook = new THREE.Vector3(0, 12, 0);
    this.dishScale = 0.55;
    this.headInPainting = true;
    this.muralPoint = new THREE.Vector3();
    this.muralNormal = new THREE.Vector3(0, 0, 1);
    this.glassPoint = new THREE.Vector3();
    this.crossedGlassOut = false;
    this.crossedGlassIn = false;
    this._p = new THREE.Vector3();
    this._t = new THREE.Vector3();
    this._n = new THREE.Vector3();
    this._b = new THREE.Vector3();
    this._c = new THREE.Vector3();
    this._x = new THREE.Vector3();
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._q2 = new THREE.Quaternion();
    this._v = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._camLookSm = new THREE.Vector3();
    this._spawnTimer = 0;
    this.headStartPos = new THREE.Vector3();
    this.headStartQuat = new THREE.Quaternion();
    this.wakeT = 0;
  }

  /** 0..1 的飞行进度（只看龙头，从出画到归画） */
  get headProgress() {
    return THREE.MathUtils.clamp((this.sHead - this.sStart) / Math.max(1, this.sHeadEnd - this.sStart), 0, 1);
  }

  /**
   * @param {object} o
   *  - leafGroup: 鱼龙灯市那扇屏风（局部坐标即屏风局部）
   *  - headObject: 画里那颗龙头灯（起飞时它藏起来，飞龙的头从它此刻的姿态接过去）
   */
  begin(o) {
    const leafGroup = o.leafGroup;
    leafGroup.updateWorldMatrix(true, false);
    const L = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(leafGroup.matrixWorld);
    leafGroup.getWorldQuaternion(this._q);
    this.muralNormal.set(0, 0, 1).applyQuaternion(this._q).normalize();
    this.muralPoint.copy(L(0, 0, MURAL_Z));
    this.glassPoint.copy(L(0, 0, GLASS_Z));
    this.leafQuat = this._q.clone();
    this.leafInv = leafGroup.matrixWorld.clone().invert();

    // 头的起点 = 画里龙头灯此刻的世界姿态
    const ho = o.headObject;
    ho.updateWorldMatrix(true, false);
    ho.matrixWorld.decompose(this.headStartPos, this.headStartQuat, this._v);
    this.leafHeadScale = this._v.x;
    // 画里的龙头灯朝 +X；飞行头组的子网格已转成朝 +Z，所以起始姿态要补一个 +90°
    this.headStartQuatFlight = this.headStartQuat.clone().multiply(new THREE.Quaternion().setFromAxisAngle(UP, Math.PI / 2));
    const hp = leafGroup.worldToLocal(this.headStartPos.clone());

    // —— 路径：壁画之后（看不见）→ 龙头灯 → 破画而出 → 绕四扇屏风一整圈 → 归画 → 没入壁画 ——
    const lx = hp.x;
    const ly = hp.y;
    const preHidden = [L(lx + 2.0, ly - 2.8, -40), L(lx + 1.6, ly - 1.6, -26), L(lx + 1.2, ly - 0.8, -14), L(lx + 0.6, ly - 0.35, -6.5), L(lx + 0.1, ly - 0.15, -2.9)];
    const head0 = this.headStartPos.clone();
    const exitA = L(lx - 0.6, ly + 0.6, 6.0);
    const exitB = L(lx - 3.5, ly - 1.4, 12.0);
    const startWorld = exitB.clone();
    // 环路（世界坐标，前低后高）。屏风背后那段必须穿过"屋脊顶(≈25.6) 与 台口垂幔底(≈30)"之间的那条缝，
    // 观众才看得见它绕到了屏风后面；所以背后压在 y≈27.8 且不加起伏。
    const LOOP = [
      [0, 12.6, 16.2],
      [-24, 14.0, 15.4],
      [-40, 18.6, 11.2],
      [-48, 24.2, 8.2],
      [-49.5, 27.4, 3.0],
      [-44, 27.8, -4.0],
      [-22, 27.9, -8.6],
      [0, 28.0, -9.2],
      [22, 27.9, -8.6],
      [44, 27.8, -4.0],
      [49.5, 27.4, 3.0],
      [48, 24.2, 8.2],
      [40, 18.6, 11.2],
      [24, 14.0, 15.4],
    ].map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const leftward = startWorld.x >= 0; // 从右半边出来就先往左飞，反之亦然
    const order = leftward ? LOOP : [LOOP[0], ...LOOP.slice(1).reverse()];
    // 找出发后第一个环路点：沿行进方向、在出画点"前方"的前排点
    let startIdx = 0;
    let best = Infinity;
    for (let k = 0; k < order.length; k++) {
      const p = order[k];
      if (p.z < 9) continue;
      const ahead = leftward ? startWorld.x - p.x : p.x - startWorld.x;
      if (ahead < 3) continue;
      if (ahead < best) {
        best = ahead;
        startIdx = k;
      }
    }
    const loopPts = [];
    for (let k = 0; k < order.length; k++) loopPts.push(order[(startIdx + k) % order.length].clone());
    // 收尾：绕回到出发点身后，靠近屏风，扎回画中
    const approachA = L(lx + 2.6, ly + 2.2, 9.5);
    const approachB = L(lx + 0.8, ly + 0.8, 4.5);
    const head1 = this.headStartPos.clone();
    const postHidden = [L(lx - 0.2, ly + 0.2, -3.0), L(lx - 0.9, ly + 0.8, -8), L(lx - 1.6, ly + 1.8, -18), L(lx - 2.2, ly + 2.8, -32), L(lx - 2.6, ly + 3.4, -48)];
    // 环路上加起伏：龙身穿云，上下翻腾（只在台前；背后那条缝里不能起伏）
    for (let k = 0; k < loopPts.length; k++) if (loopPts[k].z > 6) loopPts[k].y += Math.sin(k * 1.9) * 1.4;
    const pts = [...preHidden, head0, exitA, exitB, ...loopPts, approachA, approachB, head1, ...postHidden];
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
    this._buildLut(curve);
    // 关键弧长
    this.sStart = this._nearestS(head0, 0, this.total * 0.25);
    this.sHeadEnd = this._nearestS(head1, this.total * 0.6, this.total);
    this.sMuralOutHidden = this.sStart;
    this.sHead = this.sStart;
    this.headNeck = HEAD_NECK * FLIGHT_HEAD_SCALE;
    this._setupLead(Boolean(o.interactive));

    this.done = false;
    this.t = 0;
    this.wakeT = 0;
    this.phase = 'wake';
    this.group.visible = true;
    this.head.visible = true;
    this.pearl.visible = true;
    this.pearl.scale.setScalar(0.001);
    this.crossedGlassOut = false;
    this.crossedGlassIn = false;
    this.headInPainting = true;
    for (const w of this.whiskers) w.inited = false;
    for (const c of this.clouds) {
      c.life = 0;
      c.sp.visible = false;
    }
    for (const s of this.sparks) {
      s.life = 0;
      s.sp.visible = false;
    }
    for (const r of this.ripples) {
      r.t = -1;
      r.m.visible = false;
    }
    this.camPos.copy(L(lx - 3, ly - 2.5, 30));
    this.camLook.copy(this.headStartPos);
    this._camLookSm.copy(this.camLook);
    this.update(0, 0);
  }

  _buildLut(curve) {
    const total = curve.getLength();
    const step = 0.12;
    const n = Math.ceil(total / step) + 1;
    this.total = total;
    this.lutStep = total / (n - 1);
    this.lutN = n;
    const P = new Float32Array(n * 3);
    const T = new Float32Array(n * 3);
    const N = new Float32Array(n * 3);
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const up = new THREE.Vector3();
    const prevT = new THREE.Vector3();
    let bank = 0;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      curve.getPointAt(u, p);
      curve.getTangentAt(u, t).normalize();
      // 倾侧：水平方向转弯越急，往弯内侧倾得越多（像真的在飞）
      if (i > 0) {
        const turn = prevT.x * t.z - prevT.z * t.x;
        bank += (THREE.MathUtils.clamp(turn * 55, -0.85, 0.85) - bank) * 0.08;
      }
      prevT.copy(t);
      up.set(0, 1, 0).addScaledVector(t, -t.y);
      if (up.lengthSq() < 1e-4) up.set(0, 0, 1);
      up.normalize();
      if (Math.abs(bank) > 1e-4) up.applyAxisAngle(t, bank);
      P.set([p.x, p.y, p.z], i * 3);
      T.set([t.x, t.y, t.z], i * 3);
      N.set([up.x, up.y, up.z], i * 3);
    }
    this.lut = { P, T, N };
  }

  _nearestS(target, s0, s1) {
    let best = Infinity;
    let bestS = s0;
    const { P } = this.lut;
    const i0 = Math.max(0, Math.floor(s0 / this.lutStep));
    const i1 = Math.min(this.lutN - 1, Math.ceil(s1 / this.lutStep));
    for (let i = i0; i <= i1; i++) {
      const dx = P[i * 3] - target.x;
      const dy = P[i * 3 + 1] - target.y;
      const dz = P[i * 3 + 2] - target.z;
      const d = dx * dx + dy * dy + dz * dz;
      if (d < best) {
        best = d;
        bestS = i * this.lutStep;
      }
    }
    return bestS;
  }

  /** 按弧长取路径点 / 切向 / 法向（线性插值） */
  _sample(s, outP, outT, outN) {
    const { P, T, N } = this.lut;
    const f = THREE.MathUtils.clamp(s / this.lutStep, 0, this.lutN - 1.0001);
    const i = Math.floor(f);
    const k = f - i;
    const a = i * 3;
    const b = a + 3;
    outP.set(P[a] + (P[b] - P[a]) * k, P[a + 1] + (P[b + 1] - P[a + 1]) * k, P[a + 2] + (P[b + 2] - P[a + 2]) * k);
    if (outT) outT.set(T[a] + (T[b] - T[a]) * k, T[a + 1] + (T[b + 1] - T[a + 1]) * k, T[a + 2] + (T[b + 2] - T[a + 2]) * k).normalize();
    if (outN) outN.set(N[a] + (N[b] - N[a]) * k, N[a + 1] + (N[b + 1] - N[a + 1]) * k, N[a + 2] + (N[b + 2] - N[a + 2]) * k).normalize();
  }

  _muralSide(p) {
    return this._v2.copy(p).sub(this.muralPoint).dot(this.muralNormal);
  }

  /** 是否"在画里"：在壁画之后，且落在这扇屏风的画框范围内（绕到屏风背后高处的那段环路不算） */
  _inPainting(p) {
    const q = this._v2.copy(p).applyMatrix4(this.leafInv);
    return q.z < MURAL_Z && Math.abs(q.x) < 12.4 && q.y > -1.5 && q.y < 23.2;
  }

  _glassSide(p) {
    return this._v2.copy(p).sub(this.glassPoint).dot(this.muralNormal);
  }

  _fireRipple(idx, pos, quat, { dur = 0.8, s0 = 1, s1 = 5, op = 0.9 } = {}) {
    const r = this.ripples[idx];
    r.t = 0;
    r.dur = dur;
    r.s0 = s0;
    r.s1 = s1;
    r.op = op;
    r.m.position.copy(pos);
    r.m.quaternion.copy(quat);
    r.m.visible = true;
  }

  _speedAt(s) {
    // 出画慢、环路疾掠、归画收势；头一钻回画里，身子就快快收进去
    if (this.crossedGlassIn) return 27;
    const out = sm((s - this.sStart) / 18);
    const back = 1 - sm((s - (this.sHeadEnd - 22)) / 22);
    let v = 10 + 22 * Math.min(out, back);
    // 舞龙那一段：前头还有没穿的彩球圈，就放慢身段，让引珠的人跟得上鼓点
    const L = this.lead;
    if (L && L.on) {
      const pending = L.rings.find((r) => r.state === 0);
      if (pending && pending.s - s < 34 && pending.s - s > -6) v = Math.min(v, 12.5);
    }
    return v;
  }

  update(dt, elapsed) {
    if (this.done || !this.lut) return true;
    this.t += dt;
    this.bodyMat.userData.dragon.uDragonTime.value = elapsed;
    const glowPulse = 1.0 + 0.12 * Math.sin(elapsed * 7.3) + 0.06 * Math.sin(elapsed * 17.1);

    // —— 醒：龙头灯在画里抖一抖、亮一亮，然后才动身 ——
    if (this.phase === 'wake') {
      this.wakeT += dt;
      const w = Math.min(1, this.wakeT / 0.7);
      this.bodyMat.userData.dragon.uDragonGlow.value = 0.6 * w;
      if (this.wakeT >= 0.7) this.phase = 'fly';
    } else {
      this.bodyMat.userData.dragon.uDragonGlow.value = glowPulse;
      this.sHead += this._speedAt(this.sHead) * dt;
    }
    this.headEmissive = 0.55 + 0.25 * Math.sin(elapsed * 6.0);
    this.headMat.emissiveIntensity = this.headEmissive;

    // —— 头 ——
    const { _p: p, _t: t, _n: n, _b: b } = this;
    this._sample(this.sHead, p, t, n);
    b.crossVectors(n, t).normalize();
    n.crossVectors(t, b).normalize();
    this._m.makeBasis(b, n, t);
    this._q.setFromRotationMatrix(this._m);
    const leave = sm((this.sHead - this.sStart) / 5.5); // 刚出画：头的姿态 / 大小从画里那颗灯接过来
    const arrive = sm((this.sHead - (this.sHeadEnd - 5.5)) / 5.5);
    if (this.phase === 'wake') {
      const shake = Math.sin(this.wakeT * 46) * 0.04 * (1 - this.wakeT / 0.7);
      this.head.position.copy(this.headStartPos);
      this.head.position.y += shake;
      this.head.quaternion.copy(this.headStartQuatFlight);
      this.head.scale.setScalar(this.leafHeadScale);
    } else {
      // 舞龙：龙头追着玩家手里那颗龙珠走（偏离路线最多七八步），身子沿着头走过的地方一节节跟上
      this._updateLead(dt, p, t);
      p.add(this.lead.offNow);
      this.head.position.copy(p);
      this.head.quaternion.copy(this.headStartQuatFlight).slerp(this._q, leave);
      // 头随翻腾轻轻点、摆
      this.head.rotateX(Math.sin(elapsed * 3.1) * 0.08);
      this.head.rotateZ(Math.sin(elapsed * 2.3) * 0.06);
      const sc = THREE.MathUtils.lerp(this.leafHeadScale, FLIGHT_HEAD_SCALE, leave * (1 - arrive * 0.5));
      this.head.scale.setScalar(sc);
    }
    this.head.updateMatrixWorld(true);
    this.headWorld.copy(this.head.position);
    // 前眼里嵌热菜
    this.eyeWorld.copy(DRAGON_EYE_LOCAL).addScaledVector(DRAGON_EYE_OUT, 0.24);
    this.headMesh.localToWorld(this.eyeWorld);
    this.dishScale = 0.42 * (this.head.scale.x / FLIGHT_HEAD_SCALE) + 0.12;

    // 头穿过画面：出画 / 归画各一圈大墨晕
    const gSide = this._glassSide(this.head.position);
    if (!this.crossedGlassOut && this.phase === 'fly' && gSide > 0) {
      this.crossedGlassOut = true;
      this.headInPainting = false;
      this._fireRipple(2, this._v.copy(this.head.position).addScaledVector(this.muralNormal, -gSide), this.leafQuat, { dur: 0.9, s0: 1.5, s1: 9, op: 0.95 });
      this.onBreakOut?.();
    }
    if (this.crossedGlassOut && !this.crossedGlassIn && this.sHead > this.sHeadEnd - 8 && gSide < 0) {
      this.crossedGlassIn = true;
      this.headInPainting = true;
      this._fireRipple(3, this._v.copy(this.head.position).addScaledVector(this.muralNormal, -gSide), this.leafQuat, { dur: 0.9, s0: 1.5, s1: 8, op: 0.9 });
      this.onReturn?.();
    }
    // 头没入壁画：藏头
    this.head.visible = !(this.crossedGlassIn && this._inPainting(this.head.position));

    // —— 身 ——
    const pos = this.bodyPos;
    const nor = this.bodyNor;
    const neckS = this.sHead - this.headNeck * (this.head.scale.x / FLIGHT_HEAD_SCALE);
    const ringStep = BODY_LEN / (RINGS - 1);
    const crossing = this._x;
    let hasCross = false;
    let crossR = 1;
    let prevSide = 1;
    const c = this._c;
    // 先算每圈中心与是否在壁画之后
    if (!this._ringC) {
      this._ringC = new Float32Array(RINGS * 3);
      this._ringT = new Float32Array(RINGS * 3);
      this._ringN = new Float32Array(RINGS * 3);
      this._ringHidden = new Uint8Array(RINGS);
    }
    const RC = this._ringC;
    const RT = this._ringT;
    const RN = this._ringN;
    const RH = this._ringHidden;
    for (let i = 0; i < RINGS; i++) {
      const s = neckS - i * ringStep;
      this._sample(s, c, t, n);
      this._leadAt(s, c);
      // 龙身游动：越往尾越摆
      const sw = Math.sin(s * 0.42 - elapsed * 4.2) * 0.32 * this.ringS[i];
      b.crossVectors(n, t).normalize();
      c.addScaledVector(b, sw).addScaledVector(n, Math.cos(s * 0.31 - elapsed * 3.1) * 0.18 * this.ringS[i]);
      RC.set([c.x, c.y, c.z], i * 3);
      RT.set([t.x, t.y, t.z], i * 3);
      RN.set([n.x, n.y, n.z], i * 3);
      const hidden = this._inPainting(c);
      const side = hidden ? -1 : 1;
      RH[i] = hidden ? 1 : 0;
      if (i > 0 && (side < 0) !== (prevSide < 0) && !hasCross) {
        // 与壁画的交点：龙身从这里抽出 / 没入（按到壁画平面的有符号距离插值）
        const d0 = this._muralSide(this._v.set(RC[(i - 1) * 3], RC[(i - 1) * 3 + 1], RC[(i - 1) * 3 + 2]));
        const d1 = this._muralSide(c);
        const a = Math.abs(d0 - d1) > 1e-5 ? THREE.MathUtils.clamp(d0 / (d0 - d1), 0, 1) : 0.5;
        crossing.set(RC[(i - 1) * 3], RC[(i - 1) * 3 + 1], RC[(i - 1) * 3 + 2]).lerp(c, a);
        hasCross = true;
        crossR = this.ringR[i];
      }
      prevSide = side;
    }
    if (this.phase === 'wake') for (let i = 0; i < RINGS; i++) RH[i] = 1;
    // 头还在画里（醒 / 刚出发）时，颈部也藏进头里
    for (let i = 0; i < RINGS; i++) {
      const v0 = i * (RADIAL + 1);
      if (RH[i]) {
        const cx = hasCross ? crossing.x : RC[i * 3];
        const cy = hasCross ? crossing.y : RC[i * 3 + 1];
        const cz = hasCross ? crossing.z : RC[i * 3 + 2];
        for (let j = 0; j <= RADIAL; j++) {
          pos.set([cx, cy, cz], (v0 + j) * 3);
          nor.set([this.muralNormal.x, this.muralNormal.y, this.muralNormal.z], (v0 + j) * 3);
        }
        continue;
      }
      t.set(RT[i * 3], RT[i * 3 + 1], RT[i * 3 + 2]);
      n.set(RN[i * 3], RN[i * 3 + 1], RN[i * 3 + 2]);
      b.crossVectors(n, t).normalize();
      const r = this.ringR[i];
      const cx = RC[i * 3];
      const cy = RC[i * 3 + 1];
      const cz = RC[i * 3 + 2];
      for (let j = 0; j <= RADIAL; j++) {
        const th = (j / RADIAL) * Math.PI * 2;
        const ca = Math.cos(th);
        const sa = Math.sin(th);
        const nx = n.x * ca + b.x * sa;
        const ny = n.y * ca + b.y * sa;
        const nz = n.z * ca + b.z * sa;
        const k = (v0 + j) * 3;
        pos[k] = cx + nx * r * (ca < 0 ? 0.94 : 1.0);
        pos[k + 1] = cy + ny * r * (ca < 0 ? 0.94 : 1.0);
        pos[k + 2] = cz + nz * r * (ca < 0 ? 0.94 : 1.0);
        nor[k] = nx;
        nor[k + 1] = ny;
        nor[k + 2] = nz;
      }
    }
    this.body.geometry.attributes.position.needsUpdate = true;
    this.body.geometry.attributes.normal.needsUpdate = true;

    // —— 背鳍 ——
    const fp = this.finPos;
    const fn = this.finNor;
    for (let i = 0; i < RINGS; i++) {
      const a = i * 2 * 3;
      if (RH[i]) {
        const cx = hasCross ? crossing.x : RC[i * 3];
        const cy = hasCross ? crossing.y : RC[i * 3 + 1];
        const cz = hasCross ? crossing.z : RC[i * 3 + 2];
        fp.set([cx, cy, cz, cx, cy, cz], a);
        continue;
      }
      t.set(RT[i * 3], RT[i * 3 + 1], RT[i * 3 + 2]);
      n.set(RN[i * 3], RN[i * 3 + 1], RN[i * 3 + 2]);
      b.crossVectors(n, t).normalize();
      const r = this.ringR[i];
      const h = this.finH[i] * (1 + 0.1 * Math.sin(elapsed * 9 + i * 0.7));
      const lean = 0.25 + h * 0.55;
      const bx = RC[i * 3] + n.x * r * 0.86;
      const by = RC[i * 3 + 1] + n.y * r * 0.86;
      const bz = RC[i * 3 + 2] + n.z * r * 0.86;
      fp.set([bx, by, bz, bx + n.x * h - t.x * h * lean, by + n.y * h - t.y * h * lean, bz + n.z * h - t.z * h * lean], a);
      fn.set([b.x, b.y, b.z, b.x, b.y, b.z], a);
    }
    this.fin.geometry.attributes.position.needsUpdate = true;
    this.fin.geometry.attributes.normal.needsUpdate = true;

    // —— 爪：沿身挂着，划水似地刨云 ——
    for (const lg of this.legs) {
      const i = lg.ring;
      lg.pivot.visible = !RH[i];
      if (!lg.pivot.visible) continue;
      t.set(RT[i * 3], RT[i * 3 + 1], RT[i * 3 + 2]);
      n.set(RN[i * 3], RN[i * 3 + 1], RN[i * 3 + 2]);
      b.crossVectors(n, t).normalize();
      const r = this.ringR[i];
      lg.pivot.position.set(RC[i * 3], RC[i * 3 + 1], RC[i * 3 + 2]).addScaledVector(b, lg.side * r * 0.72).addScaledVector(n, -r * 0.32);
      // 统一用右手系 (前, 背, -侧)，左右两侧靠缩放镜像，爪尖永远朝外
      this._m.makeBasis(t, n, this._v.copy(b).negate());
      lg.pivot.quaternion.setFromRotationMatrix(this._m);
      lg.mesh.rotation.set(0.25 * lg.side, 0, Math.sin(elapsed * 5.2 + lg.phase) * 0.42 - 0.2);
    }

    // —— 尾鳍 ——
    {
      const i = RINGS - 4;
      this.tailPivot.visible = !RH[i];
      if (this.tailPivot.visible) {
        t.set(RT[i * 3], RT[i * 3 + 1], RT[i * 3 + 2]);
        n.set(RN[i * 3], RN[i * 3 + 1], RN[i * 3 + 2]);
        b.crossVectors(n, t).normalize();
        this.tailPivot.position.set(RC[i * 3], RC[i * 3 + 1], RC[i * 3 + 2]);
        // 尾鳍局部：x 朝尾后方、y 朝背；在龙身平面里
        this._m.makeBasis(this._v.copy(t).negate(), n, this._v2.crossVectors(this._v.copy(t).negate(), n).normalize());
        this.tailPivot.quaternion.setFromRotationMatrix(this._m);
        this.tailPivot.rotateX(Math.sin(elapsed * 4.5) * 0.35);
        this.tailPivot.scale.setScalar(1.25);
      }
    }

    // —— 龙须 ——
    for (const w of this.whiskers) this._updateWhisker(w, dt, elapsed);

    // —— 火珠：在龙头前方引路（舞龙时就是玩家手里那颗珠子） ——
    {
      const sp = this.sHead + 7.5;
      this._sample(Math.min(sp, this.total), this._v, null, null);
      this._v.x += Math.sin(elapsed * 2.4) * 0.6;
      this._v.y += Math.cos(elapsed * 2.0) * 0.5 + 0.8;
      if (this.lead.on && this.lead.pearlW > 0.01) this._v.lerp(this.lead.pearlPos, this.lead.pearlW);
      const inPainting = this._inPainting(this._v);
      const want = this.phase === 'wake' || inPainting ? 0.001 : 1;
      const cur = this.pearl.scale.x;
      this.pearl.scale.setScalar(cur + (want - cur) * Math.min(1, dt * 6));
      this.pearl.visible = this.pearl.scale.x > 0.01;
      this.pearl.position.copy(this._v);
      this.pearl.rotation.y += dt * 3.0;
      this.pearl.rotation.x = Math.sin(elapsed * 1.3) * 0.3;
    }

    // —— 祥云、金粉、壁画墨晕 ——
    this._spawnTimer -= dt;
    if (this.phase === 'fly' && this._spawnTimer <= 0) {
      this._spawnTimer = 0.035;
      for (let q = 0; q < 2; q++) {
        const i = Math.floor(RINGS * (0.2 + Math.random() * 0.78));
        if (RH[i]) continue;
        this._emitCloud(RC[i * 3], RC[i * 3 + 1], RC[i * 3 + 2], this.ringR[i]);
      }
      const i2 = Math.floor(Math.random() * RINGS * 0.7);
      if (!RH[i2]) this._emitSpark(RC[i2 * 3], RC[i2 * 3 + 1], RC[i2 * 3 + 2]);
    }
    this._updateParticles(dt);
    // 龙身穿过壁画的那一点：一圈金墨晕随之脉动
    {
      const r0 = this.ripples[0];
      if (hasCross && this.phase === 'fly') {
        r0.m.visible = true;
        r0.m.position.copy(crossing).addScaledVector(this.muralNormal, 0.05);
        r0.m.quaternion.copy(this.leafQuat);
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 12);
        r0.m.scale.setScalar(crossR * (2.1 + pulse * 0.5));
        r0.m.material.opacity = 0.55 + pulse * 0.35;
        r0.t = -1;
      } else if (r0.t < 0) {
        r0.m.material.opacity *= Math.exp(-dt * 8);
        r0.m.visible = r0.m.material.opacity > 0.02;
      }
    }
    for (let k = 1; k < this.ripples.length; k++) {
      const r = this.ripples[k];
      if (r.t < 0) continue;
      r.t += dt;
      const kk = Math.min(1, r.t / r.dur);
      r.m.visible = kk < 1;
      r.m.scale.setScalar(r.s0 + (r.s1 - r.s0) * (1 - Math.pow(1 - kk, 2.2)));
      r.m.material.opacity = (1 - kk) * r.op;
      if (kk >= 1) r.t = -1;
    }

    this._updateRings(dt, elapsed);
    // —— 运镜：出画近景 → 拉远看它绕台一圈 → 推回画前 ——
    this._updateCamera(dt);

    // 全身没入壁画：结束
    const tailS = neckS - BODY_LEN;
    if (this.sHead > this.sHeadEnd && this._allHidden(RH) && tailS > this.sHeadEnd - 2) {
      this.done = true;
      this.group.visible = false;
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------------------
  // 舞龙 · 龙珠引龙
  //   真舞龙里，领头那人举的是龙珠：珠往哪儿引，龙头就往哪儿追，整条龙一节节跟着走过同一条路。
  //   这里台前那一段路上挂着一串彩球圈，一上一下错开——照着引珠穿过去，龙身就舞成一个个"8"字（8 字舞龙 / 穿花）。
  // ---------------------------------------------------------------------------
  _setupLead(on) {
    const n = this.lutN;
    if (!this.lead) {
      this.lead = { off: null, ringGroup: new THREE.Group(), rings: [] };
      this.group.add(this.lead.ringGroup);
      this.lead.ringGeo = new THREE.TorusGeometry(1.7, 0.16, 8, 40);
    }
    const L = this.lead;
    L.on = on;
    L.off = new Float32Array(n * 3);
    L.cur = new THREE.Vector3();
    L.vel = new THREE.Vector3();
    L.offNow = new THREE.Vector3();
    L.target = null;
    L.lastIdx = -1;
    L.pearlPos = new THREE.Vector3();
    L.pearlW = 0;
    L.passed = 0;
    L.missed = 0;
    L.w = 0;
    for (const r of L.rings) {
      L.ringGroup.remove(r.mesh);
      r.mesh.material.dispose();
    }
    L.rings = [];
    if (!on) return;
    // 在台前那一段（z > 9）每隔 7.5 步挂一个圈，一上一下
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const nn = new THREE.Vector3();
    let k = 0;
    for (let s = this.sStart + 26; s < this.sHeadEnd - 40 && L.rings.length < 8; s += 9.5) {
      this._sample(s, p, t, nn);
      if (p.z < 9.5) continue;
      const up = k % 2 === 0 ? 2.6 : -2.4;
      const c = p.clone().addScaledVector(nn, up);
      const mat = new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending });
      const mesh = new THREE.Mesh(L.ringGeo, mat);
      mesh.position.copy(c);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), t.clone().normalize());
      mesh.userData.inkFx = true;
      L.ringGroup.add(mesh);
      L.rings.push({ s, c, mesh, state: 0, t: 0 });
      k++;
    }
  }

  /** 引擎每帧把"龙珠"该在的世界位置塞进来（null = 没在引） */
  setLeadTarget(v) {
    if (!this.lead) return;
    this.lead.target = v ? (this.lead.target || new THREE.Vector3()).copy(v) : null;
  }

  _updateLead(dt, p, t) {
    const L = this.lead;
    if (!L || !L.on) {
      if (L) L.offNow.set(0, 0, 0);
      return;
    }
    // 只在破画而出之后、往回飞之前可以引
    const win = this.crossedGlassOut ? sm((this.sHead - this.sStart - 6) / 8) * (1 - sm((this.sHead - (this.sHeadEnd - 34)) / 10)) : 0;
    L.w = win;
    const want = this._v2.set(0, 0, 0);
    if (L.target && win > 0) {
      want.copy(L.target).sub(p);
      want.addScaledVector(t, -want.dot(t)); // 只在横截面里偏（前后不管）
      const len = want.length();
      if (len > 7.5) want.multiplyScalar(7.5 / len);
    }
    // 临界阻尼弹簧：龙头"追"珠，不是瞬移（但要跟得上手）
    const k = 70;
    const c = 2 * Math.sqrt(k) * 0.92;
    L.vel.addScaledVector(this._v.copy(want).sub(L.cur).multiplyScalar(k).addScaledVector(L.vel, -c), dt);
    L.cur.addScaledVector(L.vel, dt);
    L.offNow.copy(L.cur).multiplyScalar(win);
    // 记下头走过每一点时的偏移：身子走到那一点时照着偏
    const idx = Math.min(this.lutN - 1, Math.max(0, Math.floor(this.sHead / this.lutStep)));
    const from = L.lastIdx < 0 ? idx : L.lastIdx + 1;
    for (let i = from; i <= idx; i++) {
      L.off[i * 3] = L.offNow.x;
      L.off[i * 3 + 1] = L.offNow.y;
      L.off[i * 3 + 2] = L.offNow.z;
    }
    L.lastIdx = idx;
    // 珠子：就在玩家引的地方（离头最多九步）
    if (L.target && win > 0) {
      L.pearlPos.copy(L.target);
      const d = this._v.copy(L.pearlPos).sub(p);
      if (d.length() > 9) L.pearlPos.copy(p).addScaledVector(d.normalize(), 9);
      L.pearlW += (1 - L.pearlW) * Math.min(1, dt * 6);
    } else {
      L.pearlW += (0 - L.pearlW) * Math.min(1, dt * 4);
    }
  }

  _leadAt(s, out) {
    const L = this.lead;
    if (!L || !L.on || !L.off) return;
    const f = THREE.MathUtils.clamp(s / this.lutStep, 0, this.lutN - 1.0001);
    const i = Math.floor(f);
    if (i > L.lastIdx) return;
    const k = f - i;
    const a = i * 3;
    const b = Math.min(L.lastIdx, i + 1) * 3;
    out.x += L.off[a] + (L.off[b] - L.off[a]) * k;
    out.y += L.off[a + 1] + (L.off[b + 1] - L.off[a + 1]) * k;
    out.z += L.off[a + 2] + (L.off[b + 2] - L.off[a + 2]) * k;
  }

  _updateRings(dt, elapsed) {
    const L = this.lead;
    if (!L || !L.on) return;
    let nextShown = false;
    for (const r of L.rings) {
      const m = r.mesh.material;
      if (r.state === 0) {
        const close = this.head.position.distanceTo(r.c) < 3.1;
        if (close && this.crossedGlassOut) {
          r.state = 1;
          r.t = 0;
          L.passed += 1;
          this.onRing?.(L.rings.indexOf(r), true, r.c);
        } else if (this.sHead > r.s + 4.5) {
          r.state = 2;
          r.t = 0;
          L.missed += 1;
          this.onRing?.(L.rings.indexOf(r), false, r.c);
        }
      }
      if (r.state === 0) {
        // 下一个该穿的圈：跟着鼓点呼吸；更远的只淡淡露个影
        const isNext = !nextShown && this.sHead > r.s - 30;
        if (isNext) nextShown = true;
        const want = isNext ? 0.75 + 0.25 * Math.sin(elapsed * 9) : this.sHead > r.s - 45 ? 0.22 : 0;
        m.opacity += (want * L.w - m.opacity) * Math.min(1, dt * 6);
        r.mesh.scale.setScalar(isNext ? 1 + 0.08 * Math.sin(elapsed * 9) : 0.9);
        m.color.setHex(0xffd36b);
      } else {
        r.t += dt;
        const k = Math.min(1, r.t / 0.7);
        m.color.setHex(r.state === 1 ? 0xffffff : 0x8a8aa0);
        m.opacity = (1 - k) * (r.state === 1 ? 1 : 0.4);
        r.mesh.scale.setScalar(r.state === 1 ? 1 + k * 1.6 : 1 - k * 0.4);
      }
      r.mesh.visible = m.opacity > 0.01;
    }
  }

  _allHidden(RH) {
    for (let i = 0; i < RINGS; i++) if (!RH[i]) return false;
    return true;
  }

  _updateWhisker(w, dt, elapsed) {
    const K = w.K;
    const anchor = this._v.copy(w.anchor);
    this.headMesh.localToWorld(anchor);
    const back = this._v2.set(0, 0, -1).applyQuaternion(this.head.quaternion);
    if (!w.inited) {
      for (let k = 0; k < K; k++) {
        w.pts[k].copy(anchor).addScaledVector(back, k * w.seg);
        w.prev[k].copy(w.pts[k]);
      }
      w.inited = true;
    }
    w.pts[0].copy(anchor);
    w.prev[0].copy(anchor);
    const drag = Math.pow(0.86, Math.max(0.001, dt) * 60);
    for (let k = 1; k < K; k++) {
      const p = w.pts[k];
      const pv = w.prev[k];
      const vx = (p.x - pv.x) * drag;
      const vy = (p.y - pv.y) * drag;
      const vz = (p.z - pv.z) * drag;
      pv.copy(p);
      p.x += vx;
      p.y += vy - 2.2 * dt * dt;
      p.z += vz;
      // 绸带的波：沿须身传开
      const wave = Math.sin(elapsed * 7.5 - k * 0.65 + w.side) * 0.035 * k;
      p.addScaledVector(this._n, wave);
    }
    for (let it = 0; it < 2; it++) {
      for (let k = 1; k < K; k++) {
        const a = w.pts[k - 1];
        const p = w.pts[k];
        const d = this._c.copy(p).sub(a);
        const len = d.length() || 1;
        p.copy(a).addScaledVector(d, w.seg / len);
      }
    }
    // 写入管网格（平行移动标架）
    const R = w.R;
    const t = this._t;
    const n = this._n;
    const b = this._b;
    n.set(0, 1, 0);
    for (let k = 0; k < K; k++) {
      const p = w.pts[k];
      const q = w.pts[Math.min(K - 1, k + 1)];
      const o = w.pts[Math.max(0, k - 1)];
      t.copy(q).sub(o).normalize();
      n.addScaledVector(t, -n.dot(t));
      if (n.lengthSq() < 1e-6) n.set(1, 0, 0).addScaledVector(t, -t.x);
      n.normalize();
      b.crossVectors(t, n);
      const r = 0.085 * (1 - k / K) + 0.012;
      for (let j = 0; j <= R; j++) {
        const th = (j / R) * Math.PI * 2;
        const ca = Math.cos(th);
        const sa = Math.sin(th);
        const nx = n.x * ca + b.x * sa;
        const ny = n.y * ca + b.y * sa;
        const nz = n.z * ca + b.z * sa;
        const kk = (k * (R + 1) + j) * 3;
        w.pos[kk] = p.x + nx * r;
        w.pos[kk + 1] = p.y + ny * r;
        w.pos[kk + 2] = p.z + nz * r;
        w.nor[kk] = nx;
        w.nor[kk + 1] = ny;
        w.nor[kk + 2] = nz;
      }
    }
    w.mesh.visible = this.head.visible && !(this.phase === 'wake');
    w.mesh.geometry.attributes.position.needsUpdate = true;
    w.mesh.geometry.attributes.normal.needsUpdate = true;
  }

  _emitCloud(x, y, z, r) {
    const c = this.clouds.find((q) => q.life <= 0);
    if (!c) return;
    c.life = c.max = 1.1 + Math.random() * 0.7;
    c.sp.position.set(x + (Math.random() - 0.5) * r * 1.6, y - r * 0.6 + (Math.random() - 0.5) * r, z + (Math.random() - 0.5) * r * 1.6);
    c.vx = (Math.random() - 0.5) * 1.2;
    c.vy = 0.4 + Math.random() * 0.8;
    c.vz = (Math.random() - 0.5) * 1.2;
    c.s0 = 1.2 + r * 1.2;
    c.s1 = c.s0 * (2.4 + Math.random());
    c.sp.material.color.setHex(Math.random() < 0.3 ? 0xffe2a8 : 0xfff6e8);
    c.sp.visible = true;
  }

  _emitSpark(x, y, z) {
    const s = this.sparks.find((q) => q.life <= 0);
    if (!s) return;
    s.life = s.max = 0.7 + Math.random() * 0.6;
    s.sp.position.set(x + (Math.random() - 0.5) * 2, y + (Math.random() - 0.5) * 2, z + (Math.random() - 0.5) * 2);
    s.vx = (Math.random() - 0.5) * 2;
    s.vy = -1.5 - Math.random() * 2.5;
    s.vz = (Math.random() - 0.5) * 2;
    s.sp.visible = true;
  }

  _updateParticles(dt) {
    for (const c of this.clouds) {
      if (c.life <= 0) continue;
      c.life -= dt;
      if (c.life <= 0) {
        c.sp.visible = false;
        continue;
      }
      const k = 1 - c.life / c.max;
      c.sp.position.x += c.vx * dt;
      c.sp.position.y += c.vy * dt;
      c.sp.position.z += c.vz * dt;
      const s = c.s0 + (c.s1 - c.s0) * (1 - Math.pow(1 - k, 2));
      c.sp.scale.set(s, s * 0.62, 1);
      c.sp.material.opacity = Math.sin(Math.PI * Math.min(1, k * 1.4)) * 0.42;
    }
    for (const s of this.sparks) {
      if (s.life <= 0) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.sp.visible = false;
        continue;
      }
      const k = 1 - s.life / s.max;
      s.sp.position.x += s.vx * dt;
      s.sp.position.y += s.vy * dt;
      s.sp.position.z += s.vz * dt;
      const sc = 0.35 * (1 - k * 0.6);
      s.sp.scale.set(sc, sc, 1);
      s.sp.material.opacity = (1 - k) * 0.9;
    }
  }

  _updateCamera(dt) {
    const hp = this.head.position;
    const prog = this.headProgress;
    // 出画：屏风正前方近景；绕台：拉高拉远看全台；归画：推回屏风前
    const near = this._v.copy(this.headStartPos).addScaledVector(this.muralNormal, 30);
    near.y = this.headStartPos.y - 2.0;
    near.x -= 6 * Math.sign(this.headStartPos.x || 1);
    const ac = this.aspectComp || 1;
    // 龙绕到屏风背后时镜头抬高，越过屋脊看得见它
    const behind = sm((4 - hp.z) / 10);
    const wide = this._v2.set(THREE.MathUtils.clamp(hp.x * 0.3, -18, 18), 25 + 3.5 * behind, (72 + 4 * behind) * ac);
    const kOut = sm((this.sHead - this.sStart) / 16);
    const kBack = this.sHead > this.sHeadEnd - 26 ? sm((this.sHead - (this.sHeadEnd - 26)) / 24) : 0;
    const w = kOut * (1 - kBack);
    this.camPos.copy(near).lerp(wide, w);
    // 看点：近景盯住龙头；远景兼顾全台与龙头
    const stage = this._c.set(0, 15 + 9 * behind, 0);
    const look = this._x.copy(hp).lerp(stage, 0.45 * w);
    if (this.phase === 'wake') look.copy(this.headStartPos);
    this._camLookSm.lerp(look, Math.min(1, dt * 3.5 + (dt === 0 ? 1 : 0)));
    this.camLook.copy(this._camLookSm);
    this.camProgress = prog;
  }

  reset() {
    this.done = true;
    this.U = 0;
    this.group.visible = false;
    for (const c of this.clouds) {
      c.life = 0;
      c.sp.visible = false;
    }
    for (const s of this.sparks) {
      s.life = 0;
      s.sp.visible = false;
    }
  }
}
