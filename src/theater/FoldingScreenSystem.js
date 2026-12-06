import * as THREE from 'three';
import { SONG_PALETTE } from '../config/songPalette.js';
import { makeToonMat } from '../world/SongPropsBuilder.js';
import { createScreenLacquerFrame } from './ScreenWorldsBuilder.js';

export const PANEL_SPAN = 25.6;
/** 汴河虹桥的桥面高（拱顶 8.3），明月浮台 / 青松跳板插进这一折时整体抬高，免得压在桥上 */
export const SLIDE_LIFT_BIANHE = 3.4;
export const SLOT_CENTERS_X = [-1.5 * PANEL_SPAN, -0.5 * PANEL_SPAN, 0.5 * PANEL_SPAN, 1.5 * PANEL_SPAN]; // [-38.4, -12.8, +12.8, +38.4]
/**
 * 收在樊楼月洞画里的那一折：人在台下很远处（镜头永远看不见），只透过月洞那幅"画中画"被看见。
 * 等玩家把画从月洞里提出来，它才真正排进屏风。
 */
export const POCKET_POS = { x: 0, y: -150, z: 0 };
/** 合页折起来的夹角（弧度）与向前让出的距离：两扇画框的内沿正好在折缝处相接 */
const FOLD_ANGLE = 0.42;
const FOLD_Z = 2.4;
const FRAME_EDGE = 12.68;

/**
 * 四折宋代黑漆鎏金立体围屏：
 * - 可换序（拖屏风顶上的金提手）、可折（相邻两扇之间的合页金枢）
 * - 开场只立三扇：第四扇（汴河）收在樊楼三楼月洞里那幅画中，要玩家把它整个"提"出来
 * - 提供局部 <-> 世界坐标转换（计入折角、组装偏移与收纳高度），支撑跨屏物理与终局合卷
 */
