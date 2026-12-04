import * as THREE from 'three';
import { FLOOR_LAYOUT, SONG_PALETTE } from '../config/songPalette.js';
import { makeToonMat, createStoryNpcMesh } from '../world/SongPropsBuilder.js';
import {
  createCalligraphyPlaqueTexture,
  createDiegeticGlyphTexture,
  createLanternSilkTexture,
  createRoofTileTexture,
  createTheatricalScrollBackdropTexture,
  createWoodTexture,
} from '../world/ProceduralTextures.js';

/** 为任意屏内器物附着双层旋转瞄准环 + 空间极简毛笔导引符 */
function attachVesselIndicators(group, glyphKind, ringY = 0.7, glyphY = 2.1) {
  const outerRingMat = makeToonMat(SONG_PALETTE.gold, {
    emissive: SONG_PALETTE.gold,
    emissiveIntensity: 0.48,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
  });
  const innerRingMat = makeToonMat(SONG_PALETTE.cinnabar, {
    emissive: SONG_PALETTE.cinnabar,
    emissiveIntensity: 0.58,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
  });
  const highlightRing = new THREE.Mesh(new THREE.RingGeometry(0.86, 1.05, 24), outerRingMat);
  highlightRing.position.set(0, ringY, 0.35);
  const innerRing = new THREE.Mesh(new THREE.RingGeometry(0.66, 0.79, 24), innerRingMat);
  innerRing.position.set(0, ringY, 0.38);
  group.add(highlightRing, innerRing);
  group.userData.highlightRing = highlightRing;
  group.userData.innerRing = innerRing;
  group.userData.ringMat = outerRingMat;
  group.userData.innerRingMat = innerRingMat;

  const glyphMat = new THREE.SpriteMaterial({
    map: createDiegeticGlyphTexture(glyphKind),
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const glyphSprite = new THREE.Sprite(glyphMat);
  glyphSprite.scale.set(1.25, 1.25, 1);
  glyphSprite.position.set(0, glyphY, 0.55);
  group.add(glyphSprite);
  group.userData.glyphSprite = glyphSprite;
}

/**
 * 为另外三折屏风铺设宋代楼阁建筑壳体（与樊楼齐平的 21.6m 歇山顶飞檐、朱柱斗拱、宋楷匾额、絹本背景与暖灯笼）
 * 当四折屏风在终局展平合卷时，四座楼阁屋脊与连廊无缝连成一整幅大宋不夜长街！
 */
function addSongPavilionShell(root, { theme, plaqueText, pillarColor = 0x5c3622, lanternColor = 0xffb554 }) {
  const { width, roofY } = FLOOR_LAYOUT;
  const scrollTex = createTheatricalScrollBackdropTexture(theme);
  const roofTileTex = createRoofTileTexture();
  const woodDarkMat = makeToonMat(0xffffff, { map: createWoodTexture('#4c2d1f', '#2b160c', 6, [3, 1]), roughness: 0.8 });
  const pillarMat = makeToonMat(pillarColor, { roughness: 0.74 });
  const cinnabarMat = makeToonMat(SONG_PALETTE.cinnabar);
  const tileMat = makeToonMat(0xffffff, { map: roofTileTex, roughness: 0.58 });
  const goldMat = makeToonMat(SONG_PALETTE.gold, { metalness: 0.45, roughness: 0.35 });

  // 绢本工笔背画（自发光保底可见度，救活后更亮暖）
  const bgMat = makeToonMat(0xffffff, {
    map: scrollTex,
    emissive: 0xffffff,
    emissiveMap: scrollTex,
    emissiveIntensity: 0.48,
    roughness: 0.9,
  });
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(width, roofY + 0.8), bgMat);
  bg.position.set(0, (roofY + 0.2) * 0.5, -2.35);
  root.add(bg);

  // 石砌台基（与樊楼台基等高对齐）
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(width + 2.2, 1.4, 7.0), makeToonMat(0x5d5b57, { roughness: 0.9 }));
  plinth.position.set(0, -0.88, 0);
  plinth.receiveShadow = true;
  root.add(plinth);

  // 两侧与中段宋制立柱与柱头斗拱
  for (const px of [-11.5, 11.5]) {
    const colBack = new THREE.Mesh(new THREE.BoxGeometry(0.46, roofY, 0.46), pillarMat);
    colBack.position.set(px, roofY / 2, -2.02);
    const colFront = new THREE.Mesh(new THREE.BoxGeometry(0.32, roofY, 0.32), woodDarkMat);
    colFront.position.set(px, roofY / 2, 2.02);
    root.add(colBack, colFront);

    for (const fy of [7.2, 14.4, roofY]) {
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.2, 0.65), woodDarkMat);
      b1.position.set(px, fy - 0.56, 1.94);
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.2, 0.78), cinnabarMat);
      b2.position.set(px, fy - 0.36, 1.94);
      const b3 = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.16, 0.88), woodDarkMat);
      b3.position.set(px, fy - 0.2, 1.94);
      root.add(b1, b2, b3);
    }
  }

  // 与樊楼完全齐平的起翘飞檐歇山顶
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

  // 正脊金吻与宋楷匾额
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.34, 0.4), tileMat);
  ridge.position.set(0, roofY + 2.9, 0);
  const chiL = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.88, 0.44), goldMat);
  chiL.position.set(-4.9, roofY + 3.2, 0);
  chiL.rotation.z = 0.25;
  const chiR = chiL.clone();
  chiR.position.x = 4.9;
  chiR.rotation.z = -0.25;
  root.add(ridge, chiL, chiR);

  const signTex = createCalligraphyPlaqueTexture(plaqueText, false);
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 1.25, 0.24),
    [
      woodDarkMat,
      woodDarkMat,
      woodDarkMat,
      woodDarkMat,
      new THREE.MeshBasicMaterial({ map: signTex }),
      woodDarkMat,
    ]
  );
  sign.position.set(0, roofY + 0.85, 2.45);
  root.add(sign);

  // 外檐丝绸暖灯笼（4 盏）
  const lMat = makeToonMat(lanternColor, {
    map: createLanternSilkTexture('blossom'),
    emissive: lanternColor,
    emissiveIntensity: 0.85,
  });
  for (const lx of [-11.4, 11.4]) {
    for (const ly of [13.0, 20.2]) {
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), lMat);
      fl.position.set(lx, ly, 2.3);
      root.add(fl);
    }
  }

  return { bgMat };
}

