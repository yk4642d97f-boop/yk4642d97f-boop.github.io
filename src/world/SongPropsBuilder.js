import * as THREE from 'three';
import { SONG_PALETTE } from '../config/songPalette.js';
import { KP, PAT, PROJ, Sculptor, kitMaterial, createKitMaterial } from '../art/ClayKit.js';
import * as D from '../art/Decor.js';
import { figure, futouWings } from '../art/Figures.js';
import {
  createBrushRingTexture,
  createDiegeticGlyphTexture,
  createLanternSilkTexture,
  createSteamPuffTexture,
} from './ProceduralTextures.js';

/** 兼容旧代码：风格化陶土材质 */
import { makeToonMat } from './ClayMaterial.js';
export { makeToonMat };

const M = () => kitMaterial();

/**
 * 给可附身器物挂上"朱砂金笔圈"瞄准环 + 无字导引符（剧场三折 / 屏外机关也复用）
 */
export function attachIndicators(group, glyphKind, { ringY = 0.6, ringZ = -0.24, ringScale = 1, glyphY = 2.2, glyphZ = 0.5, glyphScale = 1.2 } = {}) {
  const outerRingMat = new THREE.MeshBasicMaterial({
    map: createBrushRingTexture('outer'),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const innerRingMat = new THREE.MeshBasicMaterial({
    map: createBrushRingTexture('inner'),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const highlightRing = new THREE.Mesh(new THREE.PlaneGeometry(2.3 * ringScale, 2.3 * ringScale), outerRingMat);
  highlightRing.position.set(0, ringY, ringZ);
  const innerRing = new THREE.Mesh(new THREE.PlaneGeometry(1.7 * ringScale, 1.7 * ringScale), innerRingMat);
  innerRing.position.set(0, ringY, ringZ + 0.04);
  highlightRing.renderOrder = 2;
  innerRing.renderOrder = 2;
  group.add(highlightRing, innerRing);
  group.userData.highlightRing = highlightRing;
  group.userData.innerRing = innerRing;
  group.userData.ringMat = outerRingMat;
  group.userData.innerRingMat = innerRingMat;

  const glyphMat = new THREE.SpriteMaterial({
    map: createDiegeticGlyphTexture(glyphKind),
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const glyphSprite = new THREE.Sprite(glyphMat);
  glyphSprite.scale.set(glyphScale, glyphScale, 1);
  glyphSprite.position.set(0, glyphY, glyphZ);
  group.add(glyphSprite);
  group.userData.glyphSprite = glyphSprite;
}

function haloSprite(color, scale, opacity = 0.45) {
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createSteamPuffTexture(),
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  sp.scale.set(scale, scale, 1);
  return sp;
}

// ===========================================================================
// 主角：青瓷莲瓣温碗 + 蟹酿橙
// ===========================================================================
export function createDishMesh() {
  const group = new THREE.Group();
  const S = new Sculptor();
  const celadon = { color: 0x8fdcc6, color2: 0x67c2ab, pat: PAT.STRIPE_U, patScale: 14, rough: 0.22, seg: 32 };
  // 托盏
  S.lathe([[0, 0], [0.42, 0], [0.47, 0.03], [0.72, 0.07], [0.76, 0.1], [0.7, 0.11], [0.4, 0.08], [0, 0.07]], { ...celadon, patScale: 18 }, [0, -0.33, 0]);
  // 莲瓣碗
  S.lathe(
    [
      [0.0, 0.0],
      [0.24, 0.0],
      [0.28, 0.06],
      [0.42, 0.14],
      [0.56, 0.28],
      [0.63, 0.48],
      [0.6, 0.51],
      [0.54, 0.5],
      [0.47, 0.32],
      [0.33, 0.21],
      [0.0, 0.19],
    ],
    celadon,
    [0, -0.22, 0]
  );
  S.torus(0.615, 0.032, { color: KP.gold, metal: 0.6, rough: 0.28, tseg: 36, rseg: 8 }, [0, 0.29, 0], [Math.PI / 2, 0, 0]);
  S.puck(0.46, 0.05, { color: 0xf6b844, glow: 0.5, rough: 0.35, seg: 24 }, [0, 0.15, 0]);
  group.add(S.build(M(), { name: 'dish-bowl' }));

  const orangeMat = createKitMaterial({ emissive: 0xff7a1a, emissiveIntensity: 0.38, name: 'dish-orange' });
  const peel = { color: KP.orange, color2: 0xe56f1c, pat: PAT.SPRINKLE, patScale: 16, rough: 0.42, ws: 24, hs: 18 };
  const O = new Sculptor();
  O.sphere(0.35, peel, [0, 0.28, 0], null, [1, 0.94, 1]);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    O.sphere(0.07, { color: 0xffc04a, glow: 0.6, ws: 8, hs: 6 }, [Math.cos(a) * 0.14 + 0.02, 0.57, Math.sin(a) * 0.12]);
  }
  group.add(O.build(orangeMat, { name: 'dish-orange' }));

  const lid = new THREE.Group();
  lid.position.set(0.05, 0.56, 0);
  lid.rotation.z = -0.22;
  const L = new Sculptor();
  L.sphere(0.28, { ...peel, thetaLength: Math.PI * 0.42 }, [0, -0.09, 0]);
  L.cyl(0.025, 0.035, 0.12, { color: 0x5a7a2e, seg: 8 }, [0, 0.21, 0]);
  L.sphere(0.11, { color: KP.leaf, color2: KP.greenDeep, pat: PAT.STRIPE_U, patScale: 1, ws: 10, hs: 6 }, [0.1, 0.22, 0.02], [0, 0, -0.5], [1.3, 0.25, 0.65]);
  lid.add(L.build(orangeMat, { name: 'dish-lid' }));
  group.add(lid);

  const halo = haloSprite(0xffb347, 2.1, 0.42);
  halo.position.set(0, 0.35, -0.1);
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

// ===========================================================================
// 可附身器物
// ===========================================================================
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

function personGroup(opts, { scale = 1 } = {}) {
  const g = new THREE.Group();
  const S = new Sculptor();
  const anchors = figure(S, opts);
  g.add(S.build(M(), { name: 'figure' }));
  g.scale.setScalar(scale);
  g.userData.anchors = anchors;
  return g;
}

export function createVesselMesh(kind) {
  const group = new THREE.Group();
  const S = new Sculptor();

  if (kind === 'steamer') {
    attachIndicators(group, GLYPH_FOR_KIND[kind], { ringY: 1.0, glyphY: 2.85 });
    S.box(1.62, 0.8, 1.22, { r: 0.12, color: KP.terracotta, color2: 0xf3d7b4, pat: PAT.BRICK, patScale: 4, aspect: 1.6, rough: 0.85 }, [0, 0.4, 0]);
    S.box(1.68, 0.12, 1.28, { r: 0.05, color: KP.white, color2: KP.cobalt, pat: PAT.CHECKER, patScale: 2, aspect: 7 }, [0, 0.78, 0]);
    S.box(0.56, 0.4, 0.06, { r: 0.05, color: 0x3a2420 }, [0, 0.3, 0.6]);
    S.torus(0.28, 0.05, { color: KP.coralDeep, arc: Math.PI, tseg: 12 }, [0, 0.5, 0.63]);
    for (let k = 0; k < 5; k++) S.sphere(0.075, { color: 0xff8a2a, glow: 1.6, ws: 8, hs: 6 }, [-0.18 + k * 0.09, 0.2 + (k % 2) * 0.05, 0.6]);
    for (let i = 0; i < 3; i++) {
      const y = 0.83 + i * 0.33;
      S.puck(0.64, 0.31, { color: KP.honey, color2: KP.woodDark, pat: PAT.WEAVE, patScale: 2.2, aspect: 7, rough: 0.82, seg: 28, bevel: 0.04 }, [0, y + 0.155, 0]);
      S.torus(0.645, 0.035, { color: KP.woodDark, tseg: 28, rseg: 6 }, [0, y + 0.02, 0], [Math.PI / 2, 0, 0]);
      S.torus(0.645, 0.03, { color: KP.coral, tseg: 28, rseg: 6 }, [0, y + 0.29, 0], [Math.PI / 2, 0, 0]);
    }
    S.lathe([[0, 0], [0.67, 0], [0.67, 0.04], [0.52, 0.12], [0.24, 0.16], [0, 0.165]], { color: KP.honey, color2: KP.woodDark, pat: PAT.WEAVE, patScale: 4, aspect: 5, seg: 28 }, [0, 1.82, 0]);
    S.sphere(0.07, { color: KP.coral, ws: 10, hs: 8 }, [0, 1.99, 0]);
    // 侧挂的小锅铲与毛巾
    S.box(0.06, 0.5, 0.02, { r: 0.02, color: KP.woodDark }, [0.86, 0.5, 0.3], [0, 0, 0.15]);
    S.box(0.3, 0.42, 0.03, { r: 0.02, color: KP.white, color2: KP.cobalt, pat: PAT.GINGHAM, patScale: 4 }, [-0.83, 0.5, 0.2], [0, Math.PI / 2, 0]);
    group.add(S.build(M(), { name: 'steamer' }));
  } else if (kind === 'waiter') {
    attachIndicators(group, GLYPH_FOR_KIND[kind], { ringY: 0.95, glyphY: 2.6 });
    const person = personGroup({
      robe: KP.teal,
      robe2: KP.white,
      robePat: PAT.DOTS_SMALL,
      robePatScale: 10,
      sash: KP.coral,
      sash2: KP.butter,
      hat: 'kerchief',
      hatColor: KP.coral,
      hatColor2: KP.white,
      hairStyle: 'topknot',
      apron: KP.white,
      apron2: KP.cobalt,
      apronPat: PAT.STRIPE_U,
      arms: 'up',
      face: 'smile',
    });
    group.add(person);
    const tray = new THREE.Group();
    tray.position.set(0, 1.6, 0.06);
    const T = new Sculptor();
    T.box(1.82, 0.09, 0.88, { r: 0.04, color: KP.woodLight, color2: KP.woodDark, pat: PAT.PLANK, patScale: 3, proj: PROJ.TOP }, [0, 0, 0]);
    T.box(1.86, 0.08, 0.92, { r: 0.04, color: KP.coral }, [0, -0.05, 0]);
    for (const sx of [-1, 1]) T.box(0.06, 0.08, 0.88, { r: 0.025, color: KP.coral }, [sx * 0.91, 0.06, 0]);
    T.box(1.0, 0.012, 0.6, { r: 0.004, color: KP.white, color2: KP.cobalt, pat: PAT.GINGHAM, patScale: 3, aspect: 1.6 }, [0, 0.052, 0]);
    for (const cx of [-0.7, 0.72]) {
      T.push([cx, 0.05, 0.15]);
      D.bowl(T, { r: 0.1, color: KP.white, color2: KP.cobalt, patScale: 1 });
      T.pop();
    }
    tray.add(T.build(M(), { name: 'tray' }));
    group.add(tray);
    group.userData.tray = tray;
  } else if (kind === 'kettle') {
    attachIndicators(group, GLYPH_FOR_KIND[kind], { ringY: 0.75, glyphY: 2.15 });
    S.lathe([[0, 0], [0.5, 0], [0.56, 0.05], [0.58, 0.22], [0.5, 0.28], [0, 0.26]], { color: KP.terracotta, color2: KP.cream, pat: PAT.BANDS_V, patScale: 2, seg: 22 }, [0, 0, 0]);
    for (let k = 0; k < 6; k++) S.sphere(0.07, { color: 0xff7a2a, glow: 1.4, ws: 8, hs: 6 }, [Math.cos(k) * 0.25, 0.28, Math.sin(k) * 0.2]);
    const copper = { color: KP.copper, color2: KP.gold, pat: PAT.CENTER_BAND, aspect: 0.05, metal: 0.65, rough: 0.28, seg: 26 };
    S.lathe(
      [
        [0.0, 0.26],
        [0.38, 0.26],
        [0.48, 0.38],
        [0.5, 0.58],
        [0.42, 0.82],
        [0.22, 1.02],
        [0.16, 1.18],
        [0.2, 1.24],
        [0.22, 1.3],
        [0.0, 1.31],
      ],
      copper
    );
    S.sphere(0.06, { color: KP.gold, metal: 0.6, rough: 0.3, ws: 10, hs: 8 }, [0, 1.36, 0]);
    S.tube([[0.4, 0.55, 0], [0.62, 0.72, 0], [0.72, 1.0, 0], [0.88, 1.2, 0], [0.98, 1.24, 0]], 0.06, { color: KP.copper, metal: 0.6, rough: 0.3, rseg: 8, tseg: 22 });
    S.torus(0.26, 0.04, { color: KP.copper, metal: 0.6, rough: 0.3, arc: Math.PI, tseg: 16 }, [-0.4, 0.8, 0], [0, 0, Math.PI / 2]);
    group.add(S.build(M(), { name: 'kettle' }));
    const steamCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.65, 3.2, 14, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xfff8ec, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })
    );
    steamCone.position.set(1.9, 1.25, 0);
    steamCone.rotation.z = -Math.PI / 2;
    group.add(steamCone);
    group.userData.steamCone = steamCone;
  } else if (kind === 'pulley') {
    attachIndicators(group, GLYPH_FOR_KIND[kind], { ringY: 0.2, glyphY: 1.4, glyphZ: 0.6 });
    const weave = { color: KP.honey, color2: KP.woodDark, pat: PAT.WEAVE, patScale: 6, aspect: 3, rough: 0.85 };
    S.box(1.7, 0.12, 1.04, { r: 0.04, ...weave }, [0, 0, 0]);
    S.box(1.7, 0.26, 0.07, { r: 0.03, ...weave }, [0, 0.16, 0.49]);
    S.box(1.7, 0.26, 0.07, { r: 0.03, ...weave }, [0, 0.16, -0.49]);
    S.box(0.07, 0.26, 1.0, { r: 0.03, ...weave }, [-0.82, 0.16, 0]);
    S.box(0.07, 0.26, 1.0, { r: 0.03, ...weave }, [0.82, 0.16, 0]);
    S.box(1.78, 0.06, 1.1, { r: 0.025, color: KP.coral }, [0, 0.3, 0]);
    for (const sx of [-1, 1]) {
      S.cyl(0.03, 0.03, 5.2, { color: 0xb08a5a, seg: 6 }, [sx * 0.74, 2.9, 0]);
      S.torus(0.07, 0.02, { color: KP.gold, metal: 0.5, tseg: 10 }, [sx * 0.74, 0.34, 0]);
    }
    S.sphere(0.12, { color: KP.coral, ws: 10, hs: 8 }, [0, 0.36, 0.52]);
    group.add(S.build(M(), { name: 'pulley-basket' }));
  } else if (kind === 'cuju') {
    attachIndicators(group, GLYPH_FOR_KIND[kind], { ringY: 0.6, glyphY: 1.85 });
    const B = new Sculptor();
    B.sphere(0.56, { color: 0xf3a663, color2: 0x9d5427, pat: PAT.GRID, patScale: 3, aspect: 2, rough: 0.55, ws: 28, hs: 20 });
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      B.sphere(0.03, { color: KP.white, ws: 6, hs: 4 }, [Math.cos(a) * 0.555, Math.sin(a) * 0.12, Math.sin(a) * 0.555 * 0.99]);
    }
    const ball = B.build(M(), { name: 'cuju' });
    ball.position.set(0, 0.56, 0);
    group.add(ball);
    group.userData.ball = ball;
    S.puck(0.4, 0.06, { color: KP.coral, color2: KP.butter, pat: PAT.BANDS_V, patScale: 1, seg: 20 }, [0, 0.03, 0]);
    group.add(S.build(M(), { name: 'cuju-mat' }));
  } else if (kind === 'drum') {
    attachIndicators(group, GLYPH_FOR_KIND[kind], { ringY: 0.9, glyphY: 2.45 });
    for (const sx of [-1, 1]) {
      S.box(0.12, 1.0, 0.12, { r: 0.04, color: KP.coral }, [sx * 0.5, 0.5, 0.3], [0.3, 0, 0]);
      S.box(0.12, 1.0, 0.12, { r: 0.04, color: KP.coral }, [sx * 0.5, 0.5, -0.3], [-0.3, 0, 0]);
    }
    S.box(1.2, 0.1, 0.1, { r: 0.04, color: KP.gold, metal: 0.4 }, [0, 0.55, 0]);
    S.puck(0.66, 0.74, { color: KP.coral, color2: KP.coralDeep, pat: PAT.BANDS_V, patScale: 3, seg: 28, bevel: 0.08 }, [0, 1.0, 0], [Math.PI / 2, 0, 0]);
    for (const sz of [-1, 1]) {
      S.puck(0.57, 0.02, { color: KP.cream, color2: KP.coral, pat: PAT.CENTER_BAND, aspect: 0.08, seg: 28 }, [0, 1.0, sz * 0.375], [Math.PI / 2, 0, 0]);
      S.torus(0.6, 0.03, { color: KP.gold, metal: 0.5, tseg: 28 }, [0, 1.0, sz * 0.37]);
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2;
        S.sphere(0.035, { color: KP.gold, metal: 0.55, ws: 6, hs: 4 }, [Math.cos(a) * 0.63, 1.0 + Math.sin(a) * 0.63, sz * 0.33]);
      }
    }
    S.sphere(0.13, { color: KP.butter, ws: 10, hs: 8 }, [0, 1.0, 0.39], null, [1, 1, 0.2]);
    group.add(S.build(M(), { name: 'drum' }));
    const mallet = new THREE.Group();
    mallet.position.set(0.45, 1.55, 0.45);
    mallet.rotation.z = 0.55;
    const ML = new Sculptor();
    ML.cyl(0.035, 0.035, 0.72, { color: KP.woodLight, seg: 8 });
    ML.sphere(0.11, { color: KP.coral, ws: 10, hs: 8 }, [0, 0.36, 0]);
    mallet.add(ML.build(M(), { name: 'mallet' }));
    group.add(mallet);
    group.userData.mallet = mallet;
    const shockRing = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 0.96, 40),
      new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
    );
    shockRing.position.set(0, 1.0, 0.45);
    group.add(shockRing);
    group.userData.shockRing = shockRing;
  } else if (kind === 'acrobat') {
    attachIndicators(group, GLYPH_FOR_KIND[kind], { ringY: 1.2, glyphY: 3.4 });
    const person = personGroup({
      robe: KP.coral,
      robe2: KP.butter,
      robePat: PAT.DOTS,
      robePatScale: 8,
      sash: KP.cobalt,
      sash2: KP.white,
      hat: 'turban',
      hatColor: KP.butter,
      hatColor2: KP.coral,
      hairStyle: 'topknot',
      arms: 'up',
      face: 'smile',
      sleeve: 0.16,
    });
    group.add(person);
    const pole = new THREE.Group();
    pole.position.set(0, 1.94, 0);
    const PL = new Sculptor();
    PL.cyl(0.05, 0.062, 1.38, { color: KP.bamboo ?? 0xe3c688, color2: KP.woodDark, pat: PAT.BANDS_V, patScale: 5, seg: 10 }, [0, 0, 0]);
    pole.add(PL.build(M(), { name: 'pole' }));
    const pad = new THREE.Group();
    pad.position.set(0, 0.68, 0);
    const PD = new Sculptor();
    PD.lathe([[0, 0], [0.42, 0], [0.8, 0.08], [0.82, 0.12], [0.7, 0.1], [0, 0.06]], { color: KP.white, color2: KP.cobalt, pat: PAT.BANDS_V, patScale: 3, rough: 0.3, seg: 28 });
    PD.sphere(0.05, { color: KP.gold, metal: 0.5, ws: 8, hs: 6 }, [0, 0.0, 0]);
    pad.add(PD.build(M(), { name: 'pad' }));
    pole.add(pad);
    group.add(pole);
    group.userData.pad = pad;
  } else if (kind === 'official') {
    attachIndicators(group, GLYPH_FOR_KIND[kind], { ringY: 0.95, glyphY: 2.5 });
    const person = personGroup(
      {
        robe: KP.purple,
        robe2: KP.gold,
        robePat: PAT.DOTS_SMALL,
        robePatScale: 9,
        sash: KP.gold,
        sash2: KP.coral,
        collar: KP.white,
        hat: 'futou',
        hatColor: KP.lacquer,
        arms: 'front',
        face: 'stern',
        mustache: true,
        girth: 1.08,
      },
      { scale: 1.08 }
    );
    const wings = new THREE.Group();
    wings.position.set(0, 1.62, -0.06);
    const WG = new Sculptor();
    futouWings(WG, { span: 1.3 });
    wings.add(WG.build(M(), { name: 'futou-wings' }));
    person.add(wings);
    person.userData.wings = wings;
    group.add(person);
    group.userData.person = person;
  } else if (kind === 'lantern') {
    attachIndicators(group, GLYPH_FOR_KIND[kind], { ringY: 0.6, glyphY: 2.0 });
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
      S.cyl(0.035, 0.035, 0.98, { color: KP.coral, seg: 6 }, [Math.cos(a) * 0.5, 0.58, Math.sin(a) * 0.5]);
    }
    S.cyl(0.58, 0.58, 0.1, { color: KP.coralDeep, seg: 6 }, [0, 1.1, 0]);
    S.cyl(0.58, 0.58, 0.1, { color: KP.coralDeep, seg: 6 }, [0, 0.06, 0]);
    S.cone(0.62, 0.36, { color: KP.coral, color2: KP.gold, pat: PAT.STRIPE_U, patScale: 3, seg: 6 }, [0, 1.33, 0]);
    S.sphere(0.09, { color: KP.gold, metal: 0.5, ws: 10, hs: 8 }, [0, 1.56, 0]);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
      S.cyl(0.012, 0.012, 0.2, { color: KP.gold, seg: 4 }, [Math.cos(a) * 0.58, -0.06, Math.sin(a) * 0.58]);
      S.cone(0.045, 0.2, { color: k % 2 ? KP.cobalt : KP.butter, seg: 6, sway: 0.4 }, [Math.cos(a) * 0.58, -0.24, Math.sin(a) * 0.58], [Math.PI, 0, 0]);
    }
    group.add(S.build(M(), { name: 'lantern-frame' }));
    const outerSilk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.47, 0.47, 0.92, 6, 1, true),
      new THREE.MeshStandardMaterial({
        map: createLanternSilkTexture('blossom'),
        color: 0xfff0c8,
        emissive: 0xff9a3a,
        emissiveIntensity: 0.55,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    outerSilk.position.set(0, 0.58, 0);
    group.add(outerSilk);
    const innerCylinder = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.34, 0.74, 18, 1, true),
      new THREE.MeshStandardMaterial({
        map: createLanternSilkTexture('horse'),
        emissive: 0xffb347,
        emissiveIntensity: 0.9,
        side: THREE.DoubleSide,
      })
    );
    innerCylinder.position.set(0, 0.58, 0);
    group.add(innerCylinder);
    const lanternHalo = haloSprite(0xffb84d, 2.8, 0.46);
    lanternHalo.position.set(0, 0.58, 0.2);
    group.add(lanternHalo);
    group.userData.innerCylinder = innerCylinder;
  }

  return group;
}

