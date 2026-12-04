import * as THREE from 'three';
import { FLOOR_LAYOUT, SONG_PALETTE } from '../config/songPalette.js';
import { KP, PAT, PROJ, Sculptor, kitMaterial, createKitMaterial } from '../art/ClayKit.js';
import * as D from '../art/Decor.js';
import { folkFigure, parasol } from '../art/Figures.js';
import { makeToonMat, createStoryNpcMesh } from './SongPropsBuilder.js';
import {
  createCalligraphyPlaqueTexture,
  createScreenPaintingTexture,
  createSteamPuffTexture,
} from './ProceduralTextures.js';

/**
 * 大宋樊楼 · 定格黏土微缩剖面（参考图：晴日市集 × 绘本墨线）
 *
 * 楼体（root）随四折戏屏一起折叠换序；街景 / 湖山 / 天空（act0Backdrop）在拉远揭幕时溶解退场。
 * 所有静态零件都并入少数几个 ClayKit 网格，碰撞尺寸与旧版逐一对齐。
 */
export function buildFanlouWorld(scene, stageParent = scene) {
  const root = new THREE.Group();
  const act0Backdrop = new THREE.Group();
  const { width, floor1Y, floor2Y, floor3Y, roofY, hatch12, hatch23 } = FLOOR_LAYOUT;
  const M = kitMaterial();
  const backdropMat = createKitMaterial({ name: 'kit-backdrop' });
  const B = new Sculptor(); // 楼体
  const W = width / 2;

  // =====================================================================
  // 台基与石阶
  // =====================================================================
  B.box(width + 3.0, 0.62, 7.8, { r: 0.08, color: KP.stone, color2: KP.stoneShadow, pat: PAT.BRICK, patScale: 2.4, aspect: 0.5, proj: PROJ.FRONT, rough: 0.92 }, [0, -0.65, 0.3]);
  B.box(width + 3.2, 0.12, 8.0, { r: 0.05, color: KP.creamLight, rough: 0.9 }, [0, -0.36, 0.3]);
  B.box(9.0, 0.3, 0.8, { r: 0.06, color: KP.stone, color2: KP.stoneShadow, pat: PAT.BRICK, patScale: 2.6, aspect: 0.5, proj: PROJ.FRONT }, [0, -0.8, 4.5]);
  for (const sx of [-1, 1]) {
    B.push([sx * 5.0, -0.36, 4.0]);
    B.puck(0.36, 0.5, { color: KP.stone, seg: 14 }, [0, 0.25, 0]);
    D.flowerPot(B, { s: 1.4, pot: KP.cobalt, flower: sx < 0 ? KP.coral : KP.butter, seed: 40 + sx });
    B.pop();
  }

  // =====================================================================
  // 楼板
  // =====================================================================
  const tile1 = { r: 0.05, color: 0xf0b47f, color2: 0xc98a58, pat: PAT.BRICK, patScale: 1.75, proj: PROJ.TOP, rough: 0.8 };
  B.box(width, 0.34, 4.9, tile1, [0, floor1Y - 0.17, 0]);
  const plank2 = { r: 0.05, color: 0xdb9e63, color2: 0x8c5434, pat: PAT.PLANK, patScale: 2.3, proj: PROJ.TOP, rough: 0.72 };
  const leftSpan2 = hatch12.xMin + W;
  B.box(leftSpan2, 0.36, 4.7, plank2, [-W + leftSpan2 / 2, floor2Y - 0.18, 0]);
  const rightSpan2 = W - hatch12.xMax;
  B.box(rightSpan2, 0.36, 4.7, plank2, [hatch12.xMax + rightSpan2 / 2, floor2Y - 0.18, 0]);
  const plank3 = { ...plank2, color: 0xcf8752, color2: 0x7a4426 };
  const leftSpan3 = hatch23.xMin + W;
  B.box(leftSpan3, 0.36, 4.7, plank3, [-W + leftSpan3 / 2, floor3Y - 0.18, 0]);
  const rightSpan3 = W - hatch23.xMax;
  B.box(rightSpan3, 0.36, 4.7, plank3, [hatch23.xMax + rightSpan3 / 2, floor3Y - 0.18, 0]);
  // 天井口的金边
  for (const [x0, x1, y] of [
    [hatch12.xMin, hatch12.xMax, floor2Y],
    [hatch23.xMin, hatch23.xMax, floor3Y],
  ]) {
    B.box(0.12, 0.38, 4.72, { r: 0.04, color: KP.gold, metal: 0.4, rough: 0.4 }, [x0 - 0.06, y - 0.18, 0]);
    B.box(0.12, 0.38, 4.72, { r: 0.04, color: KP.gold, metal: 0.4, rough: 0.4 }, [x1 + 0.06, y - 0.18, 0]);
  }

  // 彩绘额枋（每层楼板前沿 + 檐下）
  for (const fy of [floor2Y, floor3Y, roofY]) {
    B.box(width + 0.6, 0.46, 0.24, { r: 0.07, color: KP.cobalt, color2: KP.white, pat: PAT.CENTER_BAND, aspect: 0.1 }, [0, fy - 0.2, 2.5]);
    B.box(width + 0.6, 0.1, 0.28, { r: 0.04, color: KP.coral }, [0, fy - 0.47, 2.5]);
    for (let x = -W + 0.6; x <= W - 0.5; x += 1.15) {
      B.sphere(0.055, { color: KP.gold, metal: 0.5, rough: 0.3, ws: 8, hs: 6 }, [x, fy - 0.2, 2.63]);
    }
  }

  // =====================================================================
  // 后墙
  // =====================================================================
  const wallY = { color: 0xfad862, color2: 0xf3c94a, pat: PAT.SPRINKLE, patScale: 2.2, proj: PROJ.FRONT, rough: 0.95, r: 0.05 };
  B.box(width, 7.0, 0.35, wallY, [0, 3.5, -2.35]);
  B.box(width, 1.45, 0.06, { r: 0.02, color: KP.white, color2: KP.cobalt, pat: PAT.CHECKER, patScale: 2.6, proj: PROJ.FRONT, rough: 0.35 }, [0, 0.72, -2.15]);
  B.box(width, 0.12, 0.14, { r: 0.04, color: KP.coral }, [0, 1.48, -2.12]);
  B.box(width, 0.2, 0.18, { r: 0.05, color: KP.white }, [0, 6.88, -2.12]);

  const wall2 = { color: 0xbfe0f2, color2: 0xa9d2ea, pat: PAT.SPRINKLE, patScale: 2.2, proj: PROJ.FRONT, rough: 0.95, r: 0.05 };
  B.box(width, 7.0, 0.35, wall2, [0, 10.7, -2.35]);
  B.box(width, 1.25, 0.06, { r: 0.02, color: KP.coral, color2: KP.white, pat: PAT.DOTS_SMALL, patScale: 3.2, proj: PROJ.FRONT, rough: 0.7 }, [0, 7.82, -2.15]);
  B.box(width, 0.12, 0.14, { r: 0.04, color: KP.white }, [0, 8.48, -2.12]);
  B.box(width, 0.2, 0.18, { r: 0.05, color: KP.white }, [0, 14.08, -2.12]);

  const wall3L = { color: KP.creamLight, color2: 0xf3e2b8, pat: PAT.SPRINKLE, patScale: 2.2, proj: PROJ.FRONT, rough: 0.95, r: 0.05 };
  const wall3R = { color: 0xd4ecf7, color2: 0xbcdcee, pat: PAT.SPRINKLE, patScale: 2.2, proj: PROJ.FRONT, rough: 0.95, r: 0.05 };
  B.box(width * 0.56, 7.0, 0.35, wall3L, [-width * 0.22, 17.9, -2.35]);
  B.box(width * 0.44, 7.0, 0.35, wall3R, [width * 0.28, 17.9, -2.35]);
  B.box(width, 0.9, 0.06, { r: 0.02, color: KP.cobalt, color2: KP.white, pat: PAT.ZIGZAG, patScale: 2.6, proj: PROJ.FRONT, rough: 0.6 }, [0, 14.85, -2.15]);
  B.box(width, 0.12, 0.14, { r: 0.04, color: KP.gold, metal: 0.3 }, [0, 15.34, -2.12]);

  // =====================================================================
  // 柱 · 斗拱 · 栏杆
  // =====================================================================
  const pillarXs = [-11.5, -5.8, 0, 5.8, 11.5];
  for (const fy of [floor1Y, floor2Y, floor3Y]) {
    const h = 7.2 - 0.66;
    for (const px of pillarXs) {
      B.push([px, fy, -2.0]);
      D.column(B, h, { r: 0.2, color: KP.coral });
      B.pop();
      B.push([px, fy, 2.08]);
      D.column(B, h, { r: 0.13, color: KP.coral, base: KP.stone });
      B.pop();
      B.push([px, fy + h - 0.02, 2.2]);
      D.bracketSet(B, { w: 1.25, depth: 0.5 });
      B.pop();
    }
  }
  B.push([0, floor2Y, 2.2]);
  D.railing(B, -11.4, 5.4, { h: 0.62, spacing: 1.05 });
  B.pop();
  B.push([0, floor3Y, 2.2]);
  D.railing(B, -5.2, 11.4, { h: 0.62, spacing: 1.05 });
  B.pop();

  // =====================================================================
  // 屋顶（筒瓦曲面 + 起翘 + 鸱吻）与侧檐
  // =====================================================================
  B.push([0, roofY + 0.22, 3.05]);
  D.tiledRoof(B, { W: 12.9, Rh: 6.6, H: 2.95, D: 3.4, back: 2.9, lift: 0.8, seed: 13 });
  B.pop();
  for (const fy of [floor2Y, floor3Y]) {
    for (const dir of [-1, 1]) {
      B.push([dir * (W + 0.55), fy + 0.3, 0]);
      D.sideEave(B, { len: 4.9, out: 1.35, drop: 0.38, dir });
      B.pop();
    }
  }

  // 外檐灯笼（挂在额枋下）
  const facadeLanterns = [];
  for (const lx of [-11.8, -6.0, 6.0, 11.8]) {
    for (const fy of [floor2Y, floor3Y, roofY]) {
      B.push([lx, fy - 0.52, 2.62]);
      D.lantern(B, { shape: 'round', skin: Math.abs(lx) > 10 ? 'red' : 'chochin', s: 0.95, glow: 0.7, hook: 0.12 });
      B.pop();
    }
  }

  // =====================================================================
  // 一楼 · 后厨
  // =====================================================================
  // 陶器架
  for (const [sy, kind] of [
    [3.3, 'pots'],
    [4.4, 'plates'],
  ]) {
    B.box(4.4, 0.1, 0.5, { r: 0.03, color: KP.woodLight }, [-7.6, sy, -1.95]);
    for (const bx of [-9.5, -5.7]) B.box(0.08, 0.3, 0.4, { r: 0.02, color: KP.woodDark }, [bx, sy - 0.18, -2.0], [0, 0, 0.6]);
    if (kind === 'pots') {
      const cols = [KP.lilac, KP.coral, KP.mint, KP.butter, KP.cobalt, KP.pink, KP.teal];
      for (let i = 0; i < 7; i++) {
        B.push([-9.4 + i * 0.6, sy + 0.05, -1.92]);
        if (i % 2 === 0) D.vase(B, { h: 0.42 + (i % 3) * 0.08, r: 0.15, color: cols[i], color2: KP.white, shape: i % 4 === 0 ? 'jar' : 'meiping' });
        else D.bowl(B, { r: 0.2, color: cols[i], color2: KP.white });
        B.pop();
      }
    } else {
      const cols = [KP.cobalt, KP.coral, KP.pineGreen, KP.butter, KP.purple, KP.teal];
      for (let i = 0; i < 6; i++) {
        B.push([-9.3 + i * 0.68, sy + 0.32, -2.05], [Math.PI / 2 - 0.25, 0, 0]);
        D.plateDisc(B, { r: 0.3, color: KP.white, color2: cols[i] });
        B.pop();
      }
    }
  }
  B.push([-3.4, 4.5, -2.17]);
  D.shutterWindow(B, { w: 1.5, h: 1.7, seed: 5 });
  B.pop();
  B.push([10.0, 4.5, -2.17]);
  D.shutterWindow(B, { w: 1.3, h: 1.6, seed: 8, shutter: KP.pineGreen, shutterDeep: KP.greenDeep });
  B.pop();
  // 挂勺 + 蒜串
  B.box(1.6, 0.06, 0.06, { r: 0.02, color: KP.woodDark }, [-0.9, 3.05, -2.05]);
  for (let i = 0; i < 4; i++) {
    const x = -1.5 + i * 0.4;
    B.cyl(0.02, 0.02, 0.6, { color: KP.woodDeep, seg: 6 }, [x, 2.72, -2.0]);
    B.sphere(0.09, { color: i % 2 ? KP.copper : KP.woodLight, metal: i % 2 ? 0.6 : 0, ws: 10, hs: 8, thetaStart: Math.PI / 2, thetaLength: Math.PI / 2 }, [x, 2.42, -2.0], [Math.PI, 0, 0]);
  }
  for (let i = 0; i < 6; i++) B.sphere(0.07, { color: KP.white, ws: 8, hs: 6 }, [0.2 + (i % 2) * 0.05, 2.9 - i * 0.12, -2.05]);
  B.sphere(0.08, { color: KP.red, ws: 8, hs: 6 }, [0.45, 2.6, -2.05], null, [0.7, 1.6, 0.7]);
  // 案板与菜蔬
  B.box(3.0, 0.9, 0.72, { r: 0.06, color: KP.woodLight, color2: KP.woodDark, pat: PAT.PLANK, patScale: 3, proj: PROJ.FRONT }, [-0.3, 0.45, -1.75]);
  B.box(3.1, 0.08, 0.8, { r: 0.03, color: KP.creamLight }, [-0.3, 0.92, -1.75]);
  B.puck(0.3, 0.07, { color: KP.woodLight, seg: 18 }, [-0.9, 0.99, -1.7]);
  B.sphere(0.2, { color: KP.leaf, color2: 0x9fd88a, pat: PAT.BANDS_V, patScale: 4, ws: 12, hs: 10 }, [0.2, 1.12, -1.75], null, [1, 0.85, 1]);
  B.push([0.9, 0.96, -1.72]);
  D.basket(B, { w: 0.6, h: 0.18, d: 0.45 });
  B.push([0, 0.1, 0]);
  D.fruitPile(B, { kind: 'lemon', count: 7, seed: 3 });
  B.pop();
  B.pop();
  for (let i = 0; i < 3; i++) B.capsule(0.05, 0.22, { color: 0xf3f0e6, seg: 8 }, [-1.6 + i * 0.13, 1.0, -1.6], [0, 0, Math.PI / 2 - 0.2]);
  // 烟罩（隔烟门楣：碰撞 x∈[0.15,4.45], y∈[3.35,7.05]）
  B.box(4.2, 3.4, 2.2, { r: 0.14, color: KP.creamLight, color2: 0xf1dfb6, pat: PAT.SPRINKLE, patScale: 2.5, proj: PROJ.FRONT, rough: 0.9 }, [2.3, 5.35, -0.3]);
  B.box(4.4, 0.26, 2.4, { r: 0.08, color: KP.coral }, [2.3, 3.5, -0.3]);
  for (const sx of [-1, 1]) B.box(0.16, 3.0, 0.16, { r: 0.05, color: KP.coral }, [2.3 + sx * 2.02, 5.2, 0.82]);
  B.box(4.5, 0.18, 0.4, { r: 0.06, color: KP.cobalt, color2: KP.white, pat: PAT.CENTER_BAND, aspect: 0.12 }, [2.3, 6.95, 0.8]);
  B.push([2.3, 3.38, 0.9]);
  D.valance(B, 4.4, 0.42, { stripe: 0.32, c1: KP.cobalt, c2: KP.white });
  B.pop();
  B.puck(0.55, 0.08, { color: KP.white, color2: KP.coral, pat: PAT.CENTER_BAND, aspect: 0.22, seg: 24 }, [2.3, 5.5, 0.84], [Math.PI / 2, 0, 0]);
  B.torus(0.56, 0.05, { color: KP.coral, tseg: 24 }, [2.3, 5.5, 0.88]);
  for (const lx of [0.9, 3.7]) {
    B.push([lx, 3.24, 0.6]);
    D.lantern(B, { shape: 'cyl', skin: 'blueStripe', s: 0.7, glow: 0.6 });
    B.pop();
  }
  // 大水缸与柴堆
  for (const [jx, jz, sc, col] of [
    [-10.75, -1.6, 1.0, KP.cobalt],
    [-9.85, -1.75, 0.85, KP.teal],
    [10.4, -1.6, 1.0, KP.cobalt],
  ]) {
    B.push([jx, 0, jz]);
    D.vase(B, { h: 0.95 * sc, r: 0.45 * sc, color: col, color2: KP.white, shape: 'jar', patScale: 2 });
    B.puck(0.28 * sc, 0.08, { color: KP.woodLight, seg: 14 }, [0, 0.98 * sc, 0]);
    B.pop();
  }
  for (let i = 0; i < 9; i++) {
    const row = Math.floor(i / 4);
    B.cyl(0.11, 0.11, 0.9, { color: KP.woodLight, color2: KP.woodDark, pat: PAT.BANDS_V, patScale: 1, seg: 8 }, [-11.35 + (i % 4) * 0.23 + row * 0.11, 0.12 + row * 0.2, -0.9], [Math.PI / 2, 0, 0]);
  }
  // 门前果篮
  for (const [fx, kind] of [
    [-4.6, 'orange'],
    [9.6, 'peach'],
  ]) {
    B.push([fx, 0, 1.9]);
    D.basket(B, { w: 0.7, h: 0.24, d: 0.5 });
    B.push([0, 0.15, 0]);
    D.fruitPile(B, { kind, count: 9, seed: Math.round(fx * 10) });
    B.pop();
    B.pop();
  }
  // 吊篮井架（x 6~8）
  for (const px of [5.95, 8.05]) B.box(0.16, 7.0, 0.16, { r: 0.04, color: KP.woodDark }, [px, 3.5, -1.35]);
  B.box(2.4, 0.18, 0.2, { r: 0.05, color: KP.coral }, [7.0, 6.85, -1.35]);
  B.torus(0.32, 0.07, { color: KP.woodLight, tseg: 18 }, [7.0, 6.45, -1.2]);
  B.sphere(0.08, { color: KP.gold, metal: 0.5, ws: 8, hs: 6 }, [7.0, 6.45, -1.12]);
  // 一楼灯笼串（靠后，不挡视线）
  D.lanternString(B, [-11.2, 6.55, -1.45], [11.2, 6.55, -1.45], { sag: 0.55, count: 11, skins: ['chochin', 'red', 'blueStripe'], shapes: ['round', 'round', 'cyl'], s: 0.62 });

  // =====================================================================
  // 二楼 · 瓦舍百戏厅
  // =====================================================================
  B.box(7.4, 0.14, 2.8, { r: 0.05, color: KP.coral, color2: KP.butter, pat: PAT.DOTS_SMALL, patScale: 2.4, proj: PROJ.TOP }, [-0.5, floor2Y + 0.07, -0.6]);
  B.box(7.5, 0.06, 2.9, { r: 0.02, color: KP.gold, metal: 0.3 }, [-0.5, floor2Y + 0.15, -0.6]);
  // 山水屏
  B.box(6.2, 3.95, 0.14, { r: 0.06, color: KP.coral }, [-0.6, floor2Y + 2.35, -2.12]);
  for (const [cx, cy] of [
    [-3.6, floor2Y + 4.25],
    [2.4, floor2Y + 4.25],
    [-3.6, floor2Y + 0.45],
    [2.4, floor2Y + 0.45],
  ]) B.box(0.3, 0.3, 0.18, { r: 0.05, color: KP.gold, metal: 0.4 }, [cx, cy, -2.08]);
  for (const sx of [-1, 1]) B.box(0.14, 1.1, 0.6, { r: 0.04, color: KP.woodDark }, [-0.6 + sx * 2.7, floor2Y + 0.55, -1.9]);
  // 茶桌
  for (const tx of [-8.4, -4.6, 4.6]) {
    B.push([tx, floor2Y, -1.35]);
    B.puck(0.62, 0.08, { color: KP.woodLight, seg: 24 }, [0, 0.72, 0]);
    B.cyl(0.08, 0.12, 0.7, { color: KP.woodDark, seg: 10 }, [0, 0.36, 0]);
    B.puck(0.32, 0.05, { color: KP.woodDark, seg: 16 }, [0, 0.03, 0]);
    B.push([0, 0.76, 0]);
    D.teapot(B, { s: 1.1 });
    B.pop();
    for (const cx of [-0.32, 0.34]) {
      B.push([cx, 0.76, 0.22]);
      D.bowl(B, { r: 0.1, color: KP.white, color2: KP.cobalt, patScale: 1 });
      B.pop();
    }
    for (const sx of [-1, 1]) B.puck(0.22, 0.42, { color: KP.coral, color2: KP.butter, pat: PAT.BANDS_V, patScale: 2, seg: 14 }, [sx * 0.95, 0.21, -0.1]);
    B.pop();
  }
  // 茶客
  for (const [fx, idx, arms] of [
    [-9.2, 1, 'front'],
    [-3.7, 3, 'wave'],
    [5.5, 8, 'front'],
  ]) {
    B.push([fx, floor2Y, -1.75], [0, 0.25, 0], 0.92);
    folkFigure(B, idx, { arms });
    B.pop();
  }
  // 花格矮栏（x=0.7）
  B.box(0.36, 1.65, 3.4, { r: 0.05, color: KP.cream, color2: KP.coral, pat: PAT.GRID, patScale: 3, aspect: 2, rough: 0.8 }, [0.7, floor2Y + 0.82, 0]);
  B.box(0.46, 0.18, 3.5, { r: 0.06, color: KP.coral }, [0.7, floor2Y + 1.68, 0]);
  for (const z of [-1.65, 1.65]) {
    B.box(0.14, 1.9, 0.14, { r: 0.04, color: KP.coral }, [0.7, floor2Y + 0.95, z]);
    B.sphere(0.09, { color: KP.gold, metal: 0.45, ws: 8, hs: 6 }, [0.7, floor2Y + 1.95, z]);
  }
  // 天幔彩幡（碰撞 x∈[-4.65,-0.35], y∈[10.55,14.35]）
  B.box(4.2, 3.35, 2.4, { r: 0.18, color: KP.white, color2: KP.coral, pat: PAT.STRIPE_U, patScale: 3, aspect: 2.0, rough: 0.85 }, [-2.5, floor2Y + 5.25, -0.2]);
  B.box(4.4, 0.24, 2.6, { r: 0.08, color: KP.gold, metal: 0.35 }, [-2.5, floor2Y + 3.52, -0.2]);
  B.push([-2.5, floor2Y + 3.4, 1.1]);
  D.valance(B, 4.4, 0.5, { stripe: 0.36, c1: KP.coral, c2: KP.butter });
  B.pop();
  for (const tx of [-4.4, -0.6]) {
    B.cyl(0.015, 0.015, 0.5, { color: KP.gold, seg: 4 }, [tx, floor2Y + 3.05, 1.1]);
    B.cone(0.08, 0.32, { color: KP.coral, seg: 8, sway: 0.4 }, [tx, floor2Y + 2.7, 1.1], [Math.PI, 0, 0]);
  }
  // 窗
  B.push([-9.6, floor2Y + 3.4, -2.17]);
  D.shutterWindow(B, { w: 1.4, h: 1.8, seed: 12, shutter: KP.coral, shutterDeep: KP.coralDeep });
  B.pop();
  B.push([9.6, floor2Y + 3.4, -2.17]);
  D.shutterWindow(B, { w: 1.4, h: 1.8, seed: 14 });
  B.pop();
  B.push([5.6, floor2Y + 3.6, -2.17]);
  D.latticeWindow(B, { w: 1.5, h: 1.5, round: true, frame: KP.cobalt, cells: 5 });
  B.pop();
  D.bunting(B, [-11.2, floor2Y + 6.5, -1.2], [11.2, floor2Y + 6.5, -1.2], { sag: 0.7, count: 30, size: 0.3, seed: 2 });
  D.lanternString(B, [-11.2, floor2Y + 6.85, -1.7], [11.2, floor2Y + 6.85, -1.7], { sag: 0.4, count: 9, skins: ['gourd', 'chochin', 'greenStripe'], shapes: ['gourd', 'round', 'cyl'], s: 0.6 });

  // =====================================================================
  // 三楼 · 雅阁
  // =====================================================================
  // 月洞门墙（在戏剧平面之后，门洞正对镜头）
  {
    const mg = new THREE.Shape();
    mg.moveTo(0.6, floor3Y);
    mg.lineTo(3.8, floor3Y);
    mg.lineTo(3.8, roofY - 0.5);
    mg.lineTo(0.6, roofY - 0.5);
    mg.closePath();
    const hole = new THREE.Path();
    hole.absarc(2.2, 18.0, 1.3, 0, Math.PI * 2, false);
    mg.holes.push(hole);
    B.extrude(mg, 0.25, { color: KP.white, color2: 0xeedfc0, pat: PAT.SPRINKLE, patScale: 3, curveSeg: 40, bevel: 0.03 }, [0, 0, -1.35]);
    B.torus(1.32, 0.1, { color: KP.coral, tseg: 40 }, [2.2, 18.0, -1.2]);
    B.torus(1.45, 0.05, { color: KP.gold, metal: 0.4, tseg: 40 }, [2.2, 18.0, -1.18]);
  }
  B.box(0.38, 2.05, 3.6, { r: 0.06, color: KP.cobalt, color2: KP.white, pat: PAT.GRID, patScale: 3, aspect: 1.7 }, [2.2, floor3Y + 5.98, 0]);
  B.box(0.46, 0.16, 3.7, { r: 0.05, color: KP.gold, metal: 0.4 }, [2.2, floor3Y + 4.98, 0]);
  // 左侧滑板（x -11.5..-8.35）
  {
    const chute = new THREE.Shape();
    chute.moveTo(-11.5, floor3Y);
    chute.lineTo(-8.35, floor3Y);
    chute.lineTo(-11.5, floor3Y + 1.85);
    chute.closePath();
    B.extrude(chute, 3.8, { color: KP.woodLight, color2: KP.woodDark, pat: PAT.PLANK, patScale: 2.5, proj: PROJ.FRONT, bevel: 0.03 }, [0, 0, 0]);
    const ang = Math.atan2(1.85, 3.15);
    for (const z of [-1.85, 1.85]) {
      B.box(3.7, 0.12, 0.12, { r: 0.04, color: KP.coral }, [-9.95, floor3Y + 1.12, z], [0, 0, -ang]);
    }
  }
  // 书架 + 挂轴
  B.box(1.9, 2.8, 0.5, { r: 0.05, color: KP.woodDark }, [-10.3, floor3Y + 4.1, -1.95]);
  for (let s = 0; s < 3; s++) {
    B.box(1.75, 0.07, 0.45, { r: 0.02, color: KP.woodLight }, [-10.3, floor3Y + 3.0 + s * 0.9, -1.85]);
    for (let b = 0; b < 6; b++) {
      const bc = [KP.cobalt, KP.coral, KP.butter, KP.pineGreen, KP.cream, KP.purple][(b + s) % 6];
      B.box(0.18, 0.58 + (b % 3) * 0.06, 0.32, { r: 0.02, color: bc }, [-11.0 + b * 0.27, floor3Y + 3.33 + s * 0.9, -1.82], [0, 0, b === 5 ? 0.25 : 0]);
    }
  }
  for (const [sx, kind] of [
    [-6.8, 'plum'],
    [-3.6, 'callig'],
    [-0.6, 'mountain'],
  ]) {
    B.box(1.25, 2.4, 0.04, { r: 0.01, color: KP.paper }, [sx, floor3Y + 4.5, -2.13]);
    B.box(1.45, 0.08, 0.08, { r: 0.03, color: KP.woodDeep }, [sx, floor3Y + 5.73, -2.1]);
    B.cyl(0.05, 0.05, 1.5, { color: KP.woodDeep, seg: 8 }, [sx, floor3Y + 3.27, -2.1], [0, 0, Math.PI / 2]);
    if (kind === 'plum') {
      B.tube([[sx - 0.4, floor3Y + 3.7, -2.1], [sx - 0.1, floor3Y + 4.4, -2.1], [sx + 0.3, floor3Y + 4.8, -2.1], [sx + 0.2, floor3Y + 5.4, -2.1]], 0.025, { color: KP.ink, rseg: 4 });
      for (let i = 0; i < 9; i++) B.sphere(0.06, { color: i % 3 ? KP.rose : KP.pink, ws: 8, hs: 6 }, [sx - 0.3 + (i * 0.17) % 0.7, floor3Y + 3.9 + ((i * 0.37) % 1.4), -2.08]);
    } else if (kind === 'callig') {
      for (let i = 0; i < 4; i++) {
        B.box(0.36, 0.06, 0.02, { r: 0.01, color: KP.ink }, [sx, floor3Y + 5.2 - i * 0.42, -2.1], [0, 0, (i % 2 ? 0.2 : -0.15)]);
        B.box(0.06, 0.28, 0.02, { r: 0.01, color: KP.ink }, [sx + 0.05, floor3Y + 5.12 - i * 0.42, -2.1], [0, 0, 0.3]);
      }
      B.box(0.16, 0.16, 0.02, { r: 0.01, color: KP.coral }, [sx + 0.4, floor3Y + 3.62, -2.1]);
    } else {
      B.cone(0.45, 0.8, { color: KP.cobalt, seg: 4 }, [sx - 0.15, floor3Y + 4.2, -2.1], [Math.PI / 2, 0, 0], [1, 1, 0.05]);
      B.cone(0.35, 0.6, { color: KP.teal, seg: 4 }, [sx + 0.25, floor3Y + 4.1, -2.09], [Math.PI / 2, 0, 0], [1, 1, 0.05]);
      B.sphere(0.12, { color: KP.coral, ws: 10, hs: 8 }, [sx + 0.3, floor3Y + 4.9, -2.1], null, [1, 1, 0.2]);
    }
  }
  // 雅座
  B.push([-4.4, floor3Y, -1.45]);
  B.box(1.6, 0.08, 0.9, { r: 0.03, color: KP.coralDeep }, [0, 0.72, 0]);
  for (const lx of [-0.7, 0.7]) B.box(0.1, 0.7, 0.8, { r: 0.03, color: KP.woodDeep }, [lx, 0.36, 0]);
  for (const dx of [-0.4, 0.0, 0.42]) {
    B.push([dx, 0.76, 0.05]);
    D.plateDisc(B, { r: 0.2, color: KP.white, color2: [KP.cobalt, KP.coral, KP.teal][Math.round(dx * 5 + 2) % 3] });
    B.pop();
  }
  B.pop();
  B.push([0.05, floor3Y, -1.7]);
  B.box(0.7, 0.6, 0.6, { r: 0.05, color: KP.woodDeep }, [0, 0.3, 0]);
  B.push([0, 0.6, 0]);
  D.bonsai(B, { s: 1.4, pot: KP.cobalt, seed: 19 });
  B.pop();
  B.pop();
  D.lanternString(B, [-11.2, floor3Y + 6.75, -1.6], [11.2, floor3Y + 6.75, -1.6], { sag: 0.45, count: 10, skins: ['red', 'chochin', 'orange'], shapes: ['round', 'long', 'round'], s: 0.6 });

  // 三楼寒窗（可被"寒月窗"拉洋片抽走 —— 单独一组以便显隐）
  const coldWindowGroup = new THREE.Group();
  {
    const CW = new Sculptor();
    CW.push([8.8, 17.6, -2.12]);
    D.latticeWindow(CW, { w: 3.6, h: 2.9, frame: KP.cobaltDeep, paper: 0xbfe2f7, cells: 6, glow: 0.35 });
    CW.pop();
    for (let i = 0; i < 26; i++) {
      const fx = 7.2 + ((i * 0.613) % 3.2);
      const fy = 16.4 + ((i * 0.377) % 2.5);
      CW.sphere(0.035 + (i % 3) * 0.012, { color: KP.white, glow: 0.4, ws: 6, hs: 4 }, [fx, fy, -2.0]);
    }
    for (const sx of [-1, 1]) {
      CW.box(0.9, 3.0, 0.06, { r: 0.02, color: KP.cobalt, color2: KP.cobaltDeep, pat: PAT.BANDS_V, patScale: 24 }, [8.8 + sx * 2.35, 17.6, -2.0], [0, sx * -0.35, 0]);
    }
    CW.box(4.2, 0.16, 0.3, { r: 0.05, color: KP.white }, [8.8, 16.0, -2.0]);
    CW.buildInto(coldWindowGroup, M, { name: 'cold-window' });
  }
  const coldRibbons = [];
  for (let i = 0; i < 3; i++) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(10.5, 16.9 + i * 0.68, -0.4),
      new THREE.Vector3(6.2, 17.2 + i * 0.68, 0.15),
      new THREE.Vector3(2.2, 17.3 + i * 0.62, 0.25),
      new THREE.Vector3(-0.2, 17.0 + i * 0.62, 0.35),
    ]);
    const rib = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 24, 0.05, 6, false),
      new THREE.MeshBasicMaterial({ color: 0xd8f0ff, transparent: true, opacity: 0.3, depthWrite: false })
    );
    rib.userData.baseY = 16.9 + i * 0.68;
    rib.userData.phase = i * 1.4;
    coldWindowGroup.add(rib);
    coldRibbons.push(rib);
  }
  root.add(coldWindowGroup);

  // 每层保温小炭炉
  for (const cp of FLOOR_LAYOUT.checkpoints) {
    B.push([cp.x, cp.y - 1.5, -1.3]);
    B.lathe([[0, 0], [0.34, 0], [0.4, 0.08], [0.42, 0.3], [0.36, 0.36], [0, 0.34]], { color: KP.terracotta, color2: KP.cream, pat: PAT.BANDS_V, patScale: 2, seg: 18 });
    for (let k = 0; k < 5; k++) B.sphere(0.1, { color: 0xff7a2a, glow: 1.4, ws: 8, hs: 6 }, [Math.cos(k * 1.3) * 0.16, 0.38, Math.sin(k * 1.3) * 0.12]);
    B.pop();
  }

  // 楼体合并
  const buildingMesh = B.build(M, { name: 'fanlou-building' });
  root.add(buildingMesh);

  // ---------------------------------------------------------------------
  // 需要单独动 / 单独显隐的部件
  // ---------------------------------------------------------------------
  const hatchBoard = (w) => {
    const S = new Sculptor();
    S.box(w, 0.22, 3.2, { r: 0.05, color: KP.woodLight, color2: KP.woodDark, pat: PAT.PLANK, patScale: 2.4, proj: PROJ.TOP });
    for (const z of [-1.1, 0, 1.1]) S.box(w * 0.96, 0.05, 0.12, { r: 0.02, color: KP.cobalt }, [0, 0.12, z]);
    return S.build(M, { name: 'hatch-board' });
  };
  const goldTetherMat12 = makeToonMat(SONG_PALETTE.gold, { emissive: SONG_PALETTE.amberGlow, emissiveIntensity: 0.45, metalness: 0.4 });
  const goldTetherMat23 = makeToonMat(SONG_PALETTE.gold, { emissive: SONG_PALETTE.amberGlow, emissiveIntensity: 0.45, metalness: 0.4 });
  const mkShutter = (w, x, y, mat) => {
    const m = hatchBoard(w);
    m.position.set(x, y, 0);
    const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.06, 3.26), mat);
    band.position.y = 0.13;
    m.add(band);
    root.add(m);
    return m;
  };
  const shutter12L = mkShutter(1.42, 6.3, floor2Y - 0.16, goldTetherMat12);
  const shutter12R = mkShutter(1.42, 7.7, floor2Y - 0.16, goldTetherMat12);
  const shutter23L = mkShutter(1.52, -7.65, floor3Y - 0.16, goldTetherMat23);
  const shutter23R = mkShutter(1.52, -6.15, floor3Y - 0.16, goldTetherMat23);
  const rope12 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 7.4, 8), goldTetherMat12);
  rope12.position.set(7.0, 4.9, -1.05);
  root.add(rope12);
  const rope23 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 7.4, 8), goldTetherMat23);
  rope23.position.set(-6.9, 12.1, -1.05);
  root.add(rope23);

  // 月洞门下段（剧场开门时撤掉）
  const moonGateLower = new Sculptor();
  moonGateLower.box(0.38, 2.25, 3.6, { r: 0.06, color: KP.cobalt, color2: KP.white, pat: PAT.GRID, patScale: 3, aspect: 1.7 }, [2.2, floor3Y + 1.12, 0]);
  moonGateLower.box(0.46, 0.16, 3.7, { r: 0.05, color: KP.gold, metal: 0.4 }, [2.2, floor3Y + 2.25, 0]);
  moonGateLower.sphere(0.12, { color: KP.coral, ws: 10, hs: 8 }, [2.2, floor3Y + 2.42, 1.7]);
  const moonGateLowerMesh = moonGateLower.build(M, { name: 'moon-gate-lower' });
  root.add(moonGateLowerMesh);

  // 二楼山水屏画心
  {
    const painting = new THREE.Mesh(
      new THREE.PlaneGeometry(5.8, 3.6),
      new THREE.MeshStandardMaterial({ map: createScreenPaintingTexture(), roughness: 0.85 })
    );
    painting.position.set(-0.6, floor2Y + 2.35, -2.04);
    painting.receiveShadow = true;
    painting.userData.inkKeep = true;
    root.add(painting);
  }

  // 匾额"樊樓"（压在前坡瓦上）
  const signTex = createCalligraphyPlaqueTexture('樊  樓', false);
  {
    const SG = new Sculptor();
    SG.box(4.3, 1.62, 0.22, { r: 0.08, color: KP.coral }, [0, 0, -0.02]);
    SG.box(4.5, 0.12, 0.3, { r: 0.05, color: KP.gold, metal: 0.4 }, [0, 0.86, 0]);
    SG.box(4.5, 0.12, 0.3, { r: 0.05, color: KP.gold, metal: 0.4 }, [0, -0.86, 0]);
    for (const sx of [-1, 1]) SG.sphere(0.12, { color: KP.gold, metal: 0.45, ws: 10, hs: 8 }, [sx * 2.25, 0, 0.1]);
    const signFrame = SG.build(M, { name: 'sign-frame' });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.3), new THREE.MeshBasicMaterial({ map: signTex }));
    face.position.z = 0.1;
    face.userData.inkKeep = true;
    signFrame.add(face);
    signFrame.position.set(0, roofY + 1.0, 3.05);
    signFrame.rotation.x = -0.32;
    root.add(signFrame);
  }
  // 酒旗 / 茶旗
  for (const [text, sx] of [
    ['酒', -1],
    ['茶', 1],
  ]) {
    const pole = new Sculptor();
    pole.cyl(0.04, 0.04, 1.6, { color: KP.woodDark, seg: 8 }, [sx * 0.6, 0, 0], [0, 0, Math.PI / 2]);
    pole.sphere(0.07, { color: KP.gold, metal: 0.4, ws: 8, hs: 6 }, [sx * 1.4, 0, 0]);
    const pm = pole.build(M, { name: 'flag-pole' });
    pm.position.set(sx * (W + 0.2), floor2Y - 0.4, 1.4);
    root.add(pm);
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 2.3, 1, 6),
      new THREE.MeshStandardMaterial({ map: createCalligraphyPlaqueTexture(text, true), side: THREE.DoubleSide, roughness: 0.9 })
    );
    flag.position.set(sx * (W + 1.15), floor2Y - 1.6, 1.4);
    flag.castShadow = true;
    flag.userData.inkKeep = true;
    root.add(flag);
  }

  // 剧情人物
  const cook = createStoryNpcMesh('cook');
  cook.position.set(-10.1, floor1Y, -0.8);
  cook.rotation.y = 0.55;
  root.add(cook);

  const scholar = createStoryNpcMesh('scholar');
  scholar.position.set(FLOOR_LAYOUT.goal.x, floor3Y, -0.7);
  root.add(scholar);

  // 导引香雾流光粒子
  const guideCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-7.6, 2.2, 0.6),
    new THREE.Vector3(-1.5, 2.3, 0.6),
    new THREE.Vector3(7.0, 2.5, 0.6),
    new THREE.Vector3(7.0, 8.8, 0.6),
    new THREE.Vector3(1.0, 9.4, 0.6),
    new THREE.Vector3(-6.8, 9.5, 0.6),
    new THREE.Vector3(-6.8, 16.0, 0.6),
    new THREE.Vector3(1.2, 16.8, 0.6),
    new THREE.Vector3(FLOOR_LAYOUT.goal.x - 0.2, FLOOR_LAYOUT.goal.y + 0.5, 0.4),
  ]);
  const guideDots = [];
  const guideDotMat = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.3, depthWrite: false });
  const guideGeo = new THREE.SphereGeometry(0.09, 8, 8);
  for (let i = 0; i < 32; i++) {
    const dot = new THREE.Mesh(guideGeo, guideDotMat.clone());
    dot.userData.u = i / 32;
    root.add(dot);
    guideDots.push(dot);
  }

  // 剧场模式的左右破框金光门
  const theaterGates = new THREE.Group();
  theaterGates.visible = false;
  const gateMat = new THREE.MeshBasicMaterial({
    color: 0xffc95a,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  for (const sideX of [-11.9, 11.9]) {
    for (const fy of [2.6, 9.8, 17.0]) {
      const arch = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.8, 2.6), gateMat);
      arch.position.set(sideX, fy, 0.2);
      theaterGates.add(arch);
    }
  }
  root.add(theaterGates);

  // =====================================================================
  // Act 0 幕景：街市 / 湖 / 山 / 天（拉远揭幕时溶解）
  // =====================================================================
  const skyMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uAlpha: { value: 1 } },
    transparent: true,
    depthWrite: false,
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
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      void main() {
        // 参考图的晴空：顶部饱和钴蓝 -> 地平线奶白
        vec3 topCol = vec3(0.16, 0.48, 0.86);
        vec3 midCol = vec3(0.38, 0.68, 0.93);
        vec3 horCol = vec3(0.86, 0.93, 0.94);
        vec3 col = mix(horCol, midCol, smoothstep(0.30, 0.52, vUv.y));
        col = mix(col, topCol, smoothstep(0.52, 0.95, vUv.y));
        // 长条平云（第 4 张参考的横向云带）
        vec2 cuv = vUv * vec2(2.6, 9.0);
        cuv.x += uTime * 0.004;
        float n = noise(cuv) * 0.6 + noise(cuv * 2.2 + 4.1) * 0.4;
        float band = smoothstep(0.5, 0.62, vUv.y) * smoothstep(0.92, 0.7, vUv.y);
        float cloud = smoothstep(0.58, 0.7, n) * band;
        col = mix(col, vec3(0.99, 0.985, 0.96), cloud * 0.85);
        float glow = smoothstep(0.7, 0.0, distance(vUv, vec2(0.78, 0.8)));
        col += vec3(1.0, 0.88, 0.62) * glow * 0.12;
        gl_FragColor = vec4(col, uAlpha);
      }
    `,
  });
  const skyPlane = new THREE.Mesh(new THREE.PlaneGeometry(760, 300), skyMat);
  skyPlane.position.set(0, 60, -150);
  act0Backdrop.add(skyPlane);

  const waterMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uAlpha: { value: 1 } },
    transparent: true,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vW;
      void main() {
        vUv = uv;
        vW = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uAlpha;
      varying vec2 vUv;
      varying vec3 vW;
      void main() {
        vec3 deep = vec3(0.10, 0.50, 0.56);
        vec3 mid = vec3(0.28, 0.70, 0.72);
        vec3 foam = vec3(0.95, 0.99, 0.97);
        float far = smoothstep(-20.0, -110.0, vW.z);
        vec3 col = mix(mid, deep, far * 0.6);
        col = mix(col, vec3(0.62, 0.84, 0.90), smoothstep(-70.0, -120.0, vW.z));
        float w1 = sin(vW.x * 0.9 + uTime * 1.1 + vW.z * 0.4);
        float w2 = sin(vW.x * 2.3 - uTime * 1.7 + vW.z * 1.3);
        float stroke = smoothstep(0.9, 0.99, w1 * 0.65 + w2 * 0.35) * (1.0 - far * 0.7);
        col = mix(col, foam, stroke * 0.55);
        gl_FragColor = vec4(col, uAlpha);
      }
    `,
  });
  const waterPlane = new THREE.Mesh(new THREE.PlaneGeometry(420, 140), waterMat);
  waterPlane.rotation.x = -Math.PI / 2;
  waterPlane.position.set(0, -1.35, -76);
  act0Backdrop.add(waterPlane);

  const BK = new Sculptor();
  // 卵石广场（前庭 + 两侧街）
  BK.box(170, 0.4, 32, { r: 0.1, color: KP.stoneWarm, color2: 0xd6a066, pat: PAT.COBBLE, patScale: 1.15, proj: PROJ.TOP, rough: 0.85 }, [0, -1.15, 10]);
  // 湖岸石堤 + 栏杆 + 灯柱
  BK.box(170, 0.5, 0.9, { r: 0.1, color: KP.stone, color2: KP.stoneShadow, pat: PAT.BRICK, patScale: 2, aspect: 0.5, proj: PROJ.FRONT }, [0, -1.1, -6.2]);
  for (let x = -80; x <= 80; x += 2.4) {
    if (Math.abs(x) < 14) continue;
    BK.box(0.16, 0.7, 0.16, { r: 0.05, color: KP.white }, [x, -0.6, -6.1]);
  }
  for (const x of [-24, -40, 22, 38]) {
    BK.push([x, -0.95, -5.6]);
    D.lampPost(BK, { h: 3.0 });
    BK.pop();
  }
  // 对岸小镇
  for (let i = 0; i < 26; i++) {
    const x = -95 + i * 7.4 + ((i * 3.7) % 2.5);
    const h = 2.4 + ((i * 1.7) % 2.2);
    const wcol = [KP.white, KP.wallYellow, KP.creamLight, 0xf7c6a8, 0xcfe6f5][i % 5];
    BK.box(3.6, h, 2.4, { r: 0.1, color: wcol }, [x, -1.2 + h / 2, -58]);
    BK.box(4.0, 0.5, 2.8, { r: 0.12, color: KP.coral }, [x, -1.2 + h + 0.2, -58], [0, 0, 0]);
    for (let k = 0; k < 2; k++) BK.box(0.5, 0.6, 0.06, { r: 0.02, color: KP.cobalt }, [x - 0.8 + k * 1.6, -1.2 + h * 0.6, -56.78]);
  }
  // 青绿圆丘 + 棒棒糖树
  for (const [hx, hz, hr, hh, col] of [
    [-70, -78, 34, 22, 0x6cc2a6],
    [-25, -84, 30, 17, 0x8fd3a8],
    [22, -80, 36, 24, 0x5fb79f],
    [70, -76, 30, 19, 0x8fd3a8],
    [-5, -96, 42, 30, 0x4fa59a],
  ]) {
    BK.sphere(hr, { color: col, color2: new THREE.Color(col).multiplyScalar(0.9).getHex(), pat: PAT.SPRINKLE, patScale: 5, ws: 32, hs: 12, thetaLength: Math.PI / 2, rough: 1 }, [hx, -1.3, hz], null, [1, hh / hr, 0.55]);
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 0.9 + 0.12;
      const tx = hx + Math.cos(a) * hr * 0.75;
      const ty = -1.3 + Math.sin(a) * hh * 0.7;
      BK.push([tx, ty, hz + hr * 0.4], null, 1.6);
      D.roundTree(BK, { h: 0.9, r: 0.55, color: [KP.leaf, KP.pineBlue, KP.pineGreen, KP.pink][k % 4] });
      BK.pop();
    }
  }
  // 雪顶远山
  BK.cone(55, 62, { color: 0x6aa3d6, seg: 36, rough: 1 }, [32, 28, -138]);
  BK.cone(20, 17, { color: KP.white, seg: 36, rough: 1 }, [32, 51.8, -137.2]);
  BK.cone(38, 36, { color: 0x86b8e0, seg: 30, rough: 1 }, [-55, 15, -132]);
  BK.cone(13, 10, { color: KP.white, seg: 30, rough: 1 }, [-55, 28.2, -131.4]);
  // 立体云团
  for (const [cx, cy, cz, s] of [
    [-40, 34, -105, 6],
    [8, 42, -118, 7.5],
    [55, 30, -100, 5],
    [-75, 22, -90, 4.5],
    [30, 22, -80, 3.6],
  ]) {
    for (let k = 0; k < 6; k++) {
      BK.sphere(s * (0.7 + (k % 3) * 0.2), { color: KP.white, color2: 0xe7eef5, pat: PAT.SPRINKLE, patScale: 0.6, ws: 14, hs: 10, rough: 1, glow: 0.12 }, [cx + (k - 2.5) * s * 0.9, cy + (k % 2) * s * 0.4, cz + (k % 3) * 1.5], null, [1.2, 0.75, 0.8]);
    }
  }
  // 邻街小楼
  for (const [hx, opts] of [
    [-20.5, { w: 9, h: 9.5, d: 6, wall: KP.wallYellow, shutter: KP.cobalt, floors: 3, cols: 3, balcony: true, seed: 21, awningColors: [KP.coral, KP.white] }],
    [-32.5, { w: 8, h: 8, d: 6, wall: 0x8cc0ea, trim: KP.white, shutter: KP.white, floors: 2, cols: 3, seed: 22, awningColors: [KP.butter, KP.cobalt] }],
    [-44.0, { w: 8.5, h: 10.5, d: 6, wall: KP.creamLight, shutter: KP.pineGreen, floors: 3, cols: 3, balcony: true, seed: 23 }],
    [20.5, { w: 9, h: 8.8, d: 6, wall: KP.creamLight, shutter: KP.cobalt, floors: 2, cols: 3, balcony: true, seed: 24, awningColors: [KP.cobalt, KP.white] }],
    [32.5, { w: 8, h: 10, d: 6, wall: KP.wallYellow, shutter: KP.cobalt, floors: 3, cols: 2, seed: 25, awningColors: [KP.pineGreen, KP.white] }],
    [44.0, { w: 8.5, h: 8, d: 6, wall: 0xf7c6a8, shutter: KP.cobalt, floors: 2, cols: 3, seed: 26 }],
  ]) {
    BK.push([hx, -0.95, -0.5]);
    D.house(BK, opts);
    BK.pop();
  }
  // 市集摊位
  for (const [sx, sz, opts] of [
    [-16.2, 3.4, { w: 3.2, c1: KP.coral, c2: KP.white, goods: 'pottery', cloth: KP.cobalt, seed: 31 }],
    [-27.0, 4.2, { w: 3.4, c1: KP.butter, c2: KP.cobalt, goods: 'fruit', cloth: KP.coral, seed: 32 }],
    [16.4, 3.4, { w: 3.2, c1: KP.cobalt, c2: KP.butter, goods: 'fruit', cloth: KP.white, seed: 33 }],
    [27.4, 4.4, { w: 3.4, c1: KP.pineGreen, c2: KP.white, goods: 'flowers', cloth: KP.butter, seed: 34 }],
    [-38.0, 4.6, { w: 3.0, c1: KP.coral, c2: KP.butter, goods: 'lanterns', cloth: KP.white, seed: 35 }],
    [38.5, 4.6, { w: 3.0, c1: KP.purple, c2: KP.white, goods: 'pottery', cloth: KP.pink, seed: 36 }],
  ]) {
    BK.push([sx, -0.95, sz]);
    D.marketStall(BK, opts);
    BK.pop();
  }
  // 树
  for (const [tx, tz, kind, h, seed] of [
    [-14.2, -3.2, 'pine', 6.5, 41],
    [14.6, -3.6, 'pine', 7.2, 42],
    [-26.5, -6.0, 'blossom', 5.2, 43],
    [26.2, -6.5, 'blossom', 5.6, 44],
    [-17.5, -9.5, 'pine', 13, 45],
    [18.5, -10.5, 'pine', 14, 46],
    [-50.0, -4.5, 'pine', 8, 47],
    [50.5, -5.0, 'blossom', 5.2, 48],
    [-9.0, -9.0, 'blossom', 7, 49],
    [9.5, -9.5, 'pine', 9, 50],
  ]) {
    BK.push([tx, -0.95, tz]);
    if (kind === 'pine') D.cloudPine(BK, { h, seed, padScale: h / 6, colorA: seed % 2 ? KP.pineBlue : KP.pineGreen, colorB: seed % 2 ? KP.pineGreen : KP.pineBlue });
    else D.blossomTree(BK, { h, seed, spread: h * 0.38 });
    BK.pop();
  }
  // 行人
  const folkSpots = [
    [-15.0, 5.4, 0.4, 'down', true],
    [-13.6, 6.6, -0.3, 'front', false],
    [-18.2, 5.6, 0.8, 'wave', false],
    [-24.5, 6.0, 0.2, 'down', true],
    [14.2, 5.6, -0.5, 'down', true],
    [17.8, 6.4, 0.3, 'front', false],
    [24.5, 6.2, -0.2, 'hips', false],
    [-30.5, 7.5, 0.6, 'down', true],
    [31.5, 7.2, -0.4, 'down', true],
  ];
  folkSpots.forEach(([fx, fz, ry, arms, umb], i) => {
    BK.push([fx, -0.95, fz], [0, ry, 0], 1.25);
    const a = folkFigure(BK, i * 2 + 1, { arms });
    if (umb) {
      BK.push(a.hands.R);
      parasol(BK, { color: [KP.cobalt, KP.butter, KP.pineGreen, KP.coral][i % 4], color2: KP.white });
      BK.pop();
    }
    BK.pop();
  });
  // 彩旗 + 灯笼串：从屋角拉到街边旗杆
  for (const sx of [-1, 1]) {
    BK.push([sx * 23.5, -0.95, 7.5]);
    BK.cyl(0.08, 0.1, 11.5, { color: KP.coral, color2: KP.white, pat: PAT.STRIPE_V, patScale: 8, seg: 10 }, [0, 5.75, 0]);
    BK.sphere(0.2, { color: KP.gold, metal: 0.45, ws: 10, hs: 8 }, [0, 11.6, 0]);
    BK.pop();
    D.bunting(BK, [sx * 12.9, 22.2, 3.2], [sx * 23.5, 10.4, 7.5], { sag: 1.2, count: 22, size: 0.42, seed: sx > 0 ? 3 : 5 });
    D.lanternString(BK, [sx * 12.3, 15.0, 2.9], [sx * 23.5, 8.2, 7.5], { sag: 0.9, count: 9, skins: ['chochin', 'red', 'blueStripe'], shapes: ['round', 'round', 'cyl'], s: 0.75 });
    D.lanternString(BK, [sx * 14.0, 6.4, 1.0], [sx * 23.5, 6.0, 7.5], { sag: 0.6, count: 6, skins: ['gourd', 'chochin'], shapes: ['gourd', 'round'], s: 0.7 });
  }
  // 海鸥
  for (let i = 0; i < 7; i++) {
    const bx = -30 + i * 11 + (i % 2) * 4;
    const by = 30 + (i % 3) * 4;
    const bz = -40 - (i % 4) * 10;
    for (const sx of [-1, 1]) BK.box(1.1, 0.08, 0.2, { r: 0.03, color: KP.white }, [bx + sx * 0.5, by + 0.15, bz], [0, 0, sx * 0.35]);
  }
  const backdropMesh = BK.build(backdropMat, { name: 'act0-backdrop' });
  act0Backdrop.add(backdropMesh);

  // 天灯（参考图的热气球位：巨型纸灯）
  const skyLanterns = [];
  const skyLanternGeoSmall = (() => {
    const S = new Sculptor();
    D.lantern(S, { shape: 'round', skin: 'red', s: 1.0, glow: 1.0, hook: 0, tassel: false });
    return S.build(backdropMat).geometry;
  })();
  const balloonGeo = (() => {
    const S = new Sculptor();
    S.lathe(
      [
        [0.0, 0.0],
        [0.6, 0.05],
        [1.2, 0.5],
        [1.55, 1.4],
        [1.5, 2.3],
        [1.1, 3.0],
        [0.4, 3.35],
        [0.0, 3.4],
      ],
      { color: KP.white, color2: KP.coral, pat: PAT.STRIPE_U, patScale: 8, glow: 0.25, seg: 24 }
    );
    S.cyl(0.35, 0.3, 0.4, { color: KP.honey, color2: KP.woodDark, pat: PAT.WEAVE, patScale: 6, seg: 12 }, [0, -0.9, 0]);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      S.cyl(0.015, 0.015, 0.95, { color: KP.woodDark, seg: 4 }, [Math.cos(a) * 0.4, -0.45, Math.sin(a) * 0.4]);
    }
    return S.build(backdropMat).geometry;
  })();
  for (let i = 0; i < 26; i++) {
    const l = new THREE.Mesh(skyLanternGeoSmall, backdropMat);
    const side = i % 2 === 0 ? -1 : 1;
    l.position.set(side * (16 + ((i * 3.1) % 30)), 10 + ((i * 4.3) % 26), -14 - (i % 7) * 7);
    l.scale.setScalar(0.9 + (i % 3) * 0.35);
    l.userData.baseY = l.position.y;
    l.userData.speed = 0.25 + (i % 5) * 0.08;
    l.userData.phase = i * 0.65;
    act0Backdrop.add(l);
    skyLanterns.push(l);
  }
  for (const [bx, by, bz, s, col] of [
    [-34, 24, -30, 2.2, KP.coral],
    [40, 30, -46, 2.6, KP.cobalt],
    [-62, 34, -70, 2.8, KP.butter],
  ]) {
    const S = new Sculptor();
    const m = new THREE.Mesh(balloonGeo, backdropMat);
    m.position.set(bx, by, bz);
    m.scale.setScalar(s);
    m.userData.baseY = by;
    m.userData.speed = 0.18;
    m.userData.phase = bx * 0.1;
    act0Backdrop.add(m);
    skyLanterns.push(m);
  }

  // =====================================================================
  // 布光：正午晴市的"黏土棚拍"
  // =====================================================================
  const ambient = new THREE.HemisphereLight(0xd6ebff, 0xf1dcc0, 1.2);
  scene.add(ambient);

  const keyLight = new THREE.DirectionalLight(0xfff4e2, 2.4);
  keyLight.position.set(-16, 32, 24);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.left = -26;
  keyLight.shadow.camera.right = 26;
  keyLight.shadow.camera.top = 30;
  keyLight.shadow.camera.bottom = -8;
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 120;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.04;
  keyLight.shadow.radius = 3;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xa7d2f6, 0.55);
  fillLight.position.set(22, 12, 24);
  scene.add(fillLight);

  const bounceLight = new THREE.DirectionalLight(0xffc98a, 0.32);
  bounceLight.position.set(0, -12, 16);
  scene.add(bounceLight);

  const kitchenLight = new THREE.PointLight(0xffa64d, 1.8, 14);
  kitchenLight.position.set(-6, 3.6, 2.4);
  root.add(kitchenLight);

  const stageLight = new THREE.PointLight(0xffc978, 2.0, 18);
  stageLight.position.set(0, 11.6, 3.0);
  root.add(stageLight);

  const coldMoonLight = new THREE.PointLight(0xb4dcff, 2.4, 14);
  coldMoonLight.position.set(9.2, 18.2, 1.8);
  root.add(coldMoonLight);

  stageParent.add(root);
  scene.add(act0Backdrop);

  return {
    root,
    act0Backdrop,
    cook,
    scholar,
    coldWindowGroup,
    theaterGates,
    skyLanterns,
    facadeLanterns,
    coldRibbons,
    guideCurve,
    guideDots,
    skyMat,
    waterMat,
    backdropMat,
    lights: { ambient, keyLight, fillLight, bounceLight, kitchenLight, stageLight, coldMoonLight },
    setBackdropOpacity(alpha) {
      const a = THREE.MathUtils.clamp(alpha, 0, 1);
      skyMat.uniforms.uAlpha.value = a;
      waterMat.uniforms.uAlpha.value = a;
      backdropMat.userData.kit.uDissolve.value = 1 - a;
      act0Backdrop.visible = a > 0.02;
    },
    setTheaterGatesOpen(open) {
      const isOpen = Boolean(open);
      theaterGates.visible = isOpen;
      moonGateLowerMesh.visible = !isOpen;
    },
    setColdWindowVisible(vis) {
      coldWindowGroup.visible = Boolean(vis);
    },
    setHatchOpen(which, openProgress, pulseGlow = 0) {
      const p = THREE.MathUtils.clamp(openProgress, 0, 1);
      const offset = p * 1.45;
      if (which === 12) {
        shutter12L.position.x = 6.3 - offset;
        shutter12R.position.x = 7.7 + offset;
        shutter12L.visible = p < 0.96;
        shutter12R.visible = p < 0.96;
        goldTetherMat12.emissiveIntensity = 0.45 + pulseGlow * 1.3;
      } else if (which === 23) {
        shutter23L.position.x = -7.65 - offset;
        shutter23R.position.x = -6.15 + offset;
        shutter23L.visible = p < 0.96;
        shutter23R.visible = p < 0.96;
        goldTetherMat23.emissiveIntensity = 0.45 + pulseGlow * 1.3;
      }
    },
  };
}