/**
 * 为一折屏风创建黑漆鎏金立体外框、顶部可拖拽鎏金云纹提手、右侧拉洋片插槽、未激活冰霜遮罩
 */
export function createScreenLacquerFrame(leafId, plaqueTitle, isInitiallyLit = false) {
  const frameRoot = new THREE.Group();
  const lacquerMat = makeToonMat(0x1e1613, {
    roughness: 0.36,
    metalness: 0.18,
    transparent: true,
    opacity: 1.0,
  });
  const goldMat = makeToonMat(SONG_PALETTE.gold, {
    roughness: 0.28,
    metalness: 0.58,
    emissive: 0x6b470c,
    emissiveIntensity: 0.25,
    transparent: true,
    opacity: 1.0,
  });

  const frameBars = [];
  const addBar = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    frameRoot.add(m);
    frameBars.push(m);
    return m;
  };

  addBar(0.62, 24.4, 1.4, lacquerMat, -12.35, 10.7, 0.2);
  addBar(0.62, 24.4, 1.4, lacquerMat, 12.35, 10.7, 0.2);
  addBar(0.14, 24.2, 1.48, goldMat, -12.02, 10.7, 0.22);
  addBar(0.14, 24.2, 1.48, goldMat, 12.02, 10.7, 0.22);

  addBar(25.3, 0.72, 1.5, lacquerMat, 0, 22.8, 0.2);
  addBar(25.3, 0.2, 1.55, goldMat, 0, 22.38, 0.22);
  addBar(25.3, 0.9, 2.2, lacquerMat, 0, -1.25, 0.2);

  const handleGroup = new THREE.Group();
  handleGroup.position.set(0, 24.0, 0.65);
  const handleMat = makeToonMat(SONG_PALETTE.gold, {
    roughness: 0.25,
    metalness: 0.65,
    emissive: 0xffa833,
    emissiveIntensity: 0.35,
  });
  const arch = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.19, 10, 22, Math.PI), handleMat);
  arch.position.set(0, -0.15, 0);
  const plaque = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 0.96, 0.28),
    [
      lacquerMat,
      lacquerMat,
      lacquerMat,
      lacquerMat,
      new THREE.MeshBasicMaterial({ map: createCalligraphyPlaqueTexture(plaqueTitle, false) }),
      lacquerMat,
    ]
  );
  plaque.position.set(0, -0.58, 0.18);
  const handleHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 2.8, 2.4),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  handleHitbox.userData.pickType = 'handle';
  handleHitbox.userData.leafId = leafId;
  handleGroup.add(arch, plaque, handleHitbox);
  frameRoot.add(handleGroup);

  const slotPocket = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 4.2, 0.8),
    makeToonMat(SONG_PALETTE.gold, { emissive: 0xffb347, emissiveIntensity: 0.28, transparent: true, opacity: 0.55 })
  );
  slotPocket.position.set(11.65, 17.5, 1.35);
  frameRoot.add(slotPocket);

  const frostVeilMat = new THREE.MeshBasicMaterial({
    color: 0x0d1829,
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

/**
 * 构建其余三折宋代微缩世界：
 * - Leaf 1: 汴河冰渡 (leaf-bianhe)
 * - Leaf 2: 瓦舍机关坊 (leaf-jiguan)
 * - Leaf 3: 寒夜鱼龙灯市 (leaf-dengshi)
 */
export function buildThreeScreenWorlds() {
  return {
    'leaf-bianhe': buildBianheLeaf(),
    'leaf-jiguan': buildJiguanLeaf(),
    'leaf-dengshi': buildDengshiLeaf(),
  };
}

function buildBianheLeaf() {
  const leafId = 'leaf-bianhe';
  const root = new THREE.Group();
  const woodTex = createWoodTexture('#5d3c28', '#352013', 5, [3, 1]);
  const woodMat = makeToonMat(0xffffff, { map: woodTex, roughness: 0.8 });

  const { bgMat: skyMat } = addSongPavilionShell(root, {
    theme: 'bianhe',
    plaqueText: '汴 河 津',
    pillarColor: 0x453b42,
    lanternColor: 0x8cc8ff,
  });

  // 汴河暗水与可融化冰面
  const riverMat = makeToonMat(0x1a3f5c, { roughness: 0.25, metalness: 0.15, emissive: 0x102d42, emissiveIntensity: 0.55 });
  const riverMesh = new THREE.Mesh(new THREE.BoxGeometry(24, 1.1, 4.8), riverMat);
  riverMesh.position.set(0, 0.25, 0);
  root.add(riverMesh);

  const iceMat = makeToonMat(0xb6e7ff, {
    roughness: 0.18,
    metalness: 0.08,
    emissive: 0x4a93cf,
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.84,
  });
  const iceSheetMesh = new THREE.Mesh(new THREE.BoxGeometry(23.6, 0.36, 4.6), iceMat);
  iceSheetMesh.position.set(0, 0.96, 0.05);
  iceSheetMesh.receiveShadow = true;
  root.add(iceSheetMesh);

  // 右侧石砌码头与高拱宋代《虹桥》+ 木栏杆
  const pier = new THREE.Mesh(new THREE.BoxGeometry(5.8, 2.2, 4.4), makeToonMat(0x636970, { roughness: 0.9 }));
  pier.position.set(9.1, 1.3, -0.2);
  root.add(pier);

  const bridgeGroup = new THREE.Group();
  const bridgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-4.2, 2.1, 0),
    new THREE.Vector3(1.5, 7.6, 0),
    new THREE.Vector3(7.6, 9.6, 0),
    new THREE.Vector3(11.4, 9.6, 0),
  ]);
  const bridgeDeck = new THREE.Mesh(new THREE.TubeGeometry(bridgeCurve, 26, 0.55, 8, false), woodMat);
  bridgeDeck.scale.set(1, 0.45, 2.6);
  bridgeGroup.add(bridgeDeck);

  // 虹桥朱红寻杖栏杆
  const railPts = bridgeCurve.getPoints(10);
  for (let i = 0; i < railPts.length; i++) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.72, 0.1), makeToonMat(SONG_PALETTE.cinnabar));
    post.position.set(railPts[i].x, railPts[i].y + 0.55, 1.18);
    bridgeGroup.add(post);
  }
  const railCurve = new THREE.CatmullRomCurve3(railPts.map((p) => new THREE.Vector3(p.x, p.y + 0.86, 1.18)));
  const railTube = new THREE.Mesh(new THREE.TubeGeometry(railCurve, 22, 0.07, 6, false), makeToonMat(SONG_PALETTE.cinnabar));
  bridgeGroup.add(railTube);

  const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.4, 8), woodMat);
  lampPost.position.set(7.6, 10.6, -1.1);
  const bridgeLanternMat = makeToonMat(0x95b8d9, { emissive: 0x4574a3, emissiveIntensity: 0.85 });
  const bridgeLantern = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), bridgeLanternMat);
  bridgeLantern.position.set(7.6, 11.75, -1.1);
  bridgeGroup.add(lampPost, bridgeLantern);
  root.add(bridgeGroup);

  const ferryman = createStoryNpcMesh('scholar');
  ferryman.position.set(9.6, 9.5, -0.8);
  ferryman.rotation.y = -0.7;
  root.add(ferryman);

  const goalBeacon = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.06, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0x76b8f5, transparent: true, opacity: 0.78 })
  );
  goalBeacon.position.set(7.6, 10.25, 0.35);
  goalBeacon.rotation.x = Math.PI / 2;
  root.add(goalBeacon);

  const iceDomeMesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.85, 0),
    makeToonMat(0x9be2ff, {
      emissive: 0x3b86c9,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.56,
      roughness: 0.14,
    })
  );
  iceDomeMesh.position.set(7.6, 10.35, 0);
  root.add(iceDomeMesh);

  const bridgeTetherMat = makeToonMat(0x8bc7ff, {
    emissive: 0x4b94d4,
    emissiveIntensity: 0.5,
    transparent: true,
    opacity: 0.65,
  });
  const bridgeTether = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(3.2, 6.2, 0.6),
        new THREE.Vector3(5.4, 8.8, 0.6),
        new THREE.Vector3(7.6, 10.25, 0.45),
      ]),
      14,
      0.06,
      6,
      false
    ),
    bridgeTetherMat
  );
  root.add(bridgeTether);

  const warmLight = new THREE.PointLight(0xffb554, 0.65, 36);
  warmLight.position.set(0, 11.5, 5.2);
  root.add(warmLight);

  const vessels = [];

  {
    const g = new THREE.Group();
    const runnerMat = makeToonMat(0xd6ecff, { roughness: 0.25, metalness: 0.45 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.22, 1.3), woodMat);
    deck.position.set(0, 0.36, 0);
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.1, 0.14), runnerMat);
    r1.position.set(0, 0.1, 0.5);
    const r2 = r1.clone();
    r2.position.z = -0.5;
    g.add(deck, r1, r2);
    attachVesselIndicators(g, 'move-lr', 0.5, 1.7);
    g.position.set(-6.5, 1.15, 0);
    root.add(g);
    vessels.push({
      id: 'bianhe-sled',
      leafId,
      kind: 'iceSled',
      name: '汴河冰撬',
      floor: 1,
      lx: -6.5,
      ly: 1.15,
      minX: -10.5,
      maxX: 10.5,
      minY: 1.15,
      maxY: 1.15,
      width: 2.2,
      height: 0.52,
      vx: 0,
      vy: 0,
      tilt: 0,
      actionPulse: 0,
      mesh: g,
    });
  }

  {
    const g = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.65, 1.35), woodMat);
    hull.position.set(0, 0.42, 0);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.8, 8), woodMat);
    mast.position.set(0, 1.8, -0.15);
    const sailMat = makeToonMat(0xf4ead2, { roughness: 0.78, side: THREE.DoubleSide });
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 2.0), sailMat);
    sail.position.set(0.35, 1.95, 0);
    sail.rotation.y = 0.25;
    const cabinEmber = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 10, 8),
      makeToonMat(0xff6b21, { emissive: 0xff5a14, emissiveIntensity: 1.3 })
    );
    cabinEmber.position.set(-0.55, 0.85, 0);
    const iceBlockMat = makeToonMat(0x9bdcff, {
      roughness: 0.15,
      emissive: 0x4b94d4,
      emissiveIntensity: 0.5,
      transparent: true,
      opacity: 0.68,
    });
    const iceBlock = new THREE.Mesh(new THREE.BoxGeometry(2.85, 1.9, 1.85), iceBlockMat);
    iceBlock.position.set(0, 1.05, 0);
    g.add(hull, mast, sail, cabinEmber, iceBlock);
    g.userData.sail = sail;
    g.userData.iceBlock = iceBlock;
    attachVesselIndicators(g, 'move-lr', 0.9, 3.4);
    g.position.set(-1.2, 1.05, 0);
    root.add(g);
    vessels.push({
      id: 'bianhe-boat',
      leafId,
      kind: 'sailBoat',
      name: '破冰风帆舫',
      floor: 1,
      lx: -1.2,
      ly: 1.05,
      minX: -9.8,
      maxX: 9.8,
      minY: 1.05,
      maxY: 1.05,
      width: 2.4,
      height: 0.92,
      frozen: true,
      thawProgress: 0,
      vx: 0,
      vy: 0,
      tilt: 0,
      actionPulse: 0,
      mesh: g,
    });
  }

  {
    const g = new THREE.Group();
    const wheelGroup = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.14, 8, 22), woodMat);
    wheelGroup.add(rim);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.12, 0.55), woodMat);
      spoke.rotation.z = ang;
      wheelGroup.add(spoke);
    }
    const cradle = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.16, 1.1), makeToonMat(SONG_PALETTE.gold));
    cradle.position.set(0, 1.56, 0);
    g.add(wheelGroup, cradle);
    g.userData.wheelGroup = wheelGroup;
    attachVesselIndicators(g, 'charge-up', 0.5, 2.35);
    g.position.set(3.2, 5.4, 0);
    root.add(g);
    vessels.push({
      id: 'bianhe-wheel',
      leafId,
      kind: 'waterWheel',
      name: '虹桥水转翻车',
      floor: 2,
      lx: 3.2,
      ly: 5.4,
      minX: 3.2,
      maxX: 3.2,
      minY: 5.4,
      maxY: 5.4,
      width: 1.75,
      height: 1.65,
      aimAngle: 0.2,
      vx: 0,
      vy: 0,
      tilt: 0,
      actionPulse: 0,
      mesh: g,
    });
  }

  return {
    id: leafId,
    title: '汴河冰渡',
    shortTitle: '冰渡',
    root,
    vessels,
    revived: false,
    bridgeUnlocked: false,
    warmth: 0,
    goalLocal: { lx: 7.6, ly: 10.25, radius: 2.25 },
    goalBeacon,
    iceDomeMesh,
    bridgeTetherMat,
    iceSheetMesh,
    riverMat,
    bridgeLanternMat,
    skyMat,
    warmLight,
    ferryman,
  };
}

