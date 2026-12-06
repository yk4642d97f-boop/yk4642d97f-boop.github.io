import * as THREE from 'three';

/**
 * 黏土微缩建模工具箱（ClayKit）
 *
 * 一切静态布景都由"雕刻器" Sculptor 用圆角体 / 车削体 / 管线 / 挤出体拼装，
 * 每个零件把自己的颜色、图案（波点 / 格纹 / 条纹 / 卵石 / 木板 / 竹编…）、粗糙度、
 * 金属度、自发光、风摆写进顶点属性，最后合并成一个网格、共用一个着色器。
 * 这样一整栋楼只要几次 draw call，却能有上千个精细零件。
 */

// ---------------------------------------------------------------------------
// 参考图色板：奶油黄墙 / 钴蓝百叶 / 珊瑚红瓦 / 薄荷青水 / 粉樱 / 蜜色木
// ---------------------------------------------------------------------------
export const KP = {
  cream: 0xfbe4a2,
  creamLight: 0xfdf2d2,
  butter: 0xf7d35a,
  lemon: 0xf6c832,
  wallYellow: 0xf8d978,
  cobalt: 0x2d63c8,
  cobaltDeep: 0x1d438f,
  cobaltMid: 0x3f7fd6,
  sky: 0x8cc6ee,
  skyPale: 0xcde8f6,
  coral: 0xe8583a,
  coralDeep: 0xc43f26,
  coralLight: 0xf47b56,
  terracotta: 0xd9663f,
  orange: 0xf28a2e,
  apricot: 0xf9b26a,
  teal: 0x2f9e9a,
  tealDeep: 0x1f716f,
  mint: 0x8fd8b4,
  mintPale: 0xc8eedb,
  green: 0x4fa65a,
  greenDeep: 0x2f7d4f,
  leaf: 0x5fb85f,
  pineBlue: 0x3a7ec8,
  pineBlueDeep: 0x25599d,
  pineGreen: 0x3e9a64,
  pink: 0xf4a3b6,
  blossom: 0xf7bfcf,
  rose: 0xe0607e,
  lilac: 0xb9a6e2,
  purple: 0x8a6cc4,
  white: 0xfdf8ee,
  paper: 0xfbf1dc,
  ink: 0x22305e,
  wood: 0xc0814f,
  woodLight: 0xdca374,
  woodDark: 0x8c5434,
  woodDeep: 0x6b3d24,
  honey: 0xd99a5b,
  stone: 0xeed7a6,
  stoneWarm: 0xf1c98c,
  stoneShadow: 0xc9a878,
  stoneGrey: 0xb9b2a4,
  red: 0xe0402f,
  gold: 0xf2bd45,
  brass: 0xd9a443,
  copper: 0xd27a3c,
  bronze: 0xb98a3e,
  skin: 0xf6d2b6,
  skinWarm: 0xebb995,
  skinTan: 0xd99f78,
  hair: 0x2a2433,
  black: 0x2b2630,
  lacquer: 0x2a2230,
};

export const PAT = {
  NONE: 0,
  DOTS: 1,
  GINGHAM: 2,
  STRIPE_U: 3,
  STRIPE_V: 4,
  BANDS_V: 5,
  CHECKER: 6,
  SPRINKLE: 7,
  COBBLE: 8,
  PLANK: 9,
  WEAVE: 10,
  DOTS_SMALL: 11,
  GRID: 12,
  CENTER_BAND: 13,
  ZIGZAG: 14,
  BRICK: 15,
};

export const PROJ = { UV: 0, TOP: 1, FRONT: 2, SIDE: 3 };

const DEFAULTS = {
  color: 0xffffff,
  color2: 0x22305e,
  pat: 0,
  patScale: 1,
  aspect: 1,
  proj: 0,
  rough: 0.74,
  metal: 0,
  glow: 0,
  sway: 0,
};