// ===========================================================================
// 剧情 NPC：厨娘 / 掌柜 / 寒窗秀才
// ===========================================================================
export function createStoryNpcMesh(role) {
  if (role === 'cook') {
    const g = personGroup(
      {
        robe: KP.butter,
        robe2: KP.coral,
        robePat: PAT.DOTS,
        robePatScale: 8,
        sash: KP.cobalt,
        hat: 'cookcap',
        hatColor2: KP.coral,
        apron: KP.white,
        apron2: KP.coral,
        apronPat: PAT.GINGHAM,
        arms: 'hold',
        face: 'smile',
        girth: 1.12,
      },
      { scale: 1.12 }
    );
    const ladle = new THREE.Group();
    const hand = g.userData.anchors.hands.R;
    ladle.position.set(hand[0], hand[1], hand[2]);
    ladle.rotation.z = -0.4;
    const LD = new Sculptor();
    LD.cyl(0.026, 0.026, 0.9, { color: KP.woodLight, seg: 8 }, [0, 0.2, 0]);
    LD.sphere(0.13, { color: KP.copper, metal: 0.6, rough: 0.3, ws: 12, hs: 8, thetaStart: Math.PI / 2, thetaLength: Math.PI / 2 }, [0, -0.25, 0], [Math.PI, 0, 0]);
    ladle.add(LD.build(M(), { name: 'ladle' }));
    g.add(ladle);
    g.userData.ladle = ladle;
    return g;
  }

  if (role === 'manager') {
    const g = personGroup(
      {
        robe: 0x5a3c78,
        robe2: KP.gold,
        robePat: PAT.CHECKER,
        robePatScale: 7,
        sash: KP.gold,
        sash2: KP.coral,
        hat: 'manager',
        hatColor: 0x3a2a4a,
        arms: 'front',
        face: 'angry',
        mustache: true,
        girth: 1.22,
      },
      { scale: 1.08 }
    );
    const AB = new Sculptor();
    AB.box(0.62, 0.34, 0.06, { r: 0.02, color: KP.woodDeep }, [0, 0, 0]);
    AB.box(0.56, 0.03, 0.08, { r: 0.01, color: KP.gold, metal: 0.4 }, [0, 0.06, 0]);
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 3; c++) {
        AB.sphere(0.03, { color: c === 0 ? KP.coral : KP.gold, metal: 0.3, ws: 6, hs: 4 }, [-0.22 + r * 0.11, 0.1 - c * 0.07 - (c > 0 ? 0.05 : 0), 0.04], null, [1, 0.7, 1]);
      }
    }
    const abacus = AB.build(M(), { name: 'abacus' });
    abacus.position.set(0, 0.95, 0.42);
    abacus.rotation.x = -0.5;
    g.add(abacus);

    const visionCone = new THREE.Mesh(
      new THREE.CircleGeometry(2.6, 24, -0.45, 0.9),
      new THREE.MeshBasicMaterial({ color: SONG_PALETTE.cinnabar, transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false })
    );
    visionCone.rotation.x = -Math.PI / 2;
    visionCone.position.set(0, 0.05, 0);
    g.add(visionCone);
    g.userData.visionCone = visionCone;

    const alertSigil = new THREE.Group();
    alertSigil.position.set(0, 2.0, 0.2);
    alertSigil.visible = false;
    const AS = new Sculptor();
    AS.box(0.13, 0.4, 0.08, { r: 0.05, color: KP.coral, glow: 0.8 }, [0, 0.18, 0]);
    AS.sphere(0.08, { color: KP.coral, glow: 0.8, ws: 10, hs: 8 }, [0, -0.12, 0]);
    alertSigil.add(AS.build(M(), { name: 'alert' }));
    g.add(alertSigil);
    g.userData.alertSigil = alertSigil;

    const stunStars = new THREE.Group();
    stunStars.position.set(0, 1.9, 0);
    stunStars.visible = false;
    const SS = new Sculptor();
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2;
      const st = new THREE.Shape();
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2 - Math.PI / 2;
        const rr = k % 2 === 0 ? 0.13 : 0.06;
        if (k === 0) st.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else st.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      st.closePath();
      SS.extrude(st, 0.05, { color: KP.butter, glow: 0.7, bevel: 0.015, curveSeg: 1 }, [Math.cos(ang) * 0.42, 0, Math.sin(ang) * 0.42]);
    }
    stunStars.add(SS.build(M(), { name: 'stun-stars' }));
    g.add(stunStars);
    g.userData.stunStars = stunStars;
    return g;
  }

  if (role === 'scholar') {
    const g = new THREE.Group();
    const S = new Sculptor();
    S.box(2.05, 0.1, 1.05, { r: 0.04, color: KP.coralDeep, rough: 0.4 }, [0, 0.72, 0]);
    for (const sx of [-1, 1]) {
      S.box(0.1, 0.7, 0.9, { r: 0.04, color: KP.woodDeep }, [sx * 0.86, 0.36, 0]);
      S.box(0.14, 0.06, 0.96, { r: 0.03, color: KP.gold, metal: 0.35 }, [sx * 0.86, 0.04, 0]);
    }
    S.push([-0.4, 0.77, 0.18]);
    D.plateDisc(S, { r: 0.22, color: KP.white, color2: KP.cobalt });
    S.pop();
    for (const [bx, bz] of [
      [-0.43, 0.2],
      [-0.35, 0.15],
      [-0.41, 0.12],
      [-0.47, 0.17],
    ]) S.sphere(0.04, { color: 0x86b25a, ws: 8, hs: 6 }, [bx, 0.81, bz]);
    S.sphere(0.28, { color: KP.cobalt, color2: KP.white, pat: PAT.DOTS_SMALL, patScale: 6, ws: 14, hs: 10 }, [-0.74, 0.97, -0.15], null, [1, 0.85, 1]);
    S.box(0.5, 0.06, 0.34, { r: 0.02, color: KP.paper }, [0.0, 0.79, -0.18], [0, 0.2, 0]);
    S.cyl(0.015, 0.015, 0.3, { color: KP.woodDeep, seg: 6 }, [0.15, 0.82, -0.05], [0, 0, Math.PI / 2 - 0.3]);
    S.lathe([[0, 0], [0.09, 0], [0.13, 0.05], [0.1, 0.1], [0.04, 0.12], [0, 0.12]], { color: KP.copper, metal: 0.5, seg: 14 }, [0.42, 0.77, 0.25]);
    g.add(S.build(M(), { name: 'scholar-desk' }));

    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.055, 0.17, 10),
      new THREE.MeshBasicMaterial({ color: 0xffc35e })
    );
    flame.position.set(0.42, 0.97, 0.25);
    g.add(flame);
    const oilLampHalo = haloSprite(0xffae47, 1.6, 0.45);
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

    const person = personGroup({
      robe: KP.cobalt,
      robe2: KP.white,
      robePat: PAT.STRIPE_V,
      robePatScale: 6,
      collar: KP.white,
      sash: KP.white,
      sash2: KP.coral,
      hat: 'scholar',
      hatColor: 0x2c3847,
      arms: 'front',
      face: 'calm',
      beard: 0xece6da,
      skin: KP.skinWarm,
      sleeve: 0.17,
    });
    person.position.set(0.52, 0, -0.22);
    person.rotation.y = -0.45;
    g.add(person);

    g.userData.scholar = person;
    g.userData.oilLampFlame = flame;
    g.userData.oilLampLight = oilLampLight;
    return g;
  }

  return new THREE.Group();
}
