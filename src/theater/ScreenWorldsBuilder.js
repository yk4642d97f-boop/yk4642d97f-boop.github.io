import * as THREE from 'three';
import { FLOOR_LAYOUT, SONG_PALETTE } from '../config/songPalette.js';
import { KP, PAT, PROJ, Sculptor, kitMaterial, createKitMaterial } from '../art/ClayKit.js';
import * as D from '../art/Decor.js';
import { figure, folkFigure } from '../art/Figures.js';
import { attachIndicators } from '../world/SongPropsBuilder.js';
import { sculptDragonHead, DRAGON_EYE_LOCAL, DRAGON_EYE_OUT, LEAF_HEAD_SCALE } from './DragonFlight.js';
import {
  createCalligraphyPlaqueTexture,
  createFrostVeilTexture,
  createLeafMuralTexture,
  createLanternSilkTexture,
} from '../world/ProceduralTextures.js';

const M = () => kitMaterial();

function attachVesselIndicators(group, glyphKind, ringY = 0.7, glyphY = 2.1) {
  attachIndicators(group, glyphKind, { ringY, ringZ: 0.35, glyphY, glyphZ: 0.55, glyphScale: 1.25 });
}

/**
 * 三折戏屏共用的楼阁壳体：台基、彩画柱、筒瓦屋顶、匾额、背景壁画、外檐灯笼。
 * 终局四屏展平时，四座屋脊连成一整幅不夜长街。
 */
function addSongPavilionShell(root, { theme, plaqueText, pillarColor = KP.coral, lanternSkin = 'chochin', wallColor = KP.creamLight }) {
  const { width, roofY } = FLOOR_LAYOUT;
  const W = width / 2;
  const S = new Sculptor();
  // 台基
  S.box(width + 2.4, 1.4, 7.0, { r: 0.08, color: KP.stone, color2: KP.stoneShadow, pat: PAT.BRICK, patScale: 2.4, aspect: 0.5, proj: PROJ.FRONT }, [0, -0.88, 0]);
  S.box(width + 2.6, 0.12, 7.2, { r: 0.05, color: KP.creamLight }, [0, -0.2, 0]);
  // 背墙外框（画心四周的墙）
  S.box(width, 0.9, 0.35, { r: 0.05, color: wallColor }, [0, roofY - 0.3, -2.35]);
  // 柱
  for (const px of [-11.5, 11.5]) {
    S.push([px, 0, -2.0]);
    D.column(S, roofY - 0.4, { r: 0.22, color: pillarColor });
    S.pop();
    S.push([px, 0, 2.05]);
    D.column(S, roofY - 0.4, { r: 0.15, color: pillarColor, base: KP.stone });
    S.pop();
    S.push([px, roofY - 0.42, 2.2]);
    D.bracketSet(S, { w: 1.25, depth: 0.5 });
    S.pop();
  }
  // 檐下彩绘额枋
  S.box(width + 0.6, 0.46, 0.24, { r: 0.07, color: KP.cobalt, color2: KP.white, pat: PAT.CENTER_BAND, aspect: 0.1 }, [0, roofY - 0.2, 2.5]);
  S.box(width + 0.6, 0.1, 0.28, { r: 0.04, color: KP.coral }, [0, roofY - 0.47, 2.5]);
  // 屋顶
  S.push([0, roofY + 0.22, 3.05]);
  D.tiledRoof(S, { W: 12.9, Rh: 6.6, H: 2.95, D: 3.4, back: 2.9, lift: 0.8, seed: plaqueText.length * 7 });
  S.pop();
  // 外檐灯笼
  for (const lx of [-11.5, 11.5]) {
    for (const ly of [14.0, roofY - 0.5]) {
      S.push([lx, ly, 2.6]);
      D.lantern(S, { shape: 'round', skin: lanternSkin, s: 0.95, glow: 0.6 });
      S.pop();
    }
  }
  root.add(S.build(M(), { name: `shell-${theme}` }));

  // 背景壁画
  const muralTex = createLeafMuralTexture(theme);
  const bgMat = new THREE.MeshStandardMaterial({
    map: muralTex,
    emissive: 0xffffff,
    emissiveMap: muralTex,
    emissiveIntensity: 0.32,
    roughness: 0.92,
  });
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(width, roofY - 0.6), bgMat);
  bg.position.set(0, (roofY - 0.6) * 0.5, -2.2);
  bg.receiveShadow = true;
  bg.userData.inkKeep = true;
  root.add(bg);

  // 匾额
  const SG = new Sculptor();
  SG.box(4.3, 1.5, 0.22, { r: 0.08, color: KP.coral }, [0, 0, -0.02]);
  SG.box(4.5, 0.12, 0.3, { r: 0.05, color: KP.gold, metal: 0.4 }, [0, 0.8, 0]);
  SG.box(4.5, 0.12, 0.3, { r: 0.05, color: KP.gold, metal: 0.4 }, [0, -0.8, 0]);
  const signFrame = SG.build(M(), { name: 'leaf-sign' });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.2), new THREE.MeshBasicMaterial({ map: createCalligraphyPlaqueTexture(plaqueText, false) }));
  face.position.z = 0.1;
  face.userData.inkKeep = true;
  signFrame.add(face);
  signFrame.position.set(0, roofY + 1.0, 3.05);
  signFrame.rotation.x = -0.32;
  root.add(signFrame);

  return { bgMat };
}

/**
 * 一折屏风的彩漆外框：钴蓝漆框 + 金线 + 珊瑚角柱 + 云头脚座，顶部可拖拽的匾额提手，右侧拉洋片插槽，冰封霜纸
 */
export function createScreenLacquerFrame(leafId, plaqueTitle, isInitiallyLit = false) {
  const frameRoot = new THREE.Group();
  const lacquerMat = createKitMaterial({ transparent: true, name: 'frame-lacquer' });
  const goldMat = createKitMaterial({ transparent: true, name: 'frame-gold' });

  const L = new Sculptor();
  const G = new Sculptor();
  const lac = { color: KP.cobalt, color2: KP.gold, pat: PAT.DOTS_SMALL, patScale: 3, aspect: 0.08, rough: 0.35 };
  L.box(0.66, 24.4, 1.4, { r: 0.12, ...lac }, [-12.35, 10.7, 0.2]);
  L.box(0.66, 24.4, 1.4, { r: 0.12, ...lac }, [12.35, 10.7, 0.2]);
  L.box(25.4, 0.76, 1.5, { r: 0.14, ...lac, aspect: 30 }, [0, 22.8, 0.2]);
  L.box(25.4, 0.95, 2.2, { r: 0.16, color: KP.coral, color2: KP.butter, pat: PAT.ZIGZAG, patScale: 1.2, aspect: 20, rough: 0.4 }, [0, -1.25, 0.2]);
  for (const sx of [-1, 1]) {
    for (const cy of [-1.25, 22.8]) {
      L.box(1.2, 1.2, 1.9, { r: 0.18, color: KP.coral, rough: 0.4 }, [sx * 12.35, cy, 0.3]);
    }
    // 云头脚座
    L.push([sx * 12.35, -2.0, 0.3]);
    L.box(2.2, 0.4, 2.4, { r: 0.18, color: KP.cobaltDeep }, [0, -0.1, 0]);
    L.torus(0.42, 0.14, { color: KP.cobaltDeep, arc: Math.PI, tseg: 14 }, [sx * 0.6, 0.15, 0.95], [0, 0, sx > 0 ? 0 : Math.PI]);
    L.pop();
  }
  for (const sx of [-1, 1]) {
    G.box(0.14, 24.2, 1.5, { r: 0.05, color: KP.gold, metal: 0.55, rough: 0.3 }, [sx * 12.0, 10.7, 0.22]);
    G.sphere(0.32, { color: KP.gold, metal: 0.55, rough: 0.3, ws: 14, hs: 10 }, [sx * 12.35, 23.55, 0.5]);
    G.sphere(0.24, { color: KP.gold, metal: 0.55, rough: 0.3, ws: 14, hs: 10 }, [sx * 12.35, -1.25, 1.3]);
  }
  G.box(25.3, 0.2, 1.55, { r: 0.06, color: KP.gold, metal: 0.55, rough: 0.3 }, [0, 22.38, 0.22]);
  const frameBars = [L.build(lacquerMat, { name: 'frame-lacquer' }), G.build(goldMat, { name: 'frame-gold' })];
  frameRoot.add(...frameBars);

  const handleGroup = new THREE.Group();
  handleGroup.position.set(0, 24.0, 0.65);
  const handleMat = new THREE.MeshStandardMaterial({
    color: SONG_PALETTE.gold,
    roughness: 0.28,
    metalness: 0.6,
    emissive: 0xffa833,
    emissiveIntensity: 0.35,
  });
  const arch = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.2, 12, 26, Math.PI), handleMat);
  arch.position.set(0, -0.15, 0);
  arch.castShadow = true;
  const plaqueS = new Sculptor();
  plaqueS.box(3.4, 1.1, 0.3, { r: 0.1, color: KP.coral }, [0, 0, 0]);
  plaqueS.box(3.6, 0.1, 0.36, { r: 0.04, color: KP.gold, metal: 0.4 }, [0, 0.58, 0]);
  plaqueS.box(3.6, 0.1, 0.36, { r: 0.04, color: KP.gold, metal: 0.4 }, [0, -0.58, 0]);
  const plaque = plaqueS.build(lacquerMat, { name: 'handle-plaque' });
  plaque.position.set(0, -0.58, 0.18);
  const plaqueFace = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.9), new THREE.MeshBasicMaterial({ map: createCalligraphyPlaqueTexture(plaqueTitle, false) }));
  plaqueFace.position.z = 0.17;
  plaqueFace.userData.inkKeep = true;
  plaque.add(plaqueFace);
  const handleHitbox = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.8, 2.4), new THREE.MeshBasicMaterial({ visible: false }));
  handleHitbox.userData.pickType = 'handle';
  handleHitbox.userData.leafId = leafId;
  handleGroup.add(arch, plaque, handleHitbox);
  frameRoot.add(handleGroup);

  const slotPocket = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 4.2, 0.8),
    new THREE.MeshStandardMaterial({ color: SONG_PALETTE.gold, emissive: 0xffb347, emissiveIntensity: 0.28, transparent: true, opacity: 0.55 })
  );
  slotPocket.position.set(11.65, 17.5, 1.35);
  frameRoot.add(slotPocket);

  const frostVeilMat = new THREE.MeshBasicMaterial({
    map: createFrostVeilTexture(),
    color: 0xe4f2fb,
    transparent: true,
    opacity: isInitiallyLit ? 0.0 : 0.42,
    depthWrite: false,
  });
  const frostVeil = new THREE.Mesh(new THREE.PlaneGeometry(23.6, 22.8), frostVeilMat);
  frostVeil.position.set(0, 10.8, 2.35);
  frostVeil.visible = !isInitiallyLit;
  frameRoot.add(frostVeil);

  return {
    frameRoot,
    frameBars,
    lacquerMat,
    goldMat,
    handleGroup,
    handleMat,
    handleHitbox,
    slotPocket,
    frostVeil,
    frostVeilMat,
  };
}

