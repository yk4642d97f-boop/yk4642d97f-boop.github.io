import * as THREE from 'three';
import { KP, PAT, Sculptor, kitMaterial, kitInstancedMaterial } from './ClayKit.js';
import { rng } from './Decor.js';

/**
 * 参考图同源的黏土小人：修长的车削长袍（波点 / 格纹 / 条纹花布）、交领、腰带结、
 * 喇叭袖、圆头小脸（豆眼 + 腮红），宋式发髻 / 幞头 / 包巾 / 东坡巾。
 * 原点 = 脚底中心，面朝 +Z，默认身高 ≈ 1.72。
 */

const ARM_POSES = {
  down: { L: [-0.08, 0, 0.2], R: [-0.08, 0, -0.2] },
  front: { L: [-1.05, 0, 0.42], R: [-1.05, 0, -0.42] },
  up: { L: [0.05, 0, -2.55], R: [0.05, 0, 2.55] },
  hips: { L: [0.1, 0, -0.72], R: [0.1, 0, 0.72] },
  wave: { L: [-0.08, 0, 0.2], R: [0.1, 0, 2.4] },
  cheer: { L: [0.1, 0, -2.6], R: [0.1, 0, 2.6] },
  hold: { L: [-0.08, 0, 0.22], R: [-1.15, 0, -0.25] },
  scroll: { L: [-1.2, 0, 0.5], R: [-1.2, 0, -0.5] },
};

const _m = new THREE.Matrix4();
const _v = new THREE.Vector3();
const _eu = new THREE.Euler();

function sleeveProfile(open = 0.14) {
  return [
    [0.0, -0.45],
    [open * 0.86, -0.448],
    [open, -0.43],
    [open * 0.86, -0.3],
    [0.088, -0.1],
    [0.078, 0.0],
    [0.0, 0.012],
  ];
}

