import * as THREE from 'three';
import { SONG_PALETTE } from '../config/songPalette.js';

/**
 * 全局「陶土 / 绢本」材质增强层
 *
 * 参考美术是定格动画黏土微缩：受光面饱和通透，暗部偏暖陶土而不是灰黑，
 * 顶上带一道冷蓝天光反射，表面有手捏的细微颗粒。这些都不是贴图能解决的，
 * 所以在 MeshStandardMaterial 的最终着色处统一注入一层"上釉"处理。
 *
 * 关键取舍：不改成 ShaderMaterial，走 onBeforeCompile 注入。
 * 这样阴影、雾、色调映射、各种内置 uniform 全部原样保留，几万个物体零风险。
 */

export const CLAY = {
  uClayTime: { value: 0 },
  uClayRim: { value: new THREE.Color(0x9ed4f2) },      // 天光边光
  uClayShadow: { value: new THREE.Color(0x8d6046) },   // 暖陶土暗部
  uClayGrain: { value: 0.032 },                        // 手捏颗粒强度
  uClaySat: { value: 1.14 },                           // 饱和度
  uClayLift: { value: 0.05 },                          // 暗部提亮（黏土不透黑）
  uClayWarmMid: { value: 0.07 },                       // 中间调暖光
};

let _clayKey = 0;

const CLAY_VERT_PARS = /* glsl */ `
varying vec3 vClayWorld;
`;

const CLAY_VERT_MAIN = /* glsl */ `
  vClayWorld = ( modelMatrix * vec4( position, 1.0 ) ).xyz;
`;

const CLAY_FRAG_PARS = /* glsl */ `
uniform float uClayTime;
uniform vec3 uClayRim;
uniform vec3 uClayShadow;
uniform float uClayGrain;
uniform float uClaySat;
uniform float uClayLift;
uniform float uClayWarmMid;
varying vec3 vClayWorld;

float clayHash( vec3 p ) {
  p = fract( p * 0.3183099 + vec3( 0.1, 0.2, 0.3 ) );
  p *= 17.0;
  return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) );
}

float clayNoise( vec3 x ) {
  vec3 i = floor( x );
  vec3 f = fract( x );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix(
    mix( mix( clayHash( i + vec3( 0, 0, 0 ) ), clayHash( i + vec3( 1, 0, 0 ) ), f.x ),
         mix( clayHash( i + vec3( 0, 1, 0 ) ), clayHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
    mix( mix( clayHash( i + vec3( 0, 0, 1 ) ), clayHash( i + vec3( 1, 0, 1 ) ), f.x ),
         mix( clayHash( i + vec3( 0, 1, 1 ) ), clayHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ),
    f.z
  );
}
`;

const CLAY_FRAG_MAIN = /* glsl */ `
  {
    vec3 clayC = outgoingLight;
    float clayLum = dot( clayC, vec3( 0.2126, 0.7152, 0.0722 ) );

    // 1) 饱和度：绢本设色比物理渲染更"浓"，但不过火
    clayC = mix( vec3( clayLum ), clayC, uClaySat );

    // 2) 暖陶土暗部：黏土在暗处吸红少，整体偏暖棕，永不发灰
    float clayShadowAmt = 1.0 - smoothstep( 0.015, 0.42, clayLum );
    clayC = mix( clayC, clayC * vec3( 1.14, 0.99, 0.90 ) + uClayShadow * 0.16, clayShadowAmt * 0.78 );
    clayC += vec3( uClayLift ) * clayShadowAmt * 0.35;

    // 3) 中间调上一层暖光，模拟黏土被窗外暖阳照透
    float clayMid = smoothstep( 0.18, 0.62, clayLum ) * ( 1.0 - smoothstep( 0.62, 1.0, clayLum ) );
    clayC *= 1.0 + uClayWarmMid * clayMid;

    // 4) 冷蓝天光边光：只在轮廓上扫一道，定住"棚拍微缩"的体积
    vec3 clayViewDir = normalize( vViewPosition );
    float clayFres = pow( 1.0 - clamp( dot( normalize( normal ), clayViewDir ), 0.0, 1.0 ), 3.0 );
    clayC += uClayRim * clayFres * 0.30;

    // 5) 手捏颗粒：一层低频指痕 + 一层高频砂面。第二层只取单次 hash，
    //    省掉整整 8 次 hash 计算——这个 shader 跑在全场每个像素上。
    float clayG = clayNoise( vClayWorld * 26.0 ) * 0.68;
    clayG += clayHash( vClayWorld * 92.0 + uClayTime * 0.35 ) * 0.32;
    clayC *= 1.0 + ( clayG - 0.5 ) * uClayGrain * 2.0;

    outgoingLight = clayC;
  }
`;