export function buildThreeScreenWorlds() {
  return {
    'leaf-bianhe': buildBianheLeaf(),
    'leaf-jiguan': buildJiguanLeaf(),
    'leaf-dengshi': buildDengshiLeaf(),
  };
}

// ===========================================================================
// 第二折：汴河虹桥 —— 镜花水月（半座虹桥 + 半个倒影 = 一轮满月）
// ===========================================================================
/**
 * 画中之水，倒影即真：冰封时河面不照影，桥只有半座；冰一化，倒影补上另一半，桥洞便成了一轮满月。
 * 月是闭合的圆 —— 石拱从上面封住了月心，唯一的入口是那半个倒影：热菜得扎进水里，借"月引潮汐"被吸进月心。
 * 坐标（屏风局部）：河面 y = RIVER_Y，月心 (0, RIVER_Y)，内半径 R_IN（桥洞），外半径 R_OUT（拱券）。
 */
export const BIANHE = {
  RIVER_Y: 3.8,
  END_Y: 6.4, // 桥两头被画框裁断处的桥面高度（像清明上河图里伸出卷外的桥）
  WATER_X: 11.7,
  R_IN: 3.2,
  R_OUT: 3.85,
  DECK_TOP: 8.3,
  DECK_X: 11.9,
  BOAT_MIN_X: -10.4,
  BOAT_MAX_X: -5.4,
  WATER_BACK_Z: -1.2,
};

/** 桥面（可站立）的高度曲线：拱顶高、两头低的驼峰，两头一直伸到画框外 */
export function bianheDeckY(x) {
  const { END_Y, DECK_TOP } = BIANHE;
  const ax = Math.min(1, Math.abs(x) / 11.65);
  return END_Y + (DECK_TOP - END_Y) * (1 - ax * ax);
}

function createRiverWaterMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 }, uMoon: { value: 0 }, uPhase: { value: 0 }, uFlow: { value: -1 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uAlpha;
      uniform float uMoon;
      uniform float uPhase;
      uniform float uFlow;
      varying vec2 vUv;
      void main() {
        vec3 deep = vec3(0.05, 0.28, 0.38);
        vec3 shallow = vec3(0.30, 0.70, 0.74);
        vec3 col = mix(deep, shallow, smoothstep(0.0, 1.0, vUv.y));
        // 水纹顺着河往下游走：uPhase 由引擎按流向累加（河掉头时先慢、停、再反着走）
        float w = sin(vUv.x * 52.0 - uPhase + sin(vUv.y * 11.0 + uTime * 0.8) * 1.6);
        float line = smoothstep(0.88, 0.99, w) * smoothstep(0.08, 0.3, vUv.y);
        // 顺流的长白道：前头尖、后头散，一眼看得出水往哪边去
        float s = fract(vUv.x * 7.0 - uPhase * 0.16 + vUv.y * 1.3 + floor(vUv.y * 5.0) * 0.37);
        float dirS = uFlow >= 0.0 ? 1.0 - s : s;
        float streak = smoothstep(0.0, 0.05, dirS) * (1.0 - smoothstep(0.05, 0.42, dirS)) * smoothstep(0.15, 0.55, vUv.y) * abs(uFlow);
        col = mix(col, vec3(0.92, 0.98, 1.0), line * 0.32 + streak * 0.3);
        col = mix(col, vec3(0.96, 1.0, 1.0), smoothstep(0.94, 1.0, vUv.y) * 0.55);
        // 满月时，月心附近的水泛起一圈暖光（月引潮汐）
        vec2 d = (vUv - vec2(0.5, 1.0)) * vec2(4.0, 1.0);
        float glow = exp(-dot(d, d) * 2.2) * uMoon;
        col += vec3(1.0, 0.86, 0.5) * glow * 0.35;
        gl_FragColor = vec4(col, uAlpha * (0.16 + 0.16 * (1.0 - vUv.y) + line * 0.25 + streak * 0.22));
      }
    `,
    transparent: true,
    depthWrite: false,
  });
}

function buildBianheLeaf() {
  const leafId = 'leaf-bianhe';
  const root = new THREE.Group();
  const { RIVER_Y, WATER_X, R_IN, R_OUT, DECK_X } = BIANHE;
  const { bgMat: skyMat } = addSongPavilionShell(root, { theme: 'bianhe', plaqueText: '汴 河 津', pillarColor: KP.teal, lanternSkin: 'blueStripe', wallColor: 0xd4ecf7 });

  // ------------------------------------------------------------------ 河床与对岸（对岸在水后，只作景）
  const S = new Sculptor();
  const { WATER_BACK_Z } = BIANHE;
  const farZ0 = -2.2;
  const farD = WATER_BACK_Z - farZ0;
  S.box(23.6, 0.95, farD, { r: 0.06, color: KP.stone, color2: KP.stoneShadow, pat: PAT.BRICK, patScale: 2.4, aspect: 0.5, proj: PROJ.FRONT }, [0, RIVER_Y + 0.15, farZ0 + farD / 2]);
  S.box(23.7, 0.14, farD + 0.1, { r: 0.05, color: KP.creamLight }, [0, 4.4, farZ0 + farD / 2]);
  S.box(23.4, 0.22, 2.35 - WATER_BACK_Z, { r: 0.05, color: KP.tealDeep, color2: 0x2b5f66, pat: PAT.COBBLE, patScale: 1.8, proj: PROJ.TOP }, [0, -0.06, (2.35 + WATER_BACK_Z) / 2]);
  // 对岸：垂柳、渡口灯、茶摊、酒旗
  S.push([-9.6, 4.45, -1.75]);
  S.tube([[0, 0, 0], [0.3, 2.4, 0], [0.9, 4.2, 0]], 0.16, { color: KP.woodDeep, rseg: 7 });
  for (let k = 0; k < 9; k++) {
    const x = 0.2 + k * 0.32;
    S.tube([[x, 4.4, 0], [x + 0.15, 3.4, 0.1], [x + 0.05, 2.2, 0.15]], 0.05, { color: KP.leaf, rseg: 4, sway: 0.6 });
  }
  S.sphere(1.4, { color: KP.leaf, color2: 0x9ad986, pat: PAT.SPRINKLE, patScale: 4, ws: 14, hs: 10, sway: 0.3 }, [1.0, 4.6, 0], null, [1.3, 0.7, 0.9]);
  S.pop();
  S.cyl(0.07, 0.09, 2.6, { color: KP.woodDark, seg: 8 }, [-6.6, 4.45 + 1.3, -1.8]);
  S.push([-6.6, 4.45 + 2.45, -1.55]);
  D.lantern(S, { shape: 'cyl', skin: 'blueStripe', s: 0.8, glow: 0.7 });
  S.pop();
  S.push([8.6, 4.45, -1.85]);
  D.marketStall(S, { w: 2.2, c1: KP.cobalt, c2: KP.white, goods: 'pottery', cloth: KP.coral, seed: 63, sign: false });
  S.pop();
  S.cyl(0.05, 0.06, 3.4, { color: KP.woodDark, seg: 8 }, [6.4, 4.45 + 1.7, -1.7]);
  S.box(0.8, 1.6, 0.04, { r: 0.02, color: KP.coral, color2: KP.butter, pat: PAT.STRIPE_U, patScale: 3 }, [6.85, 4.45 + 2.6, -1.68]);
  root.add(S.build(M(), { name: 'bianhe-banks' }));
  // 水底衬：画里的河是"一条亮带"，倒影要衬在天光里才看得清
  const riverBack = new THREE.Mesh(
    new THREE.PlaneGeometry(23.4, RIVER_Y + 0.1),
    new THREE.MeshBasicMaterial({ color: 0xa9dcdf })
  );
  riverBack.position.set(0, (RIVER_Y - 0.1) / 2 - 0.05, WATER_BACK_Z + 0.02);
  riverBack.userData.inkKeep = true;
  root.add(riverBack);

  // ------------------------------------------------------------------ 虹桥（石拱桥心 + 叠梁木引桥）
  const B = new Sculptor();
  // 拱顶实心段：拱背与桥面之间
  {
    const crown = new THREE.Shape();
    const N = 18;
    crown.moveTo(-R_OUT, RIVER_Y);
    for (let i = 0; i <= N; i++) {
      const x = -R_OUT + (2 * R_OUT * i) / N;
      crown.lineTo(x, bianheDeckY(x) - 0.3);
    }
    crown.lineTo(R_OUT, RIVER_Y);
    crown.absarc(0, RIVER_Y, R_OUT, 0, Math.PI, false);
    B.extrude(crown, 2.5, { color: KP.stone, color2: KP.stoneShadow, pat: PAT.BRICK, patScale: 2.6, aspect: 0.5, proj: PROJ.FRONT, curveSeg: 40 }, [0, 0, 0]);
  }
  // 拱券：十五块楔石 + 龙门石（吸水兽）
  const VN = 15;
  for (let i = 0; i < VN; i++) {
    const a = (Math.PI * (i + 0.5)) / VN;
    const rm = (R_IN + R_OUT) / 2;
    const isKey = i === (VN - 1) / 2;
    B.box(isKey ? 0.85 : 0.66, R_OUT - R_IN + (isKey ? 0.18 : 0), 2.8, { r: 0.06, color: i % 2 ? KP.creamLight : KP.stoneWarm }, [Math.cos(a) * rm, RIVER_Y + Math.sin(a) * rm, 0], [0, 0, a - Math.PI / 2]);
  }
  {
    const ky = RIVER_Y + (R_IN + R_OUT) / 2;
    B.sphere(0.26, { color: KP.stoneGrey, ws: 12, hs: 10 }, [0, ky - 0.05, 1.48], null, [1.1, 0.9, 0.8]);
    B.sphere(0.12, { color: KP.stoneGrey, ws: 10, hs: 8 }, [0, ky - 0.2, 1.66], null, [1.3, 0.8, 1]);
    for (const sx of [-1, 1]) {
      B.sphere(0.055, { color: KP.ink, ws: 8, hs: 6 }, [sx * 0.11, ky + 0.04, 1.7]);
      B.cone(0.06, 0.18, { color: KP.stoneGrey, seg: 6 }, [sx * 0.16, ky + 0.22, 1.5], [0, 0, sx * -0.4]);
    }
  }
  // 桥面板
  const DN = 32;
  for (let i = 0; i < DN; i++) {
    const x0 = -DECK_X + (2 * DECK_X * i) / DN;
    const x1 = -DECK_X + (2 * DECK_X * (i + 1)) / DN;
    const y0 = bianheDeckY(x0);
    const y1 = bianheDeckY(x1);
    const ang = Math.atan2(y1 - y0, x1 - x0);
    const len = Math.hypot(x1 - x0, y1 - y0) + 0.04;
    B.box(len, 0.3, 3.0, { r: 0.04, color: i % 2 ? KP.woodLight : KP.honey, color2: KP.woodDark, pat: PAT.PLANK, patScale: 3, proj: PROJ.TOP }, [(x0 + x1) / 2, (y0 + y1) / 2 - 0.15, 0], [0, 0, ang]);
  }
  // 朱栏
  const railF = [];
  const railB = [];
  for (let i = 0; i <= 16; i++) {
    const x = -11.5 + (23 * i) / 16;
    const y = bianheDeckY(x);
    railF.push([x, y + 0.85, 1.4]);
    railB.push([x, y + 0.85, -1.4]);
    for (const z of [1.4, -1.4]) B.box(0.1, 0.82, 0.1, { r: 0.03, color: KP.coral }, [x, y + 0.42, z]);
    B.sphere(0.07, { color: KP.gold, metal: 0.4, ws: 8, hs: 6 }, [x, y + 0.9, 1.4]);
  }
  B.tube(railF, 0.07, { color: KP.coral, rseg: 6 });
  B.tube(railB, 0.07, { color: KP.coral, rseg: 6 });
  // 叠梁木撑（虹桥式斜撑）：从拱脚外侧斜搭到引桥腰，托住两头的木引桥
  for (const sx of [-1, 1]) {
    for (const z of [-1.1, 1.1]) {
      B.tube([[sx * (R_OUT + 0.35), RIVER_Y + 0.15, z], [sx * 6.0, bianheDeckY(6.0) - 0.9, z], [sx * 8.2, bianheDeckY(8.2) - 0.32, z]], 0.12, { color: KP.woodDark, rseg: 6 });
    }
    for (const bx of [6.0, 8.2, 10.6]) B.box(0.22, 0.22, 2.6, { r: 0.05, color: KP.woodDeep }, [sx * bx, bianheDeckY(bx) - 0.42, 0]);
  }
  const bridgeMesh = B.build(M(), { name: 'bianhe-bridge' });
  root.add(bridgeMesh);

  // 桥心灯柱 + 桥灯（随复活转暖）
  const lampS = new Sculptor();
  lampS.cyl(0.08, 0.1, 2.0, { color: KP.woodDark, seg: 8 }, [1.9, bianheDeckY(1.9) + 1.0, -1.25]);
  lampS.box(0.7, 0.08, 0.08, { r: 0.03, color: KP.woodDark }, [1.9, bianheDeckY(1.9) + 1.98, -1.25]);
  root.add(lampS.build(M(), { name: 'bridge-lamp-post' }));
  const bridgeLanternMat = new THREE.MeshStandardMaterial({ color: 0x95b8d9, emissive: 0x4574a3, emissiveIntensity: 0.85, roughness: 0.6 });
  const bridgeLantern = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), bridgeLanternMat);
  bridgeLantern.scale.set(1, 1.2, 1);
  bridgeLantern.position.set(2.2, bianheDeckY(1.9) + 1.6, -1.25);
  root.add(bridgeLantern);

  // 桥上看客（清明上河图里挤在虹桥上看船的人）
  const watchers = [];
  [[-4.7, 3], [-2.1, 6], [1.0, 1], [4.6, 8]].forEach(([wx, idx], i) => {
    const WS = new Sculptor();
    folkFigure(WS, idx, { arms: i % 2 ? 'wave' : 'front' });
    const m = WS.build(M(), { name: 'bridge-watcher' });
    m.scale.setScalar(0.78);
    m.position.set(wx, bianheDeckY(wx), -0.85);
    m.rotation.y = wx < 0 ? 0.35 : -0.35;
    m.userData.baseY = bianheDeckY(wx);
    m.userData.phase = i * 1.3;
    root.add(m);
    watchers.push(m);
  });

  // ------------------------------------------------------------------ 冰 / 水 / 倒影 / 月
  const iceMat = new THREE.MeshStandardMaterial({ color: 0xe0f3ff, roughness: 0.18, metalness: 0.05, emissive: 0x7fb9e8, emissiveIntensity: 0.22, transparent: true, opacity: 0.95 });
  const iceDepth = 2.35 - BIANHE.WATER_BACK_Z;
  const iceSheetMesh = new THREE.Mesh(new THREE.BoxGeometry(2 * WATER_X, RIVER_Y + 0.37, iceDepth), iceMat);
  iceSheetMesh.position.set(0, (RIVER_Y + 0.22 - 0.15) / 2, (2.35 + BIANHE.WATER_BACK_Z) / 2);
  iceSheetMesh.receiveShadow = true;
  iceSheetMesh.userData.inkKeep = true;
  {
    const C = new Sculptor();
    const fz = iceDepth / 2 + 0.01;
    for (let k = 0; k < 15; k++) {
      const x = -WATER_X + 0.8 + k * 1.6;
      C.tube([[x, 0.3 - RIVER_Y / 2, fz], [x + 0.5, 1.2 - RIVER_Y / 2, fz], [x + 0.1, 2.3 - RIVER_Y / 2, fz], [x + 0.7, RIVER_Y / 2, fz]], 0.03, { color: KP.white, rseg: 4, glow: 0.35 });
    }
    for (let k = 0; k < 9; k++) {
      const x = -WATER_X + 1.2 + k * 2.6;
      C.tube([[x, RIVER_Y / 2 + 0.2, -iceDepth / 2 + 0.2], [x + 0.6, RIVER_Y / 2 + 0.2, -0.3], [x + 0.2, RIVER_Y / 2 + 0.2, 0.6], [x + 0.9, RIVER_Y / 2 + 0.2, iceDepth / 2 - 0.1]], 0.025, { color: KP.white, rseg: 4, glow: 0.3 });
    }
    iceSheetMesh.add(C.build(M(), { name: 'ice-cracks', cast: false }));
  }
  root.add(iceSheetMesh);

  const waterMat = createRiverWaterMaterial();
  const waterGroup = new THREE.Group();
  waterGroup.visible = false;
  const waterFront = new THREE.Mesh(new THREE.PlaneGeometry(2 * WATER_X, RIVER_Y + 0.15), waterMat);
  waterFront.position.set(0, (RIVER_Y - 0.15) / 2, 2.36);
  waterFront.renderOrder = 3;
  const waterTopMat = new THREE.MeshBasicMaterial({ color: 0x8fd6d6, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const waterTop = new THREE.Mesh(new THREE.PlaneGeometry(2 * WATER_X, iceDepth), waterTopMat);
  waterTop.rotation.x = -Math.PI / 2;
  waterTop.position.set(0, RIVER_Y - 0.02, (2.35 + BIANHE.WATER_BACK_Z) / 2);
  waterGroup.add(waterFront, waterTop);
  root.add(waterGroup);

  // 倒影：同一份桥的几何，沿河面镜像（y' = 2·RIVER_Y - y），染上水色
  const reflectionMat = createKitMaterial({ transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, name: 'bianhe-reflection' });
  reflectionMat.color.setHex(0xc4e6e2);
  const reflection = new THREE.Group();
  reflection.position.y = 2 * RIVER_Y;
  reflection.scale.y = -1;
  reflection.visible = false;
  const bridgeReflection = new THREE.Mesh(bridgeMesh.geometry, reflectionMat);
  bridgeReflection.position.z = -0.25;
  reflection.add(bridgeReflection);
  root.add(reflection);

  // 月：拱券金圈 + 月心清光
  const moonRingMat = new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const moonRing = new THREE.Mesh(new THREE.TorusGeometry((R_IN + R_OUT) / 2, 0.11, 10, 64), moonRingMat);
  moonRing.position.set(0, RIVER_Y, 1.5);
  const moonDiscMat = new THREE.MeshBasicMaterial({ color: 0xfff1c6, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const moonDisc = new THREE.Mesh(new THREE.CircleGeometry(R_IN, 56), moonDiscMat);
  moonDisc.position.set(0, RIVER_Y, -0.6);
  root.add(moonRing, moonDisc);

  const goalBeacon = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.07, 10, 32), new THREE.MeshBasicMaterial({ color: 0x76b8f5, transparent: true, opacity: 0.0 }));
  goalBeacon.position.set(0, RIVER_Y, 0.35);
  root.add(goalBeacon);

  const warmLight = new THREE.PointLight(0xffb554, 0.65, 36);
  warmLight.position.set(0, 11.5, 5.2);
  root.add(warmLight);

  const vessels = [];

  // 冰封篷船（清明上河图里汴河上的客船）：船头蹲着撑篙的船家
  let boatReflection = null;
  let ferryman = null;
  {
    const g = new THREE.Group();
    const V = new Sculptor();
    V.lathe([[0, 0], [0.5, 0.02], [0.66, 0.3], [0.68, 0.62], [0, 0.6]], { color: KP.woodLight, color2: KP.woodDark, pat: PAT.BANDS_V, patScale: 3, seg: 18 }, [0, 0.1, 0], [0, 0, Math.PI / 2], [1, 1.75, 1]);
    V.box(2.5, 0.12, 1.2, { r: 0.05, color: KP.coral }, [0, 0.76, 0]);
    V.sphere(0.62, { color: KP.honey, color2: KP.woodDark, pat: PAT.WEAVE, patScale: 4, ws: 18, hs: 8, thetaLength: Math.PI / 2 }, [-0.3, 0.8, 0], null, [1.25, 0.72, 0.95]);
    V.torus(0.6, 0.04, { color: KP.coralDeep, tseg: 18, arc: Math.PI }, [-0.95, 0.82, 0], [0, Math.PI / 2, 0], [1, 0.72, 1]);
    for (let k = 0; k < 4; k++) V.sphere(0.06, { color: 0xff7a2a, glow: 1.3, ws: 8, hs: 6 }, [-0.6 + k * 0.12, 0.92, 0.52]);
    const hullMesh = V.build(M(), { name: 'canopy-boat' });
    g.add(hullMesh);
    const FS = new Sculptor();
    const a = figure(FS, { robe: KP.cobalt, robe2: KP.white, robePat: PAT.STRIPE_V, robePatScale: 6, hat: 'straw', hairStyle: 'topknot', arms: 'hold', face: 'smile', skin: KP.skinTan });
    FS.cyl(0.03, 0.03, 2.6, { color: KP.woodLight, seg: 6 }, [a.hands.R[0], a.hands.R[1] - 0.25, a.hands.R[2]], [0.3, 0, 0.25]);
    ferryman = FS.build(M(), { name: 'ferryman' });
    ferryman.scale.setScalar(0.78);
    ferryman.position.set(0.82, 0.62, 0.1);
    ferryman.rotation.y = 0.9;
    g.add(ferryman);
    const iceBlock = new THREE.Mesh(
      new THREE.BoxGeometry(2.85, 1.7, 1.85),
      new THREE.MeshStandardMaterial({ color: 0xbfe6ff, roughness: 0.1, emissive: 0x4b94d4, emissiveIntensity: 0.4, transparent: true, opacity: 0.62 })
    );
    iceBlock.position.set(0, 0.95, 0);
    g.add(iceBlock);
    g.userData.iceBlock = iceBlock;
    attachVesselIndicators(g, 'charge-up', 0.9, 2.9);
    const bx = -7.6;
    const by = RIVER_Y - 0.12;
    g.position.set(bx, by, 0);
    root.add(g);
    boatReflection = new THREE.Mesh(hullMesh.geometry, reflectionMat);
    boatReflection.position.set(bx, by, 0);
    reflection.add(boatReflection);
    vessels.push({ id: 'bianhe-boat', leafId, kind: 'sailBoat', name: '汴河篷船', floor: 1, lx: bx, ly: by, minX: BIANHE.BOAT_MIN_X, maxX: BIANHE.BOAT_MAX_X, minY: by, maxY: by, width: 2.4, height: 1.22, frozen: true, thawProgress: 0, vx: 0, vy: 0, tilt: 0, actionPulse: 0, mesh: g });
  }

  return {
    id: leafId,
    title: '汴河虹橋',
    shortTitle: '虹橋',
    root,
    vessels,
    revived: false,
    riverThawed: false,
    moonFull: 0,
    warmth: 0,
    goalLocal: { lx: 0, ly: RIVER_Y, radius: R_IN - 0.25 },
    goalBeacon,
    iceSheetMesh,
    iceMat,
    waterGroup,
    waterMat,
    waterTopMat,
    reflection,
    reflectionMat,
    boatReflection,
    moonRing,
    moonRingMat,
    moonDisc,
    moonDiscMat,
    watchers,
    bridgeLanternMat,
    skyMat,
    warmLight,
    ferryman,
  };
}

// ===========================================================================
// 第三折：瓦舍机巧坊
// ===========================================================================
function gearGeo(S, { r = 1.32, teeth = 12, thick = 0.36, color = KP.bronze, hub = KP.mint } = {}) {
  S.puck(r, thick, { color, color2: KP.gold, pat: PAT.CENTER_BAND, aspect: 0.06, metal: 0.65, rough: 0.32, seg: 32, bevel: 0.05 }, [0, 0, 0], [Math.PI / 2, 0, 0]);
  for (let t = 0; t < teeth; t++) {
    const ang = (t / teeth) * Math.PI * 2;
    S.box(0.34, 0.42, thick * 1.05, { r: 0.06, color, metal: 0.65, rough: 0.32 }, [Math.cos(ang) * (r + 0.14), Math.sin(ang) * (r + 0.14), 0], [0, 0, ang]);
  }
  for (let k = 0; k < 5; k++) {
    const ang = (k / 5) * Math.PI * 2;
    S.puck(0.2, thick * 1.1, { color: KP.bronze, metal: 0.4, rough: 0.5, seg: 12 }, [Math.cos(ang) * r * 0.58, Math.sin(ang) * r * 0.58, 0], [Math.PI / 2, 0, 0]);
  }
  S.puck(0.45, thick * 1.3, { color: hub, rough: 0.3, seg: 18 }, [0, 0, 0], [Math.PI / 2, 0, 0]);
  S.sphere(0.12, { color: KP.gold, metal: 0.6, ws: 10, hs: 8 }, [0, 0, thick * 0.65]);
}

function buildJiguanLeaf() {
  const leafId = 'leaf-jiguan';
  const root = new THREE.Group();
  const { bgMat: skyMat } = addSongPavilionShell(root, { theme: 'jiguan', plaqueText: '機 巧 坊', pillarColor: KP.pineGreen, lanternSkin: 'greenStripe', wallColor: KP.mintPale });

  const S = new Sculptor();
  S.box(24, 0.5, 4.8, { r: 0.06, color: KP.woodLight, color2: KP.woodDark, pat: PAT.PLANK, patScale: 2.3, proj: PROJ.TOP }, [0, -0.25, 0]);
  // 工具墙 + 图纸
  S.box(4.4, 0.1, 0.5, { r: 0.03, color: KP.woodDark }, [-8.0, 4.2, -1.95]);
  for (let i = 0; i < 6; i++) {
    S.cyl(0.04, 0.04, 0.8, { color: KP.woodLight, seg: 6 }, [-9.8 + i * 0.7, 3.7, -2.0]);
    S.box(0.24, 0.16, 0.08, { r: 0.03, color: [KP.bronze, KP.cobalt, KP.coral][i % 3], metal: 0.4 }, [-9.8 + i * 0.7, 3.25, -2.0]);
  }
  for (const [px, py, w, h] of [
    [8.2, 4.6, 2.6, 1.8],
    [-8.2, 12.6, 2.2, 1.6],
  ]) {
    S.box(w, h, 0.04, { r: 0.01, color: 0x3f7fd6, color2: KP.white, pat: PAT.GRID, patScale: 5, aspect: w / h }, [px, py, -2.1]);
    S.torus(Math.min(w, h) * 0.3, 0.025, { color: KP.white, tseg: 24, glow: 0.3 }, [px, py, -2.06]);
  }
  // 浑象天枢
  const bronze = { color: KP.bronze, metal: 0.65, rough: 0.3 };
  S.puck(0.5, 0.3, { ...bronze, seg: 18 }, [0, 15.4, -0.3]);
  S.cyl(0.08, 0.1, 1.2, { ...bronze, seg: 10 }, [0, 16.0, -0.3]);
  // 铜管
  S.tube([[-11.0, 1.0, -1.8], [-10.6, 6.0, -1.8], [-9.0, 9.0, -1.8], [-9.0, 15.0, -1.8]], 0.12, { color: KP.copper, metal: 0.6, rough: 0.3, rseg: 8 });
  S.tube([[11.0, 1.0, -1.8], [10.4, 8.0, -1.8], [9.0, 12.0, -1.8], [9.4, 18.0, -1.8]], 0.12, { color: KP.copper, metal: 0.6, rough: 0.3, rseg: 8 });
  root.add(S.build(M(), { name: 'jiguan-static' }));

  const armillaryGroup = new THREE.Group();
  armillaryGroup.position.set(0, 17.2, 0);
  const r1 = new Sculptor();
  r1.torus(1.55, 0.1, { ...bronze, tseg: 48, rseg: 8 });
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    r1.sphere(0.06, { color: KP.gold, metal: 0.6, ws: 6, hs: 4 }, [Math.cos(a) * 1.55, Math.sin(a) * 1.55, 0.08]);
  }
  const ring1 = r1.build(M(), { name: 'armillary-ring1' });
  const r2 = new Sculptor();
  r2.torus(1.22, 0.09, { color: KP.mint, rough: 0.3, tseg: 40, rseg: 8 });
  const ring2 = r2.build(M(), { name: 'armillary-ring2' });
  ring2.rotation.y = Math.PI / 3;
  const coreMat = new THREE.MeshStandardMaterial({ color: 0x63a191, emissive: 0x2b6355, emissiveIntensity: 0.65, roughness: 0.35 });
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.55, 24, 18), coreMat);
  armillaryGroup.add(ring1, ring2, core);
  root.add(armillaryGroup);

  const goalBeacon = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.07, 10, 32), new THREE.MeshBasicMaterial({ color: 0x76e0c1, transparent: true, opacity: 0.72 }));
  goalBeacon.position.set(0, 17.2, 0.4);
  root.add(goalBeacon);

  const coreShieldMesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(2.05, 1),
    new THREE.MeshBasicMaterial({ color: 0x7fd8c0, transparent: true, opacity: 0.4, wireframe: true })
  );
  coreShieldMesh.position.set(0, 17.2, 0);
  root.add(coreShieldMesh);

  const gearThreadMat = new THREE.MeshStandardMaterial({ color: 0x5d8f82, emissive: 0x2c6655, emissiveIntensity: 0.35, transparent: true, opacity: 0.58 });
  for (const gx of [-5.4, 5.4]) {
    root.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([new THREE.Vector3(gx, gx < 0 ? 6.8 : 10.4, 0.45), new THREE.Vector3(gx * 0.48, 13.6, 0.45), new THREE.Vector3(0, 17.2, 0.45)]),
          16,
          0.045,
          6,
          false
        ),
        gearThreadMat
      )
    );
  }
  const chimeThreadMat = new THREE.MeshStandardMaterial({ color: 0x5d8f82, emissive: 0x2c6655, emissiveIntensity: 0.35, transparent: true, opacity: 0.58 });
  root.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 12.8, 0.45), new THREE.Vector3(0, 15.0, 0.45), new THREE.Vector3(0, 17.2, 0.45)]), 10, 0.055, 6, false),
      chimeThreadMat
    )
  );
  const gearSealMat = new THREE.MeshStandardMaterial({ color: 0x557d72, emissive: 0x224a3f, emissiveIntensity: 0.35, metalness: 0.4, roughness: 0.35 });
  const gearSealRing = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.1, 10, 14), gearSealMat);
  gearSealRing.position.set(-2.3, 17.2, 0.4);
  const chimeSealMat = new THREE.MeshStandardMaterial({ color: 0x557d72, emissive: 0x224a3f, emissiveIntensity: 0.35, metalness: 0.4, roughness: 0.35 });
  const chimeSealRing = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.09, 10, 20), chimeSealMat);
  chimeSealRing.position.set(2.3, 17.2, 0.4);
  root.add(gearSealRing, chimeSealRing);

  const warmLight = new THREE.PointLight(0xffe082, 0.65, 36);
  warmLight.position.set(0, 12, 5.2);
  root.add(warmLight);

  const vessels = [];

  // 机括弹射车
  {
    const g = new THREE.Group();
    const V = new Sculptor();
    V.box(2.5, 0.42, 1.3, { r: 0.1, color: KP.cobalt, color2: KP.white, pat: PAT.STRIPE_U, patScale: 4 }, [0, 0.3, 0]);
    for (const sx of [-0.9, 0.9]) {
      for (const sz of [-0.65, 0.65]) V.puck(0.2, 0.1, { color: KP.coral, seg: 14 }, [sx, 0.15, sz], [Math.PI / 2, 0, 0]);
    }
    for (let k = 0; k < 4; k++) V.torus(0.4, 0.05, { color: KP.white, metal: 0.6, rough: 0.3, tseg: 18 }, [0, 0.55 + k * 0.05, 0], [Math.PI / 2, 0, 0]);
    g.add(V.build(M(), { name: 'spring-cart' }));
    const plateS = new Sculptor();
    plateS.box(2.2, 0.18, 1.2, { r: 0.06, color: KP.gold, metal: 0.6, rough: 0.3 }, [0, 0, 0]);
    const springPlate = plateS.build(M(), { name: 'spring-plate' });
    springPlate.position.set(0, 0.76, 0);
    g.add(springPlate);
    g.userData.springPlate = springPlate;
    attachVesselIndicators(g, 'charge-up', 0.5, 1.9);
    g.position.set(-4.0, 0.0, 0);
    root.add(g);
    vessels.push({ id: 'jiguan-spring', leafId, kind: 'springStage', name: '机括弹射车', floor: 1, lx: -4.0, ly: 0.0, minX: -10.5, maxX: 10.5, minY: 0.0, maxY: 0.0, width: 2.5, height: 0.85, vx: 0, vy: 0, tilt: 0, actionPulse: 0, mesh: g });
  }

  for (const [id, lx, ly, name] of [
    ['jiguan-gear-1', -5.4, 6.8, '天衡左铜轮'],
    ['jiguan-gear-2', 5.4, 10.4, '天衡右铜轮'],
  ]) {
    const g = new THREE.Group();
    const gearGroup = new THREE.Group();
    const GS = new Sculptor();
    gearGeo(GS, { hub: lx < 0 ? KP.mint : KP.coral });
    gearGroup.add(GS.build(M(), { name: 'gear' }));
    g.add(gearGroup);
    const axle = new Sculptor();
    axle.box(0.3, 0.3, 1.8, { r: 0.08, color: KP.woodDark }, [0, 0, -1.0]);
    g.add(axle.build(M(), { name: 'gear-axle' }));
    g.userData.gearGroup = gearGroup;
    attachVesselIndicators(g, 'charge-up', 0.0, 2.4);
    g.position.set(lx, ly, 0);
    root.add(g);
    vessels.push({ id, leafId, kind: 'pinballGear', name, floor: 2, lx, ly, minX: lx, maxX: lx, minY: ly, maxY: ly, width: 2.9, height: 1.5, aimAngle: lx < 0 ? 0.45 : -0.45, spinSpeed: lx < 0 ? 1.8 : -1.8, vx: 0, vy: 0, tilt: 0, actionPulse: 0, mesh: g });
  }

  // 编钟架
  {
    const g = new THREE.Group();
    const V = new Sculptor();
    V.box(3.6, 0.24, 0.5, { r: 0.08, color: KP.coral, color2: KP.gold, pat: PAT.DOTS_SMALL, patScale: 2, aspect: 7 }, [0, 1.62, 0]);
    for (const sx of [-1, 1]) {
      V.box(0.22, 1.8, 0.45, { r: 0.07, color: KP.woodDark }, [sx * 1.6, 0.8, 0]);
      V.torus(0.18, 0.06, { color: KP.gold, metal: 0.5, arc: Math.PI, tseg: 10 }, [sx * 1.6, 1.85, 0], [0, 0, sx > 0 ? -0.3 : Math.PI + 0.3]);
    }
    g.add(V.build(M(), { name: 'chime-rack' }));
    const bells = [];
    for (let i = 0; i < 3; i++) {
      const BL = new Sculptor();
      const s = 1 + i * 0.16;
      BL.cyl(0.015, 0.015, 0.3, { color: KP.black, seg: 4 }, [0, 0.42 * s, 0]);
      BL.lathe([[0.0, -0.36], [0.33, -0.36], [0.32, -0.3], [0.26, 0.0], [0.2, 0.3], [0.12, 0.36], [0, 0.37]].map(([r, y]) => [r * s, y * s]), { color: KP.bronze, color2: KP.gold, pat: PAT.BANDS_V, patScale: 3, metal: 0.7, rough: 0.28, seg: 18 });
      const bell = BL.build(M(), { name: 'bell' });
      bell.position.set(-0.85 + i * 0.85, 1.05, 0);
      g.add(bell);
      bells.push(bell);
    }
    const shockRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.2, 40), new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
    shockRing.position.set(0, 1.0, 0.5);
    g.add(shockRing);
    g.userData.bells = bells;
    g.userData.shockRing = shockRing;
    attachVesselIndicators(g, 'wave', 1.0, 2.5);
    g.position.set(0, 11.4, 0);
    root.add(g);
    vessels.push({ id: 'jiguan-chimes', leafId, kind: 'chimeRack', name: '清越编钟架', floor: 3, lx: 0, ly: 11.4, minX: 0, maxX: 0, minY: 11.4, maxY: 11.4, width: 3.2, height: 1.7, resonance: 0, lastStrikeTime: -10, shockTimer: 0, vx: 0, vy: 0, tilt: 0, actionPulse: 0, mesh: g });
  }

  return {
    id: leafId,
    title: '瓦舍機關坊',
    shortTitle: '機關',
    root,
    vessels,
    revived: false,
    gearActivated: false,
    chimeActivated: false,
    warmth: 0,
    goalLocal: { lx: 0, ly: 17.2, radius: 2.35 },
    goalBeacon,
    coreShieldMesh,
    gearThreadMat,
    chimeThreadMat,
    gearSealRing,
    gearSealMat,
    chimeSealRing,
    chimeSealMat,
    armillaryGroup,
    ring1,
    ring2,
    coreMat,
    skyMat,
    warmLight,
  };
}

// ===========================================================================
// 第四折：寒夜鱼龙灯市
// ===========================================================================
function fishLanternGeo() {
  const S = new Sculptor();
  S.sphere(0.58, { color: KP.white, color2: KP.coral, pat: PAT.DOTS, patScale: 6, aspect: 1.6, glow: 0.6, ws: 22, hs: 14 }, [0, 0, 0], null, [1.3, 0.88, 0.82]);
  const tail = new THREE.Shape();
  tail.moveTo(0, 0);
  tail.quadraticCurveTo(-0.5, 0.55, -0.75, 0.6);
  tail.quadraticCurveTo(-0.55, 0.0, -0.75, -0.6);
  tail.quadraticCurveTo(-0.5, -0.55, 0, 0);
  S.extrude(tail, 0.06, { color: KP.coral, color2: KP.butter, pat: PAT.STRIPE_U, patScale: 5, glow: 0.5, curveSeg: 10, sway: 0.4 }, [-0.66, 0, 0]);
  const fin = new THREE.Shape();
  fin.moveTo(-0.3, 0);
  fin.quadraticCurveTo(0, 0.45, 0.35, 0);
  fin.closePath();
  S.extrude(fin, 0.04, { color: KP.coral, glow: 0.4, curveSeg: 6 }, [0, 0.46, 0]);
  for (const sz of [-1, 1]) {
    S.sphere(0.1, { color: KP.white, ws: 10, hs: 8 }, [0.5, 0.12, sz * 0.36]);
    S.sphere(0.055, { color: KP.ink, ws: 8, hs: 6 }, [0.56, 0.13, sz * 0.42]);
  }
  S.torus(0.09, 0.025, { color: KP.coralDeep, tseg: 10 }, [0.76, -0.05, 0], [0, Math.PI / 2, 0]);
  S.cyl(0.012, 0.012, 0.6, { color: KP.black, seg: 4 }, [0, 0.8, 0]);
  return S.build(M()).geometry;
}

function buildDengshiLeaf() {
  const leafId = 'leaf-dengshi';
  const root = new THREE.Group();
  const { bgMat: skyMat } = addSongPavilionShell(root, { theme: 'dengshi', plaqueText: '魚 龍 夜', pillarColor: KP.coralDeep, lanternSkin: 'red', wallColor: 0x3a4a86 });

  const S = new Sculptor();
  S.box(24, 0.5, 4.8, { r: 0.06, color: KP.stoneWarm, color2: 0xc98a58, pat: PAT.COBBLE, patScale: 1.5, proj: PROJ.TOP }, [0, -0.25, 0]);
  const frame = { color: KP.coral, rough: 0.5 };
  for (const fx of [-6.8, 0, 6.8]) {
    S.cyl(0.09, 0.11, 18.5, { ...frame, seg: 10 }, [fx, 9.25, -1.55]);
    S.sphere(0.18, { color: KP.gold, metal: 0.5, ws: 10, hs: 8 }, [fx, 18.6, -1.55]);
  }
  for (const [bx, by] of [
    [-4.8, 4.8],
    [4.6, 8.0],
    [-4.2, 12.2],
    [2.8, 16.0],
  ]) {
    S.box(8.8, 0.16, 0.3, { r: 0.06, color: KP.coralDeep, color2: KP.gold, pat: PAT.DOTS_SMALL, patScale: 2, aspect: 20 }, [bx, by + 0.85, -1.45]);
  }
  // 小摊与彩旗
  S.push([-8.6, 0, -1.4]);
  D.marketStall(S, { w: 2.6, c1: KP.coral, c2: KP.butter, goods: 'lanterns', cloth: KP.cobalt, seed: 61, sign: false });
  S.pop();
  S.push([8.8, 0, -1.4]);
  D.marketStall(S, { w: 2.4, c1: KP.cobalt, c2: KP.white, goods: 'fruit', cloth: KP.coral, seed: 62, sign: false });
  S.pop();
  D.bunting(S, [-11.2, 20.2, -1.2], [11.2, 20.2, -1.2], { sag: 0.8, count: 28, size: 0.32, seed: 4 });
  root.add(S.build(M(), { name: 'dengshi-static' }));

  const lanternCoords = [
    [-8.4, 3.6], [-5.2, 4.6], [-1.8, 5.2], [2.4, 6.2],
    [6.6, 7.6], [8.6, 9.8], [4.8, 11.0], [0.2, 11.8],
    [-4.8, 12.8], [-7.6, 14.8], [-3.2, 16.0], [0.8, 16.9],
  ];
  const fishGeo = fishLanternGeo();
  const fishLanterns = [];
  for (let i = 0; i < lanternCoords.length; i++) {
    const [lx, ly] = lanternCoords[i];
    const mat = createKitMaterial({ emissive: 0xff8a24, emissiveIntensity: 0.08, name: `fish-lantern-${i}` });
    mat.color.setHex(0x4b4363);
    const m = new THREE.Mesh(fishGeo, mat);
    m.position.set(lx, ly, -0.35);
    m.rotation.y = i % 2 ? Math.PI : 0;
    m.castShadow = true;
    root.add(m);
    fishLanterns.push({ index: i, lx, ly, lit: false, igniteDelay: -1, mesh: m, mat });
  }

  // 鳌山龙头主灯
  const dragonMat = createKitMaterial({ emissive: 0xff9829, emissiveIntensity: 0.25, name: 'dragon-head' });
  dragonMat.color.setHex(0x70537a);
  // 与点睛后飞出的真龙共用同一份龙头造型（鹿角、火焰眉、如意鼻、张口獠牙、火焰鬃），点睛前后无缝衔接
  const DR = new Sculptor();
  sculptDragonHead(DR);
  const dragonHead = DR.build(dragonMat, { name: 'dragon-head' });
  const DRAGON_SCALE = LEAF_HEAD_SCALE;
  dragonHead.position.set(4.2, 17.6, -0.2);
  dragonHead.scale.setScalar(DRAGON_SCALE);
  root.add(dragonHead);
  // 未点睛：只有眼白没有瞳仁；点睛后才长出墨瞳
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x141a3c, roughness: 0.25 });
  const dragonPupils = [];
  for (const sz of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), pupilMat);
    p.position.set(DRAGON_EYE_LOCAL.x, DRAGON_EYE_LOCAL.y, sz * DRAGON_EYE_LOCAL.z).add(new THREE.Vector3(DRAGON_EYE_OUT.x, DRAGON_EYE_OUT.y, sz * DRAGON_EYE_OUT.z).multiplyScalar(0.26));
    p.visible = false;
    dragonHead.add(p);
    dragonPupils.push(p);
  }
  // 龙睛（前眼）在屏风局部坐标里的位置
  const dragonEyeLocal = { lx: 4.2 + DRAGON_EYE_LOCAL.x * DRAGON_SCALE, ly: 17.6 + DRAGON_EYE_LOCAL.y * DRAGON_SCALE, lz: -0.2 + (DRAGON_EYE_LOCAL.z + 0.3) * DRAGON_SCALE };
  const eyeSocketMat = new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const eyeSocketRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 8, 32), eyeSocketMat);
  eyeSocketRing.position.set(dragonEyeLocal.lx, dragonEyeLocal.ly, dragonEyeLocal.lz + 0.25);
  root.add(eyeSocketRing);

  const dragonSealMesh = new THREE.Mesh(
    new THREE.TorusKnotGeometry(2.9, 0.09, 96, 8, 2, 3),
    new THREE.MeshBasicMaterial({ color: 0xa48ee0, transparent: true, opacity: 0.5, depthWrite: false })
  );
  dragonSealMesh.position.set(4.6, 18.0, 0.4);
  root.add(dragonSealMesh);

  const chainPts = lanternCoords.map(([x, y]) => new THREE.Vector3(x, y + 0.75, -0.42));
  root.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(chainPts), 60, 0.03, 5, false),
      new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.45, depthWrite: false })
    )
  );

  const dragonPips = [];
  for (let i = 0; i < 8; i++) {
    const ang = -Math.PI * 0.85 + (i / 7) * Math.PI * 1.25;
    const pipMat = new THREE.MeshStandardMaterial({ color: 0x4b4363, emissive: 0xffa630, emissiveIntensity: 0.1, roughness: 0.4 });
    const pip = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 10), pipMat);
    pip.position.set(4.6 + Math.cos(ang) * 3.4, 18.0 + Math.sin(ang) * 3.2, 0.7);
    root.add(pip);
    dragonPips.push({ mesh: pip, mat: pipMat });
  }

  const goalBeacon = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.07, 10, 32), new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.72 }));
  goalBeacon.position.set(dragonEyeLocal.lx, dragonEyeLocal.ly, dragonEyeLocal.lz + 0.3);
  goalBeacon.scale.setScalar(0.55);
  root.add(goalBeacon);

  const warmLight = new THREE.PointLight(0xff9b36, 0.65, 36);
  warmLight.position.set(0, 11, 5.2);
  root.add(warmLight);

  const vessels = [];
  {
    const g = new THREE.Group();
    const V = new Sculptor();
    V.box(1.9, 0.36, 1.2, { r: 0.08, color: KP.woodLight, color2: KP.woodDark, pat: PAT.PLANK, patScale: 3, proj: PROJ.FRONT }, [0, 0.3, 0]);
    for (const sx of [-0.7, 0.7]) V.puck(0.26, 0.1, { color: KP.coral, color2: KP.gold, pat: PAT.CENTER_BAND, aspect: 0.2, seg: 14 }, [sx, 0.26, 0.62], [Math.PI / 2, 0, 0]);
    V.cyl(0.34, 0.42, 1.35, { color: KP.coral, color2: KP.gold, pat: PAT.BANDS_V, patScale: 4, seg: 16 }, [0, 0.95, 0]);
    V.torus(0.36, 0.04, { color: KP.gold, metal: 0.5, tseg: 16 }, [0, 1.62, 0], [Math.PI / 2, 0, 0]);
    V.cyl(0.015, 0.015, 0.4, { color: KP.black, seg: 4 }, [0.3, 1.75, 0], [0, 0, -0.6]);
    g.add(V.build(M(), { name: 'firework-mortar' }));
    g.userData.barrel = g.children[g.children.length - 1];
    attachVesselIndicators(g, 'charge-up', 0.65, 2.1);
    g.position.set(-5.5, 0, 0);
    root.add(g);
    vessels.push({ id: 'dengshi-mortar', leafId, kind: 'fireworkMortar', name: '梨花竹火筒', floor: 1, lx: -5.5, ly: 0, minX: -10.4, maxX: 10.4, minY: 0, maxY: 0, width: 1.9, height: 1.35, vx: 0, vy: 0, tilt: 0, actionPulse: 0, mesh: g });
  }
  {
    const g = new THREE.Group();
    const V = new Sculptor();
    const wing = new THREE.Shape();
    wing.moveTo(0, 0);
    wing.quadraticCurveTo(0.7, 0.5, 1.3, 0.2);
    wing.lineTo(1.05, -0.15);
    wing.quadraticCurveTo(0.6, 0.0, 0, -0.25);
    wing.closePath();
    for (const sx of [-1, 1]) {
      V.extrude(wing, 0.04, { color: KP.white, color2: sx > 0 ? KP.coral : KP.cobalt, pat: PAT.STRIPE_U, patScale: 3, glow: 0.35, curveSeg: 10, sway: 0.3 }, [sx * 0.15, 0.35, 0], [0, 0, 0], [sx, 1, 1]);
    }
    V.box(0.26, 0.6, 0.18, { r: 0.08, color: KP.butter }, [0, 0.35, 0]);
    V.sphere(0.1, { color: KP.coral, ws: 8, hs: 6 }, [0, 0.72, 0]);
    V.box(1.5, 0.14, 1.0, { r: 0.05, color: KP.gold, metal: 0.4 }, [0, 0.72, 0]);
    for (const sx of [-0.3, 0.3]) V.tube([[sx, 0.05, 0], [sx * 1.4, -0.3, 0.1], [sx * 1.1, -0.65, 0]], 0.025, { color: KP.coral, rseg: 4, sway: 0.6 });
    g.add(V.build(M(), { name: 'kite' }));
    attachVesselIndicators(g, 'move-4', 0.45, 1.9);
    g.position.set(0, 7.2, 0);
    root.add(g);
    vessels.push({ id: 'dengshi-kite', leafId, kind: 'kiteGlider', name: '暖风燕尾鸢', floor: 2, lx: 0, ly: 7.2, minX: -10.5, maxX: 10.5, minY: 0.65, maxY: 14.2, width: 1.9, height: 0.8, vx: 0, vy: 0, tilt: 0, actionPulse: 0, mesh: g });
  }
  // 风筝有线：线攥在灯摊旁小童手里，所以燕尾鸢飞不过线长（够不着龙睛）
  const kiteAnchor = new THREE.Vector3(-9.05, 1.45, 0.55);
  {
    const KS = new Sculptor();
    folkFigure(KS, 2, { arms: 'cheer', height: 0.82 });
    const kid = KS.build(M(), { name: 'kite-child' });
    kid.position.set(-9.35, 0, 0.5);
    kid.rotation.y = 0.5;
    root.add(kid);
  }
  const kiteString = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 1, 4, 1, true).translate(0, 0.5, 0),
    new THREE.MeshBasicMaterial({ color: 0xf6ead0 })
  );
  kiteString.userData.inkFx = true;
  root.add(kiteString);

  return {
    id: leafId,
    title: '寒夜魚龍燈市',
    shortTitle: '魚龍',
    root,
    vessels,
    revived: false,
    warmth: 0,
    goalLocal: { lx: dragonEyeLocal.lx, ly: dragonEyeLocal.ly, radius: 1.15 },
    goalBeacon,
    dragonSealMesh,
    dragonPupils,
    dragonEyeLocal,
    eyeSocketRing,
    eyeSocketMat,
    eyeDotted: false,
    kiteAnchor,
    kiteString,
    dragonPips,
    fishLanterns,
    litCount: 0,
    dragonHead,
    dragonMat,
    skyMat,
    warmLight,
  };
}

// ===========================================================================
// 拉洋片景片
// ===========================================================================
export function buildScenicSlides() {
  const specs = [
    { id: 'slide-cold-window', name: '【寒月窗风景片】', hostLeafId: 'leaf-fanlou', color: KP.cobaltMid, title: '寒風' },
    { id: 'slide-warm-moon', name: '【汴河明月浮台片】', hostLeafId: 'leaf-bianhe', color: KP.butter, title: '明月' },
    { id: 'slide-pine-screen', name: '【青绿山水松跳板】', hostLeafId: 'leaf-jiguan', color: KP.pineGreen, title: '青松' },
    { id: 'slide-dragon-updraft', name: '【鱼龙暖流升空幕】', hostLeafId: 'leaf-dengshi', color: KP.orange, title: '暖流' },
  ];

  const slides = [];
  for (const s of specs) {
    const tabGroup = new THREE.Group();
    const TS = new Sculptor();
    TS.box(1.5, 3.0, 0.24, { r: 0.1, color: s.color, rough: 0.4 }, [0, 0, 0]);
    TS.box(1.6, 0.14, 0.3, { r: 0.05, color: KP.gold, metal: 0.45 }, [0, 1.55, 0]);
    TS.box(1.6, 0.14, 0.3, { r: 0.05, color: KP.gold, metal: 0.45 }, [0, -1.55, 0]);
    TS.sphere(0.12, { color: KP.coral, ws: 10, hs: 8 }, [0, 1.75, 0]);
    tabGroup.add(TS.build(M(), { name: 'slide-tab' }));
    const labelFace = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 2.5), new THREE.MeshBasicMaterial({ map: createCalligraphyPlaqueTexture(s.title, true) }));
    labelFace.position.z = 0.14;
    labelFace.userData.inkKeep = true;
    const hitbox = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.8, 1.8), new THREE.MeshBasicMaterial({ visible: false }));
    hitbox.userData.pickType = 'slide';
    hitbox.userData.slideId = s.id;
    tabGroup.add(labelFace, hitbox);

    const effectGroup = new THREE.Group();
    if (s.id === 'slide-cold-window') {
      const windMat = new THREE.MeshBasicMaterial({ color: 0xbfe2ff, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
      for (let i = 0; i < 3; i++) {
        const arrow = new THREE.Mesh(new THREE.PlaneGeometry(12.0, 0.22), windMat);
        arrow.position.set(0, 9.2 + i * 3.4, -0.7);
        effectGroup.add(arrow);
      }
    } else if (s.id === 'slide-warm-moon') {
      const MS = new Sculptor();
      MS.puck(2.0, 0.24, { color: KP.butter, color2: KP.white, pat: PAT.SPRINKLE, patScale: 5, glow: 0.7, seg: 32 }, [0, 9.0, 0]);
      MS.torus(2.02, 0.08, { color: KP.gold, metal: 0.5, tseg: 36 }, [0, 9.0, 0], [Math.PI / 2, 0, 0]);
      effectGroup.add(MS.build(M(), { name: 'moon-platform' }));
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(1.9, 2.5, 9.0, 18, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xffdc80, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false })
      );
      beam.position.set(0, 13.5, -0.4);
      effectGroup.add(beam);
    } else if (s.id === 'slide-pine-screen') {
      const PS = new Sculptor();
      PS.tube([[-4.8, 5.4, -0.6], [-3.6, 6.8, -0.5], [-2.2, 8.0, -0.3]], 0.2, { color: KP.woodDark, rseg: 7 });
      PS.puck(2.35, 0.34, { color: KP.pineGreen, color2: 0x7fcf9a, pat: PAT.SPRINKLE, patScale: 4, seg: 28 }, [-1.2, 8.4, 0]);
      PS.sphere(1.1, { color: KP.pineBlue, color2: 0x8fbfe8, pat: PAT.SPRINKLE, patScale: 4, ws: 14, hs: 10, sway: 0.3 }, [-2.4, 8.9, -0.5], null, [1.3, 0.45, 0.9]);
      effectGroup.add(PS.build(M(), { name: 'pine-board' }));
    } else if (s.id === 'slide-dragon-updraft') {
      const updraftMat = new THREE.MeshBasicMaterial({ color: 0xff923b, transparent: true, opacity: 0.085, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
      for (let i = 0; i < 4; i++) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.72, 16.0, 12, 1, true), updraftMat);
        col.position.set(-6.6 + i * 4.4, 9.5, -0.6);
        effectGroup.add(col);
      }
    }

    slides.push({ ...s, tabGroup, hitbox, effectGroup, dragging: false });
  }
  return slides;
}