export function figure(S, o = {}) {
  const {
    robe = KP.cobalt,
    robe2 = KP.white,
    robePat = PAT.DOTS,
    robePatScale = 9,
    robeAspect = 1.5,
    hem = KP.white,
    sash = KP.coral,
    sash2 = KP.butter,
    sashPat = PAT.NONE,
    collar = KP.white,
    inner = null,
    skin = KP.skin,
    hair = KP.hair,
    hairStyle = 'bun',
    hat = 'none',
    hatColor = KP.black,
    hatColor2 = KP.white,
    apron = null,
    apron2 = KP.cobalt,
    apronPat = PAT.GINGHAM,
    arms = 'down',
    girth = 1,
    height = 1,
    shoes = KP.black,
    face = 'smile',
    beard = null,
    mustache = false,
    sleeve = 0.14,
    sleeveColor = null,
    sleevePat = null,
  } = o;
  const g = girth;
  const H = height;
  const robeOpts = { color: robe, color2: robe2, pat: robePat, patScale: robePatScale, aspect: robeAspect, rough: 0.82 };

  // ——— 鞋 ———
  for (const sx of [-1, 1]) {
    S.sphere(0.07, { color: shoes, ws: 10, hs: 8, rough: 0.5 }, [sx * 0.09, 0.04, 0.22 * g], null, [1, 0.6, 1.5]);
  }
  // ——— 长袍 ———
  const robeProf = [
    [0.0, 0.03],
    [0.3 * g, 0.03],
    [0.332 * g, 0.07],
    [0.318 * g, 0.24],
    [0.276 * g, 0.55],
    [0.245 * g, 0.8],
    [0.238 * g, 0.95],
    [0.232 * g, 1.06],
    [0.196 * g, 1.135],
    [0.11 * g, 1.185],
    [0.0, 1.195],
  ].map(([r, y]) => [r, y * H]);
  S.lathe(robeProf, { ...robeOpts, seg: 26 });
  // 下摆滚边
  S.lathe(
    [
      [0.334 * g, 0.03],
      [0.345 * g, 0.05],
      [0.338 * g, 0.12 * H],
      [0.33 * g, 0.135 * H],
    ],
    { color: hem, rough: 0.8, seg: 26 }
  );
  // 腰带 + 结
  const sashY = 0.76 * H;
  S.puck(0.256 * g, 0.13, { color: sash, color2: sash2, pat: sashPat, patScale: 3, aspect: 4, seg: 24, bevel: 0.03 }, [0, sashY, 0]);
  S.sphere(0.055, { color: sash2, ws: 10, hs: 8 }, [-0.1 * g, sashY, 0.245 * g]);
  S.box(0.06, 0.24, 0.025, { r: 0.012, color: sash2 }, [-0.12 * g, sashY - 0.14, 0.25 * g], [0.1, 0, 0.18]);
  S.box(0.06, 0.2, 0.025, { r: 0.012, color: sash }, [-0.06 * g, sashY - 0.12, 0.255 * g], [0.1, 0, -0.12]);
  // 围裙
  if (apron) {
    S.box(0.36 * g, 0.56 * H, 0.035, { r: 0.015, color: apron, color2: apron2, pat: apronPat, patScale: 4, aspect: 0.7 }, [0, sashY - 0.3 * H, 0.29 * g], [-0.09, 0, 0]);
    S.box(0.3 * g, 0.24 * H, 0.03, { r: 0.012, color: apron, color2: apron2, pat: apronPat, patScale: 2, aspect: 1.2 }, [0, sashY + 0.15 * H, 0.245 * g], [0.05, 0, 0]);
  }
  // 交领（右衽）+ 内衬
  if (inner) S.box(0.13, 0.14, 0.02, { r: 0.01, color: inner }, [0, 1.1 * H, 0.218 * g]);
  S.box(0.075, 0.42 * H, 0.028, { r: 0.012, color: collar }, [-0.035, 0.98 * H, 0.226 * g], [-0.08, 0, -0.5]);
  S.box(0.07, 0.3 * H, 0.026, { r: 0.012, color: collar }, [0.06, 1.04 * H, 0.222 * g], [-0.1, 0, 0.55]);
  S.torus(0.078, 0.022, { color: collar, tseg: 16, rseg: 6 }, [0, 1.185 * H, 0], [Math.PI / 2, 0, 0]);

  // ——— 手臂（喇叭袖） ———
  const pose = ARM_POSES[arms] || ARM_POSES.down;
  const hands = {};
  const slOpts = {
    color: sleeveColor ?? robe,
    color2: robe2,
    pat: sleevePat ?? robePat,
    patScale: (robePatScale * 0.45),
    aspect: robeAspect * 0.6,
    rough: 0.82,
    seg: 16,
  };
  for (const side of ['L', 'R']) {
    const sx = side === 'L' ? -1 : 1;
    const rot = pose[side];
    const shoulder = [sx * 0.205 * g, 1.1 * H, 0.0];
    S.push(shoulder, rot);
    S.lathe(sleeveProfile(sleeve), slOpts);
    S.torus(sleeve * 0.93, 0.016, { color: hem, tseg: 14, rseg: 5 }, [0, -0.44, 0], [Math.PI / 2, 0, 0]);
    S.sphere(0.056, { color: skin, ws: 10, hs: 8, rough: 0.6 }, [0, -0.475, 0]);
    S.pop();
    _eu.set(rot[0], rot[1], rot[2]);
    _m.makeRotationFromEuler(_eu);
    _v.set(0, -0.5, 0).applyMatrix4(_m);
    hands[side] = [shoulder[0] + _v.x, shoulder[1] + _v.y, shoulder[2] + _v.z];
  }

  // ——— 头 ———
  const headY = 1.42 * H;
  S.cyl(0.058, 0.064, 0.12, { color: skin, seg: 10 }, [0, 1.225 * H, 0]);
  S.sphere(0.19, { color: skin, ws: 20, hs: 16, rough: 0.62 }, [0, headY, 0], null, [1, 1.06, 1]);
  for (const sx of [-1, 1]) S.sphere(0.04, { color: skin, ws: 8, hs: 6 }, [sx * 0.186, headY - 0.01, -0.005], null, [0.6, 1, 1]);
  // 脸
  const eyeC = KP.hair;
  for (const sx of [-1, 1]) {
    S.sphere(0.024, { color: eyeC, ws: 10, hs: 8, rough: 0.25 }, [sx * 0.067, headY + 0.02, 0.172], null, [1, 1.25, 0.6]);
    S.sphere(0.0075, { color: KP.white, ws: 6, hs: 4, glow: 0.4 }, [sx * 0.067 - 0.008, headY + 0.033, 0.186]);
    const browRot = face === 'angry' ? sx * 0.45 : face === 'stern' ? sx * 0.12 : sx * -0.18;
    S.box(0.068, 0.016, 0.02, { r: 0.007, color: hair }, [sx * 0.072, headY + 0.078, 0.166], [0, 0, browRot]);
  }
  S.sphere(0.024, { color: KP.skinWarm, ws: 8, hs: 6 }, [0, headY - 0.012, 0.19], null, [1, 0.9, 1]);
  if (face === 'smile' || face === 'calm') {
    S.torus(0.03, 0.008, { color: 0xb5524a, arc: Math.PI, tseg: 10, rseg: 4 }, [0, headY - 0.05, 0.176], [0, 0, Math.PI]);
  } else if (face === 'angry') {
    S.torus(0.028, 0.008, { color: 0x8a3a35, arc: Math.PI, tseg: 10, rseg: 4 }, [0, headY - 0.075, 0.172], [0, 0, 0]);
  } else {
    S.box(0.05, 0.012, 0.012, { r: 0.005, color: 0x9a4a42 }, [0, headY - 0.062, 0.176]);
  }
  for (const sx of [-1, 1]) {
    S.sphere(0.036, { color: 0xf29a9a, ws: 8, hs: 6, rough: 0.9 }, [sx * 0.108, headY - 0.03, 0.148], null, [1, 0.6, 0.45]);
  }
  if (mustache) {
    for (const sx of [-1, 1]) S.sphere(0.03, { color: hair, ws: 8, hs: 6 }, [sx * 0.03, headY - 0.035, 0.18], [0, 0, sx * 0.4], [1.6, 0.5, 0.6]);
  }
  if (beard) {
    S.cone(0.06, 0.2, { color: beard, seg: 10 }, [0, headY - 0.2, 0.13], [Math.PI, 0, 0]);
  }

  // ——— 发型 ———
  const capOpts = { color: hair, ws: 20, hs: 12, thetaLength: Math.PI * 0.52, rough: 0.45 };
  if (hat !== 'futou' && hat !== 'scholar' && hat !== 'cookcap' && hat !== 'manager') {
    if (hairStyle !== 'none') {
      S.sphere(0.2, capOpts, [0, headY + 0.005, -0.012], [-0.25, 0, 0], [1.03, 1.08, 1.05]);
      for (const sx of [-1, 1]) S.sphere(0.06, { color: hair, ws: 8, hs: 6 }, [sx * 0.17, headY - 0.02, -0.03], null, [0.5, 1.4, 0.9]);
    }
    if (hairStyle === 'bun') {
      S.sphere(0.1, { color: hair, ws: 12, hs: 10, rough: 0.45 }, [0, headY + 0.2, -0.07]);
      S.cyl(0.012, 0.012, 0.34, { color: KP.gold, metal: 0.5, rough: 0.3, seg: 6 }, [0, headY + 0.22, -0.06], [0, 0, Math.PI / 2 - 0.3]);
      S.sphere(0.03, { color: KP.coral, ws: 8, hs: 6 }, [0.16, headY + 0.27, -0.06]);
      S.sphere(0.025, { color: KP.pink, ws: 8, hs: 6 }, [0.08, headY + 0.29, 0.0]);
    } else if (hairStyle === 'twin') {
      for (const sx of [-1, 1]) S.sphere(0.075, { color: hair, ws: 10, hs: 8 }, [sx * 0.14, headY + 0.15, -0.03]);
    } else if (hairStyle === 'topknot') {
      S.sphere(0.065, { color: hair, ws: 10, hs: 8 }, [0, headY + 0.215, -0.02]);
      S.puck(0.05, 0.04, { color: hatColor === KP.black ? KP.coral : hatColor, seg: 10 }, [0, headY + 0.17, -0.02]);
    } else if (hairStyle === 'bob') {
      S.box(0.3, 0.08, 0.05, { r: 0.025, color: hair }, [0, headY + 0.1, 0.15], [-0.35, 0, 0]);
    }
  }

  // ——— 冠帽 ———
  if (hat === 'futou') {
    S.puck(0.2, 0.24, { color: hatColor, seg: 22, rough: 0.35, bevel: 0.06 }, [0, headY + 0.16, -0.01]);
    S.sphere(0.13, { color: hatColor, ws: 12, hs: 10, rough: 0.35 }, [0, headY + 0.26, -0.08], null, [1.1, 0.9, 1]);
    S.box(0.42, 0.05, 0.05, { r: 0.02, color: KP.gold, metal: 0.4 }, [0, headY + 0.08, 0.15]);
  } else if (hat === 'turban') {
    S.sphere(0.2, { color: hatColor, color2: hatColor2, pat: PAT.STRIPE_U, patScale: 4, ws: 18, hs: 10, thetaLength: Math.PI * 0.5 }, [0, headY + 0.03, -0.01], null, [1.05, 1.1, 1.05]);
    S.torus(0.175, 0.055, { color: hatColor, color2: hatColor2, pat: PAT.STRIPE_U, patScale: 6, tseg: 22, rseg: 8 }, [0, headY + 0.1, 0], [Math.PI / 2 - 0.12, 0, 0]);
    S.sphere(0.05, { color: hatColor2, ws: 8, hs: 6 }, [0.12, headY + 0.17, 0.12]);
  } else if (hat === 'kerchief') {
    S.sphere(0.205, { color: hatColor, color2: hatColor2, pat: PAT.DOTS_SMALL, patScale: 7, aspect: 2, ws: 18, hs: 10, thetaLength: Math.PI * 0.55 }, [0, headY + 0.01, -0.015], [-0.2, 0, 0], [1.04, 1.08, 1.05]);
    S.sphere(0.06, { color: hatColor, ws: 8, hs: 6 }, [0, headY + 0.06, -0.21]);
    S.box(0.05, 0.22, 0.02, { r: 0.01, color: hatColor }, [0.04, headY - 0.06, -0.22], [0.2, 0, 0.2]);
  } else if (hat === 'cookcap') {
    S.lathe([[0, 0], [0.2, 0], [0.21, 0.08], [0.25, 0.2], [0.23, 0.3], [0.13, 0.35], [0, 0.355]], { color: KP.white, rough: 0.9, seg: 20 }, [0, headY + 0.1, -0.01]);
    S.torus(0.2, 0.03, { color: hatColor2, tseg: 20 }, [0, headY + 0.12, -0.01], [Math.PI / 2, 0, 0]);
  } else if (hat === 'scholar') {
    S.box(0.36, 0.32, 0.36, { r: 0.07, color: hatColor, rough: 0.6 }, [0, headY + 0.25, -0.02]);
    S.box(0.24, 0.22, 0.38, { r: 0.05, color: hatColor }, [0, headY + 0.4, -0.02]);
    S.box(0.38, 0.05, 0.05, { r: 0.02, color: KP.cream }, [0, headY + 0.12, 0.17]);
  } else if (hat === 'manager') {
    S.sphere(0.205, { color: hatColor, color2: KP.gold, pat: PAT.STRIPE_U, patScale: 6, ws: 18, hs: 10, thetaLength: Math.PI * 0.5 }, [0, headY + 0.03, -0.01], null, [1.05, 0.95, 1.05]);
    S.torus(0.2, 0.03, { color: KP.gold, metal: 0.4, tseg: 20 }, [0, headY + 0.04, -0.01], [Math.PI / 2, 0, 0]);
    S.sphere(0.045, { color: KP.coral, ws: 8, hs: 6 }, [0, headY + 0.24, -0.01]);
  } else if (hat === 'straw') {
    S.cone(0.42, 0.2, { color: KP.honey, color2: KP.woodLight, pat: PAT.WEAVE, patScale: 10, seg: 20 }, [0, headY + 0.19, 0]);
    S.torus(0.2, 0.025, { color: KP.coral, tseg: 18 }, [0, headY + 0.12, 0], [Math.PI / 2, 0, 0]);
  }

  return { hands, headY, headTop: headY + 0.22 };
}

