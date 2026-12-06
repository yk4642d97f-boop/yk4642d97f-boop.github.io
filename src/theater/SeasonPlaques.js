import * as THREE from 'three';
import { KP, Sculptor, kitMaterial } from '../art/ClayKit.js';

/**
 * 春暖 · 冬寒 —— 两块匾（第二折怎么解冻）
 *
 * 樊楼三楼挂着一块"春暖"，月洞画里那座虹桥的桥额上刻着"冬寒"。
 * 画被提出来、排进屏风以后，两块匾就都够得着了：把一块拖到另一块上，两块匾对调——
 * 春暖挂上了汴河，冰从桥心化开、柳梢发青；冬寒挂进了樊楼，樊楼里落起一阵小雪。
 *
 * （匾额题字本就是园林里"点景"的办法：一块匾挂在哪儿，哪儿的景就被说成什么样——
 *   《红楼梦》"大观园试才题对额"讲的就是这个道理；这里让它真的灵验。）
 */

function plaqueTexture(text, kind) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 200;
  const g = c.getContext('2d');
  const spring = kind === 'spring';
  // 底：漆板
  const grad = g.createLinearGradient(0, 0, 0, 200);
  if (spring) {
    grad.addColorStop(0, '#d8473a');
    grad.addColorStop(1, '#a92f26');
  } else {
    grad.addColorStop(0, '#36508a');
    grad.addColorStop(1, '#22345e');
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 200);
  // 内框金线
  g.strokeStyle = spring ? '#ffd36b' : '#cfe6ff';
  g.lineWidth = 6;
  g.strokeRect(14, 14, 484, 172);
  g.lineWidth = 2;
  g.strokeRect(24, 24, 464, 152);
  // 点景小纹：春 = 梅花，冬 = 冰花
  const dot = (x, y, s) => {
    if (spring) {
      g.fillStyle = '#f7a7bd';
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        g.beginPath();
        g.arc(x + Math.cos(a) * s * 0.55, y + Math.sin(a) * s * 0.55, s * 0.5, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#fff1c4';
      g.beginPath();
      g.arc(x, y, s * 0.32, 0, Math.PI * 2);
      g.fill();
    } else {
      g.strokeStyle = '#eaf6ff';
      g.lineWidth = 2.5;
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI;
        g.beginPath();
        g.moveTo(x - Math.cos(a) * s, y - Math.sin(a) * s);
        g.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s);
        g.stroke();
      }
    }
  };
  dot(52, 52, 14);
  dot(460, 148, 14);
  dot(470, 54, 9);
  dot(44, 150, 9);
  if (!spring) {
    // 冬：板沿结一层霜
    g.fillStyle = 'rgba(235,246,255,0.85)';
    for (let x = 14; x < 498; x += 9) {
      const h = 4 + ((x * 37) % 11);
      g.beginPath();
      g.moveTo(x, 14);
      g.lineTo(x + 4.5, 14 + h);
      g.lineTo(x + 9, 14);
      g.fill();
    }
  }
  // 字：楷书，描一道深边
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = 'bold 118px "STKaiti", "KaiTi", "Noto Serif SC", serif';
  g.lineJoin = 'round';
  g.lineWidth = 10;
  g.strokeStyle = spring ? '#6b1a12' : '#0f1b36';
  const chars = [...text];
  const xs = [176, 336];
  chars.forEach((ch, i) => g.strokeText(ch, xs[i] ?? 256, 104));
  g.fillStyle = spring ? '#ffd56e' : '#f2fbff';
  chars.forEach((ch, i) => g.fillText(ch, xs[i] ?? 256, 104));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const W = 3.1;
const H = 1.2;
const HANG = 0.85; // 挂钩到匾心

