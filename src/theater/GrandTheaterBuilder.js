import * as THREE from 'three';
import { SONG_PALETTE } from '../config/songPalette.js';
import { KP, PAT, PROJ, Sculptor, kitMaterial } from '../art/ClayKit.js';
import * as D from '../art/Decor.js';
import { createCrowd } from '../art/Figures.js';
import { attachIndicators } from '../world/SongPropsBuilder.js';
import { createSteamPuffTexture } from '../world/ProceduralTextures.js';
import { SHADOW_LAMP, puppetZForShadowY, createPiyingCloudTexture } from './ShadowPlay.js';

const M = () => kitMaterial();

function attachRigIndicators(group, glyphKind, ringY = 0, glyphY = 2.4, scale = 1.35) {
  attachIndicators(group, glyphKind, { ringY, ringZ: 0.7, ringScale: scale, glyphY, glyphZ: 0.85, glyphScale: 1.6 });
}

/** 背景天幕：一幅会"回暖"的墨线壁画 —— 冬夜靛蓝（空场）→ 晴日奶油（满堂） */
function createMuralMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uWarmth: { value: 0.25 }, uTime: { value: 0 }, uMoonPulse: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uWarmth;
      uniform float uTime;
      uniform float uMoonPulse;
      varying vec2 vUv;
      const vec3 INK = vec3(0.13, 0.19, 0.37);
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float band(float d, float w) { return 1.0 - smoothstep(w * 0.5, w, abs(d)); }
      void main() {
        vec2 uv = vUv;
        float w = clamp(uWarmth, 0.0, 1.0);
        vec3 topC = mix(vec3(0.07, 0.10, 0.27), vec3(0.20, 0.52, 0.88), w);
        vec3 botC = mix(vec3(0.25, 0.30, 0.52), vec3(0.97, 0.88, 0.66), w);
        vec3 col = mix(botC, topC, smoothstep(0.25, 0.95, uv.y));
        // 星（冷）
        float st = step(0.996, hash(floor(uv * vec2(420.0, 160.0))));
        col += vec3(1.0, 0.95, 0.8) * st * (1.0 - w) * 0.9;
        // 日 / 月
        vec2 sc = (uv - vec2(0.78, 0.78)) * vec2(2.85, 1.0);
        float r = length(sc);
        vec3 discC = mix(vec3(0.95, 0.94, 0.85), vec3(1.0, 0.86, 0.42), w);
        col = mix(col, discC, 1.0 - smoothstep(0.075, 0.08, r));
        col = mix(col, INK, band(r - 0.08, 0.006));
        // 千江有水千江月：画里的月一圆，天幕上这一轮也跟着亮一下
        col += vec3(1.0, 0.86, 0.52) * uMoonPulse * exp(-pow((r - 0.085) * 26.0, 2.0)) * 0.95;
        col += vec3(1.0, 0.93, 0.72) * uMoonPulse * (1.0 - smoothstep(0.0, 0.08, r)) * 0.32;
        // 长条平云
        for (int i = 0; i < 4; i++) {
          float fi = float(i);
          vec2 c = vec2(fract(0.15 + fi * 0.27 + uTime * 0.002 * (1.0 + fi * 0.3)), 0.62 + 0.07 * fi);
          vec2 d = (uv - c) * vec2(2.85 * 1.0, 1.0);
          d.x = mod(d.x + 1.4, 2.85) - 1.4;
          float e = length(d / vec2(0.26 + fi * 0.04, 0.035)) - 1.0;
          vec3 cloudC = mix(vec3(0.62, 0.68, 0.86), vec3(1.0, 0.99, 0.95), w);
          col = mix(col, cloudC, 1.0 - smoothstep(-0.02, 0.02, e));
          col = mix(col, INK, band(e, 0.12) * 0.9);
        }
        // 远山 + 近丘（墨线勾边）
        float x = uv.x * 2.85;
        float h1 = 0.36 + 0.07 * sin(x * 2.1 + 0.6) + 0.04 * sin(x * 5.3);
        vec3 far = mix(vec3(0.18, 0.25, 0.45), vec3(0.42, 0.66, 0.86), w);
        col = mix(col, far, step(uv.y, h1));
        col = mix(col, INK, band(uv.y - h1, 0.006));
        float h2 = 0.24 + 0.05 * sin(x * 3.2 + 2.0) + 0.03 * sin(x * 8.1 + 1.0);
        vec3 nearC = mix(vec3(0.16, 0.32, 0.36), vec3(0.50, 0.80, 0.64), w);
        col = mix(col, nearC, step(uv.y, h2));
        col = mix(col, INK, band(uv.y - h2, 0.006));
        // 丘上圆树
        for (int k = 0; k < 14; k++) {
          float fk = float(k);
          float tx = fract(fk * 0.137 + 0.05);
          float tyy = 0.24 + 0.05 * sin(tx * 2.85 * 3.2 + 2.0) + 0.03 * sin(tx * 2.85 * 8.1 + 1.0);
          vec2 d = (uv - vec2(tx, tyy + 0.025)) * vec2(2.85, 1.0);
          float e = length(d) - 0.018;
          vec3 tc = mix(vec3(0.15, 0.25, 0.3), mod(fk, 3.0) < 1.0 ? vec3(0.95, 0.6, 0.7) : vec3(0.3, 0.62, 0.4), w);
          col = mix(col, tc, 1.0 - smoothstep(-0.002, 0.002, e));
          col = mix(col, INK, band(e, 0.004));
        }
        col *= 0.96 + 0.06 * noise(uv * vec2(900.0, 320.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * 百年老瓦舍大剧场
 */
export function buildGrandTheater(scene) {
  const root = new THREE.Group();
  root.visible = false;

  const S = new Sculptor();
  // 1) 舞台
  S.box(142, 1.4, 38, { r: 0.25, color: KP.honey, color2: KP.woodDark, pat: PAT.PLANK, patScale: 0.85, proj: PROJ.TOP, rough: 0.65 }, [0, -2.35, 3]);
  S.box(142.4, 0.55, 0.9, { r: 0.2, color: KP.coral, color2: KP.gold, pat: PAT.DOTS_SMALL, patScale: 1.6, aspect: 92 }, [0, -1.72, 22.1]);
  S.box(142.4, 1.6, 0.4, { r: 0.12, color: KP.cobalt, color2: KP.white, pat: PAT.ZIGZAG, patScale: 1, aspect: 70 }, [0, -2.8, 22.3]);
  for (let x = -66; x <= 66; x += 6) {
    S.lathe([[0, 0], [0.26, 0], [0.3, 0.12], [0.2, 0.2], [0, 0.2]], { color: KP.brass, metal: 0.6, rough: 0.3, seg: 12 }, [x, -1.65, 21.5]);
    S.sphere(0.16, { color: 0xfff1c4, glow: 1.6, ws: 10, hs: 8 }, [x, -1.4, 21.5]);
  }
  // 台裙墙（台口到池座地面）+ 池座地面
  S.box(142.4, 6.6, 0.6, { r: 0.12, color: KP.cobalt, color2: KP.butter, pat: PAT.DOTS_SMALL, patScale: 1.1, aspect: 22, rough: 0.6 }, [0, -6.9, 22.5]);
  for (let x = -64; x <= 64; x += 8) {
    S.box(6.6, 4.4, 0.2, { r: 0.18, color: KP.coral, color2: KP.white, pat: PAT.CENTER_BAND, aspect: 0.08 }, [x, -6.6, 22.85]);
    S.puck(0.9, 0.12, { color: KP.butter, color2: KP.coral, pat: PAT.CENTER_BAND, aspect: 0.25, seg: 20 }, [x, -6.6, 22.98], [Math.PI / 2, 0, 0]);
  }
  S.box(170, 0.6, 30, { r: 0.1, color: KP.woodLight, color2: KP.woodDark, pat: PAT.PLANK, patScale: 1.2, proj: PROJ.TOP }, [0, -10.4, 37]);
  // 2) 阶梯看台
  for (let row = 0; row < 4; row++) {
    const floorY = -7.7 - row * 1.15;
    const z = 25.5 + row * 3.8;
    const wdt = 104 + row * 8;
    S.box(wdt, 0.9, 3.8, { r: 0.12, color: KP.woodLight, color2: KP.woodDark, pat: PAT.PLANK, patScale: 1.1, proj: PROJ.TOP }, [0, floorY - 0.45, z]);
    S.box(wdt, 0.4, 0.2, { r: 0.08, color: row % 2 ? KP.cobalt : KP.coral, color2: KP.gold, pat: PAT.DOTS_SMALL, patScale: 1.2, aspect: 70 }, [0, floorY - 0.6, z + 1.95]);
    S.box(wdt - 8, 0.36, 1.0, { r: 0.12, color: KP.coral, color2: KP.butter, pat: PAT.STRIPE_U, patScale: 1, aspect: 60 }, [0, floorY + 0.55, z - 1.0]);
  }
  // 3) 台口：大柱 + 斗拱 + 横楣 + 波浪垂幔 + 大灯笼
  for (const side of [-1, 1]) {
    S.push([side * 54.5, -1.65, 4.2], null, 1);
    D.column(S, 33.4, { r: 0.95, color: KP.coral, base: KP.stone, seg: 24 });
    S.pop();
    S.push([side * 54.5, 31.6, 4.4], null, 2.6);
    D.bracketSet(S, { w: 1.4, depth: 0.6 });
    S.pop();
  }
  S.box(136, 2.0, 2.6, { r: 0.4, color: KP.coral, color2: KP.gold, pat: PAT.DOTS_SMALL, patScale: 1.4, aspect: 60 }, [0, 33.2, 4.0]);
  S.box(136.4, 0.4, 2.8, { r: 0.15, color: KP.gold, metal: 0.45, rough: 0.35 }, [0, 32.0, 4.0]);
  S.box(136, 0.6, 2.4, { r: 0.2, color: KP.cobalt, color2: KP.white, pat: PAT.CENTER_BAND, aspect: 0.12 }, [0, 34.5, 4.0]);
  S.push([0, 31.8, 5.45]);
  D.valance(S, 132, 1.8, { stripe: 1.25, c1: KP.coral, c2: KP.white, depth: 0.12 });
  S.pop();
  for (let i = 0; i < 8; i++) {
    const lx = -46 + (i / 7) * 92;
    S.push([lx, 30.0, 6.0]);
    D.lantern(S, { shape: 'round', skin: i % 2 ? 'chochin' : 'red', s: 3.0, glow: 0.8, hook: 0.2 });
    S.pop();
  }
  // 顶棚灯笼串 + 彩旗
  for (let k = 0; k < 4; k++) {
    const z = 8 + k * 4;
    D.lanternString(S, [-58, 39, z], [58, 39, z], { sag: 3.2, count: 16, skins: ['chochin', 'red', 'blueStripe', 'gourd'], shapes: ['round', 'round', 'cyl', 'gourd'], s: 1.6, glow: 0.7 });
    D.bunting(S, [-58, 37.5, z + 1.6], [58, 37.5, z + 1.6], { sag: 2.6, count: 64, size: 0.9, seed: k });
  }
  // 4) 两侧小楼包厢（黄墙蓝窗）
  for (const side of [-1, 1]) {
    S.push([side * 66, -1.65, 8], [0, -side * 0.35, 0]);
    D.house(S, { w: 16, h: 30, d: 12, wall: side < 0 ? KP.wallYellow : 0x8cc0ea, trim: KP.white, shutter: side < 0 ? KP.cobalt : KP.white, floors: 4, cols: 3, balcony: true, chimney: false, seed: side < 0 ? 71 : 72 });
    S.pop();
    S.box(10, 0.8, 16, { r: 0.2, color: KP.woodLight }, [side * 57, 11.5, 10]);
    S.push([side * 52.2, 11.9, 10], [0, Math.PI / 2, 0]);
    D.railing(S, -7.8, 7.8, { h: 1.3, spacing: 1.6 });
    S.pop();
    // 侧台布景板：云片松剪影
    S.push([side * 46, -1.65, -6]);
    D.cloudPine(S, { h: 22, seed: side < 0 ? 81 : 82, padScale: 3.2 });
    S.pop();
  }
  const shell = S.build(M(), { name: 'grand-theater' });
  root.add(shell);

  // 背景天幕
  const muralMat = createMuralMaterial();
  const theaterBackWall = new THREE.Mesh(new THREE.PlaneGeometry(165, 58), muralMat);
  theaterBackWall.position.set(0, 18, -12.5);
  root.add(theaterBackWall);

  // VIP 包厢灯（随满堂回暖）
  const vipLanternMats = [];
  const vipGeo = (() => {
    const V = new Sculptor();
    D.lantern(V, { shape: 'round', skin: 'chochin', s: 2.4, glow: 0, hook: 0.1 });
    return V.build(M()).geometry;
  })();
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const lMat = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x473a32, emissive: 0xff8a24, emissiveIntensity: 0.0, roughness: 0.6 });
      const lantern = new THREE.Mesh(vipGeo, lMat);
      lantern.position.set(side * 52.5, 17.2, 4 + i * 5.2);
      root.add(lantern);
      vipLanternMats.push(lMat);
    }
  }

  // 看客
  const benchPositions = [];
  for (let row = 0; row < 4; row++) {
    const floorY = -7.7 - row * 1.15;
    const z = 25.5 + row * 3.8 + 0.6;
    const countInRow = 22;
    for (let c = 0; c < countInRow; c++) {
      const x = -43 + (c / (countInRow - 1)) * 86 + (row % 2) * 1.2;
      benchPositions.push({ x, y: floorY, z, phase: row * 1.3 + c * 0.47 });
    }
  }
  const MAX_AUDIENCE = benchPositions.length;
  const crowd = createCrowd(MAX_AUDIENCE, { variants: 8, poses: ['cheer', 'down', 'wave', 'front'], seed: 5 });
  root.add(crowd.group);

  // 漏雪
  const snowTex = createSteamPuffTexture();
  const snowParticles = [];
  for (let i = 0; i < 56; i++) {
    const sMat = new THREE.SpriteMaterial({ map: snowTex, color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false });
    const sp = new THREE.Sprite(sMat);
    sp.scale.set(0.5, 0.5, 1);
    const sx = (Math.random() - 0.5) * 24;
    const sy = 2 + Math.random() * 29;
    sp.position.set(sx, sy, (Math.random() - 0.5) * 4);
    root.add(sp);
    snowParticles.push({ sprite: sp, offsetX: sx, y: sy, speedY: 2.2 + Math.random() * 2.0, phase: Math.random() * 6.28 });
  }

  // 风箱风带
  const bellowsWindGroup = new THREE.Group();
  bellowsWindGroup.visible = false;
  for (let i = 0; i < 6; i++) {
    const rib = new THREE.Mesh(
      new THREE.BoxGeometry(96, 0.22, 0.32),
      new THREE.MeshBasicMaterial({ color: 0xdff1ff, transparent: true, opacity: 0.4, depthWrite: false })
    );
    rib.position.set(0, 3.5 + i * 3.1, 2.2);
    bellowsWindGroup.add(rib);
  }
  root.add(bellowsWindGroup);

  // 终局孔明灯
  const finaleLanterns = [];
  const flGeo = (() => {
    const V = new Sculptor();
    D.lantern(V, { shape: 'long', skin: 'red', s: 1.4, glow: 1.2, hook: 0, tassel: false });
    return V.build(M()).geometry;
  })();
  for (let i = 0; i < 90; i++) {
    const l = new THREE.Mesh(flGeo, M());
    l.position.set((Math.random() - 0.5) * 96, -1 + Math.random() * 6, (Math.random() - 0.5) * 14);
    l.visible = false;
    root.add(l);
    finaleLanterns.push({ mesh: l, baseX: l.position.x, speedY: 3.2 + Math.random() * 3.8, phase: Math.random() * 6.28 });
  }

  const theaterFillLight = new THREE.PointLight(0xffb56b, 0.0, 175);
  theaterFillLight.position.set(0, 18, 38);
  root.add(theaterFillLight);

  // ========== 5 座屏外巨物机关 ==========
  const outerRigs = [];

  // A) 台前大红丝绒帷幕
  {
    const g = new THREE.Group();
    const V = new Sculptor();
    V.cyl(0.2, 0.2, 25.2, { color: KP.gold, metal: 0.55, rough: 0.3, seg: 12 }, [0, 1.4, 0], [0, 0, Math.PI / 2]);
    for (const sx of [-1, 1]) V.sphere(0.42, { color: KP.gold, metal: 0.55, rough: 0.3, ws: 14, hs: 10 }, [sx * 12.8, 1.4, 0]);
    V.box(24.0, 2.6, 0.5, { r: 0.2, color: 0xc0302a, color2: 0x8e1f1c, pat: PAT.STRIPE_U, patScale: 12, rough: 0.9 }, [0, 0.1, 0]);
    V.push([0, -1.1, 0.3]);
    D.valance(V, 24.2, 0.6, { stripe: 0.8, c1: KP.gold, c2: KP.coral, depth: 0.1 });
    V.pop();
    for (let k = 0; k < 13; k++) {
      const x = -11.5 + k * (23 / 12);
      V.cone(0.12, 0.5, { color: KP.gold, metal: 0.4, seg: 8, sway: 0.5 }, [x, -2.0, 0.35], [Math.PI, 0, 0]);
    }
    g.add(V.build(M(), { name: 'rig-curtain' }));
    attachRigIndicators(g, 'move-lr', 0, 2.5, 1.5);
    g.position.set(-16.5, 25.0, 2.8);
    root.add(g);
    outerRigs.push({ id: 'rig-curtain', leafId: 'outer', isOuterRig: true, waveRequired: 1, kind: 'outerCurtain', name: '台前大红帷幕', floor: 3, wx: -16.5, wy: 25.0, wz: 2.8, minX: -39.5, maxX: 39.5, minY: 25.0, maxY: 25.0, width: 24.0, height: 3.2, vx: 0, vy: 0, tilt: 0, actionPulse: 0, mesh: g });
  }

  // B) 顶棚走马聚光暖灯
  {
    const g = new THREE.Group();
    const V = new Sculptor();
    V.lathe([[0, -1.0], [1.2, -1.0], [1.4, -0.7], [1.25, 0.4], [0.8, 0.9], [0.3, 1.05], [0, 1.1]], { color: KP.brass, color2: KP.gold, pat: PAT.BANDS_V, patScale: 4, metal: 0.65, rough: 0.3, seg: 24 });
    V.torus(1.3, 0.12, { color: 0xfff1c4, glow: 1.4, tseg: 28 }, [0, -0.95, 0], [Math.PI / 2, 0, 0]);
    for (const sx of [-1, 1]) V.tube([[sx * 0.8, 0.9, 0], [sx * 0.4, 2.2, 0], [0, 3.2, 0]], 0.05, { color: KP.black, rseg: 4 });
    V.sphere(0.25, { color: KP.coral, ws: 10, hs: 8 }, [0, 1.25, 0]);
    g.add(V.build(M(), { name: 'rig-spotlight' }));
    const beamConeMat = new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.075, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
    const beamCone = new THREE.Mesh(new THREE.ConeGeometry(7.2, 26, 24, 1, true), beamConeMat);
    beamCone.position.set(0, -13.5, 0);
    const spotLight = new THREE.SpotLight(0xffcb6b, 6.5, 42, 0.42, 0.6, 1.1);
    spotLight.position.set(0, -0.6, 1.2);
    const spotTarget = new THREE.Object3D();
    spotTarget.position.set(0, -20, 0);
    g.add(beamCone, spotLight, spotTarget);
    spotLight.target = spotTarget;
    g.userData.beamCone = beamCone;
    g.userData.spotLight = spotLight;
    attachRigIndicators(g, 'move-lr', 0, 2.4, 1.4);
    g.position.set(-24.0, 28.4, 3.2);
    root.add(g);
    outerRigs.push({ id: 'rig-spotlight', leafId: 'outer', isOuterRig: true, waveRequired: 1, kind: 'outerSpotlight', name: '顶棚聚光暖灯', floor: 3, wx: -24.0, wy: 28.4, wz: 3.2, minX: -40.5, maxX: 40.5, minY: 28.4, maxY: 28.4, width: 5.5, height: 2.2, flareTimer: 0, vx: 0, vy: 0, tilt: 0, actionPulse: 0, mesh: g });
  }

  // C) 高空跨台大滑轮吊钩
  {
    const g = new THREE.Group();
    g.visible = false;
    const V = new Sculptor();
    V.torus(0.9, 0.16, { color: KP.woodLight, tseg: 24 });
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      V.box(0.9, 0.1, 0.1, { r: 0.03, color: KP.woodDark }, [Math.cos(a) * 0.45, Math.sin(a) * 0.45, 0], [0, 0, a]);
    }
    V.puck(0.25, 0.4, { color: KP.coral, seg: 12 }, [0, 0, 0], [Math.PI / 2, 0, 0]);
    V.cyl(0.06, 0.06, 3.4, { color: 0xb08a5a, seg: 6 }, [0, -1.7, 0]);
    V.box(2.2, 0.3, 1.4, { r: 0.08, color: KP.honey, color2: KP.woodDark, pat: PAT.WEAVE, patScale: 5, aspect: 3 }, [0, -3.3, 0]);
    V.box(2.3, 0.08, 1.5, { r: 0.03, color: KP.coral }, [0, -3.12, 0]);
    for (const sx of [-1, 1]) V.cyl(0.02, 0.02, 1.0, { color: KP.black, seg: 4 }, [sx * 0.9, -2.7, 0], [0, 0, sx * -0.6]);
    g.add(V.build(M(), { name: 'rig-pulley' }));
    attachRigIndicators(g, 'move-lr', -1.8, 2.0, 1.35);
    g.position.set(0, 26.2, 0.5);
    root.add(g);
    outerRigs.push({ id: 'rig-pulley', leafId: 'outer', isOuterRig: true, waveRequired: 2, kind: 'outerPulley', name: '高空跨台大滑轮', floor: 3, wx: 0, wy: 26.2, wz: 0.5, minX: -41.5, maxX: 41.5, minY: 21.5, maxY: 26.2, width: 3.2, height: 1.5, vx: 0, vy: 0, tilt: 0, actionPulse: 0, mesh: g });
  }

  // D) 台前醒木巨鼓
  {
    const g = new THREE.Group();
    g.visible = false;
    const V = new Sculptor();
    for (const sx of [-1, 1]) {
      V.box(0.3, 2.4, 0.3, { r: 0.1, color: KP.coral }, [sx * 1.3, 1.2, 0.6], [0.3, 0, 0]);
      V.box(0.3, 2.4, 0.3, { r: 0.1, color: KP.coral }, [sx * 1.3, 1.2, -0.6], [-0.3, 0, 0]);
    }
    V.box(3.2, 0.24, 0.3, { r: 0.08, color: KP.gold, metal: 0.4 }, [0, 1.1, 0]);
    V.puck(1.75, 1.8, { color: KP.coral, color2: KP.coralDeep, pat: PAT.BANDS_V, patScale: 3, seg: 36, bevel: 0.2 }, [0, 2.1, 0], [Math.PI / 2, 0, 0]);
    for (const sz of [-1, 1]) {
      V.puck(1.55, 0.04, { color: KP.cream, color2: KP.coral, pat: PAT.CENTER_BAND, aspect: 0.06, seg: 36 }, [0, 2.1, sz * 0.92], [Math.PI / 2, 0, 0]);
      V.torus(1.6, 0.08, { color: KP.gold, metal: 0.5, tseg: 36 }, [0, 2.1, sz * 0.9]);
      for (let k = 0; k < 18; k++) {
        const a = (k / 18) * Math.PI * 2;
        V.sphere(0.08, { color: KP.gold, metal: 0.55, ws: 6, hs: 4 }, [Math.cos(a) * 1.68, 2.1 + Math.sin(a) * 1.68, sz * 0.82]);
      }
    }
    V.sphere(0.32, { color: KP.butter, ws: 12, hs: 8 }, [0, 2.1, 0.95], null, [1, 1, 0.15]);
    for (const sx of [-1, 1]) {
      V.cyl(0.07, 0.07, 1.8, { color: KP.woodLight, seg: 8 }, [sx * 1.9, 3.7, 0.8], [0, 0, sx * 0.6]);
      V.sphere(0.22, { color: KP.coral, ws: 10, hs: 8 }, [sx * 2.4, 4.45, 0.8]);
    }
    g.add(V.build(M(), { name: 'rig-wardrum' }));
    const shockRing = new THREE.Mesh(new THREE.RingGeometry(1.8, 2.4, 48), new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
    shockRing.position.set(0, 2.1, 1.1);
    const awakenHalo = new THREE.Mesh(
      new THREE.TorusGeometry(2.35, 0.1, 10, 40),
      new THREE.MeshStandardMaterial({ color: SONG_PALETTE.gold, emissive: SONG_PALETTE.amberGlow, emissiveIntensity: 0.9, transparent: true, opacity: 0.72 })
    );
    awakenHalo.position.set(0, 2.1, 1.0);
    g.add(shockRing, awakenHalo);
    g.userData.shockRing = shockRing;
    g.userData.awakenHalo = awakenHalo;
    attachRigIndicators(g, 'wave', 2.1, 4.6, 1.65);
    g.position.set(0, -1.7, 6.8);
    root.add(g);
    outerRigs.push({ id: 'rig-wardrum', leafId: 'outer', isOuterRig: true, waveRequired: 2, kind: 'outerWarDrum', name: '台前醒木巨鼓', floor: 1, wx: 0, wy: -1.7, wz: 6.8, minX: 0, maxX: 0, minY: -1.7, maxY: -1.7, width: 3.6, height: 3.8, shockTimer: 0, vx: 0, vy: 0, tilt: 0, actionPulse: 0, mesh: g });
  }

  // E) 后台木制大风箱
  {
    const g = new THREE.Group();
    g.visible = false;
    const V = new Sculptor();
    V.box(3.6, 0.3, 2.6, { r: 0.1, color: KP.woodLight, color2: KP.woodDark, pat: PAT.PLANK, patScale: 3, proj: PROJ.TOP }, [0, -1.9, 0]);
    V.box(3.6, 0.3, 2.6, { r: 0.1, color: KP.woodLight, color2: KP.woodDark, pat: PAT.PLANK, patScale: 3, proj: PROJ.TOP }, [0, 1.9, 0], [0, 0, -0.08]);
    V.box(3.3, 3.5, 2.3, { r: 0.3, color: KP.coral, color2: KP.butter, pat: PAT.STRIPE_V, patScale: 6 }, [0, 0, 0]);
    V.cone(1.0, 2.4, { color: KP.brass, color2: KP.gold, pat: PAT.BANDS_V, patScale: 3, metal: 0.6, rough: 0.3, seg: 18 }, [2.6, 0, 0], [0, 0, -Math.PI / 2]);
    V.box(0.5, 0.5, 0.5, { r: 0.12, color: KP.gold, metal: 0.5 }, [-1.75, 1.9, 0]);
    g.add(V.build(M(), { name: 'rig-bellows' }));
    const handle = new THREE.Group();
    const H = new Sculptor();
    H.cyl(0.18, 0.18, 3.6, { color: KP.coral, seg: 10 });
    H.sphere(0.3, { color: KP.gold, metal: 0.5, ws: 10, hs: 8 }, [0, 1.8, 0]);
    handle.add(H.build(M(), { name: 'bellows-handle' }));
    handle.position.set(-2.1, 0.8, 0.6);
    handle.rotation.z = 0.4;
    g.add(handle);
    g.userData.handle = handle;
    attachRigIndicators(g, 'wave', 0.2, 3.5, 1.6);
    g.position.set(-51.5, 7.6, 1.8);
    root.add(g);
    outerRigs.push({ id: 'rig-bellows', leafId: 'outer', isOuterRig: true, waveRequired: 2, kind: 'outerBellows', name: '后台木风箱', floor: 2, wx: -51.5, wy: 7.6, wz: 1.8, minX: -51.5, maxX: -51.5, minY: 7.6, maxY: 7.6, width: 4.2, height: 4.2, galeTimer: 0, vx: 0, vy: 0, tilt: 0, actionPulse: 0, mesh: g });
  }

  // F) 瓦舍影戏灯：灯在画外，祥云皮影挂在灯下竹轨上 —— 推近戏屏影子小而高而锐，拉近灯焰影子大而低而虚
  {
    const g = new THREE.Group();
    g.visible = false;
    const V = new Sculptor();
    V.cyl(0.05, 0.05, 7.6, { color: 0xb08a5a, seg: 6 }, [0, 4.6, 0]);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
      V.cyl(0.05, 0.05, 1.5, { color: KP.coral, seg: 6 }, [Math.cos(a) * 0.88, 0, Math.sin(a) * 0.88]);
    }
    V.cyl(0.98, 0.98, 0.14, { color: KP.coralDeep, seg: 6 }, [0, 0.78, 0]);
    V.cyl(0.98, 0.98, 0.14, { color: KP.coralDeep, seg: 6 }, [0, -0.78, 0]);
    V.cone(1.06, 0.55, { color: KP.coral, color2: KP.gold, pat: PAT.STRIPE_U, patScale: 3, seg: 6 }, [0, 1.12, 0]);
    V.sphere(0.12, { color: KP.gold, metal: 0.5, ws: 10, hs: 8 }, [0, 1.45, 0]);
    V.lathe([[0, 0], [0.32, 0], [0.38, 0.08], [0.3, 0.16], [0, 0.15]], { color: KP.brass, metal: 0.55, rough: 0.3, seg: 14 }, [0, -0.7, 0]);
    V.sphere(0.15, { color: 0xffd36b, glow: 2.2, ws: 10, hs: 8 }, [0, -0.36, 0], null, [0.8, 1.45, 0.8]);
    V.cyl(0.07, 0.07, 10.6, { color: 0xe3c688, color2: KP.woodDark, pat: PAT.BANDS_V, patScale: 7, seg: 8 }, [0, -0.95, -5.1], [Math.PI / 2, 0, 0]);
    V.sphere(0.12, { color: KP.coral, ws: 8, hs: 6 }, [0, -0.95, -10.4]);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
      V.cone(0.05, 0.22, { color: k % 2 ? KP.cobalt : KP.butter, seg: 6, sway: 0.4 }, [Math.cos(a) * 0.98, -1.0, Math.sin(a) * 0.98], [Math.PI, 0, 0]);
    }
    g.add(V.build(M(), { name: 'rig-shadowlamp' }));
    const silk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.86, 0.86, 1.42, 6, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xfff0c8, emissive: 0xffa040, emissiveIntensity: 0.95, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
    );
    g.add(silk);
    const lampLight = new THREE.PointLight(0xffb45a, 2.6, 15, 1.6);
    lampLight.position.set(0, -0.4, 0);
    g.add(lampLight);
    const puppetGroup = new THREE.Group();
    const PS = new Sculptor();
    PS.box(0.34, 0.3, 0.34, { r: 0.07, color: KP.woodDark }, [0, -0.95, 0]);
    const rodLen = SHADOW_LAMP.hang - 0.95 - SHADOW_LAMP.puppetH / 2;
    PS.cyl(0.025, 0.025, rodLen, { color: KP.woodLight, seg: 6 }, [0, -0.95 - rodLen / 2, 0]);
    puppetGroup.add(PS.build(M(), { name: 'puppet-rod' }));
    const puppet = new THREE.Mesh(
      new THREE.PlaneGeometry(SHADOW_LAMP.puppetW, SHADOW_LAMP.puppetH),
      new THREE.MeshBasicMaterial({ map: createPiyingCloudTexture(), transparent: true, alphaTest: 0.35, side: THREE.DoubleSide })
    );
    puppet.position.set(0, -SHADOW_LAMP.hang, 0);
    puppet.userData.inkFx = true;
    puppetGroup.add(puppet);
    g.add(puppetGroup);
    const beamGeo = new THREE.ConeGeometry(1, 1, 28, 1, true);
    beamGeo.translate(0, -0.5, 0);
    const beam = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false })
    );
    beam.frustumCulled = false;
    g.add(beam);
    attachRigIndicators(g, 'move-4', -1.7, 2.7, 1.5);
    g.userData.puppetGroup = puppetGroup;
    g.userData.puppet = puppet;
    g.userData.beam = beam;
    g.userData.lampLight = lampLight;
    g.userData.silk = silk;
    const startShadowY = 8.0;
    g.position.set(12.0, SHADOW_LAMP.lampY, SHADOW_LAMP.lampZ);
    root.add(g);
    outerRigs.push({ id: 'rig-shadowlamp', leafId: 'outer', isOuterRig: true, waveRequired: 2, kind: 'outerShadowLamp', name: '瓦舍影戏灯', floor: 3, wx: 12.0, wy: SHADOW_LAMP.lampY, wz: SHADOW_LAMP.lampZ, minX: -44, maxX: 44, minY: SHADOW_LAMP.lampY, maxY: SHADOW_LAMP.lampY, width: 3.0, height: 2.4, shadowY: startShadowY, baseShadowY: startShadowY, puppetZ: puppetZForShadowY(startShadowY), flickTimer: 0, vx: 0, vy: 0, tilt: 0, actionPulse: 0, mesh: g });
  }

  scene.add(root);
  let gaze = { x: 0, z: 0, w: 0 };

  return {
    root,
    outerRigs,
    snowParticles,
    bellowsWindGroup,
    finaleLanterns,
    vipLanternMats,
    theaterFillLight,
    maxAudience: MAX_AUDIENCE,
    muralMat,
    // 天幕上那一轮月的世界坐标（壁画 uv (0.78,0.78) 处）
    moonWorld: new THREE.Vector3((0.78 - 0.5) * 165, 18 + (0.78 - 0.5) * 58, -12.5),
    setMoonPulse(v) {
      muralMat.uniforms.uMoonPulse.value = THREE.MathUtils.clamp(v, 0, 1.5);
    },
    setWarmth(t, elapsed = 0) {
      muralMat.uniforms.uWarmth.value = THREE.MathUtils.clamp(t, 0, 1);
      muralMat.uniforms.uTime.value = elapsed;
    },
    /** 看客的眼：满堂看客一齐扭头看向"戏在哪儿"（无字导演给的目标点） */
    setGaze(g) {
      if (g) gaze = g;
    },
    setAudienceCount(count, elapsed, cheerBoost = 0) {
      const clamped = Math.max(0, Math.min(MAX_AUDIENCE, Math.round(count)));
      crowd.setCount(clamped);
      for (let i = 0; i < clamped; i++) {
        const bp = benchPositions[i];
        const sc = 1.3 + (i % 5) * 0.05;
        const hop = Math.abs(Math.sin(elapsed * (3.8 + cheerBoost * 4.5) + bp.phase)) * (0.08 + cheerBoost * 0.5);
        const sway = Math.sin(elapsed * 1.4 + bp.phase) * (0.06 + cheerBoost * 0.08);
        // 扭头有先后：离得近的先转过去，远的慢半拍（看起来像一阵风吹过人群）
        const lag = 0.6 + 0.4 * Math.sin(bp.phase * 3.1);
        const look = gaze.w * lag * THREE.MathUtils.clamp((gaze.x - bp.x) / 26, -0.7, 0.7);
        crowd.place(i, bp.x, bp.y + hop, bp.z, sway + look, sc, Math.sin(elapsed * 2.2 + bp.phase) * 0.04 * (1 + cheerBoost));
      }
    },
    setVipLanternWarmth(t) {
      const k = THREE.MathUtils.clamp(t, 0, 1);
      for (const m of vipLanternMats) {
        m.emissiveIntensity = k * 1.1;
        m.color.setHex(k > 0.3 ? 0xffffff : 0x6a5a52);
      }
    },
  };
}
