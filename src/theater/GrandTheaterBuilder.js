import * as THREE from 'three';
import { SONG_PALETTE } from '../config/songPalette.js';
import { makeToonMat } from '../world/SongPropsBuilder.js';
import {
  createDiegeticGlyphTexture,
  createLanternSilkTexture,
  createSteamPuffTexture,
  createWoodTexture,
} from '../world/ProceduralTextures.js';

function attachRigIndicators(group, glyphKind, ringY = 0, glyphY = 2.4, scale = 1.35) {
  const outerRingMat = makeToonMat(SONG_PALETTE.gold, {
    emissive: SONG_PALETTE.gold,
    emissiveIntensity: 0.52,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
  });
  const innerRingMat = makeToonMat(SONG_PALETTE.cinnabar, {
    emissive: SONG_PALETTE.cinnabar,
    emissiveIntensity: 0.62,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
  });
  const highlightRing = new THREE.Mesh(new THREE.RingGeometry(1.15 * scale, 1.42 * scale, 24), outerRingMat);
  highlightRing.position.set(0, ringY, 0.7);
  const innerRing = new THREE.Mesh(new THREE.RingGeometry(0.88 * scale, 1.08 * scale, 24), innerRingMat);
  innerRing.position.set(0, ringY, 0.74);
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
  glyphSprite.scale.set(1.6, 1.6, 1);
  glyphSprite.position.set(0, glyphY, 0.85);
  group.add(glyphSprite);
  group.userData.glyphSprite = glyphSprite;
}

/**
 * 构建百年老瓦舍大剧场（落雪穹顶、136m 戏台、88 席看台百姓剪影、5 座可附身屏外巨物机关、终局孔明灯池）
 */