const _colorCache = new Map();
function linColor(hex) {
  let c = _colorCache.get(hex);
  if (!c) {
    const col = new THREE.Color(hex);
    c = [col.r, col.g, col.b];
    _colorCache.set(hex, c);
  }
  return c;
}

// ---------------------------------------------------------------------------
// 共享时间与着色器
// ---------------------------------------------------------------------------
export const KIT_TIME = { value: 0 };
export function updateKitTime(t) {
  KIT_TIME.value = t;
}

const KIT_VERT_DECL = /* glsl */ `
attribute vec2 kitUv;
attribute vec3 aCol2;
attribute vec4 aPat;
attribute vec4 aMat;
uniform float uKitTime;
varying vec2 vKitUv;
varying vec3 vKitCol2;
varying vec4 vKitPat;
varying vec4 vKitMat;
varying vec3 vKitObj;
varying vec3 vKitWorld;
`;

const KIT_VERT_BEGIN = /* glsl */ `
  vKitUv = kitUv;
  vKitCol2 = aCol2;
  vKitPat = aPat;
  vKitMat = aMat;
  vKitObj = transformed;
  if ( aMat.w > 0.0 ) {
    vec4 kitW0 = modelMatrix * vec4( transformed, 1.0 );
    float kitS = sin( uKitTime * 1.55 + kitW0.x * 0.45 + kitW0.z * 0.3 ) + 0.45 * sin( uKitTime * 2.6 + kitW0.y * 0.9 );
    transformed.x += kitS * aMat.w * 0.055;
    transformed.z += cos( uKitTime * 1.25 + kitW0.x * 0.5 ) * aMat.w * 0.03;
    transformed.y += sin( uKitTime * 1.9 + kitW0.x ) * aMat.w * 0.012;
  }
`;

const KIT_VERT_WORLD = /* glsl */ `
  {
    vec4 kitWp = vec4( transformed, 1.0 );
    #ifdef USE_INSTANCING
      kitWp = instanceMatrix * kitWp;
    #endif
    vKitWorld = ( modelMatrix * kitWp ).xyz;
  }
`;

