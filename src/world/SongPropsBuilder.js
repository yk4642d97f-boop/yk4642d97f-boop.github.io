import * as THREE from 'three';
import { SONG_PALETTE } from '../config/songPalette.js';
import {
  createBambooWeaveTexture,
  createCeladonGlazeTexture,
  createCujuLeatherTexture,
  createDiegeticGlyphTexture,
  createLanternSilkTexture,
  createSteamPuffTexture,
  createWoodTexture,
} from './ProceduralTextures.js';

/** 创建支持纹理/凹凸/双态柔光的风格化材质 */
export function makeToonMat(color, options = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    map: options.map ?? null,
    bumpMap: options.bumpMap ?? null,
    bumpScale: options.bumpScale ?? 0.03,
    roughness: options.roughness ?? 0.72,
    metalness: options.metalness ?? 0.06,
    emissive: options.emissive ?? 0x000000,
    emissiveIntensity: options.emissiveIntensity ?? 0,
    transparent: options.transparent ?? false,
    opacity: options.opacity ?? 1,
    side: options.side ?? THREE.FrontSide,
    depthWrite: options.depthWrite ?? true,
  });
}

function addPart(parent, geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], cast = true) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(...pos);
  mesh.rotation.set(...rot);
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/**
 * 打造高精度宋代“青瓷冰裂纹温碗 + 蟹酿橙”核心护送物
 */