/** 官员长翅幞头的帽翅（单独网格，供"跷跷板"动画） 原点 = 帽后 */
export function futouWings(S, { span = 1.35 } = {}) {
  for (const sx of [-1, 1]) {
    S.box(span, 0.045, 0.14, { r: 0.02, color: KP.lacquer, rough: 0.3 }, [sx * span / 2, 0, 0], [0, 0, sx * 0.03]);
    S.box(0.18, 0.06, 0.18, { r: 0.03, color: KP.gold, metal: 0.5, rough: 0.3 }, [sx * (span + 0.02), 0.01, 0]);
    S.sphere(0.035, { color: KP.coral, ws: 8, hs: 6 }, [sx * (span + 0.12), 0.01, 0]);
  }
  S.puck(0.07, 0.1, { color: KP.gold, metal: 0.5, seg: 10 }, [0, 0, 0], [Math.PI / 2, 0, 0]);
}

/** 一组随机路人造型（市集与剧场看客共用） */
export const FOLK_STYLES = [
  { robe: KP.cobalt, robe2: KP.white, robePat: PAT.DOTS, sash: KP.coral, hairStyle: 'bun' },
  { robe: KP.butter, robe2: KP.coral, robePat: PAT.DOTS_SMALL, sash: KP.cobalt, hairStyle: 'bun', hat: 'none' },
  { robe: KP.mint, robe2: KP.white, robePat: PAT.GINGHAM, sash: KP.purple, hairStyle: 'twin' },
  { robe: KP.pink, robe2: KP.white, robePat: PAT.DOTS, sash: KP.teal, hairStyle: 'bun' },
  { robe: KP.coral, robe2: KP.butter, robePat: PAT.STRIPE_V, robePatScale: 7, sash: KP.cobalt, hat: 'turban', hatColor: KP.cobalt, hatColor2: KP.white, hairStyle: 'topknot' },
  { robe: KP.lilac, robe2: KP.white, robePat: PAT.CHECKER, robePatScale: 8, sash: KP.butter, hairStyle: 'bob' },
  { robe: KP.teal, robe2: KP.cream, robePat: PAT.STRIPE_U, robePatScale: 6, sash: KP.coral, hat: 'kerchief', hatColor: KP.coral, hatColor2: KP.white, hairStyle: 'topknot' },
  { robe: KP.white, robe2: KP.cobalt, robePat: PAT.GINGHAM, sash: KP.coral, hat: 'straw', hairStyle: 'topknot' },
  { robe: KP.orange, robe2: KP.white, robePat: PAT.DOTS_SMALL, sash: KP.pineGreen, hairStyle: 'bun' },
  { robe: KP.pineBlue, robe2: KP.butter, robePat: PAT.ZIGZAG, robePatScale: 6, sash: KP.butter, hat: 'turban', hatColor: KP.butter, hatColor2: KP.coral, hairStyle: 'topknot' },
];