const KIT_FRAG_DECL = /* glsl */ `
uniform float uKitTime;
uniform float uDissolve;
uniform float uGlowBoost;
uniform float uKitSat;
varying vec2 vKitUv;
varying vec3 vKitCol2;
varying vec4 vKitPat;
varying vec4 vKitMat;
varying vec3 vKitObj;
varying vec3 vKitWorld;

float kitHash2( vec2 p ) {
  vec3 p3 = fract( vec3( p.xyx ) * 0.1031 );
  p3 += dot( p3, p3.yzx + 33.33 );
  return fract( ( p3.x + p3.y ) * p3.z );
}
float kitHash3( vec3 p3 ) {
  p3 = fract( p3 * 0.1031 );
  p3 += dot( p3, p3.zyx + 31.32 );
  return fract( ( p3.x + p3.y ) * p3.z );
}
float kitNoise2( vec2 p ) {
  vec2 i = floor( p ); vec2 f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( kitHash2( i ), kitHash2( i + vec2( 1.0, 0.0 ) ), f.x ),
              mix( kitHash2( i + vec2( 0.0, 1.0 ) ), kitHash2( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
}
float kitNoise3( vec3 x ) {
  vec3 i = floor( x ); vec3 f = fract( x );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix(
    mix( mix( kitHash3( i ), kitHash3( i + vec3( 1, 0, 0 ) ), f.x ),
         mix( kitHash3( i + vec3( 0, 1, 0 ) ), kitHash3( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
    mix( mix( kitHash3( i + vec3( 0, 0, 1 ) ), kitHash3( i + vec3( 1, 0, 1 ) ), f.x ),
         mix( kitHash3( i + vec3( 0, 1, 1 ) ), kitHash3( i + vec3( 1, 1, 1 ) ), f.x ), f.y ),
    f.z );
}
float kitAA( float d ) {
  float w = max( fwidth( d ), 1e-4 );
  return clamp( d / w + 0.5, 0.0, 1.0 );
}
vec2 kitPatCoord() {
  int proj = int( vKitPat.w + 0.5 );
  vec2 p = vKitUv;
  if ( proj == 1 ) p = vKitObj.xz;
  else if ( proj == 2 ) p = vKitObj.xy;
  else if ( proj == 3 ) p = vKitObj.zy;
  return p * vec2( vKitPat.y * vKitPat.z, vKitPat.y );
}
// x = 混入第二色的遮罩, y = 固有色明度调制
vec2 kitPattern() {
  int t = int( vKitPat.x + 0.5 );
  if ( t == 0 ) return vec2( 0.0, 1.0 );
  if ( t == 13 ) {
    return vec2( kitAA( vKitPat.z - abs( vKitUv.y - 0.5 ) ), 1.0 );
  }
  vec2 p = kitPatCoord();
  if ( t == 1 || t == 11 ) {
    vec2 q = p; q.x += 0.5 * mod( floor( q.y ), 2.0 );
    vec2 f = fract( q ) - 0.5;
    return vec2( kitAA( ( t == 1 ? 0.25 : 0.14 ) - length( f ) ), 1.0 );
  }
  if ( t == 2 ) {
    vec2 f = fract( p );
    float a = kitAA( 0.25 - abs( f.x - 0.5 ) );
    float b = kitAA( 0.25 - abs( f.y - 0.5 ) );
    return vec2( ( a + b ) * 0.5, 1.0 );
  }
  if ( t == 3 ) return vec2( kitAA( 0.25 - abs( fract( p.x ) - 0.5 ) ), 1.0 );
  if ( t == 4 ) return vec2( kitAA( 0.25 - abs( fract( p.y ) - 0.5 ) ), 1.0 );
  if ( t == 5 ) return vec2( kitAA( 0.085 - abs( fract( p.y ) - 0.5 ) ), 1.0 );
  if ( t == 6 ) {
    float s = sin( p.x * 3.14159265 ) * sin( p.y * 3.14159265 );
    return vec2( kitAA( s ), 1.0 );
  }
  if ( t == 7 ) {
    vec2 i = floor( p ); vec2 f = fract( p );
    vec2 c = vec2( kitHash2( i + 7.1 ), kitHash2( i + 3.7 ) ) * 0.56 + 0.22;
    float r = 0.07 + 0.09 * kitHash2( i + 1.3 );
    return vec2( kitAA( r - length( f - c ) ) * step( 0.42, kitHash2( i ) ), 1.0 );
  }
  if ( t == 8 || t == 15 ) {
    vec2 q = p;
    float row = floor( q.y );
    q.x += 0.5 * mod( row, 2.0 ) + ( t == 8 ? 0.21 * kitHash2( vec2( row, 3.0 ) ) : 0.0 );
    vec2 i = floor( q );
    vec2 a = abs( fract( q ) - 0.5 );
    vec2 qq = a - ( t == 8 ? vec2( 0.40, 0.37 ) : vec2( 0.45, 0.40 ) );
    float sd = length( max( qq, 0.0 ) ) + min( max( qq.x, qq.y ), 0.0 ) - ( t == 8 ? 0.07 : 0.025 );
    float mortar = kitAA( sd );
    float vary = 0.84 + 0.3 * kitHash2( i );
    vary *= 1.0 - 0.12 * smoothstep( -0.14, 0.0, sd );
    vary *= 1.0 + 0.06 * ( kitNoise2( p * 3.1 ) - 0.5 );
    return vec2( mortar, vary );
  }
  if ( t == 9 ) {
    float row = floor( p.y );
    float x = p.x * 0.22 + kitHash2( vec2( row, 1.0 ) ) * 4.0;
    float seamY = kitAA( 0.035 - min( fract( p.y ), 1.0 - fract( p.y ) ) );
    float seamX = kitAA( 0.012 - min( fract( x ), 1.0 - fract( x ) ) );
    float vary = 0.88 + 0.2 * kitHash2( vec2( row, floor( x ) ) );
    vary *= 1.0 + 0.06 * sin( p.y * 31.0 + kitNoise2( p * vec2( 0.6, 5.0 ) ) * 5.0 );
    return vec2( max( seamY, seamX ), vary );
  }
  if ( t == 10 ) {
    vec2 f = fract( p ); vec2 i = floor( p );
    float horiz = mod( i.x + i.y, 2.0 );
    float s = horiz > 0.5 ? abs( f.y - 0.5 ) : abs( f.x - 0.5 );
    float vary = 0.92 + 0.14 * horiz;
    vary *= 1.0 - 0.28 * smoothstep( 0.28, 0.5, s );
    return vec2( 0.0, vary );
  }
  if ( t == 12 ) {
    vec2 f = fract( p );
    float d = min( min( f.x, 1.0 - f.x ), min( f.y, 1.0 - f.y ) );
    return vec2( kitAA( 0.07 - d ), 1.0 );
  }
  if ( t == 14 ) {
    float z = abs( fract( p.x ) - 0.5 ) * 0.5;
    return vec2( kitAA( 0.18 - abs( fract( p.y + z ) - 0.5 ) ), 1.0 );
  }
  return vec2( 0.0, 1.0 );
}
`;