function buildPlaque(text, kind) {
  const group = new THREE.Group();
  group.name = `plaque-${kind}`;
  const spring = kind === 'spring';
  const S = new Sculptor();
  // 吊绳 + 挂钩（组的原点就在挂钩上：匾绕挂钩摆）
  S.sphere(0.09, { color: KP.gold, metal: 0.55, ws: 10, hs: 8 }, [0, 0, 0]);
  for (const sx of [-1, 1]) {
    S.tube([[0, 0, 0], [sx * 0.55, -HANG * 0.5, 0.02], [sx * 1.05, -HANG + H * 0.5 - 0.02, 0.02]], 0.028, { color: spring ? KP.coralDeep : KP.cobaltDeep, rseg: 5 });
  }
  // 板身（木胎）+ 四沿
  S.box(W, H, 0.16, { r: 0.07, color: spring ? KP.coralDeep : KP.cobaltDeep }, [0, -HANG, -0.02]);
  S.box(W + 0.16, 0.12, 0.22, { r: 0.05, color: KP.gold, metal: 0.45 }, [0, -HANG + H / 2 + 0.02, 0]);
  S.box(W + 0.16, 0.12, 0.22, { r: 0.05, color: KP.gold, metal: 0.45 }, [0, -HANG - H / 2 - 0.02, 0]);
  for (const sx of [-1, 1]) {
    S.box(0.12, H + 0.1, 0.22, { r: 0.05, color: KP.gold, metal: 0.45 }, [sx * (W / 2 + 0.02), -HANG, 0]);
    // 两头的云头耳
    S.sphere(0.16, { color: spring ? KP.coral : KP.cobalt, ws: 10, hs: 8 }, [sx * (W / 2 + 0.16), -HANG, 0], null, [0.7, 1.2, 0.6]);
  }
  const body = S.build(kitMaterial(), { name: `plaque-body-${kind}`, cast: true });
  group.add(body);
  const faceMat = new THREE.MeshBasicMaterial({ map: plaqueTexture(text, kind), toneMapped: true });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.14, H - 0.14), faceMat);
  face.position.set(0, -HANG, 0.075);
  face.userData.inkKeep = true;
  group.add(face);
  // 可拖时的一圈金光（描在板后）
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const glowShape = new THREE.Shape();
  const gw = W / 2 + 0.42;
  const gh = H / 2 + 0.36;
  glowShape.moveTo(-gw, -gh);
  glowShape.lineTo(gw, -gh);
  glowShape.lineTo(gw, gh);
  glowShape.lineTo(-gw, gh);
  glowShape.closePath();
  const inner = new THREE.Path();
  const iw = W / 2 + 0.08;
  const ih = H / 2 + 0.06;
  inner.moveTo(-iw, -ih);
  inner.lineTo(-iw, ih);
  inner.lineTo(iw, ih);
  inner.lineTo(iw, -ih);
  inner.closePath();
  glowShape.holes.push(inner);
  const glow = new THREE.Mesh(new THREE.ShapeGeometry(glowShape), glowMat);
  glow.position.set(0, -HANG, -0.06);
  glow.userData.inkFx = true;
  group.add(glow);
  const hit = new THREE.Mesh(new THREE.BoxGeometry(W + 0.9, H + 1.4, 1.0), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.set(0, -HANG + 0.25, 0.1);
  group.add(hit);
  return { kind, text, group, body, face, faceMat, glow, glowMat, hit, swing: 0, swingVel: 0 };
}

const DRAG_Z = 3.8;