const SKINS = [KP.skin, KP.skinWarm, KP.skinTan, 0xf9dcc4];

export function folkFigure(S, idx, extra = {}) {
  const st = FOLK_STYLES[idx % FOLK_STYLES.length];
  return figure(S, {
    ...st,
    skin: SKINS[(idx * 3 + 1) % SKINS.length],
    girth: 0.92 + ((idx * 7) % 5) * 0.04,
    height: 0.94 + ((idx * 5) % 4) * 0.035,
    ...extra,
  });
}

/** 撑伞（参考图的蓝 / 黄 / 绿纸伞） 原点 = 手 */
export function parasol(S, { color = KP.cobalt, color2 = KP.white, r = 0.62 } = {}) {
  S.cyl(0.015, 0.015, 0.95, { color: KP.woodDark, seg: 6 }, [0, 0.45, 0]);
  S.lathe(
    [
      [0.0, 0.0],
      [r, -0.02],
      [r * 0.98, 0.02],
      [r * 0.7, 0.14],
      [r * 0.3, 0.24],
      [0.03, 0.27],
      [0.0, 0.28],
    ],
    { color, color2, pat: PAT.STRIPE_U, patScale: 6, rough: 0.8, seg: 24 },
    [0, 0.88, 0]
  );
  S.sphere(0.035, { color: KP.coral, ws: 8, hs: 6 }, [0, 1.18, 0]);
}