export function createDishMesh() {
  const group = new THREE.Group();
  const celadonTex = createCeladonGlazeTexture();

  // 莲瓣轮廓温碗 LatheGeometry
  const bowlProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.26, 0.0),
    new THREE.Vector2(0.31, 0.07),
    new THREE.Vector2(0.45, 0.16),
    new THREE.Vector2(0.58, 0.3),
    new THREE.Vector2(0.64, 0.5),
    new THREE.Vector2(0.57, 0.52),
    new THREE.Vector2(0.49, 0.32),
    new THREE.Vector2(0.34, 0.21),
    new THREE.Vector2(0.0, 0.19),
  ];
  const celadonMat = makeToonMat(0xffffff, {
    map: celadonTex,
    roughness: 0.25,
    metalness: 0.08,
    emissive: 0x265246,
    emissiveIntensity: 0.22,
  });
  addPart(group, new THREE.LatheGeometry(bowlProfile, 26), celadonMat, [0, -0.22, 0]);

  // 鎏金镶口
  addPart(
    group,
    new THREE.TorusGeometry(0.6, 0.032, 10, 28),
    makeToonMat(SONG_PALETTE.gold, { roughness: 0.28, metalness: 0.55 }),
    [0, 0.28, 0],
    [Math.PI / 2, 0, 0]
  );

  // 碗底露出的金黄蟹膏热汤圈
  addPart(
    group,
    new THREE.CylinderGeometry(0.44, 0.4, 0.06, 20),
    makeToonMat(0xf5b841, { roughness: 0.35, emissive: 0xd97f1a, emissiveIntensity: 0.35 }),
    [0, 0.16, 0]
  );

  // 雕纹香橙本体
  const orangeMat = makeToonMat(SONG_PALETTE.orangeCrab, {
    roughness: 0.44,
    emissive: 0xff6b1a,
    emissiveIntensity: 0.38,
  });
  addPart(group, new THREE.SphereGeometry(0.35, 22, 16), orangeMat, [0, 0.28, 0]);

  // 微掀香橙顶盖 + 绿蒂（高温时随蒸汽咕嘟微颤）
  const lid = new THREE.Group();
  lid.position.set(0.05, 0.56, 0);
  lid.rotation.z = -0.22;
  addPart(
    lid,
    new THREE.SphereGeometry(0.28, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.42),
    orangeMat,
    [0, -0.09, 0]
  );
  addPart(lid, new THREE.ConeGeometry(0.05, 0.13, 8), makeToonMat(0x4a7a34), [0, 0.21, 0]);
  group.add(lid);

  // 柔和暖光 Halo Sprite
  const haloMat = new THREE.SpriteMaterial({
    map: createSteamPuffTexture(),
    color: 0xffb347,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const halo = new THREE.Sprite(haloMat);
  halo.position.set(0, 0.35, -0.1);
  halo.scale.set(2.1, 2.1, 1);
  group.add(halo);

  const glow = new THREE.PointLight(0xff9c3b, 2.2, 5.2);
  glow.position.set(0, 0.7, 0.45);
  group.add(glow);

  group.userData.glowLight = glow;
  group.userData.orangeMat = orangeMat;
  group.userData.lid = lid;
  group.userData.halo = halo;
  return group;
}

/** 打造高精度微缩宋代人物（Lathe 圆润宋袍 + 广袖 + 玉带 + 精致宋代冠帽） */
function createSongPerson({
  robeColor,
  collarColor = 0xf6eed8,
  hat = 'turban',
  scale = 1,
  hasMustache = false,
  angryBrows = false,
  sleeveStyle = 'normal',
}) {
  const g = new THREE.Group();
  g.scale.setScalar(scale);

  // Lathe 宋制长袍廓形
  const robeProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.38, 0.0),
    new THREE.Vector2(0.35, 0.28),
    new THREE.Vector2(0.28, 0.65),
    new THREE.Vector2(0.24, 0.94),
    new THREE.Vector2(0.14, 0.98),
    new THREE.Vector2(0.0, 0.98),
  ];
  const robeMat = makeToonMat(robeColor, { roughness: 0.72 });
  addPart(g, new THREE.LatheGeometry(robeProfile, 16), robeMat, [0, 0, 0]);

  // 交领/圆领白衬
  addPart(
    g,
    new THREE.BoxGeometry(0.24, 0.3, 0.25),
    makeToonMat(collarColor),
    [0, 0.8, 0.13],
    [0, 0, 0.18]
  );

  // 腰带玉扣
  addPart(
    g,
    new THREE.TorusGeometry(0.275, 0.032, 8, 18),
    makeToonMat(0x2a211c),
    [0, 0.56, 0],
    [Math.PI / 2, 0, 0]
  );
  addPart(
    g,
    new THREE.BoxGeometry(0.09, 0.08, 0.06),
    makeToonMat(SONG_PALETTE.gold, { metalness: 0.4 }),
    [0, 0.56, 0.28]
  );

  // 宋制袖臂
  const armR = sleeveStyle === 'wide' ? 0.14 : 0.08;
  const armMat = makeToonMat(robeColor);
  addPart(g, new THREE.CylinderGeometry(0.07, armR, 0.44, 10), armMat, [-0.3, 0.68, 0.05], [0, 0, 0.28]);
  addPart(g, new THREE.CylinderGeometry(0.07, armR, 0.44, 10), armMat, [0.3, 0.68, 0.05], [0, 0, -0.28]);

  // 头部与腮红
  addPart(g, new THREE.SphereGeometry(0.245, 16, 14), makeToonMat(0xf5cbb0, { roughness: 0.68 }), [0, 1.15, 0]);
  const blushMat = makeToonMat(0xeb8d7a, { roughness: 0.9 });
  addPart(g, new THREE.SphereGeometry(0.048, 8, 8), blushMat, [-0.14, 1.1, 0.19]);
  addPart(g, new THREE.SphereGeometry(0.048, 8, 8), blushMat, [0.14, 1.1, 0.19]);

  // 眼眸
  const eyeMat = makeToonMat(SONG_PALETTE.ink, { roughness: 0.2 });
  addPart(g, new THREE.SphereGeometry(0.033, 8, 8), eyeMat, [-0.085, 1.17, 0.215]);
  addPart(g, new THREE.SphereGeometry(0.033, 8, 8), eyeMat, [0.085, 1.17, 0.215]);

  if (angryBrows) {
    addPart(g, new THREE.BoxGeometry(0.11, 0.026, 0.04), eyeMat, [-0.085, 1.23, 0.23], [0, 0, -0.38]);
    addPart(g, new THREE.BoxGeometry(0.11, 0.026, 0.04), eyeMat, [0.085, 1.23, 0.23], [0, 0, 0.38]);
  }
  if (hasMustache) {
    addPart(g, new THREE.BoxGeometry(0.14, 0.03, 0.04), eyeMat, [-0.05, 1.07, 0.23], [0, 0, 0.2]);
    addPart(g, new THREE.BoxGeometry(0.14, 0.03, 0.04), eyeMat, [0.05, 1.07, 0.23], [0, 0, -0.2]);
  }

  if (hat === 'futou') {
    // 优雅收尖的 2.8m 宋朝平翅黑纱襥头
    const hatMat = makeToonMat(0x1f1a18, { roughness: 0.42 });
    const goldMat = makeToonMat(SONG_PALETTE.gold, { metalness: 0.45 });
    addPart(g, new THREE.CylinderGeometry(0.21, 0.25, 0.24, 14), hatMat, [0, 1.35, 0]);
    const wings = new THREE.Group();
    wings.position.set(0, 1.33, -0.02);
    addPart(wings, new THREE.BoxGeometry(2.7, 0.05, 0.16), hatMat, [0, 0, 0]);
    addPart(wings, new THREE.ConeGeometry(0.08, 0.18, 6), goldMat, [-1.4, 0, 0], [0, 0, Math.PI / 2]);
    addPart(wings, new THREE.ConeGeometry(0.08, 0.18, 6), goldMat, [1.4, 0, 0], [0, 0, -Math.PI / 2]);
    g.add(wings);
    g.userData.wings = wings;
  } else if (hat === 'turban') {
    addPart(g, new THREE.CylinderGeometry(0.21, 0.245, 0.17, 14), makeToonMat(0x364452), [0, 1.34, 0]);
  } else if (hat === 'cook') {
    addPart(g, new THREE.SphereGeometry(0.14, 10, 10), makeToonMat(0x2a211d), [0, 1.38, -0.05]);
    addPart(g, new THREE.TorusGeometry(0.21, 0.045, 8, 16), makeToonMat(0xd96b52), [0, 1.28, 0], [Math.PI / 2, 0, 0]);
    // 围裙前片
    addPart(g, new THREE.BoxGeometry(0.36, 0.52, 0.12), makeToonMat(0xf2e4cc), [0, 0.45, 0.26]);
  } else if (hat === 'scholar') {
    // 宋代四方平定巾 + 儒雅白须
    addPart(g, new THREE.BoxGeometry(0.38, 0.23, 0.36), makeToonMat(0x2c3847), [0, 1.39, 0]);
    addPart(g, new THREE.ConeGeometry(0.065, 0.24, 8), makeToonMat(0xdad5cc), [0, 0.96, 0.21], [Math.PI, 0, 0]);
  }
  return g;
}