export class FoldingScreenSystem {
  constructor(scene, leavesMap, slides) {
    this.scene = scene;
    this.assemblyGroup = new THREE.Group();
    // 序幕 Act 0 时整体右移 +38.4，使第 0 折樊楼严丝合缝位于世界原点 (0,0,0)
    this.assemblyOffsetX = -SLOT_CENTERS_X[0];
    this.targetAssemblyOffsetX = -SLOT_CENTERS_X[0];
    this.assemblyGroup.position.x = this.assemblyOffsetX;
    scene.add(this.assemblyGroup);

    this.leaves = new Map();
    // 开局次序：机关坊排在最右，汴河的水流不过去——要玩家自己把它排到汴河右手边（排屏）
    this.slots = ['leaf-fanlou', 'leaf-bianhe', 'leaf-dengshi', 'leaf-jiguan'];
    this.pocketed = 'leaf-bianhe';
    this.gapOpen = false;
    this.hinges = [false, false, false]; // hinge[i] 折叠 slot i 与 slot i+1（内向 V 字，折缝在后）
    this.hingesDisabled = false;
    // 只恢复一处合页：汴河的右手边紧挨着机关坊时，两扇之间那一道（折起来，河就掉头流进机关坊）
    this.foldPair = ['leaf-bianhe', 'leaf-jiguan'];
    this.foldEnabled = false;
    this.foldLocked = false;
    // 收在月洞画里的那一扇：楼露出来以后，它顶上的金提手也亮出来（画里的楼，就是一扇屏风）
    this.pocketHandle = false;
    this.hingeMedallions = [];
    this.slides = slides;
    this.span = PANEL_SPAN;
    this.framesVisible = false;
    this.frameOpacity = 0.0;
    this.targetFrameOpacity = 0.0;
    this._wave = 0;
    this._a = new THREE.Vector3();
    this._b = new THREE.Vector3();

    for (const [leafId, leafData] of Object.entries(leavesMap)) {
      const leafGroup = new THREE.Group();
      const frame = createScreenLacquerFrame(leafId, leafData.title, leafId === 'leaf-fanlou');
      if (leafId === 'leaf-fanlou') frame.frameRoot.visible = false;
      leafGroup.add(leafData.root);
      leafGroup.add(frame.frameRoot);
      this.assemblyGroup.add(leafGroup);
      this.leaves.set(leafId, {
        ...leafData,
        leafGroup,
        frame,
        curX: 0,
        curY: 0,
        curZ: 0,
        curRotY: 0,
        targetX: 0,
        targetY: 0,
        targetZ: 0,
        targetRotY: 0,
        dragging: false,
        dragOffsetX: 0,
        dragWorldX: 0,
      });
    }

    for (const sl of this.slides) {
      const leaf = this.leaves.get(sl.hostLeafId);
      if (leaf) {
        sl.tabGroup.position.set(11.35, 17.5, 1.85);
        sl.tabGroup.visible = false;
        sl.effectGroup.visible = false;
        leaf.leafGroup.add(sl.tabGroup);
        leaf.leafGroup.add(sl.effectGroup);
      }
    }

    // 合页金枢：相邻两扇屏风的交界处（一枚可转的金钮 + 一道"封着的缝"）
    this.hingePulseTimers = [0, 0, 0];
    this.hingeFoldT = [0, 0, 0];
    this.anyHingeUsed = false;
    for (let h = 0; h < 3; h++) {
      const g = new THREE.Group();
      const ringMat = makeToonMat(SONG_PALETTE.gold, { emissive: 0xffa833, emissiveIntensity: 0.45, metalness: 0.5 });
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.36, 20), ringMat);
      disc.rotation.x = Math.PI / 2;
      const knuckles = [];
      for (const ky of [-1.25, 1.25]) {
        const k = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.1, 10), ringMat);
        k.position.set(0, ky, 0);
        g.add(k);
        knuckles.push(k);
      }
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.24, 0.46), makeToonMat(SONG_PALETTE.cinnabar));
      bar.position.z = 0.18;
      const seamMat = new THREE.MeshBasicMaterial({ color: SONG_PALETTE.gold, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
      const seamBarrier = new THREE.Mesh(new THREE.BoxGeometry(0.16, 20.4, 0.3), seamMat);
      seamBarrier.position.set(0, -0.4, -0.6);
      seamBarrier.userData.inkFx = true;
      const glowMat = new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
      const glow = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.45, 40), glowMat);
      glow.position.z = 0.25;
      glow.userData.inkFx = true;
      const hitbox = new THREE.Mesh(new THREE.BoxGeometry(2.8, 4.2, 2.4), new THREE.MeshBasicMaterial({ visible: false }));
      hitbox.userData.pickType = 'hinge';
      hitbox.userData.hingeIdx = h;
      g.add(disc, bar, seamBarrier, glow, hitbox);
      g.visible = false;
      this.assemblyGroup.add(g);
      this.hingeMedallions.push({ group: g, disc, bar, ringMat, seamBarrier, seamMat, glow, glowMat, hitbox, knuckles });
    }

    this.syncLayoutTargets(0, true);
  }

  reset(wave = 0) {
    this.slots = ['leaf-fanlou', 'leaf-bianhe', 'leaf-dengshi', 'leaf-jiguan'];
    this.pocketed = 'leaf-bianhe';
    this.gapOpen = false;
    this.hinges = [false, false, false];
    this.hingePulseTimers = [0, 0, 0];
    this.hingeFoldT = [0, 0, 0];
    this.anyHingeUsed = false;
    this.foldEnabled = false;
    this.foldLocked = false;
    this.pocketHandle = false;
    this.span = PANEL_SPAN;
    this.assemblyOffsetX = -SLOT_CENTERS_X[0];
    this.targetAssemblyOffsetX = -SLOT_CENTERS_X[0];
    this.assemblyGroup.position.x = this.assemblyOffsetX;
    this.framesVisible = false;
    this.frameOpacity = 0.0;
    this.targetFrameOpacity = 0.0;

    for (const [leafId, leaf] of this.leaves.entries()) {
      leaf.dragging = false;
      leaf.revived = leafId === 'leaf-fanlou';
      leaf.warmth = leafId === 'leaf-fanlou' ? 1 : 0;
      if (leafId === 'leaf-fanlou') {
        leaf.frame.frameRoot.visible = false;
      } else {
        leaf.frame.frameRoot.visible = true;
        leaf.frame.frostVeil.visible = true;
        leaf.frame.frostVeilMat.opacity = 0.48;
      }
      this._setFrameAlpha(leaf.frame, 1.0);
    }
    for (const sl of this.slides) {
      sl.dragging = false;
      sl.tabGroup.visible = false;
      sl.effectGroup.visible = false;
    }
    this.syncLayoutTargets(wave, true);
  }

  _setFrameAlpha(frame, alpha) {
    frame.lacquerMat.opacity = alpha;
    frame.goldMat.opacity = alpha;
    frame.handleGroup.visible = alpha > 0.15;
    frame.slotPocket.visible = false;
  }

  getSlotIndex(leafId) {
    return this.slots.indexOf(leafId);
  }

  isPocketed(leafId) {
    return Boolean(this.pocketed) && this.pocketed === leafId;
  }

  /** 屏风还是三扇（第四扇收在月洞画里、缝也没让开） */
  get compact() {
    return Boolean(this.pocketed) && !this.gapOpen;
  }

  isSlotUnlocked(slotIdx, theaterWave) {
    if (slotIdx < 0 || slotIdx > 3) return false;
    if (theaterWave <= 0) return slotIdx === 0;
    return this.slots[slotIdx] !== this.pocketed;
  }

  isLeafUnlocked(leafId, theaterWave) {
    return this.isSlotUnlocked(this.getSlotIndex(leafId), theaterWave);
  }

  /** 视觉上紧挨着的那一扇（跳过收起来的那扇；缝让开了就算不挨着） */
  neighborOf(leafId, dir, theaterWave = this._wave) {
    let s = this.getSlotIndex(leafId) + dir;
    while (s >= 0 && s <= 3) {
      if (this.slots[s] === this.pocketed) {
        if (this.gapOpen) return null;
        s += dir;
        continue;
      }
      return this.isSlotUnlocked(s, theaterWave) ? this.slots[s] : null;
    }
    return null;
  }

  /** 两扇之间的合页编号（必须是相邻槽位）；不相邻返回 -1 */
  hingeBetween(leftId, rightId) {
    const a = this.getSlotIndex(leftId);
    const b = this.getSlotIndex(rightId);
    return b === a + 1 ? a : -1;
  }

  /** 某一槽位在"四扇展开"时的组装局部 x */
  slotLocalX(s) {
    return (s - 1.5) * this.span;
  }

  /** 某一槽位此刻（计入"三扇 / 四扇"两种排法）在世界里的 x */
  slotWorldX(s) {
    const compact = this._wave >= 1 && this.compact;
    if (!compact) return this.targetAssemblyOffsetX + this.slotLocalX(s);
    const visible = [];
    for (let i = 0; i < 4; i++) if (this.slots[i] !== this.pocketed) visible.push(i);
    const rank = visible.indexOf(s);
    if (rank < 0) return this.targetAssemblyOffsetX + this.slotLocalX(s);
    return this.targetAssemblyOffsetX + (rank - (visible.length - 1) / 2) * this.span;
  }

  /** 唯一那道能折的合页（汴河紧挨在机关坊左手边时才有）；没有返回 -1 */
  foldableHinge() {
    return this.hingeBetween(this.foldPair[0], this.foldPair[1]);
  }

  /** 这道合页此刻露不露出来（能看见、能点） */
  isHingeShown(h, theaterWave = this._wave) {
    if (this.hingesDisabled || this.pocketed || this.compact) return false;
    if (h < 0 || h > 2 || h !== this.foldableHinge()) return false;
    if (!this.isSlotUnlocked(h, theaterWave) || !this.isSlotUnlocked(h + 1, theaterWave)) return false;
    return this.foldEnabled || this.hinges[h];
  }

  /** 按当前波次更新组装偏移、屏风旋转与位置目标 */
  syncLayoutTargets(theaterWave, instant = false) {
    this._wave = theaterWave;
    this.targetAssemblyOffsetX = theaterWave <= 0 ? -SLOT_CENTERS_X[0] : 0.0;
    const compact = theaterWave >= 1 && this.compact;
    const visible = [];
    for (let s = 0; s < 4; s++) if (this.slots[s] !== this.pocketed) visible.push(s);

    for (let s = 0; s < 4; s++) {
      const leaf = this.leaves.get(this.slots[s]);
      if (!leaf) continue;
      if (this.slots[s] === this.pocketed) {
        leaf.targetX = POCKET_POS.x;
        leaf.targetY = POCKET_POS.y;
        leaf.targetZ = POCKET_POS.z;
        leaf.targetRotY = 0;
        // 收着的那一扇不在台上飞：直接待在台下（正被人从画里拎出来时，由月洞那边摆位）
        leaf.curX = leaf.targetX;
        leaf.curY = leaf.targetY;
        leaf.curZ = leaf.targetZ;
        leaf.curRotY = 0;
        if (!leaf.manual) {
          leaf.leafGroup.position.set(leaf.curX, leaf.curY, leaf.curZ);
          leaf.leafGroup.rotation.y = 0;
        }
        continue;
      }
      let baseX;
      if (compact) {
        const rank = visible.indexOf(s);
        baseX = (rank - (visible.length - 1) / 2) * this.span;
      } else {
        baseX = this.slotLocalX(s);
      }
      let rotY = 0;
      let zOff = 0;
      let xOff = 0;
      if (!compact) {
        const xo = this.span / 2 - FRAME_EDGE * Math.cos(FOLD_ANGLE);
        if (s > 0 && this.hinges[s - 1]) {
          rotY = -FOLD_ANGLE;
          zOff = FOLD_Z;
          xOff = -xo;
        } else if (s < 3 && this.hinges[s]) {
          rotY = FOLD_ANGLE;
          zOff = FOLD_Z;
          xOff = xo;
        }
      }
      if (!leaf.dragging) {
        leaf.targetX = baseX + xOff;
        leaf.targetY = 0;
        leaf.targetZ = zOff;
        leaf.targetRotY = rotY;
      }
      if (instant) {
        leaf.curX = leaf.targetX;
        leaf.curY = leaf.targetY;
        leaf.curZ = leaf.targetZ;
        leaf.curRotY = leaf.targetRotY;
        leaf.leafGroup.position.set(leaf.curX, leaf.curY, leaf.curZ);
        leaf.leafGroup.rotation.y = leaf.curRotY;
      }
    }
    if (instant) {
      this.assemblyOffsetX = this.targetAssemblyOffsetX;
      this.assemblyGroup.position.x = this.assemblyOffsetX;
    }
  }

  /** 把收在月洞画里的那一扇排进屏风（它的槽位就是让开的那道缝） */
  insertPocketed(theaterWave) {
    const id = this.pocketed;
    if (!id) return null;
    this.pocketed = null;
    this.gapOpen = false;
    this.syncLayoutTargets(theaterWave);
    const leaf = this.leaves.get(id);
    leaf.curX = leaf.targetX;
    leaf.curY = 0;
    leaf.curZ = leaf.targetZ;
    leaf.curRotY = leaf.targetRotY;
    leaf.leafGroup.position.set(leaf.curX, leaf.curY, leaf.curZ);
    leaf.leafGroup.rotation.y = leaf.curRotY;
    return id;
  }

  /** 提画时让出缝来（或者收回去） */
  setGapOpen(open, theaterWave) {
    if (!this.pocketed) return;
    if (this.gapOpen === Boolean(open)) return;
    this.gapOpen = Boolean(open);
    this.syncLayoutTargets(theaterWave);
  }

  /** 让开的那道缝（槽位）在世界里的位置：收纳那一扇将来排进去的地方 */
  gapWorldMatrix(out = new THREE.Matrix4()) {
    const s = this.getSlotIndex(this.pocketed);
    const x = this.targetAssemblyOffsetX + this.slotLocalX(Math.max(0, s));
    return out.makeTranslation(x, 0, 0);
  }

  toggleHinge(hingeIdx, theaterWave) {
    if (!this.isHingeShown(hingeIdx, theaterWave)) return false;
    if (this.foldLocked && this.hinges[hingeIdx]) return false;
    const next = !this.hinges[hingeIdx];
    this.hinges[hingeIdx] = next;
    if (next) {
      this.anyHingeUsed = true;
      // 一扇屏风不能两边同时折（会穿模）
      if (hingeIdx > 0) this.hinges[hingeIdx - 1] = false;
      if (hingeIdx < 2) this.hinges[hingeIdx + 1] = false;
    }
    this.syncLayoutTargets(theaterWave);
    return true;
  }

  pulseHinge(hingeIdx, dur = 2.0) {
    if (hingeIdx >= 0 && hingeIdx < 3) this.hingePulseTimers[hingeIdx] = Math.max(this.hingePulseTimers[hingeIdx], dur);
  }

  swapSlots(slotA, slotB, theaterWave) {
    if (slotA === slotB) return false;
    if (!this.isSlotUnlocked(slotA, theaterWave) || !this.isSlotUnlocked(slotB, theaterWave)) return false;
    const tmp = this.slots[slotA];
    this.slots[slotA] = this.slots[slotB];
    this.slots[slotB] = tmp;
    // 换了序，原先折着的合页两边已经不是原来那两扇：一律展平
    this.hinges = [false, false, false];
    this.syncLayoutTargets(theaterWave);
    return true;
  }

  assignSlideToLeaf(slideId, targetLeafId, silent = false) {
    const sl = this.slides.find((s) => s.id === slideId);
    const leaf = this.leaves.get(targetLeafId);
    if (!sl || !leaf) return false;
    sl.hostLeafId = targetLeafId;
    sl.tabGroup.position.set(11.35, 17.5, 1.85);
    leaf.leafGroup.add(sl.tabGroup);
    leaf.leafGroup.add(sl.effectGroup);
    return !silent;
  }

  getSlideOnLeaf(slideId) {
    const sl = this.slides.find((s) => s.id === slideId);
    return sl ? sl.hostLeafId : null;
  }

  getLeafSlides(leafId) {
    return this.slides.filter((s) => s.hostLeafId === leafId).map((s) => s.id);
  }

  /** 本地坐标 -> 世界坐标（计入折角、组装偏移与收纳高度） */
  leafToWorld(leafId, lx, ly, lz = 0, out = new THREE.Vector3()) {
    const leaf = this.leaves.get(leafId);
    if (!leaf) return out.set(lx, ly, lz);
    if (leaf.manual) {
      leaf.leafGroup.updateWorldMatrix(true, false);
      return out.set(lx, ly, lz).applyMatrix4(leaf.leafGroup.matrixWorld);
    }
    const cos = Math.cos(leaf.curRotY);
    const sin = Math.sin(leaf.curRotY);
    const rx = lx * cos + lz * sin;
    const rz = -lx * sin + lz * cos;
    return out.set(this.assemblyOffsetX + leaf.curX + rx, (leaf.curY || 0) + ly, leaf.curZ + rz);
  }

  /** 世界坐标 -> 指定屏风本地坐标 */
  worldToLeaf(leafId, wx, wy, wz = 0, out = new THREE.Vector3()) {
    const leaf = this.leaves.get(leafId);
    if (!leaf) return out.set(wx, wy, wz);
    if (leaf.manual) {
      leaf.leafGroup.updateWorldMatrix(true, false);
      this._inv = this._inv || new THREE.Matrix4();
      this._inv.copy(leaf.leafGroup.matrixWorld).invert();
      return out.set(wx, wy, wz).applyMatrix4(this._inv);
    }
    const dx = wx - (this.assemblyOffsetX + leaf.curX);
    const dz = wz - leaf.curZ;
    const cos = Math.cos(-leaf.curRotY);
    const sin = Math.sin(-leaf.curRotY);
    return out.set(dx * cos + dz * sin, wy - (leaf.curY || 0), -dx * sin + dz * cos);
  }

  /** 找到最接近世界坐标 wx 的已解锁屏风 */
  findClosestUnlockedLeaf(wx, theaterWave) {
    let bestId = 'leaf-fanlou';
    let bestDist = Infinity;
    for (let s = 0; s < 4; s++) {
      if (!this.isSlotUnlocked(s, theaterWave)) continue;
      const leafId = this.slots[s];
      const leaf = this.leaves.get(leafId);
      const d = Math.abs(wx - (this.assemblyOffsetX + leaf.curX));
      if (d < bestDist) {
        bestDist = d;
        bestId = leafId;
      }
    }
    return bestId;
  }

  /** 合页在世界里的位置：两扇画框相接处（折着时就在折缝里） */
  hingeWorldPos(h, out = new THREE.Vector3()) {
    const L = this.slots[h];
    const R = this.slots[h + 1];
    this.leafToWorld(L, 12.36, 11.2, 0.9, this._a);
    this.leafToWorld(R, -12.36, 11.2, 0.9, this._b);
    return out.addVectors(this._a, this._b).multiplyScalar(0.5);
  }

  /** 更新弹簧插值、提手高亮、合页显隐 */
  update(dt, theaterWave, isDirectorMode, elapsed, hoveredHandleLeafId, hoveredHingeIdx, finaleProgress = 0) {
    this._wave = theaterWave;
    this.assemblyOffsetX += (this.targetAssemblyOffsetX - this.assemblyOffsetX) * Math.min(1, dt * 4.5);
    this.assemblyGroup.position.x = this.assemblyOffsetX;

    // 终局合卷进度（>0 时逐渐收拢间隙并消融框体）
    if (finaleProgress > 0) {
      if (this.hinges.some(Boolean)) this.hinges = [false, false, false];
      this.span = THREE.MathUtils.lerp(PANEL_SPAN, 24.0, Math.min(1, finaleProgress * 1.4));
      this.syncLayoutTargets(2);
    }

    const showControls = theaterWave >= 1 && finaleProgress === 0;

    for (let s = 0; s < 4; s++) {
      const leafId = this.slots[s];
      const leaf = this.leaves.get(leafId);
      const unlocked = this.isSlotUnlocked(s, theaterWave);
      const pocket = leafId === this.pocketed;

      if (leafId === 'leaf-fanlou') {
        leaf.frame.frameRoot.visible = showControls || this.frameOpacity > 0.02;
      }

      if (pocket) {
        leaf.curX = leaf.targetX;
        leaf.curY = leaf.targetY;
        leaf.curZ = leaf.targetZ;
        leaf.curRotY = 0;
      } else if (leaf.dragging) {
        const localDragX = leaf.dragWorldX - this.assemblyOffsetX;
        const k = 1 - Math.exp(-dt * 22);
        leaf.curX += (localDragX - leaf.curX) * k;
        leaf.curY += (0 - leaf.curY) * k;
        leaf.curZ += (3.8 - leaf.curZ) * (1 - Math.exp(-dt * 14));
        leaf.curRotY += (0 - leaf.curRotY) * (1 - Math.exp(-dt * 12));
      } else {
        const k = 1 - Math.exp(-dt * 10);
        leaf.curX += (leaf.targetX - leaf.curX) * k;
        leaf.curY += (leaf.targetY - leaf.curY) * k;
        leaf.curZ += (leaf.targetZ - leaf.curZ) * k;
        leaf.curRotY += (leaf.targetRotY - leaf.curRotY) * k;
      }
      if (!leaf.manual) {
        leaf.leafGroup.position.set(leaf.curX, leaf.curY, leaf.curZ);
        leaf.leafGroup.rotation.y = leaf.curRotY;
      }

      // 提手高亮
      const handleHovered = isDirectorMode && unlocked && hoveredHandleLeafId === leafId;
      leaf.frame.handleGroup.visible = showControls && unlocked && !pocket;
      leaf.frame.handleMat.emissiveIntensity = handleHovered ? 1.45 : leaf.dragging ? 1.6 : isDirectorMode && unlocked ? 0.85 : 0.3 + (leaf.handleCall || 0);
      leaf.frame.handleGroup.scale.setScalar(handleHovered || leaf.dragging ? 1.18 : 1.0 + (leaf.handleCall || 0) * 0.2);

      if (leaf.revived) leaf.warmth = Math.min(1, leaf.warmth + dt * 1.4);
      // 收在画里的那一扇：不蒙霜纸（月洞里要看得清那条冰河）
      const targetFrostOp = pocket ? 0 : !unlocked ? 0.56 : leaf.revived ? 0.0 : leafId === 'leaf-bianhe' ? 0.06 : 0.14;
      if (pocket) leaf.frame.frostVeilMat.opacity = 0;
      else leaf.frame.frostVeilMat.opacity += (targetFrostOp - leaf.frame.frostVeilMat.opacity) * Math.min(1, dt * 4);
      leaf.frame.frostVeil.visible = leaf.frame.frostVeilMat.opacity > 0.015;

      if (finaleProgress > 0) {
        this._setFrameAlpha(leaf.frame, Math.max(0, 1 - finaleProgress * 1.8));
      } else {
        this._setFrameAlpha(leaf.frame, 1.0);
      }
      if (pocket) leaf.frame.handleGroup.visible = Boolean(this.pocketHandle);
    }

    // 合页金枢
    for (let h = 0; h < 3; h++) {
      const hm = this.hingeMedallions[h];
      if (this.hingePulseTimers[h] > 0) this.hingePulseTimers[h] = Math.max(0, this.hingePulseTimers[h] - dt);
      this.hingeFoldT[h] += ((this.hinges[h] ? 1 : 0) - this.hingeFoldT[h]) * Math.min(1, dt * 8);
      hm.group.visible = showControls && this.isHingeShown(h, theaterWave);
      if (!hm.group.visible) continue;
      const wp = this.hingeWorldPos(h, this._a);
      hm.group.position.set(wp.x - this.assemblyOffsetX, wp.y, wp.z + 0.35);
      const hovered = isDirectorMode && hoveredHingeIdx === h;
      const pulsing = this.hingePulseTimers[h] > 0;
      const pulseWave = pulsing ? 0.5 + 0.5 * Math.sin(elapsed * 9) : 0;
      const f = this.hingeFoldT[h];
      // 没折过的时候自己隔一会儿"叫"一声（亮一亮、胀一胀）：就这一道能动
      const idleCall = !this.hinges[h] && !this.foldLocked ? Math.max(0, Math.sin(elapsed * 2.6)) ** 6 : 0;
      hm.ringMat.emissiveIntensity = hovered ? 1.5 : this.hinges[h] ? 1.1 : pulsing ? 0.7 + pulseWave * 0.9 : 0.55 + idleCall * 0.9;
      hm.group.scale.setScalar(hovered ? 1.25 : pulsing ? 1.1 + pulseWave * 0.16 : 1.0 + idleCall * 0.12);
      // 金钮上那道朱漆横闩：平时横着（锁着），折起来转成竖的（开了）
      hm.bar.rotation.z = f * Math.PI * 0.5;
      hm.seamBarrier.visible = f < 0.95;
      hm.seamMat.opacity = (1 - f) * (pulsing ? 0.35 + pulseWave * 0.3 : 0.16);
      hm.glowMat.opacity = Math.max(pulsing ? 0.25 + pulseWave * 0.45 : 0, hovered ? 0.55 : 0, f * 0.18);
      hm.glow.scale.setScalar(1 + pulseWave * 0.25);
    }
  }
}