export class SeasonPlaques {
  constructor(engine) {
    this.e = engine;
    this.ss = engine.screenSystem;
    /** 两处挂匾的地方（屏风局部，挂钩位置） */
    this.homes = {
      'leaf-fanlou': new THREE.Vector3(-3.5, 21.35, 2.05),
      'leaf-bianhe': new THREE.Vector3(0.0, 11.35, 1.75),
    };
    this.items = { spring: buildPlaque('春暖', 'spring'), winter: buildPlaque('冬寒', 'winter') };
    this.state = 'off';
    this.hover = null;
    this.drag = null;
    this.anim = null;
    this._plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -DRAG_Z);
    this._p = new THREE.Vector3();
    this._q = new THREE.Vector3();
    this._hangAt('spring', 'leaf-fanlou');
    this._hangAt('winter', 'leaf-bianhe');
  }

  _hangAt(kind, leafId) {
    const it = this.items[kind];
    const leaf = this.ss.leaves.get(leafId);
    leaf.root.add(it.group);
    it.group.position.copy(this.homes[leafId]);
    it.group.rotation.set(0, 0, 0);
    it.group.scale.setScalar(1);
    it.leafId = leafId;
  }

  reset() {
    this.state = 'off';
    this.hover = null;
    this.drag = null;
    this.anim = null;
    this.swapped = false;
    this._hangAt('spring', 'leaf-fanlou');
    this._hangAt('winter', 'leaf-bianhe');
    for (const it of Object.values(this.items)) {
      it.glowMat.opacity = 0;
      it.swing = 0;
      it.swingVel = 0;
    }
  }

  /** 画排进屏风之后：两块匾都能拖了 */
  setLive(on) {
    if (this.swapped) return;
    this.state = on ? 'live' : 'off';
  }

  get live() {
    return this.state === 'live';
  }

  /** 哪块匾此刻挂在哪一折 */
  kindAt(leafId) {
    for (const it of Object.values(this.items)) if (it.leafId === leafId) return it.kind;
    return null;
  }

  worldHook(kind, out = new THREE.Vector3()) {
    const it = this.items[kind];
    it.group.updateWorldMatrix(true, false);
    return out.setFromMatrixPosition(it.group.matrixWorld);
  }

  /** 匾心（世界）：给追光 / 影手用 */
  worldCenter(kind, out = new THREE.Vector3()) {
    this.worldHook(kind, out);
    out.y -= HANG;
    return out;
  }

  pick(raycaster) {
    if (this.state !== 'live') return null;
    for (const it of Object.values(this.items)) {
      it.hit.updateWorldMatrix(true, false);
      if (raycaster.intersectObject(it.hit, false).length) return it.kind;
    }
    return null;
  }

  beginDrag(kind, raycaster) {
    if (this.state !== 'live') return false;
    const it = this.items[kind];
    const hook = this.worldHook(kind, new THREE.Vector3());
    const p = raycaster.ray.intersectPlane(this._plane, new THREE.Vector3()) || hook.clone();
    this.e.scene.attach(it.group);
    const other = kind === 'spring' ? 'winter' : 'spring';
    this.drag = {
      kind,
      other,
      fromLeaf: it.leafId,
      pos: hook.clone(),
      vel: new THREE.Vector3(),
      target: hook.clone(),
      offset: hook.clone().sub(p).setZ(0),
    };
    this.state = 'drag';
    this.e.cb.onAudio?.('plaqueLift', kind);
    return true;
  }

  dragTo(raycaster) {
    if (this.state !== 'drag') return;
    const p = raycaster.ray.intersectPlane(this._plane, this._p);
    if (!p) return;
    this.drag.target.copy(p).add(this.drag.offset);
    this.drag.target.z = DRAG_Z;
  }

  /** 松手：落在另一块匾上 = 对调；落空 = 回去 */
  endDrag() {
    if (this.state !== 'drag') return null;
    const D = this.drag;
    const otherHook = this.worldHook(D.other, this._q);
    const near = Math.hypot(D.pos.x - otherHook.x, D.pos.y - otherHook.y) < 4.6;
    const it = this.items[D.kind];
    const ot = this.items[D.other];
    if (near) {
      // 对调：拖着的这块挂到对面，对面那块飞回这边
      this.e.scene.attach(ot.group);
      const toA = this._homeWorld(ot.leafId);
      const toB = this._homeWorld(D.fromLeaf);
      this.anim = {
        t: 0,
        dur: 0.75,
        legs: [
          { it, from: it.group.position.clone(), to: toA, leafId: ot.leafId, lift: 1.2, rot0: it.group.rotation.z },
          { it: ot, from: ot.group.position.clone(), to: toB, leafId: D.fromLeaf, lift: 3.0, rot0: ot.group.rotation.z },
        ],
        swap: true,
      };
      this.state = 'swap';
      this.e.cb.onAudio?.('plaqueSwapStart');
    } else {
      this.anim = {
        t: 0,
        dur: 0.4,
        legs: [{ it, from: it.group.position.clone(), to: this._homeWorld(D.fromLeaf), leafId: D.fromLeaf, lift: 0.6, rot0: it.group.rotation.z }],
        swap: false,
      };
      this.state = 'swap';
      this.e.cb.onAudio?.('plaqueBack');
    }
    this.drag = null;
    return near;
  }

  _homeWorld(leafId) {
    const leaf = this.ss.leaves.get(leafId);
    leaf.root.updateWorldMatrix(true, false);
    return this.homes[leafId].clone().applyMatrix4(leaf.root.matrixWorld);
  }

  /** @returns {string|null} 'swapped'：两块匾对调完了 */
  update(dt) {
    let ev = null;
    const el = this.e.elapsed;
    const live = this.state === 'live';
    for (const it of Object.values(this.items)) {
      // 挂着的匾：轻轻荡（单摆），拖着时由拖拽接管
      if (!(this.state === 'drag' && this.drag?.kind === it.kind) && !(this.state === 'swap')) {
        it.swingVel += (-it.swing * 26 - it.swingVel * 2.2) * dt;
        it.swing += it.swingVel * dt;
        it.group.rotation.z = it.swing + Math.sin(el * 1.1 + (it.kind === 'spring' ? 0 : 1.7)) * 0.012;
      }
      const isHover = live && this.hover === it.kind;
      const isTarget = this.state === 'drag' && this.drag?.other === it.kind;
      const call = live ? 0.12 + 0.1 * Math.sin(el * 3 + (it.kind === 'spring' ? 0 : Math.PI)) : 0;
      const want = isHover ? 0.7 : isTarget ? 0.45 + 0.3 * Math.sin(el * 8) : this.state === 'drag' && this.drag?.kind === it.kind ? 0.55 : call;
      it.glowMat.opacity += (want - it.glowMat.opacity) * Math.min(1, dt * 8);
      it.group.scale.setScalar(isHover ? 1.06 : 1);
    }
    if (this.state === 'drag') {
      const D = this.drag;
      const it = this.items[D.kind];
      // 匾跟手（25ms 平滑，几乎不拖），分量在绳上荡
      const g = 1 - Math.exp(-dt / 0.025);
      const nx = D.pos.x + (D.target.x - D.pos.x) * g;
      const ny = D.pos.y + (D.target.y - D.pos.y) * g;
      const pvx = D.vel.x;
      const kv = 1 - Math.exp(-dt / 0.05);
      if (dt > 0) {
        D.vel.x += ((nx - D.pos.x) / dt - D.vel.x) * kv;
        D.vel.y += ((ny - D.pos.y) / dt - D.vel.y) * kv;
      }
      const ax = dt > 0 ? THREE.MathUtils.clamp((D.vel.x - pvx) / dt, -600, 600) : 0;
      D.pos.x = nx;
      D.pos.y = ny;
      D.pos.z += (DRAG_Z - D.pos.z) * Math.min(1, dt * 10);
      it.swingVel += (-it.swing * 30 - it.swingVel * 3.0 - ax * 0.0035) * dt;
      it.swing = THREE.MathUtils.clamp(it.swing + it.swingVel * dt, -0.7, 0.7);
      it.group.position.copy(D.pos);
      it.group.rotation.z = it.swing;
      it.group.scale.setScalar(1.12);
      // 拖近另一块：那块先晃一晃（"往这儿放"）
      const ot = this.items[D.other];
      const oh = this.worldHook(D.other, this._q);
      const near = Math.hypot(D.pos.x - oh.x, D.pos.y - oh.y);
      if (near < 6) ot.swingVel += (Math.random() - 0.5) * 3 * dt * (1 - near / 6) * 10;
    } else if (this.state === 'swap') {
      const A = this.anim;
      A.t += dt;
      const k = Math.min(1, A.t / A.dur);
      const e = k * k * (3 - 2 * k);
      for (const L of A.legs) {
        const p = this._p.lerpVectors(L.from, L.to, e);
        p.y += Math.sin(e * Math.PI) * L.lift;
        p.z += Math.sin(e * Math.PI) * 1.4;
        L.it.group.position.copy(p);
        L.it.group.rotation.z = L.rot0 * (1 - e) + Math.sin(e * Math.PI * 2) * 0.25;
      }
      if (k >= 1) {
        for (const L of A.legs) {
          this._hangAt(L.it.kind, L.leafId);
          L.it.swingVel = (L.it.kind === 'spring' ? 1 : -1) * 2.6;
        }
        if (A.swap) {
          this.swapped = true;
          this.state = 'done';
          ev = 'swapped';
        } else {
          this.state = 'live';
        }
        this.anim = null;
      }
    }
    return ev;
  }
}