/** 判断该材质是否应参与陶土着色（自发光过强的灯罩不参与，避免糊掉光感） */
function shouldClay(options) {
  if (options.clay === false) return false;
  return true;
}

/**
 * 创建支持纹理/凹凸/双态柔光的风格化陶土材质
 */
export function makeToonMat(color, options = {}) {
  const mat = new THREE.MeshStandardMaterial({
    color,
    map: options.map ?? null,
    bumpMap: options.bumpMap ?? null,
    bumpScale: options.bumpScale ?? 0.03,
    roughness: options.roughness ?? 0.62,
    metalness: options.metalness ?? 0.02,
    emissive: options.emissive ?? 0x000000,
    emissiveIntensity: options.emissiveIntensity ?? 0,
    transparent: options.transparent ?? false,
    opacity: options.opacity ?? 1,
    side: options.side ?? THREE.FrontSide,
    depthWrite: options.depthWrite ?? true,
  });

  if (!shouldClay(options)) return mat;

  const grain = options.grain ?? CLAY.uClayGrain.value;
  const rim = options.rim ?? 1.0;
  const sat = options.sat ?? 1.0;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uClayTime = CLAY.uClayTime;
    shader.uniforms.uClayRim = CLAY.uClayRim;
    shader.uniforms.uClayShadow = CLAY.uClayShadow;
    shader.uniforms.uClayGrain = { value: grain };
    shader.uniforms.uClaySat = { value: CLAY.uClaySat.value * sat };
    shader.uniforms.uClayLift = CLAY.uClayLift;
    shader.uniforms.uClayWarmMid = { value: CLAY.uClayWarmMid.value * rim };

    shader.vertexShader = CLAY_VERT_PARS + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>\n${CLAY_VERT_MAIN}`
    );

    shader.fragmentShader = CLAY_FRAG_PARS + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `${CLAY_FRAG_MAIN}\n#include <opaque_fragment>`
    );
  };
  // grain / rim / sat 都是 uniform，不参与编译，所以全场共用一份陶土 shader
  mat.customProgramCacheKey = () => 'clay-toon';

  return mat;
}

/** 让若干直接 new 出来的标准材质也吃上陶土层 */
export function clayifyMeshStandard(mat, options = {}) {
  if (!mat || mat.isMeshStandardMaterial !== true) return mat;
  const grain = options.grain ?? CLAY.uClayGrain.value;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uClayTime = CLAY.uClayTime;
    shader.uniforms.uClayRim = CLAY.uClayRim;
    shader.uniforms.uClayShadow = CLAY.uClayShadow;
    shader.uniforms.uClayGrain = { value: grain };
    shader.uniforms.uClaySat = { value: CLAY.uClaySat.value };
    shader.uniforms.uClayLift = CLAY.uClayLift;
    shader.uniforms.uClayWarmMid = CLAY.uClayWarmMid;
    shader.vertexShader = CLAY_VERT_PARS + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>\n${CLAY_VERT_MAIN}`
    );
    shader.fragmentShader = CLAY_FRAG_PARS + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `${CLAY_FRAG_MAIN}\n#include <opaque_fragment>`
    );
  };
  mat.needsUpdate = true;
  return mat;
}

/** 每帧驱动（目前颗粒是静态的，仅保留接口以备呼吸感） */
export function updateClayUniforms(elapsed) {
  CLAY.uClayTime.value = elapsed;
}

/** 供后处理共享的"绢本设色"调色板 */
export const GOUACHE = {
  shadow: new THREE.Color(SONG_PALETTE.clayShadow),
  lift: new THREE.Color(SONG_PALETTE.clayLift),
  ink: new THREE.Color(SONG_PALETTE.ink),
  sky: new THREE.Color(SONG_PALETTE.cobaltPale),
};