function buildJiguanLeaf() {
  const leafId = 'leaf-jiguan';
  const root = new THREE.Group();
  const woodMat = makeToonMat(0xffffff, { map: createWoodTexture('#5c3822', '#2e1a0f', 6), roughness: 0.78 });
  const bronzeMat = makeToonMat(0xc78d3a, { roughness: 0.3, metalness: 0.68 });
  const jadeMat = makeToonMat(SONG_PALETTE.celadonBright, { roughness: 0.32, emissive: 0x1e4a3d, emissiveIntensity: 0.35 });

  const { bgMat: skyMat } = addSongPavilionShell(root, {
    theme: 'jiguan',
    plaqueText: '機 巧 坊',
    pillarColor: 0x3b5c50,
    lanternColor: 0x8ef0cf,
  });

  const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(24, 0.5, 4.8), woodMat);
  floorMesh.position.set(0, -0.25, 0);
  root.add(floorMesh);

  // 顶部目标：浑象天枢暖炉（lx = 0, ly = 17.2）
  const armillaryGroup = new THREE.Group();
  armillaryGroup.position.set(0, 17.2, 0);
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.09, 10, 32), bronzeMat);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.08, 10, 28), jadeMat);
  ring2.rotation.y = Math.PI / 3;
  const coreMat = makeToonMat(0x63a191, { emissive: 0x2b6355, emissiveIntensity: 0.65 });
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 14), coreMat);
  armillaryGroup.add(ring1, ring2, core);
  root.add(armillaryGroup);

  const goalBeacon = new THREE.Mesh(
    new THREE.TorusGeometry(1.05, 0.06, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0x76e0c1, transparent: true, opacity: 0.72 })
  );
  goalBeacon.position.set(0, 17.2, 0.4);
  root.add(goalBeacon);

  const coreShieldMesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(2.05, 1),
    makeToonMat(0x52a38d, {
      emissive: 0x246b57,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.42,
      wireframe: true,
    })
  );
  coreShieldMesh.position.set(0, 17.2, 0);
  root.add(coreShieldMesh);

  const gearThreadMat = makeToonMat(0x5d8f82, {
    emissive: 0x2c6655,
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.58,
  });
  for (const gx of [-5.4, 5.4]) {
    const gThread = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(gx, gx < 0 ? 6.8 : 10.4, 0.45),
          new THREE.Vector3(gx * 0.48, 13.6, 0.45),
          new THREE.Vector3(0, 17.2, 0.45),
        ]),
        14,
        0.045,
        6,
        false
      ),
      gearThreadMat
    );
    root.add(gThread);
  }

  const chimeThreadMat = makeToonMat(0x5d8f82, {
    emissive: 0x2c6655,
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.58,
  });
  const chimeThread = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 12.8, 0.45),
        new THREE.Vector3(0, 15.0, 0.45),
        new THREE.Vector3(0, 17.2, 0.45),
      ]),
      10,
      0.055,
      6,
      false
    ),
    chimeThreadMat
  );
  root.add(chimeThread);

  // 天枢左右双锁徽章：直观呈现铜轮 & 编钟解锁状态
  const gearSealMat = makeToonMat(0x557d72, { emissive: 0x224a3f, emissiveIntensity: 0.35 });
  const gearSealRing = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.1, 8, 12), gearSealMat);
  gearSealRing.position.set(-2.3, 17.2, 0.4);
  const chimeSealMat = makeToonMat(0x557d72, { emissive: 0x224a3f, emissiveIntensity: 0.35 });
  const chimeSealRing = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.09, 8, 18), chimeSealMat);
  chimeSealRing.position.set(2.3, 17.2, 0.4);
  root.add(gearSealRing, chimeSealRing);

  const warmLight = new THREE.PointLight(0xffe082, 0.65, 36);
  warmLight.position.set(0, 12, 5.2);
  root.add(warmLight);

  const vessels = [];

  {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.45, 1.3), woodMat);
    base.position.set(0, 0.22, 0);
    const springPlate = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.2, 1.2), bronzeMat);
    springPlate.position.set(0, 0.72, 0);
    g.add(base, springPlate);
    g.userData.springPlate = springPlate;
    attachVesselIndicators(g, 'charge-up', 0.5, 1.85);
    g.position.set(-4.0, 0.0, 0);
    root.add(g);
    vessels.push({
      id: 'jiguan-spring',
      leafId,
      kind: 'springStage',
      name: '机括弹射车',
      floor: 1,
      lx: -4.0,
      ly: 0.0,
      minX: -10.5,
      maxX: 10.5,
      minY: 0.0,
      maxY: 0.0,
      width: 2.5,
      height: 0.85,
      vx: 0,
      vy: 0,
      tilt: 0,
      actionPulse: 0,
      mesh: g,
    });
  }

  for (const [id, lx, ly, name] of [
    ['jiguan-gear-1', -5.4, 6.8, '天衡左铜轮'],
    ['jiguan-gear-2', 5.4, 10.4, '天衡右铜轮'],
  ]) {
    const g = new THREE.Group();
    const gearGroup = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.32, 0.36, 18), bronzeMat);
    disc.rotation.x = Math.PI / 2;
    gearGroup.add(disc);
    for (let t = 0; t < 10; t++) {
      const ang = (t / 10) * Math.PI * 2;
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.46, 0.4), bronzeMat);
      tooth.position.set(Math.cos(ang) * 1.48, Math.sin(ang) * 1.48, 0);
      tooth.rotation.z = ang;
      gearGroup.add(tooth);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.46, 14), jadeMat);
    hub.rotation.x = Math.PI / 2;
    gearGroup.add(hub);
    g.add(gearGroup);
    g.userData.gearGroup = gearGroup;
    attachVesselIndicators(g, 'charge-up', 0.0, 2.35);
    g.position.set(lx, ly, 0);
    root.add(g);
    vessels.push({
      id,
      leafId,
      kind: 'pinballGear',
      name,
      floor: 2,
      lx,
      ly,
      minX: lx,
      maxX: lx,
      minY: ly,
      maxY: ly,
      width: 2.9,
      height: 1.5,
      aimAngle: lx < 0 ? 0.45 : -0.45,
      spinSpeed: lx < 0 ? 1.8 : -1.8,
      vx: 0,
      vy: 0,
      tilt: 0,
      actionPulse: 0,
      mesh: g,
    });
  }

  {
    const g = new THREE.Group();
    const beam = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.22, 0.5), woodMat);
    beam.position.set(0, 1.6, 0);
    const pL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.8, 0.45), woodMat);
    pL.position.set(-1.5, 0.8, 0);
    const pR = pL.clone();
    pR.position.x = 1.5;
    g.add(beam, pL, pR);
    const bells = [];
    for (let i = 0; i < 3; i++) {
      const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.22 + i * 0.04, 0.34 + i * 0.05, 0.72, 12), bronzeMat);
      bell.position.set(-0.85 + i * 0.85, 1.05, 0);
      g.add(bell);
      bells.push(bell);
    }
    const shockRing = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.2, 32),
      makeToonMat(SONG_PALETTE.gold, {
        emissive: SONG_PALETTE.gold,
        emissiveIntensity: 0.95,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      })
    );
    shockRing.position.set(0, 1.0, 0.5);
    g.add(shockRing);
    g.userData.bells = bells;
    g.userData.shockRing = shockRing;
    attachVesselIndicators(g, 'wave', 1.0, 2.45);
    g.position.set(0, 11.4, 0);
    root.add(g);
    vessels.push({
      id: 'jiguan-chimes',
      leafId,
      kind: 'chimeRack',
      name: '清越编钟架',
      floor: 3,
      lx: 0,
      ly: 11.4,
      minX: 0,
      maxX: 0,
      minY: 11.4,
      maxY: 11.4,
      width: 3.2,
      height: 1.7,
      resonance: 0,
      lastStrikeTime: -10,
      shockTimer: 0,
      vx: 0,
      vy: 0,
      tilt: 0,
      actionPulse: 0,
      mesh: g,
    });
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