/**
 * 实例化人群（剧场看客 / 远景街人）：每种造型一个 InstancedMesh。
 * 返回 { group, variants: [{ mesh, slots: [] }], setCount(n), place(i, x, y, z, ry, s) }
 */
export function createCrowd(capacity, { variants = 8, poses = ['down', 'cheer', 'wave', 'front'], seed = 77, withParasols = false } = {}) {
  const group = new THREE.Group();
  const meshes = [];
  const per = Math.ceil(capacity / variants);
  for (let v = 0; v < variants; v++) {
    const S = new Sculptor();
    const pose = poses[v % poses.length];
    const anchors = folkFigure(S, v * 3 + seed, { arms: pose });
    if (withParasols && v % 3 === 0 && pose === 'down') {
      S.push(anchors.hands.R);
      parasol(S, { color: [KP.cobalt, KP.butter, KP.pineGreen][v % 3], color2: KP.white });
      S.pop();
    }
    const geo = S.build(kitMaterial()).geometry;
    const im = new THREE.InstancedMesh(geo, kitInstancedMaterial(), per);
    im.count = 0;
    im.castShadow = true;
    im.receiveShadow = true;
    im.frustumCulled = false;
    group.add(im);
    meshes.push(im);
  }
  const dummy = new THREE.Object3D();
  return {
    group,
    meshes,
    capacity,
    /** 第 i 位看客放到 (x,y,z)，按 i % variants 分配造型 */
    place(i, x, y, z, ry = 0, s = 1, tilt = 0) {
      const v = i % meshes.length;
      const slot = Math.floor(i / meshes.length);
      if (slot >= per) return;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, ry, tilt);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      meshes[v].setMatrixAt(slot, dummy.matrix);
      meshes[v].instanceMatrix.needsUpdate = true;
    },
    setCount(n) {
      for (let v = 0; v < meshes.length; v++) {
        const c = Math.max(0, Math.min(per, Math.ceil((n - v) / meshes.length)));
        meshes[v].count = c;
      }
    },
  };
}
