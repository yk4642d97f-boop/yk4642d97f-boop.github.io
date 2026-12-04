import * as THREE from 'three';
import { FLOOR_LAYOUT, SONG_PALETTE } from '../config/songPalette.js';
import { makeToonMat, createStoryNpcMesh } from './SongPropsBuilder.js';
import {
  createCalligraphyPlaqueTexture,
  createLanternSilkTexture,
  createPlasterWallTexture,
  createRoofTileTexture,
  createScreenPaintingTexture,
  createWoodTexture,
} from './ProceduralTextures.js';

/**
 * 构建宋代《营造法式》微缩樊楼剖面建筑（可挂载至四折围屏第一折 Leaf 0）
 * 同时分离 Act 0 专属夜空/汴河/远山/孔明灯幕景（act0Backdrop），以便拉远揭晓大剧场时无缝退场
 */
export function buildFanlouWorld(scene, stageParent = scene) {
  const root = new THREE.Group();
  const act0Backdrop = new THREE.Group();
  const { width, floor1Y, floor2Y, floor3Y, roofY, hatch12, hatch23 } = FLOOR_LAYOUT;

  const woodDarkTex = createWoodTexture('#4c2d1f', '#2b160c', 6, [3, 1]);
  const woodWarmTex = createWoodTexture('#7c4a2e', '#4d2815', 5, [2, 1]);
  const plasterWarmTex = createPlasterWallTexture('#e6d7ba', '#d1bd97');
  const plasterCoolTex = createPlasterWallTexture('#c6d1d9', '#a9bac7');
  const roofTileTex = createRoofTileTexture();

  const timberDarkMat = makeToonMat(0xffffff, { map: woodDarkTex, roughness: 0.8 });
  const timberWarmMat = makeToonMat(0xffffff, { map: woodWarmTex, roughness: 0.74 });
  const plasterMat = makeToonMat(0xffffff, { map: plasterWarmTex, roughness: 0.92 });
  const coolPlasterMat = makeToonMat(0xffffff, { map: plasterCoolTex, roughness: 0.9 });
  const tileMat = makeToonMat(0xffffff, { map: roofTileTex, roughness: 0.58 });

  const addBox = (w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0, cast = true, target = root) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = cast;
    m.receiveShadow = true;
    target.add(m);
    return m;
  };

  // 石砌台基与临河石阶（压低 y=-0.18 以下避免与一楼木地板 y=0.0 共面 Z-fighting）
  addBox(width + 2.6, 1.4, 7.2, makeToonMat(0x6d6861, { roughness: 0.9 }), 0, -0.88, 0, 0, 0, 0, false);
  addBox(width + 3.2, 0.25, 7.8, makeToonMat(0x524e49, { roughness: 0.92 }), 0, -1.58, 0, 0, 0, 0, false);

  // 1F 地板
  addBox(width, 0.34, 4.9, timberDarkMat, 0, floor1Y - 0.17, 0, 0, 0, 0, false);

  // 2F 地板（右侧留出 hatch12 天井）
  const leftSpan2 = hatch12.xMin - (-width / 2);
  addBox(leftSpan2, 0.36, 4.7, timberDarkMat, -width / 2 + leftSpan2 / 2, floor2Y - 0.18, 0, 0, 0, 0, false);
  const rightSpan2 = width / 2 - hatch12.xMax;
  addBox(rightSpan2, 0.36, 4.7, timberDarkMat, hatch12.xMax + rightSpan2 / 2, floor2Y - 0.18, 0, 0, 0, 0, false);

  // 3F 地板（左侧留出 hatch23 天井）
  const leftSpan3 = hatch23.xMin - (-width / 2);
  addBox(leftSpan3, 0.36, 4.7, timberDarkMat, -width / 2 + leftSpan3 / 2, floor3Y - 0.18, 0, 0, 0, 0, false);
  const rightSpan3 = width / 2 - hatch23.xMax;
  addBox(rightSpan3, 0.36, 4.7, timberDarkMat, hatch23.xMax + rightSpan3 / 2, floor3Y - 0.18, 0, 0, 0, 0, false);

  // 三层内墙
  addBox(width, 7.0, 0.35, plasterMat, 0, 3.5, -2.35, 0, 0, 0, false);
  addBox(width, 7.0, 0.35, plasterMat, 0, 10.7, -2.35, 0, 0, 0, false);
  addBox(width * 0.56, 7.0, 0.35, plasterMat, -width * 0.22, 17.9, -2.35, 0, 0, 0, false);
  addBox(width * 0.44, 7.0, 0.35, coolPlasterMat, width * 0.28, 17.9, -2.35, 0, 0, 0, false);

  // 宋代《营造法式》立柱、斗拱、雀替与二三楼寻杖栏杆
  const pillarXs = [-11.5, -5.8, 0, 5.8, 11.5];
  const cinnabarMat = makeToonMat(SONG_PALETTE.cinnabar);
  for (const px of pillarXs) {
    addBox(0.46, roofY, 0.48, timberWarmMat, px, roofY / 2, -2.02);
    addBox(0.32, roofY, 0.32, timberDarkMat, px, roofY / 2, 2.02);
    for (const fy of [floor2Y, floor3Y, roofY]) {
      addBox(0.74, 0.2, 0.65, timberDarkMat, px, fy - 0.56, 1.94);
      addBox(1.06, 0.2, 0.78, cinnabarMat, px, fy - 0.36, 1.94);
      addBox(1.38, 0.16, 0.88, timberDarkMat, px, fy - 0.2, 1.94);
    }
  }

  // 二三楼寻杖栏杆
  const addBalustrade = (x0, x1, yBase) => {
    const len = x1 - x0;
    const cx = (x0 + x1) / 2;
    addBox(len, 0.08, 0.09, timberWarmMat, cx, yBase + 0.65, 2.15, 0, 0, 0, false);
    addBox(len, 0.06, 0.08, timberDarkMat, cx, yBase + 0.34, 2.15, 0, 0, 0, false);
    const count = Math.floor(len / 0.85);
    for (let i = 0; i <= count; i++) {
      addBox(0.06, 0.66, 0.06, timberWarmMat, x0 + (i / Math.max(1, count)) * len, yBase + 0.33, 2.15, 0, 0, 0, false);
    }
  };
  addBalustrade(-11.4, 5.4, floor2Y);
  addBalustrade(-5.2, 11.4, floor3Y);

  // 宋式起翘飞檐歇山顶
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-12.6, 0);
  roofShape.quadraticCurveTo(-8.2, 0.45, -4.8, 2.5);
  roofShape.lineTo(4.8, 2.5);
  roofShape.quadraticCurveTo(8.2, 0.45, 12.6, 0);
  roofShape.lineTo(12.2, 0.32);
  roofShape.quadraticCurveTo(8.2, 0.78, 4.7, 2.82);
  roofShape.lineTo(-4.7, 2.82);
  roofShape.quadraticCurveTo(-8.2, 0.78, -12.2, 0.32);
  roofShape.closePath();

  const roofMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(roofShape, { depth: 5.2, bevelEnabled: false }),
    tileMat
  );
  roofMesh.position.set(0, roofY, -2.6);
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  root.add(roofMesh);

  // 屋脊正脊与金鸱吻
  const goldMat = makeToonMat(SONG_PALETTE.gold, { metalness: 0.45, roughness: 0.35 });
  addBox(10.2, 0.34, 0.4, tileMat, 0, roofY + 2.9, 0);
  addBox(0.52, 0.9, 0.46, goldMat, -4.9, roofY + 3.22, 0, 0, 0, 0.25);
  addBox(0.52, 0.9, 0.46, goldMat, 4.9, roofY + 3.22, 0, 0, 0, -0.25);

  // 每层两侧小飞檐 + 竖幅酒旗
  for (const fy of [floor2Y, floor3Y]) {
    addBox(1.5, 0.18, 4.8, tileMat, -width / 2 - 0.55, fy + 0.14, 0, 0, 0, 0.18);
    addBox(1.5, 0.18, 4.8, tileMat, width / 2 + 0.55, fy + 0.14, 0, 0, 0, -0.18);
  }
  const flagLeft = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 2.2),
    makeToonMat(0xffffff, { map: createCalligraphyPlaqueTexture('酒', true), side: THREE.DoubleSide })
  );
  flagLeft.position.set(-width / 2 - 1.0, floor2Y - 1.35, 1.2);
  root.add(flagLeft);

  const flagRight = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 2.2),
    makeToonMat(0xffffff, { map: createCalligraphyPlaqueTexture('茶', true), side: THREE.DoubleSide })
  );
  flagRight.position.set(width / 2 + 1.0, floor2Y - 1.35, 1.2);
  root.add(flagRight);

  // 屋檐下高悬“樊 樓”宋楷匾额
  const signTex = createCalligraphyPlaqueTexture('樊  樓', false);
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 1.35, 0.24),
    [
      timberDarkMat,
      timberDarkMat,
      timberDarkMat,
      timberDarkMat,
      new THREE.MeshBasicMaterial({ map: signTex }),
      timberDarkMat,
    ]
  );
  sign.position.set(0, roofY + 0.85, 2.45);
  root.add(sign);

  // 1F 烟火后厨细节
  const jarMat = makeToonMat(0x7c4832, { roughness: 0.55 });
  for (const [jx, jz, sc] of [
    [-10.6, -1.65, 1.0],
    [-9.7, -1.75, 0.85],
    [10.2, -1.65, 1.0],
  ]) {
    const jar = new THREE.Mesh(new THREE.SphereGeometry(0.45 * sc, 12, 10), jarMat);
    jar.position.set(jx, 0.45 * sc, jz);
    root.add(jar);
    const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * sc, 0.22 * sc, 0.14 * sc, 10), cinnabarMat);
    seal.position.set(jx, 0.88 * sc, jz);
    root.add(seal);
  }

  // 1F 灶房垂檐隔烟门楣（x=2.3, y∈[3.35, 7.02] 实体阻挡直接抛越一楼掌柜）
  addBox(4.2, 3.67, 2.2, timberWarmMat, 2.3, 5.18, -0.3);
  addBox(4.36, 0.24, 2.38, cinnabarMat, 2.3, 3.42, -0.3);

  // 1F -> 2F (hatch12) & 2F -> 3F (hatch23) 配重木格闸门与联动金绳
  const goldTetherMat12 = makeToonMat(SONG_PALETTE.gold, {
    emissive: SONG_PALETTE.amberGlow,
    emissiveIntensity: 0.45,
    metalness: 0.4,
  });
  const shutter12L = addBox(1.42, 0.22, 3.2, timberWarmMat, 6.3, floor2Y - 0.16, 0);
  const shutter12R = addBox(1.42, 0.22, 3.2, timberWarmMat, 7.7, floor2Y - 0.16, 0);
  addBox(1.44, 0.08, 3.26, goldTetherMat12, 0, 0.12, 0, 0, 0, 0, false, shutter12L);
  addBox(1.44, 0.08, 3.26, goldTetherMat12, 0, 0.12, 0, 0, 0, 0, false, shutter12R);
  const rope12 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 7.4, 8), goldTetherMat12);
  rope12.position.set(7.0, 4.9, -1.05);
  root.add(rope12);

  const goldTetherMat23 = makeToonMat(SONG_PALETTE.gold, {
    emissive: SONG_PALETTE.amberGlow,
    emissiveIntensity: 0.45,
    metalness: 0.4,
  });
  const shutter23L = addBox(1.52, 0.22, 3.2, timberWarmMat, -7.65, floor3Y - 0.16, 0);
  const shutter23R = addBox(1.52, 0.22, 3.2, timberWarmMat, -6.15, floor3Y - 0.16, 0);
  addBox(1.54, 0.08, 3.26, goldTetherMat23, 0, 0.12, 0, 0, 0, 0, false, shutter23L);
  addBox(1.54, 0.08, 3.26, goldTetherMat23, 0, 0.12, 0, 0, 0, 0, false, shutter23R);
  const rope23 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 7.4, 8), goldTetherMat23);
  rope23.position.set(-6.9, 12.1, -1.05);
  root.add(rope23);

  // 2F 瓦舍百戏厅低矮花格屏矮栏（x=0.7）与二楼天幔彩幡（阻挡空中直接抛越二楼掌柜）
  addBox(0.36, 1.65, 3.4, timberWarmMat, 0.7, floor2Y + 0.82, 0);
  addBox(0.44, 0.18, 3.5, cinnabarMat, 0.7, floor2Y + 1.68, 0);
  addBox(4.2, 3.5, 2.4, cinnabarMat, -2.5, floor2Y + 5.2, -0.2);
  addBox(4.36, 0.26, 2.52, goldMat, -2.5, floor2Y + 3.52, -0.2);

  // 3F 左侧飞檐导滑坡板（消除 -11.5 .. -8.35 死角，顺势滑入二三楼天井）
  const chuteShape = new THREE.Shape();
  chuteShape.moveTo(-11.5, floor3Y);
  chuteShape.lineTo(-8.35, floor3Y);
  chuteShape.lineTo(-11.5, floor3Y + 1.85);
  chuteShape.closePath();
  const chuteMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(chuteShape, { depth: 3.8, bevelEnabled: false }),
    timberWarmMat
  );
  chuteMesh.position.set(0, 0, -1.9);
  chuteMesh.receiveShadow = true;
  root.add(chuteMesh);

  // 3F 月洞门隔扇（x=2.2，下拦板与上楣留出 y∈[16.65,19.35] 圆月门洞供走马灯穿行）
  const moonGateGroup = new THREE.Group();
  const moonGateLower = addBox(0.38, 2.25, 3.6, timberWarmMat, 2.2, floor3Y + 1.12, 0, 0, 0, 0, true, moonGateGroup);
  addBox(0.44, 0.18, 3.68, goldMat, 2.2, floor3Y + 2.25, 0, 0, 0, 0, false, moonGateGroup);
  addBox(0.38, 2.05, 3.6, timberWarmMat, 2.2, floor3Y + 5.98, 0, 0, 0, 0, true, moonGateGroup);
  const moonRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.38, 0.12, 10, 28),
    makeToonMat(SONG_PALETTE.gold, { emissive: 0xffb347, emissiveIntensity: 0.4 })
  );
  moonRing.position.set(2.2, 18.0, 0.1);
  moonRing.rotation.y = Math.PI / 2;
  moonGateGroup.add(moonRing);
  root.add(moonGateGroup);

  // 2F 瓦舍百戏厅
  addBox(7.4, 0.1, 2.8, cinnabarMat, -0.5, floor2Y + 0.05, -0.6);
  const screenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(5.8, 3.6),
    makeToonMat(0xffffff, { map: createScreenPaintingTexture(), roughness: 0.85 })
  );
  screenMesh.position.set(-0.6, floor2Y + 2.35, -2.06);
  root.add(screenMesh);
  addBox(6.1, 3.85, 0.12, timberDarkMat, -0.6, floor2Y + 2.35, -2.14, 0, 0, 0, false);

  for (const tx of [-8.4, -4.6, 4.6]) {
    addBox(1.5, 0.72, 1.0, timberWarmMat, tx, floor2Y + 0.36, -1.35);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 0.32, 10), makeToonMat(SONG_PALETTE.celadonBright));
    pot.position.set(tx, floor2Y + 0.88, -1.35);
    root.add(pot);
  }

  // 3F 右侧冷月格栅寒窗 + 3 条飘动淡蓝冷风丝带（可被“寒月窗拉洋片”抽离带走！）
  const coldWindowGroup = new THREE.Group();
  addBox(3.8, 3.1, 0.2, makeToonMat(SONG_PALETTE.slateNight, { emissive: 0x243d63, emissiveIntensity: 0.82 }), 8.8, 17.6, -2.12, 0, 0, 0, false, coldWindowGroup);
  for (let gx = -1.3; gx <= 1.3; gx += 0.65) {
    addBox(0.08, 3.1, 0.24, timberDarkMat, 8.8 + gx, 17.6, -2.04, 0, 0, 0, false, coldWindowGroup);
  }
  for (let gy = -1.0; gy <= 1.0; gy += 0.65) {
    addBox(3.8, 0.08, 0.24, timberDarkMat, 8.8, 17.6 + gy, -2.04, 0, 0, 0, false, coldWindowGroup);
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
      new THREE.TubeGeometry(curve, 20, 0.055, 6, false),
      makeToonMat(0x98c9f5, {
        emissive: 0x62a4de,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
      })
    );
    rib.userData.baseY = 16.9 + i * 0.68;
    rib.userData.phase = i * 1.4;
    coldWindowGroup.add(rib);
    coldRibbons.push(rib);
  }
  root.add(coldWindowGroup);

  // 每层保温灶台检查点小火盆
  for (const cp of FLOOR_LAYOUT.checkpoints) {
    const brazier = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.32, 0.38, 14), makeToonMat(0x524b44));
    brazier.position.set(cp.x, cp.y - 1.3, -1.25);
    root.add(brazier);
    const ember = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 10, 8),
      makeToonMat(0xff6b21, { emissive: 0xff5a14, emissiveIntensity: 1.45 })
    );
    ember.position.set(cp.x, cp.y - 1.08, -1.25);
    root.add(ember);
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
  const guideDotMat = makeToonMat(0xffdf85, {
    emissive: 0xffb336,
    emissiveIntensity: 1.2,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  });
  for (let i = 0; i < 32; i++) {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), guideDotMat.clone());
    dot.userData.u = i / 32;
    root.add(dot);
    guideDots.push(dot);
  }

  // 樊楼外檐暖灯笼
  const facadeLanterns = [];
  const facadeLanternMat = makeToonMat(0xffb554, {
    map: createLanternSilkTexture('blossom'),
    emissive: 0xff7b1f,
    emissiveIntensity: 1.15,
  });
  for (const lx of [-11.8, -6.0, 6.0, 11.8]) {
    for (const ly of [5.8, 13.0, 20.2]) {
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), facadeLanternMat);
      fl.position.set(lx, ly, 2.3);
      root.add(fl);
      facadeLanterns.push(fl);
    }
  }

  // 剧场模式激活后显现的左右破框传送门金光柱
  const theaterGates = new THREE.Group();
  theaterGates.visible = false;
  const gateMat = makeToonMat(SONG_PALETTE.gold, {
    emissive: SONG_PALETTE.amberGlow,
    emissiveIntensity: 0.9,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });
  for (const sideX of [-11.9, 11.9]) {
    for (const fy of [2.6, 9.8, 17.0]) {
      const arch = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.8, 2.6), gateMat);
      arch.position.set(sideX, fy, 0.2);
      theaterGates.add(arch);
    }
  }
  root.add(theaterGates);

  // ========== Act 0 专属夜空、汴河、弯月、远山、孔明灯（拉远揭露剧场时渐隐退场） ==========
  const skyMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uAlpha: { value: 1 } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uAlpha;
      varying vec2 vUv;
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      void main() {
        vec3 topCol = vec3(0.06, 0.10, 0.19);
        vec3 midCol = vec3(0.11, 0.18, 0.30);
        vec3 horCol = vec3(0.24, 0.21, 0.28);
        vec3 col = mix(horCol, midCol, smoothstep(0.0, 0.45, vUv.y));
        col = mix(col, topCol, smoothstep(0.45, 0.95, vUv.y));
        float star = step(0.9965, hash(floor(vUv * vec2(220.0, 120.0))));
        float twinkle = 0.55 + 0.45 * sin(uTime * 2.2 + vUv.x * 40.0);
        col += star * twinkle * vec3(0.95, 0.9, 0.78) * smoothstep(0.3, 0.85, vUv.y);
        gl_FragColor = vec4(col, uAlpha);
      }
    `,
  });
  const skyPlane = new THREE.Mesh(new THREE.PlaneGeometry(240, 130), skyMat);
  skyPlane.position.set(0, 22, -32);
  act0Backdrop.add(skyPlane);

  const waterMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uAlpha: { value: 1 } },
    transparent: true,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uAlpha;
      varying vec2 vUv;
      void main() {
        float wave1 = sin(vUv.x * 45.0 + uTime * 1.6) * cos(vUv.y * 20.0 - uTime * 1.1);
        float wave2 = sin(vUv.x * 95.0 - uTime * 2.2) * 0.5;
        float w = (wave1 + wave2) * 0.5;
        vec3 deepWater = vec3(0.06, 0.11, 0.19);
        vec3 shimmer = vec3(0.98, 0.72, 0.34);
        float lane = exp(-pow((vUv.x - 0.5) * 3.4, 2.0));
        float spec = smoothstep(0.3, 0.82, w) * (0.3 + 0.65 * lane);
        vec3 col = mix(deepWater, shimmer, spec * 0.65);
        gl_FragColor = vec4(col, uAlpha);
      }
    `,
  });
  const waterPlane = new THREE.Mesh(new THREE.PlaneGeometry(180, 56), waterMat);
  waterPlane.rotation.x = -Math.PI / 2;
  waterPlane.position.set(0, -1.62, -10);
  act0Backdrop.add(waterPlane);

  const moon = new THREE.Mesh(
    new THREE.CircleGeometry(2.1, 24),
    makeToonMat(0xfff1c9, { emissive: 0xffe4a1, emissiveIntensity: 1.15 })
  );
  moon.position.set(16.5, 22.5, -22);
  act0Backdrop.add(moon);

  for (const [mx, my, mz, r, h, c] of [
    [-20, 5, -22, 20, 16, 0x162334],
    [19, 6, -24, 24, 19, 0x131e2e],
    [-4, 4, -26, 28, 13, 0x1a293d],
  ]) {
    const mt = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), makeToonMat(c, { roughness: 1.0 }));
    mt.position.set(mx, my, mz);
    act0Backdrop.add(mt);
  }

  for (let i = 0; i < 4; i++) {
    const tier = new THREE.Mesh(
      new THREE.ConeGeometry(1.8 - i * 0.28, 1.25, 6),
      makeToonMat(0x213247, { emissive: 0x4a3b20, emissiveIntensity: 0.22 })
    );
    tier.position.set(19.2, 4.2 + i * 1.15, -14);
    act0Backdrop.add(tier);
  }

  const skyLanterns = [];
  const skyLanternMat = makeToonMat(0xffd275, {
    map: createLanternSilkTexture('blossom'),
    emissive: 0xff9429,
    emissiveIntensity: 1.25,
  });
  for (let i = 0; i < 34; i++) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.21, 0.46, 6), skyLanternMat);
    const side = i % 2 === 0 ? -1 : 1;
    l.position.set(side * (13.5 + ((i * 1.9) % 16)), 1.5 + ((i * 2.7) % 24), -6 - (i % 7) * 2.2);
    l.userData.baseY = l.position.y;
    l.userData.speed = 0.25 + (i % 5) * 0.08;
    l.userData.phase = i * 0.65;
    act0Backdrop.add(l);
    skyLanterns.push(l);
  }

  // 全局光照（支持后续无缝扩展到整座百年戏台边界）
  const ambient = new THREE.HemisphereLight(0xffebd1, 0x45566b, 1.28);
  scene.add(ambient);

  const keyLight = new THREE.DirectionalLight(0xffe1b5, 1.32);
  keyLight.position.set(-11, 26, 18);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1536, 1536);
  keyLight.shadow.camera.left = -22;
  keyLight.shadow.camera.right = 22;
  keyLight.shadow.camera.top = 28;
  keyLight.shadow.camera.bottom = -6;
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 95;
  keyLight.shadow.bias = -0.0008;
  keyLight.shadow.normalBias = 0.05;
  scene.add(keyLight);

  const kitchenLight = new THREE.PointLight(0xff8c3a, 3.6, 18);
  kitchenLight.position.set(-5, 3.6, 2.6);
  root.add(kitchenLight);

  const stageLight = new THREE.PointLight(0xffb85c, 3.4, 20);
  stageLight.position.set(0, 11.2, 3.0);
  root.add(stageLight);

  const coldMoonLight = new THREE.PointLight(0x7ca7d9, 2.9, 16);
  coldMoonLight.position.set(9.2, 18.2, 2.5);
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
    lights: { ambient, keyLight, kitchenLight, stageLight, coldMoonLight },
    setBackdropOpacity(alpha) {
      const a = THREE.MathUtils.clamp(alpha, 0, 1);
      skyMat.uniforms.uAlpha.value = a;
      waterMat.uniforms.uAlpha.value = a;
      act0Backdrop.visible = a > 0.02;
    },
    setTheaterGatesOpen(open) {
      const isOpen = Boolean(open);
      theaterGates.visible = isOpen;
      moonGateLower.visible = !isOpen;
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
