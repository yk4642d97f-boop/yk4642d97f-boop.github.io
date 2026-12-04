import * as THREE from 'three';
import { FLOOR_LAYOUT, SONG_PALETTE } from '../config/songPalette.js';
import { VESSEL_CONFIGS, MANAGER_PATROLS } from './VesselsData.js';
import {
  createDishMesh,
  createVesselMesh,
  createStoryNpcMesh,
} from '../world/SongPropsBuilder.js';
import { createSteamPuffTexture, createDiegeticGlyphTexture, createBrushRingTexture } from '../world/ProceduralTextures.js';

let _inkDotTex = null;
function inkDotTexture() {
  if (_inkDotTex) return _inkDotTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  g.beginPath();
  g.arc(32, 32, 20, 0, Math.PI * 2);
  g.fillStyle = '#ffffff';
  g.fill();
  g.lineWidth = 7;
  g.strokeStyle = '#22305e';
  g.stroke();
  _inkDotTex = new THREE.CanvasTexture(c);
  _inkDotTex.colorSpace = THREE.SRGBColorSpace;
  return _inkDotTex;
}
import { buildThreeScreenWorlds, buildScenicSlides } from '../theater/ScreenWorldsBuilder.js';
import { buildGrandTheater } from '../theater/GrandTheaterBuilder.js';
import { FoldingScreenSystem } from '../theater/FoldingScreenSystem.js';

const LAUNCHABLE_KINDS = new Set([
  'steamer', 'waiter', 'kettle', 'cuju', 'acrobat', 'official', 'lantern',
  'iceSled', 'sailBoat', 'waterWheel',
  'springStage', 'pinballGear',
  'fireworkMortar', 'kiteGlider',
  'outerPulley',
]);

/**
 * 核心引擎（一体化剧场版）：
 * - 序幕 Act 0 (state: 'playing')：完整保留三层大宋樊楼送蟹酿橙引子
 * - 揭幕转场 (state: 'reveal')：送达老秀才后镜头大幅拉远，露出百年落雪空剧场与四折黑漆鎏金立体围屏
 * - 剧场双浪 (state: 'theater_wave1' -> 'theater_wave2')：零新增按键的“一体两态”操作，打通屏内器物 + 屏外巨物 + 折屏换序 + 拉洋片抽插 + 破框连击
 * - 终局奇观 (state: 'finale' -> 'ending')：四屏展平破框合卷，万盏孔明灯融尽积雪，88位看客满堂喝彩
 */
export class GameEngine {
  constructor(scene, fanlouRefs, callbacks) {
    this.scene = scene;
    this.worldRefs = fanlouRefs;
    this.cb = callbacks;

    this.keys = new Set();
    this.mouseNdc = new THREE.Vector2(0, 0);
    this.mouseWorld = new THREE.Vector3(0, 5, 0);
    this.raycaster = new THREE.Raycaster();
    this.mouseActive = false;
    this.pointerDown = false;
    this.spaceDown = false;

    // title | intro | playing | reveal | theater_wave1 | theater_wave2 | finale | ending
    this.state = 'title';
    this.theaterWave = 0; // 0 = Act 0, 1 = Wave 1 (Leaves 0..1), 2 = Wave 2 (Leaves 0..3)
    this.introTimer = 0;
    this.revealTimer = 0;
    this.finaleTimer = 0;
    this.bulletTime = false;
    this.inkMix = 0;
    this.borderFlash = 0;
    this.stageWarmth = 0.25;
    this.rippleCenter = new THREE.Vector2(0.5, 0.5);

    this.hitstopTimer = 0;
    this.cameraShake = 0;
    this.idleTimer = 0;
    this.charging = false;
    this.chargeTime = 0;
    this.chargeKey = null;

    // 剧场导演拖拽状态（屏风提手换序 / 拉洋片景片抽插）
    this.dragState = null;
    this.hoveredHandleLeafId = null;
    this.hoveredHingeIdx = -1;
    this.hoveredSlideId = null;
    this.directorUsed = false;
    this.guidePaused = false;
    this.directorProgress = { hinge: false, swapOrSlide: false, outerRig: false };
    this.wave2DrumAwakened = false;
    this.hatch12Open = 0;
    this.hatch23Open = 0;
    this.hatch12Pulse = 0;
    this.hatch23Pulse = 0;

    // 手感与性能增强态：零 GC 复用向量、连续微调瞄准、右键蓄力、输入缓冲、完美接力、剧场路标
    this._v1 = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._v3 = new THREE.Vector3();
    this._v4 = new THREE.Vector3();
    this.aimSteer = 0;
    this.aimSteerTarget = 0;
    this.rightMouseCharging = false;
    this.pointerDownTime = 0;
    this.lockedAimTargetId = null;
    this.assistLockId = null;
    this.assistPull = 0;
    this.chargeRatio = 0;
    this.chargeFullPulse = 0;
    this.bufferedLaunchTimer = 0;
    this.bufferedRelease = null;
    this.lastCatchTime = -10;
    this.dishSquash = 1.0;
    this.fovKick = 0;
    this.baseFov = 0;
    this.activeTheaterFocus = 'leaf-bianhe';
    this.waypointPingTimer = 0;

    // 手感 2.0：阻尼弹簧镜头、子弹时间缓入缓出、菜碗拖尾与落地 / 出手反馈
    this._v5 = new THREE.Vector3();
    this.timeScale = 1;
    this.camVel = { x: 0, y: 0, z: 0 };
    this.dishVelSmooth = new THREE.Vector2();
    this.chargeTickTimer = 0;
    this.landPuffCooldown = 0;

    // 连击与剧场成长数据
    this.borderCombo = 0;
    this.borderComboTimer = 0;
    this.maxCombo = 0;
    this.audienceCount = 0;
    this.audienceTarget = 0;
    this.cheerBoost = 0;
    this.bellowsGaleTimer = 0;
    this.pulleyDropCooldown = 0;
    this.cameraRef = null;

    // 构建另外三折屏风、4 枚拉洋片景片、以及百年老瓦舍大剧场
    const otherLeaves = buildThreeScreenWorlds();
    this.leavesMap = {
      'leaf-fanlou': {
        id: 'leaf-fanlou',
        title: '大宋樊樓',
        shortTitle: '樊樓',
        root: fanlouRefs.root,
        revived: true,
        warmth: 1,
        ...fanlouRefs,
      },
      ...otherLeaves,
    };
    this.slides = buildScenicSlides();
    this.screenSystem = new FoldingScreenSystem(scene, this.leavesMap, this.slides);
    this.grandTheater = buildGrandTheater(scene);

    // 蟹酿橙物理态（在屏内时 x,y 为所属屏风的局部坐标 lx,ly；在 'outer' 时为世界坐标）
    this.dishMesh = createDishMesh();
    this.scene.add(this.dishMesh);
    this.dish = {
      leafId: 'leaf-fanlou',
      x: -7.6,
      y: 2.25,
      vx: 0,
      vy: 0,
      temp: 96,
      integrity: 100,
      floor: 1,
      checkpointIdx: 0,
      onHostId: 'steamer-1',
      resetFreeze: 0,
      launchGrace: 0,
      stuckTimer: 0,
    };

    // 灶火小灵
    this.spiritGroup = this._createSpiritVisual();
    this.scene.add(this.spiritGroup);
    this.spirit = {
      x: -7.6,
      y: 1.8,
      z: 0.48,
      flying: false,
      startX: 0,
      startY: 0,
      startZ: 0.48,
      endX: 0,
      endY: 0,
      endZ: 0.48,
      t: 0,
      targetId: null,
    };

    this.aimRibbon = this._createAimRibbon(22);
    this.scene.add(this.aimRibbon);
    this.trajectoryDots = this._createTrajectoryDots(28);
    this.landingRingMesh = this._createLandingRingVisual();
    this.scene.add(this.landingRingMesh);
    this.waypointGroup = this._createWaypointGroup();
    this.scene.add(this.waypointGroup.group);
    this.particlePool = this._createSpriteParticlePool(110);
    this.dishTrail = this._createDishTrail(26);
    this.scene.add(this.dishTrail.mesh);
    this.chargeArcMesh = this._createChargeArcVisual();
    this.scene.add(this.chargeArcMesh);
    this.guideFirefly = this._createGuideFirefly();
    this.scene.add(this.guideFirefly.group);
    this.shieldAuraSprite = this._createShieldAuraSprite();
    this.dishMesh.add(this.shieldAuraSprite);

    // 器物集合（樊楼器物 + 三折新世界器物 + 5 座屏外剧场巨物机关）
    this.vessels = [];
    this.managers = [];
    this.usedKinds = new Set();
    this._spawnEntities();

    this.currentHostId = 'steamer-1';
    this.hoveredTargetId = null;
    this.hops = 0;
    this.elapsed = 0;
    this.shockwaveCooldown = 0;
    this.actionCooldown = 0;
    this.lastEventTime = 0;
    this.coldGustTimer = 0;
    this.coldGustActive = false;

    this._initGoalBeacon();
    this.resetGame('title');
  }