const GLYPH_FOR_KIND = {
  steamer: 'charge-up',
  waiter: 'move-lr',
  pulley: 'charge-up',
  kettle: 'charge-up',
  cuju: 'charge-up',
  acrobat: 'move-lr',
  drum: 'wave',
  official: 'tilt-arc',
  lantern: 'move-4',
};

/** 根据类型创建高精度可附身宋代器物/角色 3D 模型 */
export function createVesselMesh(kind) {
  const group = new THREE.Group();
  const woodTex = createWoodTexture('#7c4b2e', '#4d2914', 4);
  const bambooTex = createBambooWeaveTexture();

  // 双层旋转朱砂/金印瞄准环
  const outerRingMat = makeToonMat(SONG_PALETTE.gold, {
    emissive: SONG_PALETTE.gold,
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
  });
  const innerRingMat = makeToonMat(SONG_PALETTE.cinnabar, {
    emissive: SONG_PALETTE.cinnabar,
    emissiveIntensity: 0.55,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
  });
  const highlightRing = new THREE.Mesh(new THREE.RingGeometry(0.84, 1.02, 24), outerRingMat);
  highlightRing.position.set(0, 0.6, -0.24);
  const innerRing = new THREE.Mesh(new THREE.RingGeometry(0.66, 0.78, 24), innerRingMat);
  innerRing.position.set(0, 0.6, -0.2);
  group.add(highlightRing, innerRing);
  group.userData.highlightRing = highlightRing;
  group.userData.innerRing = innerRing;
  group.userData.ringMat = outerRingMat;
  group.userData.innerRingMat = innerRingMat;

  // 极简前卫 3D 空间引导毛笔符号（操作后自动淡出）
  const glyphMat = new THREE.SpriteMaterial({
    map: createDiegeticGlyphTexture(GLYPH_FOR_KIND[kind] || 'move-lr'),
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const glyphSprite = new THREE.Sprite(glyphMat);
  glyphSprite.scale.set(1.2, 1.2, 1);
  group.add(glyphSprite);
  group.userData.glyphSprite = glyphSprite;

  if (kind === 'steamer') {
    const brickMat = makeToonMat(SONG_PALETTE.terracotta, { roughness: 0.85 });
    const bambooMat = makeToonMat(0xffffff, { map: bambooTex, roughness: 0.72 });
    addPart(group, new THREE.BoxGeometry(1.55, 0.74, 1.15), brickMat, [0, 0.37, 0]);
    // 灶膛炭火口
    addPart(
      group,
      new THREE.SphereGeometry(0.24, 10, 8),
      makeToonMat(0xff6b21, { emissive: 0xff5a14, emissiveIntensity: 1.4 }),
      [0, 0.25, 0.52]
    );
    for (let i = 0; i < 3; i++) {
      addPart(group, new THREE.CylinderGeometry(0.62, 0.62, 0.32, 20), bambooMat, [0, 0.9 + i * 0.34, 0]);
      addPart(
        group,
        new THREE.TorusGeometry(0.635, 0.032, 8, 22),
        makeToonMat(SONG_PALETTE.timberDark),
        [0, 0.75 + i * 0.34, 0],
        [Math.PI / 2, 0, 0]
      );
    }
    const lid = addPart(
      group,
      new THREE.CylinderGeometry(0.42, 0.65, 0.22, 20),
      makeToonMat(0xd4b67d, { map: bambooTex }),
      [0, 1.86, 0]
    );
    group.userData.lid = lid;
    glyphSprite.position.set(0, 2.75, 0.5);
  } else if (kind === 'waiter') {
    const person = createSongPerson({ robeColor: 0x4b777c, hat: 'turban' });
    group.add(person);
    const tray = addPart(
      group,
      new THREE.BoxGeometry(1.82, 0.11, 0.88),
      makeToonMat(0xffffff, { map: woodTex }),
      [0, 1.59, 0.1]
    );
    addPart(tray, new THREE.BoxGeometry(1.86, 0.06, 0.92), makeToonMat(SONG_PALETTE.cinnabar), [0, 0.06, 0]);
    group.userData.tray = tray;
    glyphSprite.position.set(0, 2.55, 0.5);
  } else if (kind === 'pulley') {
    const basketMat = makeToonMat(0xffffff, { map: bambooTex, roughness: 0.72 });
    addPart(group, new THREE.BoxGeometry(1.68, 0.14, 1.02), basketMat, [0, 0, 0]);
    addPart(group, new THREE.BoxGeometry(1.68, 0.24, 0.08), basketMat, [0, 0.17, 0.47]);
    addPart(group, new THREE.BoxGeometry(1.68, 0.24, 0.08), basketMat, [0, 0.17, -0.47]);
    addPart(group, new THREE.BoxGeometry(0.08, 0.24, 1.0), basketMat, [-0.8, 0.17, 0]);
    addPart(group, new THREE.BoxGeometry(0.08, 0.24, 1.0), basketMat, [0.8, 0.17, 0]);
    // 顶部横梁与双吊绳
    const ropeMat = makeToonMat(0x8c7350);
    addPart(group, new THREE.CylinderGeometry(0.032, 0.032, 5.2, 6), ropeMat, [-0.74, 2.6, 0]);
    addPart(group, new THREE.CylinderGeometry(0.032, 0.032, 5.2, 6), ropeMat, [0.74, 2.6, 0]);
    glyphSprite.position.set(0, 1.35, 0.6);
  } else if (kind === 'kettle') {
    const copperMat = makeToonMat(0xd47e39, { roughness: 0.28, metalness: 0.6 });
    // 小炭炉底座
    addPart(group, new THREE.CylinderGeometry(0.56, 0.62, 0.26, 16), makeToonMat(0x4c433e), [0, 0.13, 0]);
    // 紫铜壶身
    const potProfile = [
      new THREE.Vector2(0.0, 0.24),
      new THREE.Vector2(0.5, 0.24),
      new THREE.Vector2(0.45, 0.78),
      new THREE.Vector2(0.24, 1.15),
      new THREE.Vector2(0.26, 1.3),
      new THREE.Vector2(0.0, 1.32),
    ];
    addPart(group, new THREE.LatheGeometry(potProfile, 20), copperMat, [0, 0, 0]);
    // S形弯长嘴（TubeGeometry）
    const spoutCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.32, 0.56, 0),
      new THREE.Vector3(0.62, 0.74, 0),
      new THREE.Vector3(0.74, 1.12, 0),
      new THREE.Vector3(0.9, 1.24, 0),
    ]);
    addPart(group, new THREE.TubeGeometry(spoutCurve, 14, 0.068, 8, false), copperMat);
    addPart(group, new THREE.TorusGeometry(0.28, 0.045, 8, 16, Math.PI), copperMat, [-0.36, 0.78, 0], [0, 0, Math.PI / 2]);

    // 沸水横向蒸汽喷射锥（初始隐藏）
    const steamConeMat = makeToonMat(0xfff5e4, {
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    const steamCone = new THREE.Mesh(new THREE.ConeGeometry(0.65, 3.2, 12, 1, true), steamConeMat);
    steamCone.position.set(1.9, 1.25, 0);
    steamCone.rotation.z = -Math.PI / 2;
    group.add(steamCone);
    group.userData.steamCone = steamCone;
    glyphSprite.position.set(0, 2.05, 0.5);
  } else if (kind === 'cuju') {
    const ball = addPart(
      group,
      new THREE.SphereGeometry(0.56, 20, 16),
      makeToonMat(0xffffff, { map: createCujuLeatherTexture(), roughness: 0.58 }),
      [0, 0.56, 0]
    );
    group.userData.ball = ball;
    glyphSprite.position.set(0, 1.75, 0.5);
  } else if (kind === 'acrobat') {
    const person = createSongPerson({ robeColor: 0xc24938, hat: 'turban', sleeveStyle: 'wide' });
    group.add(person);
    const pole = addPart(
      group,
      new THREE.CylinderGeometry(0.048, 0.062, 1.38, 10),
      makeToonMat(SONG_PALETTE.bamboo),
      [0, 1.94, 0]
    );
    const pad = addPart(
      pole,
      new THREE.CylinderGeometry(0.78, 0.44, 0.14, 18),
      makeToonMat(SONG_PALETTE.gold, { metalness: 0.35 }),
      [0, 0.68, 0]
    );
    group.userData.pad = pad;
    glyphSprite.position.set(0, 3.35, 0.5);
  } else if (kind === 'drum') {
    // 雕木鼓架 + 铜钉红漆大鼓 + 悬停鼓槌 + 3D 扩张声波圈
    addPart(group, new THREE.BoxGeometry(1.18, 0.72, 0.84), makeToonMat(0xffffff, { map: woodTex }), [0, 0.36, 0]);
    const drumBody = addPart(
      group,
      new THREE.CylinderGeometry(0.65, 0.65, 0.72, 22),
      makeToonMat(SONG_PALETTE.cinnabar),
      [0, 1.0, 0],
      [Math.PI / 2, 0, 0]
    );
    addPart(drumBody, new THREE.CylinderGeometry(0.58, 0.58, 0.76, 22), makeToonMat(0xf4e4c1), [0, 0, 0]);
    const mallet = addPart(
      group,
      new THREE.CylinderGeometry(0.035, 0.035, 0.72, 8),
      makeToonMat(SONG_PALETTE.timberWarm),
      [0.45, 1.55, 0.45],
      [0, 0, 0.55]
    );
    addPart(mallet, new THREE.SphereGeometry(0.11, 10, 10), makeToonMat(SONG_PALETTE.gold), [0, 0.36, 0]);
    group.userData.mallet = mallet;

    const shockRing = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 0.96, 32),
      makeToonMat(SONG_PALETTE.gold, {
        emissive: SONG_PALETTE.gold,
        emissiveIntensity: 0.9,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
      })
    );
    shockRing.position.set(0, 1.0, 0.45);
    group.add(shockRing);
    group.userData.shockRing = shockRing;
    glyphSprite.position.set(0, 2.35, 0.5);
  } else if (kind === 'official') {
    const person = createSongPerson({
      robeColor: 0x6b3252,
      hat: 'futou',
      scale: 1.08,
      hasMustache: true,
      sleeveStyle: 'wide',
    });
    group.add(person);
    group.userData.person = person;
    glyphSprite.position.set(0, 2.45, 0.5);
  } else if (kind === 'lantern') {
    // 六角红木走马灯：内嵌持续旋转的奔马剪影纸筒
    const frameMat = makeToonMat(SONG_PALETTE.timberDark);
    const outerSilk = makeToonMat(0xffdf99, {
      map: createLanternSilkTexture('blossom'),
      emissive: 0xff8c24,
      emissiveIntensity: 0.7,
      transparent: true,
      opacity: 0.88,
    });
    addPart(group, new THREE.CylinderGeometry(0.46, 0.46, 0.92, 6), outerSilk, [0, 0.58, 0]);
    const innerCylinder = addPart(
      group,
      new THREE.CylinderGeometry(0.36, 0.36, 0.76, 16, 1, true),
      makeToonMat(0xffffff, {
        map: createLanternSilkTexture('horse'),
        emissive: 0xffb347,
        emissiveIntensity: 0.85,
        side: THREE.DoubleSide,
      }),
      [0, 0.58, 0]
    );
    addPart(group, new THREE.CylinderGeometry(0.56, 0.56, 0.11, 6), frameMat, [0, 1.08, 0]);
    addPart(group, new THREE.CylinderGeometry(0.56, 0.56, 0.11, 6), frameMat, [0, 0.08, 0]);
    addPart(group, new THREE.ConeGeometry(0.18, 0.2, 6), makeToonMat(SONG_PALETTE.gold), [0, 1.23, 0]);

    const lanternHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createSteamPuffTexture(),
        color: 0xffb84d,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    lanternHalo.scale.set(2.8, 2.8, 1);
    lanternHalo.position.set(0, 0.58, 0.2);
    group.add(lanternHalo);
    group.userData.innerCylinder = innerCylinder;
    glyphSprite.position.set(0, 1.95, 0.5);
  }

  return group;
}

