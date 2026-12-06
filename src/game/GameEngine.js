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
import { buildThreeScreenWorlds, buildScenicSlides, BIANHE, bianheDeckY } from '../theater/ScreenWorldsBuilder.js';
import { buildGrandTheater } from '../theater/GrandTheaterBuilder.js';
import { FoldingScreenSystem, SLIDE_LIFT_BIANHE } from '../theater/FoldingScreenSystem.js';
import { SHADOW_LAMP, puppetZForShadowY } from '../theater/ShadowPlay.js';
import { PuppetTheater, PUPPETS } from '../theater/PuppetTheater.js';
import { JiguanWheel, WHEEL } from '../theater/JiguanWheel.js';
import { Aqueduct, GatheringGong } from '../theater/StageProps.js';
import { StageDirector } from '../theater/StageDirector.js';
import { TableStage } from '../theater/TableStage.js';
import { DragonFlight } from '../theater/DragonFlight.js';
import { PaintedResidents } from '../theater/PaintedResidents.js';
import { StudyFinale } from '../theater/StudyFinale.js';
import { PortalPaintings } from '../theater/PortalPaintings.js';
import { MoonWindow, MOON_ARRIVAL } from '../theater/MoonWindow.js';
import { SeasonPlaques } from '../theater/SeasonPlaques.js';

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
 * - 终局奇观 (state: 'finale' -> 'chongping' -> 'ending')：四屏展平破框合卷，万盏孔明灯融尽积雪，88位看客满堂喝彩，
 *   随后整座戏台定格成画，镜头一退——它只是老秀才书房屏风上的画（重屏 · 黄粱）
 *
 * 画里画外（两个世界的互相借用）：
 * - 镜：汴河冰化，倒影补全半座虹桥成一轮满月；月心被石拱封住，只能从倒影里潜进去（月引潮汐）
 * - 月：千江有水千江月——过了桥月，天幕上那一轮月也亮了，入水中月，出天上月
 * - 影：画外的影戏灯把皮影祥云投进画里，影即是墨、可以落脚，且影不受框
 * - 睛：龙灯有了气韵（灯火）还差一点睛；热菜轻轻落进空眼眶，龙便破壁飞出画外
 * - 人：每救活一折，画中人就迈出画框，坐到台口看戏（真真）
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
    // 拉洋片景片已拆：画与画之间只剩"影"和"水"两条正经的路
    this.slides = [];
    this.screenSystem = new FoldingScreenSystem(scene, this.leavesMap, this.slides);
    this.grandTheater = buildGrandTheater(scene);
    // 画中画：每扇戏屏墙上的团扇是一扇通往"右边那一折"的活窗
    this.portals = new PortalPaintings(this.screenSystem);
    // 月洞里的那幅画（第四扇屏风收在里面）与春暖 / 冬寒两块匾
    this.moonWindow = new MoonWindow(this);
    this.plaques = new SeasonPlaques(this);
    this.hoveredGrab = null;
    this.dishAbsorbing = false;
    this.springThawT = 0;
    this.fanlouWinter = 0;
    this._mw1 = new THREE.Vector3();
    this._mw2 = new THREE.Vector3();
    this.portalDive = null;
    this.portalCooldown = 0;
    this.pendingPortalHint = 0;
    this.portalHintShown = false;
    this.inkLineStrength = 1;
    this._lookHold = null;

    // 画里画外：影戏、点睛飞龙、画中人出画、重屏书房
    // 影戏台：一盏灯、几件影人（每救活一折，就从那折里剪下一件）
    const lampRig = this.grandTheater.outerRigs.find((r) => r.id === 'rig-shadowlamp');
    lampRig.waveRequired = 1;
    this.shadowPlay = new PuppetTheater(this.screenSystem, lampRig);
    this.shadowPlay.attachFlyTo(scene);
    if (lampRig.mesh.userData.puppetGroup) lampRig.mesh.userData.puppetGroup.visible = false;
    this.stage = {};
    this.malletPrev = { x: 0, y: 0, leafId: null };
    this.malletCooldown = 0;
    // 画与画之间的机关：机关坊的枢轮、两折之间的渡槽、灯市的开市锣；以及不出字的"导演"
    this.jiguanWheel = new JiguanWheel(this.leavesMap['leaf-jiguan']);
    this.aqueduct = new Aqueduct(this.grandTheater.root);
    this.gong = new GatheringGong(this.leavesMap['leaf-dengshi'], -9.8, 17.6);
    this.stageDirector = new StageDirector(this, this.grandTheater.root);
    this.steamBias = new THREE.Vector2();
    this.archMatchT = 0;
    const dengshiLeaf = this.leavesMap['leaf-dengshi'];
    dengshiLeaf.goalBeacon.userData.baseScale = 0.55;
    this.dragonFlight = new DragonFlight(this.grandTheater.root);
    this.residents = new PaintedResidents(this.grandTheater.root);
    this.studyFinale = new StudyFinale(scene);
    // 案上戏：重屏之后，秀才书案上的那一场
    this.studyFinale.table = new TableStage(this.studyFinale, (k, p) => {
      this.cb.onAudio?.(k, p);
      if (k === 'deskBegin') this._emitCommentary('deskIntro', '');
      else if (k === 'shadowLock' && p?.n === 1) this._emitCommentary('deskMatch', '');
      else if (k === 'inkReady') this._emitCommentary('deskLuogu', '');
      else if (k === 'inkTip') this._emitCommentary('inkSpill', '');
    });
    this.fanlouMoonGlow = new THREE.Mesh(
      new THREE.TorusGeometry(1.42, 0.09, 8, 48),
      new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    this.fanlouMoonGlow.position.set(2.2, 18.0, -1.0);
    fanlouRefs.root.add(this.fanlouMoonGlow);
    // 樊楼三楼粉墙上一朵彩绘祥云（序幕里就挂在那儿；揭幕后它会被"剪"下来，变成第一件影人）
    this.cloudPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(PUPPETS.cloud.w * 1.15, PUPPETS.cloud.h * 1.15),
      new THREE.MeshBasicMaterial({ map: PUPPETS.cloud.tex(), transparent: true, alphaTest: 0.05, opacity: 0.95, depthWrite: false })
    );
    this.cloudPanel.position.set(-4.4, 19.85, -1.9);
    this.cloudPanel.userData.inkKeep = true;
    fanlouRefs.root.add(this.cloudPanel);
    this._v6 = new THREE.Vector3();
    this._beamDown = new THREE.Vector3(0, -1, 0);
    this._prevDishX = 0;
    this._prevDishY = 0;
    this._lastRideSerial = -1;
    this.snowStopped = false;
    this.moonPulse = 0;
    this.moonPortalCooldown = 0;
    this.wantFrameCapture = false;
    this.endedInStudy = false;
    this.wakeAnnounced = false;
    this.dragonTimer = 0;
    this.pendingDragonRoar = 0;
    this.pendingMoonChime = 0;
    this.pendingResidentLine = 0;
    this.shadowHintShown = false;
    this.shadowRideAnnounced = false;
    this.skipHintShown = false;
    this.eyeHintTimer = 0;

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
      onShadow: false,
      underwater: false,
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

    // 2) 其余三折屏风器物（机关坊左边那只铜轮让位给枢轮；编钟架挪到枢轮翻壶的落点下）
    for (const leafId of ['leaf-bianhe', 'leaf-jiguan', 'leaf-dengshi']) {
      const leaf = this.leavesMap[leafId];
      for (const v of leaf.vessels) {
        if (v.id === 'jiguan-gear-1') {
          v.mesh.visible = false;
          v.mesh.parent?.remove(v.mesh);
          continue;
        }
        if (v.id === 'jiguan-chimes') {
          v.lx = -2.5;
          v.ly = 6.4;
          v.minX = v.maxX = v.lx;
          v.minY = v.maxY = v.ly;
          v.mesh.position.set(v.lx, v.ly, 0);
        }
        v.baseX = v.lx;
        v.baseY = v.ly;
        v.prevX = v.lx;
        v.prevY = v.ly;
        v.guidePulseTimer = 0;
        this.vessels.push(v);
      }
    }

    // 3) 剧场屏外机关：只留影戏灯（红幕挡雪 / 聚光 / 高空吊钩 / 醒木巨鼓 / 大风箱都拆了）
    for (const rig of this.grandTheater.outerRigs) {
      if (rig.id !== 'rig-shadowlamp') {
        rig.mesh.visible = false;
        rig.mesh.parent?.remove(rig.mesh);
        continue;
      }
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
    this.hatch23Latched = false;
    this._hatch23LatchT = 0;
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
    if (this.worldRefs.act0Backdrop) this.worldRefs.act0Backdrop.position.x = 0;
    this.loopHoldT = 0;
    this.inkWant = 1;
    this.revealShiftX = 0;
    this.revealHoldT = 0;
    this.revealShadowWide = false;
    this._lookOff = null;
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
    this.snowStopped = false;
    this.moonPulse = 0;
    this.moonPortalCooldown = 0;
    this.wantFrameCapture = false;
    this.endedInStudy = false;
    this.wakeAnnounced = false;
    this.dragonTimer = 0;
    this.pendingDragonRoar = 0;
    this.pendingMoonChime = 0;
    this.pendingResidentLine = 0;
    this.shadowHintShown = false;
    this.shadowRideAnnounced = false;
    this.skipHintShown = false;
    this.eyeHintTimer = 0;
    this._lastRideSerial = -1;
    this.grandTheater.setMoonPulse?.(0);
    this.shadowPlay?.reset();
    this.stage = this._freshStage();
    this.revealCutTimer = 0;
    this.pendingFinale = 0;
    this.wheelSteps = 0;
    this.pendingChime2 = 0;
    this.frameBlockShown = false;
    this.archMatchT = 0;
    this.jiguanWheel?.reset();
    this.gong?.reset();
    this.stageDirector?.reset();
    // 开市锣：只有木人影子的槌敲得到（灯市冻着也敲得到——影子从画外来）
    this.shadowPlay?.addStrikeTarget({ id: 'gong', leafId: 'leaf-dengshi', x: this.gong.center.x, y: this.gong.center.y, r: 1.2, allowAsleep: true, onHit: (h) => this._onGongHit(h) });
    this.malletCooldown = 0;
    if (this.malletPrev) this.malletPrev.leafId = null;
    if (this.cloudPanel) {
      this.cloudPanel.visible = true;
      this.cloudPanel.material.opacity = 0.95;
    }
    this.dragonFlight?.reset();
    this.residents?.reset();
    this.studyFinale?.reset();
    this.finaleSlots = null;
    this.portals?.reset();
    this.moonWindow?.reset();
    this.plaques?.reset();
    this.hoveredGrab = null;
    this.dishAbsorbing = false;
    this.springThawT = 0;
    this.springCrack = false;
    this.fanlouWinter = 0;
    this.pendingPuppetSwap = null;
    this.puppetGrabOffset = null;
    this.loopExit = null;
    if (this.lightPool) this.lightPool.focusPoints = [];
    this.portalDive = null;
    this.portalCooldown = 0;
    this.pendingPortalHint = 0;
    this.portalHintShown = false;
    this.inkLineStrength = 1;
    this._lookHold = null;
    if (this.fanlouMoonGlow) this.fanlouMoonGlow.material.opacity = 0;
    {
      const L = this.worldRefs.lights;
      L.keyLight.intensity = 2.4;
      L.ambient.intensity = 1.2;
      L.fillLight.intensity = 0.55;
      L.bounceLight.intensity = 0.32;
    }
    this.dishMesh.scale.setScalar(1);
    this.dishMesh.visible = true;
    // 从重屏书房（远在地下）重开时，把镜头直接放回樊楼前，不让它一路飞穿场景
    if (this.cameraRef && this.cameraRef.position.y < -100) {
      this.cameraRef.position.set(3.2, 10.6, 34.5);
      this.cameraRef.lookAt(0, 10, 0);
    }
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
        if (v.kind === 'outerShadowLamp') {
          v.shadowY = v.baseShadowY;
          v.puppetZ = puppetZForShadowY(v.shadowY);
          v.flickTimer = 0;
        }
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
    this.dish.onShadow = false;
    this.dish.underwater = false;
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
      bianhe.riverThawed = false;
      bianhe.thawFade = 0;
      bianhe.cheerTimer = 0;
      bianhe.iceSheetMesh.visible = true;
      bianhe.iceMat.opacity = 0.95;
      bianhe.waterGroup.visible = false;
      bianhe.waterMat.uniforms.uAlpha.value = 0;
      bianhe.waterMat.uniforms.uMoon.value = 0;
      bianhe.waterTopMat.opacity = 0;
      bianhe.reflection.visible = false;
      bianhe.reflectionMat.opacity = 0;
      bianhe.moonRingMat.opacity = 0;
      bianhe.moonDiscMat.opacity = 0;
      if (bianhe.ferryman) bianhe.ferryman.visible = true;
      for (const w of bianhe.watchers || []) w.position.y = w.userData.baseY;
      bianhe.bridgeLanternMat.emissive.setHex(0x4574a3);
      bianhe.bridgeLanternMat.color.setHex(0x95b8d9);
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
      dengshi.eyeDotted = false;
      for (const p of dengshi.dragonPupils || []) p.visible = false;
      if (dengshi.dragonHead) {
        dengshi.dragonHead.visible = true;
        dengshi.dragonHead.position.set(4.2, 17.6, -0.2);
        dengshi.dragonHead.rotation.set(0, 0, 0);
      }
      if (dengshi.eyeSocketMat) dengshi.eyeSocketMat.opacity = 0;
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
    // 影戏灯要等第一件影人（樊楼墙上那朵祥云）剪下来挂上才亮
    if (v.kind === 'outerShadowLamp' && !this.shadowPlay?.active) return false;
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
    if (this.studyFinale?.table?.active) this.studyFinale.table.onPointerMove(this.mouseNdc);
    if (this.puppetPress && !this.puppetPress.moved && Math.hypot(ndcX - this.puppetPress.x, ndcY - this.puppetPress.y) > 0.03) {
      this.puppetPress.moved = true;
    }
    this._v1.set(ndcX, ndcY, 0.5).unproject(camera);
    this._v2.copy(this._v1).sub(camera.position).normalize();
    const t = -camera.position.z / this._v2.z;
    this.mouseWorld.copy(camera.position).add(this._v2.multiplyScalar(t));

    if (this.rightMouseCharging && this.charging) {
      this._syncRightMouseAim();
    }

    if (this.dragState) {
      this._updateActiveDrag();
      const canvasEl = document.getElementById('game-canvas');
      if (canvasEl) canvasEl.style.cursor = 'grabbing';
    } else if (this.isInTheater()) {
      this._updateTheaterHandleHover();
      const canvasEl = document.getElementById('game-canvas');
      if (canvasEl) {
        const overShadow = Boolean(this._puppetUnderMouse(true));
        const canGrab = Boolean(this.hoveredHandleLeafId || this.hoveredHingeIdx >= 0 || this.hoveredSlideId || this.hoveredGrab || overShadow);
        canvasEl.style.cursor = this.shadowPlay?.ctl.dragging ? 'grabbing' : canGrab ? 'grab' : 'crosshair';
      }
    }
  }

  /** 镜头动了、手没动：每帧按此刻的镜头重算鼠标在画面平面上的落点（拖拽才不会"飘"） */
  _refreshMouseWorld(camera) {
    if (!camera || !this.mouseActive) return;
    this._mw1.set(this.mouseNdc.x, this.mouseNdc.y, 0.5).unproject(camera);
    this._mw2.copy(this._mw1).sub(camera.position).normalize();
    if (Math.abs(this._mw2.z) < 1e-5) return;
    const t = -camera.position.z / this._mw2.z;
    this.mouseWorld.copy(camera.position).addScaledVector(this._mw2, t);
  }

  /** 鼠标那条视线打在 z = zPlane 这一层上的点（影子落在画面 / 霜纸上时，按那一层取点，手和影才对得上） */
  _mouseOnPlane(zPlane, out) {
    const cam = this.cameraRef;
    if (!cam || !this.mouseActive) return out.copy(this.mouseWorld);
    this._mw1.set(this.mouseNdc.x, this.mouseNdc.y, 0.5).unproject(cam);
    this._mw2.copy(this._mw1).sub(cam.position).normalize();
    if (Math.abs(this._mw2.z) < 1e-5) return out.copy(this.mouseWorld);
    const t = (zPlane - cam.position.z) / this._mw2.z;
    return out.copy(cam.position).addScaledVector(this._mw2, t);
  }

  /** 鼠标此刻是不是按在影子上（附身影戏灯时） */
  _puppetUnderMouse(any = false) {
    const sp = this.shadowPlay;
    if (!sp?.active || !this.isInTheater() || sp.acquiring) return null;
    if (!any && this.currentHostId !== 'rig-shadowlamp') return null;
    for (const leafId of this.screenSystem.leaves.keys()) {
      if (this.screenSystem.isPocketed(leafId)) continue;
      const info = sp.getPlatform(leafId);
      if (!info || !info.visible) continue;
      const leaf = this.screenSystem.leaves.get(leafId);
      const frosted = !this._isLeafAwake(leafId) && Boolean(leaf?.frame?.frostVeil?.visible && leaf.frame.frostVeilMat.opacity > 0.12);
      const m = this._mouseOnPlane((leaf?.curZ || 0) + (frosted ? 2.42 : -0.22), this._v5);
      const lp = this.screenSystem.worldToLeaf(leafId, m.x, m.y, m.z, this._v6);
      if (Math.abs(lp.x - info.cx) < info.sw * 0.5 && Math.abs(lp.y - info.cy) < info.sh * 0.55) return { leafId, info };
    }
    return null;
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
    if (this.studyFinale?.table?.active) {
      this.studyFinale.table.onKey(code, true);
      return;
    }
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

    // 影戏灯：手签（Q / E）、转身（F）、换影人（Tab / 1·2·3）
    if (this.isInTheater() && !this.bulletTime && this.getCurrentHost()?.kind === 'outerShadowLamp' && this.shadowPlay.active) {
      const sp = this.shadowPlay;
      if (code === 'KeyQ' || code === 'KeyE') {
        this._puppetAction(this.getCurrentHost(), true);
        return;
      }
      if (code === 'KeyF') {
        sp.flip();
        this.cb.onAudio?.('puppetFlip');
        return;
      }
      if (code === 'Tab') {
        if (sp.cycle(1)) this.cb.onAudio?.('puppetSwap');
        return;
      }
      const pick = { Digit1: 'cloud', Digit2: 'bridge', Digit3: 'figure' }[code];
      if (pick) {
        if (sp.setActive(pick)) this.cb.onAudio?.('puppetSwap');
        return;
      }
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
      if (host.kind === 'outerShadowLamp') {
        this.usedKinds.add(host.kind);
        if (code === 'KeyJ') this._puppetAction(host, true);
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
    if ((code === 'KeyQ' || code === 'KeyE' || code === 'KeyJ') && this.getCurrentHost()?.kind === 'outerShadowLamp') {
      this._puppetAction(this.getCurrentHost(), false);
    }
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
    if (host.kind === 'outerShadowLamp') {
      this.usedKinds.add(host.kind);
      this._puppetAction(host, true);
      return true;
    }
    return false;
  }

  onPointerDown(button = 0) {
    if (this.studyFinale?.table?.active) {
      this.studyFinale.table.onPointerDown(button, this.cameraRef);
      return;
    }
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

    // 没附身影戏灯也能直接"捏住"画上的影子：一按就附上灯、提起主签（不用先进慢镜挑宿主）
    if (this.isInTheater() && this.shadowPlay.active && this.getCurrentHost()?.kind !== 'outerShadowLamp' && !this.shadowPlay.acquiring) {
      this._updateTheaterHandleHover();
      if (!this.hoveredHandleLeafId && this.hoveredHingeIdx < 0 && !this.hoveredGrab && this._puppetUnderMouse(true)) {
        const lamp = this.vessels.find((v) => v.id === 'rig-shadowlamp');
        if (lamp && lamp.mesh.visible) {
          this.currentHostId = lamp.id;
          lamp.actionPulse = 0.85;
          this.charging = false;
          this.rightMouseCharging = false;
          this._hideTrajectory();
          this.cb.onAudio?.('possess');
        }
      }
    }

    // 附身影戏灯时：左键按住 = 提起主签拖影人（指着别的器物 / 屏风提手时才是换宿主、排屏）
    // 按在别的器物上：轻点一下 = 换宿主；按住拖动 = 照样拖影人（不会再一拖就误换宿主）
    if (this.isInTheater() && this.getCurrentHost()?.kind === 'outerShadowLamp' && this.shadowPlay.active) {
      this._updateTargeting();
      this._updateTheaterHandleHover();
      if (!this.hoveredHandleLeafId && this.hoveredHingeIdx < 0 && !this.hoveredGrab) {
        const under = this._puppetUnderMouse();
        // 按在影子上 = 捏住那片皮子：影子不跳到手底下，跟着手一起走；按在别处 = 影子滑过来
        const other = !under && this.hoveredTargetId && this.hoveredTargetId !== this.currentHostId ? this.hoveredTargetId : null;
        this.puppetPress = { t: performance.now(), x: this.mouseNdc.x, y: this.mouseNdc.y, other, moved: false };
        const sp = this.shadowPlay;
        const mp = this._mouseOnPlane(sp.zP ?? 0, this._v5);
        this.puppetGrabOffset = under ? { x: sp.state.sx - mp.x, y: sp.state.sy - mp.y } : { x: 0, y: 0 };
        sp.ctl.dragging = true;
        if (!other) sp.setTarget(mp.x + this.puppetGrabOffset.x, mp.y + this.puppetGrabOffset.y);
        this.cb.onAudio?.('puppetGrab');
        return;
      }
    }

    // 月洞里那幅画的金环 / 春暖冬寒两块匾 / 合页金枢：直接上手（不进"导演"慢镜，也不会误换宿主）
    if (this.isInTheater() && this.cameraRef) {
      this._updateTheaterHandleHover();
      if (this.hoveredGrab === 'moonRing' && this.moonWindow.beginDrag(this.raycaster)) {
        this.dragState = { type: 'moonRing' };
        this.directorUsed = true;
        return;
      }
      if (this.hoveredGrab && this.hoveredGrab.startsWith('plaque:')) {
        const kind = this.hoveredGrab.slice(7);
        if (this.plaques.beginDrag(kind, this.raycaster)) {
          this.dragState = { type: 'plaque', kind };
          this.directorUsed = true;
          return;
        }
      }
      if (this.hoveredHingeIdx >= 0) {
        this._toggleHingeAt(this.hoveredHingeIdx);
        return;
      }
    }

    this._enterBulletTime();

    // 在剧场模式下检查班主之手是否抓中了：屏风金提手 / 合页金枢 / 拉洋片景片
    if (this.isInTheater() && this.cameraRef) {
      this._updateTheaterHandleHover();
      if (this.hoveredHingeIdx >= 0) {
        this._toggleHingeAt(this.hoveredHingeIdx);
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
    if (this.shadowPlay?.ctl.dragging && button === 0) {
      this.shadowPlay.ctl.dragging = false;
      this.puppetGrabOffset = null;
      const pp = this.puppetPress;
      this.puppetPress = null;
      if (pp?.other && !pp.moved && performance.now() - pp.t < 450 && this.isInteractivePlay()) {
        this._launchSpiritTo(pp.other);
      }
      return;
    }
    if (!this.isInteractivePlay()) return;
    if (button === 2 && this.getCurrentHost()?.kind === 'outerShadowLamp') {
      this._puppetAction(this.getCurrentHost(), false);
      return;
    }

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
      this.hoveredGrab = null;
      return;
    }
    this.raycaster.setFromCamera(this.mouseNdc, this.cameraRef);
    // 月洞画的金环、两块匾：优先于屏风提手
    this.hoveredGrab = null;
    if (!this.dragState) {
      if (this.moonWindow?.pick(this.raycaster)) this.hoveredGrab = 'moonRing';
      else {
        const pk = this.plaques?.pick(this.raycaster);
        if (pk) this.hoveredGrab = `plaque:${pk}`;
      }
    }
    if (this.moonWindow) this.moonWindow.hover = this.hoveredGrab === 'moonRing';
    if (this.plaques) this.plaques.hover = this.hoveredGrab && this.hoveredGrab.startsWith('plaque:') ? this.hoveredGrab.slice(7) : null;
    if (this.hoveredGrab) {
      this.hoveredHandleLeafId = null;
      this.hoveredHingeIdx = -1;
      this.hoveredSlideId = null;
      return;
    }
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
        const slotWorldX = this.screenSystem.slotWorldX(s);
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
    } else if (this.dragState.type === 'moonRing' || this.dragState.type === 'plaque') {
      if (this.cameraRef) this.raycaster.setFromCamera(this.mouseNdc, this.cameraRef);
      if (this.dragState.type === 'moonRing') this.moonWindow.dragTo(this.raycaster);
      else this.plaques.dragTo(this.raycaster);
    }
  }

  /** 点合页金枢：两扇屏风折起来（再点展平）。折缝里两个世界就挨上了 */
  _toggleHingeAt(h) {
    if (!this.screenSystem.toggleHinge(h, this.theaterWave)) return false;
    const folded = this.screenSystem.hinges[h];
    this.directorUsed = true;
    this.directorProgress.hinge = true;
    this.cb.onDirectorUsed?.();
    this.cb.onAudio?.(folded ? 'hingeFold' : 'hingeUnfold');
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.02);
    this.cameraShake = Math.max(this.cameraShake, folded ? 0.14 : 0.08);
    const wp = this.screenSystem.hingeWorldPos(h, new THREE.Vector3());
    this._spawnParticles(wp.x, wp.y, 14, SONG_PALETTE.gold, false, wp.z + 0.4);
    if (folded && !this.stage.foldedOnce) {
      this.stage.foldedOnce = true;
      this._emitCommentary('hingeFold', '');
    }
    return true;
  }

  /** 这一折往 dir 那边的折缝开着吗（合页折起、隔壁醒着）：开着就返回隔壁的 id */
  _foldOpenTo(leafId, dir) {
    if (!this.isInTheater() || leafId === 'outer') return null;
    const ss = this.screenSystem;
    const nb = ss.neighborOf(leafId, dir, this.theaterWave);
    if (!nb) return null;
    const h = dir > 0 ? ss.hingeBetween(leafId, nb) : ss.hingeBetween(nb, leafId);
    if (h < 0 || !ss.hinges[h] || ss.hingeFoldT[h] < 0.85) return null;
    return this._isLeafAwake(nb) ? nb : null;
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
    } else if (this.dragState.type === 'moonRing') {
      this.moonWindow.endDrag();
    } else if (this.dragState.type === 'plaque') {
      this.plaques.endDrag();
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
    } else if (originLeafId === 'leaf-bianhe') {
      // 月心被石拱封住：磁吸点放在拱脚外侧的水面——从那儿入水，潮汐会把菜牵进月心
      const b = this.leavesMap['leaf-bianhe'];
      if (b?.riverThawed && !b.revived) {
        candidates.push({ id: 'bianhe-dive-l', x: -(BIANHE.R_OUT + 0.9), y: BIANHE.RIVER_Y + 0.2 });
        candidates.push({ id: 'bianhe-dive-r', x: BIANHE.R_OUT + 0.9, y: BIANHE.RIVER_Y + 0.2 });
      }
    } else {
      const leaf = this.leavesMap[originLeafId];
      if (leaf?.goalLocal && !leaf.revived && !leaf.eyeDotted) {
        candidates.push({ id: `goal-${originLeafId}`, x: leaf.goalLocal.lx, y: leaf.goalLocal.ly });
      }
    }
    // 团扇画也是磁吸点：大致朝扇面扔，就进得去
    const portalHere = this.isInTheater() ? this.portals?.get(originLeafId) : null;
    if (portalHere && portalHere.awake && portalHere.reveal > 0.85) {
      candidates.push({ id: `portal-${originLeafId}`, x: portalHere.spot.x, y: portalHere.spot.y, radius: portalHere.spot.r + 1.5 });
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
        const R = c.radius || ASSIST_RADIUS;
        if (d >= R) continue;
        let pull = Math.min(1, (1 - d / R) / ASSIST_CORE);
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
    // 鼓声震懵二楼巡楼掌柜
    let stunned = false;
    if (host.leafId === 'leaf-fanlou') {
      for (const m of this.managers) {
        if (m.floor === host.floor) {
          if (m.stunTimer <= 0) stunned = true;
          m.stunTimer = 7.0;
          m.alertTimer = 0;
        }
      }
    }
    const firstOpen = host.leafId === 'leaf-fanlou' && host.floor === 2 && !this.hatch23Latched;
    // 鼓声上楼：三楼天井的闸板应声而开（此后常开）
    if (firstOpen) {
      this.hatch23Latched = true;
      this.hatch23Pulse = 1.0;
      this.cb.onAudio?.('hatchOpen');
      const hp = this.screenSystem.leafToWorld('leaf-fanlou', (FLOOR_LAYOUT.hatch23.xMin + FLOOR_LAYOUT.hatch23.xMax) / 2, FLOOR_LAYOUT.floor3Y, 0.4, new THREE.Vector3());
      this._spawnParticles(hp.x, hp.y - 0.3, 18, SONG_PALETTE.gold, false, hp.z);
      const acro = this.vessels.find((v) => v.id === 'acrobat-2');
      if (acro) acro.guidePulseTimer = 2.8;
    }
    if (this.dish.leafId === host.leafId && Math.hypot(this.dish.x - host.lx, this.dish.y - host.ly) < 3.8) {
      this.dish.vy = Math.max(this.dish.vy, 9.8 * heatMul);
      this.dish.vx -= 3.2;
      this.dish.onHostId = null;
      this.dish.launchGrace = 0.36;
    }
    this._emitCommentary(
      'drumBoom',
      firstOpen ? '醒木一响，掌柜发懵，三楼天井应声而开！' : stunned ? '醒木大鼓轰响，震懵二楼掌柜！' : '醒木大鼓轰响！'
    );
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

    // 先判"报时"有没有报齐（连敲两下以内算共振），再把菜送出去——报齐了、天枢开了，钟声就把菜直送进浑仪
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
    if (this.dish.leafId === host.leafId && Math.hypot(this.dish.x - host.lx, this.dish.y - host.ly) < 6.5 + host.resonance * 2.0) {
      const jg = this.leavesMap['leaf-jiguan'];
      const coreOpen = host.leafId === 'leaf-jiguan' && jg && !jg.coreShieldMesh?.visible && !jg.revived;
      if (coreOpen) {
        const T = 0.82;
        const g = this.dish.temp < 45 ? 19.5 : 15.2;
        this.dish.vx = (0 - this.dish.x) / T;
        this.dish.vy = (17.2 - this.dish.y + 0.5 * g * T * T) / T;
      } else {
        this.dish.vy = Math.max(this.dish.vy, 9.8 + host.resonance * 2.2);
      }
      this.dish.temp = Math.min(100, this.dish.temp + 10 + host.resonance * 5);
      this.dish.onHostId = null;
      this.dish.launchGrace = 0.36;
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

  /** 旧版"冰穹锁桥"已由镜花水月取代：保留空方法以兼容外部调用 */
  _unlockBianheBridge() {}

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

  /** 汴河桥额上挂的还是"冬寒"：冰化不开（春暖、冬寒两块匾对调之后才化） */
  _isSnowBlockingBianhe() {
    return !this.stage?.plaquesSwapped;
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
    this._onRiverThawed();
  }

  /** 冰化成水：倒影浮现，半座虹桥补成一轮满月；千江之月一齐应和 */
  _onRiverThawed() {
    const b = this.leavesMap['leaf-bianhe'];
    if (!b || b.riverThawed || this._isSnowBlockingBianhe()) return;
    b.riverThawed = true;
    b.thawFade = 0;
    b.waterGroup.visible = true;
    b.reflection.visible = true;
    b.cheerTimer = 2.4;
    this.moonPulse = 1.35;
    this.pendingMoonChime = 0.55;
    this.cb.onAudio?.('riverThaw');
    const c = this.screenSystem.leafToWorld('leaf-bianhe', 0, BIANHE.RIVER_Y, 1.2, new THREE.Vector3());
    this._spawnParticles(c.x, c.y + 0.4, 20, 0xfff1c6, true, c.z);
    this._emitCommentary('moonFull', '半座虹桥加上半个倒影，竟合成一轮满月！');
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
    const radius = hasWind ? 7.2 : 3.9;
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
    const bh = this.leavesMap['leaf-bianhe'];
    // 第二折还没活：菜回到汴河那座桥下（画已提出来）或者月洞画里——不用再从樊楼重扔一遍
    // 汴河活了、机关坊还没活：菜回到汴河月边的水面上（水一往右流，它就漂过去）
    const inBianhe = this.stage?.dishInWindow && bh && !bh.revived;
    const onRiver = bh?.revived && !this.leavesMap['leaf-jiguan']?.revived;
    if (inBianhe || onRiver) {
      Object.assign(this.dish, {
        leafId: 'leaf-bianhe',
        x: inBianhe ? MOON_ARRIVAL.x : BIANHE.R_OUT + 1.1,
        y: inBianhe ? (bh.riverThawed ? BIANHE.RIVER_Y + 0.1 : MOON_ARRIVAL.y) : BIANHE.RIVER_Y + 0.1,
        vx: 0,
        vy: 0,
        onHostId: null,
        onShadow: false,
        shadowU: null,
        underwater: false,
        onWater: Boolean(onRiver || bh.riverThawed),
      });
      this.dish.temp = Math.max(92, this.dish.temp);
      this.dish.resetFreeze = 0.3;
      this.charging = false;
      this._hideTrajectory();
      this.cb.onAudio?.('checkpoint');
      this._emitCommentary('reset', reason);
      return;
    }
    // 剧场里的"温灶"是樊楼三楼那盏走马灯：菜在那儿回温，影戏灯照样够得着
    const lantern3 = this.vessels.find((v) => v.id === 'lantern-3');
    this.dish.leafId = 'leaf-fanlou';
    this.dish.vx = 0;
    this.dish.vy = 0;
    this.dish.onShadow = false;
    this.dish.shadowU = null;
    this.dish.underwater = false;
    this.dish.onWater = false;
    if (lantern3) {
      lantern3.lx = 7.4;
      lantern3.ly = 15.2;
      this.dish.x = 7.4;
      this.dish.y = 16.6;
      this.dish.onHostId = 'lantern-3';
    } else {
      this.dish.x = -7.6;
      this.dish.y = 2.4;
      this.dish.onHostId = 'steamer-1';
    }
    this.dish.temp = Math.max(92, this.dish.temp);
    this.dish.resetFreeze = 0.3;
    this.charging = false;
    this._hideTrajectory();
    this.currentHostId = this.shadowPlay?.active ? 'rig-shadowlamp' : lantern3 ? 'lantern-3' : 'steamer-1';
    this.cb.onAudio?.('checkpoint');
    this._emitCommentary('reset', reason);
  }

  _emitCommentary(eventType, hintText) {
    const now = performance.now();
    const urgent =
      eventType === 'revealPullback' ||
      eventType.startsWith('leafRevived') ||
      eventType === 'grandFinale' ||
      eventType === 'moonFull' ||
      eventType === 'moonPortal' ||
      eventType === 'eyeDotted' ||
      eventType === 'dragonOut' ||
      eventType === 'residentOut' ||
      eventType === 'chongping' ||
      eventType === 'wake' ||
      eventType === 'dreamLoop' ||
      eventType === 'portalEnter' ||
      eventType === 'portalArrive' ||
      eventType === 'portalHint' ||
      eventType === 'shadowFirst' ||
      eventType === 'shadowCross' ||
      eventType.startsWith('puppet') ||
      eventType.startsWith('desk') ||
      eventType === 'waterLink' ||
      eventType === 'wheelLock' ||
      eventType === 'gongOpen' ||
      eventType === 'frameBlock';
    if (!urgent && now - this.lastEventTime < 2600) return;
    this.lastEventTime = now;
    this.cb.onCommentaryEvent?.({ eventType, hintText });
  }

  _spawnParticles(x, y, count, color, upward = true, z = 0.35, bx = 0, by = 0) {
    let spawned = 0;
    for (const p of this.particlePool) {
      if (p.active) continue;
      p.active = true;
      p.life = 0.55 + Math.random() * 0.45;
      p.maxLife = p.life;
      p.baseScale = 0.44 + Math.random() * 0.46;
      p.vx = (Math.random() - 0.5) * 2.8 + bx;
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
    // 揭幕一开始就把屏风排成"三扇"的样子：樊楼先就位到最左那一格，镜头与镇景一起平移同样的距离——
    // 这一帧画面上什么都没动；拉远时樊楼就不会再"滑"过去。另外两扇等楼框露出来才一扇扇立起来
    const ss = this.screenSystem;
    const fan = ss.leaves.get('leaf-fanlou');
    const x0 = ss.assemblyOffsetX + (fan?.curX || 0);
    this.theaterWave = 1;
    this.worldRefs.setTheaterGatesOpen?.(true);
    // 樊楼两侧那对"破框金光门"不要了：画框就是画框
    if (this.worldRefs.theaterGates) this.worldRefs.theaterGates.visible = false;
    ss.syncLayoutTargets(1, true);
    for (const rig of this.grandTheater.outerRigs) {
      rig.mesh.visible = rig.waveRequired <= 1;
    }
    const dx = ss.assemblyOffsetX + (fan?.curX || 0) - x0;
    this.revealShiftX = dx;
    if (this.cameraRef) this.cameraRef.position.x += dx;
    if (this.worldRefs.act0Backdrop) this.worldRefs.act0Backdrop.position.x += dx;
    this.revealShadowWide = false;
    let i = 0;
    for (const [id, leaf] of ss.leaves) {
      if (id === 'leaf-fanlou' || ss.isPocketed(id)) continue;
      leaf.unfold = 0;
      leaf.unfoldDelay = -2.05 - i * 0.12;
      i++;
    }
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
      this._onRiverThawed();
      leaf.cheerTimer = 3.2;
      this.moonPulse = Math.max(this.moonPulse, 1.2);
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

    // 画中人出画：戏活了，戏里的人也想看一回戏
    this._spawnResidentFor(leafId);

    const revivedTotal = Object.values(this.leavesMap).filter((l) => l.revived).length;

    // 剪影出画：这一折里最要紧的那样东西，揭下来变成一件皮影，挂到灯下（下一折的谜要用它）
    this._cutRewardFor(leafId);

    if (this.theaterWave === 1 && leafId === 'leaf-bianhe') {
      // 第一折救活：门外避雪的百姓推门进来；另外两扇屏风展开（机关坊被排在了最右头）
      this.audienceTarget = 22;
      this.theaterWave = 2;
      this.state = 'theater_wave2';
      this.screenSystem.syncLayoutTargets(2);
      this._emitCommentary('leafRevived1', '《汴河虹桥》活了！门外避雪的百姓推门进来了。');
    } else if (revivedTotal === 3) {
      this.audienceTarget = 56;
      this.grandTheater.setVipLanternWarmth(0.65);
      this._emitCommentary('leafRevived2', '二楼包厢暖灯亮了！半场看客站起来叫好！');
    } else if (revivedTotal >= 4) {
      this.audienceTarget = 88;
      this.grandTheater.setVipLanternWarmth(1.0);
      // 先让最后一件影人（龙）剪下来、挂到灯下——四件影人齐了，再四屏合卷
      this.pendingFinale = 3.0;
    }
    this._syncHud();
  }

  _startGrandFinale() {
    this.state = 'finale';
    this.finaleTimer = 0;
    this.shadowPlay.hideAll();
    // 四影亮相：四件影人的彩影一齐落回各自出身的那一折（合卷那一帧会被拷进书房的屏风，留白就照着它挖）
    this.shadowPlay.beginTableau();
    this.cb.onAudio?.('tableau');
    this.dish.onShadow = false;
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


  // ===========================================================================
  // 画里画外 · 影戏
  // ===========================================================================

  /** 新一局的剧场进度 */
  _freshStage() {
    return {
      cloudCut: false, // 祥云从樊楼墙上剪下来、挂到灯下（影戏灯亮）
      bridgeCut: false, // 汴河救活 → 虹桥剪影
      figureCut: false, // 机关坊救活 → 报时木人
      dragonCut: false, // 灯市救活 → 龙
      melting: null, // 热菜落在冰上，冰正在化
      jiguanAwake: false, // 汴河的水流进了机关坊
      waterLinked: false,
      dengshiAwake: false, // 开市锣响了
      dishInWindow: false, // 热菜掉进了樊楼月洞里那幅画（汴河那一扇还收在画里）
      ringPulled: false, // 那幅画被拎出来、排进了屏风（三扇成了四扇）
      plaquesSwapped: false, // 春暖 / 冬寒两块匾对调过了
      riverFlow: -1, // 汴河往哪流：-1 往左淌（拍在左边画框上），+1 掉头往右（流过折缝、流进机关坊）
      riverPhase: 0,
      waterFlowing: false,
      foldedOnce: false,
    };
  }

  /**
   * 抖签：影人猛地往上一抽，站在影上的热菜被颠起来；
   * 抖完半拍里影子"散"着，接不住——想放菜下去，就抖一下再挪开（或者干脆把影人往灯那边退，离影为虚）。
   */
  _flickShadowPuppet(host) {
    const sp = this.shadowPlay;
    if (sp.active === 'figure') return;
    if (!sp.flick()) return;
    host.actionPulse = 1.0;
    this.shadowLandBlock = 0.55;
    this.cb.onAudio?.('shadowFlick');
    if (this.dish.onShadow) {
      this.dish.onShadow = false;
      this.dish.shadowU = null;
      this.dish.vy = 6.0;
      this.dish.launchGrace = 0.2;
    }
  }

  /** 影人的"动作键"：木人 = 手签抬臂（松手落槌）；云 / 桥 = 抖签 */
  _puppetAction(host, down) {
    const sp = this.shadowPlay;
    if (!sp.active) return;
    if (sp.active === 'figure') {
      if (down && !sp.ctl.armHeld) {
        sp.ctl.armHeld = true;
        this.cb.onAudio?.('puppetArmUp');
      } else if (!down && sp.ctl.armHeld) {
        sp.ctl.armHeld = false;
        this.cb.onAudio?.('puppetSwing');
      }
      return;
    }
    if (down) this._flickShadowPuppet(host);
  }

  /** 滚轮：影人进退（往前贴画 = 小而实，往后靠灯 = 大而虚） */
  onWheel(deltaY) {
    if (this.studyFinale?.table?.active) {
      this.studyFinale.table.onWheel(deltaY);
      return;
    }
    if (this.guidePaused || !this.isInTheater()) return;
    const host = this.getCurrentHost();
    if (host?.kind !== 'outerShadowLamp' || !this.shadowPlay.active) return;
    this.shadowPlay.adjustDepth(deltaY > 0 ? 0.14 : -0.14);
    this.cb.onAudio?.('puppetDepth', this.shadowPlay.ctl.k);
  }

  /** 槌头的影子扫过热菜：照着槌的去势把菜打出去（往上撩就往上飞，往下砸就往下走） */
  _malletVsDish(dt) {
    if (this.malletCooldown > 0) this.malletCooldown -= dt;
    const d = this.dish;
    const prev = this.malletPrev;
    const m = d.leafId !== 'outer' ? this.shadowPlay.malletIn(d.leafId) : null;
    if (!m) {
      prev.leafId = null;
      return;
    }
    if (prev.leafId === d.leafId && dt > 0 && this.malletCooldown <= 0 && !d.onHostId && this._isLeafAwake(d.leafId)) {
      const mvx = (m.x - prev.x) / dt;
      const mvy = (m.y - prev.y) / dt;
      const spd = Math.hypot(mvx, mvy);
      if (spd > 6 && Math.hypot(d.x - m.x, d.y - m.y) < m.r + 0.7) {
        const s = THREE.MathUtils.clamp(spd * 0.5, 8, 16.5) / spd;
        d.vx = mvx * s;
        d.vy = Math.max(mvy * s, 4.0);
        d.onShadow = false;
        d.shadowU = null;
        d.launchGrace = 0.3;
        this.shadowLandBlock = 0.35;
        this.malletCooldown = 0.35;
        this.hitstopTimer = 0.045;
        this.cameraShake = Math.max(this.cameraShake, 0.16);
        this.cb.onAudio?.('malletHit');
        const wp = this._getDishWorldPos(this._v5);
        this._spawnParticles(wp.x, wp.y, 12, SONG_PALETTE.gold, false, wp.z + 0.3);
      }
    }
    prev.x = m.x;
    prev.y = m.y;
    prev.leafId = d.leafId;
  }

  /** 顺水漂过接缝：只在汴河已化冻、而且右手边正好排着机关坊（水道口对得上）时才通 */
  _tryWaterCrossing(dir, nextLeafId) {
    if (!this.stage.waterLinked || dir <= 0) return false;
    if (this.dish.leafId !== 'leaf-bianhe' || nextLeafId !== 'leaf-jiguan') return false;
    if (Math.abs(this.dish.y - (BIANHE.RIVER_Y + 0.1)) > 1.3) return false;
    const d = this.dish;
    const wp = this._getDishWorldPos(this._v5);
    d.leafId = 'leaf-jiguan';
    d.x = -11.1;
    d.y = this.waterLink?.inletY ?? BIANHE.RIVER_Y + 0.1;
    d.vx = Math.max(2.5, Math.abs(d.vx));
    d.vy = 0;
    d.underwater = false;
    d.onWater = true;
    this.cb.onAudio?.('waterCross');
    this._spawnParticles(wp.x, wp.y, 14, 0xd8f4ff, true, wp.z + 0.4);
    this.borderFlash = Math.max(this.borderFlash, 0.45);
    return true;
  }

  /** 这一折戏屏"醒着"吗（解锁且不在霜封里）——只有醒着的画，影子落上去才成墨 */
  _isLeafAwake(leafId) {
    if (!this.screenSystem.isLeafUnlocked(leafId, this.theaterWave)) return false;
    // 机关坊要等汴河的水流进来才转得动；灯市要等开市那一声锣
    if (leafId === 'leaf-jiguan') return Boolean(this.stage?.jiguanAwake);
    if (leafId === 'leaf-dengshi') return Boolean(this.stage?.dengshiAwake);
    return true;
  }

  _updateShadowPlay(dt) {
    const lamp = this.vessels.find((v) => v.id === 'rig-shadowlamp');
    if (!lamp) return;
    const sp = this.shadowPlay;
    const active = this.theaterWave >= 1 && lamp.mesh.visible && (this.isInTheater() || this.state === 'dragon') && Boolean(sp.active);
    const possessed = this.currentHostId === lamp.id;
    const pressHold = this.puppetPress && this.puppetPress.other && !this.puppetPress.moved;
    if (possessed && sp.ctl.dragging && this.mouseActive && !pressHold) {
      const off = this.puppetGrabOffset || { x: 0, y: 0 };
      const mp = this._mouseOnPlane(sp.zP ?? 0, this._v5);
      sp.setTarget(mp.x + off.x, mp.y + off.y);
    }
    // （对位吸附改成了"档"：虹桥对轮时由影戏台把影子整个落进那一档，见 _updateStageMechanics）
    sp.highlight = sp.ctl.dragging || Boolean(this._puppetUnderMouse(true)) ? 1 : 0;
    sp.update(dt, { active, possessed, elapsed: this.elapsed, isLeafAwake: (id) => this._isLeafAwake(id) });
    // 兜菜：提着签子（鼠标拖 / WASD 推）把实影送到菜底下，菜就站上去——不用先把菜抛起来再赌落点
    {
      const d = this.dish;
      const steering = sp.ctl.dragging || this.keys.has('KeyW') || this.keys.has('KeyA') || this.keys.has('KeyS') || this.keys.has('KeyD') ||
        this.keys.has('ArrowUp') || this.keys.has('ArrowDown') || this.keys.has('ArrowLeft') || this.keys.has('ArrowRight');
      if (
        active && possessed && steering && this.isInTheater() && !d.onShadow && d.leafId !== 'outer' &&
        !(d.launchGrace > 0) && !(this.shadowLandBlock > 0) && !this.portalDive && !this.jiguanWheel?.carry && !d.underwater &&
        sp.scoop(d)
      ) {
        d.onHostId = null;
        d.onWater = false;
        this.dishSquash = Math.min(this.dishSquash, 0.8);
        this.cb.onAudio?.('shadowLand');
        const wp = this._getDishWorldPos(this._v5);
        this._spawnParticles(wp.x, wp.y - 0.2, 8, 0xcfd6ff, false, wp.z + 0.3);
        if (!this.shadowRideAnnounced) {
          this.shadowRideAnnounced = true;
          this._emitCommentary('shadowRide', '热菜踩着一朵影子云站住了！');
        }
      }
    }
    // 槌头的影子打中画里的锣 / 钟 / 热菜
    for (const h of sp.hits) h.target.onHit?.(h);
    this._malletVsDish(dt);
    const ud = lamp.mesh.userData;
    if (ud.puppetGroup) ud.puppetGroup.visible = false;
    if (!lamp.mesh.visible) return;
    const tgt = sp.beamTarget;
    const dir = this._v6.set(tgt.x - lamp.wx, tgt.y - lamp.wy, tgt.z - lamp.wz);
    const len = dir.length() || 1;
    dir.divideScalar(len);
    ud.beam.quaternion.setFromUnitVectors(this._beamDown, dir);
    const r = Math.max(1.0, (PUPPETS[sp.active]?.w || 2) * 0.5 * sp.k);
    ud.beam.scale.set(r, len, r);
    ud.beam.material.opacity = active ? (possessed ? 0.075 : 0.04) : 0;
    ud.lampLight.intensity = active ? 2.3 + Math.sin(this.elapsed * 11) * 0.25 + Math.sin(this.elapsed * 23) * 0.12 : 0.25;
    if (ud.silk) ud.silk.material.emissiveIntensity = active ? 0.95 : 0.12;
  }

  /** 站在影子上：随影平移、随影缩放；越过画框接缝就换到隔壁那折（影不受框） */
  _rideShadow(dt) {
    const d = this.dish;
    const ok = this.shadowPlay.ride(d, dt, {
      canEnter: (id) => this.screenSystem.isLeafUnlocked(id, this.theaterWave) && this._isLeafAwake(id),
      onCross: (wp, nextId) => this._onShadowCross(wp, nextId),
      // 影寒：影子里没有光，凉得比别处快
      cool: (step) => {
        d.temp = Math.max(0, d.temp - 0.9 * step);
      },
    });
    if (ok && this.isInTheater() && d.temp < 10) {
      d.onShadow = false;
      this._respawnInTheater('影子里待太久，热菜凉透了！');
      return true;
    }
    if (ok && d.leafId === 'leaf-dengshi') {
      // 骑着影子从灯边擦过，也点得着（菜是热的）
      const dl = this.leavesMap['leaf-dengshi'];
      if (this.stage.dengshiAwake && d.temp >= 38) {
        for (const fl of dl.fishLanterns) {
          if (!fl.lit && Math.hypot(d.x - fl.lx, d.y - fl.ly) < 1.9) this._igniteFishLantern(fl, 0);
        }
      }
      this._checkDengshiEye();
    }
    // 骑着影子贴着冰面走：冰从菜底下化开
    if (ok && d.leafId === 'leaf-bianhe') this._checkIceMelt();
    return ok;
  }

  /** （旧版：热菜贴着冰面化冰）冰现在只认"春暖"那块匾 */
  _checkIceMelt() {
    return;
    const d = this.dish;
    const b = this.leavesMap['leaf-bianhe'];
    if (!b || b.riverThawed || this.stage.melting || d.temp < 45) return;
    // 钻到桥面底下、拱券外侧（离冰面一臂之内）：热气烘得到冰
    if (d.y < Math.min(BIANHE.RIVER_Y + 3.0, bianheDeckY(d.x) - 0.35) && Math.abs(d.x) > BIANHE.R_OUT - 0.4) {
      this.stage.melting = { t: 0, x: d.x };
      this.cb.onAudio?.('iceCrack');
    }
  }

  /** 每帧：两折之间的水、机关坊的轮、灯市的锣、虹桥影子对轮、无字导演 */
  _updateStageMechanics(dt) {
    const ss = this.screenSystem;
    const st = this.stage;
    const b = this.leavesMap['leaf-bianhe'];
    const jg = this.leavesMap['leaf-jiguan'];
    const inPlay = this.isInTheater() || this.state === 'dragon';
    // —— 水：汴河活了、右手边紧挨着机关坊、两扇之间的合页折了起来（两扇画的边在折缝里接上，机关坊的木渠比河面低，水就往那边去） ——
    // 合页只有这一处：汴河活了才亮出来；水一通就锁住（不让人一不小心又把河掐断）
    ss.foldEnabled = Boolean(b?.revived) && inPlay;
    ss.foldLocked = Boolean(st.waterLinked);
    const rightId = ss.isPocketed('leaf-bianhe') ? null : ss.neighborOf('leaf-bianhe', 1, this.theaterWave);
    const hRight = rightId ? ss.hingeBetween('leaf-bianhe', rightId) : -1;
    const foldedRight = hRight >= 0 && ss.hinges[hRight] && ss.hingeFoldT[hRight] > 0.8;
    const settled = (() => {
      const lf = ss.leaves.get('leaf-jiguan');
      const lb = ss.leaves.get('leaf-bianhe');
      return lf && lb && !lf.dragging && !lb.dragging && Math.abs(lf.curX - lf.targetX) < 0.5 && Math.abs(lb.curX - lb.targetX) < 0.5;
    })();
    const thawed = Boolean(b?.riverThawed);
    const flowing = inPlay && Boolean(b?.revived) && rightId === 'leaf-jiguan' && foldedRight && settled;
    st.waterFlowing = flowing && st.riverFlow > 0.55;
    // 河往哪流：化冻后一直往左淌（拍在左边画框上）；活了、又往右折了，才掉头往右
    const wantFlow = Boolean(b?.revived) && foldedRight ? 1 : -1;
    const prevFlow = st.riverFlow;
    st.riverFlow += (wantFlow - st.riverFlow) * Math.min(1, dt * 1.15);
    if (thawed && prevFlow < 0 && st.riverFlow >= 0) this._onRiverTurn();
    st.riverPhase += st.riverFlow * 1.7 * dt;
    if (b?.waterMat?.uniforms.uPhase) {
      b.waterMat.uniforms.uPhase.value = st.riverPhase;
      b.waterMat.uniforms.uFlow.value = st.riverFlow;
    }
    if (st.waterFlowing && !st.waterLinked) this._onWaterLinked();
    this.jiguanWheel.setLinked(st.waterFlowing || (st.waterLinked && this.state === 'finale'));
    const a = ss.leafToWorld('leaf-bianhe', 11.9, BIANHE.RIVER_Y + 0.05, 0.3, this._v5);
    const c = ss.leafToWorld('leaf-jiguan', -11.9, WHEEL.inletY - 0.05, 0.3, this._v6);
    this.aqueduct.update(dt, a, c, flowing && st.riverFlow > 0.2, this.elapsed);
    // 水拍在画框上溅水花（告诉你"水想往那边去"）；流过折缝时，缝里一直翻白沫、水珠往机关坊那边甩
    if (inPlay && thawed && !ss.isPocketed('leaf-bianhe')) {
      if (st.riverFlow < -0.3 && Math.random() < 0.14) {
        const l = ss.leafToWorld('leaf-bianhe', -11.6, BIANHE.RIVER_Y + 0.25, 0.7, this._v4);
        this._spawnParticles(l.x + 0.25, l.y, 1, 0xd8f4ff, true, l.z);
      } else if (st.riverFlow > 0.3 && !flowing && Math.random() < 0.14) {
        this._spawnParticles(a.x - 0.2, a.y + 0.2, 1, 0xd8f4ff, true, a.z + 0.4);
      } else if (flowing && st.riverFlow > 0.2) {
        const mx = (a.x + c.x) / 2;
        const my = (a.y + c.y) / 2;
        const mz = Math.max(a.z, c.z) + 0.6;
        if (Math.random() < 0.45) this._spawnParticles(mx, my + 0.25, 1, 0xeaf9ff, true, mz);
        if (Math.random() < 0.35) {
          const dir = Math.sign(c.x - a.x) || 1;
          this._spawnDrift(mx + (Math.random() - 0.5) * 0.6, my + 0.3, mz, 0xd8f4ff, dir * (1.2 + Math.random() * 1.6), 0.8 + Math.random() * 1.2, 0.7, 0.2);
        }
      }
    }
    // —— 枢轮：满一壶走一格；每走四格，轮子经天衡带动报时木人敲一回钟（两响）——不用玩家动手 ——
    if (this.jiguanWheel.update(dt, this.elapsed)) {
      this.cb.onAudio?.('wheelTick');
      this.wheelSteps = (this.wheelSteps || 0) + 1;
      if (this.wheelSteps === 1) this._emitCommentary('wheelTick', '');
      if (this.wheelSteps % 4 === 0 && !jg.revived) {
        this._autoChime();
        if (this.wheelSteps === 4) this._emitCommentary('chimeResonance', '');
      }
    }
    if (this.pendingChime2 > 0) {
      this.pendingChime2 -= dt;
      if (this.pendingChime2 <= 0) this._autoChime(true);
    }
    // —— 虹桥影子对上缺着的那半圈（靠近了会被"吸"过去：位置、远近都离散成一个对的档） ——
    const wheelWants = inPlay && st.waterLinked && !this.jiguanWheel.complete && this.shadowPlay.has('bridge');
    // 机关坊画上那道"打稿线"：缺着的上半圈连着一整座虹桥的轮廓（水一到就显出来——缺的就是它）
    this.jiguanWheel.setDraft?.(wheelWants, this.shadowPlay.snapped ? 1 : this.archNear || 0);
    if (wheelWants && this.shadowPlay.active === 'bridge' && !this.shadowPlay.acquiring) {
      const sp = this.shadowPlay;
      const info = sp.getPlatform('leaf-jiguan');
      const m = this.jiguanWheel.matchArch(info, true);
      const vis = Boolean(info && info.visible);
      this.archNear = vis ? THREE.MathUtils.clamp(1 - m.d / 6, 0, 1) : 0;
      this.jiguanWheel.setNear?.(sp.snapped ? 1 : this.archNear);
      // 《画中世界》式的"档"：桥洞一靠近那半圈，整座桥影就落进那一档——位置、大小一步到位
      if (vis && !sp.snapped && m.d < 3.2) {
        sp.engageSnap({ ...this._solveArchPose(), release: 4.6 });
        this.cb.onAudio?.('puppetSnap');
        this.cameraShake = Math.max(this.cameraShake, 0.06);
      } else if (sp.snapped) {
        // 每帧按灯此刻的位置再校一次（屏风折着时投影面是斜的，灯一挪落点就变）
        sp.updateSnapPose(this._solveArchPose());
      }
      this.archMatchT = sp.snapped && m.ok ? this.archMatchT + dt : 0;
      if (this.archMatchT > 0.32) this._onWheelComplete();
    } else {
      if (this.shadowPlay.snapped) this.shadowPlay.releaseSnap(false);
      this.jiguanWheel.setNear?.(0);
      this.archNear = 0;
      this.archMatchT = 0;
    }
    // —— 开市锣 ——
    this.gong.invite = !st.dengshiAwake && this.shadowPlay.has('figure') ? 1 : 0;
    this.gong.update(dt, this.elapsed);
    // —— 无字导演 ——
    this.stageDirector.update(dt, this.isInTheater() && !this.guidePaused && !this.portalDive);
    this.grandTheater.setGaze?.(this.stageDirector.gaze);
  }

  /** 虹桥影子"严丝合缝"落在枢轮上的那一档：桥洞圆心 = 轮心、桥洞半径 = 轮半径（返回影戏台要的影心目标与远近） */
  _solveArchPose() {
    const sp = this.shadowPlay;
    const ss = this.screenSystem;
    const leaf = ss.leaves.get('leaf-jiguan');
    const def = PUPPETS.bridge;
    const swT = WHEEL.R / 0.289;
    const shT = (swT * def.h) / def.w;
    const zLocal = -0.22;
    const L = sp._L;
    const Q = ss.leafToWorld('leaf-jiguan', WHEEL.cx, WHEEL.cy + 0.48 * shT, zLocal, this._v4);
    const zPlane = leaf.curZ + zLocal;
    // 影戏台按"手下那一层"定远近：影心落在 Q；影子宽要正好 swT（屏风折着时按折角补一点）
    const k = (swT / def.w) * ((L.z - Q.z) / Math.max(0.5, L.z - zPlane));
    return { x: Q.x, y: Q.y, k };
  }

  /** 汴河的水第一次流进机关坊：机关坊醒了（可半个轮子还转不动） */
  _onWaterLinked() {
    const st = this.stage;
    st.waterLinked = true;
    st.jiguanAwake = true;
    this.cb.onAudio?.('waterLink');
    this.borderFlash = Math.max(this.borderFlash, 0.6);
    this.cheerBoost = Math.max(this.cheerBoost, 0.6);
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.05);
    const p = this.screenSystem.leafToWorld('leaf-jiguan', -11.6, WHEEL.inletY, 0.6, new THREE.Vector3());
    this._spawnParticles(p.x, p.y + 0.3, 22, 0xd8f4ff, true, p.z);
    this._emitCommentary('waterLink', '汴河的水，顺着画框流进了机关坊。');
  }

  /** 虹桥的影子补上了枢轮缺着的上半圈：一轮明月，成了一轮水轮 */
  _onWheelComplete() {
    const jg = this.leavesMap['leaf-jiguan'];
    // 咔：影子不偏不倚落在那一档上，桥洞那一弧"长"成轮子的上半圈
    this.shadowPlay.releaseSnap(false);
    if (this.shadowPlay.getPlatform('leaf-jiguan')) this.shadowPlay.lockFlash?.('leaf-jiguan');
    this.jiguanWheel.completeWheel();
    // 桥把它的"月"给了轮：过一会儿影人自己换回祥云（灯下那片虹桥升回挂架）
    if (this.shadowPlay.has('cloud')) this.pendingPuppetSwap = { id: 'cloud', t: 1.1 };
    jg.gearActivated = true;
    if (jg.gearThreadMat) {
      jg.gearThreadMat.color.setHex(0xffdf7a);
      jg.gearThreadMat.emissive.setHex(0xff9b29);
    }
    if (jg.gearSealMat) {
      jg.gearSealMat.color.setHex(0xffe082);
      jg.gearSealMat.emissive.setHex(0xff9b29);
      jg.gearSealMat.emissiveIntensity = 1.2;
    }
    this._checkJiguanCoreUnlock(jg);
    this.hitstopTimer = 0.09;
    this.cameraShake = Math.max(this.cameraShake, 0.32);
    this.borderFlash = 1.0;
    this.cheerBoost = 1.0;
    this.cb.onAudio?.('wheelLock');
    const p = this.screenSystem.leafToWorld('leaf-jiguan', WHEEL.cx, WHEEL.cy + WHEEL.R * 0.6, 0.8, new THREE.Vector3());
    this._spawnParticles(p.x, p.y, 26, SONG_PALETTE.gold, false, p.z);
    this._emitCommentary('wheelLock', '桥洞那一弧，正好补上了水轮的上半圈。');
  }

  /** 报时：轮子带着木人敲编钟（第二响紧跟第一响，凑成"共振"） */
  _autoChime(second = false) {
    const host = this.vessels.find((v) => v.id === 'jiguan-chimes');
    if (!host) return;
    const saved = this.actionCooldown;
    this.actionCooldown = 0;
    if (!second) host.lastStrikeTime = -10;
    this._triggerChimeStrike(host);
    this.actionCooldown = Math.max(saved, 0);
    if (!second) this.pendingChime2 = 0.36;
  }

  _onWheelCatch() {
    this.cb.onAudio?.('bucketCatch');
    const p = this._getDishWorldPos(this._v5);
    this._spawnParticles(p.x, p.y, 8, 0xd8f4ff, true, p.z + 0.3);
  }

  _onWheelDump() {
    this.cb.onAudio?.('bucketTip');
    const p = this._getDishWorldPos(this._v5);
    this._spawnParticles(p.x, p.y, 10, 0xd8f4ff, false, p.z + 0.3);
  }

  /** 木人影子的槌敲响了灯市的开市锣 */
  _onGongHit(h) {
    const first = this.gong.hit(Math.min(1.6, 0.6 + (h.speed || 8) / 14));
    this.cb.onAudio?.('gongStrike', first ? 1 : 0);
    this.cameraShake = Math.max(this.cameraShake, first ? 0.4 : 0.18);
    this.hitstopTimer = Math.max(this.hitstopTimer, first ? 0.08 : 0.03);
    const p = this.screenSystem.leafToWorld('leaf-dengshi', this.gong.center.x, this.gong.center.y, 0.8, new THREE.Vector3());
    this._spawnParticles(p.x, p.y, first ? 26 : 10, SONG_PALETTE.gold, false, p.z);
    if (first && !this.stage.dengshiAwake) {
      this.stage.dengshiAwake = true;
      this.borderFlash = 1.0;
      this.cheerBoost = 1.0;
      const ds = this.leavesMap['leaf-dengshi'];
      if (ds?.warmLight) ds.warmLight.intensity = Math.max(ds.warmLight.intensity, 2.4);
      this._emitCommentary('gongOpen', '咣——开市了！');
    }
  }

  /** 从上往下落到影子上：站住 */
  _tryLandOnShadow() {
    const d = this.dish;
    if (d.onShadow || d.launchGrace > 0 || d.leafId === 'outer' || this.shadowLandBlock > 0) return false;
    const impact = -d.vy;
    if (!this.shadowPlay.tryLand(d)) return false;
    d.onWater = false;
    this.dishSquash = Math.min(this.dishSquash, impact > 6 ? 0.62 : 0.78);
    this.cb.onAudio?.('shadowLand');
    if (!this.shadowRideAnnounced) {
      this.shadowRideAnnounced = true;
      this._emitCommentary('shadowRide', '热菜踩着一朵影子云站住了！');
    }
    return true;
  }

  /** 把某件影人从画里"剪"下来：从 (leafId, lx, ly) 处揭起一片剪影，飞到灯下 */
  _cutPuppet(id, leafId, lx, ly, fromW, onDone) {
    const wp = this.screenSystem.leafToWorld(leafId, lx, ly, 0.6, new THREE.Vector3());
    this.cb.onAudio?.('puppetCut');
    this._spawnParticles(wp.x, wp.y, 22, SONG_PALETTE.gold, false, wp.z + 0.4);
    this.cheerBoost = Math.max(this.cheerBoost, 0.6);
    this.shadowPlay.playAcquire(id, wp, fromW, () => {
      this.cb.onAudio?.('puppetHang');
      const lampWp = this._getVesselWorldPos(this.vessels.find((v) => v.id === 'rig-shadowlamp'), this._v5);
      this._spawnParticles(lampWp.x, lampWp.y - 2, 16, SONG_PALETTE.gold, true, lampWp.z);
      onDone?.();
    });
  }

  /** 每折救活后剪下的影人 */
  _cutRewardFor(leafId) {
    const st = this.stage;
    if (leafId === 'leaf-bianhe' && !st.bridgeCut) {
      st.bridgeCut = true;
      this._cutPuppet('bridge', 'leaf-bianhe', 0, 6.4, 14.0, () => this._emitCommentary('puppetBridge', '虹桥的影子被剪了下来，挂到了灯下。'));
    } else if (leafId === 'leaf-jiguan' && !st.figureCut) {
      st.figureCut = true;
      this._cutPuppet('figure', 'leaf-jiguan', 2.6, 3.4, 2.6, () => this._emitCommentary('puppetFigure', '报时木人的影子也挂到了灯下——它手里有槌。'));
    } else if (leafId === 'leaf-dengshi' && !st.dragonCut) {
      st.dragonCut = true;
      this._cutPuppet('dragon', 'leaf-dengshi', 4.2, 17.6, 7.0);
    }
  }

  /** 揭幕后：樊楼墙上的祥云剪下来，影戏灯亮起；影子先落在樊楼里热菜身旁 */
  _beginCloudCut() {
    if (this.stage.cloudCut) return;
    this.stage.cloudCut = true;
    const p = this.cloudPanel.position;
    this._cutPuppet('cloud', 'leaf-fanlou', p.x, p.y, PUPPETS.cloud.w * 1.15, () => {
      // 影子落在热菜左下方一点：看得见、够得着
      const dw = this._getDishWorldPos(this._v5);
      this.shadowPlay.setTarget(dw.x - 3.2, dw.y - 2.6);
      this.shadowPlay.state.sx = dw.x - 3.2;
      this.shadowPlay.state.sy = dw.y + 4;
      this._emitCommentary('shadowFirst', '灯在画外，影在画里——影子落进画中，就是一笔浓墨。');
    });
    // 墙上只留下一圈淡淡的空白（剪走了）
    this.cloudPanel.material.opacity = 0.16;
  }

  // ===========================================================================
  // 月洞里的那幅画 · 春暖冬寒（第一折 → 第二折）
  // ===========================================================================

  /** 每帧：月洞里那幅画、两块匾、两边换季 */
  _updateMoonWindowAndPlaques(dt, camera) {
    const mw = this.moonWindow;
    if (!mw) return;
    const ev = mw.update(dt, camera);
    if (ev === 'absorbed') this._onDishIntoPainting();
    else if (ev === 'inserted') this._onPaintingInserted();
    const pev = this.plaques.update(dt);
    if (pev === 'swapped') this._onPlaquesSwapped();
    this._updateSeasons(dt);
  }

  _resetDishTrail() {
    if (!this.dishTrail) return;
    this.dishTrail.count = 0;
    this.dishTrail.fade = 0;
    this.dishTrail.mesh.visible = false;
  }

  /** 热菜缩进了月洞里的画：它其实落进了汴河（那一整扇还收在画里） */
  _onDishIntoPainting() {
    const d = this.dish;
    this.dishAbsorbing = false;
    this.stage.dishInWindow = true;
    Object.assign(d, { leafId: 'leaf-bianhe', x: MOON_ARRIVAL.x, y: MOON_ARRIVAL.y, vx: 0, vy: 0, onHostId: null, onShadow: false, shadowU: null, underwater: false, onWater: false, launchGrace: 0 });
    d.temp = Math.max(d.temp, 90);
    this.dishMesh.scale.setScalar(1);
    this._resetDishTrail();
    this.cheerBoost = Math.max(this.cheerBoost, 0.7);
    this.borderFlash = Math.max(this.borderFlash, 0.45);
    this.cb.onAudio?.('moonWindowAlive');
    this._emitCommentary('moonWindowEnter', '');
  }

  /** 画撑满了让开的那道缝：汴河真身排进屏风——三扇成了四扇 */
  _onPaintingInserted() {
    const ss = this.screenSystem;
    ss.insertPocketed(this.theaterWave);
    this.stage.ringPulled = true;
    this._resetDishTrail();
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.05);
    this.cameraShake = Math.max(this.cameraShake, 0.32);
    this.borderFlash = 1.0;
    this.cheerBoost = 1.0;
    this.audienceTarget = Math.max(this.audienceTarget, 8);
    this.cb.onAudio?.('leafInserted');
    const p = ss.leafToWorld('leaf-bianhe', 0, 11, 2.6, new THREE.Vector3());
    this._spawnParticles(p.x, p.y, 30, SONG_PALETTE.gold, false, p.z);
    this.plaques.setLive(true);
    this._emitCommentary('leafInserted', '');
    this._syncHud();
  }

  /** 春暖挂到了汴河、冬寒挂进了樊楼 */
  _onPlaquesSwapped() {
    this.stage.plaquesSwapped = true;
    this.cb.onAudio?.('plaqueSwap');
    this.cameraShake = Math.max(this.cameraShake, 0.22);
    this.borderFlash = Math.max(this.borderFlash, 0.75);
    this.cheerBoost = Math.max(this.cheerBoost, 0.85);
    this.springThawT = 0.0001;
    this.springCrack = false;
    this.fanlouWinter = 0.0001;
    this._emitCommentary('plaqueSwap', '');
  }

  /** 一粒会飘的粒子（雪 / 花瓣）：自己给速度与寿命 */
  _spawnDrift(x, y, z, color, vx, vy, life = 1.6, scale = 0.32) {
    for (const p of this.particlePool) {
      if (p.active) continue;
      p.active = true;
      p.life = life;
      p.maxLife = life;
      p.baseScale = scale;
      p.vx = vx;
      p.vy = vy;
      p.sprite.position.set(x, y, z);
      p.sprite.material.color.setHex(color);
      p.sprite.material.opacity = 0.8;
      p.sprite.visible = true;
      return true;
    }
    return false;
  }

  /** 换季：汴河从桥心化开、开花；樊楼落一阵小雪 */
  _updateSeasons(dt) {
    const ss = this.screenSystem;
    const b = this.leavesMap['leaf-bianhe'];
    if (this.springThawT > 0) {
      this.springThawT += dt;
      const t = this.springThawT;
      const r = Math.min(12.5, t * 10);
      // 冰从桥心（春暖挂着的地方）往两边化开：白汽一路冒过去
      if (t < 1.6 && Math.random() < 0.85) {
        const side = Math.random() < 0.5 ? -1 : 1;
        const wp = ss.leafToWorld('leaf-bianhe', side * r * (0.6 + Math.random() * 0.4), BIANHE.RIVER_Y + 0.5, 0.9, this._v6);
        this._spawnParticles(wp.x, wp.y, 1, 0xf4f8ff, true, wp.z);
      }
      if (t > 0.2 && !this.springCrack) {
        this.springCrack = true;
        this.cb.onAudio?.('iceCrack');
      }
      if (t > 0.85 && b && !b.riverThawed) {
        const boat = this.vessels.find((v) => v.id === 'bianhe-boat');
        if (boat?.frozen) this._thawSailBoat(boat);
        else this._onRiverThawed();
      }
      // 春：两岸开出花来，花瓣飘几秒
      if (t > 0.6 && t < 4.2 && Math.random() < 0.5) {
        const x = (Math.random() < 0.5 ? -9.0 : 8.6) + (Math.random() - 0.5) * 3;
        const wp = ss.leafToWorld('leaf-bianhe', x, 8.5 + Math.random() * 3, 0.8, this._v6);
        this._spawnDrift(wp.x, wp.y, wp.z, Math.random() < 0.6 ? 0xf7a7bd : 0xfff1c4, 0.6 + Math.random() * 0.8, -0.6 - Math.random() * 0.6, 2.2, 0.28);
      }
      if (b?.warmLight) b.warmLight.intensity += (2.6 - b.warmLight.intensity) * Math.min(1, dt * 1.5);
      if (t > 4.5) this.springThawT = 0;
    }
    if (this.fanlouWinter > 0) {
      this.fanlouWinter += dt;
      const t = this.fanlouWinter;
      // 冬寒挂进了樊楼：三楼里落一阵小雪（樊楼有灶火，雪落一阵就停）
      if (t < 9 && Math.random() < (t < 2 ? 0.9 : 0.4)) {
        const wp = ss.leafToWorld('leaf-fanlou', (Math.random() - 0.5) * 22, 21.2, 1.4 + Math.random(), this._v6);
        this._spawnDrift(wp.x, wp.y, wp.z, 0xffffff, (Math.random() - 0.5) * 0.6, -1.2 - Math.random() * 0.8, 3.2, 0.22);
      }
      if (t > 9) this.fanlouWinter = -1;
    }
  }

  /** 屏风一折，河掉了个头：往折缝那边流 */
  _onRiverTurn() {
    this.cb.onAudio?.('riverTurn');
    this.borderFlash = Math.max(this.borderFlash, 0.35);
    const p = this.screenSystem.leafToWorld('leaf-bianhe', 8, BIANHE.RIVER_Y + 0.4, 0.9, new THREE.Vector3());
    this._spawnParticles(p.x, p.y, 12, 0xd8f4ff, false, p.z);
    this._emitCommentary('riverTurn', '');
  }

  /** 东西顺着折缝过到隔壁那折 */
  _onFoldCross(worldPos) {
    this.borderFlash = Math.max(this.borderFlash, 0.4);
    this.cb.onAudio?.('shadowCross');
    this._spawnParticles(worldPos.x, worldPos.y, 10, SONG_PALETTE.gold, false, worldPos.z + 0.3);
  }

  _onShadowCross(worldPos, nextLeafId) {
    this.borderFlash = Math.max(this.borderFlash, 0.5);
    this.cb.onAudio?.('shadowCross');
    this._spawnParticles(worldPos.x, worldPos.y, 10, 0xcfd6ff, false, worldPos.z + 0.4);
    this._emitCommentary('shadowCross', `影子不认画框！一朵影云把热菜捎进了【${this.leavesMap[nextLeafId].title}】！`);
  }

  // ===========================================================================
  // 画里画外 · 镜花水月（汴河虹桥）
  // ===========================================================================

  _updateBianheVisuals(dt) {
    const b = this.leavesMap['leaf-bianhe'];
    if (!b) return;
    const t = this.elapsed;
    // 冰从热菜底下化开：先冒一阵白汽、咔咔裂几声，再整条河化成水
    const melt = this.stage?.melting;
    if (melt) {
      melt.t += dt;
      if (Math.random() < 0.6) {
        const spread = 0.6 + melt.t * 6;
        const wp = this.screenSystem.leafToWorld('leaf-bianhe', melt.x + (Math.random() - 0.5) * spread, BIANHE.RIVER_Y + 0.55, 0.7, this._v6);
        this._spawnParticles(wp.x, wp.y, 1, 0xf4f8ff, true, wp.z);
      }
      if (melt.t > 0.7) {
        this.stage.melting = null;
        const boat = this.vessels.find((v) => v.id === 'bianhe-boat');
        if (boat?.frozen) this._thawSailBoat(boat);
        else this._onRiverThawed();
      }
    }
    b.waterMat.uniforms.uTime.value = t;
    if (b.riverThawed) {
      b.thawFade = Math.min(1, (b.thawFade || 0) + dt * 0.85);
      const f = b.thawFade;
      b.iceMat.opacity = 0.95 * (1 - f);
      b.iceSheetMesh.visible = f < 0.995;
      b.waterMat.uniforms.uAlpha.value = f;
      b.waterTopMat.opacity = 0.3 * f;
      b.reflectionMat.opacity = 0.9 * f;
      const ringBase = b.revived ? 0.5 + 0.18 * Math.sin(t * 2.6) : 0.3 + 0.3 * (0.5 + 0.5 * Math.sin(t * 3.4));
      b.moonRingMat.opacity = f * ringBase + this.moonPulse * 0.55;
      b.moonDiscMat.opacity = f * (0.07 + 0.04 * Math.sin(t * 1.7)) + this.moonPulse * 0.1;
      b.waterMat.uniforms.uMoon.value = f * (b.revived ? 0.55 : 1.0);
    }
    const boat = this.vessels.find((v) => v.id === 'bianhe-boat');
    if (boat && b.boatReflection) {
      b.boatReflection.position.x = boat.lx;
      b.boatReflection.position.y = boat.ly + (boat.frozen ? 0 : Math.sin(t * 3.0) * 0.08);
    }
    if (b.cheerTimer > 0) b.cheerTimer = Math.max(0, b.cheerTimer - dt);
    for (const w of b.watchers || []) {
      const hop = b.cheerTimer > 0 ? Math.abs(Math.sin(t * 9 + w.userData.phase)) * 0.38 : 0;
      w.position.y = w.userData.baseY + hop;
    }
    if (this.moonPulse > 0) this.moonPulse = Math.max(0, this.moonPulse - dt * 0.5);
    const skyMoon = this.moonPulse + (b.revived ? 0.16 + 0.07 * Math.sin(t * 2) : 0);
    this.grandTheater.setMoonPulse?.(skyMoon);
    if (this.fanlouMoonGlow) this.fanlouMoonGlow.material.opacity = Math.min(0.85, this.moonPulse * 0.62 + (b.revived && this.isInTheater() ? 0.12 : 0));
  }

  /**
   * 汴河虹桥的地形：两岸、冰面 / 水面（打水漂、入水、月引潮汐）、驼峰桥面、石拱。
   * 入月（桥洞或倒影里的月心）：未救活则"过月"救活；已救活则入水中月、出天上月。
   * 返回 true 表示本子步已结束。
   */
  _updateBianheDish(dt) {
    const b = this.leavesMap['leaf-bianhe'];
    const { RIVER_Y, R_IN, R_OUT, DECK_X } = BIANHE;
    const d = this.dish;
    const thawed = Boolean(b.riverThawed);
    const ax = Math.abs(d.x);
    const deck = bianheDeckY(d.x);
    const px = this._prevDishX;
    const py = this._prevDishY;
    const prevDist = Math.hypot(px, py - RIVER_Y);

    if (!d.onHostId) {
      const dist = Math.hypot(d.x, d.y - RIVER_Y);
      const inRing = d.y > RIVER_Y - 0.05 && ax <= R_OUT + 0.2 && dist >= R_IN - 0.3 && d.y < deck - 0.02;
      const inDeckSlab = ax > R_OUT + 0.2 && ax <= DECK_X && d.y < deck - 0.02 && d.y > deck - 0.5;
      if (inRing || inDeckSlab) {
        const prevDeck = bianheDeckY(px);
        if (prevDist < R_IN - 0.28 && py > RIVER_Y - 0.1) {
          // 在月心里撞到拱腹：弹回月心
          const nx = d.x / (dist || 1);
          const ny = (d.y - RIVER_Y) / (dist || 1);
          d.x = nx * (R_IN - 0.34);
          d.y = RIVER_Y + ny * (R_IN - 0.34);
          const vr = d.vx * nx + d.vy * ny;
          if (vr > 0) {
            d.vx -= 1.6 * vr * nx;
            d.vy -= 1.6 * vr * ny;
          }
        } else if (py >= prevDeck - 0.12) {
          const impact = -d.vy;
          d.y = deck + 0.22;
          if (impact > 3.0) this._onDishImpact(impact);
          d.vy = impact > 8 ? impact * 0.2 : 0;
          d.vx *= 0.75;
        } else if (ax > R_OUT + 0.2) {
          d.y = deck - 0.55;
          d.vy = -Math.abs(d.vy) * 0.35;
        } else {
          const sx = d.x >= 0 ? 1 : -1;
          d.x = sx * (R_OUT + 0.3);
          d.vx = sx * Math.abs(d.vx) * 0.4;
        }
      } else if (ax <= DECK_X && d.vy <= 0.5 && d.y <= deck + 0.28 && d.y >= deck - 0.05 && py >= bianheDeckY(px) - 0.05) {
        // 驼峰桥面：站得住，但会顺坡慢慢往下溜
        const impact = -d.vy;
        d.y = deck + 0.22;
        if (impact > 3.0) this._onDishImpact(impact);
        d.vy = 0;
        const slope = (bianheDeckY(d.x + 0.05) - bianheDeckY(d.x - 0.05)) / 0.1;
        d.vx = d.vx * 0.85 - slope * 1.2;
      }
    }

    // 桥两头伸出画框，桥下整条河都是水（或冰）；左右画框由通用的接缝逻辑处理
    if (!thawed) {
      const iceTop = RIVER_Y + 0.42;
      if (d.y < iceTop && d.vy <= 0) {
        const impact = -d.vy;
        d.y = iceTop;
        // （冰不再被热菜烘化：桥额上挂的是"冬寒"，得换成"春暖"）
        if (impact > 3.0) this._onDishImpact(impact);
        d.vy = impact > 10 ? impact * 0.25 : 0;
        d.vx *= 0.995;
      }
      d.underwater = false;
    } else if (!d.onHostId) {
      const surf = RIVER_Y + 0.1;
      if (!d.underwater) {
        if (d.y < surf && d.vy < 0) {
          if (py >= surf - 0.05 && Math.abs(d.vx) > 5.2 && -d.vy < 6.8) {
            // 打水漂：贴着水皮斜甩出去，碰水即弹
            d.y = surf;
            d.vy = Math.abs(d.vy) * 0.55 + 1.6;
            d.vx *= 0.86;
            d.temp = Math.max(0, d.temp - 1.5);
            this.cb.onAudio?.('skip');
            const wp = this._getDishWorldPos(this._v5);
            this._spawnParticles(wp.x, wp.y - 0.2, 5, 0xd8f4ff, false, wp.z + 0.3);
            if (!this.skipHintShown) {
              this.skipHintShown = true;
              this._emitCommentary('stoneSkip', '打水漂！热菜贴着水皮跳了几跳！');
            }
          } else if (-d.vy > 2.4) {
            d.underwater = true;
            d.vy *= 0.35;
            d.vx *= 0.6;
            this.cb.onAudio?.('splash');
            const wp = this._getDishWorldPos(this._v5);
            this._spawnParticles(wp.x, wp.y, 12, 0xd8f4ff, true, wp.z + 0.4);
          } else {
            d.y = surf;
            d.vy = 0;
          }
        } else if (Math.abs(d.y - surf) < 0.16 && Math.abs(d.vy) < 1.2) {
          // 漂在水面：随波轻荡，满月轻轻牵着它往桥边去
          d.y = surf;
          d.vy = 0;
          d.vx *= 0.985;
          d.onWater = true;
          if (!b.revived) {
            d.vx += (d.x > 0 ? -1 : 1) * 2.4 * dt;
            // 满月引潮：漂到桥边，就被潮"拽"下水——从倒影里往月心去（不用玩家动手）
            if (Math.abs(d.x) < R_OUT + 1.7) {
              d.underwater = true;
              d.onWater = false;
              d.vy = -1.6;
              d.vx = d.x > 0 ? -2.2 : 2.2;
              this.cb.onAudio?.('splash');
              const wp = this._getDishWorldPos(this._v5);
              this._spawnParticles(wp.x, wp.y, 10, 0xd8f4ff, true, wp.z + 0.4);
            }
          }
          // 救活之后：河往右流（折向了机关坊）——菜就顺水漂过折缝
          else if (this.stage.waterFlowing) d.vx = Math.min(3.4, d.vx + 3.0 * dt);
          // 河还往左淌：满月轻轻把菜留在月边（不让它漂去撞左边的画框）
          else d.vx += (THREE.MathUtils.clamp((BIANHE.R_OUT + 1.1 - d.x) * 0.6, -1.4, 1.4) - d.vx) * Math.min(1, dt * 1.6);
        } else {
          d.onWater = false;
        }
      }
      if (d.underwater) {
        const g = d.temp < 45 ? 19.5 : 15.2;
        // 浮力略大于重力：慢慢往上浮（月还没活时浮得更慢——让潮先把它横着牵进月心）
        d.vy += (g + (b.revived ? 3.0 : 0.8)) * dt;
        d.vx *= 1 - Math.min(0.9, 2.4 * dt);
        d.vy *= 1 - Math.min(0.9, 2.2 * dt);
        // 月引潮汐：满月把水里的东西往月心牵（潮汐本就是月亮牵出来的）
        const ddx = -d.x;
        const ddy = RIVER_Y - d.y;
        const dm = Math.hypot(ddx, ddy) || 1;
        if (dm < 8.5) {
          const a = 14.0 * (1 - dm / 8.5) + 3.0;
          d.vx += (ddx / dm) * a * dt;
          d.vy += (ddy / dm) * a * dt * 0.5;
        }
        d.temp = Math.max(0, d.temp - 3.2 * dt);
        if (d.y < 0.2) {
          d.y = 0.2;
          d.vy = Math.abs(d.vy) * 0.3;
        }
        if (Math.random() < 0.12) {
          const wp = this._getDishWorldPos(this._v5);
          this._spawnParticles(wp.x, wp.y + 0.3, 1, 0xd8f4ff, true, wp.z + 0.4);
        }
        if (d.y >= RIVER_Y - 0.02 && d.vy > 0) {
          if (Math.abs(d.x) < R_IN - 0.2) {
            // 在月心下浮起：交给下面的入月判定
          } else if (Math.abs(d.x) <= R_OUT + 0.25) {
            // 在拱脚正下方冒头：顶回水里，并顺着潮势往月心里送
            d.y = RIVER_Y - 0.1;
            d.vy = -0.5;
            d.vx += d.x > 0 ? -2.5 : 2.5;
          } else {
            d.underwater = false;
            d.y = surf;
            d.vy = 0;
          }
        }
      }
    }

    if (thawed) {
      const dist = Math.hypot(d.x, d.y - RIVER_Y);
      if (dist < R_IN - 0.28) {
        if (!b.revived) {
          if (d.temp >= 20) {
            this._passMoon();
          } else {
            d.underwater = false;
            d.x = -(R_OUT + 1.3);
            d.y = RIVER_Y + 0.1;
            d.vx = -1.5;
            d.vy = 0;
            this._emitCommentary('moonCold', '菜凉了，月不肯收——先回灶上暖一暖！');
          }
          return true;
        }
        // 月已经活了：不再是门，只把菜轻轻托回水面（"千江一月"那道跨画的门已拆）
        if (d.underwater) {
          d.underwater = false;
          d.y = RIVER_Y + 0.1;
          d.vy = 0.8;
          d.vx = d.x >= 0 ? 1.6 : -1.6;
          this.moonPulse = Math.max(this.moonPulse, 0.6);
        }
      }
    }
    return false;
  }

  /** 过月：热菜从倒影里钻进月心，再从月边浮出水面 —— 这一折活了 */
  _passMoon() {
    const d = this.dish;
    d.underwater = false;
    d.x = BIANHE.R_OUT + 1.1;
    d.y = BIANHE.RIVER_Y + 0.1;
    d.vx = 0.6;
    d.vy = 0;
    d.onWater = true;
    this.moonPortalCooldown = 3.0;
    const c = this.screenSystem.leafToWorld('leaf-bianhe', 0, BIANHE.RIVER_Y, 1.2, new THREE.Vector3());
    this._spawnParticles(c.x, c.y, 24, 0xfff1c6, true, c.z);
    this.cb.onAudio?.('moonPortal');
    this._reviveLeaf('leaf-bianhe');
  }

  /** 千江一月：入水中月，出天上月（天幕壁画里那一轮） */
  _enterMoonPortal() {
    const d = this.dish;
    const mw = this.grandTheater.moonWorld;
    const from = this.screenSystem.leafToWorld('leaf-bianhe', 0, BIANHE.RIVER_Y, 1.2, new THREE.Vector3());
    this._spawnParticles(from.x, from.y, 16, 0xfff1c6, true, from.z);
    d.leafId = 'outer';
    d.x = mw.x - 1.6;
    d.y = mw.y - 2.4;
    d.vx = -3.2;
    d.vy = -0.5;
    d.onHostId = null;
    d.onShadow = false;
    d.underwater = false;
    this.moonPortalCooldown = 2.6;
    this.moonPulse = 1.3;
    this.hitstopTimer = 0.05;
    this.borderFlash = Math.max(this.borderFlash, 0.8);
    this.cb.onAudio?.('moonPortal');
    this._spawnParticles(d.x, d.y, 18, 0xfff1c6, false, 0.6);
    this._emitCommentary('moonPortal', '一头扎进水中月，竟从天幕的月亮里掉了出来！');
  }

  // ===========================================================================
  // 画里画外 · 画龙点睛
  // ===========================================================================

  _checkDengshiEye() {
    const leaf = this.leavesMap['leaf-dengshi'];
    if (!leaf || leaf.eyeDotted || !leaf.goalLocal || this.dish.leafId !== 'leaf-dengshi') return false;
    const dGoal = Math.hypot(this.dish.x - leaf.goalLocal.lx, this.dish.y - leaf.goalLocal.ly);
    if (dGoal < leaf.goalLocal.radius) {
      this._tryDotDragonEye(leaf);
      return leaf.eyeDotted;
    }
    return false;
  }

  /** 先有气韵、后点睛；点睛之笔，贵轻不贵重 */
  _tryDotDragonEye(leaf) {
    if (leaf.eyeDotted || this.state !== 'theater_wave2') return;
    const d = this.dish;
    if (!this.stage.dengshiAwake) return;
    if (leaf.litCount < 8) {
      if (this.eyeHintTimer <= 0) {
        this.eyeHintTimer = 3.5;
        this._emitCommentary('eyeLocked', '龙身还没亮，先点满八盏鱼龙灯给它些气韵！');
      }
      if (!d.onShadow) {
        d.vx = d.x < leaf.goalLocal.lx ? -3.0 : 3.0;
        d.vy = 3.0;
      }
      return;
    }
    const speed = Math.hypot(d.vx, d.vy);
    if (!d.onShadow && !d.onHostId && speed > 7.5) {
      d.vx = -d.vx * 0.45 + (d.x < leaf.goalLocal.lx ? -1.5 : 1.5);
      d.vy = Math.abs(d.vy) * 0.35 + 2.0;
      this.cb.onAudio?.('land');
      if (this.eyeHintTimer <= 0) {
        this.eyeHintTimer = 3.5;
        this._emitCommentary('eyeTooHard', '点睛之笔，贵轻不贵重——慢些，再慢些。');
      }
      return;
    }
    this._dotDragonEye(leaf);
  }

  _dotDragonEye(leaf) {
    leaf.eyeDotted = true;
    for (const p of leaf.dragonPupils || []) p.visible = true;
    // 一点睛，龙灯整个醒过来：从冷紫转成金红
    leaf.dragonMat.color.setHex(0xffc95c);
    leaf.dragonMat.emissiveIntensity = 1.4;
    const d = this.dish;
    d.onShadow = false;
    d.onHostId = null;
    d.vx = 0;
    d.vy = 0;
    this.hitstopTimer = 0.09;
    this.cameraShake = 0.5;
    this.borderFlash = 1.0;
    this.bulletTime = false;
    this.charging = false;
    this._hideTrajectory();
    this.cb.onAudio?.('eyeDot');
    this.pendingDragonRoar = 0.38;
    this._emitCommentary('eyeDotted', '画龙点睛——它要破壁飞去了！');
    const head = leaf.dragonHead;
    const lf = this.screenSystem.leaves.get('leaf-dengshi');
    // 破画而出 / 一头扎回画里：两下大的画框震动与金光
    this.dragonFlight.onBreakOut = () => {
      this.cameraShake = Math.max(this.cameraShake, 0.42);
      this.borderFlash = 1.0;
      this.cheerBoost = Math.max(this.cheerBoost, 0.9);
      this.cb.onAudio?.('borderBreak', 3);
    };
    this.dragonFlight.onReturn = () => {
      this.borderFlash = Math.max(this.borderFlash, 0.85);
      this.cameraShake = Math.max(this.cameraShake, 0.25);
      this.cb.onAudio?.('moonPortal');
    };
    // 舞龙：龙珠在玩家手里——引着它一上一下穿过台前那串彩球圈，龙身就舞成一串"8"字
    this.dragonFlight.onRing = (i, ok, c) => {
      if (ok) {
        this.cb.onAudio?.('danceRing', i);
        this.cheerBoost = Math.max(this.cheerBoost, 0.85);
        this.cameraShake = Math.max(this.cameraShake, 0.1);
        this._spawnParticles(c.x, c.y, 16, SONG_PALETTE.gold, false, c.z);
      } else {
        this.cb.onAudio?.('danceMiss', i);
      }
    };
    this.dragonFlight.begin({ leafGroup: lf.leafGroup, headObject: head, interactive: true });
    head.visible = false;
    if (leaf.dragonSealMesh) leaf.dragonSealMesh.visible = false;
    this.state = 'dragon';
    this.dragonTimer = 0;
  }

  /** 龙珠：鼠标指哪儿（龙头所在、正对镜头的那张面上），珠就在哪儿；也可以用 WASD 推 */
  _updateDanceLead(camera) {
    const df = this.dragonFlight;
    if (!df.lead?.on) return;
    const hp = df.head.position;
    const fwd = this._v4.set(0, 0, -1).applyQuaternion(camera.quaternion);
    let kx = 0;
    let ky = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) ky += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) ky -= 1;
    if (kx || ky) {
      const right = this._v5.set(1, 0, 0).applyQuaternion(camera.quaternion);
      const up = this._v6.set(0, 1, 0).applyQuaternion(camera.quaternion);
      df.setLeadTarget(this._v3.copy(hp).addScaledVector(right, kx * 6).addScaledVector(up, ky * 6));
      return;
    }
    if (!this.mouseActive) {
      df.setLeadTarget(null);
      return;
    }
    const dir = this._v3.set(this.mouseNdc.x, this.mouseNdc.y, 0.5).unproject(camera).sub(camera.position).normalize();
    const denom = dir.dot(fwd);
    if (denom < 1e-3) {
      df.setLeadTarget(null);
      return;
    }
    const tt = this._v5.copy(hp).sub(camera.position).dot(fwd) / denom;
    df.setLeadTarget(this._v6.copy(camera.position).addScaledVector(dir, tt));
  }

  _finishDragonFlight() {
    const leaf = this.leavesMap['leaf-dengshi'];
    leaf.dragonHead.visible = true;
    this.dishMesh.visible = true;
    // 龙归画：画里的龙头灯重新亮起，金光一闪
    this.borderFlash = Math.max(this.borderFlash, 0.9);
    this.state = 'theater_wave2';
    const d = this.dish;
    d.leafId = 'leaf-dengshi';
    d.x = leaf.dragonEyeLocal.lx - 1.6;
    d.y = leaf.dragonEyeLocal.ly + 0.3;
    d.vx = -1.4;
    d.vy = 0.8;
    d.onHostId = null;
    d.onShadow = false;
    d.underwater = false;
    this.dishMesh.scale.setScalar(1);
    this._reviveLeaf('leaf-dengshi');
  }

  _updateDengshiVisuals(dt) {
    const dl = this.leavesMap['leaf-dengshi'];
    if (!dl) return;
    const t = this.elapsed;
    if (this.eyeHintTimer > 0) this.eyeHintTimer -= dt;
    const kite = this.vessels.find((v) => v.id === 'dengshi-kite');
    if (kite && dl.kiteString) {
      const A = dl.kiteAnchor;
      const dir = this._v6.set(kite.lx - A.x, kite.ly + 0.25 - A.y, -A.z);
      const len = dir.length() || 1;
      dl.kiteString.position.copy(A);
      dl.kiteString.quaternion.setFromUnitVectors(this._upY || (this._upY = new THREE.Vector3(0, 1, 0)), dir.divideScalar(len));
      dl.kiteString.scale.set(1, len, 1);
    }
    if (dl.eyeSocketMat) {
      const ready = !dl.eyeDotted && dl.litCount >= 8 && this.stage.dengshiAwake;
      const target = ready ? 0.55 + 0.35 * Math.sin(t * 5) : 0;
      dl.eyeSocketMat.opacity += (target - dl.eyeSocketMat.opacity) * Math.min(1, dt * 6);
      dl.eyeSocketRing.rotation.z += dt * 1.5;
    }
    if (dl.eyeDotted && dl.dragonHead.visible) {
      dl.dragonHead.position.y = 17.6 + Math.sin(t * 1.6) * 0.14;
      dl.dragonHead.rotation.z = Math.sin(t * 1.1) * 0.05;
    }
  }

  // ===========================================================================
  // 画里画外 · 画中人出画 / 重屏
  // ===========================================================================

  /**
   * 画中人出画：人挂在屏风自己的坐标系里，先等四扇屏风重排落定，再沿画面法线一步跨出画框，
   * 跨过画面那一刻荡墨晕、长到台上比例，之后才脱离屏风跳下台基。
   */
  _spawnResidentFor(leafId) {
    const leaf = this.screenSystem.leaves.get(leafId);
    if (!leaf) return;
    const ss = this.screenSystem;
    const LINES = {
      ferryman: '船家踏着化开的河水，一步跨出了画框！他也要坐到台口看戏。',
      timekeeper: '报时木人从壁画里走出来，又一脚跨出了画框！',
      lanternMaker: '灯匠提着鱼灯，从画里一步跨了出来！',
    };
    let kind = null;
    let opts = null;
    if (leafId === 'leaf-bianhe') {
      kind = 'ferryman';
      const b = this.leavesMap['leaf-bianhe'];
      opts = { painted: b.ferryman || null, walkY: BIANHE.RIVER_Y + 0.12, startLocal: new THREE.Vector3(-6.8, BIANHE.RIVER_Y + 0.5, 0.1) };
    } else if (leafId === 'leaf-jiguan') {
      kind = 'timekeeper';
      opts = { startLocal: new THREE.Vector3(2.6, 0, -1.95), walkY: 0 };
    } else if (leafId === 'leaf-dengshi') {
      kind = 'lanternMaker';
      opts = { startLocal: new THREE.Vector3(-7.4, 0, -1.95), walkY: 0 };
    }
    if (!kind) return;
    this.residents.spawn(kind, {
      ...opts,
      leafGroup: leaf.leafGroup,
      settled: () => {
        if (Math.abs(ss.assemblyOffsetX - ss.targetAssemblyOffsetX) > 0.08) return false;
        for (const lf of ss.leaves.values()) {
          if (Math.abs(lf.curX - lf.targetX) > 0.06 || Math.abs(lf.curZ - lf.targetZ) > 0.06 || Math.abs(lf.curRotY - lf.targetRotY) > 0.01) return false;
        }
        return true;
      },
      toWorld: (lx, ly, lz, out) => ss.leafToWorld(leafId, lx, ly, lz, out),
      onCross: () => {
        this.cb.onAudio?.('residentStep');
        this.cheerBoost = Math.max(this.cheerBoost, 0.7);
        this.borderFlash = Math.max(this.borderFlash, 0.35);
        this._emitCommentary('residentOut', LINES[kind]);
      },
    });
  }

  /** main.js 在终局最后一帧渲染完后把画面拷成贴图交给这里：戏台定格成屏风上的一幅画 */
  /**
   * 重屏闭环：以书房镜头此刻的姿态，反推一个"樊楼团扇 → 书房"的相似变换，
   * 把相机传送到团扇跟前（此刻扇面里看到的就是刚才那间书房，分毫不差），再一路从画里退出来，退回满堂的戏台。
   */
  _beginLoopExit(camera) {
    // 借樊楼三楼那道月洞看回书房（汴河就是从这道月洞里被提出来的）
    this.moonWindow?.restoreForLoop();
    const e = this.portals.get('leaf-fanlou');
    if (!e) {
      this.loopExit = { t: 0, done: true };
      return;
    }
    const K = 4.0;
    const DELTA = 0.62;
    this.shadowPlay.hideTableau();
    e.disc.updateWorldMatrix(true, false);
    const C = new THREE.Vector3();
    const qOut = new THREE.Quaternion();
    e.disc.matrixWorld.decompose(C, qOut, new THREE.Vector3());
    const N = new THREE.Vector3(0, 0, 1).applyQuaternion(qOut).normalize();
    const Ps = camera.position.clone();
    const qs = camera.quaternion.clone();
    const dirS = new THREE.Vector3(0, 0, -1).applyQuaternion(qs).normalize();
    const Pin = Ps.clone().addScaledVector(dirS, DELTA * K);
    const Fin = new THREE.Matrix4().compose(Pin, qs, new THREE.Vector3(1, 1, 1));
    const FoutInv = new THREE.Matrix4().compose(C, qOut, new THREE.Vector3(1, 1, 1)).invert();
    const T = Fin.multiply(new THREE.Matrix4().makeScale(K, K, K)).multiply(FoutInv);
    this.portals.setOverride('leaf-fanlou', { matrix: T, planePoint: Pin, planeNormal: dirS.clone(), scale: K });
    if (this.lightPool) this.lightPool.focusPoints = [this.studyFinale.root.position.clone().add(new THREE.Vector3(4, 4, 0))];
    // 相机传送到扇面跟前，朝向与扇面一致
    camera.position.copy(C).addScaledVector(N, DELTA);
    camera.quaternion.copy(qOut);
    camera.updateMatrixWorld();
    this.studyFinale.cameraFree = true;
    e.live = 1;
    e.liveTarget = 1;
    e.mat.uniforms.uLive.value = 1;
    this.loopExit = { t: 0, done: false, C, N, start: camera.position.clone(), look: C.clone() };
    this.cheerBoost = 1.2;
    this.audienceTarget = Math.max(this.audienceTarget, 88);
    this._emitCommentary('dreamLoop', '');
  }

  _updateLoopExit(dt, camera) {
    const L = this.loopExit;
    if (L.done && L.t > 9) return;
    L.t += dt;
    const e = this.portals.get('leaf-fanlou');
    const sm = (x) => {
      const c = THREE.MathUtils.clamp(x, 0, 1);
      return c * c * c * (c * (c * 6 - 15) + 10);
    };
    // 1) 先沿月洞的法线一路退出（看见洞口、三楼那间屋）；2) 再升起、拉远到满堂戏台
    // 先慢后快地退（按对数退，每一秒退开的比例一样）：月洞的朱圈从画面边上慢慢收进来
    const k1 = sm(L.t / 2.6);
    const back = L.start.clone().addScaledVector(L.N, (Math.pow(19, k1) - 1) / 18 * 11);
    const aspectComp = THREE.MathUtils.clamp(1.65 / Math.max(0.88, camera.aspect || 1.6), 1.0, 1.55);
    const wide = new THREE.Vector3(L.C.x * 0.3, 15.5, 82 * aspectComp);
    const k2 = sm((L.t - 1.7) / 3.4);
    camera.position.copy(back).lerp(wide, k2);
    const look = L.C.clone().lerp(new THREE.Vector3(L.C.x * 0.22, 12, 0), k2);
    camera.lookAt(look);
    if (e) e.live = 1 - 0.55 * sm((L.t - 0.4) / 2.0);
    // 孔明灯继续升、看客继续叫好
    for (const fl of this.grandTheater.finaleLanterns) {
      if (!fl.mesh.visible) continue;
      fl.mesh.position.y += fl.speedY * dt * 0.6;
      if (fl.mesh.position.y > 46) fl.mesh.position.y = -1;
      fl.mesh.position.x = fl.baseX + Math.sin(this.elapsed * 1.6 + fl.phase) * 0.9;
    }
    this.cheerBoost = Math.max(this.cheerBoost, 0.6);
    if (!L.done && L.t >= 5.3) L.done = true;
  }

  /** 拷帧那一刻（同一帧、同一个镜头）量下四个影子在画面里占的那一块：书房屏风上的留白照着它挖 */
  collectFinaleSlots(camera) {
    camera.updateMatrixWorld();
    this.finaleSlots = this.shadowPlay.tableauRects(camera);
  }

  beginChongping(texture, camera) {
    this.wantFrameCapture = false;
    this.state = 'chongping';
    this.dishMesh.visible = false;
    this.endedInStudy = true;
    this.wakeAnnounced = false;
    // 灯光一步到书房的亮度（定格的画面不受光；等镜头退出来时屋里的光已经稳了，不会"闪"一下）
    const L = this.worldRefs.lights;
    L.keyLight.intensity = 0.85;
    L.ambient.intensity = 0.75;
    L.fillLight.intensity = 0.3;
    L.bounceLight.intensity = 0.2;
    this.studyFinale.begin(texture, camera, this.finaleSlots || null);
    this.cb.onAudio?.('chongping');
    this.cb.onChongping?.();
  }

  update(rawDt, camera) {
    this.cameraRef = camera;
    const dt = Math.max(0, Math.min(rawDt, 0.05));
    this.elapsed += dt;
    this.syncLeafVisibility(dt);
    // 春暖 / 冬寒两块匾：揭幕之后才挂出来（序幕不剧透）
    if (this.plaques) {
      const showPlaques = this.theaterWave >= 1;
      for (const it of Object.values(this.plaques.items)) it.group.visible = showPlaques;
    }
    if (this.portalCooldown > 0) this.portalCooldown -= dt;
    // 墨线浓淡：画中画里没有墨线（传送门的画面不过墨线管线），所以凑近月洞看画、出入画框的那几秒先把墨线收淡，
    // 画里的东西变成"真东西"时墨线再一笔笔回来——换成真东西的那一帧就不会突然多出一圈黑边
    if (!this.portalDive) {
      const want = this.inkWant ?? 1;
      const rate = want < this.inkLineStrength ? 2.4 : 1.25;
      this.inkLineStrength += THREE.MathUtils.clamp(want - this.inkLineStrength, -rate * dt, rate * dt);
    }
    // 团扇入画已拆（"四折都能直接钻进去，画就没意思了"）；只在终局闭环时借樊楼那一柄扇子一用
    this.portals.update(dt, {
      theaterWave: this.theaterWave,
      inTheater: false,
      isAwake: (id) => this._isLeafAwake(id),
      dishLeafId: this.dish.leafId,
      dishX: this.dish.x,
      dishY: this.dish.y,
    });
    if (this.pendingPortalHint > 0) {
      this.pendingPortalHint -= dt;
      if (this.pendingPortalHint <= 0 && !this.portalHintShown && this.isInTheater()) {
        this.portalHintShown = true;
        this._emitCommentary('portalHint', '');
        const pe = this.portals.get('leaf-fanlou');
        if (pe) pe.ripple = 1;
      }
    }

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
      // 那几条"寒风"飘带只属于序幕的樊楼；到了戏台上樊楼是一幅画，镜头一凑近它们就成了横在画面上的白杠——戏台上收起来
      const inStage = this.theaterWave >= 1;
      for (const rib of this.worldRefs.coldRibbons) {
        rib.visible = !inStage;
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
    if (this.grandTheater.root.visible) this._updateStageMechanics(dt);

    // 画里画外的常驻节拍：月的余晖、迟半拍的钟声与旁白、汴河与灯市的小动静
    if (this.moonPortalCooldown > 0) this.moonPortalCooldown -= dt;
    if (this.shadowLandBlock > 0) this.shadowLandBlock -= dt;
    if (this.pendingMoonChime > 0) {
      this.pendingMoonChime -= dt;
      if (this.pendingMoonChime <= 0) this.cb.onAudio?.('moonFull');
    }
    if (this.pendingResidentLine > 0) {
      this.pendingResidentLine -= dt;
      if (this.pendingResidentLine <= 0) this._emitCommentary('residentOut', '咦？画里的人迈出画框，坐到台口看戏来了！');
    }
    this._updateBianheVisuals(dt);
    this._updateDengshiVisuals(dt);

    // 其余三折屏风静态光环动画
    for (const leafId of ['leaf-bianhe', 'leaf-jiguan', 'leaf-dengshi']) {
      const leaf = this.leavesMap[leafId];
      if (!leaf) continue;
      if (leaf.goalBeacon) {
        leaf.goalBeacon.rotation.z += dt * 1.2;
        leaf.goalBeacon.scale.setScalar((leaf.goalBeacon.userData.baseScale ?? 1) * (1 + Math.sin(this.elapsed * 3.2) * 0.08));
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
      this.residents.update(dt, this.elapsed, this.cheerBoost);
    }

    if (this.isInTheater() || this.state === 'finale' || this.state === 'dragon') {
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
      const rt = this.revealTimer;
      // 楼框边一进画面（退到约三分之一处）才开始溶掉镇子：墨晕着散去，画框外露出戏台
      const p = THREE.MathUtils.clamp((rt - 1.35) / 2.1, 0, 1);
      const pe = p * p * (3 - 2 * p);
      this.worldRefs.setBackdropOpacity?.(1 - pe);
      this.scene.fog.density = THREE.MathUtils.lerp(0.0042, 0.0022, pe);
      if (rt > 1.5 && !this.revealShadowWide) {
        // 近景时阴影图还按樊楼大小算（清楚）；退远了再放大到整座戏台
        this.revealShadowWide = true;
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
      if (this.revealTimer >= 5.0) {
        this.state = 'theater_wave1';
        this.revealHoldT = 1.15;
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
        // 揭幕后：樊楼墙上那朵祥云被剪下来，挂到影戏灯下——灯亮了；三楼月洞里那幅画挂了出来
        this.revealCutTimer = 1.45;
        this.moonWindow.begin();
        this.cb.onTheaterEntered?.();
        this._syncHud();
      }
      return;
    }

    // 画龙点睛：龙拔身出画，绕戏台一周（热菜嵌在龙眼里）
    if (this.state === 'dragon') {
      this.dragonTimer += dt;
      if (this.pendingDragonRoar > 0) {
        this.pendingDragonRoar -= dt;
        if (this.pendingDragonRoar <= 0) this.cb.onAudio?.('dragonRoar');
      }
      if (this.hitstopTimer > 0) {
        this.hitstopTimer -= dt;
      } else {
        this.dragonFlight.aspectComp = THREE.MathUtils.clamp(1.65 / Math.max(0.88, camera.aspect || 1.6), 1.0, 1.55);
        this._updateDanceLead(camera);
        const done = this.dragonFlight.update(dt, this.elapsed);
        const prog = this.dragonFlight.headProgress;
        if (!this.snowStopped && prog > 0.3) {
          this.snowStopped = true;
          this.cheerBoost = 1.2;
          this.borderFlash = 0.7;
          this.cb.onAudio?.('crowdCheer');
          this._emitCommentary('dragonOut', '龙飞出画来了！屋顶的积雪都化成了金雨！');
        }
        if (done) {
          this._finishDragonFlight();
          this._syncHud();
          this._updateCamera(dt, camera);
          return;
        }
      }
      this.dishMesh.position.copy(this.dragonFlight.eyeWorld);
      this.dishMesh.scale.setScalar(this.dragonFlight.dishScale);
      this.dishMesh.rotation.z = 0;
      this.dishMesh.visible = this.dragonFlight.head.visible;
      this.screenSystem.update(dt, this.theaterWave, false, this.elapsed, null, -1, 0);
      this._updateShadowPlay(dt);
      this._updateCamera(dt, camera);
      this._syncHud();
      return;
    }

    // 重屏：戏台定格成屏风上的画，镜头退出书房；老秀才从青瓷枕上醒来
    if (this.state === 'chongping' || (this.state === 'ending' && this.endedInStudy)) {
      const L = this.worldRefs.lights;
      const k = Math.min(1, dt * 1.6);
      // 在书房里时灯光收暗；从扇面里退回戏台后，灯光回到满堂的亮
      const inTheaterAgain = Boolean(this.loopExit);
      L.keyLight.intensity += ((inTheaterAgain ? 2.2 : 0.85) - L.keyLight.intensity) * k;
      L.ambient.intensity += ((inTheaterAgain ? 1.15 : 0.75) - L.ambient.intensity) * k;
      L.fillLight.intensity += ((inTheaterAgain ? 0.55 : 0.3) - L.fillLight.intensity) * k;
      L.bounceLight.intensity += ((inTheaterAgain ? 0.32 : 0.2) - L.bounceLight.intensity) * k;
      const done = this.studyFinale.update(dt, camera, this.elapsed);
      if (this.studyFinale.woke && !this.wakeAnnounced) {
        this.wakeAnnounced = true;
        this.cb.onAudio?.('wake');
        this._emitCommentary('wake', '老秀才从青瓷枕上醒来：……原来是一梦，菜还热着。');
      }
      // 重屏闭环：老秀才醒来后先停一拍（看他望着那碗热菜），镜头再往后退——书房原来是樊楼三楼那道月洞里的画
      if (done && this.state === 'chongping' && !this.loopExit) this.loopHoldT = 1.15;
      if (this.loopHoldT > 0 && !this.loopExit) {
        this.loopHoldT -= dt;
        // 切进月洞前把墨线收掉（月洞里的画没有墨线），两边才一模一样
        if (this.loopHoldT < 0.5) this.inkWant = 0;
        if (this.loopHoldT <= 0) {
          this.inkLineStrength = 0;
          this._beginLoopExit(camera);
          this.inkWant = 1;
        }
      }
      if (this.loopExit) {
        this._updateLoopExit(dt, camera);
        if (this.loopExit.done && this.state === 'chongping') {
          this.state = 'ending';
          this.cb.onFinish?.({
            temp: Math.round(this.dish.temp),
            maxCombo: this.maxCombo,
            audience: Math.round(this.audienceCount),
            hops: this.hops,
            elapsed: Math.round(this.elapsed),
          });
        }
      }
      return;
    }

    if (this.state === 'finale') {
      this.finaleTimer += dt;
      const fp = THREE.MathUtils.clamp(this.finaleTimer / 3.8, 0, 1);
      this.screenSystem.update(dt, 2, false, this.elapsed, null, -1, fp);
      this.shadowPlay.updateTableau(dt, this.elapsed);
      for (const fl of this.grandTheater.finaleLanterns) {
        fl.mesh.position.y += fl.speedY * dt;
        fl.mesh.position.x = fl.baseX + Math.sin(this.elapsed * 1.6 + fl.phase) * 0.9;
      }
      this._syncVisuals(dt);
      this._updateCamera(dt, camera);
      this._syncHud();
      if (this.finaleTimer >= 4.4 && !this.wantFrameCapture && this.state === 'finale') {
        // 交给 main.js：本帧渲染完毕后把画面拷成贴图，再调用 beginChongping()
        this.wantFrameCapture = true;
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

    // 入画：镜头一路钻进团扇，穿过扇面那一刻换到那一折的真实世界
    if (this.portalDive) {
      this._syncVisuals(dt);
      this._updatePortalDive(dt, camera);
      this._syncHud();
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      // 顿帧只顿世界，不顿手：拖着的影子 / 画 / 匾照样跟手
      if (this.isInTheater()) {
        this._refreshMouseWorld(camera);
        if (this.dragState) this._updateActiveDrag();
        this._updateShadowPlay(dt);
        this._updateMoonWindowAndPlaques(dt, camera);
      }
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
    this.hatch12Open =
      this.dish.floor >= 2 || this.isInTheater()
        ? 1
        : pulley1
        ? THREE.MathUtils.clamp((pulley1.ly - 4.0) / 2.6, 0, 1)
        : 0;
    // 二三楼天井：左墙吊篮摇上去时顶开闸板；醒木大鼓一响，闸板也应声而开，此后常开
    {
      const pulley2 = this.vessels.find((v) => v.id === 'pulley-2');
      const pull23 = pulley2 ? THREE.MathUtils.clamp((pulley2.ly - 11.0) / 2.6, 0, 1) : 0;
      const want23 = this.dish.floor >= 3 || this.isInTheater() || this.hatch23Latched ? 1 : 0;
      this._hatch23LatchT = this._hatch23LatchT ?? 0;
      this._hatch23LatchT += (want23 - this._hatch23LatchT) * Math.min(1, dt * 6);
      if (Math.abs(want23 - this._hatch23LatchT) < 0.002) this._hatch23LatchT = want23;
      this.hatch23Open = Math.max(this._hatch23LatchT, pull23);
    }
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
          if (host.kind === 'outerShadowLamp' && !this.shadowHintShown) {
            this.shadowHintShown = true;
            this._emitCommentary('shadowFirst', '灯在画外，影在画里——影子落进画中，就是一笔浓墨！');
          }
        }
      }
    }

    if (this.isInTheater()) {
      this._refreshMouseWorld(camera);
      if (this.dragState) this._updateActiveDrag();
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
      if (this.revealCutTimer > 0) {
        this.revealCutTimer -= dt;
        if (this.revealCutTimer <= 0) this._beginCloudCut();
      }
      if (this.pendingFinale > 0) {
        this.pendingFinale -= dt;
        if (this.pendingFinale <= 0 && this.state !== 'finale') this._startGrandFinale();
      }
      for (const lockedId of ['leaf-jiguan', 'leaf-dengshi']) {
        if (this._isLeafAwake(lockedId) || !this.screenSystem.isLeafUnlocked(lockedId, this.theaterWave)) continue;
        const lf = this.screenSystem.leaves.get(lockedId);
        if (lf?.frame?.frostVeilMat) {
          lf.frame.frostVeilMat.opacity = Math.max(lf.frame.frostVeilMat.opacity, 0.44);
          lf.frame.frostVeil.visible = true;
        }
      }
      if (this.pendingPuppetSwap) {
        this.pendingPuppetSwap.t -= dt;
        if (this.pendingPuppetSwap.t <= 0) {
          if (this.shadowPlay.setActive(this.pendingPuppetSwap.id)) this.cb.onAudio?.('puppetSwap');
          this.pendingPuppetSwap = null;
        }
      }
      this._updateShadowPlay(dt);
      this._updateMoonWindowAndPlaques(dt, camera);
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
  syncLeafVisibility(dt = 0) {
    if (!this.screenSystem?.leaves) return;
    if (!Number.isFinite(dt)) dt = 0;
    const want = this.theaterWave >= 1 ? 1 : 0;
    let i = 0;
    for (const [leafId, leaf] of this.screenSystem.leaves) {
      if (leafId === 'leaf-fanlou') {
        leaf.leafGroup.visible = true;
        continue;
      }
      if (this.screenSystem.isPocketed(leafId)) {
        // 收在月洞画里的那一扇：揭幕后就得"在"（月洞里的画中画要渲染它），不做卷轴展开
        leaf.unfold = want;
        leaf.unfoldDelay = 0;
        leaf.leafGroup.visible = want > 0;
        if (!leaf.manual) leaf.leafGroup.scale.set(1, 1, 1);
        continue;
      }
      if (leaf.unfold === undefined || !Number.isFinite(leaf.unfold)) leaf.unfold = 0;
      if (!Number.isFinite(leaf.unfoldDelay)) leaf.unfoldDelay = 0;
      if (dt <= 0) {
        leaf.unfold = want;
      } else if (want > leaf.unfold) {
        leaf.unfoldDelay = (leaf.unfoldDelay ?? 0) + dt;
        if (leaf.unfoldDelay > i * 0.32) leaf.unfold = Math.min(1, leaf.unfold + dt * 1.05);
      } else if (want < leaf.unfold) {
        leaf.unfold = Math.max(0, leaf.unfold - dt * 3);
        leaf.unfoldDelay = 0;
      }
      const t = leaf.unfold;
      // 一扇屏风"立起来"：先慢后快再轻轻一落（回弹只有一点点，不弹跳）
      const c1 = 0.7;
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
    const isFinale = this.state === 'finale' || this.state === 'ending' || this.state === 'chongping';
    const goldRain = this.snowStopped && !isFinale;

    for (const sp of this.grandTheater.snowParticles) {
      sp.y -= (isFinale ? -4.2 : goldRain ? sp.speedY * 0.45 : sp.speedY) * dt;
      if (isFinale) {
        if (sp.y > 32.0) sp.y = 0.5;
      } else {
        if (sp.y < (curtainBlocks && !goldRain ? 23.0 : 0.2)) sp.y = 30.5;
      }
      const sx = leakSlotX + sp.offsetX + Math.sin(this.elapsed * 1.8 + sp.phase) * 0.8;
      sp.sprite.position.set(sx, sp.y, 1.2);
      sp.sprite.material.color.setHex(isFinale || goldRain ? 0xffd269 : 0xd9eeff);
      sp.sprite.material.opacity = isFinale ? 0.85 : goldRain ? 0.42 + 0.25 * Math.sin(this.elapsed * 3 + sp.phase) : curtainBlocks && sp.y < 24 ? 0.0 : 0.65;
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
          const nb = this._foldOpenTo(simLeafId, 1);
          if (nb) {
            simLeafId = nb;
            simX = -11.3;
          } else {
            simX = 11.5;
            simVx = -Math.abs(simVx) * 0.55;
          }
        } else if (simX < -11.7) {
          const nb = this._foldOpenTo(simLeafId, -1);
          if (nb) {
            simLeafId = nb;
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
      outerShadowLamp: 12.0,
    };

    if (host.isOuterRig && host.kind === 'outerShadowLamp') {
      // 主签走位：WASD 推影子，Z 往灯那边退（大、虚），X 往画上贴（小、实）
      host.prevX = host.wx;
      host.prevY = host.wy;
      const sp = this.shadowPlay;
      if (moveX !== 0 || moveY !== 0) sp.nudge(moveX * 14 * dt, moveY * 11 * dt);
      if (this.keys.has('KeyZ')) sp.adjustDepth(1.6 * dt);
      if (this.keys.has('KeyX')) sp.adjustDepth(-1.6 * dt);
      host.tilt += (moveX * -0.12 - host.tilt) * Math.min(1, dt * 8);
    } else if (host.isOuterRig) {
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
      if (host.kind === 'outerShadowLamp') {
        // W 把影人推近戏屏（影子变小、变高、变锐），S 把影人拉近灯焰（影子变大、变低、变虚）
        host.shadowY = THREE.MathUtils.clamp(host.shadowY + moveY * 6.5 * dt, SHADOW_LAMP.minShadowY, SHADOW_LAMP.maxShadowY);
        host.puppetZ = puppetZForShadowY(host.shadowY);
        host.tilt += (moveX * -0.12 - host.tilt) * Math.min(1, dt * 8);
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
        // 刚出手的宽限期内不再把菜吸回来：否则从走马灯 / 风筝上出手的那一帧，热菜就被原地按住，怎么也扔不出去
        if (this.dish.leafId === host.leafId && dist < 1.8 && !this.keys.has('KeyS') && this.dish.launchGrace <= 0) {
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
    if (this.state === 'dragon' || this.state === 'finale') return;
    if (this.dishAbsorbing) return;
    const heatMul = this._getHeatMomentumFactor();
    if (this.dish.launchGrace > 0) this.dish.launchGrace = Math.max(0, this.dish.launchGrace - dt);
    this._prevDishX = this.dish.x;
    this._prevDishY = this.dish.y;
    // 月洞里那幅画：热菜碰上去就被"收"进画里（扔进去、或者骑着影云送进去都行）
    if (
      this.isInTheater() &&
      this.dish.leafId === 'leaf-fanlou' &&
      !this.dish.onHostId &&
      this.moonWindow?.waitingDish &&
      this.moonWindow.tryAbsorb(this.dish)
    ) {
      this.dishAbsorbing = true;
      this.dish.onShadow = false;
      this.dish.shadowU = null;
      this.dish.vx = 0;
      this.dish.vy = 0;
      this.charging = false;
      this._hideTrajectory();
      return;
    }
    // 0) 踩在影子上：随影而行，不受重力
    if (this.dish.onShadow && this._rideShadow(dt)) return;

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
      coolRate = 0.9;
    }
    if (underCurtain) coolRate *= 0.45;
    if (hasDragonUpdraft) coolRate = -10.0; // 鱼龙暖流反而升温！

    this.dish.temp = THREE.MathUtils.clamp(this.dish.temp - coolRate * dt, 0, 100);
    // 想谜的时候不催：菜在汴河那幅画里（还没活）、或在机关坊的受水壶里，凉到五十几度就不再凉
    if (this.isInTheater() && ((this.dish.leafId === 'leaf-bianhe' && !this.leavesMap['leaf-bianhe']?.revived) || this.jiguanWheel?.carry)) {
      this.dish.temp = Math.max(this.dish.temp, 58);
    }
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
        if (!fl.lit && this.stage.dengshiAwake && Math.hypot(this.dish.x - fl.lx, this.dish.y - fl.ly) < 1.85 && this.dish.temp >= 38) {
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
      // 画框是封死的：顶框也一样（旧版从顶框飞出去就能随便落进哪一折，画就成了摆设）
      if (this.isInTheater() && this.dish.y > 21.9) {
        this.dish.y = 21.9;
        this.dish.vy = -Math.abs(this.dish.vy) * 0.3;
        this.borderFlash = Math.max(this.borderFlash, 0.15);
      }
      if (this.dish.x > 11.65 || this.dish.x < -11.65) {
        const dir = this.dish.x > 11.65 ? 1 : -1;
        const nextLeafId = this.isInTheater() ? this.screenSystem.neighborOf(this.dish.leafId, dir, this.theaterWave) : null;
        const foldNext = nextLeafId ? this._foldOpenTo(this.dish.leafId, dir) : null;

        if (this.isInTheater() && nextLeafId && this._tryWaterCrossing(dir, nextLeafId)) {
          // 顺水漂进隔壁那折（汴河的水流进了机关坊）
        } else if (this.isInTheater() && foldNext) {
          // 合页折起来了：两扇画的边在折缝里挨着，东西顺势就过去了（不加速、不弹）
          this.dish.leafId = foldNext;
          this.dish.x = dir > 0 ? -11.3 : 11.3;
          const seamWp = this.screenSystem.leafToWorld(foldNext, this.dish.x, this.dish.y, 0.4, new THREE.Vector3());
          this._onFoldCross(seamWp, foldNext);
        } else {
          this.dish.x = dir > 0 ? 11.5 : -11.5;
          this.dish.vx = -Math.abs(this.dish.vx) * 0.55 * dir;
          if (this.isInTheater() && nextLeafId) {
            // 画框挡住了：框上泛一圈金，告诉你"这里是画的边"
            this.borderFlash = Math.max(this.borderFlash, 0.22);
            if (!this.frameBlockShown) {
              this.frameBlockShown = true;
              this._emitCommentary('frameBlock', '');
            }
            const seamWp = this.screenSystem.leafToWorld(this.dish.leafId, this.dish.x, this.dish.y, 0.4, new THREE.Vector3());
            this._spawnParticles(seamWp.x, seamWp.y, 6, SONG_PALETTE.gold, false, seamWp.z + 0.3);
            this.cb.onAudio?.('frameBump');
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

    // 画中画：热菜飞进团扇扇面 —— 入画
    if (this._tryEnterPortal()) return;
    // 机关坊：顺渠漂进轮底的受水壶，一格一格被送上轮顶
    if (
      this.dish.leafId === 'leaf-jiguan' &&
      this.jiguanWheel.dishStep(this.dish, dt, {
        onCatch: () => this._onWheelCatch(),
        onDump: () => this._onWheelDump(),
      })
    ) {
      return;
    }

    // 3) 器物承托、弹珠齿轮与拉洋片浮台碰撞
    const prevOnHostId = this.dish.onHostId;
    this.dish.onHostId = null;

    if (this.dish.leafId !== 'outer') {
      // 影云落脚（画外投进来的影子，在画里就是实墨）
      if (!prevOnHostId && this._tryLandOnShadow()) return;
      // 拉洋片临时实体（明月浮台 / 青绿松跳板；插进汴河虹桥时整体抬到桥面之上）
      const slideLift = this.dish.leafId === 'leaf-bianhe' ? SLIDE_LIFT_BIANHE : 0;
      if (activeSlides.includes('slide-warm-moon')) {
        if (Math.abs(this.dish.x) <= 2.1 && this.dish.y >= 8.7 + slideLift && this.dish.y <= 9.6 + slideLift && this.dish.vy <= 1.5) {
          this.dish.y = 9.3 + slideLift;
          this.dish.vy = 0;
          this.dish.temp = Math.min(100, this.dish.temp + 18 * dt);
        }
      }
      if (activeSlides.includes('slide-pine-screen')) {
        if (Math.abs(this.dish.x + 1.2) <= 2.4 && this.dish.y >= 8.0 + slideLift && this.dish.y <= 9.0 + slideLift && this.dish.vy <= 1.2) {
          this.dish.y = 8.9 + slideLift;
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
            const drum2 = this.vessels.find((v) => v.id === 'drum-2');
            if (drum2) drum2.guidePulseTimer = 2.4;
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
    } else if (this.dish.leafId === 'leaf-bianhe') {
      if (this._updateBianheDish(dt)) return;
    } else if (this.dish.leafId !== 'outer') {
      // 机关坊 / 灯市底板
      const minFloorY = 0.25;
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
          if (this.dish.leafId === 'leaf-jiguan') {
            if (this.stage.jiguanAwake && leaf.gearActivated && leaf.chimeActivated) {
              this._reviveLeaf('leaf-jiguan');
            } else {
              this.dish.vx = this.dish.x < 0 ? -4.2 : 4.2;
              this.dish.vy = 3.2;
              if (!leaf.chimeActivated) {
                const ch = this.vessels.find((v) => v.id === 'jiguan-chimes');
                if (ch) ch.guidePulseTimer = 2.6;
              } else if (!leaf.gearActivated) {
                const g1 = this.vessels.find((v) => v.id === 'jiguan-gear-1');
                if (g1) g1.guidePulseTimer = 2.6;
              }
            }
          } else if (this.dish.leafId === 'leaf-dengshi') {
            this._tryDotDragonEye(leaf);
          }
        }
      }
    }

    // 全屏防死角斜角内推 + 静止兜底温气托举（永不卡墙角）
    if (this.dish.leafId !== 'outer') {
      if (!this.dish.onHostId && Math.abs(this.dish.vy) < 2.0 && Math.abs(this.dish.x) > 10.25) {
        const dirWall = this.dish.x > 0 ? 1 : -1;
        const borderOpen = Boolean(this._foldOpenTo(this.dish.leafId, dirWall));
        if (!borderOpen && !this.dish.onWater) {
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

  // ===========================================================================
  // 画中画 · 入画
  // ===========================================================================

  /** 热菜所在这一折里，若墙上那柄团扇正通往 leafId 且醒着，就返回它 */
  _portalTowards(leafId) {
    const e = this.portals?.get(this.dish.leafId);
    if (!e || !e.awake || e.destId !== leafId || e.reveal < 0.85) return null;
    return e;
  }

  _tryEnterPortal() {
    // 团扇入画已拆：樊楼月洞里那幅画由 MoonWindow 接管（扔进去就收、拎金环提出来）
    if (this.portals) return false;
    if (!this.portals?.enabled || this.portalDive || this.portalCooldown > 0 || !this.isInTheater()) return false;
    const d = this.dish;
    if (d.leafId === 'outer' || d.onShadow || d.onHostId || d.underwater) return false;
    const e = this.portals.get(d.leafId);
    if (!e || !e.shown || e.reveal < 0.85 || !e.destId) return false;
    const dist = Math.hypot(d.x - e.spot.x, d.y - e.spot.y);
    // 整个扇面（连同内圈金线）都算数：团扇是大目标，擦边也该进得去
    if (dist > e.spot.r * 1.05) return false;
    if (!e.awake) {
      // 目标那一折还睡着：扇面结着霜，弹回来
      const nx = (d.x - e.spot.x) / (dist || 1);
      const ny = (d.y - e.spot.y) / (dist || 1);
      d.vx = nx * 4.5 + (d.vx > 0 ? -1 : 1) * 1.5;
      d.vy = Math.max(2.5, ny * 4.5);
      this.portalCooldown = 0.6;
      e.ripple = 1;
      this.cb.onAudio?.('land');
      this._emitCommentary('portalFrost', '');
      return false;
    }
    this._startPortalDive(e);
    return true;
  }

  _startPortalDive(e) {
    const d = this.dish;
    const cam = this.cameraRef;
    const fwd = this._v3.set(0, 0, -1).applyQuaternion(cam.quaternion);
    this.portalDive = {
      e,
      t: 0,
      fromPos: cam.position.clone(),
      fromLook: cam.position.clone().addScaledVector(fwd, 40),
      arrival: this.portals.arrivalFor(e, d.x, d.y),
      vIn: { x: d.vx, y: d.vy },
      dishFrom: this._getDishWorldPos(new THREE.Vector3()),
      dishMoved: false,
    };
    e.diving = true;
    if (this.dragState) this._finishActiveDrag();
    this.charging = false;
    this.rightMouseCharging = false;
    this.bulletTime = false;
    this.timeScale = 1;
    this._hideTrajectory();
    this.hitstopTimer = 0;
    this.borderFlash = Math.max(this.borderFlash, 0.55);
    this.cb.onAudio?.('moonPortal');
    this._emitCommentary('portalEnter', '');
  }

  _updatePortalDive(dt, camera) {
    const pd = this.portalDive;
    const e = pd.e;
    const d = this.dish;
    pd.t += dt;
    const C = this.portals.worldCenter(e, this._v1);
    const N = this.portals.worldNormal(e, this._v2);
    // 热菜先缩进扇面，然后真的搬到那一折的落点：扇面里那个小小的世界里，能看见那颗小小的热菜
    if (!pd.dishMoved) {
      const k = Math.min(1, pd.t / 0.3);
      this.dishMesh.position.lerpVectors(pd.dishFrom, C, k * k);
      this.dishMesh.scale.setScalar(Math.max(0.04, 1 - k));
      if (k >= 1) {
        pd.dishMoved = true;
        d.leafId = pd.arrival.leafId;
        d.x = pd.arrival.x;
        d.y = pd.arrival.y;
        d.vx = 0;
        d.vy = 0;
        d.onHostId = null;
        d.onShadow = false;
        d.underwater = false;
        if (d.leafId === 'leaf-fanlou') d.floor = 3;
      }
    }
    const fovR = THREE.MathUtils.degToRad(camera.fov);
    const D0 = (e.spot.r / Math.tan(fovR / 2)) * 1.3;
    const T_ALIGN = 0.45;
    const T_DIVE = 0.75;
    const approach = this._v3.copy(C).addScaledVector(N, D0);
    if (pd.t < T_ALIGN) {
      const k0 = pd.t / T_ALIGN;
      const k = k0 * k0 * (3 - 2 * k0);
      camera.position.lerpVectors(pd.fromPos, approach, k);
      camera.lookAt(this._v4.copy(pd.fromLook).lerp(C, Math.min(1, k * 1.4)));
      e.live = 0;
    } else {
      const k = Math.min(1, (pd.t - T_ALIGN) / T_DIVE);
      const ease = k * k * (1.6 - 0.6 * k);
      camera.position.copy(C).addScaledVector(N, THREE.MathUtils.lerp(D0, 0.62, ease));
      camera.lookAt(C);
      e.live = THREE.MathUtils.smoothstep(k, 0.3, 0.95);
      this.inkLineStrength = 1 - 0.8 * THREE.MathUtils.smoothstep(k, 0.55, 1.0);
      if (k >= 1) this._finishPortalDive(camera);
    }
  }

  _finishPortalDive(camera) {
    const pd = this.portalDive;
    const e = pd.e;
    // 相机穿过扇面：按同一个相似变换搬进那一折的真实世界（画面无缝衔接）
    this.portals.teleportPose(e, camera.position, camera.quaternion);
    camera.updateMatrixWorld();
    const fwd = this._v3.set(0, 0, -1).applyQuaternion(camera.quaternion);
    this._lookHold = { point: camera.position.clone().addScaledVector(fwd, 24), t: 0, dur: 1.0 };
    this.camVel.x = 0;
    this.camVel.y = 0;
    this.camVel.z = 0;
    e.diving = false;
    e.live = 0;
    const d = this.dish;
    d.vx = THREE.MathUtils.clamp(pd.vIn.x * 0.4, -5, 5);
    d.vy = Math.max(4.0, pd.vIn.y * 0.25 + 4.5);
    d.launchGrace = 0.22;
    d.temp = Math.min(100, d.temp + 8);
    this.portalDive = null;
    this.portalCooldown = 1.5;
    this.inkLineStrength = 0.2;
    this.borderFlash = Math.max(this.borderFlash, 0.75);
    this.cameraShake = Math.max(this.cameraShake, 0.14);
    this.cheerBoost = Math.max(this.cheerBoost, 0.5);
    this.borderCombo += 1;
    this.borderComboTimer = 4.2;
    this.maxCombo = Math.max(this.maxCombo, this.borderCombo);
    this.cb.onComboChange?.(this.borderCombo);
    this.cb.onAudio?.('borderBreak', this.borderCombo);
    const wp = this._getDishWorldPos(new THREE.Vector3());
    this._spawnParticles(wp.x, wp.y, 18, 0xfff1c6, true, wp.z + 0.4);
    this._emitCommentary('portalArrive', '');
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
      // 热气指路：白汽往"下一件该做的事"那边飘
      const sb = this.isInTheater() ? this.steamBias : null;
      this._spawnParticles(wp.x, wp.y + 0.5, 1, 0xfff6e5, true, wp.z + 0.25, sb ? sb.x : 0, 0);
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
        // 过到汴河：首选樊楼墙上那柄团扇（入画），扇子没亮时才指合页
        const fanPortal = this.portals?.get('leaf-fanlou');
        if (fanPortal && fanPortal.awake && fanPortal.destId === 'leaf-bianhe' && this.dish.leafId === 'leaf-fanlou') {
          this.portals.worldCenter(fanPortal, targetWorldPos);
        } else {
          this.screenSystem.hingeMedallions[adjacentHinge].group.getWorldPosition(targetWorldPos);
        }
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
        // 入月：从拱脚外侧入水（倒影一侧），潮汐把菜牵进月心
        const side = this.dish.leafId === 'leaf-bianhe' && this.dish.x > 0 ? 1 : -1;
        this.screenSystem.leafToWorld('leaf-bianhe', side * (BIANHE.R_OUT + 0.9), BIANHE.RIVER_Y + 0.6, 0.6, targetWorldPos);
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
        const viaFan = this._portalTowards('leaf-jiguan');
        if (this.dish.leafId !== 'leaf-jiguan' && viaFan) {
          this.portals.worldCenter(viaFan, targetWorldPos);
        } else if (this.dish.leafId !== 'leaf-jiguan') {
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
      const viaFan = this._portalTowards('leaf-dengshi');
      if (this.dish.leafId !== 'leaf-dengshi' && viaFan) {
        this.portals.worldCenter(viaFan, targetWorldPos);
      } else {
        const mortar = this.vessels.find((v) => v.id === 'dengshi-mortar');
        this._getVesselWorldPos(mortar, targetWorldPos);
      }
    } else {
      // 点睛：风筝线够不着龙睛——借画外影戏灯的影云把菜轻轻托上去
      const lamp = this.vessels.find((v) => v.id === 'rig-shadowlamp');
      const eye = dengshi?.dragonEyeLocal;
      if (lamp && !this.dish.onShadow && this.currentHostId !== lamp.id) {
        this._getVesselWorldPos(lamp, targetWorldPos);
        targetWorldPos.y -= 2.2;
      } else if (eye) {
        this.screenSystem.leafToWorld('leaf-dengshi', eye.lx, eye.ly, 0.6, targetWorldPos);
      }
    }
    return { theaterId, steps, activeStepIdx, targetWorldPos, dragTargetWorldX };
  }

  _syncVisuals(dt) {
    if (this.state === 'dragon') return;
    const dishWp = this._getDishWorldPos(this._v1);
    // 热菜正缩进月洞的画里：位置 / 大小由月洞那一下接管
    const absorbing = this.dishAbsorbing;
    if (!absorbing) this.dishMesh.position.copy(dishWp);
    this.dishMesh.rotation.z = THREE.MathUtils.clamp(-this.dish.vx * 0.04, -0.35, 0.35);
    // 弹性回正（欠阻尼一点点，像黏土一样"啵"地弹回）
    this.dishSquashVel = (this.dishSquashVel || 0) + (1.0 - this.dishSquash) * 260 * dt;
    this.dishSquashVel *= Math.exp(-dt * 16);
    this.dishSquash += this.dishSquashVel * dt;
    const airStretch = !this.dish.onHostId ? Math.min(0.16, Math.abs(this.dish.vy) * 0.011) : 0;
    const sqY = Math.max(0.5, this.dishSquash * (1 + airStretch));
    const invSq = 1 / Math.sqrt(sqY);
    // 菜跟着那座楼一起被从画里拎出来：楼多大，菜就多大
    const hostLeaf = this.screenSystem.leaves.get(this.dish.leafId);
    const houseScale = hostLeaf?.manual ? hostLeaf.leafGroup.scale.x : 1;
    if (!absorbing) this.dishMesh.scale.set(invSq * houseScale, sqY * houseScale, invSq * houseScale);
    if (!absorbing && houseScale === 1) this._updateDishTrail(dt, dishWp);
    else if (houseScale !== 1) this._resetDishTrail?.();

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
    if (guidance && this.waypointGroup && this.legacyWaypoints) {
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
    // 调试截图用：外部指定机位（不在游玩路径上）
    if (this.qaCam) {
      camera.position.lerp(this.qaCam.pos, Math.min(1, dt * 6));
      camera.lookAt(this.qaCam.look);
      this._lookOff = null;
      return;
    }
    if (this.state === 'chongping' || (this.state === 'ending' && this.endedInStudy)) {
      // 书房 / 闭环的运镜由它们自己给；交还时从"此刻真实的机位与朝向"接着走（不跳、不带旧速度）
      this._lookOff = null;
      this.camVel.x = 0;
      this.camVel.y = 0;
      this.camVel.z = 0;
      return;
    }
    const MU = THREE.MathUtils;
    const sm5 = (x) => {
      const c = MU.clamp(x, 0, 1);
      return c * c * c * (c * (c * 6 - 15) + 10);
    };
    let targetX = 0;
    let targetY = 10.2;
    let targetZ = 24.5;
    let lookX = null;
    let lookY = null;
    let lookZ = 0;
    // 平滑：位置弹簧（x / y / z 的时间常数）+ 看点"相对机位的偏移"的时间常数
    let sx = 0.42;
    let sy = 0.38;
    let sz = 0.55;
    let lookTau = 0.32;
    // 大幅换景时按"还差多远"放慢：远景 ↔ 近景走得从容，近处的小跟随保持原来的手感
    let adaptive = false;
    const aspectComp = MU.clamp(1.65 / Math.max(0.88, camera.aspect || 1.6), 1.0, 1.55);

    if (this.state === 'intro') {
      const p = MU.clamp(this.introTimer / 2.4, 0, 1);
      if (p < 0.38) {
        const k = p / 0.38;
        targetX = MU.lerp(2.0, 6.2, k);
        targetY = MU.lerp(13.5, 16.5, k);
        targetZ = MU.lerp(24.0, 11.2, k);
      } else if (p < 0.72) {
        const k = (p - 0.38) / 0.34;
        targetX = MU.lerp(6.2, -1.5, k);
        targetY = MU.lerp(16.5, 10.2, k);
        targetZ = MU.lerp(11.2, 16.8, k);
      } else {
        const k = (p - 0.72) / 0.28;
        targetX = MU.lerp(-1.5, -3.8, k);
        targetY = MU.lerp(10.2, 4.8, k);
        targetZ = MU.lerp(16.8, 19.6, k);
      }
      sx = sy = sz = 0.22;
      lookTau = 0.14;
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
      targetX = MU.clamp(fx * 0.45, -5.2, 5.2);
      targetY = MU.clamp(fy + 2.3, 4.8, 17.8);
      targetZ = (this.bulletTime ? 21.4 : 19.4) + Math.min(2.2, speed * 0.1);
      sx = 0.24;
      sy = 0.2;
      sz = 0.42;
      lookTau = 0.08;
    } else if (this.state === 'reveal') {
      // 揭幕：先在老秀才跟前停一拍，再一口气往后退——按"对数"退（每一秒退开的比例一样，没有先猛后拖的顿挫），
      // 横向挪动挂在退远的进度上（近处几乎不横移，退远了才慢慢回到台中），视线始终跟着走、不扭头
      const g = FLOOR_LAYOUT.goal;
      const ox = this.revealShiftX || 0;
      const rt = this.revealTimer;
      const z0 = 10.6;
      const z1 = 62.0 * aspectComp;
      const k = sm5((rt - 0.85) / 3.7);
      const z = z0 * Math.pow(z1 / z0, k);
      const kz = MU.clamp((z - z0) / (z1 - z0), 0, 1);
      const ease = kz * kz * (3 - 2 * kz);
      targetX = MU.lerp(g.x - 0.9 + ox, 0, ease);
      targetY = MU.lerp(g.y + 1.1, 12.2, ease);
      targetZ = z;
      lookX = MU.lerp(g.x - 0.6 + ox, 0, ease);
      lookY = MU.lerp(g.y + 0.2, 11.0, ease);
      sx = sy = 0.16;
      sz = 0.14;
      lookTau = 0.12;
    } else if (this.state === 'theater_wave1' || this.state === 'theater_wave2') {
      const ss = this.screenSystem;
      const fourWide = !ss.compact;
      const host = this.getCurrentHost();
      const mw = this.moonWindow;
      const dishWp = this._getDishWorldPos(new THREE.Vector3());
      const hostWp = this._getVesselWorldPos(host, new THREE.Vector3());
      const wideZ = (fourWide ? 82.0 : 64.0) * aspectComp;
      const dishInPocket = ss.isPocketed(this.dish.leafId);
      const mwPull = mw && (mw.state === 'drag' || mw.state === 'settle' || mw.state === 'return');
      const mwClose = mw && (mw.state === 'inside' || mw.state === 'zoom' || mw.state === 'entering');
      adaptive = true;
      if (this.revealHoldT > 0) {
        // 揭幕刚落定：在全景上停一拍（看清"原来是一座戏台"），再慢慢推向三楼
        this.revealHoldT -= dt;
        targetX = 0;
        targetY = 12.2;
        targetZ = 62.0 * aspectComp;
        lookX = 0;
        lookY = 11.0;
      } else if (mwPull) {
        // 画中取楼：镜头跟着"楼从画里出来"一路往后退——楼越拽越大、世界越退越远（画变成了世界）。
        // 退的路线固定在"月洞特写 ↔ 全台"之间（按对数），只由拽出来的进度驱动，不跟手（免得手和镜头互相追着跑）
        const c = mw.worldCenter(this._v3);
        const zC = c.z + mw.closeDist(camera);
        const zW = 82.0 * aspectComp;
        const w = MU.clamp(mw.camW || 0, 0, 1);
        const z = zC * Math.pow(zW / Math.max(1, zC), w);
        const kz = MU.clamp((z - zC) / (zW - zC), 0, 1);
        const ease = kz * kz * (3 - 2 * kz);
        targetX = MU.lerp(c.x, 0, ease);
        targetY = MU.lerp(c.y - 0.15, 12.0, ease);
        targetZ = z;
        lookX = MU.lerp(c.x, 0, ease);
        lookY = MU.lerp(c.y - 0.1, 10.6, ease);
        adaptive = false;
        sx = sy = 0.16;
        sz = 0.2;
        lookTau = 0.14;
      } else if (mwClose && !this.dragState && !host.isOuterRig && !this.bulletTime) {
        // 菜进了画、画里的楼等人去拎：镜头留在月洞跟前（月洞约占半屏，看得清画里那枚金提手，也看得见四周的粉墙朱圈）
        const c = mw.worldCenter(this._v3);
        targetX = c.x;
        targetY = c.y - 0.15;
        targetZ = c.z + mw.closeDist(camera);
        lookX = c.x;
        lookY = c.y - 0.1;
      } else if (mw?.waitingDish && this.dish.leafId === 'leaf-fanlou' && !this.dragState && !host.isOuterRig && !this.bulletTime) {
        // 菜还在樊楼、月洞里那幅画等着它：镜头凑近三楼，看得清那幅画
        const c = mw.worldCenter(this._v3);
        targetX = c.x * 0.5 + dishWp.x * 0.5 + 1.0;
        targetY = 16.4;
        targetZ = 31.0 * aspectComp;
        lookX = targetX - 0.6;
        lookY = 15.8;
      } else if (this.bulletTime || host.isOuterRig || this.dragState || dishInPocket || this.dishAbsorbing || (this.plaques?.live && !this.stage.plaquesSwapped)) {
        targetX = 0;
        targetY = fourWide ? 12.0 : 12.2;
        targetZ = wideZ;
        lookX = 0;
        lookY = 10.6;
      } else {
        const span = fourWide ? 24.0 : 14.0;
        targetX = MU.clamp((dishWp.x * 0.55 + hostWp.x * 0.45) * 0.55, -span, span);
        targetY = MU.clamp(dishWp.y * 0.35 + 8.5, 10.2, 16.0);
        targetZ = (fourWide ? 61.0 : 50.0) * aspectComp;
        lookX = targetX * 0.65;
        lookY = 10.6;
      }
    } else if (this.state === 'dragon') {
      // 飞龙的运镜由飞龙自己给：出画近景 → 拉高拉远看它绕台一圈 → 推回画前
      const df = this.dragonFlight;
      targetX = df.camPos.x;
      targetY = df.camPos.y;
      targetZ = df.camPos.z;
      lookX = df.camLook.x;
      lookY = df.camLook.y;
      lookZ = df.camLook.z;
      sx = sy = sz = 0.3;
      lookTau = 0.22;
      adaptive = true;
    } else if (this.state === 'finale' || this.state === 'ending') {
      targetX = Math.sin(this.elapsed * 0.25) * 4.5;
      targetY = 12.8;
      targetZ = 76.0 * aspectComp;
      lookX = 0;
      lookY = 10.6;
      sx = sy = sz = 0.7;
      lookTau = 0.6;
      adaptive = true;
    } else {
      // Title 封面：整栋楼 + 屋脊 + 一角晴空
      targetX = -1.4 + Math.sin(this.elapsed * 0.22) * 1.4;
      targetY = 12.4;
      targetZ = 41.5 * aspectComp;
      lookX = targetX * 0.6 + 2.2;
      lookY = 12.2;
      sx = sy = sz = 0.9;
      lookTau = 0.8;
    }

    // 画中人跨出画框的那几秒：镜头轻轻偏过去、推近一点，让"出画"这一下看得见（玩家正在蓄力 / 拖拽时不抢镜）
    const rf = this.residents?.focus;
    if (rf && rf.weight > 0 && this.isInTheater() && !this.charging && !this.dragState && !this.bulletTime && !this.moonWindow?.active) {
      const w = rf.weight * 0.55;
      targetX += (MU.clamp(rf.pos.x * 0.85, -42, 42) - targetX) * w;
      targetY += (MU.clamp(rf.pos.y + 6.5, 8, 18) - targetY) * w * 0.5;
      targetZ -= targetZ * 0.26 * w;
      if (lookX !== null) lookX += (rf.pos.x - lookX) * w;
      if (lookY !== null) lookY += (MU.clamp(rf.pos.y + 2.0, 4, 16) - lookY) * w * 0.6;
    }

    // 月洞推镜：热菜掉进画里那一下，镜头推近看个清楚
    const mwc = this.moonWindow?.cam;
    if (mwc && mwc.w > 0.001 && this.isInTheater()) {
      const w = mwc.w;
      targetX += (mwc.pos.x - targetX) * w;
      targetY += (mwc.pos.y - targetY) * w;
      targetZ += (mwc.pos.z - targetZ) * w;
      const lx0 = lookX ?? targetX;
      const ly0 = lookY ?? targetY;
      lookX = lx0 + (mwc.look.x - lx0) * w;
      lookY = ly0 + (mwc.look.y - ly0) * w;
      lookZ += (mwc.look.z - lookZ) * w;
    }

    // 看点（没指定时按惯例：略偏向台中、比机位低半格）
    const LX = lookX !== null ? lookX : targetX * 0.75;
    const LY = lookY !== null ? lookY : targetY - 0.5;
    const LZ = lookZ;
    if (!this._lookOff) {
      // 第一次 / 交还控制权：从相机此刻真实的朝向接上
      const fwd = this._v4.set(0, 0, -1).applyQuaternion(camera.quaternion);
      const dist = fwd.z < -0.05 ? MU.clamp(camera.position.z / -fwd.z, 4, 120) : 30;
      this._lookOff = new THREE.Vector3().copy(fwd).multiplyScalar(dist);
    }
    if (dt > 0) {
      let f = 1;
      if (adaptive) {
        const d = Math.hypot(targetX - camera.position.x, targetY - camera.position.y, targetZ - camera.position.z);
        f = 1 + 0.75 * Math.log2(1 + Math.max(0, d - 6) / 12);
      }
      camera.position.x = this._smoothDamp(camera.position.x, targetX, 'x', sx * f, dt);
      camera.position.y = this._smoothDamp(camera.position.y, targetY, 'y', sy * f, dt);
      camera.position.z = this._smoothDamp(camera.position.z, targetZ, 'z', sz * f, dt);
      // 看点按"相对机位的偏移"平滑：机位与朝向一起走——推拉就是推拉，不会一边退一边扭头
      const kl = 1 - Math.exp(-dt / Math.max(0.02, lookTau * f));
      const off = this._lookOff;
      off.x += (LX - targetX - off.x) * kl;
      off.y += (LY - targetY - off.y) * kl;
      off.z += (LZ - targetZ - off.z) * kl;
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

    let lx = camera.position.x + this._lookOff.x + shakeX;
    let ly = camera.position.y + this._lookOff.y + shakeY;
    let lz = camera.position.z + this._lookOff.z;
    // 刚从画里钻出来：看点从画中那一点平滑交还给常规镜头（不让视线一下子跳走）
    if (this._lookHold) {
      const h = this._lookHold;
      h.t += dt;
      const k0 = Math.min(1, h.t / h.dur);
      const k = k0 * k0 * (3 - 2 * k0);
      lx = h.point.x + (lx - h.point.x) * k;
      ly = h.point.y + (ly - h.point.y) * k;
      lz = h.point.z + (lz - h.point.z) * k;
      if (k0 >= 1) this._lookHold = null;
    }
    camera.lookAt(lx, ly, lz);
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