  _createSpiritVisual() {
    const g = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 14, 12),
      new THREE.MeshBasicMaterial({ color: 0xffe073 })
    );
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createSteamPuffTexture(),
        color: 0xff6229,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    halo.scale.set(1.25, 1.25, 1);
    const light = new THREE.PointLight(0xff7729, 2.6, 7.5);
    g.add(core, halo, light);
    return g;
  }

  _createAimRibbon(segments) {
    const vertexCount = (segments + 1) * 2;
    const positions = new Float32Array(vertexCount * 3);
    const indices = [];
    for (let i = 0; i < segments; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setIndex(indices);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xff462b,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.userData.segments = segments;
    return mesh;
  }

  _createDishTrail(n) {
    const positions = new Float32Array(n * 2 * 3);
    const colors = new Float32Array(n * 2 * 4);
    const idx = [];
    for (let i = 0; i < n - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 4));
    geo.setIndex(idx);
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    mesh.visible = false;
    return { mesh, pts: Array.from({ length: n }, () => new THREE.Vector3()), count: 0, n, fade: 0 };
  }

  _updateDishTrail(dt, dishWp) {
    const tr = this.dishTrail;
    if (!tr) return;
    const airborne = !this.dish.onHostId && this.isInteractivePlay();
    tr.fade += ((airborne ? 1 : 0) - tr.fade) * Math.min(1, dt * (airborne ? 14 : 5));
    if (tr.count === 0 || tr.pts[0].distanceTo(dishWp) > 3.5) {
      for (const p of tr.pts) p.copy(dishWp);
      tr.count = 1;
    } else if (tr.pts[0].distanceTo(dishWp) > 0.07) {
      for (let i = tr.n - 1; i > 0; i--) tr.pts[i].copy(tr.pts[i - 1]);
      tr.pts[0].copy(dishWp);
    } else {
      tr.pts[0].copy(dishWp);
    }
    if (!airborne) {
      for (let i = 1; i < tr.n; i++) tr.pts[i].lerp(tr.pts[i - 1], Math.min(1, dt * 9));
    }
    const pos = tr.mesh.geometry.attributes.position;
    const col = tr.mesh.geometry.attributes.color;
    const heat = this.dish.temp / 100;
    for (let i = 0; i < tr.n; i++) {
      const p = tr.pts[i];
      const prev = tr.pts[Math.max(0, i - 1)];
      const next = tr.pts[Math.min(tr.n - 1, i + 1)];
      let dx = prev.x - next.x;
      let dy = prev.y - next.y;
      const len = Math.hypot(dx, dy) || 1;
      dx /= len;
      dy /= len;
      const t = i / (tr.n - 1);
      const w = (Math.pow(1 - t, 0.75) * 0.4 + 0.012) * (0.4 + 0.6 * tr.fade);
      pos.setXYZ(i * 2, p.x - dy * w, p.y + dx * w, p.z + 0.06);
      pos.setXYZ(i * 2 + 1, p.x + dy * w, p.y - dx * w, p.z + 0.06);
      const g = 0.4 + 0.45 * t + (1 - heat) * 0.25;
      const b = 0.1 + 0.55 * t + (1 - heat) * 0.6;
      const a = Math.pow(1 - t, 1.1) * 0.95 * tr.fade;
      col.setXYZW(i * 2, 1.0, Math.min(1, g), Math.min(1, b), a);
      col.setXYZW(i * 2 + 1, 1.0, Math.min(1, g), Math.min(1, b), a);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    tr.mesh.visible = tr.fade > 0.02;
  }

  /** 菜碗砸地 / 砸台：压扁、溅汤、轻震 —— 不再"退回本层"，只罚一点温度 */
  _onDishImpact(impact) {
    const wp = this._getDishWorldPos(this._v5);
    this.dishSquash = Math.min(this.dishSquash, Math.max(0.56, 1 - impact * 0.03));
    if (this.landPuffCooldown <= 0) {
      this.landPuffCooldown = 0.14;
      this._spawnParticles(wp.x, wp.y - 0.2, impact > 11 ? 10 : 5, 0xfff3dc, false, wp.z + 0.3);
      this.cb.onAudio?.(impact > 11 ? 'splat' : 'land');
    }
    if (impact > 11 && this.isInteractivePlay()) {
      this.cameraShake = Math.max(this.cameraShake, 0.16);
      this.dish.temp = Math.max(0, this.dish.temp - 3);
      this.dish.integrity = Math.max(30, this.dish.integrity - 4);
      this._spawnParticles(wp.x, wp.y, 6, 0xf6b844, true, wp.z + 0.35);
      this._emitCommentary('splat', '咚！汤汁溅了几滴，稳住再来！');
    }
  }

  /** 出手：器物一挤、菜碗一拉、镜头轻推、呼地一声 */
  _onLaunchFeedback(host, wasCharged) {
    const full = wasCharged >= 0.5;
    this.dishSquash = 1.3;
    host.actionPulse = Math.max(host.actionPulse, 1.0);
    this.fovKick = Math.min(this.fovKick, full ? -2.2 : -1.0);
    this.cb.onAudio?.('launch', full ? 1 : 0);
    const wp = this._getDishWorldPos(this._v5);
    this._spawnParticles(wp.x, wp.y - 0.25, full ? 8 : 4, 0xfff3dc, false, wp.z + 0.3);
    if (full) this.cameraShake = Math.max(this.cameraShake, 0.08);
  }

  /** 临界阻尼弹簧（与 Unity SmoothDamp 同构） */
  _smoothDamp(cur, target, key, smoothTime, dt) {
    const omega = 2 / Math.max(0.0001, smoothTime);
    const x = omega * dt;
    const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const change = cur - target;
    const temp = (this.camVel[key] + omega * change) * dt;
    this.camVel[key] = (this.camVel[key] - omega * temp) * exp;
    return target + (change + temp) * exp;
  }

  _createChargeArcVisual() {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffd25a,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(new THREE.RingGeometry(1.12, 1.34, 28), mat);
    mesh.visible = false;
    return mesh;
  }

  _createGuideFirefly() {
    const group = new THREE.Group();
    group.visible = false;
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xffdf7a })
    );
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createSteamPuffTexture(),
        color: 0xff7033,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    halo.scale.set(1.2, 1.2, 1);
    group.add(orb, halo);
    const trail = [];
    for (let i = 0; i < 6; i++) {
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(0.075, 8, 8),
        new THREE.MeshBasicMaterial({
          color: 0xffc857,
          transparent: true,
          opacity: 0.65 - i * 0.09,
        })
      );
      group.add(dot);
      trail.push(dot);
    }
    return { group, orb, trail };
  }

  _createShieldAuraSprite() {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createSteamPuffTexture(),
        color: 0xffcf6e,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    sp.scale.set(2.4, 2.4, 1);
    sp.position.set(0, 0.3, 0.15);
    return sp;
  }

  setGuidePaused(flag) {
    this.guidePaused = Boolean(flag);
  }

  _createTrajectoryDots(count) {
    const dots = [];
    const tex = inkDotTexture();
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex,
        color: 0xffffff,
        transparent: true,
        depthWrite: false,
        opacity: 0.95 - (i / count) * 0.6,
      });
      const m = new THREE.Sprite(mat);
      m.renderOrder = 4;
      const t = i / Math.max(1, count - 1);
      m.scale.setScalar(1.05 - t * 0.45);
      m.visible = false;
      this.scene.add(m);
      dots.push(m);
    }
    return dots;
  }

  _createLandingRingVisual() {
    const g = new THREE.Group();
    const outerMat = new THREE.MeshBasicMaterial({
      map: createBrushRingTexture('white'),
      color: 0xfff0d0,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const outer = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), outerMat);
    const inner = new THREE.Mesh(
      new THREE.CircleGeometry(0.2, 16),
      new THREE.MeshBasicMaterial({
        color: 0xffe478,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    g.add(outer, inner);
    g.userData.outerMat = outerMat;
    g.visible = false;
    return g;
  }

  _createWaypointGroup() {
    const group = new THREE.Group();
    group.visible = false;

    const chevronMat = new THREE.MeshBasicMaterial({
      color: 0xffd25a,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const chevron = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.05, 4), chevronMat);
    chevron.rotation.x = Math.PI;
    chevron.position.set(0, 2.3, 0);

    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xff5a36,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const halo = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.32, 28), haloMat);

    const dragArrow = new THREE.Group();
    dragArrow.visible = false;
    const shaft = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 0.22, 0.2),
      new THREE.MeshBasicMaterial({ color: 0xffdf7a, transparent: true, opacity: 0.88 })
    );
    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.48, 0.9, 6),
      new THREE.MeshBasicMaterial({ color: 0xff5a36, transparent: true, opacity: 0.92 })
    );
    tip.rotation.z = -Math.PI / 2;
    tip.position.set(2.3, 0, 0);
    dragArrow.add(shaft, tip);

    const crumbs = [];
    const crumbGeo = new THREE.SphereGeometry(0.14, 8, 8);
    for (let i = 0; i < 8; i++) {
      const cm = new THREE.Mesh(
        crumbGeo,
        new THREE.MeshBasicMaterial({
          color: 0xffd86b,
          transparent: true,
          opacity: 0.72 - i * 0.05,
        })
      );
      this.scene.add(cm);
      cm.visible = false;
      crumbs.push(cm);
    }

    group.add(chevron, halo, dragArrow);
    return { group, chevron, halo, dragArrow, crumbs };
  }

  setTheaterFocus(leafId) {
    if (leafId === 'leaf-bianhe' || leafId === 'leaf-jiguan' || leafId === 'leaf-dengshi') {
      this.activeTheaterFocus = leafId;
      this.waypointPingTimer = 1.8;
    }
  }

  pingActiveStep() {
    this.waypointPingTimer = 2.4;
    this.cb.onAudio?.('guidePing');
  }

  _createSpriteParticlePool(size) {
    const tex = createSteamPuffTexture();
    const pool = [];
    for (let i = 0; i < size; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex,
        color: 0xfff6e5,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.scene.add(sprite);
      pool.push({
        sprite,
        active: false,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 1,
        baseScale: 0.4,
      });
    }
    return pool;
  }

  _initGoalBeacon() {
    this.goalBeacon = new THREE.Mesh(
      new THREE.TorusGeometry(0.84, 0.05, 8, 28),
      new THREE.MeshBasicMaterial({
        color: 0xffb347,
        transparent: true,
        opacity: 0.72,
      })
    );
    this.goalBeacon.position.set(FLOOR_LAYOUT.goal.x - 0.1, FLOOR_LAYOUT.goal.y + 0.05, 0.15);
    this.goalBeacon.rotation.x = Math.PI / 2;
    this.worldRefs.root.add(this.goalBeacon);
  }

  _spawnEntities() {
    // 1) 樊楼器物（挂入 leaf-fanlou 根节点，随屏风一起折叠换序）
    for (const cfg of VESSEL_CONFIGS) {
      const mesh = createVesselMesh(cfg.kind);
      mesh.position.set(cfg.x, cfg.y, 0);
      this.worldRefs.root.add(mesh);
      this.vessels.push({
        ...cfg,
        leafId: 'leaf-fanlou',
        lx: cfg.x,
        ly: cfg.y,
        baseX: cfg.x,
        baseY: cfg.y,
        prevX: cfg.x,
        prevY: cfg.y,
        vx: 0,
        vy: 0,
        tilt: 0,
        actionPulse: 0,
        steamConeTimer: 0,
        shockTimer: 0,
        guidePulseTimer: 0,
        mesh,
      });
    }

    for (const mCfg of MANAGER_PATROLS) {
      const mesh = createStoryNpcMesh('manager');
      mesh.position.set(mCfg.x, mCfg.y, 0.25);
      this.worldRefs.root.add(mesh);
      this.managers.push({ ...mCfg, baseX: mCfg.x, mesh });
    }

    // 2) 其余三折屏风器物
    for (const leafId of ['leaf-bianhe', 'leaf-jiguan', 'leaf-dengshi']) {
      const leaf = this.leavesMap[leafId];
      for (const v of leaf.vessels) {
        v.baseX = v.lx;
        v.baseY = v.ly;
        v.prevX = v.lx;
        v.prevY = v.ly;
        v.guidePulseTimer = 0;
        this.vessels.push(v);
      }
    }

    // 3) 剧场屏外 5 座巨物机关
    for (const rig of this.grandTheater.outerRigs) {
      rig.baseX = rig.wx;
      rig.baseY = rig.wy;
      rig.prevX = rig.wx;
      rig.prevY = rig.wy;
      rig.guidePulseTimer = 0;
      this.vessels.push(rig);
    }
  }

  resetGame(nextState = 'playing') {
    this.state = nextState;
    this.theaterWave = 0;
    this.introTimer = 0;
    this.revealTimer = 0;
    this.finaleTimer = 0;
    this.bulletTime = false;
    this.charging = false;
    this.chargeTime = 0;
    this.chargeKey = null;
    this.dragState = null;
    this.hoveredHandleLeafId = null;
    this.hoveredHingeIdx = -1;
    this.hoveredSlideId = null;
    this.directorUsed = false;
    this.directorProgress = { hinge: false, swapOrSlide: false, outerRig: false };
    this.wave2DrumAwakened = false;
    this.hatch12Open = 0;
    this.hatch23Open = 0;
    this.hatch12Pulse = 0;
    this.hatch23Pulse = 0;
    this.usedKinds.clear();
    this.aimSteer = 0;
    this.aimSteerTarget = 0;
    this.rightMouseCharging = false;
    this.lockedAimTargetId = null;
    this.assistLockId = null;
    this.assistPull = 0;
    this.chargeRatio = 0;
    this.chargeFullPulse = 0;
    this.bufferedLaunchTimer = 0;
    this.bufferedRelease = null;
    this.lastCatchTime = -10;
    this.dishSquash = 1.0;
    this.fovKick = 0;
    this.baseFov = 0;
    this.activeTheaterFocus = 'leaf-bianhe';
    this.waypointPingTimer = 0;
    this.timeScale = 1;
    this.camVel.x = 0;
    this.camVel.y = 0;
    this.camVel.z = 0;
    this.dishVelSmooth.set(0, 0);
    this.chargeTickTimer = 0;
    this.landPuffCooldown = 0;
    if (this.dishTrail) {
      this.dishTrail.count = 0;
      this.dishTrail.fade = 0;
      this.dishTrail.mesh.visible = false;
    }
    if (this.landingRingMesh) this.landingRingMesh.visible = false;
    if (this.waypointGroup) {
      this.waypointGroup.group.visible = false;
      for (const c of this.waypointGroup.crumbs) c.visible = false;
    }

    this.hitstopTimer = 0;
    this.cameraShake = 0;
    this.borderFlash = 0;
    this.stageWarmth = 0.25;
    this.borderCombo = 0;
    this.borderComboTimer = 0;
    this.maxCombo = 0;
    this.audienceCount = 0;
    this.audienceTarget = 0;
    this.cheerBoost = 0;
    this.bellowsGaleTimer = 0;
    this.pulleyDropCooldown = 0;
    this.hops = 0;
    this.elapsed = 0;
    this.currentHostId = 'steamer-1';
    this.hoveredTargetId = null;

    // 恢复场景雾效、阴影边界与 Act 0 幕景
    this.scene.fog.density = 0.0042;
    for (const [leafId, leaf] of this.screenSystem.leaves) {
      leaf.unfold = leafId === 'leaf-fanlou' ? 1 : 0;
    }
    this.syncLeafVisibility(0);
    this.worldRefs.setBackdropOpacity?.(1);
    this.worldRefs.setTheaterGatesOpen?.(false);
    this.worldRefs.setColdWindowVisible?.(true);
    this.worldRefs.setHatchOpen?.(12, 0, 0);
    this.worldRefs.setHatchOpen?.(23, 0, 0);
    const kl = this.worldRefs.lights.keyLight;
    kl.shadow.camera.left = -22;
    kl.shadow.camera.right = 22;
    kl.shadow.camera.top = 28;
    kl.shadow.camera.bottom = -6;
    kl.shadow.camera.updateProjectionMatrix();

    this.screenSystem.reset(0);
    this.grandTheater.root.visible = false;
    this.grandTheater.setAudienceCount(0, 0, 0);
    this.grandTheater.setVipLanternWarmth(0);
    this.grandTheater.theaterFillLight.intensity = 0;
    this.grandTheater.bellowsWindGroup.visible = false;
    for (const fl of this.grandTheater.finaleLanterns) fl.mesh.visible = false;

    this._resetLeafSpecificVisuals();

    for (const v of this.vessels) {
      if (v.isOuterRig) {
        v.wx = v.baseX;
        v.wy = v.baseY;
        v.prevX = v.baseX;
        v.prevY = v.baseY;
        v.vx = 0;
        v.vy = 0;
        v.tilt = 0;
        v.actionPulse = 0;
        v.guidePulseTimer = 0;
        v.mesh.visible = false;
        v.mesh.position.set(v.wx, v.wy, v.wz);
        if (v.shockTimer !== undefined) v.shockTimer = 0;
        if (v.galeTimer !== undefined) v.galeTimer = 0;
        if (v.flareTimer !== undefined) v.flareTimer = 0;
        if (v.mesh.userData.shockRing) v.mesh.userData.shockRing.material.opacity = 0;
      } else {
        v.lx = v.baseX;
        v.ly = v.baseY;
        v.prevX = v.baseX;
        v.prevY = v.baseY;
        v.vx = 0;
        v.vy = 0;
        v.tilt = 0;
        v.actionPulse = 0;
        v.steamConeTimer = 0;
        v.shockTimer = 0;
        v.guidePulseTimer = 0;
        if (v.id === 'steamer-1' && v.mesh.userData.glyphSprite) {
          v.mesh.userData.glyphSprite.material.map = createDiegeticGlyphTexture('hold-possess');
          v.mesh.userData.glyphSprite.material.needsUpdate = true;
        }
        if (v.kind === 'sailBoat') {
          v.frozen = true;
          v.thawProgress = 0;
          if (v.mesh.userData.iceBlock) {
            v.mesh.userData.iceBlock.visible = true;
            v.mesh.userData.iceBlock.scale.setScalar(1);
          }
        }
        if (v.kind === 'chimeRack') {
          v.resonance = 0;
          v.lastStrikeTime = -10;
        }
        v.mesh.position.set(v.lx, v.ly, 0);
        v.mesh.rotation.set(0, 0, 0);
        v.mesh.scale.set(1, 1, 1);
        if (v.mesh.userData.steamCone) v.mesh.userData.steamCone.material.opacity = 0;
        if (v.mesh.userData.shockRing) v.mesh.userData.shockRing.material.opacity = 0;
      }
    }

    for (const m of this.managers) {
      m.x = m.baseX;
      m.stunTimer = 0;
      m.alertTimer = 0;
      m.mesh.position.set(m.x, m.y, 0.25);
      m.mesh.rotation.set(0, 0, 0);
      if (m.mesh.userData.alertSigil) m.mesh.userData.alertSigil.visible = false;
      if (m.mesh.userData.stunStars) m.mesh.userData.stunStars.visible = false;
    }

    this.dish.leafId = 'leaf-fanlou';
    this.dish.x = -7.6;
    this.dish.y = 2.25;
    this.dish.vx = 0;
    this.dish.vy = 0;
    this.dish.temp = 96;
    this.dish.integrity = 100;
    this.dish.floor = 1;
    this.dish.checkpointIdx = 0;
    this.dish.onHostId = 'steamer-1';
    this.dish.resetFreeze = 0;
    this.dish.launchGrace = 0;
    this.dish.stuckTimer = 0;
    this.guideFirefly.group.visible = false;
    this.chargeArcMesh.visible = false;
    this.shieldAuraSprite.material.opacity = 0;

    this.spirit.flying = false;
    this.spirit.x = this.dish.x;
    this.spirit.y = this.dish.y;
    this.spirit.z = 0.48;

    this.goalBeacon.visible = true;
    if (this.worldRefs.scholar?.userData.oilLampLight) {
      this.worldRefs.scholar.userData.oilLampLight.intensity = 0.75;
      this.worldRefs.scholar.userData.scholar.rotation.y = -0.45;
    }

    this._hideTrajectory();
    this._syncHud();
  }

  _resetLeafSpecificVisuals() {
    const bianhe = this.leavesMap['leaf-bianhe'];
    if (bianhe) {
      bianhe.revived = false;
      bianhe.bridgeUnlocked = false;
      bianhe.iceSheetMesh.visible = true;
      bianhe.iceSheetMesh.scale.set(1, 1, 1);
      if (bianhe.iceDomeMesh) bianhe.iceDomeMesh.visible = true;
      if (bianhe.bridgeTetherMat) {
        bianhe.bridgeTetherMat.color.setHex(0x8bc7ff);
        bianhe.bridgeTetherMat.emissive.setHex(0x4b94d4);
      }
      bianhe.bridgeLanternMat.emissive.setHex(0x4574a3);
      bianhe.warmLight.intensity = 0.3;
      bianhe.goalBeacon.material.color.setHex(0x76b8f5);
    }
    const jiguan = this.leavesMap['leaf-jiguan'];
    if (jiguan) {
      jiguan.revived = false;
      jiguan.gearActivated = false;
      jiguan.chimeActivated = false;
      if (jiguan.coreShieldMesh) jiguan.coreShieldMesh.visible = true;
      if (jiguan.gearThreadMat) {
        jiguan.gearThreadMat.color.setHex(0x5d8f82);
        jiguan.gearThreadMat.emissive.setHex(0x2c6655);
      }
      if (jiguan.chimeThreadMat) {
        jiguan.chimeThreadMat.color.setHex(0x5d8f82);
        jiguan.chimeThreadMat.emissive.setHex(0x2c6655);
      }
      if (jiguan.gearSealMat) {
        jiguan.gearSealMat.color.setHex(0x557d72);
        jiguan.gearSealMat.emissive.setHex(0x224a3f);
      }
      if (jiguan.chimeSealMat) {
        jiguan.chimeSealMat.color.setHex(0x557d72);
        jiguan.chimeSealMat.emissive.setHex(0x224a3f);
      }
      jiguan.coreMat.color.setHex(0x63a191);
      jiguan.coreMat.emissive.setHex(0x2b6355);
      jiguan.warmLight.intensity = 0.25;
      jiguan.goalBeacon.material.color.setHex(0x76e0c1);
    }
    const dengshi = this.leavesMap['leaf-dengshi'];
    if (dengshi) {
      dengshi.revived = false;
      dengshi.litCount = 0;
      if (dengshi.dragonSealMesh) dengshi.dragonSealMesh.visible = true;
      if (dengshi.dragonPips) {
        for (const p of dengshi.dragonPips) {
          p.mat.color.setHex(0x4b4363);
          p.mat.emissiveIntensity = 0.1;
        }
      }
      for (const fl of dengshi.fishLanterns) {
        fl.lit = false;
        fl.igniteDelay = -1;
        fl.mat.color.setHex(0x4b4363);
        fl.mat.emissiveIntensity = 0;
      }
      dengshi.dragonMat.color.setHex(0x63486b);
      dengshi.dragonMat.emissiveIntensity = 0.15;
      dengshi.warmLight.intensity = 0.25;
    }
    const wardrum = this.vessels.find((v) => v.id === 'rig-wardrum');
    if (wardrum?.mesh?.userData?.awakenHalo) {
      wardrum.mesh.userData.awakenHalo.visible = true;
    }
  }

  startIntro() {
    this.resetGame('intro');
    this.introTimer = 0;
  }

  skipIntro() {
    if (this.state === 'intro') {
      this.state = 'playing';
      this.cb.onIntroDone?.();
    }
  }

  isInTheater() {
    return this.state === 'theater_wave1' || this.state === 'theater_wave2';
  }

  isInteractivePlay() {
    return this.state === 'playing' || this.isInTheater();
  }

  getCurrentHost() {
    return this.vessels.find((v) => v.id === this.currentHostId) || this.vessels[0];
  }

  _isVesselUnlocked(v) {
    if (!v) return false;
    if (v.isOuterRig) {
      if (this.theaterWave < 1) return false;
      return v.waveRequired <= this.theaterWave;
    }
    return this.screenSystem.isLeafUnlocked(v.leafId, this.theaterWave);
  }

  _getVesselWorldPos(v, out = new THREE.Vector3()) {
    if (!v) return out.set(0, 0, 0);
    if (v.isOuterRig) return out.set(v.wx, v.wy, v.wz);
    return this.screenSystem.leafToWorld(v.leafId, v.lx, v.ly, 0, out);
  }

  _getDishWorldPos(out = new THREE.Vector3()) {
    if (this.dish.leafId === 'outer') {
      return out.set(this.dish.x, this.dish.y, 0.5);
    }
    return this.screenSystem.leafToWorld(this.dish.leafId, this.dish.x, this.dish.y, 0.05, out);
  }

  updateMouseWorld(ndcX, ndcY, camera) {
    this.cameraRef = camera;
    this.mouseNdc.set(ndcX, ndcY);
    this.mouseActive = true;
    this._v1.set(ndcX, ndcY, 0.5).unproject(camera);
    this._v2.copy(this._v1).sub(camera.position).normalize();
    const t = -camera.position.z / this._v2.z;
    this.mouseWorld.copy(camera.position).add(this._v2.multiplyScalar(t));

    if (this.rightMouseCharging && this.charging) {
      this._syncRightMouseAim();
    }

    if (this.dragState) {
      this._updateActiveDrag();
    } else if (this.isInTheater()) {
      this._updateTheaterHandleHover();
      const canvasEl = document.getElementById('game-canvas');
      if (canvasEl) {
        const canGrab = Boolean(this.hoveredHandleLeafId || this.hoveredHingeIdx >= 0 || this.hoveredSlideId);
        canvasEl.style.cursor = canGrab ? 'grab' : 'crosshair';
      }
    }
  }

  _syncRightMouseAim() {
    const host = this.getCurrentHost();
    const originWp =
      this.dish.leafId === host.leafId &&
      (this.dish.onHostId === host.id || host.kind === 'steamer' || host.kind === 'kettle')
        ? this._getDishWorldPos(this._v3)
        : this._getVesselWorldPos(host, this._v3);
    const dx = this.mouseWorld.x - originWp.x;
    this.aimSteerTarget = THREE.MathUtils.clamp(dx / 7.2, -1.25, 1.25);
  }

  _canHostCharge(host) {
    if (!host) return false;
    if (LAUNCHABLE_KINDS.has(host.kind)) return true;
    if (host.kind === 'pulley' && host.ly >= host.maxY - 1.1) return true;
    return false;
  }

  onKeyDown(code) {
    if (this.guidePaused) return;
    this.keys.add(code);
    this.idleTimer = 0;

    // 蓄力中按方向键：先给一个立即的位移，再交给连续扫描，
    // 这样"点一下"有反应、"按住"又能细细微调。
    if (this.charging && !this.rightMouseCharging) {
      if (code === 'KeyA' || code === 'ArrowLeft') {
        this.aimSteer = THREE.MathUtils.clamp(this.aimSteer - 0.15, -1.25, 1.25);
      } else if (code === 'KeyD' || code === 'ArrowRight') {
        this.aimSteer = THREE.MathUtils.clamp(this.aimSteer + 0.15, -1.25, 1.25);
      }
    }

    if (this.state === 'intro') {
      this.skipIntro();
      return;
    }

    if (code === 'Space' && this.isInteractivePlay() && !this.spirit.flying) {
      if (!this.spaceDown) {
        this.spaceDown = true;
        this.mouseActive = false;
        this._enterBulletTime();
      }
      return;
    }

    if (code === 'KeyR' && this.isInteractivePlay()) {
      if (this.isInTheater()) {
        this._respawnInTheater('灶火重燃，整装再演！');
      } else {
        this._respawnAtCheckpoint('灶火重回本层温灶！');
      }
      return;
    }

    if (
      (code === 'KeyW' || code === 'ArrowUp' || code === 'KeyJ') &&
      this.isInteractivePlay() &&
      !this.bulletTime
    ) {
      const host = this.getCurrentHost();
      if (host.kind === 'drum') {
        this.usedKinds.add(host.kind);
        this._triggerDrumBoom(host);
        return;
      }
      if (host.kind === 'chimeRack') {
        this.usedKinds.add(host.kind);
        this._triggerChimeStrike(host);
        return;
      }
      if (host.kind === 'outerWarDrum') {
        this.usedKinds.add(host.kind);
        this._triggerOuterWarDrum(host);
        return;
      }
      if (host.kind === 'outerBellows') {
        this.usedKinds.add(host.kind);
        this._triggerOuterBellows(host);
        return;
      }
      if (host.kind === 'outerCurtain') {
        this.usedKinds.add(host.kind);
        host.actionPulse = 1.0;
        this.cb.onAudio?.('curtainSwish');
        this._emitCommentary('curtainShield', '红幕一抖，挡尽屋顶风雪！');
        return;
      }
      if (host.kind === 'outerSpotlight') {
        this.usedKinds.add(host.kind);
        this._triggerSpotlightFlare(host);
        return;
      }

      if (this._canHostCharge(host) && !this.charging) {
        this.charging = true;
        this.rightMouseCharging = false;
        this.chargeTime = 0;
        this.chargeKey = code;
        this.lockedAimTargetId = null;
        let initSteer = 0;
        if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) initSteer -= 0.85;
        if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) initSteer += 0.85;
        this.aimSteer = initSteer;
        this.cb.onAudio?.('charge');
      }
    }
  }

  onKeyUp(code) {
    this.keys.delete(code);
    if (code === 'Space') {
      this.spaceDown = false;
      if (this.bulletTime) this._releaseBulletTime();
    }
    if (this.charging && !this.rightMouseCharging && code === this.chargeKey) {
      this._releaseChargedLaunch();
    }
  }

  _tryInstantVesselAction(host) {
    if (host.kind === 'drum') {
      this.usedKinds.add(host.kind);
      this._triggerDrumBoom(host);
      return true;
    }
    if (host.kind === 'chimeRack') {
      this.usedKinds.add(host.kind);
      this._triggerChimeStrike(host);
      return true;
    }
    if (host.kind === 'outerWarDrum') {
      this.usedKinds.add(host.kind);
      this._triggerOuterWarDrum(host);
      return true;
    }
    if (host.kind === 'outerBellows') {
      this.usedKinds.add(host.kind);
      this._triggerOuterBellows(host);
      return true;
    }
    if (host.kind === 'outerCurtain') {
      this.usedKinds.add(host.kind);
      host.actionPulse = 1.0;
      this.cb.onAudio?.('curtainSwish');
      this._emitCommentary('curtainShield', '红幕一抖，挡尽屋顶风雪！');
      return true;
    }
    if (host.kind === 'outerSpotlight') {
      this.usedKinds.add(host.kind);
      this._triggerSpotlightFlare(host);
      return true;
    }
    return false;
  }

  onPointerDown(button = 0) {
    if (this.guidePaused) return;
    this.idleTimer = 0;
    if (this.state === 'intro') {
      this.skipIntro();
      return;
    }
    if (!this.isInteractivePlay() || this.spirit.flying) return;

    // 右键：手势随指蓄力瞄准抛射（或即时敲击鼓/编钟/大风箱）
    if (button === 2) {
      this.pointerDown = true;
      this.mouseActive = true;
      const host = this.getCurrentHost();
      if (this._tryInstantVesselAction(host)) return;
      if (this._canHostCharge(host) && !this.bulletTime) {
        this.charging = true;
        this.rightMouseCharging = true;
        this.chargeTime = 0;
        this.chargeRatio = 0;
        this.lockedAimTargetId = null;
        this._syncRightMouseAim();
        // 起手的一帧直接对齐鼠标，之后再做平滑，避免"按下瞬间还在旧角度"
        this.aimSteer = this.aimSteerTarget;
        this.cb.onAudio?.('charge');
      }
      return;
    }

    this.pointerDown = true;
    this.pointerDownTime = performance.now();
    this.mouseActive = true;

    this._enterBulletTime();

    // 在剧场模式下检查班主之手是否抓中了：屏风金提手 / 合页金枢 / 拉洋片景片
    if (this.isInTheater() && this.cameraRef) {
      this._updateTheaterHandleHover();
      if (this.hoveredHingeIdx >= 0) {
        if (this.screenSystem.toggleHinge(this.hoveredHingeIdx, this.theaterWave)) {
          this.directorUsed = true;
          this.directorProgress.hinge = true;
          this.cb.onDirectorUsed?.();
          this.cb.onAudio?.('hingeFold');
          this.hitstopTimer = 0.025;
          const hm = this.screenSystem.hingeMedallions[this.hoveredHingeIdx];
          const wp = new THREE.Vector3();
          hm.group.getWorldPosition(wp);
          this._spawnParticles(wp.x, wp.y, 14, SONG_PALETTE.gold, false, wp.z + 0.4);
          this._emitCommentary('hingeFold', '咔哒一折！两扇屏风贴面相对！');
        }
        return;
      }
      if (this.hoveredHandleLeafId) {
        const leaf = this.screenSystem.leaves.get(this.hoveredHandleLeafId);
        if (leaf) {
          leaf.dragging = true;
          leaf.dragWorldX = this.screenSystem.assemblyOffsetX + leaf.curX;
          this.dragState = {
            type: 'handle',
            leafId: this.hoveredHandleLeafId,
            offsetX: leaf.dragWorldX - this.mouseWorld.x,
          };
          this.directorUsed = true;
          this.cb.onDirectorUsed?.();
          this.cb.onAudio?.('woodSlide');
        }
        return;
      }
      if (this.hoveredSlideId) {
        const sl = this.slides.find((s) => s.id === this.hoveredSlideId);
        if (sl) {
          sl.dragging = true;
          const wp = new THREE.Vector3();
          sl.tabGroup.getWorldPosition(wp);
          this.scene.add(sl.tabGroup);
          sl.tabGroup.position.copy(wp);
          this.dragState = { type: 'slide', slideId: sl.id };
          this.directorUsed = true;
          this.cb.onDirectorUsed?.();
          this.cb.onAudio?.('woodSlide');
        }
        return;
      }
    }

    this._updateTargeting();
  }

  onPointerUp(button = 0) {
    this.pointerDown = false;
    if (!this.isInteractivePlay()) return;

    if (button === 2 && this.rightMouseCharging) {
      this.rightMouseCharging = false;
      if (this.charging) this._releaseChargedLaunch();
      return;
    }

    if (this.dragState) {
      this._finishActiveDrag();
      this.bulletTime = false;
      return;
    }

    this._updateTargeting();
    if (this.bulletTime) this._releaseBulletTime();
  }

  _updateTheaterHandleHover() {
    if (!this.isInTheater() || !this.cameraRef) {
      this.hoveredHandleLeafId = null;
      this.hoveredHingeIdx = -1;
      this.hoveredSlideId = null;
      return;
    }
    this.raycaster.setFromCamera(this.mouseNdc, this.cameraRef);
    const pickables = [];
    for (let s = 0; s < 4; s++) {
      if (!this.screenSystem.isSlotUnlocked(s, this.theaterWave)) continue;
      const leaf = this.screenSystem.leaves.get(this.screenSystem.slots[s]);
      if (leaf?.frame?.handleHitbox) pickables.push(leaf.frame.handleHitbox);
    }
    for (let h = 0; h < 3; h++) {
      const hm = this.screenSystem.hingeMedallions[h];
      if (hm.group.visible) pickables.push(hm.hitbox);
    }
    for (const sl of this.slides) {
      if (sl.tabGroup.visible) pickables.push(sl.hitbox);
    }

    const hits = this.raycaster.intersectObjects(pickables, false);
    this.hoveredHandleLeafId = null;
    this.hoveredHingeIdx = -1;
    this.hoveredSlideId = null;
    if (hits.length > 0) {
      const ud = hits[0].object.userData;
      if (ud.pickType === 'hinge') this.hoveredHingeIdx = ud.hingeIdx;
      else if (ud.pickType === 'handle') this.hoveredHandleLeafId = ud.leafId;
      else if (ud.pickType === 'slide') this.hoveredSlideId = ud.slideId;
    }
  }

  _updateActiveDrag() {
    if (!this.dragState) return;
    if (this.dragState.type === 'handle') {
      const leaf = this.screenSystem.leaves.get(this.dragState.leafId);
      if (!leaf) return;
      leaf.dragWorldX = this.mouseWorld.x + this.dragState.offsetX;
      const curSlot = this.screenSystem.getSlotIndex(leaf.id);
      for (let s = 0; s < 4; s++) {
        if (s === curSlot || !this.screenSystem.isSlotUnlocked(s, this.theaterWave)) continue;
        const slotWorldX = this.screenSystem.assemblyOffsetX + (s - 1.5) * this.screenSystem.span;
        if (Math.abs(leaf.dragWorldX - slotWorldX) < 8.5) {
          this.screenSystem.swapSlots(curSlot, s, this.theaterWave);
          this.directorProgress.swapOrSlide = true;
          this.cb.onAudio?.('mortiseLock');
          this.hitstopTimer = 0.022;
          this.cameraShake = 0.14;
          this._spawnParticles(slotWorldX, 12.0, 14, SONG_PALETTE.gold, false, 2.0);
          break;
        }
      }
    } else if (this.dragState.type === 'slide') {
      const sl = this.slides.find((s) => s.id === this.dragState.slideId);
      if (sl) {
        sl.tabGroup.position.set(this.mouseWorld.x, THREE.MathUtils.clamp(this.mouseWorld.y, 3, 24), 4.0);
      }
    }
  }

  _finishActiveDrag() {
    if (!this.dragState) return;
    if (this.dragState.type === 'handle') {
      const leaf = this.screenSystem.leaves.get(this.dragState.leafId);
      if (leaf) {
        leaf.dragging = false;
        this.screenSystem.syncLayoutTargets(this.theaterWave);
        this.cb.onAudio?.('mortiseLock');
      }
    } else if (this.dragState.type === 'slide') {
      const sl = this.slides.find((s) => s.id === this.dragState.slideId);
      if (sl) {
        sl.dragging = false;
        const targetLeafId = this.screenSystem.findClosestUnlockedLeaf(this.mouseWorld.x, this.theaterWave);
        const changed = sl.hostLeafId !== targetLeafId;
        this.screenSystem.assignSlideToLeaf(sl.id, targetLeafId);
        if (changed) this.directorProgress.swapOrSlide = true;
        this.cb.onAudio?.('mortiseLock');
        this.hitstopTimer = 0.025;
        const wp = new THREE.Vector3();
        this.screenSystem.leafToWorld(targetLeafId, 11.2, 17.5, 1.8, wp);
        this._spawnParticles(wp.x, wp.y, 16, sl.color, false, wp.z);
        if (changed) {
          this._emitCommentary('slideSwap', `${sl.name} 抽插入「${this.leavesMap[targetLeafId].title}」！`);
        }
      }
    }
    this.dragState = null;
  }

  _enterBulletTime() {
    this.charging = false;
    this.chargeTime = 0;
    this._hideTrajectory();
    this.bulletTime = true;
    this._updateTargeting();
    this.cb.onAudio?.('bulletEnter');
  }

  _releaseBulletTime() {
    this.bulletTime = false;
    if (this.hoveredTargetId && this.hoveredTargetId !== this.currentHostId) {
      this._launchSpiritTo(this.hoveredTargetId);
    }
  }

  _launchSpiritTo(targetId) {
    const from = this.getCurrentHost();
    const to = this.vessels.find((v) => v.id === targetId);
    if (!to || !this._isVesselUnlocked(to)) return;

    const pFrom = this._getVesselWorldPos(from, new THREE.Vector3());
    const pTo = this._getVesselWorldPos(to, new THREE.Vector3());

    this.spirit.flying = true;
    this.spirit.startX = pFrom.x;
    this.spirit.startY = pFrom.y + (from.isOuterRig ? 0 : from.height * 0.6);
    this.spirit.startZ = Math.max(0.5, pFrom.z + 0.4);
    this.spirit.endX = pTo.x;
    this.spirit.endY = pTo.y + (to.isOuterRig ? 0 : to.height * 0.6);
    this.spirit.endZ = Math.max(0.5, pTo.z + 0.4);
    this.spirit.t = 0;
    this.spirit.targetId = targetId;
    this.cb.onAudio?.('dash');
  }

  /** 计算蓄力后的精确抛射向量（支持连续微调 steer 与智能磁吸目标锁定） */
  _computeChargeVector(host) {
    const heatMul = this._getHeatMomentumFactor();
    const ratio = THREE.MathUtils.clamp((this.chargeTime - 0.05) / 0.50, 0, 1);
    const power = 0.88 + ratio * 0.5;
    const steer = this.aimSteer;
    const hasSteer = Math.abs(steer) > 0.08;

    let vx = 0;
    let vy = 10.8 * power * heatMul;

    if (host.kind === 'steamer') {
      vx = steer * 4.8 + host.vx * 0.35;
      vy = 11.6 * power * heatMul;
    } else if (host.kind === 'kettle') {
      const dir = hasSteer ? steer : host.floor === 1 ? 1 : -1;
      vx = dir * 5.4 * power;
      vy = 11.4 * power * heatMul;
    } else if (host.kind === 'waiter') {
      vx = host.vx * 0.6 + steer * 3.4 - host.tilt * 6.0;
      vy = 10.2 * power * heatMul;
    } else if (host.kind === 'cuju') {
      vx = (hasSteer ? steer * 7.8 : 6.8) * power * heatMul;
      vy = 11.6 * power * heatMul;
    } else if (host.kind === 'acrobat') {
      vx = host.vx * 0.55 + steer * 4.0;
      vy = 12.2 * power * heatMul;
    } else if (host.kind === 'pulley') {
      vx = (hasSteer ? steer : host.floor === 1 ? -1 : 1) * 5.5 * power;
      vy = 8.8 * power * heatMul;
    } else if (host.kind === 'official') {
      vx = (hasSteer ? steer * 6.5 : 5.6) * power;
      vy = 10.2 * power * heatMul;
    } else if (host.kind === 'lantern') {
      vx = (hasSteer ? steer * 9.6 : 8.8) * power * heatMul;
      vy = 9.4 * power * heatMul;
    } else if (host.kind === 'iceSled') {
      vx = host.vx * 0.65 + steer * 4.5;
      vy = 13.0 * power * heatMul;
    } else if (host.kind === 'sailBoat') {
      vx = (hasSteer ? steer * 7.5 : 7.0) * power + host.vx * 0.45;
      vy = 12.8 * power * heatMul;
    } else if (host.kind === 'waterWheel') {
      const ang = host.aimAngle + steer * 0.58;
      vx = Math.sin(ang) * 12.8 * power;
      vy = Math.cos(ang) * 13.8 * power * heatMul;
    } else if (host.kind === 'springStage') {
      vx = host.vx * 0.55 + steer * 5.4;
      vy = 15.4 * power * heatMul;
    } else if (host.kind === 'pinballGear') {
      const dir = hasSteer ? steer : host.lx < 0 ? 1 : -1;
      vx = dir * 11.5 * power * heatMul;
      vy = 11.8 * power * heatMul;
    } else if (host.kind === 'fireworkMortar') {
      vx = (hasSteer ? steer * 7.4 : 3.2) * power;
      vy = 15.2 * power * heatMul;
    } else if (host.kind === 'kiteGlider') {
      vx = host.vx * 0.55 + steer * 6.8;
      vy = 10.0 * power * heatMul;
    } else if (host.kind === 'outerPulley') {
      vx = host.vx * 0.65 + steer * 6.2;
      vy = -2.5;
    }

    return this._applyAimAssist(host, vx, vy);
  }

  /**
   * 磁吸瞄准辅助
   *
   * 旧版是"进入半径就硬拉 0.55"——目标边缘进出会让准星一抽一抽。
   * 现在改成"满强度核心 + 平滑肩部"：
   *  - 半径内 55% 的区域仍给足磁吸，手感跟旧版一样黏；
   *  - 再往外线性收敛到 0，目标进出半径时没有跳变；
   *  - 已锁定的目标有 1.25 倍优先权，避免两个等距目标之间来回闪；
   *  - 只有吸附足够强（>0.55）才对外报告"已吸附"，落点光环才不会骗人。
   */
  _applyAimAssist(host, vx, vy) {
    const gravity = this.dish.temp < 45 ? 19.5 : 15.2;
    const useDishOrigin =
      this.dish.leafId === host.leafId &&
      (this.dish.onHostId === host.id || host.kind === 'steamer' || host.kind === 'kettle');
    const originLeafId = useDishOrigin ? this.dish.leafId : host.leafId;
    if (originLeafId === 'outer') {
      this.assistPull = 0;
      this.assistLockId = null;
      return { vx, vy, snapTargetId: null, landingLeafId: 'outer', landingX: 0, landingY: 0, hasSnap: false };
    }

    const ox = useDishOrigin ? this.dish.x : host.lx;
    const oy = useDishOrigin ? this.dish.y : host.ly + host.height;

    const candidates = [];
    for (const v of this.vessels) {
      if (v.isOuterRig || v.id === host.id || v.leafId !== originLeafId) continue;
      if (!this._isVesselUnlocked(v)) continue;
      candidates.push({ id: v.id, x: v.lx, y: v.ly + v.height * 0.8 });
    }
    if (originLeafId === 'leaf-fanlou' && this.state === 'playing') {
      if (this.dish.floor === 3 && ox < 2.2) candidates.push({ id: 'moon-gate', x: 2.2, y: 18.0 });
      candidates.push({ id: 'goal-fanlou', x: FLOOR_LAYOUT.goal.x, y: FLOOR_LAYOUT.goal.y });
    } else {
      const leaf = this.leavesMap[originLeafId];
      if (leaf?.goalLocal && !leaf.revived) {
        candidates.push({ id: `goal-${originLeafId}`, x: leaf.goalLocal.lx, y: leaf.goalLocal.ly });
      }
    }

    const ASSIST_RADIUS = 2.1;
    const ASSIST_CORE = 0.55;   // 占半径 55% 之内是满强度核心，之外线性收敛到 0
    const MAX_BLEND = 0.68;
    const LOCK_BONUS = 1.25;

    let bestCand = null;
    let bestT = 0;
    let bestPull = 0;
    for (let step = 2; step <= 26; step++) {
      const t = step * 0.052;
      const sx = ox + vx * t;
      const sy = oy + vy * t - 0.5 * gravity * t * t;
      if (sy < 0 || sy > 23) continue;
      for (const c of candidates) {
        const d = Math.hypot(sx - c.x, sy - c.y);
        if (d >= ASSIST_RADIUS) continue;
        let pull = Math.min(1, (1 - d / ASSIST_RADIUS) / ASSIST_CORE);
        if (this.assistLockId === c.id) pull = Math.min(1.25, pull * LOCK_BONUS);
        if (pull > bestPull) {
          bestPull = pull;
          bestCand = c;
          bestT = t;
        }
      }
    }

    if (bestCand && bestT > 0.1 && bestPull > 0.02) {
      const idealVx = (bestCand.x - ox) / bestT;
      const idealVy = (bestCand.y - oy + 0.5 * gravity * bestT * bestT) / bestT;
      const blend = Math.min(0.85, MAX_BLEND * bestPull);
      const nvx = THREE.MathUtils.lerp(vx, idealVx, blend);
      const nvy = THREE.MathUtils.lerp(vy, idealVy, blend);
      const snapped = bestPull > 0.55;
      this.assistPull = bestPull;
      this.assistLockId = bestCand.id;
      // 落点按"混合后"的真实弹道算，光环不会画在打不到的地方
      const landX = ox + nvx * bestT;
      const landY = oy + nvy * bestT - 0.5 * gravity * bestT * bestT;
      return {
        vx: nvx,
        vy: nvy,
        snapTargetId: snapped ? bestCand.id : null,
        landingLeafId: originLeafId,
        landingX: landX,
        landingY: landY,
        hasSnap: snapped,
      };
    }

    this.assistPull = 0;
    this.assistLockId = null;
    return { vx, vy, snapTargetId: null, landingLeafId: originLeafId, landingX: ox + vx * 0.9, landingY: Math.max(0.25, oy + vy * 0.9 - 0.5 * gravity * 0.81), hasSnap: false };
  }

  _releaseChargedLaunch() {
    const host = this.getCurrentHost();
    const wasCharged = this.chargeTime;
    const graceMark = this.dish.launchGrace;
    this.charging = false;
    this.rightMouseCharging = false;
    this.chargeTime = 0;
    this.chargeRatio = 0;
    this.lockedAimTargetId = null;
    this._hideTrajectory();

    // 冷却期间按下的抛出不再被丢掉：把这一投的原样参数存起来，
    // 冷却一结束立刻补发，玩家不会觉得自己"按空了"。
    if (this.actionCooldown > 0) {
      this.bufferedRelease = {
        hostId: host.id,
        steer: this.aimSteer,
        charge: Math.max(0.22, wasCharged),
        timer: 0.16,
      };
      return;
    }
    this.usedKinds.add(host.kind);
    const computed = this._computeChargeVector(host);
    let vx = computed.vx;
    let vy = computed.vy;
    const heatMul = this._getHeatMomentumFactor();

    // 妙手接力（落地 0.26s 内顺势抛出 -> +8°C、+6% 动量、金星特效）
    const isPerfectRelay = this.dish.onHostId === host.id && this.elapsed - this.lastCatchTime < 0.26;
    if (isPerfectRelay) {
      vx *= 1.06;
      vy *= 1.07;
      this.dish.temp = Math.min(100, this.dish.temp + 8);
      this.fovKick = -3.2;
      this.cb.onAudio?.('perfectRelay');
      const dWp = this._getDishWorldPos(this._v1);
      this._spawnParticles(dWp.x, dWp.y + 0.3, 14, SONG_PALETTE.gold, true, dWp.z + 0.3);
    }

    if (host.kind === 'steamer' || host.kind === 'kettle') {
      this.actionCooldown = 0.36;
      host.actionPulse = 1.0;
      this.cb.onAudio?.('steam');
      const wp = this._getVesselWorldPos(host, this._v1);
      this._spawnParticles(wp.x + (host.kind === 'kettle' ? 0.45 : 0), wp.y + host.height, 14, 0xf7f2e8, true, wp.z + 0.3);

      if (host.kind === 'kettle') {
        host.steamConeTimer = 0.45;
        for (const m of this.managers) {
          if (m.floor === host.floor && Math.abs(m.x - host.lx) < 4.8 && m.stunTimer <= 0) {
            m.stunTimer = 6.5;
            m.alertTimer = 0;
            this.hitstopTimer = 0.04;
            this.cameraShake = 0.18;
            this._emitCommentary('stunManager', '一壶滚汤喷歪掌柜算盘！');
          }
        }
        // 剧场模式：靠右框的铜汤瓶蒸汽直接跨屏吹进相邻屏解冻！
        if (this.isInTheater() && Math.abs(host.lx) > 6.5) {
          this._spillHeatAcrossBorder(host.leafId, host.lx > 0 ? 1 : -1);
        }
      }

      if (this.dish.leafId === host.leafId && Math.hypot(this.dish.x - host.lx, this.dish.y - host.ly) < 4.2) {
        let launchVx = vx;
        if (Math.abs(this.dish.x) > 9.5 && Math.abs(launchVx) < 0.8) {
          launchVx = this.dish.x > 0 ? -4.4 : 4.4;
        }
        this.dish.vx = launchVx;
        this.dish.vy = Math.max(this.dish.vy, vy);
        this.dish.temp = Math.min(100, this.dish.temp + (host.heatBonus || 20));
        this.dish.onHostId = null;
        this.dish.launchGrace = 0.36;
        this._emitCommentary('steamBoost', '借热气腾空，菜温再涨！');
      } else {
        this.bufferedLaunchTimer = 0.18;
      }
    } else if (host.kind === 'acrobat') {
      this.actionCooldown = 0.38;
      host.actionPulse = 1.0;
      if (host.ly <= host.minY + 0.06) host.vy = 8.4 * Math.max(0.88, heatMul);
      if (this.dish.onHostId === host.id || (this.dish.leafId === host.leafId && Math.hypot(this.dish.x - host.lx, this.dish.y - (host.ly + host.height)) < 2.2)) {
        this.dish.vx = vx;
        this.dish.vy = vy;
        this.dish.onHostId = null;
        this.dish.launchGrace = 0.36;
        this.cb.onAudio?.('toss');
      } else {
        this.bufferedLaunchTimer = 0.18;
      }
    } else if (host.kind === 'cuju') {
      this.actionCooldown = 0.34;
      host.actionPulse = 1.0;
      this.cb.onAudio?.('kick');
      if (this.dish.leafId === host.leafId && Math.hypot(this.dish.x - host.lx, this.dish.y - (host.ly + 0.6)) < 2.6) {
        this.dish.vx = vx;
        this.dish.vy = vy;
        this.dish.onHostId = null;
        this.dish.launchGrace = 0.36;
        this.hitstopTimer = 0.038;
        this.cameraShake = 0.14;
        const wp = this._getVesselWorldPos(host, this._v1);
        this._spawnParticles(wp.x, wp.y + 0.8, 12, 0xffb347, false, wp.z + 0.3);
        this._emitCommentary('cujuKick', '蹴鞠抽射！凌空直飞！');
      } else {
        this.bufferedLaunchTimer = 0.18;
      }
    } else if (host.kind === 'fireworkMortar') {
      this.actionCooldown = 0.42;
      host.actionPulse = 1.2;
      this.hitstopTimer = 0.036;
      this.cameraShake = 0.2;
      this.cb.onAudio?.('lanternPop', 5);
      const wp = this._getVesselWorldPos(host, this._v1);
      this._spawnParticles(wp.x, wp.y + 1.5, 22, 0xffae3b, true, wp.z + 0.4);
      // 喷火同时点燃低空鱼龙灯
      const dengshi = this.leavesMap['leaf-dengshi'];
      for (const fl of dengshi.fishLanterns) {
        if (!fl.lit && Math.hypot(fl.lx - host.lx, fl.ly - (host.ly + 3.8)) < 5.5) {
          this._igniteFishLantern(fl, 0);
        }
      }
      if (this.dish.leafId === host.leafId && Math.hypot(this.dish.x - host.lx, this.dish.y - host.ly) < 4.2) {
        let launchVx = vx;
        if (Math.abs(this.dish.x) > 9.5 && Math.abs(launchVx) < 0.8) {
          launchVx = this.dish.x > 0 ? -4.4 : 4.4;
        }
        this.dish.vx = launchVx;
        this.dish.vy = vy;
        this.dish.temp = Math.min(100, this.dish.temp + 30);
        this.dish.onHostId = null;
        this.dish.launchGrace = 0.36;
      }
    } else if (host.kind === 'outerPulley') {
      this.actionCooldown = 0.35;
      host.actionPulse = 1.0;
      if (this.dish.onHostId === host.id) {
        this.dish.onHostId = null;
        this.dish.launchGrace = 0.36;
        this.pulleyDropCooldown = 0.65;
        this.dish.vx = vx;
        this.dish.vy = vy;
        this.cb.onAudio?.('toss');
      }
    } else {
      // 常规托举抛射（waiter / pulley / official / iceSled / sailBoat / waterWheel / springStage / pinballGear / kiteGlider）
      const dishNear =
        this.dish.onHostId === host.id ||
        (this.dish.leafId === host.leafId && Math.hypot(this.dish.x - host.lx, this.dish.y - (host.ly + host.height * 0.7)) < 2.9);
      if (dishNear) {
        this.actionCooldown = 0.32;
        host.actionPulse = 0.9 + Math.min(0.4, wasCharged);
        this.dish.vx = vx;
        this.dish.vy = vy;
        this.dish.onHostId = null;
        this.dish.launchGrace = 0.36;
        this.dish.temp = Math.min(100, this.dish.temp + (host.kind === 'pinballGear' ? 12 : 4));
        if (host.kind === 'waterWheel') {
          this._unlockBianheBridge();
        }
        this.cb.onAudio?.(host.kind === 'pinballGear' ? 'gearPinball' : 'toss');
      } else {
        this.bufferedLaunchTimer = 0.18;
      }
    }
    if (this.dish.launchGrace > 0.3 && this.dish.launchGrace !== graceMark && !this.dish.onHostId) {
      this._onLaunchFeedback(host, wasCharged);
    }
  }

  _spillHeatAcrossBorder(fromLeafId, dir) {
    const slot = this.screenSystem.getSlotIndex(fromLeafId);
    const nextSlot = slot + dir;
    if (!this.screenSystem.isSlotUnlocked(nextSlot, this.theaterWave)) return;
    const nextLeafId = this.screenSystem.slots[nextSlot];
    if (nextLeafId === 'leaf-bianhe') {
      const boat = this.vessels.find((v) => v.id === 'bianhe-boat');
      if (boat?.frozen) {
        this._thawSailBoat(boat);
      }
    } else if (nextLeafId === 'leaf-dengshi') {
      const dengshi = this.leavesMap['leaf-dengshi'];
      for (const fl of dengshi.fishLanterns) {
        if (!fl.lit && ((dir > 0 && fl.lx < -4) || (dir < 0 && fl.lx > 4))) {
          this._igniteFishLantern(fl, 0);
        }
      }
    }
  }

  _triggerDrumBoom(host) {
    if (this.shockwaveCooldown > 0) return;
    this.shockwaveCooldown = 1.3;
    this.actionCooldown = 0.45;
    host.actionPulse = 1.25;
    host.shockTimer = 0.55;
    this.hitstopTimer = 0.045;
    this.cameraShake = 0.28;
    this.cb.onAudio?.('drum');
    const wp = this._getVesselWorldPos(host, new THREE.Vector3());
    this._spawnParticles(wp.x, wp.y + 1.0, 20, 0xe3a832, false, wp.z + 0.3);

    const heatMul = this._getHeatMomentumFactor();
    for (const m of this.managers) {
      if (m.floor === 2) {
        m.stunTimer = 7.0;
        m.alertTimer = 0;
      }
    }
    if (this.dish.leafId === host.leafId && Math.hypot(this.dish.x - host.lx, this.dish.y - host.ly) < 3.8) {
      this.dish.vy = Math.max(this.dish.vy, 9.8 * heatMul);
      this.dish.vx -= 3.2;
      this.dish.onHostId = null;
      this.dish.launchGrace = 0.36;
    }
    this._emitCommentary('drumBoom', '醒木大鼓轰响，震懵二楼掌柜！');
  }

  _triggerChimeStrike(host) {
    if (this.actionCooldown > 0) return;
    this.actionCooldown = 0.32;
    const dtSinceLast = this.elapsed - host.lastStrikeTime;
    host.resonance = dtSinceLast < 1.55 ? Math.min(3, host.resonance + 1) : 1;
    host.lastStrikeTime = this.elapsed;
    host.shockTimer = 0.65;
    host.actionPulse = 1.15;
    this.hitstopTimer = 0.036;
    this.cameraShake = 0.16 * host.resonance;
    this.cb.onAudio?.('chimeBell', host.resonance);

    const wp = this._getVesselWorldPos(host, new THREE.Vector3());
    this._spawnParticles(wp.x, wp.y + 1.2, 16, SONG_PALETTE.gold, true, wp.z + 0.4);

    if (this.dish.leafId === host.leafId && Math.hypot(this.dish.x - host.lx, this.dish.y - host.ly) < 6.5 + host.resonance * 2.0) {
      this.dish.vy = Math.max(this.dish.vy, 9.8 + host.resonance * 2.2);
      this.dish.temp = Math.min(100, this.dish.temp + 10 + host.resonance * 5);
      this.dish.onHostId = null;
      this.dish.launchGrace = 0.36;
    }

    if (host.resonance >= 2) {
      const jiguan = this.leavesMap['leaf-jiguan'];
      if (jiguan && !jiguan.chimeActivated) {
        jiguan.chimeActivated = true;
        if (jiguan.chimeThreadMat) {
          jiguan.chimeThreadMat.color.setHex(0xffdf7a);
          jiguan.chimeThreadMat.emissive.setHex(0xff9b29);
        }
        if (jiguan.chimeSealMat) {
          jiguan.chimeSealMat.color.setHex(0xffe082);
          jiguan.chimeSealMat.emissive.setHex(0xff9b29);
          jiguan.chimeSealMat.emissiveIntensity = 1.2;
        }
        this._checkJiguanCoreUnlock(jiguan);
      }
      if (host.resonance >= 3) {
        this._emitCommentary('chimeResonance', '编钟三叠共振！声浪直冲天枢！');
      }
    }
  }

  _checkJiguanCoreUnlock(jiguan) {
    if (!jiguan) return;
    if (jiguan.gearActivated && jiguan.chimeActivated && jiguan.coreShieldMesh?.visible) {
      jiguan.coreShieldMesh.visible = false;
      const wp = this.screenSystem.leafToWorld('leaf-jiguan', 0, 17.2, 0.5, new THREE.Vector3());
      this._spawnParticles(wp.x, wp.y, 20, SONG_PALETTE.gold, false, wp.z);
      this.cb.onAudio?.('iceShatter');
    }
  }

  _unlockBianheBridge() {
    const bianhe = this.leavesMap['leaf-bianhe'];
    const boat = this.vessels.find((v) => v.id === 'bianhe-boat');
    if (!bianhe || bianhe.bridgeUnlocked) return;
    if (boat?.frozen) {
      const boatWp = this._getVesselWorldPos(boat, new THREE.Vector3());
      this._spawnParticles(boatWp.x, boatWp.y + 1.5, 14, 0x9bdcff, true, boatWp.z + 0.4);
      boat.guidePulseTimer = 2.4;
      return;
    }
    bianhe.bridgeUnlocked = true;
    if (bianhe.iceDomeMesh) bianhe.iceDomeMesh.visible = false;
    if (bianhe.bridgeTetherMat) {
      bianhe.bridgeTetherMat.color.setHex(0xffdf7a);
      bianhe.bridgeTetherMat.emissive.setHex(0xff9b29);
    }
    const wp = this.screenSystem.leafToWorld('leaf-bianhe', 7.6, 10.25, 0.4, new THREE.Vector3());
    this._spawnParticles(wp.x, wp.y, 18, 0xbbe6ff, false, wp.z);
    this.cb.onAudio?.('iceShatter');
  }

  _triggerSpotlightFlare(host) {
    if (this.actionCooldown > 0) return;
    this.actionCooldown = 0.5;
    host.flareTimer = 0.85;
    host.actionPulse = 1.2;
    this.hitstopTimer = 0.035;
    this.cb.onAudio?.('steam');
    this._spawnParticles(host.wx, 12.0, 20, 0xffe08a, false, 2.0);
    this._emitCommentary('spotlightMelt', '聚光烈焰扫落，坚冰应声融化！');

    // 对光束正下方的屏风瞬间大面积融冰/点亮鱼龙灯
    const targetLeafId = this.screenSystem.findClosestUnlockedLeaf(host.wx, this.theaterWave);
    if (targetLeafId === 'leaf-bianhe') {
      const boat = this.vessels.find((v) => v.id === 'bianhe-boat');
      if (boat?.frozen) this._thawSailBoat(boat);
    } else if (targetLeafId === 'leaf-dengshi') {
      const dengshi = this.leavesMap['leaf-dengshi'];
      for (const fl of dengshi.fishLanterns) {
        if (!fl.lit) {
          this._igniteFishLantern(fl, 0);
          break;
        }
      }
    }
    const dPos = this._getDishWorldPos(new THREE.Vector3());
    if (Math.abs(dPos.x - host.wx) < 7.5) {
      this.dish.temp = Math.min(100, this.dish.temp + 24);
    }
  }

  _isSnowBlockingBianhe() {
    if (!this.isInTheater()) return false;
    const bianheSlot = this.screenSystem.getSlotIndex('leaf-bianhe');
    const curtain = this.vessels.find((v) => v.id === 'rig-curtain');
    const leakSlotX = this.screenSystem.assemblyOffsetX + (1 - 1.5) * this.screenSystem.span;
    const curtainBlocks = curtain && Math.abs(curtain.wx - leakSlotX) < 11.5;
    return bianheSlot === 1 && !curtainBlocks;
  }

  _triggerOuterWarDrum(host) {
    if (this.shockwaveCooldown > 0) return;
    this.shockwaveCooldown = 1.4;
    this.actionCooldown = 0.5;
    this.wave2DrumAwakened = true;
    this.directorProgress.outerRig = true;
    if (host.mesh?.userData?.awakenHalo) host.mesh.userData.awakenHalo.visible = false;
    host.shockTimer = 0.85;
    host.actionPulse = 1.35;
    this.hitstopTimer = 0.055;
    this.cameraShake = 0.36;
    this.borderFlash = 0.65;
    this.cheerBoost = 1.0;
    this.cb.onAudio?.('warDrum');
    this._spawnParticles(host.wx, host.wy + 2.2, 28, SONG_PALETTE.gold, true, host.wz + 0.5);
    this._emitCommentary('warDrumAll', '醒木巨鼓震动四屏！街外百姓听声涌来！');

    // 四屏齐震：弹出热菜、敲响编钟、唤醒三四折戏屏！
    this.dish.vy = Math.max(this.dish.vy, 9.5);
    this.dish.onHostId = null;
    this.dish.launchGrace = 0.36;

    const boat = this.vessels.find((v) => v.id === 'bianhe-boat');
    if (boat?.frozen && !this._isSnowBlockingBianhe()) this._thawSailBoat(boat);

    const chimes = this.vessels.find((v) => v.id === 'jiguan-chimes');
    if (chimes) {
      chimes.resonance = Math.min(3, chimes.resonance + 1);
      chimes.shockTimer = 0.6;
    }
  }

  _triggerOuterBellows(host) {
    if (this.actionCooldown > 0) return;
    this.actionCooldown = 0.6;
    this.directorProgress.outerRig = true;
    host.actionPulse = 1.25;
    host.galeTimer = 5.5;
    this.bellowsGaleTimer = 5.5;
    this.cb.onAudio?.('bellowsGale');
    this._spawnParticles(host.wx + 3.2, host.wy, 20, 0xcdeaff, false, host.wz);
    this._emitCommentary('bellowsGale', '后台大风箱呼啸！春风横扫四折戏屏！');
  }

  _thawSailBoat(boat) {
    if (!boat.frozen) return;
    if (this._isSnowBlockingBianhe()) {
      const wp = this._getVesselWorldPos(boat, new THREE.Vector3());
      this._spawnParticles(wp.x, wp.y + 1.8, 10, 0x9bdcff, true, wp.z + 0.4);
      const curtain = this.vessels.find((v) => v.id === 'rig-curtain');
      if (curtain) curtain.guidePulseTimer = 2.6;
      return;
    }
    boat.frozen = false;
    boat.thawProgress = 1;
    if (boat.mesh.userData.iceBlock) {
      boat.mesh.userData.iceBlock.visible = false;
    }
    this.hitstopTimer = 0.042;
    this.cameraShake = 0.22;
    this.cb.onAudio?.('iceShatter');
    const wp = this._getVesselWorldPos(boat, new THREE.Vector3());
    this._spawnParticles(wp.x, wp.y + 1.1, 22, 0xbbe6ff, false, wp.z + 0.4);
    this._emitCommentary('iceShatter', '咔嚓冰解！汴河风帆破冰出航！');
  }

  _igniteFishLantern(fl, chainDelay = 0) {
    if (fl.lit || fl.igniteDelay >= 0) return;
    fl.igniteDelay = chainDelay;
  }

  _completeLanternIgnition(fl) {
    if (fl.lit) return;
    fl.lit = true;
    fl.igniteDelay = -1;
    const dengshi = this.leavesMap['leaf-dengshi'];
    dengshi.litCount += 1;
    fl.mat.color.setHex(0xffd275);
    fl.mat.emissiveIntensity = 1.45;
    this.cb.onAudio?.('lanternPop', dengshi.litCount);

    const wp = this.screenSystem.leafToWorld('leaf-dengshi', fl.lx, fl.ly, 0, new THREE.Vector3());
    this._spawnParticles(wp.x, wp.y, 10, 0xffaa38, true, wp.z + 0.3);

    // 多米诺连锁引燃邻近花灯（开启大风箱或插着寒月窗时链距大幅拉长，无风时仅点亮孤灯）
    const hasWind =
      this.bellowsGaleTimer > 0 ||
      this.screenSystem.getSlideOnLeaf('slide-cold-window') === 'leaf-dengshi';
    const radius = hasWind ? 7.2 : 2.5;
    let chained = false;
    for (const other of dengshi.fishLanterns) {
      if (!other.lit && other.igniteDelay < 0) {
        if (Math.hypot(other.lx - fl.lx, other.ly - fl.ly) <= radius) {
          this._igniteFishLantern(other, 0.11);
          chained = true;
        }
      }
    }

    if (!chained && !hasWind && dengshi.litCount < 8) {
      const bellows = this.vessels.find((v) => v.id === 'rig-bellows');
      if (bellows) bellows.guidePulseTimer = 2.6;
    }

    if (dengshi.dragonPips) {
      const litPips = Math.min(8, dengshi.litCount);
      for (let i = 0; i < litPips; i++) {
        dengshi.dragonPips[i].mat.color.setHex(0xffdf7a);
        dengshi.dragonPips[i].mat.emissiveIntensity = 1.45;
      }
    }
    if (dengshi.litCount >= 8 && dengshi.dragonSealMesh?.visible) {
      dengshi.dragonSealMesh.visible = false;
      const sealWp = this.screenSystem.leafToWorld('leaf-dengshi', 4.2, 17.6, 0.5, new THREE.Vector3());
      this._spawnParticles(sealWp.x, sealWp.y, 18, SONG_PALETTE.gold, false, sealWp.z);
    }

    if (dengshi.litCount === 6) {
      this._emitCommentary('lanternChain', '鱼龙灯火连成一片！整座夜空烧亮了！');
    }
  }

  _getHeatMomentumFactor() {
    const t = this.dish.temp;
    if (t >= 75) return 1.13;
    if (t >= 45) return 0.96;
    return 0.76;
  }

  _respawnAtCheckpoint(reason) {
    const cp = FLOOR_LAYOUT.checkpoints[this.dish.checkpointIdx];
    this.dish.leafId = 'leaf-fanlou';
    this.dish.x = cp.x;
    this.dish.y = cp.y + 1.4;
    this.dish.vx = 0;
    this.dish.vy = 0;
    this.dish.onHostId = null;
    this.dish.integrity = Math.max(40, this.dish.integrity - 8);
    this.dish.temp = Math.max(25, this.dish.temp - 5);
    this.dish.resetFreeze = 0.42;
    this.charging = false;
    this._hideTrajectory();

    const defaultHostByFloor = { 1: 'steamer-1', 2: 'kettle-2', 3: 'official-3' };
    this.currentHostId = defaultHostByFloor[cp.floor] || 'steamer-1';
    this.borderFlash = Math.max(this.borderFlash, 0.35);
    this.cameraShake = Math.max(this.cameraShake, 0.12);
    this.cb.onAudio?.('fail');
    this._emitCommentary('reset', reason);
  }

  _respawnInTheater(reason) {
    this.dish.leafId = 'leaf-fanlou';
    this.dish.x = -7.6;
    this.dish.y = 2.4;
    this.dish.vx = 0;
    this.dish.vy = 0;
    this.dish.onHostId = 'steamer-1';
    this.dish.temp = Math.max(76, this.dish.temp);
    this.dish.resetFreeze = 0.3;
    this.charging = false;
    this._hideTrajectory();
    this.currentHostId = 'steamer-1';
    this.cb.onAudio?.('checkpoint');
    this._emitCommentary('reset', reason);
  }

  _emitCommentary(eventType, hintText) {
    const now = performance.now();
    const urgent =
      eventType === 'revealPullback' ||
      eventType.startsWith('leafRevived') ||
      eventType === 'grandFinale';
    if (!urgent && now - this.lastEventTime < 2600) return;
    this.lastEventTime = now;
    this.cb.onCommentaryEvent?.({ eventType, hintText });
  }

  _spawnParticles(x, y, count, color, upward = true, z = 0.35) {
    let spawned = 0;
    for (const p of this.particlePool) {
      if (p.active) continue;
      p.active = true;
      p.life = 0.55 + Math.random() * 0.45;
      p.maxLife = p.life;
      p.baseScale = 0.44 + Math.random() * 0.46;
      p.vx = (Math.random() - 0.5) * 2.8;
      p.vy = upward ? 2.4 + Math.random() * 4.5 : (Math.random() - 0.5) * 4.4;
      p.sprite.position.set(x + (Math.random() - 0.5) * 0.8, y, z + (Math.random() - 0.5) * 0.35);
      p.sprite.material.color.setHex(color);
      p.sprite.material.opacity = 0.78;
      p.sprite.visible = true;
      if (++spawned >= count) break;
    }
  }

  /** 进入剧场拉远演出 */
  _startPullbackReveal() {
    this.state = 'reveal';
    this.revealTimer = 0;
    this.bulletTime = false;
    this.charging = false;
    this.spaceDown = false;
    this.pointerDown = false;
    this._hideTrajectory();
    this.goalBeacon.visible = false;

    this.dish.vx = 0;
    this.dish.vy = 0;
    this.dish.x = FLOOR_LAYOUT.goal.x - 0.1;
    this.dish.y = FLOOR_LAYOUT.goal.y;
    this.dish.temp = Math.max(78, this.dish.temp);

    if (this.worldRefs.scholar?.userData.oilLampLight) {
      this.worldRefs.scholar.userData.oilLampLight.intensity = 3.4;
      this.worldRefs.scholar.userData.scholar.rotation.y = -0.95;
    }

    this.grandTheater.root.visible = true;
    this.cb.onAudio?.('checkpoint');
    this._emitCommentary('revealPullback', '镜头拉远，原来樊楼只是百年空戏台的第一折！');
  }

  /** 救活一折屏风并推进剧场暖意与观众入座 */
  _reviveLeaf(leafId) {
    const leaf = this.leavesMap[leafId];
    if (!leaf || leaf.revived) return;
    leaf.revived = true;
    this.hitstopTimer = 0.055;
    this.cameraShake = 0.28;
    this.borderFlash = 0.95;
    this.cheerBoost = 1.0;
    this.dish.temp = 98;
    this.cb.onAudio?.('crowdCheer');

    if (leafId === 'leaf-bianhe') {
      leaf.iceSheetMesh.visible = false;
      leaf.bridgeLanternMat.emissive.setHex(0xff9b29);
      leaf.bridgeLanternMat.color.setHex(0xffe188);
      leaf.warmLight.intensity = 6.2;
      leaf.goalBeacon.material.color.setHex(0xffb347);
      const boat = this.vessels.find((v) => v.id === 'bianhe-boat');
      if (boat?.frozen) this._thawSailBoat(boat);
    } else if (leafId === 'leaf-jiguan') {
      leaf.coreMat.color.setHex(0xffe082);
      leaf.coreMat.emissive.setHex(0xff8c24);
      leaf.coreMat.emissiveIntensity = 1.4;
      leaf.warmLight.intensity = 6.2;
      leaf.goalBeacon.material.color.setHex(0xffb347);
    } else if (leafId === 'leaf-dengshi') {
      for (const fl of leaf.fishLanterns) {
        if (!fl.lit) this._igniteFishLantern(fl, fl.index * 0.05);
      }
      leaf.dragonMat.color.setHex(0xffc95c);
      leaf.dragonMat.emissiveIntensity = 1.4;
      leaf.warmLight.intensity = 6.8;
    }

    const revivedTotal = Object.values(this.leavesMap).filter((l) => l.revived).length;

    if (this.theaterWave === 1 && leafId === 'leaf-bianhe') {
      // 第一浪完成：开门进第一批 22 位看客 + 全面解锁第三、四折与剩余三座大机关！
      this.audienceTarget = 22;
      this.theaterWave = 2;
      this.state = 'theater_wave2';
      this.wave2DrumAwakened = false;
      this.screenSystem.syncLayoutTargets(2);
      for (const rig of this.grandTheater.outerRigs) {
        rig.mesh.visible = true;
        if (rig.id === 'rig-wardrum') rig.guidePulseTimer = 3.2;
      }
      this._emitCommentary('leafRevived1', '《汴河冰渡》活了！门外避雪百姓推门进来，全剧场大开！');
    } else if (revivedTotal === 3) {
      this.audienceTarget = 56;
      this.grandTheater.setVipLanternWarmth(0.65);
      this._emitCommentary('leafRevived2', '二楼包厢暖灯亮了！半场看客站起来叫好！');
    } else if (revivedTotal >= 4) {
      this.audienceTarget = 88;
      this.grandTheater.setVipLanternWarmth(1.0);
      this._startGrandFinale();
    }
    this._syncHud();
  }

  _startGrandFinale() {
    this.state = 'finale';
    this.finaleTimer = 0;
    this.bulletTime = false;
    this.charging = false;
    this._hideTrajectory();
    this.borderFlash = 1.0;
    this.cheerBoost = 1.2;
    this.cb.onAudio?.('ending');
    this._emitCommentary('grandFinale', '四屏展平破框合卷！满堂八十八客欢声雷动！');

    for (const fl of this.grandTheater.finaleLanterns) {
      fl.mesh.visible = true;
      fl.mesh.position.y = -1 + Math.random() * 6;
    }
  }

  update(rawDt, camera) {
    this.cameraRef = camera;
    const dt = Math.max(0, Math.min(rawDt, 0.05));
    this.elapsed += dt;
    this.syncLeafVisibility(dt);

    // 背景天灯、水波、导引香雾与 5 种动态衰减反馈
    if (this.worldRefs.skyMat) this.worldRefs.skyMat.uniforms.uTime.value = this.elapsed;
    if (this.worldRefs.waterMat) this.worldRefs.waterMat.uniforms.uTime.value = this.elapsed;
    if (this.borderFlash > 0) this.borderFlash = Math.max(0, this.borderFlash - dt * 2.2);
    if (this.cheerBoost > 0) this.cheerBoost = Math.max(0, this.cheerBoost - dt * 0.45);
    if (this.borderComboTimer > 0) {
      this.borderComboTimer -= dt;
      if (this.borderComboTimer <= 0) {
        this.borderCombo = 0;
        this.cb.onComboChange?.(0);
      }
    }

    for (const l of this.worldRefs.skyLanterns) {
      l.position.y = l.userData.baseY + Math.sin(this.elapsed * l.userData.speed + l.userData.phase) * 0.7;
    }
    if (this.worldRefs.coldRibbons) {
      const gustMul = this.coldGustActive ? 2.4 : 0.9;
      for (const rib of this.worldRefs.coldRibbons) {
        rib.position.y = Math.sin(this.elapsed * 3.0 * gustMul + rib.userData.phase) * 0.14;
        rib.material.opacity = this.coldGustActive ? 0.58 : 0.24;
      }
    }
    if (this.worldRefs.guideDots && this.worldRefs.guideCurve) {
      const showGuide = this.state === 'playing' && (this.bulletTime || this.idleTimer > 2.5) ? 0.65 : this.state === 'playing' ? 0.16 : 0;
      for (const dot of this.worldRefs.guideDots) {
        const u = (((dot.userData.u + this.elapsed * 0.045) % 1) + 1) % 1;
        dot.position.copy(this.worldRefs.guideCurve.getPointAt(u));
        dot.material.opacity += (showGuide - dot.material.opacity) * Math.min(1, dt * 4);
      }
    }
    if (this.worldRefs.cook?.userData.ladle) {
      this.worldRefs.cook.userData.ladle.rotation.z = -0.4 + Math.sin(this.elapsed * 4) * 0.18;
    }
    if (this.worldRefs.scholar?.userData.oilLampFlame) {
      this.worldRefs.scholar.userData.oilLampFlame.scale.setScalar(0.9 + Math.sin(this.elapsed * 14) * 0.14);
    }

    this.goalBeacon.rotation.z += dt * 1.4;
    this.goalBeacon.scale.setScalar(1 + Math.sin(this.elapsed * 3.5) * 0.08);
    this._updateParticles(dt);

    // 其余三折屏风静态光环动画
    for (const leafId of ['leaf-bianhe', 'leaf-jiguan', 'leaf-dengshi']) {
      const leaf = this.leavesMap[leafId];
      if (!leaf) continue;
      if (leaf.goalBeacon) {
        leaf.goalBeacon.rotation.z += dt * 1.2;
        leaf.goalBeacon.scale.setScalar(1 + Math.sin(this.elapsed * 3.2) * 0.08);
      }
      if (leafId === 'leaf-jiguan' && leaf.ring1) {
        leaf.ring1.rotation.y += dt * (leaf.revived ? 1.5 : 0.45);
        leaf.ring2.rotation.x += dt * (leaf.revived ? 1.9 : 0.55);
      }
      if (leafId === 'leaf-dengshi' && leaf.fishLanterns) {
        for (const fl of leaf.fishLanterns) {
          if (fl.igniteDelay >= 0) {
            fl.igniteDelay -= dt;
            if (fl.igniteDelay <= 0) this._completeLanternIgnition(fl);
          }
        }
      }
    }

    // 转场水墨波纹圆心投影（零 GC 复用向量）
    const curHost = this.getCurrentHost();
    const hostWp = this._getVesselWorldPos(curHost, this._v1);
    this._v2.set(hostWp.x, hostWp.y + (curHost.isOuterRig ? 0 : curHost.height * 0.6), hostWp.z).project(camera);
    this.rippleCenter.set(this._v2.x * 0.5 + 0.5, this._v2.y * 0.5 + 0.5);

    const targetInk = this.bulletTime ? 1.0 : 0.0;
    this.inkMix += (targetInk - this.inkMix) * Math.min(1, dt * 10.5);

    // 看台百姓人数平缓涌入 + 剧场暖意光照 + 宋乐合奏演进
    if (this.grandTheater.root.visible) {
      if (this.audienceCount < this.audienceTarget) {
        const rampRate = this.state === 'finale' || this.state === 'ending' ? 38 : 18;
        this.audienceCount = Math.min(this.audienceTarget, this.audienceCount + dt * rampRate);
      }
      this.grandTheater.setAudienceCount(this.audienceCount, this.elapsed, this.cheerBoost);
      const revivedCount = Object.values(this.leavesMap).filter((l) => l.revived).length;
      const targetWarmth = (revivedCount / 4) * 0.75 + (this.audienceCount / 88) * 0.25;
      this.stageWarmth += (targetWarmth - this.stageWarmth) * Math.min(1, dt * 2.5);
      this.grandTheater.setWarmth?.(this.stageWarmth, this.elapsed);
      this.grandTheater.theaterFillLight.intensity = 2.1 + revivedCount * 1.45;
      this._updateTheaterSnowAndWind(dt);
    }

    if (this.isInTheater() || this.state === 'finale') {
      const tier = this.audienceCount >= 80 ? 3 : this.audienceCount >= 50 ? 2 : this.audienceCount >= 16 ? 1 : 0;
      this.cb.onEnsembleTick?.(dt, tier, true);
    }

    // 状态分支更新
    if (this.state === 'intro') {
      this.introTimer += dt;
      this._updateCamera(dt, camera);
      if (this.introTimer >= 2.4) {
        this.state = 'playing';
        this.cb.onIntroDone?.();
      }
      return;
    }

    if (this.state === 'reveal') {
      this.revealTimer += dt;
      const p = THREE.MathUtils.clamp((this.revealTimer - 0.85) / 2.2, 0, 1);
      this.worldRefs.setBackdropOpacity?.(1 - p);
      this.scene.fog.density = THREE.MathUtils.lerp(0.0042, 0.0022, p);
      if (p > 0.15 && this.theaterWave === 0) {
        this.theaterWave = 1;
        this.worldRefs.setTheaterGatesOpen?.(true);
        this.screenSystem.syncLayoutTargets(1);
        for (const rig of this.grandTheater.outerRigs) {
          rig.mesh.visible = rig.waveRequired <= 1;
        }
        const kl = this.worldRefs.lights.keyLight;
        kl.shadow.camera.left = -64;
        kl.shadow.camera.right = 64;
        kl.shadow.camera.top = 34;
        kl.shadow.camera.bottom = -14;
        kl.shadow.camera.updateProjectionMatrix();
      }
      this.screenSystem.update(dt, this.theaterWave, false, this.elapsed, null, -1, 0);
      this._syncVisuals(dt);
      this._updateCamera(dt, camera);
      if (this.revealTimer >= 3.2) {
        this.state = 'theater_wave1';
        // 剧场启幕瞬间：走马灯护送着 96° 热菜停在三楼金光门旁，无缝接力跨屏出击！
        const lantern3 = this.vessels.find((v) => v.id === 'lantern-3');
        if (lantern3) {
          lantern3.lx = 7.4;
          lantern3.ly = 15.2;
          this.currentHostId = 'lantern-3';
          this.dish.leafId = 'leaf-fanlou';
          this.dish.x = 7.4;
          this.dish.y = 16.6;
          this.dish.vx = 0;
          this.dish.vy = 0;
          this.dish.temp = Math.max(92, this.dish.temp);
          this.dish.onHostId = 'lantern-3';
        }
        this.cb.onTheaterEntered?.();
        this._syncHud();
      }
      return;
    }

    if (this.state === 'finale') {
      this.finaleTimer += dt;
      const fp = THREE.MathUtils.clamp(this.finaleTimer / 3.8, 0, 1);
      this.screenSystem.update(dt, 2, false, this.elapsed, null, -1, fp);
      for (const fl of this.grandTheater.finaleLanterns) {
        fl.mesh.position.y += fl.speedY * dt;
        fl.mesh.position.x = fl.baseX + Math.sin(this.elapsed * 1.6 + fl.phase) * 0.9;
      }
      this._syncVisuals(dt);
      this._updateCamera(dt, camera);
      this._syncHud();
      if (this.finaleTimer >= 3.8) {
        this.state = 'ending';
        this.cb.onFinish?.({
          temp: Math.round(this.dish.temp),
          maxCombo: this.maxCombo,
          audience: Math.round(this.audienceCount),
          hops: this.hops,
          elapsed: Math.round(this.elapsed),
        });
      }
      return;
    }

    if (!this.isInteractivePlay()) {
      if (this.state === 'ending') this._syncHud();
      this._updateCamera(dt, camera);
      return;
    }

    if (this.guidePaused) {
      this._syncVisuals(dt);
      this._updateCamera(dt, camera);
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this._updateCamera(dt, camera);
      return;
    }

    // 子弹时间缓入缓出：进 0.08s、出 0.15s，没有"一刀切"的顿挫
    const targetScale = this.bulletTime ? 0.16 : 1.0;
    this.timeScale += (targetScale - this.timeScale) * Math.min(1, dt * (this.bulletTime ? 26 : 14));
    if (Math.abs(this.timeScale - targetScale) < 0.004) this.timeScale = targetScale;
    const simDt = dt * this.timeScale;
    this.idleTimer += dt;
    if (this.keys.size > 0 || this.pointerDown) this.idleTimer = 0;

    if (this.actionCooldown > 0) this.actionCooldown -= dt;
    if (this.bufferedRelease) {
      this.bufferedRelease.timer -= dt;
      if (this.bufferedRelease.timer <= 0) {
        this.bufferedRelease = null;
      } else if (this.actionCooldown <= 0 && !this.charging && this.isInteractivePlay()) {
        const pending = this.bufferedRelease;
        this.bufferedRelease = null;
        if (this.getCurrentHost().id === pending.hostId) {
          // 还原这一投的蓄力与方向，重走整条出手流程——等价于原本那一掷
          const savedSteer = this.aimSteer;
          const savedCharge = this.chargeTime;
          this.aimSteer = pending.steer;
          this.chargeTime = pending.charge;
          this.actionCooldown = 0;
          this._releaseChargedLaunch();
          this.chargeTime = savedCharge;
          this.aimSteer = savedSteer;
        }
      }
    }
    if (this.shockwaveCooldown > 0) this.shockwaveCooldown -= dt;
    if (this.pulleyDropCooldown > 0) this.pulleyDropCooldown -= dt;
    if (this.bufferedLaunchTimer > 0) this.bufferedLaunchTimer = Math.max(0, this.bufferedLaunchTimer - dt * 0.6);
    if (this.landPuffCooldown > 0) this.landPuffCooldown -= dt;
    if (this.waypointPingTimer > 0) this.waypointPingTimer = Math.max(0, this.waypointPingTimer - dt);
    if (this.hatch12Pulse > 0) this.hatch12Pulse = Math.max(0, this.hatch12Pulse - dt * 2.4);
    if (this.hatch23Pulse > 0) this.hatch23Pulse = Math.max(0, this.hatch23Pulse - dt * 2.4);
    for (const v of this.vessels) {
      if (v.guidePulseTimer > 0) v.guidePulseTimer = Math.max(0, v.guidePulseTimer - dt);
    }

    // 同步一二楼 / 二三楼传菜闸门开合与金绳联动光效
    const pulley1 = this.vessels.find((v) => v.id === 'pulley-1');
    const pulley2 = this.vessels.find((v) => v.id === 'pulley-2');
    this.hatch12Open =
      this.dish.floor >= 2 || this.isInTheater()
        ? 1
        : pulley1
        ? THREE.MathUtils.clamp((pulley1.ly - 4.0) / 2.6, 0, 1)
        : 0;
    this.hatch23Open =
      this.dish.floor >= 3 || this.isInTheater()
        ? 1
        : pulley2
        ? THREE.MathUtils.clamp((pulley2.ly - 11.0) / 2.6, 0, 1)
        : 0;
    this.worldRefs.setHatchOpen?.(12, this.hatch12Open, this.hatch12Pulse);
    this.worldRefs.setHatchOpen?.(23, this.hatch23Open, this.hatch23Pulse);

    if (this.bellowsGaleTimer > 0) {
      this.bellowsGaleTimer -= simDt;
      this.grandTheater.bellowsWindGroup.visible = this.bellowsGaleTimer > 0;
      if (this.grandTheater.bellowsWindGroup.visible) {
        this.grandTheater.bellowsWindGroup.position.x = ((this.elapsed * 26) % 24) - 12;
      }
    } else {
      this.grandTheater.bellowsWindGroup.visible = false;
    }

    if (this.dish.resetFreeze > 0) {
      this.dish.resetFreeze -= dt;
      this._syncVisuals(dt);
      this._updateCamera(dt, camera);
      return;
    }

    // 吊篮升至顶层时无缝自动进入蓄力瞄准（按住 W 一次上楼并抛出）
    if (
      curHost.kind === 'pulley' &&
      curHost.ly >= curHost.maxY - 0.12 &&
      (this.keys.has('KeyW') || this.keys.has('ArrowUp')) &&
      !this.charging &&
      !this.bulletTime &&
      this.actionCooldown <= 0
    ) {
      this.charging = true;
      this.chargeTime = 0;
      this.chargeKey = this.keys.has('KeyW') ? 'KeyW' : 'ArrowUp';
      this.cb.onAudio?.('charge');
    }

    // 三楼寒风周期（若寒月窗拉洋片还在樊楼时生效）
    this.coldGustTimer = (this.coldGustTimer + simDt) % 6.5;
    const coldWindowOnFanlou = this.screenSystem.getSlideOnLeaf('slide-cold-window') === 'leaf-fanlou';
    this.coldGustActive =
      coldWindowOnFanlou &&
      this.dish.leafId === 'leaf-fanlou' &&
      this.dish.floor === 3 &&
      (this.state === 'playing' || this.coldGustTimer > 3.5);

    if (this.charging) {
      const prevChargeRatio = this.chargeRatio;
      this.chargeTime = Math.min(0.60, this.chargeTime + dt);
      this.chargeRatio = THREE.MathUtils.clamp((this.chargeTime - 0.05) / 0.50, 0, 1);
      this.chargeTickTimer -= dt;
      if (this.chargeTickTimer <= 0 && this.chargeRatio < 1) {
        this.chargeTickTimer = 0.085;
        this.cb.onAudio?.('chargeTick', this.chargeRatio);
      }
      if (prevChargeRatio < 1 && this.chargeRatio >= 1) {
        this.chargeFullPulse = 0.18;
        this.cb.onAudio?.('chargeFull');
      }

      if (!this.rightMouseCharging) {
        let steerInput = 0;
        if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steerInput -= 1;
        if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steerInput += 1;
        if (steerInput !== 0) {
          this.aimSteer = THREE.MathUtils.clamp(this.aimSteer + steerInput * 3.4 * dt, -1.25, 1.25);
        }
      } else {
        // 鼠标甩动有噪声，先收一次再给弹道，准星就不会抖
        this.aimSteer += (this.aimSteerTarget - this.aimSteer) * Math.min(1, dt * 22);
      }
      this._updateTrajectoryPreview(curHost);
    } else {
      this.chargeRatio = 0;
      this._hideTrajectory();
    }
    if (this.chargeFullPulse > 0) this.chargeFullPulse = Math.max(0, this.chargeFullPulse - dt);

    if (this.spirit.flying) {
      this.spirit.t += dt * 7.2;
      const pRaw = Math.min(1, this.spirit.t);
      const p = pRaw < 0.5 ? 4 * pRaw * pRaw * pRaw : 1 - Math.pow(-2 * pRaw + 2, 3) / 2;
      const arc = Math.sin(pRaw * Math.PI) * 1.65;
      this.spirit.x = THREE.MathUtils.lerp(this.spirit.startX, this.spirit.endX, p);
      this.spirit.y = THREE.MathUtils.lerp(this.spirit.startY, this.spirit.endY, p) + arc;
      this.spirit.z = THREE.MathUtils.lerp(this.spirit.startZ, this.spirit.endZ, p);
      if (p >= 1) {
        this.spirit.flying = false;
        this.currentHostId = this.spirit.targetId;
        this.hops += 1;
        if (this.hops === 1) {
          const st1 = this.vessels.find((v) => v.id === 'steamer-1');
          if (st1?.mesh?.userData?.glyphSprite) {
            st1.mesh.userData.glyphSprite.material.map = createDiegeticGlyphTexture('charge-up');
            st1.mesh.userData.glyphSprite.material.needsUpdate = true;
          }
        }
        this.hitstopTimer = 0.036;
        const host = this.getCurrentHost();
        host.actionPulse = 0.85;
        const wp = this._getVesselWorldPos(host, new THREE.Vector3());
        this._spawnParticles(wp.x, wp.y + (host.isOuterRig ? 0 : host.height * 0.6), 12, SONG_PALETTE.gold, false, wp.z + 0.3);
        this.cb.onAudio?.('possess');
        if (host.kind === 'official') {
          this._emitCommentary('officialHat', '钻进长翅襥头！帽翅当跷跷板甩菜！');
        } else if (host.kind === 'lantern') {
          this._emitCommentary('lanternFlight', '借三楼走马灯暖风，护菜冲过寒风！');
        } else if (host.isOuterRig) {
          this.directorProgress.outerRig = true;
          if (!this.directorUsed) {
            this.directorUsed = true;
            this.cb.onDirectorUsed?.();
          }
        }
      }
    }

    if (this.isInTheater()) {
      this._updateTheaterHandleHover();
      this.screenSystem.update(
        dt,
        this.theaterWave,
        this.bulletTime || Boolean(this.hoveredHandleLeafId) || this.hoveredHingeIdx >= 0 || Boolean(this.hoveredSlideId),
        this.elapsed,
        this.hoveredHandleLeafId,
        this.hoveredHingeIdx,
        0
      );
      if (this.theaterWave === 2 && !this.wave2DrumAwakened) {
        for (const lockedId of ['leaf-jiguan', 'leaf-dengshi']) {
          const lf = this.screenSystem.leaves.get(lockedId);
          if (lf?.frame?.frostVeilMat) {
            lf.frame.frostVeilMat.opacity = Math.max(lf.frame.frostVeilMat.opacity, 0.44);
            lf.frame.frostVeil.visible = true;
          }
        }
      }
    }

    this._updateHostControls(simDt);
    this._updateManagers(simDt);
    for (let sub = 0; sub < 2; sub++) {
      this._updateDishPhysics(simDt * 0.5);
    }
    this._updateTargeting();
    this._syncVisuals(dt);
    this._updateCamera(dt, camera);
    this._syncHud();
  }

  /**
   * 序幕时其余三折戏屏严格隐藏（绝不剧透）；揭幕后像卷轴一样自下而上"展开"。
   */
  syncLeafVisibility(dt) {
    if (!this.screenSystem?.leaves) return;
    const want = this.theaterWave >= 1 ? 1 : 0;
    let i = 0;
    for (const [leafId, leaf] of this.screenSystem.leaves) {
      if (leafId === 'leaf-fanlou') {
        leaf.leafGroup.visible = true;
        continue;
      }
      if (leaf.unfold === undefined) leaf.unfold = 0;
      if (dt <= 0) {
        leaf.unfold = want;
      } else if (want > leaf.unfold) {
        leaf.unfoldDelay = (leaf.unfoldDelay ?? 0) + dt;
        if (leaf.unfoldDelay > i * 0.16) leaf.unfold = Math.min(1, leaf.unfold + dt * 1.6);
      } else if (want < leaf.unfold) {
        leaf.unfold = Math.max(0, leaf.unfold - dt * 3);
        leaf.unfoldDelay = 0;
      }
      const t = leaf.unfold;
      const c1 = 1.70158;
      const eased = t <= 0 ? 0 : t >= 1 ? 1 : 1 + (c1 + 1) * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
      leaf.leafGroup.visible = t > 0.001;
      leaf.leafGroup.scale.set(1, Math.max(0.001, eased), 1);
      i++;
    }
  }

  /** 失焦 / 切屏时把所有按住状态清空，避免"粘键" */
  releaseAllInputs() {
    this.keys.clear();
    this.spaceDown = false;
    this.pointerDown = false;
    if (this.charging) {
      this.charging = false;
      this.rightMouseCharging = false;
      this.chargeTime = 0;
      this._hideTrajectory();
    }
    if (this.bulletTime) this.bulletTime = false;
    if (this.dragState) this._finishActiveDrag();
  }

  _updateTheaterSnowAndWind(dt) {
    const curtain = this.vessels.find((v) => v.id === 'rig-curtain');
    const leakSlotX = this.screenSystem.assemblyOffsetX + (1 - 1.5) * this.screenSystem.span; // 初始 2 号槽上方漏雪
    const curtainBlocks = curtain && Math.abs(curtain.wx - leakSlotX) < 11.5;
    const isFinale = this.state === 'finale' || this.state === 'ending';

    for (const sp of this.grandTheater.snowParticles) {
      sp.y -= (isFinale ? -4.2 : sp.speedY) * dt;
      if (isFinale) {
        if (sp.y > 32.0) sp.y = 0.5;
      } else {
        if (sp.y < (curtainBlocks ? 23.0 : 0.2)) sp.y = 30.5;
      }
      const sx = leakSlotX + sp.offsetX + Math.sin(this.elapsed * 1.8 + sp.phase) * 0.8;
      sp.sprite.position.set(sx, sp.y, 1.2);
      sp.sprite.material.color.setHex(isFinale ? 0xffd269 : 0xd9eeff);
      sp.sprite.material.opacity = isFinale ? 0.85 : curtainBlocks && sp.y < 24 ? 0.0 : 0.65;
    }
  }

  _updateTrajectoryPreview(host) {
    const computed = this._computeChargeVector(host);
    const { vx, vy, snapTargetId, landingLeafId, landingX, landingY, hasSnap } = computed;
    if (snapTargetId && snapTargetId !== this.lockedAimTargetId) {
      this.cb.onAudio?.('aimSnap');
    }
    this.lockedAimTargetId = snapTargetId || null;

    const gravity = this.dish.temp < 45 ? 19.5 : 15.2;
    const useDishOrigin =
      this.dish.leafId === host.leafId &&
      (this.dish.onHostId === host.id || host.kind === 'steamer' || host.kind === 'kettle');

    let simLeafId = useDishOrigin ? this.dish.leafId : host.leafId;
    let simX = useDishOrigin ? this.dish.x : host.isOuterRig ? host.wx : host.lx;
    let simY = useDishOrigin ? this.dish.y : host.isOuterRig ? host.wy - 2.0 : host.ly + host.height;
    let simVx = vx;
    let simVy = vy;

    const stepDt = 0.042;
    for (let i = 0; i < this.trajectoryDots.length; i++) {
      simVy -= gravity * stepDt;
      simX += simVx * stepDt;
      simY += simVy * stepDt;

      if (this.isInTheater() && simLeafId !== 'outer') {
        if (simX > 11.7) {
          const s = this.screenSystem.getSlotIndex(simLeafId);
          const hingeIdx = s;
          if (s < 3 && this.screenSystem.isSlotUnlocked(s + 1, this.theaterWave) && this.screenSystem.hinges[hingeIdx]) {
            simLeafId = this.screenSystem.slots[s + 1];
            simX = -11.3;
          } else {
            simX = 11.5;
            simVx = -Math.abs(simVx) * 0.55;
          }
        } else if (simX < -11.7) {
          const s = this.screenSystem.getSlotIndex(simLeafId);
          const hingeIdx = s - 1;
          if (s > 0 && this.screenSystem.isSlotUnlocked(s - 1, this.theaterWave) && this.screenSystem.hinges[hingeIdx]) {
            simLeafId = this.screenSystem.slots[s - 1];
            simX = 11.3;
          } else {
            simX = -11.5;
            simVx = Math.abs(simVx) * 0.55;
          }
        }
      }

      const dot = this.trajectoryDots[i];
      if (simY < -0.5 || simY > 28) {
        dot.visible = false;
      } else {
        const wp =
          simLeafId === 'outer'
            ? this._v1.set(simX, simY, 0.8)
            : this.screenSystem.leafToWorld(simLeafId, simX, simY, 0.85, this._v1);
        dot.position.copy(wp);
        // 蓄满转红、吸附转青绿，玩家不看 UI 也知道现在的状态
        const dotColor = hasSnap ? 0x7fe8bf : this.chargeRatio > 0.96 ? 0xff8a5c : 0xffffff;
        dot.material.color.setHex(dotColor);
        const dotScale = 0.85 + this.chargeRatio * 0.35;
        dot.scale.setScalar(dotScale * 0.42 * (1 - (i / this.trajectoryDots.length) * 0.4));
        dot.visible = true;
      }
    }

    if (this.landingRingMesh) {
      if (landingLeafId !== 'outer') {
        const ringWp = this.screenSystem.leafToWorld(landingLeafId, landingX, landingY, 0.72, this._v1);
        this.landingRingMesh.position.copy(ringWp);
        this.landingRingMesh.visible = true;
        this.landingRingMesh.rotation.z = this.elapsed * (hasSnap ? 4.2 : 1.5);
        // 力度读得出来：环随蓄力变大，满蓄时炸一下
        const baseScale = (hasSnap ? 1.15 : 0.85) + this.chargeRatio * 0.3;
        const pulse = hasSnap ? Math.sin(this.elapsed * 10) * 0.1 : 0;
        const full = this.chargeFullPulse > 0 ? (this.chargeFullPulse / 0.18) * 0.45 : 0;
        this.landingRingMesh.scale.setScalar(baseScale + pulse + full);
        this.landingRingMesh.userData.outerMat.color.setHex(
          hasSnap ? 0x7fe8bf : this.chargeRatio > 0.96 ? 0xff8a5c : 0xfff0d0
        );
      } else {
        this.landingRingMesh.visible = false;
      }
    }
  }

  _hideTrajectory() {
    for (const dot of this.trajectoryDots) dot.visible = false;
    if (this.landingRingMesh) this.landingRingMesh.visible = false;
  }

  _updateHostControls(dt) {
    const host = this.getCurrentHost();
    const heatMul = this._getHeatMomentumFactor();

    let moveX = 0;
    let moveY = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveY += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveY -= 1;

    if (moveX !== 0 || moveY !== 0) this.usedKinds.add(host.kind);

    const speedMap = {
      steamer: 5.5,
      waiter: 7.6,
      kettle: 5.8,
      pulley: 4.0,
      cuju: 8.4,
      drum: 0,
      acrobat: 8.4,
      official: 5.5,
      lantern: 6.8,
      iceSled: 13.0,
      sailBoat: 8.4,
      waterWheel: 0,
      springStage: 10.6,
      pinballGear: 0,
      chimeRack: 0,
      fireworkMortar: 8.6,
      kiteGlider: 9.8,
      outerCurtain: 20.0,
      outerSpotlight: 21.0,
      outerPulley: 24.0,
      outerWarDrum: 0,
      outerBellows: 0,
    };

    if (host.isOuterRig) {
      host.prevX = host.wx;
      host.prevY = host.wy;
      const spd = speedMap[host.kind] ?? 16;
      host.vx = moveX * spd;
      host.wx = THREE.MathUtils.clamp(host.wx + host.vx * dt, host.minX, host.maxX);
      if (host.kind === 'outerPulley') {
        host.vy = moveY * 9.5;
        host.wy = THREE.MathUtils.clamp(host.wy + host.vy * dt, host.minY, host.maxY);
      }
      if (host.kind === 'outerSpotlight') {
        host.tilt += (moveX * -0.22 - host.tilt) * Math.min(1, dt * 8);
      }
    } else {
      host.prevX = host.lx;
      host.prevY = host.ly;
      const aimDamp = this.charging ? 0.12 : 1.0;
      const spd = (speedMap[host.kind] ?? 5) * heatMul * aimDamp;

      if (host.kind === 'iceSled') {
        // 汴河冰撬：真·低摩擦冰面漂移惯性！（蓄力瞄准时稳住冰撬不乱滑）
        if (this.charging) {
          host.vx *= Math.max(0, 1 - dt * 10);
        } else {
          host.vx += moveX * 30 * dt;
          host.vx *= 1 - Math.min(0.35, dt * 1.35);
          host.vx = THREE.MathUtils.clamp(host.vx, -12.8, 12.8);
        }
        host.lx = THREE.MathUtils.clamp(host.lx + host.vx * dt, host.minX, host.maxX);
      } else if (host.kind === 'sailBoat') {
        if (host.frozen) {
          host.vx = 0;
        } else {
          const hasWind =
            this.bellowsGaleTimer > 0 ||
            this.screenSystem.getSlideOnLeaf('slide-cold-window') === 'leaf-bianhe';
          host.vx = moveX * spd + (hasWind && !this.charging ? 4.2 : 0);
          host.lx = THREE.MathUtils.clamp(host.lx + host.vx * dt, host.minX, host.maxX);
        }
      } else if (host.kind === 'waterWheel' || host.kind === 'pinballGear') {
        host.aimAngle = THREE.MathUtils.clamp((host.aimAngle || 0) + moveX * 1.4 * dt, -1.1, 1.1);
      } else {
        const targetVx = moveX * spd;
        const accel = moveX === 0 ? 18 : 24;
        host.vx += (targetVx - host.vx) * Math.min(1, dt * accel);
        host.lx = THREE.MathUtils.clamp(host.lx + host.vx * dt, host.minX, host.maxX);
      }

      if (host.kind === 'pulley') {
        const atTopCharging = this.charging && host.ly >= host.maxY - 0.65;
        host.vy = atTopCharging ? 0 : moveY * 6.4;
        host.ly = THREE.MathUtils.clamp(host.ly + host.vy * dt, host.minY, host.maxY);
      } else if (host.kind === 'lantern' || host.kind === 'kiteGlider') {
        host.vy = moveY * (host.kind === 'kiteGlider' ? 8.6 : 6.2) * heatMul;
        host.ly = THREE.MathUtils.clamp(host.ly + host.vy * dt, host.minY, host.maxY);
      } else if (host.kind === 'acrobat') {
        host.vy -= 22 * dt;
        host.ly += host.vy * dt;
        if (host.ly <= host.minY) {
          host.ly = host.minY;
          host.vy = 0;
        }
      }

      if (host.kind === 'waiter' || host.kind === 'official') {
        let tiltTarget = moveX * -0.14;
        if (this.keys.has('KeyQ')) tiltTarget = 0.38;
        if (this.keys.has('KeyE')) tiltTarget = -0.38;
        if (host.kind === 'official' && !this.charging) {
          tiltTarget = moveY !== 0 ? moveY * 0.42 : moveX * -0.12;
        }
        host.tilt += (tiltTarget - host.tilt) * Math.min(1, dt * 10);
      }

      if (host.kind === 'lantern' || host.kind === 'kiteGlider') {
        const dist = Math.hypot(this.dish.x - host.lx, this.dish.y - (host.ly + 0.6));
        if (this.dish.leafId === host.leafId && dist < 1.8 && !this.keys.has('KeyS')) {
          this.dish.temp = Math.min(100, this.dish.temp + 17 * dt);
          const targetX = host.lx;
          const targetY = host.ly + (host.kind === 'lantern' ? 1.38 : 0.95);
          this.dish.vx = (targetX - this.dish.x) * 8 + host.vx;
          this.dish.vy = (targetY - this.dish.y) * 8 + host.vy + 0.3;
          this.dish.onHostId = host.id;
        }
      }
    }

    // 所有外围机关实时环境效应（聚光灯融冰、帷幕挡雪保温）
    if (this.isInTheater()) {
      const spot = this.vessels.find((v) => v.id === 'rig-spotlight');
      if (spot) {
        const dishWp = this._getDishWorldPos(new THREE.Vector3());
        if (Math.abs(dishWp.x - spot.wx) < 5.5) {
          this.dish.temp = Math.min(100, this.dish.temp + 16 * dt);
        }
        const boat = this.vessels.find((v) => v.id === 'bianhe-boat');
        if (boat?.frozen) {
          const bWp = this._getVesselWorldPos(boat, new THREE.Vector3());
          if (Math.abs(bWp.x - spot.wx) < 5.2) {
            if (this._isSnowBlockingBianhe()) {
              boat.thawProgress = Math.max(0, boat.thawProgress - dt * 1.5);
              const curtain = this.vessels.find((v) => v.id === 'rig-curtain');
              if (curtain) curtain.guidePulseTimer = 1.6;
            } else {
              boat.thawProgress += dt * 0.95;
              if (boat.thawProgress >= 1.0) this._thawSailBoat(boat);
            }
          }
        }
        const dengshi = this.leavesMap['leaf-dengshi'];
        if (dengshi && this.theaterWave >= 2) {
          for (const fl of dengshi.fishLanterns) {
            if (!fl.lit) {
              const flWp = this.screenSystem.leafToWorld('leaf-dengshi', fl.lx, fl.ly, 0, new THREE.Vector3());
              if (Math.abs(flWp.x - spot.wx) < 3.6) {
                this._igniteFishLantern(fl, 0);
              }
            }
          }
        }
      }
    }
  }

  _updateManagers(dt) {
    for (const m of this.managers) {
      // 剧场模式启动后，樊楼掌柜被戏台烟火震慑转为看戏状态，不再无情重置跨屏飞菜！
      if (this.isInTheater()) {
        if (m.mesh.userData.visionCone) m.mesh.userData.visionCone.material.opacity = 0.04;
        if (m.mesh.userData.alertSigil) m.mesh.userData.alertSigil.visible = false;
        continue;
      }

      if (m.stunTimer > 0) {
        m.stunTimer -= dt;
        m.alertTimer = 0;
        m.mesh.rotation.z = Math.sin(this.elapsed * 20) * 0.16;
        if (m.mesh.userData.alertSigil) m.mesh.userData.alertSigil.visible = false;
        if (m.mesh.userData.stunStars) {
          m.mesh.userData.stunStars.visible = true;
          m.mesh.userData.stunStars.rotation.y += dt * 5.2;
        }
        if (m.mesh.userData.visionCone) m.mesh.userData.visionCone.material.opacity = 0.05;
        continue;
      }

      if (m.mesh.userData.stunStars) m.mesh.userData.stunStars.visible = false;
      m.mesh.rotation.z = 0;
      m.x += m.dir * m.speed * dt;
      if (m.x >= m.maxX) {
        m.x = m.maxX;
        m.dir = -1;
      } else if (m.x <= m.minX) {
        m.x = m.minX;
        m.dir = 1;
      }
      m.mesh.position.x = m.x;
      m.walkPhase = (m.walkPhase || 0) + dt * 8.5;
      m.mesh.position.y = m.y + Math.abs(Math.sin(m.walkPhase)) * 0.07;
      m.mesh.rotation.y += ((m.dir > 0 ? 0.5 : -0.5) - m.mesh.rotation.y) * Math.min(1, dt * 10);
      if (m.mesh.userData.visionCone) {
        m.mesh.userData.visionCone.rotation.z = m.dir > 0 ? 0 : Math.PI;
        m.mesh.userData.visionCone.material.opacity = 0.25;
      }

      if (this.dish.leafId === 'leaf-fanlou') {
        const dx = this.dish.x - m.x;
        const inFront = dx * m.dir > -0.4 && Math.abs(dx) < 2.85;
        const sameFloor =
          m.floor === 1
            ? this.dish.y >= -0.1 && this.dish.y <= 3.35
            : this.dish.y >= 7.1 && this.dish.y <= 10.6;
        if (Math.abs(dx) < 4.5 && sameFloor) {
          const counterTool = this.vessels.find((v) => v.id === (m.floor === 1 ? 'kettle-1' : 'drum-2'));
          if (counterTool) counterTool.guidePulseTimer = 2.6;
        }
        if (inFront && sameFloor) {
          if (m.alertTimer === 0) this.cb.onAudio?.('alert');
          m.alertTimer += dt;
          if (m.mesh.userData.alertSigil) {
            m.mesh.userData.alertSigil.visible = true;
            m.mesh.userData.alertSigil.scale.setScalar(1 + Math.sin(this.elapsed * 22) * 0.2);
          }
          if (m.alertTimer >= 0.42) {
            m.alertTimer = 0;
            const counterTool = this.vessels.find((v) => v.id === (m.floor === 1 ? 'kettle-1' : 'drum-2'));
            if (counterTool) counterTool.guidePulseTimer = 2.6;
            this._respawnAtCheckpoint('被掌柜瞧见私菜，灶火退回本层！');
            return;
          }
        } else {
          m.alertTimer = Math.max(0, m.alertTimer - dt * 2);
          if (m.mesh.userData.alertSigil) m.mesh.userData.alertSigil.visible = m.alertTimer > 0.05;
        }
      }
    }
  }

  _updateDishPhysics(dt) {
    const heatMul = this._getHeatMomentumFactor();
    if (this.dish.launchGrace > 0) this.dish.launchGrace = Math.max(0, this.dish.launchGrace - dt);

    // 1) 环境改写（寒月窗 / 鱼龙暖流 / 帷幕保温 / 冰渡寒气）
    const activeSlides = this.dish.leafId !== 'outer' ? this.screenSystem.getLeafSlides(this.dish.leafId) : [];
    const hasDragonUpdraft = activeSlides.includes('slide-dragon-updraft');
    const hasColdWindow = activeSlides.includes('slide-cold-window');

    const curtain = this.vessels.find((v) => v.id === 'rig-curtain');
    const dishWp = this._getDishWorldPos(new THREE.Vector3());
    const underCurtain = this.isInTheater() && curtain && Math.abs(dishWp.x - curtain.wx) < 11.8;

    const shieldedByLantern = this.dish.onHostId === 'lantern-3' || this.dish.onHostId === 'dengshi-kite';
    const fanlouWindZone =
      this.state === 'playing' &&
      hasColdWindow &&
      this.dish.leafId === 'leaf-fanlou' &&
      this.dish.y >= 14.35 &&
      this.dish.x > 1.6 &&
      !shieldedByLantern;
    let coolRate = 1.45;
    if (this.dish.leafId === 'leaf-fanlou' && this.dish.floor === 3) {
      coolRate = fanlouWindZone ? 4.2 : this.coldGustActive && !shieldedByLantern ? 3.8 : 2.0;
    } else if (this.dish.leafId === 'leaf-bianhe' && !this.leavesMap['leaf-bianhe']?.revived) {
      coolRate = 2.4;
    }
    if (underCurtain) coolRate *= 0.45;
    if (hasDragonUpdraft) coolRate = -10.0; // 鱼龙暖流反而升温！

    this.dish.temp = THREE.MathUtils.clamp(this.dish.temp - coolRate * dt, 0, 100);
    if (this.isInTheater() && this.dish.temp < 10) {
      this._respawnInTheater('热菜凉透，重返灶台回温！');
      return;
    }

    if (fanlouWindZone && !this.dish.onHostId) {
      this.dish.vx -= 15.5 * dt;
    } else if (this.coldGustActive && !shieldedByLantern && !this.dish.onHostId) {
      this.dish.vx -= 3.2 * dt;
    }
    if (hasColdWindow && this.dish.leafId !== 'leaf-fanlou' && !this.dish.onHostId) {
      this.dish.vx += 7.5 * dt; // 寒月窗移到别折变成定向东风推力！
    }
    if (this.bellowsGaleTimer > 0 && !this.dish.onHostId) {
      this.dish.vx += 5.5 * dt;
    }

    let gravity = this.dish.temp < 45 ? 19.5 : 15.2;
    if (hasDragonUpdraft) gravity *= 0.55;
    this.dish.vy -= gravity * dt;

    // 鱼龙灯市已点亮花灯提供的热气流浮力
    if (this.dish.leafId === 'leaf-dengshi') {
      const dengshi = this.leavesMap['leaf-dengshi'];
      for (const fl of dengshi.fishLanterns) {
        if (fl.lit && Math.abs(this.dish.x - fl.lx) < 2.2 && this.dish.y > fl.ly - 1.5 && this.dish.y < fl.ly + 4.5) {
          this.dish.vy += 17.5 * dt;
          this.dish.temp = Math.min(100, this.dish.temp + 8 * dt);
        }
        if (!fl.lit && Math.hypot(this.dish.x - fl.lx, this.dish.y - fl.ly) < 1.85 && this.dish.temp >= 38) {
          this._igniteFishLantern(fl, 0);
        }
      }
    }

    // 跟随当前托举宿主平动
    const prevHost = this.dish.onHostId ? this.vessels.find((v) => v.id === this.dish.onHostId) : null;
    if (prevHost && prevHost.kind !== 'cuju') {
      if (prevHost.isOuterRig) {
        this.dish.x += prevHost.wx - prevHost.prevX;
        this.dish.y += prevHost.wy - prevHost.prevY;
      } else {
        this.dish.x += prevHost.lx - prevHost.prevX;
        this.dish.y += prevHost.ly - prevHost.prevY;
      }
    }

    this.dish.x += this.dish.vx * dt;
    this.dish.y += this.dish.vy * dt;
    this.dish.vx *= 1 - Math.min(0.42, dt * 0.55);

    // 2) 跨屏边界传输 vs 墙壁反弹
    if (this.dish.leafId === 'outer') {
      // 在大剧场高空滑行时，若落回 y <= 21.6 自动落入最接近的已解锁屏风
      if (this.dish.y <= 21.6 && this.dish.onHostId !== 'rig-pulley') {
        const targetLeaf = this.screenSystem.findClosestUnlockedLeaf(this.dish.x, this.theaterWave);
        const localPos = this.screenSystem.worldToLeaf(targetLeaf, this.dish.x, this.dish.y, 0);
        this.dish.leafId = targetLeaf;
        this.dish.x = THREE.MathUtils.clamp(localPos.x, -11.2, 11.2);
        this.dish.y = localPos.y;
      }
    } else {
      // 剧场高空飞出顶框 -> 自动转由大滑轮或剧场高空接管
      if (this.isInTheater() && this.dish.y > 22.0) {
        const wp = this._getDishWorldPos(new THREE.Vector3());
        this.dish.leafId = 'outer';
        this.dish.x = wp.x;
        this.dish.y = wp.y;
      } else if (this.dish.x > 11.65 || this.dish.x < -11.65) {
        const dir = this.dish.x > 11.65 ? 1 : -1;
        const slot = this.screenSystem.getSlotIndex(this.dish.leafId);
        const nextSlot = slot + dir;
        const hingeIdx = dir > 0 ? slot : slot - 1;
        const isFolded = hingeIdx >= 0 && hingeIdx < 3 ? this.screenSystem.hinges[hingeIdx] : false;
        const nextLeafId = this.screenSystem.isSlotUnlocked(nextSlot, this.theaterWave)
          ? this.screenSystem.slots[nextSlot]
          : null;
        const wave2LockedTarget =
          this.theaterWave === 2 &&
          !this.wave2DrumAwakened &&
          (nextLeafId === 'leaf-jiguan' || nextLeafId === 'leaf-dengshi');

        if (this.isInTheater() && nextLeafId && isFolded && !wave2LockedTarget) {
          this.dish.leafId = nextLeafId;
          this.dish.x = dir > 0 ? -11.2 : 11.2;
          this.dish.vx *= 1.25;
          this.dish.vy = Math.max(this.dish.vy + 1.8, 4.8);
          const seamWp = this.screenSystem.leafToWorld(nextLeafId, this.dish.x, this.dish.y, 0.4, new THREE.Vector3());
          this._onBorderBreak(seamWp, nextLeafId);
        } else {
          this.dish.x = dir > 0 ? 11.5 : -11.5;
          this.dish.vx = -Math.abs(this.dish.vx) * 0.55 * dir;
          if (this.isInTheater() && nextLeafId) {
            if (wave2LockedTarget) {
              const wardrum = this.vessels.find((v) => v.id === 'rig-wardrum');
              if (wardrum) wardrum.guidePulseTimer = 2.6;
            } else if (!isFolded) {
              this.screenSystem.pulseHinge(hingeIdx);
              const seamWp = this.screenSystem.leafToWorld(this.dish.leafId, this.dish.x, this.dish.y, 0.4, new THREE.Vector3());
              this._spawnParticles(seamWp.x, seamWp.y, 8, SONG_PALETTE.gold, false, seamWp.z + 0.3);
            }
          }
        }
      }
    }

    // 高空大滑轮接菜判定
    if (this.theaterWave >= 2 && this.pulleyDropCooldown <= 0) {
      const outerPulley = this.vessels.find((v) => v.id === 'rig-pulley');
      if (outerPulley) {
        const dWp = this._getDishWorldPos(new THREE.Vector3());
        if (
          Math.abs(dWp.x - outerPulley.wx) < 2.2 &&
          Math.abs(dWp.y - (outerPulley.wy - 3.0)) < 2.0 &&
          this.dish.vy <= 3.0 &&
          !this.keys.has('KeyS')
        ) {
          this.dish.leafId = 'outer';
          this.dish.x = outerPulley.wx;
          this.dish.y = outerPulley.wy - 2.9;
          this.dish.vx = outerPulley.vx;
          this.dish.vy = 0;
          this.dish.onHostId = outerPulley.id;
          this.cb.onAudio?.('mortiseLock');
          this._emitCommentary('pulleyCatch', '高空吊钩稳稳捞住！横跨舞台飞渡！');
          return;
        }
      }
    }

    // 3) 器物承托、弹珠齿轮与拉洋片浮台碰撞
    const prevOnHostId = this.dish.onHostId;
    this.dish.onHostId = null;

    if (this.dish.leafId !== 'outer') {
      // 拉洋片临时实体（明月浮台 / 青绿松跳板）
      if (activeSlides.includes('slide-warm-moon')) {
        if (Math.abs(this.dish.x) <= 2.1 && this.dish.y >= 8.7 && this.dish.y <= 9.6 && this.dish.vy <= 1.5) {
          this.dish.y = 9.3;
          this.dish.vy = 0;
          this.dish.temp = Math.min(100, this.dish.temp + 18 * dt);
        }
      }
      if (activeSlides.includes('slide-pine-screen')) {
        if (Math.abs(this.dish.x + 1.2) <= 2.4 && this.dish.y >= 8.0 && this.dish.y <= 9.0 && this.dish.vy <= 1.2) {
          this.dish.y = 8.9;
          this.dish.vy = 13.8 * heatMul;
          this.hitstopTimer = 0.032;
          this.cb.onAudio?.('toss');
          const wp = this._getDishWorldPos(new THREE.Vector3());
          this._spawnParticles(wp.x, wp.y, 12, 0x6ac7a6, false, wp.z);
        }
      }

      // 屏内器物碰撞与温气地面捞碗
      for (const v of this.vessels) {
        if (v.isOuterRig || v.leafId !== this.dish.leafId) continue;

        if (v.kind === 'pinballGear') {
          if (Math.hypot(this.dish.x - v.lx, this.dish.y - v.ly) < 1.95) {
            const dx = this.dish.x - v.lx;
            const dy = this.dish.y - v.ly;
            const len = Math.hypot(dx, dy) || 1;
            this.dish.vx = (dx / len) * 10.5 + (v.lx < 0 ? 3.5 : -3.5);
            this.dish.vy = Math.max(9.2, (dy / len) * 11.5);
            this.dish.temp = Math.min(100, this.dish.temp + 12);
            v.actionPulse = 1.2;
            this.hitstopTimer = 0.035;
            this.cameraShake = 0.16;
            this.cb.onAudio?.('gearPinball');
            const jiguan = this.leavesMap['leaf-jiguan'];
            if (jiguan && !jiguan.gearActivated) {
              jiguan.gearActivated = true;
              if (jiguan.gearThreadMat) {
                jiguan.gearThreadMat.color.setHex(0xffdf7a);
                jiguan.gearThreadMat.emissive.setHex(0xff9b29);
              }
              if (jiguan.gearSealMat) {
                jiguan.gearSealMat.color.setHex(0xffe082);
                jiguan.gearSealMat.emissive.setHex(0xff9b29);
                jiguan.gearSealMat.emissiveIntensity = 1.2;
              }
              this._checkJiguanCoreUnlock(jiguan);
            }
            const wp = this._getVesselWorldPos(v, new THREE.Vector3());
            this._spawnParticles(wp.x, wp.y, 14, SONG_PALETTE.gold, false, wp.z + 0.3);
            this._emitCommentary('gearPinball', '水运铜轮弹射！菜温越弹越烫！');
          }
          continue;
        }

        const surfaceY = v.ly + v.height;
        const halfW = v.width * 0.56;
        // 落点磁吸：盘沿多给 14% 的宽容度，差一点也接得住，
        // 接住后再把菜拉回盘心，避免"贴着边站着"的尴尬手感。
        const onTopHit =
          Math.abs(this.dish.x - v.lx) <= halfW * 1.14 &&
          this.dish.y >= surfaceY - 0.5 &&
          this.dish.y <= surfaceY + 0.55 &&
          this.dish.vy <= 1.6;
        const scoopRange = v.width * 0.68 + (v.id === this.currentHostId ? 0.95 : 0.35);
        const canScoopFromFloor =
          this.dish.launchGrace <= 0 &&
          !this.dish.onHostId &&
          this.dish.vy <= 2.2 &&
          !this.keys.has('KeyS') &&
          Math.abs(this.dish.x - v.lx) <= scoopRange &&
          this.dish.y >= v.ly - 0.25 &&
          this.dish.y <= surfaceY + 0.6;

        if (
          this.dish.launchGrace <= 0 &&
          (v.kind === 'cuju' || v.kind === 'springStage') &&
          Math.abs(this.dish.x - v.lx) <= v.width * 0.68 + 0.5 &&
          Math.abs(this.dish.y - v.ly) <= 1.15 &&
          this.dish.vy <= 2.2
        ) {
          this.dish.vy = (v.kind === 'springStage' ? 13.2 : 10.2) * heatMul;
          this.dish.vx += (this.dish.x - v.lx) * 3.5;
          this.dish.launchGrace = 0.28;
          v.actionPulse = 1.0;
          this.hitstopTimer = 0.032;
          this.cb.onAudio?.('kick');
          continue;
        }

        if (onTopHit || canScoopFromFloor) {
          if (v.kind === 'cuju' || v.kind === 'springStage') {
            this.dish.vy = (v.kind === 'springStage' ? 13.2 : 10.2) * heatMul;
            this.dish.vx += (this.dish.x - v.lx) * 3.5;
            this.dish.launchGrace = 0.28;
            v.actionPulse = 1.0;
            this.hitstopTimer = 0.032;
            this.cb.onAudio?.('kick');
          } else if (v.kind === 'lantern' || v.kind === 'kiteGlider') {
            this.dish.y = surfaceY + 0.16;
            if (canScoopFromFloor && !onTopHit) {
              this.dish.x = THREE.MathUtils.lerp(this.dish.x, v.lx, 0.45);
            }
            this.dish.vy = Math.max(this.dish.vy, 1.4);
            this.dish.temp = Math.min(100, this.dish.temp + 17 * dt);
            this.dish.onHostId = v.id;
          } else {
            if (v.kind === 'sailBoat' && v.frozen && this.dish.temp >= 45 && !this._isSnowBlockingBianhe()) {
              this._thawSailBoat(v);
            }
            if (v.kind === 'waterWheel') {
              this._unlockBianheBridge();
            }
            if (this.dish.vy < -10.8 && v.kind !== 'acrobat' && this.state === 'playing') {
              this.dish.integrity = Math.max(30, this.dish.integrity - 6);
              // 砸盘要有反馈：镜头一震，玩家才知道"这一下摔重了"
              this.cameraShake = Math.max(this.cameraShake, 0.2);
              this.hitstopTimer = Math.max(this.hitstopTimer, 0.03);
            } else if (this.dish.vy < -6 && v.kind === 'acrobat') {
              this.hitstopTimer = 0.035;
            }
            this.dish.y = surfaceY + 0.18;
            if (canScoopFromFloor && !onTopHit) {
              this.dish.x = THREE.MathUtils.lerp(this.dish.x, v.lx, 0.45);
              this.dish.vx = 0;
            } else {
              // 落在盘沿附近的，往盘心轻拉一把（最多 0.45），手感更"吸"
              const offCenter = this.dish.x - v.lx;
              const pullZone = halfW * 0.7;
              if (Math.abs(offCenter) > pullZone) {
                const sign = offCenter > 0 ? 1 : -1;
                this.dish.x = v.lx + sign * Math.max(pullZone, Math.abs(offCenter) - 0.45);
              }
              const tiltSlide = Math.abs(v.tilt) > 0.2 ? -v.tilt * 7.2 : 0;
              this.dish.vx = tiltSlide;
            }
            this.dish.vy = 0;
            this.dish.onHostId = v.id;
            if (prevOnHostId !== v.id) {
              this.lastCatchTime = this.elapsed;
              this.dishSquash = 0.68;
              v.actionPulse = Math.max(v.actionPulse, 0.6);
              if (this.landPuffCooldown <= 0) {
                this.landPuffCooldown = 0.12;
                const cw = this._getDishWorldPos(this._v5);
                this._spawnParticles(cw.x, cw.y - 0.1, 5, 0xfff6e5, false, cw.z + 0.3);
                this.cb.onAudio?.('catch');
              }
              if (this.bufferedLaunchTimer > 0 && v.id === this.currentHostId) {
                this.bufferedLaunchTimer = 0;
                this._releaseChargedLaunch();
                return;
              }
            }
            if (v.kind === 'steamer' || (v.kind === 'sailBoat' && !v.frozen)) {
              this.dish.temp = Math.min(100, this.dish.temp + 12 * dt);
            }
          }
        }
      }
    }

    // 4) 地板承托（樊楼三层实体阻隔/斜坡导流 vs 其余三折底面）
    if (this.dish.leafId === 'leaf-fanlou') {
      // Act 0 专属实体阻隔（确保不可跳过锅灶/掌柜/分隔栏/月洞门）
      if (this.state === 'playing') {
        // 1F 灶房垂檐隔烟门楣 (x∈[0.15, 4.45], y∈[3.3, 7.05])
        if (this.dish.x > 0.15 && this.dish.x < 4.45 && this.dish.y > 3.3 && this.dish.y < 7.05) {
          const dL = Math.abs(this.dish.x - 0.15);
          const dR = Math.abs(this.dish.x - 4.45);
          const dB = Math.abs(this.dish.y - 3.3);
          if (dB <= dL && dB <= dR) {
            this.dish.y = 3.28;
            this.dish.vy = -Math.abs(this.dish.vy) * 0.4;
          } else if (dL < dR) {
            this.dish.x = 0.12;
            this.dish.vx = -Math.abs(this.dish.vx) * 0.45;
          } else {
            this.dish.x = 4.48;
            this.dish.vx = Math.abs(this.dish.vx) * 0.45;
          }
        }
        // 2F 低矮花格屏矮栏 (x∈[0.48, 0.92], y∈[7.2, 8.95])
        if (this.dish.x > 0.48 && this.dish.x < 0.92 && this.dish.y >= 7.2 && this.dish.y < 8.95) {
          if (this.dish.y > 8.65) {
            this.dish.y = 8.98;
            this.dish.vx += this.dish.x < 0.7 ? -2.8 : 2.8;
          } else if (this.dish.x < 0.7) {
            this.dish.x = 0.45;
            this.dish.vx = -Math.abs(this.dish.vx) * 0.45;
          } else {
            this.dish.x = 0.95;
            this.dish.vx = Math.abs(this.dish.vx) * 0.45;
          }
        }
        // 2F 天幔彩幡 (x∈[-4.65, -0.35], y∈[10.55, 14.35])
        if (this.dish.x > -4.65 && this.dish.x < -0.35 && this.dish.y > 10.55 && this.dish.y < 14.35) {
          const dL = Math.abs(this.dish.x - (-4.65));
          const dR = Math.abs(this.dish.x - (-0.35));
          const dB = Math.abs(this.dish.y - 10.55);
          if (dB <= dL && dB <= dR) {
            this.dish.y = 10.52;
            this.dish.vy = -Math.abs(this.dish.vy) * 0.4;
          } else if (dL < dR) {
            this.dish.x = -4.68;
            this.dish.vx = -Math.abs(this.dish.vx) * 0.45;
          } else {
            this.dish.x = -0.32;
            this.dish.vx = Math.abs(this.dish.vx) * 0.45;
          }
        }
        // 3F 月洞门隔扇 (x∈[1.95, 2.45]，仅留 y∈[16.65, 19.35] 门洞供走马灯穿过)
        if (
          this.dish.x > 1.95 &&
          this.dish.x < 2.45 &&
          ((this.dish.y >= 14.35 && this.dish.y < 16.65) || (this.dish.y > 19.35 && this.dish.y <= 21.6))
        ) {
          if (this.dish.x < 2.2) {
            this.dish.x = 1.92;
            this.dish.vx = -Math.abs(this.dish.vx) * 0.45;
          } else {
            this.dish.x = 2.48;
            this.dish.vx = Math.abs(this.dish.vx) * 0.45;
          }
        }
      }

      // 3F 左侧飞檐导滑坡板：彻底消除 -11.5..-8.35 孤立死角
      if (this.dish.x < -8.35 && this.dish.y >= 14.1 && this.dish.y <= 16.8) {
        const slopeY = 14.45 + (-8.35 - this.dish.x) * 0.55;
        if (this.dish.y < slopeY + 0.25) {
          this.dish.y = slopeY + 0.25;
          this.dish.vx = Math.max(this.dish.vx, 5.2);
          this.dish.vy = Math.max(this.dish.vy, -1.0);
        }
      }

      const floorSurfaces = [
        { y: FLOOR_LAYOUT.floor1Y, hatch: null, open: 1 },
        { y: FLOOR_LAYOUT.floor2Y, hatch: FLOOR_LAYOUT.hatch12, open: this.hatch12Open, which: 12 },
        { y: FLOOR_LAYOUT.floor3Y, hatch: FLOOR_LAYOUT.hatch23, open: this.hatch23Open, which: 23 },
      ];
      for (const fs of floorSurfaces) {
        const inHatchRect = fs.hatch && this.dish.x > fs.hatch.xMin && this.dish.x < fs.hatch.xMax;
        const hatchPassable = inHatchRect && fs.open > 0.65;
        if (!hatchPassable && this.dish.y > fs.y - 0.35 && this.dish.y < fs.y + 0.48 && this.dish.vy < 0) {
          const impact = -this.dish.vy;
          this.dish.y = fs.y + 0.25;
          if (impact > 3.0) this._onDishImpact(impact);
          this.dish.vy = impact > 12.5 ? impact * 0.3 : impact * 0.22;
          this.dish.vx *= 0.7;
        }
        // 自下而上撞到未打开的闸门底面 -> 弹回并点亮联动金绳
        if (inHatchRect && !hatchPassable && this.dish.vy > 0 && Math.abs(this.dish.y - (fs.y - 0.32)) < 0.45) {
          this.dish.y = fs.y - 0.78;
          this.dish.vy = -Math.abs(this.dish.vy) * 0.45;
          if (fs.which === 12) {
            this.hatch12Pulse = 1.0;
            const p1 = this.vessels.find((v) => v.id === 'pulley-1');
            if (p1) p1.guidePulseTimer = 2.4;
          } else if (fs.which === 23) {
            this.hatch23Pulse = 1.0;
            const p2 = this.vessels.find((v) => v.id === 'pulley-2');
            if (p2) p2.guidePulseTimer = 2.4;
          }
        }
      }

      if (this.dish.y > FLOOR_LAYOUT.roofY - 0.6 && !this.isInTheater()) {
        this.dish.y = FLOOR_LAYOUT.roofY - 0.6;
        this.dish.vy = -1.5;
      }

      const newFloor =
        this.dish.y >= FLOOR_LAYOUT.floor3Y - 0.3 ? 3 : this.dish.y >= FLOOR_LAYOUT.floor2Y - 0.3 ? 2 : 1;
      if (newFloor > this.dish.floor) {
        this.dish.floor = newFloor;
        this.dish.checkpointIdx = Math.max(this.dish.checkpointIdx, newFloor - 1);
        if (this.state === 'playing') {
          this.cb.onAudio?.('checkpoint');
          this._spawnParticles(this.dish.x, this.dish.y, 16, SONG_PALETTE.gold, true);
          const cp = FLOOR_LAYOUT.checkpoints[this.dish.checkpointIdx];
          this._emitCommentary('floorUp', `直上${newFloor}楼【${cp.label}】！`);
        }
      }

      // Act 0 终点：送达 3F 寒窗老秀才 -> 不切结算卡，直接触发震撼大拉远！
      if (this.state === 'playing') {
        const distGoal = Math.hypot(this.dish.x - FLOOR_LAYOUT.goal.x, this.dish.y - FLOOR_LAYOUT.goal.y);
        if (distGoal < FLOOR_LAYOUT.goal.radius) {
          this._startPullbackReveal();
        }
      }
    } else if (this.dish.leafId !== 'outer') {
      // 其余三折屏风底板
      const minFloorY = this.dish.leafId === 'leaf-bianhe' ? 1.05 : 0.25;
      if (this.dish.y < minFloorY && this.dish.vy < 0) {
        const impact = -this.dish.vy;
        this.dish.y = minFloorY;
        if (impact > 3.0) this._onDishImpact(impact);
        this.dish.vy = impact * 0.28;
        this.dish.vx *= 0.78;
      }

      // 判定救活条件（严格前置因果门控）
      const leaf = this.leavesMap[this.dish.leafId];
      if (leaf && !leaf.revived && leaf.goalLocal) {
        const distGoal = Math.hypot(this.dish.x - leaf.goalLocal.lx, this.dish.y - leaf.goalLocal.ly);
        if (distGoal < leaf.goalLocal.radius && this.dish.temp >= 35) {
          if (this.dish.leafId === 'leaf-bianhe') {
            if (leaf.bridgeUnlocked) {
              this._reviveLeaf('leaf-bianhe');
            } else {
              // 冰穹尚未解除，弹向水转翻车并提示水轮光脉冲
              this.dish.vx = -5.4;
              this.dish.vy = 4.5;
              const wheel = this.vessels.find((v) => v.id === 'bianhe-wheel');
              if (wheel) wheel.guidePulseTimer = 2.6;
            }
          } else if (this.dish.leafId === 'leaf-jiguan') {
            if (this.wave2DrumAwakened && leaf.gearActivated && leaf.chimeActivated) {
              this._reviveLeaf('leaf-jiguan');
            } else {
              this.dish.vx = this.dish.x < 0 ? -4.2 : 4.2;
              this.dish.vy = 3.2;
              if (!this.wave2DrumAwakened) {
                const wd = this.vessels.find((v) => v.id === 'rig-wardrum');
                if (wd) wd.guidePulseTimer = 2.6;
              } else if (!leaf.chimeActivated) {
                const ch = this.vessels.find((v) => v.id === 'jiguan-chimes');
                if (ch) ch.guidePulseTimer = 2.6;
              } else if (!leaf.gearActivated) {
                const g1 = this.vessels.find((v) => v.id === 'jiguan-gear-1');
                if (g1) g1.guidePulseTimer = 2.6;
              }
            }
          } else if (this.dish.leafId === 'leaf-dengshi') {
            if (this.wave2DrumAwakened && leaf.litCount >= 8) {
              this._reviveLeaf('leaf-dengshi');
            } else if (!this.wave2DrumAwakened) {
              const wd = this.vessels.find((v) => v.id === 'rig-wardrum');
              if (wd) wd.guidePulseTimer = 2.6;
            } else {
              const bellows = this.vessels.find((v) => v.id === 'rig-bellows');
              if (bellows) bellows.guidePulseTimer = 2.6;
            }
          }
        }
      }
    }

    // 全屏防死角斜角内推 + 静止兜底温气托举（永不卡墙角）
    if (this.dish.leafId !== 'outer') {
      if (!this.dish.onHostId && Math.abs(this.dish.vy) < 2.0 && Math.abs(this.dish.x) > 10.25) {
        const dirWall = this.dish.x > 0 ? 1 : -1;
        const slot = this.screenSystem.getSlotIndex(this.dish.leafId);
        const hingeIdx = dirWall > 0 ? slot : slot - 1;
        const borderOpen =
          this.isInTheater() &&
          this.screenSystem.isSlotUnlocked(slot + dirWall, this.theaterWave) &&
          hingeIdx >= 0 &&
          hingeIdx < 3 &&
          this.screenSystem.hinges[hingeIdx];
        if (!borderOpen) {
          this.dish.vx += -dirWall * 5.8 * dt;
        }
      }
      if (!this.dish.onHostId && Math.hypot(this.dish.vx, this.dish.vy) < 0.35) {
        this.dish.stuckTimer += dt;
        if (this.dish.stuckTimer > 3.8) {
          this.dish.stuckTimer = 0;
          const cur = this.getCurrentHost();
          const targetX = cur && !cur.isOuterRig && cur.leafId === this.dish.leafId ? cur.lx : 0;
          this.dish.vy = 7.2;
          this.dish.vx = THREE.MathUtils.clamp(targetX - this.dish.x, -4.5, 4.5);
          const wp = this._getDishWorldPos(new THREE.Vector3());
          this._spawnParticles(wp.x, wp.y, 10, SONG_PALETTE.gold, true, wp.z + 0.3);
        }
      } else {
        this.dish.stuckTimer = 0;
      }
    }
  }

  _onBorderBreak(worldPos, nextLeafId) {
    this.hitstopTimer = 0.032;
    this.cameraShake = 0.18;
    this.borderFlash = 0.85;
    this.borderCombo += 1;
    this.borderComboTimer = 4.2;
    this.maxCombo = Math.max(this.maxCombo, this.borderCombo);
    this.dish.temp = Math.min(100, this.dish.temp + 10);
    this.cb.onAudio?.('borderBreak', this.borderCombo);
    this.cb.onComboChange?.(this.borderCombo);
    this._spawnParticles(worldPos.x, worldPos.y, 18, SONG_PALETTE.gold, false, worldPos.z + 0.3);
    this._emitCommentary('borderBreak', `破框飞渡进【${this.leavesMap[nextLeafId].title}】！`);
  }

  _updateTargeting() {
    const cur = this.getCurrentHost();
    const curWp = this._getVesselWorldPos(cur, this._v1);
    const maxRange = this.isInTheater() ? 78.0 : 15.5;
    let bestId = null;
    let bestScore = Infinity;

    if (this.mouseActive && this.cameraRef) {
      // 将每个候选器物的真实 3D 世界坐标投影到屏幕 NDC 空间进行像素级精准鼠标锁定（彻底无视折叠深度视差！）
      const proj = this._v2;
      for (const v of this.vessels) {
        if (v.id === cur.id || !this._isVesselUnlocked(v)) continue;
        const vp = this._getVesselWorldPos(v, this._v3);
        if (vp.distanceTo(curWp) > maxRange) continue;
        proj.set(vp.x, vp.y + (v.isOuterRig ? 0 : v.height * 0.5), vp.z).project(this.cameraRef);
        const ndcDist = Math.hypot(proj.x - this.mouseNdc.x, proj.y - this.mouseNdc.y);
        if (ndcDist < 0.16 && ndcDist < bestScore) {
          bestScore = ndcDist;
          bestId = v.id;
        }
      }
    }

    if (!bestId && this.spaceDown) {
      let dirX = 0;
      let dirY = 0;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dirX -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dirX += 1;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dirY += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dirY -= 1;

      if (dirX !== 0 || dirY !== 0) {
        const len = Math.hypot(dirX, dirY);
        const nx = dirX / len;
        const ny = dirY / len;
        let maxDot = 0.15;
        for (const v of this.vessels) {
          if (v.id === cur.id || !this._isVesselUnlocked(v)) continue;
          const vp = this._getVesselWorldPos(v, this._v3);
          const dx = vp.x - curWp.x;
          const dy = vp.y - curWp.y;
          const d = Math.hypot(dx, dy);
          if (d > maxRange || d < 0.1) continue;
          const dot = (dx / d) * nx + (dy / d) * ny;
          if (dot > maxDot) {
            maxDot = dot;
            bestId = v.id;
          }
        }
      }
    }

    if (!bestId && this.bulletTime && !this.hoveredHandleLeafId && this.hoveredHingeIdx < 0 && !this.hoveredSlideId) {
      const dishWp = this._getDishWorldPos(this._v2);
      let bestHeuristic = Infinity;
      for (const v of this.vessels) {
        if (v.id === cur.id || !this._isVesselUnlocked(v)) continue;
        const vp = this._getVesselWorldPos(v, this._v3);
        const dHost = vp.distanceTo(curWp);
        if (dHost > maxRange) continue;
        const dDish = vp.distanceTo(dishWp);
        const score = dDish * 0.65 + dHost * 0.35 - (v.floor >= this.dish.floor ? 1.5 : 0);
        if (score < bestHeuristic) {
          bestHeuristic = score;
          bestId = v.id;
        }
      }
    }

    this.hoveredTargetId = bestId;
  }

  _updateParticles(dt) {
    for (const p of this.particlePool) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt;
      const ratio = 1 - p.life / p.maxLife;
      const s = p.baseScale * (0.65 + ratio * 1.15);
      p.sprite.scale.set(s, s, 1);
      p.sprite.material.opacity = (1 - ratio) * 0.72;
    }

    if (this.isInteractivePlay() && Math.random() < (this.dish.temp / 100) * 0.42) {
      const wp = this._getDishWorldPos(this._v1);
      this._spawnParticles(wp.x, wp.y + 0.5, 1, 0xfff6e5, true, wp.z + 0.25);
    }
  }

  _computeActiveTheaterStep() {
    if (!this.isInTheater()) return null;

    if (this.theaterWave === 2) {
      const dishLeaf = this.dish.leafId;
      const hostLeaf = this.getCurrentHost()?.leafId;
      const focusCandidate =
        dishLeaf === 'leaf-jiguan' || dishLeaf === 'leaf-dengshi'
          ? dishLeaf
          : hostLeaf === 'leaf-jiguan' || hostLeaf === 'leaf-dengshi'
          ? hostLeaf
          : this.activeTheaterFocus;
      if (focusCandidate === 'leaf-jiguan' && !this.leavesMap['leaf-jiguan']?.revived) {
        this.activeTheaterFocus = 'leaf-jiguan';
      } else if (focusCandidate === 'leaf-dengshi' && !this.leavesMap['leaf-dengshi']?.revived) {
        this.activeTheaterFocus = 'leaf-dengshi';
      } else if (!this.leavesMap['leaf-jiguan']?.revived) {
        this.activeTheaterFocus = 'leaf-jiguan';
      } else if (!this.leavesMap['leaf-dengshi']?.revived) {
        this.activeTheaterFocus = 'leaf-dengshi';
      }
    } else {
      this.activeTheaterFocus = 'leaf-bianhe';
    }

    const theaterId = this.activeTheaterFocus;
    const targetWorldPos = this._v4;
    let dragTargetWorldX = null;

    if (theaterId === 'leaf-bianhe') {
      const bianhe = this.leavesMap['leaf-bianhe'];
      const boat = this.vessels.find((v) => v.id === 'bianhe-boat');
      const sFanlou = this.screenSystem.getSlotIndex('leaf-fanlou');
      const sBianhe = this.screenSystem.getSlotIndex('leaf-bianhe');
      const adjacentHinge = Math.abs(sFanlou - sBianhe) === 1 ? Math.min(sFanlou, sBianhe) : 0;
      const hingeFolded =
        Boolean(this.screenSystem.hinges[adjacentHinge]) ||
        this.dish.leafId === 'leaf-bianhe' ||
        Boolean(bianhe?.revived);
      const boatThawed = Boolean(boat && !boat.frozen);
      const leafRevived = Boolean(bianhe?.revived);
      const steps = [hingeFolded, boatThawed, leafRevived];
      let activeStepIdx = steps.findIndex((done) => !done);
      if (activeStepIdx < 0) activeStepIdx = 2;

      if (activeStepIdx === 0) {
        this.screenSystem.hingeMedallions[adjacentHinge].group.getWorldPosition(targetWorldPos);
      } else if (activeStepIdx === 1) {
        if (this._isSnowBlockingBianhe()) {
          const curtain = this.vessels.find((v) => v.id === 'rig-curtain');
          this._getVesselWorldPos(curtain, targetWorldPos);
          dragTargetWorldX = this.screenSystem.assemblyOffsetX + (1 - 1.5) * this.screenSystem.span;
        } else {
          const spot = this.vessels.find((v) => v.id === 'rig-spotlight');
          this._getVesselWorldPos(spot, targetWorldPos);
          const boatWp = this._getVesselWorldPos(boat, this._v3);
          dragTargetWorldX = boatWp.x;
        }
      } else {
        if (!bianhe?.bridgeUnlocked) {
          const wheel = this.vessels.find((v) => v.id === 'bianhe-wheel');
          this._getVesselWorldPos(wheel, targetWorldPos);
        } else {
          this.screenSystem.leafToWorld('leaf-bianhe', 7.6, 10.25, 0.5, targetWorldPos);
        }
      }
      return { theaterId, steps, activeStepIdx, targetWorldPos, dragTargetWorldX };
    }

    if (theaterId === 'leaf-jiguan') {
      const jiguan = this.leavesMap['leaf-jiguan'];
      const step0 = this.wave2DrumAwakened;
      const step1 = Boolean(jiguan?.gearActivated && jiguan?.chimeActivated);
      const step2 = Boolean(jiguan?.revived);
      const steps = [step0, step1, step2];
      let activeStepIdx = steps.findIndex((done) => !done);
      if (activeStepIdx < 0) activeStepIdx = 2;

      if (activeStepIdx === 0) {
        const wd = this.vessels.find((v) => v.id === 'rig-wardrum');
        this._getVesselWorldPos(wd, targetWorldPos);
        targetWorldPos.y += 2.2;
      } else if (activeStepIdx === 1) {
        if (this.dish.leafId !== 'leaf-jiguan') {
          const slot = this.screenSystem.getSlotIndex('leaf-jiguan');
          const hIdx = Math.max(0, Math.min(2, slot > 0 ? slot - 1 : 0));
          if (!this.screenSystem.hinges[hIdx]) {
            this.screenSystem.hingeMedallions[hIdx].group.getWorldPosition(targetWorldPos);
          } else {
            const pul = this.vessels.find((v) => v.id === 'rig-pulley');
            this._getVesselWorldPos(pul, targetWorldPos);
          }
        } else if (!jiguan.gearActivated) {
          const g1 = this.vessels.find((v) => v.id === 'jiguan-gear-1');
          this._getVesselWorldPos(g1, targetWorldPos);
        } else {
          const ch = this.vessels.find((v) => v.id === 'jiguan-chimes');
          this._getVesselWorldPos(ch, targetWorldPos);
        }
      } else {
        this.screenSystem.leafToWorld('leaf-jiguan', 0, 17.2, 0.5, targetWorldPos);
      }
      return { theaterId, steps, activeStepIdx, targetWorldPos, dragTargetWorldX };
    }

    // leaf-dengshi
    const dengshi = this.leavesMap['leaf-dengshi'];
    const hasWind =
      this.bellowsGaleTimer > 0 ||
      this.screenSystem.getSlideOnLeaf('slide-cold-window') === 'leaf-dengshi';
    const step0 = this.wave2DrumAwakened && (hasWind || (dengshi?.litCount ?? 0) >= 8);
    const step1 = (dengshi?.litCount ?? 0) >= 8;
    const step2 = Boolean(dengshi?.revived);
    const steps = [step0, step1, step2];
    let activeStepIdx = steps.findIndex((done) => !done);
    if (activeStepIdx < 0) activeStepIdx = 2;

    if (activeStepIdx === 0) {
      if (!this.wave2DrumAwakened) {
        const wd = this.vessels.find((v) => v.id === 'rig-wardrum');
        this._getVesselWorldPos(wd, targetWorldPos);
        targetWorldPos.y += 2.2;
      } else {
        const bel = this.vessels.find((v) => v.id === 'rig-bellows');
        this._getVesselWorldPos(bel, targetWorldPos);
      }
    } else if (activeStepIdx === 1) {
      const mortar = this.vessels.find((v) => v.id === 'dengshi-mortar');
      this._getVesselWorldPos(mortar, targetWorldPos);
    } else {
      if (this.dish.leafId === 'leaf-dengshi' && this.dish.y < 14.0 && this.dish.onHostId !== 'dengshi-kite') {
        const kite = this.vessels.find((v) => v.id === 'dengshi-kite');
        this._getVesselWorldPos(kite, targetWorldPos);
      } else {
        this.screenSystem.leafToWorld('leaf-dengshi', 4.2, 17.6, 0.5, targetWorldPos);
      }
    }
    return { theaterId, steps, activeStepIdx, targetWorldPos, dragTargetWorldX };
  }

  _syncVisuals(dt) {
    const dishWp = this._getDishWorldPos(this._v1);
    this.dishMesh.position.copy(dishWp);
    this.dishMesh.rotation.z = THREE.MathUtils.clamp(-this.dish.vx * 0.04, -0.35, 0.35);
    // 弹性回正（欠阻尼一点点，像黏土一样"啵"地弹回）
    this.dishSquashVel = (this.dishSquashVel || 0) + (1.0 - this.dishSquash) * 260 * dt;
    this.dishSquashVel *= Math.exp(-dt * 16);
    this.dishSquash += this.dishSquashVel * dt;
    const airStretch = !this.dish.onHostId ? Math.min(0.16, Math.abs(this.dish.vy) * 0.011) : 0;
    const sqY = Math.max(0.5, this.dishSquash * (1 + airStretch));
    const invSq = 1 / Math.sqrt(sqY);
    this.dishMesh.scale.set(invSq, sqY, invSq);
    this._updateDishTrail(dt, dishWp);

    const heatNorm = this.dish.temp / 100;
    this.dishMesh.userData.glowLight.intensity = 0.45 + heatNorm * 2.4;
    this.dishMesh.userData.orangeMat.emissiveIntensity = 0.1 + heatNorm * 0.55;
    if (this.dishMesh.userData.halo) {
      this.dishMesh.userData.halo.material.opacity = 0.15 + heatNorm * 0.35;
    }
    if (this.dishMesh.userData.lid) {
      this.dishMesh.userData.lid.position.y = 0.56 + (heatNorm > 0.6 ? Math.abs(Math.sin(this.elapsed * 16)) * 0.035 : 0);
    }

    const host = this.getCurrentHost();
    const hostWp = this._getVesselWorldPos(host, this._v2);

    // 剧场 3D 动态路标与面包屑轨迹（按当前剧场逐步指明目标）
    const guidance = this._computeActiveTheaterStep();
    if (guidance && this.waypointGroup) {
      const { targetWorldPos, dragTargetWorldX } = guidance;
      const wg = this.waypointGroup;
      wg.group.visible = true;
      const pingScale = this.waypointPingTimer > 0 ? 1.28 + Math.sin(this.elapsed * 14) * 0.18 : 1.0;
      wg.group.position.set(targetWorldPos.x, targetWorldPos.y + 1.2, Math.max(2.2, targetWorldPos.z + 1.1));
      wg.chevron.position.y = 1.9 + Math.sin(this.elapsed * 5.2) * 0.35;
      wg.halo.rotation.z = this.elapsed * 2.4;
      wg.group.scale.setScalar(pingScale);

      if (dragTargetWorldX !== null) {
        wg.dragArrow.visible = true;
        const dirSign = dragTargetWorldX >= targetWorldPos.x ? 1 : -1;
        wg.dragArrow.scale.x = dirSign;
        wg.dragArrow.position.set(dirSign * (2.8 + Math.sin(this.elapsed * 4) * 0.8), 0.2, 0.2);
      } else {
        wg.dragArrow.visible = false;
      }

      for (let i = 0; i < wg.crumbs.length; i++) {
        const cm = wg.crumbs[i];
        const t = ((i / wg.crumbs.length) + this.elapsed * 0.45) % 1;
        cm.position.set(
          THREE.MathUtils.lerp(dishWp.x, targetWorldPos.x, t),
          THREE.MathUtils.lerp(dishWp.y + 0.8, targetWorldPos.y + 1.2, t) + Math.sin(t * Math.PI) * 2.2,
          Math.max(1.8, targetWorldPos.z + 0.8)
        );
        cm.visible = this.idleTimer > 1.8 || this.waypointPingTimer > 0;
      }
    } else if (this.waypointGroup) {
      this.waypointGroup.group.visible = false;
      for (const cm of this.waypointGroup.crumbs) cm.visible = false;
    }
    const shielded = this.dish.onHostId === 'lantern-3' || this.dish.onHostId === 'dengshi-kite';
    this.shieldAuraSprite.material.opacity += ((shielded ? 0.52 + Math.sin(this.elapsed * 6) * 0.14 : 0) - this.shieldAuraSprite.material.opacity) * Math.min(1, dt * 8);

    // 3D 蓄力金朱圆环量规
    if (this.charging && this.isInteractivePlay()) {
      const chargeRatio = Math.max(0.05, this.chargeRatio);
      this.chargeArcMesh.visible = true;
      this.chargeArcMesh.position.set(hostWp.x, hostWp.y + (host.isOuterRig ? 0 : host.height * 0.65), hostWp.z + 0.65);
      this.chargeArcMesh.scale.setScalar(0.85 + chargeRatio * 0.55);
      this.chargeArcMesh.rotation.z = -this.elapsed * 3.5;
      this.chargeArcMesh.material.color.setHex(chargeRatio > 0.72 ? 0xff4c2b : 0xffd25a);
      this.chargeArcMesh.material.opacity = 0.5 + chargeRatio * 0.45;
    } else {
      this.chargeArcMesh.visible = false;
    }

    // 序幕首次附身引导流萤弧线（无文字，完成后永久退隐）
    if (this.state === 'playing' && this.hops === 0 && !this.bulletTime && (!this.dish.onHostId || this.idleTimer > 2.4)) {
      const s1 = this.vessels.find((v) => v.id === 'steamer-1');
      const w1 = this.vessels.find((v) => v.id === 'waiter-1');
      if (s1 && w1) {
        const p1 = this._getVesselWorldPos(s1, new THREE.Vector3());
        const p2 = this._getVesselWorldPos(w1, new THREE.Vector3());
        this.guideFirefly.group.visible = true;
        const loopT = (this.elapsed * 0.75) % 1;
        const fx = THREE.MathUtils.lerp(p1.x, p2.x, loopT);
        const fy = THREE.MathUtils.lerp(p1.y + 1.4, p2.y + 1.4, loopT) + Math.sin(loopT * Math.PI) * 1.9;
        this.guideFirefly.orb.position.set(fx, fy, 0.85);
        this.guideFirefly.group.children[1].position.set(fx, fy, 0.85);
        for (let i = 0; i < this.guideFirefly.trail.length; i++) {
          const tt = (i + 1) / (this.guideFirefly.trail.length + 1);
          const tx = THREE.MathUtils.lerp(p1.x, p2.x, tt);
          const ty = THREE.MathUtils.lerp(p1.y + 1.4, p2.y + 1.4, tt) + Math.sin(tt * Math.PI) * 1.9;
          this.guideFirefly.trail[i].position.set(tx, ty, 0.8);
        }
      }
    } else {
      this.guideFirefly.group.visible = false;
    }
    if (!this.spirit.flying) {
      this.spirit.x = hostWp.x;
      this.spirit.y = hostWp.y + (host.isOuterRig ? 0.5 : host.height * 0.6) + Math.sin(this.elapsed * 5) * 0.1;
      this.spirit.z = hostWp.z + 0.55;
    }
    this.spiritGroup.position.set(this.spirit.x, this.spirit.y, this.spirit.z);
    this.spiritGroup.scale.setScalar((this.isInTheater() ? 1.25 : 0.88) + Math.sin(this.elapsed * 8) * 0.12);

    const maxRange = this.isInTheater() ? 78.0 : 15.5;
    for (const v of this.vessels) {
      if (v.isOuterRig) {
        v.mesh.position.set(v.wx, v.wy, v.wz);
      } else {
        v.mesh.position.set(v.lx, v.ly, 0);
      }
      v.actionPulse = Math.max(0, v.actionPulse - dt * 3.5);
      const isCur = v.id === this.currentHostId;
      const chargeCompress = isCur && this.charging ? -Math.min(0.22, this.chargeTime * 0.35) : 0;
      const isPerson = v.kind === 'waiter' || v.kind === 'acrobat' || v.kind === 'official';
      const breathe = isPerson ? Math.sin(this.elapsed * 2.4 + v.baseX * 0.7) * 0.014 : 0;
      const sq = 1 + v.actionPulse * 0.16 + chargeCompress + breathe;
      v.mesh.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
      // 走路颠步（不颠正托着菜的那个）+ 蓄力时的器物颤动
      if (!v.isOuterRig && v.id !== this.dish.onHostId && (v.kind === 'waiter' || v.kind === 'acrobat' || v.kind === 'official')) {
        const spd = Math.abs(v.vx);
        if (spd > 0.4) {
          v.walkPhase = (v.walkPhase || 0) + dt * (7 + spd * 0.9);
          v.mesh.position.y += Math.abs(Math.sin(v.walkPhase)) * Math.min(0.08, spd * 0.011);
        }
      }
      if (isCur && this.charging) {
        v.mesh.position.x += Math.sin(this.elapsed * 64) * this.chargeRatio * 0.028;
      }

      if (v.kind === 'waiter' || v.kind === 'acrobat' || v.kind === 'iceSled' || v.kind === 'fireworkMortar') {
        v.mesh.rotation.z = THREE.MathUtils.clamp(-v.vx * 0.015, -0.14, 0.14);
      }

      if (v.kind === 'official' && v.mesh.userData.person?.userData.wings) {
        v.mesh.userData.person.userData.wings.rotation.z = v.tilt;
      } else if (v.kind === 'waiter' && v.mesh.userData.tray) {
        v.mesh.userData.tray.rotation.z = v.tilt;
      } else if (v.kind === 'cuju' && v.mesh.userData.ball) {
        v.mesh.userData.ball.rotation.z -= v.vx * dt * 1.4;
      } else if (v.kind === 'lantern' && v.mesh.userData.innerCylinder) {
        v.mesh.userData.innerCylinder.rotation.y += dt * 2.2;
      } else if (v.kind === 'waterWheel' && v.mesh.userData.wheelGroup) {
        v.mesh.userData.wheelGroup.rotation.z -= dt * 1.6;
      } else if (v.kind === 'pinballGear' && v.mesh.userData.gearGroup) {
        v.mesh.userData.gearGroup.rotation.z += v.spinSpeed * dt;
      } else if (v.kind === 'sailBoat' && !v.frozen) {
        v.mesh.position.y = v.ly + Math.sin(this.elapsed * 3.0) * 0.08;
      } else if (v.kind === 'outerSpotlight') {
        v.mesh.rotation.z = v.tilt;
        if (v.flareTimer > 0) v.flareTimer -= dt;
        if (v.mesh.userData.beamCone) {
          v.mesh.userData.beamCone.material.opacity = v.flareTimer > 0 ? 0.16 : 0.075;
        }
      }

      if (v.mesh.userData.steamCone) {
        if (v.steamConeTimer > 0) {
          v.steamConeTimer -= dt;
          v.mesh.userData.steamCone.material.opacity = Math.min(0.65, v.steamConeTimer * 1.8);
          v.mesh.userData.steamCone.scale.setScalar(1 + (0.45 - v.steamConeTimer) * 0.8);
        } else {
          v.mesh.userData.steamCone.material.opacity = 0;
        }
      }

      if (v.mesh.userData.shockRing) {
        if (v.shockTimer > 0) {
          v.shockTimer -= dt;
          const dur = v.isOuterRig ? 0.85 : 0.55;
          const p = 1 - v.shockTimer / dur;
          v.mesh.userData.shockRing.scale.setScalar(1 + p * (v.isOuterRig ? 18.0 : 6.5));
          v.mesh.userData.shockRing.material.opacity = (1 - p) * 0.85;
          if (v.mesh.userData.mallet) v.mesh.userData.mallet.rotation.z = 0.55 - Math.sin(p * Math.PI) * 0.7;
        } else {
          v.mesh.userData.shockRing.material.opacity = 0;
          if (v.mesh.userData.mallet) v.mesh.userData.mallet.rotation.z = 0.55;
        }
      }

      const unlocked = this._isVesselUnlocked(v);
      const vp = this._getVesselWorldPos(v, this._v3);
      const isHover = v.id === this.hoveredTargetId;
      const canShowRing = this.bulletTime && unlocked && !isCur && vp.distanceTo(hostWp) <= maxRange;
      const guidePulsing = v.guidePulseTimer > 0;
      const guidePulseWave = guidePulsing ? 0.5 + 0.5 * Math.sin(this.elapsed * 11) : 0;
      v.mesh.userData.ringMat.opacity = isHover ? 0.95 : guidePulsing ? 0.45 + guidePulseWave * 0.5 : canShowRing ? 0.45 : isCur ? 0.22 : 0;
      v.mesh.userData.innerRingMat.opacity = isHover ? 0.88 : guidePulsing ? 0.35 + guidePulseWave * 0.4 : canShowRing ? 0.28 : 0;
      v.mesh.userData.highlightRing.rotation.z += dt * (guidePulsing ? 3.2 : 1.4);
      v.mesh.userData.innerRing.rotation.z -= dt * 2.0;
      v.mesh.userData.highlightRing.scale.setScalar(isHover ? 1.25 : guidePulsing ? 1.15 + guidePulseWave * 0.22 : 1.0);

      if (v.mesh.userData.glyphSprite) {
        const shouldShowGlyph = (isCur && !this.usedKinds.has(v.kind) && !this.bulletTime) || guidePulsing;
        const targetOp = shouldShowGlyph ? 0.55 + Math.sin(this.elapsed * 4.0) * 0.25 : 0;
        v.mesh.userData.glyphSprite.material.opacity +=
          (targetOp - v.mesh.userData.glyphSprite.material.opacity) * Math.min(1, dt * 6);
      }
    }

    // 动态朱砂毛笔弧带 Ribbon
    if (this.bulletTime && this.hoveredTargetId && !this.dragState) {
      const target = this.vessels.find((v) => v.id === this.hoveredTargetId);
      const targetWp = this._getVesselWorldPos(target, this._v3);
      const sx = hostWp.x;
      const sy = hostWp.y + (host.isOuterRig ? 0 : host.height * 0.6);
      const sz = hostWp.z + 0.9;
      const ex = targetWp.x;
      const ey = targetWp.y + (target.isOuterRig ? 0 : target.height * 0.6);
      const ez = targetWp.z + 0.9;
      const segs = this.aimRibbon.userData.segments;
      const posAttr = this.aimRibbon.geometry.attributes.position;

      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const cx = THREE.MathUtils.lerp(sx, ex, t);
        const cy = THREE.MathUtils.lerp(sy, ey, t) + Math.sin(t * Math.PI) * 2.1;
        const cz = THREE.MathUtils.lerp(sz, ez, t);

        const tNext = Math.min(1, t + 0.02);
        const nx = THREE.MathUtils.lerp(sx, ex, tNext) - cx;
        const ny = THREE.MathUtils.lerp(sy, ey, tNext) + Math.sin(tNext * Math.PI) * 2.1 - cy;
        const nLen = Math.hypot(nx, ny) || 1;
        const px = -ny / nLen;
        const py = nx / nLen;

        const halfWidth = Math.sin(t * Math.PI) * (this.isInTheater() ? 0.34 : 0.16) + 0.03;
        posAttr.setXYZ(i * 2, cx + px * halfWidth, cy + py * halfWidth, cz);
        posAttr.setXYZ(i * 2 + 1, cx - px * halfWidth, cy - py * halfWidth, cz);
      }
      posAttr.needsUpdate = true;
      this.aimRibbon.visible = true;
    } else {
      this.aimRibbon.visible = false;
    }
  }

  _updateCamera(dt, camera) {
    let targetX = 0;
    let targetY = 10.2;
    let targetZ = 24.5;
    let lookX = null;
    let lookY = null;
    const aspectComp = THREE.MathUtils.clamp(1.65 / Math.max(0.88, camera.aspect || 1.6), 1.0, 1.55);

    if (this.state === 'intro') {
      const p = THREE.MathUtils.clamp(this.introTimer / 2.4, 0, 1);
      if (p < 0.38) {
        const k = p / 0.38;
        targetX = THREE.MathUtils.lerp(2.0, 6.2, k);
        targetY = THREE.MathUtils.lerp(13.5, 16.5, k);
        targetZ = THREE.MathUtils.lerp(24.0, 11.2, k);
      } else if (p < 0.72) {
        const k = (p - 0.38) / 0.34;
        targetX = THREE.MathUtils.lerp(6.2, -1.5, k);
        targetY = THREE.MathUtils.lerp(16.5, 10.2, k);
        targetZ = THREE.MathUtils.lerp(11.2, 16.8, k);
      } else {
        const k = (p - 0.72) / 0.28;
        targetX = THREE.MathUtils.lerp(-1.5, -3.8, k);
        targetY = THREE.MathUtils.lerp(10.2, 4.8, k);
        targetZ = THREE.MathUtils.lerp(16.8, 19.6, k);
      }
    } else if (this.state === 'playing') {
      const host = this.getCurrentHost();
      // 视点前引：用平滑过的菜速看向落点；在空中时镜头更跟菜，落地时兼顾宿主
      const k = Math.min(1, dt * 5);
      this.dishVelSmooth.x += (this.dish.vx - this.dishVelSmooth.x) * k;
      this.dishVelSmooth.y += (this.dish.vy - this.dishVelSmooth.y) * k;
      const airborne = !this.dish.onHostId;
      const lead = this.bulletTime ? 0.06 : 0.17;
      const wDish = airborne ? 0.72 : 0.55;
      const fx = (this.dish.x + this.dishVelSmooth.x * lead) * wDish + host.lx * (1 - wDish);
      const fy = (this.dish.y + this.dishVelSmooth.y * lead * 0.6) * wDish + host.ly * (1 - wDish);
      const speed = Math.hypot(this.dishVelSmooth.x, this.dishVelSmooth.y);
      targetX = THREE.MathUtils.clamp(fx * 0.45, -5.2, 5.2);
      targetY = THREE.MathUtils.clamp(fy + 2.3, 4.8, 17.8);
      targetZ = (this.bulletTime ? 21.4 : 19.4) + Math.min(2.2, speed * 0.1);
    } else if (this.state === 'reveal') {
      if (this.revealTimer < 0.85) {
        targetX = FLOOR_LAYOUT.goal.x - 0.55;
        targetY = FLOOR_LAYOUT.goal.y + 0.95;
        targetZ = 8.4;
      } else {
        const k = THREE.MathUtils.clamp((this.revealTimer - 0.85) / 2.2, 0, 1);
        const ease = 1 - Math.pow(1 - k, 3);
        targetX = THREE.MathUtils.lerp(FLOOR_LAYOUT.goal.x - 0.55, 0, ease);
        targetY = THREE.MathUtils.lerp(FLOOR_LAYOUT.goal.y + 0.95, 12.2, ease);
        targetZ = THREE.MathUtils.lerp(8.4, 58.0 * aspectComp, ease);
      }
      lookX = targetX * 0.5;
      lookY = 11.2;
    } else if (this.state === 'theater_wave1') {
      const host = this.getCurrentHost();
      const dishWp = this._getDishWorldPos(new THREE.Vector3());
      const hostWp = this._getVesselWorldPos(host, new THREE.Vector3());
      if (this.bulletTime || host.isOuterRig || this.dragState) {
        targetX = 0;
        targetY = 12.2;
        targetZ = 58.5 * aspectComp;
      } else {
        targetX = THREE.MathUtils.clamp((dishWp.x * 0.55 + hostWp.x * 0.45) * 0.45, -10.5, 10.5);
        targetY = THREE.MathUtils.clamp(dishWp.y * 0.4 + 7.5, 10.0, 15.5);
        targetZ = 47.0 * aspectComp;
      }
      lookX = targetX * 0.55;
      lookY = 10.6;
    } else if (this.state === 'theater_wave2') {
      const host = this.getCurrentHost();
      const dishWp = this._getDishWorldPos(new THREE.Vector3());
      const hostWp = this._getVesselWorldPos(host, new THREE.Vector3());
      if (this.bulletTime || host.isOuterRig || this.dragState) {
        targetX = 0;
        targetY = 12.0;
        targetZ = 82.0 * aspectComp;
      } else {
        targetX = THREE.MathUtils.clamp((dishWp.x * 0.55 + hostWp.x * 0.45) * 0.55, -24.0, 24.0);
        targetY = THREE.MathUtils.clamp(dishWp.y * 0.35 + 8.5, 10.2, 16.0);
        targetZ = 61.0 * aspectComp;
      }
      lookX = targetX * 0.65;
      lookY = 10.6;
    } else if (this.state === 'finale' || this.state === 'ending') {
      targetX = Math.sin(this.elapsed * 0.25) * 4.5;
      targetY = 12.8;
      targetZ = 76.0 * aspectComp;
      lookX = 0;
      lookY = 10.6;
    } else {
      // Title 封面：整栋楼 + 屋脊 + 一角晴空
      targetX = -1.4 + Math.sin(this.elapsed * 0.22) * 1.4;
      targetY = 12.4;
      targetZ = 41.5 * aspectComp;
      lookX = targetX * 0.6 + 2.2;
      lookY = 12.2;
    }

    if ((this.state === 'playing' || this.isInTheater()) && dt > 0) {
      const tp = this.state === 'playing' ? [0.24, 0.2, 0.42] : [0.42, 0.38, 0.55];
      camera.position.x = this._smoothDamp(camera.position.x, targetX, 'x', tp[0], dt);
      camera.position.y = this._smoothDamp(camera.position.y, targetY, 'y', tp[1], dt);
      camera.position.z = this._smoothDamp(camera.position.z, targetZ, 'z', tp[2], dt);
    } else {
      const lerpRate = this.state === 'intro' ? 4.5 : this.state === 'reveal' ? 3.2 : 3.8;
      camera.position.x += (targetX - camera.position.x) * Math.min(1, dt * lerpRate);
      camera.position.y += (targetY - camera.position.y) * Math.min(1, dt * lerpRate);
      camera.position.z += (targetZ - camera.position.z) * Math.min(1, dt * lerpRate);
      this.camVel.x = 0;
      this.camVel.y = 0;
      this.camVel.z = 0;
    }

    let shakeX = 0;
    let shakeY = 0;
    let shakeRoll = 0;
    if (this.cameraShake > 0.004) {
      // 用 trauma² 衰减：小抖动几乎看不见，大冲击才砸得出来；
      // 位移按相机距离放大，剧场远景里也读得到；频率不同步的双正弦避免"电钻感"。
      const sh = this.cameraShake * this.cameraShake;
      const t = this.elapsed;
      const n1 = Math.sin(t * 47.0) * 0.62 + Math.sin(t * 91.0 + 1.7) * 0.38;
      const n2 = Math.cos(t * 39.0 + 0.6) * 0.62 + Math.cos(t * 83.0 + 2.9) * 0.38;
      const distScale = Math.max(0.8, Math.abs(camera.position.z) / 22);
      shakeX = n1 * sh * 2.6 * distScale;
      shakeY = n2 * sh * 2.0 * distScale;
      shakeRoll = n2 * sh * 0.055;
      this.cameraShake *= Math.exp(-dt * 8.5);
    }

    const lx = (lookX !== null ? lookX : camera.position.x * 0.75) + shakeX;
    const ly = (lookY !== null ? lookY : camera.position.y - 0.5) + shakeY;
    camera.lookAt(lx, ly, 0);
    if (shakeRoll !== 0) camera.rotation.z += shakeRoll;

    // FOV 冲击：完美接力等瞬间轻轻推一下镜头，退出时平滑收回
    if (this.baseFov <= 0) this.baseFov = camera.fov;
    if (this.fovKick !== 0 || Math.abs(camera.fov - this.baseFov) > 0.02) {
      const wantFov = this.baseFov + this.fovKick;
      camera.fov += (wantFov - camera.fov) * Math.min(1, dt * 8);
      if (Math.abs(camera.fov - wantFov) < 0.02) camera.fov = wantFov;
      camera.updateProjectionMatrix();
      this.fovKick *= Math.exp(-dt * 7);
      if (Math.abs(this.fovKick) < 0.02) this.fovKick = 0;
    }
  }

  _syncHud() {
    const leafStates = {};
    for (const [id, leaf] of Object.entries(this.leavesMap)) {
      leafStates[id] = {
        revived: Boolean(leaf.revived),
        unlocked: this.screenSystem.isLeafUnlocked(id, this.theaterWave),
        current: this.dish.leafId === id,
      };
    }
    const g = this._computeActiveTheaterStep();
    const theaterGuidance = g
      ? { theaterId: g.theaterId, steps: g.steps, activeStepIdx: g.activeStepIdx }
      : null;
    this.cb.onHudUpdate?.({
      temp: Math.round(this.dish.temp),
      floor: this.dish.floor,
      hostFloor: this.getCurrentHost().floor,
      inTheater: this.isInTheater() || this.state === 'finale' || this.state === 'ending',
      audience: Math.round(this.audienceCount),
      maxAudience: this.grandTheater.maxAudience,
      leafStates,
      directorProgress: this.directorProgress,
      theaterGuidance,
      idleTimer: this.idleTimer,
      directorUsed: this.directorUsed,
    });
  }
}