function buildDengshiLeaf() {
  const leafId = 'leaf-dengshi';
  const root = new THREE.Group();
  const woodMat = makeToonMat(0xffffff, { map: createWoodTexture('#402736', '#21121c', 5), roughness: 0.8 });

  const { bgMat: skyMat } = addSongPavilionShell(root, {
    theme: 'dengshi',
    plaqueText: '魚 龍 夜',
    pillarColor: 0x5c2f3f,
    lanternColor: 0xff8a3d,
  });

  const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(24, 0.5, 4.8), woodMat);
  floorMesh.position.set(0, -0.25, 0);
  root.add(floorMesh);

  // 纤细漆木花灯悬架横桁与丝绦立杆（把视觉焦距留给发光鱼龙花灯！）
  const frameMat = makeToonMat(0x3a2420, { roughness: 0.72 });
  for (const fx of [-6.8, 0, 6.8]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 18.5, 8), frameMat);
    pole.position.set(fx, 9.25, -1.55);
    root.add(pole);
  }
  for (const [bx, by] of [[-4.8, 4.8], [4.6, 8.0], [-4.2, 12.2], [2.8, 16.0]]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.14, 0.28), frameMat);
    beam.position.set(bx, by + 0.85, -1.45);
    root.add(beam);
  }

  // 12 盏待引燃鱼龙灯（S 型螺旋升上鳌山龙头）
  const lanternCoords = [
    [-8.4, 3.6], [-5.2, 4.6], [-1.8, 5.2], [2.4, 6.2],
    [6.6, 7.6], [8.6, 9.8], [4.8, 11.0], [0.2, 11.8],
    [-4.8, 12.8], [-7.6, 14.8], [-3.2, 16.0], [0.8, 16.9],
  ];
  const fishLanterns = [];
  const silkTex = createLanternSilkTexture('blossom');
  for (let i = 0; i < lanternCoords.length; i++) {
    const [lx, ly] = lanternCoords[i];
    const mat = makeToonMat(0x52496b, {
      map: silkTex,
      emissive: 0xff8a24,
      emissiveIntensity: 0.08,
      transparent: true,
      opacity: 0.92,
    });
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.58, 12, 10), mat);
    m.scale.set(1.28, 0.9, 0.85);
    m.position.set(lx, ly, -0.35);
    root.add(m);
    fishLanterns.push({
      index: i,
      lx,
      ly,
      lit: false,
      igniteDelay: -1,
      mesh: m,
      mat,
    });
  }

  // 顶点：鳌山龙头主灯（lx = 4.2, ly = 17.6）
  const dragonMat = makeToonMat(0x70537a, { emissive: 0xff9829, emissiveIntensity: 0.25 });
  const dragonHead = new THREE.Mesh(new THREE.DodecahedronGeometry(1.35, 0), dragonMat);
  dragonHead.position.set(4.2, 17.6, -0.2);
  root.add(dragonHead);

  const dragonSealMesh = new THREE.Mesh(
    new THREE.TorusKnotGeometry(1.45, 0.07, 48, 8, 2, 3),
    makeToonMat(0x8e6ec7, {
      emissive: 0x563d8a,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.62,
    })
  );
  dragonSealMesh.position.set(4.2, 17.6, 0.1);
  root.add(dragonSealMesh);

  // 丝线光脉串联 12 盏鱼龙灯，暗示连锁引燃路径
  const chainPts = lanternCoords.map(([x, y]) => new THREE.Vector3(x, y, -0.42));
  const chainTube = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(chainPts), 40, 0.032, 6, false),
    makeToonMat(0x9b74c9, { emissive: 0x623b8c, emissiveIntensity: 0.45, transparent: true, opacity: 0.45 })
  );
  root.add(chainTube);

  // 鳌山龙头周身 8 颗点灯进度灵珠（对应 8 盏鱼龙灯封印解除进度）
  const dragonPips = [];
  for (let i = 0; i < 8; i++) {
    const ang = -Math.PI * 0.85 + (i / 7) * Math.PI * 1.25;
    const pipMat = makeToonMat(0x4b4363, { emissive: 0xffa630, emissiveIntensity: 0.1 });
    const pip = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), pipMat);
    pip.position.set(4.2 + Math.cos(ang) * 1.95, 17.6 + Math.sin(ang) * 1.95, 0.45);
    root.add(pip);
    dragonPips.push({ mesh: pip, mat: pipMat });
  }

  const goalBeacon = new THREE.Mesh(
    new THREE.TorusGeometry(1.15, 0.06, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.72 })
  );
  goalBeacon.position.set(4.2, 17.6, 0.45);
  root.add(goalBeacon);

  const warmLight = new THREE.PointLight(0xff9b36, 0.65, 36);
  warmLight.position.set(0, 11, 5.2);
  root.add(warmLight);

  const vessels = [];

  {
    const g = new THREE.Group();
    const cart = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.38, 1.2), woodMat);
    cart.position.set(0, 0.22, 0);
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.4, 1.35, 12),
      makeToonMat(SONG_PALETTE.cinnabar, { emissive: 0x5c140a, emissiveIntensity: 0.4 })
    );
    barrel.position.set(0, 0.85, 0);
    g.add(cart, barrel);
    g.userData.barrel = barrel;
    attachVesselIndicators(g, 'charge-up', 0.65, 2.05);
    g.position.set(-5.5, 0, 0);
    root.add(g);
    vessels.push({
      id: 'dengshi-mortar',
      leafId,
      kind: 'fireworkMortar',
      name: '梨花竹火筒',
      floor: 1,
      lx: -5.5,
      ly: 0,
      minX: -10.4,
      maxX: 10.4,
      minY: 0,
      maxY: 0,
      width: 1.9,
      height: 1.35,
      vx: 0,
      vy: 0,
      tilt: 0,
      actionPulse: 0,
      mesh: g,
    });
  }

  {
    const g = new THREE.Group();
    const kiteMat = makeToonMat(0xf5dfae, { emissive: 0xff9b29, emissiveIntensity: 0.35, side: THREE.DoubleSide });
    const wingL = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.5, 4), kiteMat);
    wingL.rotation.z = Math.PI / 2;
    wingL.position.set(-0.55, 0.35, 0);
    const wingR = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.5, 4), kiteMat);
    wingR.rotation.z = -Math.PI / 2;
    wingR.position.set(0.55, 0.35, 0);
    const cradle = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 1.0), makeToonMat(SONG_PALETTE.gold));
    cradle.position.set(0, 0.72, 0);
    g.add(wingL, wingR, cradle);
    attachVesselIndicators(g, 'move-4', 0.45, 1.85);
    g.position.set(0, 7.2, 0);
    root.add(g);
    vessels.push({
      id: 'dengshi-kite',
      leafId,
      kind: 'kiteGlider',
      name: '暖风燕尾鸢',
      floor: 2,
      lx: 0,
      ly: 7.2,
      minX: -10.5,
      maxX: 10.5,
      minY: 0.65,
      maxY: 19.4,
      width: 1.9,
      height: 0.8,
      vx: 0,
      vy: 0,
      tilt: 0,
      actionPulse: 0,
      mesh: g,
    });
  }

  return {
    id: leafId,
    title: '寒夜魚龍燈市',
    shortTitle: '魚龍',
    root,
    vessels,
    revived: false,
    warmth: 0,
    goalLocal: { lx: 4.2, ly: 17.6, radius: 2.3 },
    goalBeacon,
    dragonSealMesh,
    dragonPips,
    fishLanterns,
    litCount: 0,
    dragonHead,
    dragonMat,
    skyMat,
    warmLight,
  };
}