/** 打造重要剧情 NPC：1F厨娘、1F/2F带视野锥和眩晕星的掌柜、3F寒窗老秀才 */
export function createStoryNpcMesh(role) {
  if (role === 'cook') {
    const g = createSongPerson({ robeColor: 0xd97d54, hat: 'cook', scale: 1.12 });
    const ladle = addPart(
      g,
      new THREE.CylinderGeometry(0.03, 0.03, 0.92, 8),
      makeToonMat(SONG_PALETTE.timberWarm),
      [0.35, 0.82, 0.22],
      [0, 0, -0.4]
    );
    g.userData.ladle = ladle;
    return g;
  }

  if (role === 'manager') {
    const g = createSongPerson({
      robeColor: 0x3b2d4a,
      hat: 'turban',
      scale: 1.08,
      angryBrows: true,
      hasMustache: true,
    });
    // 金算盘
    addPart(g, new THREE.BoxGeometry(0.52, 0.32, 0.09), makeToonMat(SONG_PALETTE.gold, { metalness: 0.45 }), [0.36, 0.72, 0.24]);

    // 地面前向半透明朱红警戒扇区
    const visionGeo = new THREE.CircleGeometry(2.6, 20, -0.45, 0.9);
    const visionMat = new THREE.MeshBasicMaterial({
      color: SONG_PALETTE.cinnabar,
      transparent: true,
      opacity: 0.26,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const visionCone = new THREE.Mesh(visionGeo, visionMat);
    visionCone.rotation.x = -Math.PI / 2;
    visionCone.position.set(0, 0.05, 0);
    g.add(visionCone);
    g.userData.visionCone = visionCone;

    // 发现菜碗时的动态“！”警示符
    const alertSigil = new THREE.Group();
    alertSigil.position.set(0, 1.85, 0.2);
    alertSigil.visible = false;
    addPart(alertSigil, new THREE.BoxGeometry(0.11, 0.36, 0.08), makeToonMat(SONG_PALETTE.cinnabar, { emissive: 0xff3b24, emissiveIntensity: 0.8 }), [0, 0.16, 0], [0, 0, 0], false);
    addPart(alertSigil, new THREE.SphereGeometry(0.075, 8, 8), makeToonMat(SONG_PALETTE.cinnabar, { emissive: 0xff3b24, emissiveIntensity: 0.8 }), [0, -0.1, 0], [0, 0, 0], false);
    g.add(alertSigil);
    g.userData.alertSigil = alertSigil;

    // 晕眩时绕圈旋转的 3 颗金色星星
    const stunStars = new THREE.Group();
    stunStars.position.set(0, 1.72, 0);
    stunStars.visible = false;
    const starMat = makeToonMat(SONG_PALETTE.gold, { emissive: 0xffcc44, emissiveIntensity: 0.9 });
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2;
      addPart(stunStars, new THREE.OctahedronGeometry(0.1, 0), starMat, [Math.cos(ang) * 0.42, 0, Math.sin(ang) * 0.42], [0, 0, 0], false);
    }
    g.add(stunStars);
    g.userData.stunStars = stunStars;

    return g;
  }

  if (role === 'scholar') {
    const g = new THREE.Group();
    const woodTex = createWoodTexture('#73442c', '#452414', 3);
    const deskMat = makeToonMat(0xffffff, { map: woodTex });
    addPart(g, new THREE.BoxGeometry(2.05, 0.12, 1.05), deskMat, [0, 0.72, 0]);
    addPart(g, new THREE.BoxGeometry(0.12, 0.72, 0.85), deskMat, [-0.82, 0.36, 0]);
    addPart(g, new THREE.BoxGeometry(0.12, 0.72, 0.85), deskMat, [0.82, 0.36, 0]);

    // 五文钱盐水豆小碟 + 打包好的旧书包袱
    addPart(g, new THREE.CylinderGeometry(0.24, 0.16, 0.06, 14), makeToonMat(0xdcdcd5), [-0.38, 0.8, 0.18]);
    for (const [bx, bz] of [
      [-0.41, 0.19],
      [-0.33, 0.15],
      [-0.39, 0.12],
    ]) {
      addPart(g, new THREE.SphereGeometry(0.038, 6, 6), makeToonMat(0x769952), [bx, 0.83, bz]);
    }
    addPart(g, new THREE.SphereGeometry(0.28, 12, 10), makeToonMat(0x46586b), [-0.74, 0.97, -0.15]);

    // 桌上摇曳的小油灯（送达时瞬间亮暖！）
    addPart(g, new THREE.CylinderGeometry(0.08, 0.13, 0.12, 12), makeToonMat(0x524840), [0.42, 0.84, 0.25]);
    const oilLampFlame = addPart(
      g,
      new THREE.ConeGeometry(0.055, 0.16, 8),
      makeToonMat(0xffbd59, { emissive: 0xff8c24, emissiveIntensity: 1.1 }),
      [0.42, 0.96, 0.25],
      [0, 0, 0],
      false
    );
    const oilLampHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createSteamPuffTexture(),
        color: 0xffae47,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    oilLampHalo.scale.set(1.6, 1.6, 1);
    oilLampHalo.position.set(0.42, 1.05, 0.32);
    g.add(oilLampHalo);
    const oilLampLight = {
      _i: 0.75,
      get intensity() {
        return this._i;
      },
      set intensity(v) {
        this._i = v;
        oilLampHalo.material.opacity = Math.min(0.95, v * 0.28);
        oilLampHalo.scale.setScalar(1.1 + v * 0.45);
      },
    };

    const person = createSongPerson({ robeColor: 0x3b526b, hat: 'scholar', scale: 1.0, sleeveStyle: 'wide' });
    person.position.set(0.52, 0, -0.22);
    person.rotation.y = -0.45;
    g.add(person);

    g.userData.scholar = person;
    g.userData.oilLampFlame = oilLampFlame;
    g.userData.oilLampLight = oilLampLight;
    return g;
  }

  return new THREE.Group();
}