const KIT_FRAG_DISSOLVE = /* glsl */ `
  if ( uDissolve > 0.001 ) {
    float kitDn = kitNoise3( vKitWorld * 0.55 ) * 0.72 + kitHash3( floor( vKitWorld * 9.0 ) ) * 0.28;
    if ( kitDn < uDissolve * 1.04 ) discard;
  }
`;

const KIT_FRAG_COLOR = /* glsl */ `
  {
    vec2 kitP = kitPattern();
    diffuseColor.rgb *= kitP.y;
    diffuseColor.rgb = mix( diffuseColor.rgb, vKitCol2, kitP.x );
  }
`;

const KIT_FRAG_FINAL = /* glsl */ `
  {
    vec3 kc = outgoingLight;
    float kl = dot( kc, vec3( 0.2126, 0.7152, 0.0722 ) );
    // 绘本比物理渲染更"浓"
    kc = mix( vec3( kl ), kc, uKitSat );
    // 暖陶土暗部：黏土在背光处偏暖棕、带一点玫瑰色，永不发灰
    float kSh = 1.0 - smoothstep( 0.015, 0.34, kl );
    kc = mix( kc, kc * vec3( 1.10, 0.95, 0.93 ) + vec3( 0.020, 0.012, 0.022 ), kSh * 0.62 );
    // 天光冷边：只在轮廓扫一道，定住"棚拍微缩"的体积
    vec3 kView = normalize( vViewPosition );
    float kFr = pow( 1.0 - clamp( dot( normal, kView ), 0.0, 1.0 ), 3.0 );
    kc += vec3( 0.60, 0.78, 1.0 ) * kFr * 0.13 * ( 1.0 - vKitMat.y ) * ( 0.4 + 0.6 * smoothstep( 0.05, 0.5, kl ) );
    // 手捏指痕 + 细砂
    float kG = kitNoise3( vKitObj * 19.0 ) * 0.62 + kitHash3( floor( vKitObj * 140.0 ) ) * 0.38;
    kc *= 1.0 + ( kG - 0.5 ) * 0.055 * ( 1.0 - vKitMat.y * 0.6 );
    outgoingLight = kc;
  }
`;

/**
 * 创建 ClayKit 共享材质（同一份 GLSL 程序，可用多个实例承载不同的溶解 / 透明参数）
 */