export function buildGrandTheater(scene) {
  const root = new THREE.Group();
  root.visible = false;

  const timberDark = makeToonMat(0xffffff, {
    map: createWoodTexture('#382218', '#1f120b', 6, [6, 2]),
    roughness: 0.85,
  });
  const timberWarm = makeToonMat(0xffffff, {
    map: createWoodTexture('#5e3723', '#361c10', 5, [4, 1]),
    roughness: 0.78,
  });

  // 1) 剧场宏大木舞台、后幕墙、穹顶横梁与侧翼后台
  const stageDeck = new THREE.Mesh(new THREE.BoxGeometry(142, 1.4, 38), timberDark);
  stageDeck.position.set(0, -2.35, 3);
  stageDeck.receiveShadow = true;
  root.add(stageDeck);

  const apronTrim = new THREE.Mesh(new THREE.BoxGeometry(142, 0.45, 0.7), makeToonMat(SONG_PALETTE.cinnabar));
  apronTrim.position.set(0, -1.75, 22.1);
  root.add(apronTrim);

  const theaterBackWall = new THREE.Mesh(
    new THREE.PlaneGeometry(165, 58),
    makeToonMat(0x131924, { roughness: 0.96 })
  );
  theaterBackWall.position.set(0, 18, -12.5);
  root.add(theaterBackWall);

  // 顶部宏大雕木台口横梁 + 8 盏宫廷朱金大灯笼 + 两侧朱红台柱
  const topBeamL = new THREE.Mesh(new THREE.BoxGeometry(58, 2.2, 18), timberDark);
  topBeamL.position.set(-44, 31.5, 2);
  const topBeamR = new THREE.Mesh(new THREE.BoxGeometry(58, 2.2, 18), timberDark);
  topBeamR.position.set(44, 31.5, 2);
  const prosceniumBeam = new THREE.Mesh(new THREE.BoxGeometry(136, 1.5, 2.4), timberWarm);
  prosceniumBeam.position.set(0, 32.0, 3.8);
  const prosceniumTrim = new THREE.Mesh(new THREE.BoxGeometry(136, 0.32, 2.6), makeToonMat(SONG_PALETTE.gold));
  prosceniumTrim.position.set(0, 31.18, 3.8);
  root.add(topBeamL, topBeamR, prosceniumBeam, prosceniumTrim);

  const prosceniumLanternMat = makeToonMat(0xff9c42, {
    map: createLanternSilkTexture('blossom'),
    emissive: 0xff701f,
    emissiveIntensity: 1.05,
  });
  for (let i = 0; i < 8; i++) {
    const lx = -46 + (i / 7) * 92;
    const pl = new THREE.Mesh(new THREE.SphereGeometry(0.68, 12, 10), prosceniumLanternMat);
    pl.scale.set(1.0, 1.25, 1.0);
    pl.position.set(lx, 29.85, 3.8);
    root.add(pl);
  }
  for (const side of [-1, 1]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(1.6, 35.5, 1.8), makeToonMat(SONG_PALETTE.cinnabar));
    col.position.set(side * 54.5, 15.5, 4.2);
    root.add(col);
  }

  // 左右侧台后台立柱与二楼 VIP 观戏包厢
  const vipLanternMats = [];
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(8, 36, 28), timberDark);
    wall.position.set(side * 65, 15, 2);
    root.add(wall);

    const balcony = new THREE.Mesh(new THREE.BoxGeometry(10, 0.8, 16), timberWarm);
    balcony.position.set(side * 57, 11.5, 10);
    root.add(balcony);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.4, 16), makeToonMat(SONG_PALETTE.cinnabar));
    rail.position.set(side * 52.2, 12.6, 10);
    root.add(rail);

    for (let i = 0; i < 3; i++) {
      const lMat = makeToonMat(0x473a32, {
        map: createLanternSilkTexture('blossom'),
        emissive: 0xff8a24,
        emissiveIntensity: 0.0,
      });
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.62, 10, 10), lMat);
      lantern.position.set(side * 52.5, 15.2, 4 + i * 5.2);
      root.add(lantern);
      vipLanternMats.push(lMat);
    }
  }

  // 2) 前景看台木长凳（4 排，不遮挡舞台中心）+ InstancedMesh 88 位看客剪影
  const benchPositions = [];
  for (let row = 0; row < 4; row++) {
    const y = -6.8 - row * 1.15;
    const z = 25.5 + row * 3.8;
    const bench = new THREE.Mesh(new THREE.BoxGeometry(92 + row * 6, 0.55, 1.4), timberDark);
    bench.position.set(0, y - 0.65, z);
    root.add(bench);
    const countInRow = 22;
    for (let c = 0; c < countInRow; c++) {
      const x = -43 + (c / (countInRow - 1)) * 86 + (row % 2) * 1.2;
      benchPositions.push({ x, y: y + 0.15, z, phase: row * 1.3 + c * 0.47 });
    }
  }

  const MAX_AUDIENCE = benchPositions.length; // 88
  const bodyGeo = new THREE.CylinderGeometry(0.42, 0.68, 1.65, 8);
  const headGeo = new THREE.SphereGeometry(0.38, 10, 8);
  const bodyMat = makeToonMat(0xffffff, { emissive: 0x26180f, emissiveIntensity: 0.22 });
  const headMat = makeToonMat(0xe8be9e, { emissive: 0x523118, emissiveIntensity: 0.18 });
  const bodyInst = new THREE.InstancedMesh(bodyGeo, bodyMat, MAX_AUDIENCE);
  const headInst = new THREE.InstancedMesh(headGeo, headMat, MAX_AUDIENCE);
  const robePalette = [0x34495e, 0x4b777c, 0x6b3252, 0x8f5b34, 0x733a2c, 0x3b4d42];
  const tmpColor = new THREE.Color();
  for (let i = 0; i < MAX_AUDIENCE; i++) {
    tmpColor.setHex(robePalette[(i * 7 + (i >> 3)) % robePalette.length]);
    bodyInst.setColorAt(i, tmpColor);
  }
  if (bodyInst.instanceColor) bodyInst.instanceColor.needsUpdate = true;
  bodyInst.count = 0;
  headInst.count = 0;
  root.add(bodyInst, headInst);

  // 3) 剧场穹顶漏雪粒子池（48 片雪花飘向漏风槽，将被大红帷幕挡住）
  const snowTex = createSteamPuffTexture();
  const snowParticles = [];
  for (let i = 0; i < 48; i++) {
    const sMat = new THREE.SpriteMaterial({
      map: snowTex,
      color: 0xd9eeff,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(sMat);
    sp.scale.set(0.45, 0.45, 1);
    const sx = (Math.random() - 0.5) * 24;
    const sy = 2 + Math.random() * 29;
    sp.position.set(sx, sy, (Math.random() - 0.5) * 4);
    root.add(sp);
    snowParticles.push({
      sprite: sp,
      offsetX: sx,
      y: sy,
      speedY: 2.2 + Math.random() * 2.0,
      phase: Math.random() * 6.28,
    });
  }

  // 4) 幕后大风箱横扫全场的可见银金风带
  const bellowsWindGroup = new THREE.Group();
  bellowsWindGroup.visible = false;
  for (let i = 0; i < 6; i++) {
    const rib = new THREE.Mesh(
      new THREE.BoxGeometry(96, 0.24, 0.35),
      makeToonMat(0xcdeaff, {
        emissive: 0x7ac3ff,
        emissiveIntensity: 0.75,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      })
    );
    rib.position.set(0, 3.5 + i * 3.1, 2.2);
    bellowsWindGroup.add(rib);
  }
  root.add(bellowsWindGroup);

  // 5) 终局满堂飞升孔明灯池（90 盏）
  const finaleLanterns = [];
  const flMat = makeToonMat(0xffd275, {
    map: createLanternSilkTexture('blossom'),
    emissive: 0xff8c24,
    emissiveIntensity: 1.35,
  });
  for (let i = 0; i < 90; i++) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.56, 6), flMat);
    l.position.set((Math.random() - 0.5) * 96, -1 + Math.random() * 6, (Math.random() - 0.5) * 14);
    l.visible = false;
    root.add(l);
    finaleLanterns.push({
      mesh: l,
      baseX: l.position.x,
      speedY: 3.2 + Math.random() * 3.8,
      phase: Math.random() * 6.28,
    });
  }

  // 6) 剧场暖光照明（拉远揭晓后随看客与屏风暖度渐亮，省去两侧局部 PointLight 开销）
  const theaterFillLight = new THREE.PointLight(0xffb56b, 0.0, 175);
  theaterFillLight.position.set(0, 18, 38);
  root.add(theaterFillLight);

  // ========== 5 座可附身屏外大剧场巨物机关 ==========
  const outerRigs = [];

  // A) 台前大红丝绒帷幕 (rig-curtain, Wave 1+)
  {
    const g = new THREE.Group();
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 25.0, 10), makeToonMat(SONG_PALETTE.gold));
    rod.rotation.z = Math.PI / 2;
    rod.position.set(0, 1.4, 0);
    const clothMat = makeToonMat(0xa8251e, { roughness: 0.78, side: THREE.DoubleSide });
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(24.0, 3.2, 0.5), clothMat);
    cloth.position.set(0, -0.1, 0);
    const fringe = new THREE.Mesh(new THREE.BoxGeometry(24.2, 0.32, 0.58), makeToonMat(SONG_PALETTE.gold));
    fringe.position.set(0, -1.7, 0);
    g.add(rod, cloth, fringe);
    attachRigIndicators(g, 'move-lr', 0, 2.5, 1.5);
    g.position.set(-16.5, 25.0, 2.8);
    root.add(g);
    outerRigs.push({
      id: 'rig-curtain',
      leafId: 'outer',
      isOuterRig: true,
      waveRequired: 1,
      kind: 'outerCurtain',
      name: '台前大红帷幕',
      floor: 3,
      wx: -16.5,
      wy: 25.0,
      wz: 2.8,
      minX: -39.5,
      maxX: 39.5,
      minY: 25.0,
      maxY: 25.0,
      width: 24.0,
      height: 3.2,
      vx: 0,
      vy: 0,
      tilt: 0,
      actionPulse: 0,
      mesh: g,
    });
  }

  // B) 顶棚走马聚光暖灯 (rig-spotlight, Wave 1+)
  {
    const g = new THREE.Group();
    const lanternHousing = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.4, 1.9, 8),
      makeToonMat(SONG_PALETTE.gold, { emissive: 0xffa630, emissiveIntensity: 0.85 })
    );
    const beamConeMat = new THREE.MeshBasicMaterial({
      color: 0xffd97d,
      transparent: true,
      opacity: 0.075,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beamCone = new THREE.Mesh(new THREE.ConeGeometry(7.2, 26, 20, 1, true), beamConeMat);
    beamCone.position.set(0, -13.5, 0);
    const spotLight = new THREE.SpotLight(0xffcb6b, 6.5, 42, 0.42, 0.6, 1.1);
    spotLight.position.set(0, -0.6, 1.2);
    const spotTarget = new THREE.Object3D();
    spotTarget.position.set(0, -20, 0);
    g.add(lanternHousing, beamCone, spotLight, spotTarget);
    spotLight.target = spotTarget;
    g.userData.beamCone = beamCone;
    g.userData.spotLight = spotLight;
    attachRigIndicators(g, 'move-lr', 0, 2.4, 1.4);
    g.position.set(-24.0, 28.4, 3.2);
    root.add(g);
    outerRigs.push({
      id: 'rig-spotlight',
      leafId: 'outer',
      isOuterRig: true,
      waveRequired: 1,
      kind: 'outerSpotlight',
      name: '顶棚聚光暖灯',
      floor: 3,
      wx: -24.0,
      wy: 28.4,
      wz: 3.2,
      minX: -40.5,
      maxX: 40.5,
      minY: 28.4,
      maxY: 28.4,
      width: 5.5,
      height: 2.2,
      flareTimer: 0,
      vx: 0,
      vy: 0,
      tilt: 0,
      actionPulse: 0,
      mesh: g,
    });
  }

  // C) 高空跨台大滑轮吊钩 (rig-pulley, Wave 2+)
  {
    const g = new THREE.Group();
    g.visible = false;
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.18, 8, 18), makeToonMat(SONG_PALETTE.gold));
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.4, 8), makeToonMat(0xa88454));
    rope.position.set(0, -1.7, 0);
    const hook = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.28, 1.4),
      makeToonMat(SONG_PALETTE.cinnabar, { emissive: 0x701c12, emissiveIntensity: 0.45 })
    );
    hook.position.set(0, -3.3, 0);
    g.add(wheel, rope, hook);
    attachRigIndicators(g, 'move-lr', -1.8, 2.0, 1.35);
    g.position.set(0, 26.2, 0.5);
    root.add(g);
    outerRigs.push({
      id: 'rig-pulley',
      leafId: 'outer',
      isOuterRig: true,
      waveRequired: 2,
      kind: 'outerPulley',
      name: '高空跨台大滑轮',
      floor: 3,
      wx: 0,
      wy: 26.2,
      wz: 0.5,
      minX: -41.5,
      maxX: 41.5,
      minY: 21.5,
      maxY: 26.2,
      width: 3.2,
      height: 1.5,
      vx: 0,
      vy: 0,
      tilt: 0,
      actionPulse: 0,
      mesh: g,
    });
  }

  // D) 台前醒木巨鼓 (rig-wardrum, Wave 2+)
  {
    const g = new THREE.Group();
    g.visible = false;
    const stand = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.5, 2.0), timberWarm);
    stand.position.set(0, 0.75, 0);
    const drumBody = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 1.75, 1.8, 24),
      makeToonMat(SONG_PALETTE.cinnabar)
    );
    drumBody.rotation.x = Math.PI / 2;
    drumBody.position.set(0, 2.1, 0);
    const drumSkin = new THREE.Mesh(
      new THREE.CylinderGeometry(1.56, 1.56, 1.88, 24),
      makeToonMat(0xf5e5c4)
    );
    drumSkin.rotation.x = Math.PI / 2;
    drumSkin.position.set(0, 2.1, 0);
    const shockRing = new THREE.Mesh(
      new THREE.RingGeometry(1.8, 2.4, 36),
      makeToonMat(SONG_PALETTE.gold, {
        emissive: SONG_PALETTE.gold,
        emissiveIntensity: 0.95,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
      })
    );
    shockRing.position.set(0, 2.1, 1.1);
    const awakenHalo = new THREE.Mesh(
      new THREE.TorusGeometry(2.35, 0.08, 8, 32),
      makeToonMat(SONG_PALETTE.gold, {
        emissive: SONG_PALETTE.amberGlow,
        emissiveIntensity: 0.9,
        transparent: true,
        opacity: 0.72,
      })
    );
    awakenHalo.position.set(0, 2.1, 1.0);
    g.add(stand, drumBody, drumSkin, shockRing, awakenHalo);
    g.userData.shockRing = shockRing;
    g.userData.awakenHalo = awakenHalo;
    attachRigIndicators(g, 'wave', 2.1, 4.3, 1.65);
    g.position.set(0, -1.7, 6.8);
    root.add(g);
    outerRigs.push({
      id: 'rig-wardrum',
      leafId: 'outer',
      isOuterRig: true,
      waveRequired: 2,
      kind: 'outerWarDrum',
      name: '台前醒木巨鼓',
      floor: 1,
      wx: 0,
      wy: -1.7,
      wz: 6.8,
      minX: 0,
      maxX: 0,
      minY: -1.7,
      maxY: -1.7,
      width: 3.6,
      height: 3.8,
      shockTimer: 0,
      vx: 0,
      vy: 0,
      tilt: 0,
      actionPulse: 0,
      mesh: g,
    });
  }

  // E) 后台木制大风箱 (rig-bellows, Wave 2+)
  {
    const g = new THREE.Group();
    g.visible = false;
    const box = new THREE.Mesh(new THREE.BoxGeometry(3.4, 4.2, 2.6), timberWarm);
    const nozzle = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.4, 12), makeToonMat(SONG_PALETTE.gold));
    nozzle.rotation.z = -Math.PI / 2;
    nozzle.position.set(2.5, 0, 0);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 3.6, 8), makeToonMat(SONG_PALETTE.cinnabar));
    handle.position.set(-2.1, 0.8, 0.6);
    handle.rotation.z = 0.4;
    g.add(box, nozzle, handle);
    g.userData.handle = handle;
    attachRigIndicators(g, 'wave', 0.2, 3.4, 1.6);
    g.position.set(-51.5, 7.6, 1.8);
    root.add(g);
    outerRigs.push({
      id: 'rig-bellows',
      leafId: 'outer',
      isOuterRig: true,
      waveRequired: 2,
      kind: 'outerBellows',
      name: '后台木风箱',
      floor: 2,
      wx: -51.5,
      wy: 7.6,
      wz: 1.8,
      minX: -51.5,
      maxX: -51.5,
      minY: 7.6,
      maxY: 7.6,
      width: 4.2,
      height: 4.2,
      galeTimer: 0,
      vx: 0,
      vy: 0,
      tilt: 0,
      actionPulse: 0,
      mesh: g,
    });
  }

  scene.add(root);

  const dummy = new THREE.Object3D();

  return {
    root,
    outerRigs,
    snowParticles,
    bellowsWindGroup,
    finaleLanterns,
    vipLanternMats,
    theaterFillLight,
    maxAudience: MAX_AUDIENCE,
    setAudienceCount(count, elapsed, cheerBoost = 0) {
      const clamped = Math.max(0, Math.min(MAX_AUDIENCE, Math.round(count)));
      bodyInst.count = clamped;
      headInst.count = clamped;
      for (let i = 0; i < clamped; i++) {
        const bp = benchPositions[i];
        const sc = 0.88 + (i % 5) * 0.05;
        const hop = Math.abs(Math.sin(elapsed * (3.8 + cheerBoost * 4.5) + bp.phase)) * (0.08 + cheerBoost * 0.42);
        dummy.position.set(bp.x, bp.y + hop, bp.z);
        dummy.rotation.set(0, Math.sin(elapsed * 1.4 + bp.phase) * 0.08, 0);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        bodyInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(bp.x, bp.y + 1.08 * sc + hop, bp.z);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        headInst.setMatrixAt(i, dummy.matrix);
      }
      bodyInst.instanceMatrix.needsUpdate = true;
      headInst.instanceMatrix.needsUpdate = true;
    },
    setVipLanternWarmth(t) {
      const k = THREE.MathUtils.clamp(t, 0, 1);
      for (const m of vipLanternMats) {
        m.emissiveIntensity = k * 1.35;
        m.color.setHex(k > 0.3 ? 0xffcb66 : 0x473a32);
      }
    },
  };
}
