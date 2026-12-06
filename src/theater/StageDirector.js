import * as THREE from 'three';
import { BIANHE } from './ScreenWorldsBuilder.js';
import { WHEEL } from './JiguanWheel.js';

/**
 * 无字导演 · 用"戏台本身"给玩家指路（不出图标、不出字）
 *
 * 戏曲舞台上本来就有一整套不用说话的指挥：追光照到哪，戏就在哪；锣鼓点一变，演员就知道该亮相；
 * 满堂看客的脑袋往哪边转，那边就要出事。这里全部照搬：
 *  1. 追光：一束暖光从顶棚落下来，慢慢游到"下一件该做的事"上，随鼓点呼吸。
 *  2. 看客的眼：满堂看客（和走出画的画中人）都扭头看向那里。
 *  3. 呼应：那样东西隔一会儿"叫"一声（编钟两个音，从它所在的左右声道传出）；
 *     你瞄准 / 靠近它时，叫声一声比一声高（越来越"热"）；做成了，锣鼓一记"四击头"。
 *  4. 热气指路：热菜冒的白汽往目标那边飘。
 *  5. 影手：实在愣住太久，戏屏上会浮出一只签手的手影，从你这儿比划到那儿。
 */

function radialTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255,240,200,1)');
  grad.addColorStop(0.45, 'rgba(255,214,140,0.55)');
  grad.addColorStop(1, 'rgba(255,200,120,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 签手的手影：一只指路的手（皮影风格，镂刻指节） */
function handTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.beginPath();
  // 手掌 + 伸出的食指（朝右上）
  g.moveTo(40, 200);
  g.quadraticCurveTo(30, 150, 70, 120);
  g.lineTo(150, 96);
  g.quadraticCurveTo(228, 70, 236, 84);
  g.quadraticCurveTo(240, 98, 160, 122);
  g.lineTo(150, 128);
  g.quadraticCurveTo(170, 136, 160, 150);
  g.quadraticCurveTo(170, 164, 152, 172);
  g.quadraticCurveTo(160, 188, 138, 192);
  g.quadraticCurveTo(110, 214, 70, 214);
  g.quadraticCurveTo(48, 214, 40, 200);
  g.closePath();
  g.fill();
  // 袖口
  g.fillRect(0, 186, 56, 40);
  g.globalCompositeOperation = 'destination-out';
  g.lineWidth = 4;
  g.strokeStyle = '#000';
  for (const [x0, y0, x1, y1] of [[150, 132, 120, 140], [146, 156, 118, 160], [134, 178, 108, 180], [200, 88, 182, 94]]) {
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
  }
  g.beginPath();
  g.arc(90, 170, 10, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const _v = new THREE.Vector3();

export class StageDirector {
  constructor(engine, parent) {
    this.e = engine;
    this.objective = null;
    this.prevId = null;
    this.stableT = 0;
    this.callT = 2.5;
    this.warm = 0;
    this.warmTickT = 0;
    this.idle = 0;
    this.handT = -1;
    this.spot = new THREE.Vector3(0, 10, 0);
    this.spotVel = new THREE.Vector3();
    this.spotAlpha = 0;
    this.gaze = { x: 0, z: 0, w: 0 };
    this.steamBias = new THREE.Vector2();

    const tex = radialTexture();
    this.pool = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })
    );
    // 追光是照在画上的光：先画它，影子再压在上面（不然光盖在影子上，影子就被"洗白"了）
    this.pool.renderOrder = 1;
    this.pool.userData.inkFx = true;
    this.pool.frustumCulled = false;
    parent.add(this.pool);
    const coneGeo = new THREE.ConeGeometry(1, 1, 32, 1, true);
    coneGeo.translate(0, -0.5, 0);
    this.cone = new THREE.Mesh(
      coneGeo,
      new THREE.MeshBasicMaterial({ color: 0xffe3a6, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
    );
    this.cone.userData.inkFx = true;
    this.cone.frustumCulled = false;
    parent.add(this.cone);
    this.coneTop = new THREE.Vector3(0, 33.5, 14);
    this.hand = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 2.6),
      new THREE.MeshBasicMaterial({ map: handTexture(), color: 0x141a3c, transparent: true, opacity: 0, depthWrite: false })
    );
    this.hand.userData.inkFx = true;
    this.hand.renderOrder = 4;
    this.hand.frustumCulled = false;
    parent.add(this.hand);
    this._handFrom = new THREE.Vector3();
    this._handTo = new THREE.Vector3();
  }

  reset() {
    this.objective = null;
    this.prevId = null;
    this.stableT = 0;
    this.callT = 2.5;
    this.warm = 0;
    this.idle = 0;
    this.handT = -1;
    this.spotAlpha = 0;
    this.pool.material.opacity = 0;
    this.cone.material.opacity = 0;
    this.hand.material.opacity = 0;
    this.gaze.w = 0;
  }

  _leafPos(leafId, lx, ly, lz = 0.6) {
    return this.e.screenSystem.leafToWorld(leafId, lx, ly, lz, new THREE.Vector3());
  }

  _vesselPos(id, dy = 0) {
    const v = this.e.vessels.find((x) => x.id === id);
    if (!v) return null;
    const p = this.e._getVesselWorldPos(v, new THREE.Vector3());
    p.y += dy + (v.isOuterRig ? 0 : v.height * 0.6);
    return p;
  }

  /** 现在"该做的下一件事"：{ id, pos, kind, hostId?, dragX?, r } */
  computeObjective() {
    const e = this.e;
    const st = e.stage || {};
    const sp = e.shadowPlay;
    const d = e.dish;
    const host = e.getCurrentHost();
    const onLamp = host?.kind === 'outerShadowLamp';
    const lampObj = () => ({ id: 'possess-lamp', pos: this._vesselPos('rig-shadowlamp', -2.0), kind: 'possess', hostId: 'rig-shadowlamp', r: 3 });
    const dishPos = () => e._getDishWorldPos(new THREE.Vector3());
    if (e.state === 'theater_wave1') {
      const b = e.leavesMap['leaf-bianhe'];
      const mw = e.moonWindow;
      const pl = e.plaques;
      // 1) 月洞里那幅画：把菜扔进去
      if (mw && mw.waitingDish) {
        if (d.leafId !== 'leaf-fanlou') return null;
        return { id: 'moon-window', pos: mw.worldCenter(new THREE.Vector3()), kind: 'throw', r: 1.7 };
      }
      // 2) 菜进了画：拎画顶的金环，把这一整幅提出来，放进屏风让开的缝里
      if (mw && mw.state === 'inside') {
        const ss = e.screenSystem;
        const s = ss.getSlotIndex(ss.pocketed || 'leaf-bianhe');
        const to = new THREE.Vector3(ss.targetAssemblyOffsetX + ss.slotLocalX(Math.max(0, s)), 14.5, 3);
        return { id: 'pull-ring', pos: mw.ringWorld(new THREE.Vector3()), kind: 'drag', dragTo: to, r: 0.7 };
      }
      if (mw && mw.active) return null; // 推镜、提画、撑开的那几秒：让它自己演
      // 3) 春暖 / 冬寒两块匾对调
      if (!e.stage.plaquesSwapped) {
        if (!pl?.live) return null;
        return { id: 'swap-plaque', pos: pl.worldCenter('spring', new THREE.Vector3()), kind: 'drag', dragTo: pl.worldCenter('winter', new THREE.Vector3()), r: 1.8 };
      }
      if (!b.riverThawed) return null;
      // 4) 冰化了：菜沉进水里，满月的潮把它牵进月心（不用动手）；万一菜没在水里，就用影云把它放进水
      if (d.leafId === 'leaf-bianhe' && (d.underwater || d.onWater || Math.abs(d.y - (BIANHE.RIVER_Y + 0.1)) < 0.6 || e.springThawT > 0)) {
        return { id: 'moon', pos: this._leafPos('leaf-bianhe', 0, BIANHE.RIVER_Y), kind: 'watch', r: 3 };
      }
      if (!sp.active || sp.acquiring) return null;
      if (!onLamp) return lampObj();
      if (!d.onShadow) return { id: 'catch', pos: dishPos(), kind: 'catch', r: 2 };
      const side = d.leafId === 'leaf-bianhe' && d.x > 0 ? 1 : -1;
      return { id: 'drop-water', pos: this._leafPos('leaf-bianhe', side * (BIANHE.R_OUT + 1.8), BIANHE.RIVER_Y + 0.5), kind: 'drop', r: 1.8 };
    }
    if (e.state === 'theater_wave2') {
      const jg = e.leavesMap['leaf-jiguan'];
      const ds = e.leavesMap['leaf-dengshi'];
      const ss = e.screenSystem;
      if (!jg.revived) {
        if (!st.waterLinked) {
          // 先排屏：机关坊得紧挨在汴河右手边（它的水道口开在左边画框上）
          if (ss.neighborOf('leaf-bianhe', 1) !== 'leaf-jiguan') {
            const lf = ss.leaves.get('leaf-jiguan');
            const hp = new THREE.Vector3();
            lf.frame.handleGroup.getWorldPosition(hp);
            const sB = ss.getSlotIndex('leaf-bianhe');
            const slotX = ss.assemblyOffsetX + (Math.min(3, sB + 1) - 1.5) * ss.span;
            return { id: 'drag-jiguan', pos: hp, kind: 'drag', dragX: slotX, dragLeaf: 'leaf-jiguan', r: 3 };
          }
          // 再折：两扇之间那枚合页金枢一点，屏风折起来，河就往折缝里流
          const h = ss.hingeBetween('leaf-bianhe', 'leaf-jiguan');
          if (h >= 0 && !ss.hinges[h]) {
            ss.pulseHinge(h, 0.4);
            return { id: 'fold', pos: ss.hingeWorldPos(h, new THREE.Vector3()), kind: 'touch', hinge: h, r: 1.6 };
          }
          return { id: 'flow', pos: this._leafPos('leaf-bianhe', 10.8, BIANHE.RIVER_Y + 0.3), kind: 'watch', r: 2 };
        }
        const wheel = e.jiguanWheel;
        if (wheel && !wheel.complete) {
          if (sp.acquiring) return null;
          if (!onLamp) return lampObj();
          if (sp.active !== 'bridge') return { id: 'swap-bridge', pos: this._vesselPos('rig-shadowlamp', -2.0), kind: 'swap', r: 3 };
          return { id: 'match-wheel', pos: this._leafPos('leaf-jiguan', WHEEL.cx, WHEEL.cy + WHEEL.R * 0.55), kind: 'match', r: 3.4 };
        }
        if (d.leafId !== 'leaf-jiguan') {
          if (d.leafId === 'leaf-bianhe' && (d.onWater || d.underwater || Math.abs(d.y - (BIANHE.RIVER_Y + 0.1)) < 0.35)) {
            return { id: 'flow', pos: this._leafPos('leaf-bianhe', 10.8, BIANHE.RIVER_Y + 0.3), kind: 'watch', r: 2 };
          }
          if (!onLamp) return lampObj();
          if (!d.onShadow) return { id: 'catch', pos: dishPos(), kind: 'catch', r: 2 };
          return { id: 'carry-flume', pos: this._leafPos('leaf-jiguan', -10.4, WHEEL.inletY + 0.6), kind: 'carry', r: 2 };
        }
        if (wheel?.carry) return { id: 'ride-wheel', pos: this._leafPos('leaf-jiguan', WHEEL.cx + 1.6, WHEEL.cy + WHEEL.R), kind: 'watch', r: 2.4 };
        if (!jg.chimeActivated || jg.coreShieldMesh?.visible) return { id: 'chime', pos: this._vesselPos('jiguan-chimes', 0.4), kind: 'possess', hostId: 'jiguan-chimes', r: 2.4 };
        return { id: 'core', pos: this._leafPos('leaf-jiguan', 0, 17.2), kind: 'touch', r: 2.4 };
      }
      if (!ds.revived) {
        if (!st.dengshiAwake) {
          if (!sp.has('figure') || sp.acquiring) return null;
          if (!onLamp) return lampObj();
          if (sp.active !== 'figure') return { id: 'swap-figure', pos: this._vesselPos('rig-shadowlamp', -2.0), kind: 'swap', r: 3 };
          const g = e.gong;
          return { id: 'strike-gong', pos: this._leafPos('leaf-dengshi', g.center.x, g.center.y), kind: 'strike', r: 2.2 };
        }
        if (ds.litCount < 8) {
          let best = null;
          let bestD = Infinity;
          const dl = d.leafId === 'leaf-dengshi' ? d : null;
          for (const fl of ds.fishLanterns) {
            if (fl.lit) continue;
            const dd = dl ? Math.hypot(fl.lx - d.x, fl.ly - d.y) : Math.abs(fl.lx + 10) + fl.ly * 0.2;
            if (dd < bestD) {
              bestD = dd;
              best = fl;
            }
          }
          if (best) return { id: `lantern-${best.index}`, pos: this._leafPos('leaf-dengshi', best.lx, best.ly), kind: 'touch', r: 1.6 };
        }
        const eye = ds.dragonEyeLocal;
        return { id: 'eye', pos: this._leafPos('leaf-dengshi', eye.lx, eye.ly), kind: 'touch', r: 1.4 };
      }
    }
    return null;
  }

  /** 玩家此刻"热"不热：在瞄 / 在靠近目标 */
  _warmth(obj) {
    const e = this.e;
    if (!obj) return 0;
    if (obj.hostId && e.hoveredTargetId === obj.hostId && e.bulletTime) return 1;
    if (obj.kind === 'drag') {
      if (obj.dragTo) {
        // 提画 / 换匾：拖着的东西离目标越近越"热"
        const ds = e.dragState;
        let p = null;
        if (ds?.type === 'moonRing') p = e.moonWindow.ringWorld(_v);
        else if (ds?.type === 'plaque') p = e.plaques.worldHook(ds.kind, _v);
        if (p) return THREE.MathUtils.clamp(1 - Math.hypot(p.x - obj.dragTo.x, p.y - obj.dragTo.y) / 24, 0, 1);
        return e.hoveredGrab ? 0.6 : 0;
      }
      const lf = e.screenSystem.leaves.get(obj.dragLeaf || 'leaf-jiguan');
      if (lf?.dragging) {
        const dx = Math.abs(e.screenSystem.assemblyOffsetX + lf.curX - obj.dragX);
        return THREE.MathUtils.clamp(1 - dx / 26, 0, 1);
      }
      return e.hoveredHandleLeafId === (obj.dragLeaf || 'leaf-jiguan') ? 0.6 : 0;
    }
    if (obj.kind === 'throw') {
      if (e.charging) return e.assistLockId === 'portal-leaf-fanlou' ? 1 : 0.35;
      const dp = e._getDishWorldPos(_v);
      return THREE.MathUtils.clamp(1 - dp.distanceTo(obj.pos) / 10, 0, 1) * 0.6;
    }
    if (obj.kind === 'touch' && obj.hinge !== undefined) {
      return e.hoveredHingeIdx === obj.hinge ? 1 : 0;
    }
    const sp = e.shadowPlay;
    if (obj.kind === 'match' || obj.kind === 'strike' || obj.kind === 'carry' || obj.kind === 'catch' || obj.kind === 'drop') {
      const s = _v.set(sp.state.sx, sp.state.sy, 0);
      const dist = Math.hypot(s.x - obj.pos.x, s.y - obj.pos.y);
      return THREE.MathUtils.clamp(1 - dist / 14, 0, 1);
    }
    const dp = e._getDishWorldPos(_v);
    return THREE.MathUtils.clamp(1 - dp.distanceTo(obj.pos) / 16, 0, 1);
  }

  update(dt, active) {
    const e = this.e;
    let obj = null;
    try {
      obj = active ? this.computeObjective() : null;
    } catch (err) {
      obj = null;
    }
    this.objective = obj;
    // 换影人的提示：挂架上要用的那一件跳起来
    if (e.shadowPlay) e.shadowPlay.wanted = obj?.id === 'swap-bridge' ? 'bridge' : obj?.id === 'swap-figure' ? 'figure' : null;
    // 换了目标：上一件事做成了 → 锣鼓"四击头"
    const id = obj ? obj.id : null;
    if (id !== this.prevId) {
      if (this.prevId && id && active) e.cb.onAudio?.('cueDone', { from: this.prevId, to: id });
      this.prevId = id;
      this.stableT = 0;
      this.callT = 1.6;
      this.handT = -1;
    }
    this.stableT += dt;
    const busy = e.keys.size > 0 || e.pointerDown;
    this.idle = busy ? 0 : this.idle + dt;

    // 1) 追光
    const want = obj ? 1 : 0;
    this.spotAlpha += (want - this.spotAlpha) * Math.min(1, dt * 2.2);
    if (obj) {
      // 临界阻尼地游过去（不是瞬移）
      const k = 9;
      const c = 2 * Math.sqrt(k);
      _v.copy(obj.pos).sub(this.spot).multiplyScalar(k).addScaledVector(this.spotVel, -c);
      this.spotVel.addScaledVector(_v, dt);
      this.spot.addScaledVector(this.spotVel, dt);
    }
    const pulse = 0.5 + 0.5 * Math.sin(e.elapsed * 3.1);
    const r = (obj?.r || 2.5) * (1.05 + pulse * 0.12);
    this.pool.position.set(this.spot.x, this.spot.y, Math.max(this.spot.z, 0) + 0.9);
    this.pool.scale.set(r * 2.6, r * 2.6, 1);
    // 镜头凑得很近时（月洞特写），这一圈光会盖满半个屏幕、把画洗白——近景里特写本身就是"指路"，光池收淡
    const camD = e.cameraRef ? e.cameraRef.position.distanceTo(this.pool.position) : 60;
    const nearFade = THREE.MathUtils.smoothstep(camD, 9, 30);
    this.pool.material.opacity = this.spotAlpha * (0.32 + 0.16 * pulse + this.warm * 0.2) * (0.12 + 0.88 * nearFade);
    const top = this.coneTop.set(this.spot.x * 0.7, 33.5, 14);
    const dir = _v.copy(this.pool.position).sub(top);
    const len = dir.length() || 1;
    this.cone.position.copy(top);
    this.cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.divideScalar(len));
    this.cone.scale.set(r * 0.95, len, r * 0.95);
    this.cone.material.opacity = this.spotAlpha * (0.05 + 0.03 * pulse) * nearFade;
    this.pool.visible = this.spotAlpha > 0.01;
    this.cone.visible = this.spotAlpha > 0.01;

    // 2) 看客的眼
    this.gaze.x = this.spot.x;
    this.gaze.z = this.spot.z;
    this.gaze.w += ((obj ? 1 : 0) - this.gaze.w) * Math.min(1, dt * 1.5);

    // 3) 呼应
    const warm = this._warmth(obj);
    this.warm += (warm - this.warm) * Math.min(1, dt * 5);
    if (obj && active) {
      this.callT -= dt;
      const pan = THREE.MathUtils.clamp((obj.pos.x - (e.cameraRef?.position.x || 0)) / 40, -1, 1);
      if (this.callT <= 0 && this.idle > 1.2) {
        this.callT = 3.4;
        e.cb.onAudio?.('cueCall', { pan, kind: obj.kind });
      }
      this.warmTickT -= dt;
      if (this.warm > 0.35 && this.warmTickT <= 0) {
        this.warmTickT = 0.55 - this.warm * 0.3;
        e.cb.onAudio?.('cueWarm', { warm: this.warm, pan });
      }
    }

    // 4) 热气指路
    if (obj) {
      const dp = e._getDishWorldPos(_v);
      const dx = obj.pos.x - dp.x;
      const dy = obj.pos.y - dp.y;
      const L = Math.hypot(dx, dy) || 1;
      this.steamBias.set((dx / L) * 1.6, (dy / L) * 0.6);
    } else {
      this.steamBias.set(0, 0);
    }
    e.steamBias = this.steamBias;

    // 5) 影手：愣住太久，签手比划一下
    const handIdle = obj && this.idle > 9 && this.stableT > 6;
    if (handIdle && this.handT < 0) {
      this.handT = 0;
      const from = obj.kind === 'drag' || obj.hinge !== undefined ? obj.pos.clone() : e._getDishWorldPos(new THREE.Vector3());
      if (obj.hinge !== undefined) from.y += 4;
      this._handFrom.copy(from);
      this._handTo.copy(obj.kind === 'drag' ? obj.dragTo || new THREE.Vector3(obj.dragX, obj.pos.y, obj.pos.z) : obj.pos);
      e.cb.onAudio?.('cueHand');
    }
    if (this.handT >= 0) {
      this.handT += dt;
      const T = 2.4;
      const k = Math.min(1, this.handT / T);
      const ease = k * k * (3 - 2 * k);
      const p = _v.lerpVectors(this._handFrom, this._handTo, ease);
      p.y += Math.sin(ease * Math.PI) * 2.4 + 1.2;
      this.hand.position.set(p.x - 0.9, p.y, Math.max(p.z, 0) + 1.2);
      this.hand.rotation.z = -0.3 + Math.sin(this.handT * 6) * 0.06;
      this.hand.material.opacity = Math.sin(k * Math.PI) * 0.7;
      if (this.handT > T + 3.5) this.handT = -1;
    } else {
      this.hand.material.opacity = 0;
    }
  }
}