export function createKitMaterial({
  transparent = false,
  opacity = 1,
  side = THREE.FrontSide,
  depthWrite = true,
  emissive = 0x000000,
  emissiveIntensity = 1,
  saturation = 1.2,
  name = 'kit',
} = {}) {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    metalness: 0,
    transparent,
    opacity,
    side,
    depthWrite,
    emissive,
    emissiveIntensity,
  });
  mat.name = name;
  const kitUniforms = {
    uDissolve: { value: 0 },
    uGlowBoost: { value: 1 },
    uKitSat: { value: saturation },
  };
  mat.userData.kit = kitUniforms;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uKitTime = KIT_TIME;
    shader.uniforms.uDissolve = kitUniforms.uDissolve;
    shader.uniforms.uGlowBoost = kitUniforms.uGlowBoost;
    shader.uniforms.uKitSat = kitUniforms.uKitSat;

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${KIT_VERT_DECL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${KIT_VERT_BEGIN}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${KIT_VERT_WORLD}`);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${KIT_FRAG_DECL}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${KIT_FRAG_DISSOLVE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${KIT_FRAG_COLOR}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = vKitMat.x;`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\nmetalnessFactor = vKitMat.y;`)
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vKitMat.z * uGlowBoost;`
      )
      .replace('#include <opaque_fragment>', `${KIT_FRAG_FINAL}\n#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'claykit-v3';
  return mat;
}

/** 全局共享的主材质（绝大多数布景用这一份） */
let _sharedKitMat = null;
export function kitMaterial() {
  if (!_sharedKitMat) _sharedKitMat = createKitMaterial({ name: 'kit-shared' });
  return _sharedKitMat;
}

/**
 * 实例化网格（看客人群）专用的同款材质。
 * 同一个材质若同时挂在普通网格与 InstancedMesh 上，渲染器每画一个物体都要在两种着色器变体之间来回切换、
 * 重算一次程序参数键——实测每帧白白多花 2~5ms。分开两份实例，各走各的变体。
 */
let _instancedKitMat = null;
export function kitInstancedMaterial() {
  if (!_instancedKitMat) _instancedKitMat = createKitMaterial({ name: 'kit-instanced' });
  return _instancedKitMat;
}

// ---------------------------------------------------------------------------
// 基础几何
// ---------------------------------------------------------------------------

/** 圆角盒：边缘是真圆弧（两圈过渡顶点），黏土体积感的关键 */
export function roundedBoxGeo(w, h, d, r = 0.05) {
  const hx = w / 2;
  const hy = h / 2;
  const hz = d / 2;
  r = Math.max(0, Math.min(r, hx - 1e-4, hy - 1e-4, hz - 1e-4));
  if (r < 2e-3) return new THREE.BoxGeometry(w, h, d);
  const k = r * (1 - Math.tan(Math.PI / 8));
  const coords = (hs) => {
    const raw = [-hs, -hs + k, -hs + r, hs - r, hs - k, hs];
    const out = [];
    for (const c of raw) {
      if (out.length === 0 || c - out[out.length - 1] > 1e-5) out.push(c);
    }
    return out;
  };
  const cx = coords(hx);
  const cy = coords(hy);
  const cz = coords(hz);
  const ix = hx - r;
  const iy = hy - r;
  const iz = hz - r;
  const pos = [];
  const nor = [];
  const uv = [];
  const idx = [];
  const faces = [
    { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], cu: cx, cv: cy, hn: hz },
    { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0], cu: cx, cv: cy, hn: hz },
    { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0], cu: cz, cv: cy, hn: hx },
    { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], cu: cz, cv: cy, hn: hx },
    { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1], cu: cx, cv: cz, hn: hy },
    { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1], cu: cx, cv: cz, hn: hy },
  ];
  for (const f of faces) {
    const base = pos.length / 3;
    const nu = f.cu.length;
    const nv = f.cv.length;
    const u0 = f.cu[0];
    const uSpan = f.cu[nu - 1] - u0;
    const v0 = f.cv[0];
    const vSpan = f.cv[nv - 1] - v0;
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const a = f.cu[i];
        const b = f.cv[j];
        const px = f.u[0] * a + f.v[0] * b + f.n[0] * f.hn;
        const py = f.u[1] * a + f.v[1] * b + f.n[1] * f.hn;
        const pz = f.u[2] * a + f.v[2] * b + f.n[2] * f.hn;
        const qx = Math.max(-ix, Math.min(ix, px));
        const qy = Math.max(-iy, Math.min(iy, py));
        const qz = Math.max(-iz, Math.min(iz, pz));
        let dx = px - qx;
        let dy = py - qy;
        let dz = pz - qz;
        const L = Math.hypot(dx, dy, dz) || 1;
        dx /= L;
        dy /= L;
        dz /= L;
        pos.push(qx + dx * r, qy + dy * r, qz + dz * r);
        nor.push(dx, dy, dz);
        uv.push((a - u0) / uSpan, (b - v0) / vSpan);
      }
    }
    for (let j = 0; j < nv - 1; j++) {
      for (let i = 0; i < nu - 1; i++) {
        const a = base + j * nu + i;
        const b = a + 1;
        const c = a + nu + 1;
        const d = a + nu;
        idx.push(a, b, c, a, c, d);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** 圆角圆柱（"饼"）：车削出带圆倒角的轮廓 */
export function roundedCylGeo(radius, height, bevel = 0.05, seg = 24, radiusTop = null) {
  const rt = radiusTop ?? radius;
  const b = Math.max(0.001, Math.min(bevel, Math.min(radius, rt) * 0.5, height * 0.45));
  const pts = [];
  const h2 = height / 2;
  pts.push(new THREE.Vector2(0, -h2));
  for (let k = 0; k <= 4; k++) {
    const a = -Math.PI / 2 + (k / 4) * (Math.PI / 2);
    pts.push(new THREE.Vector2(radius - b + b * Math.cos(a), -h2 + b + b * Math.sin(a)));
  }
  for (let k = 0; k <= 4; k++) {
    const a = (k / 4) * (Math.PI / 2);
    pts.push(new THREE.Vector2(rt - b + b * Math.cos(a), h2 - b + b * Math.sin(a)));
  }
  pts.push(new THREE.Vector2(0, h2));
  return new THREE.LatheGeometry(pts, seg);
}

/** 悬链线采样（灯笼串 / 彩旗绳） */
export function catenary(p0, p1, sag = 0.6, n = 16) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    out.push([
      p0[0] + (p1[0] - p0[0]) * t,
      p0[1] + (p1[1] - p0[1]) * t - Math.sin(t * Math.PI) * sag,
      p0[2] + (p1[2] - p0[2]) * t,
    ]);
  }
  return out;
}

function toV3(a) {
  return a.isVector3 ? a : new THREE.Vector3(a[0], a[1], a[2]);
}

const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

function composeMatrix(pos, rot, scl) {
  _p.set(0, 0, 0);
  if (pos) _p.set(pos[0], pos[1], pos[2]);
  _e.set(0, 0, 0);
  if (rot) _e.set(rot[0] || 0, rot[1] || 0, rot[2] || 0, rot[3] || 'XYZ');
  _q.setFromEuler(_e);
  if (scl === undefined || scl === null) _s.set(1, 1, 1);
  else if (typeof scl === 'number') _s.set(scl, scl, scl);
  else _s.set(scl[0], scl[1], scl[2]);
  return new THREE.Matrix4().compose(_p, _q, _s);
}

// ---------------------------------------------------------------------------
// 雕刻器：零件累积 -> 合并网格
// ---------------------------------------------------------------------------
export class Sculptor {
  constructor() {
    this.parts = [];
    this.stack = [new THREE.Matrix4()];
    this.vertexCount = 0;
  }

  get top() {
    return this.stack[this.stack.length - 1];
  }

  push(pos, rot, scl) {
    const m = composeMatrix(pos, rot, scl);
    this.stack.push(this.top.clone().multiply(m));
    return this;
  }

  pop() {
    if (this.stack.length > 1) this.stack.pop();
    return this;
  }

  /** 加入任意几何（会被就地变换并吸收） */
  add(geo, o = {}, pos, rot, scl) {
    const m = composeMatrix(pos, rot, scl).premultiply(this.top);
    geo.applyMatrix4(m);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const n = geo.attributes.position.count;
    let index = geo.index ? geo.index.array : null;
    if (!index) {
      index = new Uint32Array(n);
      for (let i = 0; i < n; i++) index[i] = i;
    }
    if (m.determinant() < 0) {
      const flipped = new Uint32Array(index.length);
      for (let i = 0; i < index.length; i += 3) {
        flipped[i] = index[i];
        flipped[i + 1] = index[i + 2];
        flipped[i + 2] = index[i + 1];
      }
      index = flipped;
    }
    const resolved = { ...DEFAULTS, ...o };
    this.parts.push({
      n,
      pos: geo.attributes.position.array,
      nor: geo.attributes.normal.array,
      uv: geo.attributes.uv ? geo.attributes.uv.array : null,
      index,
      o: resolved,
    });
    this.vertexCount += n;
    return this;
  }

  box(w, h, d, o = {}, pos, rot, scl) {
    return this.add(roundedBoxGeo(w, h, d, o.r ?? 0.04), o, pos, rot, scl);
  }

  sphere(r, o = {}, pos, rot, scl) {
    return this.add(
      new THREE.SphereGeometry(r, o.ws ?? 16, o.hs ?? 12, 0, Math.PI * 2, o.thetaStart ?? 0, o.thetaLength ?? Math.PI),
      o,
      pos,
      rot,
      scl
    );
  }

  cyl(rTop, rBot, h, o = {}, pos, rot, scl) {
    return this.add(new THREE.CylinderGeometry(rTop, rBot, h, o.seg ?? 16, 1, o.open ?? false), o, pos, rot, scl);
  }

  puck(r, h, o = {}, pos, rot, scl) {
    return this.add(roundedCylGeo(r, h, o.bevel ?? Math.min(0.06, h * 0.3), o.seg ?? 24, o.rTop ?? null), o, pos, rot, scl);
  }

  cone(r, h, o = {}, pos, rot, scl) {
    return this.add(new THREE.ConeGeometry(r, h, o.seg ?? 12, 1, o.open ?? false), o, pos, rot, scl);
  }

  torus(R, r, o = {}, pos, rot, scl) {
    return this.add(new THREE.TorusGeometry(R, r, o.rseg ?? 8, o.tseg ?? 24, o.arc ?? Math.PI * 2), o, pos, rot, scl);
  }

  capsule(r, len, o = {}, pos, rot, scl) {
    return this.add(new THREE.CapsuleGeometry(r, len, o.capSeg ?? 4, o.seg ?? 12), o, pos, rot, scl);
  }

  /** 车削：points 为 [[r, y], ...]，自下而上 */
  lathe(points, o = {}, pos, rot, scl) {
    const v2 = points.map((p) => new THREE.Vector2(Math.max(0, p[0]), p[1]));
    return this.add(new THREE.LatheGeometry(v2, o.seg ?? 24, o.phiStart ?? 0, o.phiLength ?? Math.PI * 2), o, pos, rot, scl);
  }

  /** 管线：points 为 [[x,y,z], ...] */
  tube(points, radius, o = {}, pos, rot, scl) {
    const curve = new THREE.CatmullRomCurve3(points.map(toV3), false, o.curveType ?? 'centripetal');
    return this.add(new THREE.TubeGeometry(curve, o.tseg ?? Math.max(6, points.length * 4), radius, o.rseg ?? 6, false), o, pos, rot, scl);
  }

  extrude(shape, depth, o = {}, pos, rot, scl) {
    const bevel = o.bevel ?? 0;
    const g = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: o.bevelSeg ?? 2,
      curveSegments: o.curveSeg ?? 16,
    });
    g.translate(0, 0, -depth / 2);
    return this.add(g, o, pos, rot, scl);
  }

  plane(w, h, o = {}, pos, rot, scl) {
    return this.add(new THREE.PlaneGeometry(w, h, o.wseg ?? 1, o.hseg ?? 1), o, pos, rot, scl);
  }

  /** 合并成单个网格 */
  build(material = kitMaterial(), { cast = true, receive = true, name = 'kit-mesh' } = {}) {
    const geo = mergeParts(this.parts);
    this.parts = [];
    this.vertexCount = 0;
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    mesh.name = name;
    return mesh;
  }

  /** 生成并直接挂到父节点；没有零件则返回 null */
  buildInto(parent, material, opts) {
    if (this.parts.length === 0) return null;
    const mesh = this.build(material, opts);
    parent.add(mesh);
    return mesh;
  }
}

function mergeParts(parts) {
  let vCount = 0;
  let iCount = 0;
  for (const p of parts) {
    vCount += p.n;
    iCount += p.index.length;
  }
  const pos = new Float32Array(vCount * 3);
  const nor = new Float32Array(vCount * 3);
  const uv = new Float32Array(vCount * 2);
  const col = new Float32Array(vCount * 3);
  const col2 = new Float32Array(vCount * 3);
  const pat = new Float32Array(vCount * 4);
  const mat = new Float32Array(vCount * 4);
  const idx = vCount > 65535 ? new Uint32Array(iCount) : new Uint16Array(iCount);
  let vo = 0;
  let io = 0;
  for (const p of parts) {
    pos.set(p.pos.subarray(0, p.n * 3), vo * 3);
    nor.set(p.nor.subarray(0, p.n * 3), vo * 3);
    // 退化三角（车削极点、零厚度挤出）会留下长度为 0 的法线：着色器里 normalize(0) = NaN，
    // 单个 NaN 像素会被辉光的模糊链放大成整块黑屏（标题画面"黑白闪"的元凶）。在这里一次性修正。
    for (let k = vo * 3, kEnd = (vo + p.n) * 3; k < kEnd; k += 3) {
      const l2 = nor[k] * nor[k] + nor[k + 1] * nor[k + 1] + nor[k + 2] * nor[k + 2];
      if (!(l2 > 1e-8)) {
        nor[k] = 0;
        nor[k + 1] = 1;
        nor[k + 2] = 0;
      }
    }
    if (p.uv) uv.set(p.uv.subarray(0, p.n * 2), vo * 2);
    const c1 = linColor(p.o.color);
    const c2 = linColor(p.o.color2);
    const o = p.o;
    for (let i = 0; i < p.n; i++) {
      const v = vo + i;
      col[v * 3] = c1[0];
      col[v * 3 + 1] = c1[1];
      col[v * 3 + 2] = c1[2];
      col2[v * 3] = c2[0];
      col2[v * 3 + 1] = c2[1];
      col2[v * 3 + 2] = c2[2];
      pat[v * 4] = o.pat;
      pat[v * 4 + 1] = o.patScale;
      pat[v * 4 + 2] = o.aspect;
      pat[v * 4 + 3] = o.proj;
      mat[v * 4] = o.rough;
      mat[v * 4 + 1] = o.metal;
      mat[v * 4 + 2] = o.glow;
      mat[v * 4 + 3] = o.sway;
    }
    for (let k = 0; k < p.index.length; k++) idx[io + k] = p.index[k] + vo;
    vo += p.n;
    io += p.index.length;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('kitUv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aCol2', new THREE.BufferAttribute(col2, 3));
  g.setAttribute('aPat', new THREE.BufferAttribute(pat, 4));
  g.setAttribute('aMat', new THREE.BufferAttribute(mat, 4));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

/** 便捷：用一个回调雕一个独立网格 */
export function sculpt(fn, material = kitMaterial(), opts) {
  const S = new Sculptor();
  fn(S);
  return S.build(material, opts);
}