/**
 * 构建 4 枚可抽插 3D 拉洋片景片实体 + 通透柔和加法光效（零遮挡硬筒！）
 */
export function buildScenicSlides() {
  const specs = [
    {
      id: 'slide-cold-window',
      name: '【寒月窗风景片】',
      hostLeafId: 'leaf-fanlou',
      color: 0x7cb8e8,
      title: '寒風',
    },
    {
      id: 'slide-warm-moon',
      name: '【汴河明月浮台片】',
      hostLeafId: 'leaf-bianhe',
      color: 0xffd269,
      title: '明月',
    },
    {
      id: 'slide-pine-screen',
      name: '【青绿山水松跳板】',
      hostLeafId: 'leaf-jiguan',
      color: 0x6ac7a6,
      title: '青松',
    },
    {
      id: 'slide-dragon-updraft',
      name: '【鱼龙暖流升空幕】',
      hostLeafId: 'leaf-dengshi',
      color: 0xff7e3b,
      title: '暖流',
    },
  ];

  const slides = [];
  for (const s of specs) {
    const tabGroup = new THREE.Group();
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(1.45, 2.9, 0.24),
      makeToonMat(s.color, { emissive: s.color, emissiveIntensity: 0.42 })
    );
    const labelFace = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 2.5),
      new THREE.MeshBasicMaterial({ map: createCalligraphyPlaqueTexture(s.title, true) })
    );
    labelFace.position.z = 0.14;
    const hitbox = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 3.8, 1.8),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitbox.userData.pickType = 'slide';
    hitbox.userData.slideId = s.id;
    tabGroup.add(frame, labelFace, hitbox);

    const effectGroup = new THREE.Group();
    if (s.id === 'slide-cold-window') {
      const windMat = new THREE.MeshBasicMaterial({
        color: 0x8cc9ff,
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      for (let i = 0; i < 3; i++) {
        const arrow = new THREE.Mesh(new THREE.PlaneGeometry(12.0, 0.22), windMat);
        arrow.position.set(0, 9.2 + i * 3.4, -0.7);
        effectGroup.add(arrow);
      }
    } else if (s.id === 'slide-warm-moon') {
      const moonDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(2.0, 2.0, 0.22, 22),
        makeToonMat(0xffe188, { emissive: 0xffb336, emissiveIntensity: 0.9 })
      );
      moonDisc.position.set(0, 9.0, 0);
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(1.9, 2.5, 9.0, 16, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xffdc80,
          transparent: true,
          opacity: 0.08,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      beam.position.set(0, 13.5, -0.4);
      effectGroup.add(moonDisc, beam);
    } else if (s.id === 'slide-pine-screen') {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 4.8, 8), makeToonMat(0x4a3122));
      trunk.position.set(-3.2, 7.6, -0.6);
      trunk.rotation.z = -0.65;
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(2.35, 2.1, 0.34, 18),
        makeToonMat(0x3f8c6c, { emissive: 0x265e47, emissiveIntensity: 0.55 })
      );
      pad.position.set(-1.2, 8.4, 0);
      effectGroup.add(trunk, pad);
    } else if (s.id === 'slide-dragon-updraft') {
      const updraftMat = new THREE.MeshBasicMaterial({
        color: 0xff923b,
        transparent: true,
        opacity: 0.085,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      for (let i = 0; i < 4; i++) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.72, 16.0, 10, 1, true), updraftMat);
        col.position.set(-6.6 + i * 4.4, 9.5, -0.6);
        effectGroup.add(col);
      }
    }

    slides.push({
      ...s,
      tabGroup,
      hitbox,
      effectGroup,
      dragging: false,
    });
  }

  return slides;
}
