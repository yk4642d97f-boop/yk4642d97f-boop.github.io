import * as THREE from 'three';
import { SONG_PALETTE } from '../config/songPalette.js';
import { makeToonMat } from '../world/SongPropsBuilder.js';
import { createDiegeticGlyphTexture } from '../world/ProceduralTextures.js';
import { createScreenLacquerFrame } from './ScreenWorldsBuilder.js';

export const PANEL_SPAN = 25.6;
export const SLOT_CENTERS_X = [-1.5 * PANEL_SPAN, -0.5 * PANEL_SPAN, 0.5 * PANEL_SPAN, 1.5 * PANEL_SPAN]; // [-38.4, -12.8, +12.8, +38.4]

/**
 * 四折宋代黑漆鎏金立体围屏系统：
 * - 管理 4 扇可换序、可真实 3D V 形折叠（合页铰链）的立体戏屏
 * - 管理 4 枚可跨屏抽插的 3D 拉洋片景片
 * - 提供无缝局部<->世界坐标转换，支撑跨屏物理抛接与终局破框合卷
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
    this.slots = ['leaf-fanlou', 'leaf-bianhe', 'leaf-jiguan', 'leaf-dengshi'];
    this.hinges = [false, false, false]; // hinge[i] 折叠 slot i 与 slot i+1 为内向 V 字夹角
    this.hingeMedallions = [];
    this.slides = slides;
    this.span = PANEL_SPAN;
    this.framesVisible = false;
    this.frameOpacity = 0.0;
    this.targetFrameOpacity = 0.0;

    // 挂载 4 折立体围屏与其黑漆鎏金框
    for (const [leafId, leafData] of Object.entries(leavesMap)) {
      const leafGroup = new THREE.Group();
      const frame = createScreenLacquerFrame(leafId, leafData.title, leafId === 'leaf-fanlou');
      if (leafId === 'leaf-fanlou') {
        frame.frameRoot.visible = false;
      }
      leafGroup.add(leafData.root);
      leafGroup.add(frame.frameRoot);
      this.assemblyGroup.add(leafGroup);

      this.leaves.set(leafId, {
        ...leafData,
        leafGroup,
        frame,
        curX: 0,
        curZ: 0,
        curRotY: 0,
        targetX: 0,
        targetZ: 0,
        targetRotY: 0,
        dragging: false,
        dragOffsetX: 0,
        dragWorldX: 0,
      });
    }

    // 初始化所有景片挂载到各自默认屏风上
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

    // 创建 3 枚合页金枢机关钮（位于相邻两扇屏风交界处）+ 隔框封光幕 + 无字折合符
    this.hingePulseTimers = [0, 0, 0];
    this.anyHingeUsed = false;
    for (let h = 0; h < 3; h++) {
      const g = new THREE.Group();
      const ringMat = makeToonMat(SONG_PALETTE.gold, {
        emissive: 0xffa833,
        emissiveIntensity: 0.45,
        metalness: 0.5,
      });
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.36, 16), ringMat);
      disc.rotation.x = Math.PI / 2;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.22, 0.45), makeToonMat(SONG_PALETTE.cinnabar));
      const guideMat = new THREE.SpriteMaterial({
        map: createDiegeticGlyphTexture('fold-hinge'),
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      });
      const guideSprite = new THREE.Sprite(guideMat);
      guideSprite.scale.set(2.2, 2.2, 1);
      guideSprite.position.set(0, 2.1, 0.45);
      const seamMat = new THREE.MeshBasicMaterial({
        color: SONG_PALETTE.gold,
        transparent: true,
        opacity: 0.26,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const seamBarrier = new THREE.Mesh(new THREE.BoxGeometry(0.18, 20.4, 1.8), seamMat);
      seamBarrier.position.set(0, 0, -0.45);
      const hitbox = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 3.2, 2.2),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitbox.userData.pickType = 'hinge';
      hitbox.userData.hingeIdx = h;
      g.add(disc, bar, guideSprite, seamBarrier, hitbox);
      g.position.set((SLOT_CENTERS_X[h] + SLOT_CENTERS_X[h + 1]) * 0.5, 11.2, 1.9);
      g.visible = false;
      this.assemblyGroup.add(g);
      this.hingeMedallions.push({ group: g, disc, bar, ringMat, guideSprite, seamBarrier, seamMat, hitbox });
    }

    this.syncLayoutTargets(0, true);
  }

  reset(wave = 0) {
    this.slots = ['leaf-fanlou', 'leaf-bianhe', 'leaf-jiguan', 'leaf-dengshi'];
    this.hinges = [false, false, false];
    this.hingePulseTimers = [0, 0, 0];
    this.anyHingeUsed = false;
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

    const defaultHost = {
      'slide-cold-window': 'leaf-fanlou',
      'slide-warm-moon': 'leaf-bianhe',
      'slide-pine-screen': 'leaf-jiguan',
      'slide-dragon-updraft': 'leaf-dengshi',
    };
    for (const sl of this.slides) {
      sl.dragging = false;
      this.assignSlideToLeaf(sl.id, defaultHost[sl.id], true);
      sl.tabGroup.visible = false;
      sl.effectGroup.visible = false;
    }

    this.syncLayoutTargets(wave, true);
  }

  _setFrameAlpha(frame, alpha) {
    frame.lacquerMat.opacity = alpha;
    frame.goldMat.opacity = alpha;
    frame.handleGroup.visible = alpha > 0.15;
    frame.slotPocket.visible = alpha > 0.15;
  }

  getSlotIndex(leafId) {
    return this.slots.indexOf(leafId);
  }

  isSlotUnlocked(slotIdx, theaterWave) {
    if (theaterWave <= 0) return slotIdx === 0;
    if (theaterWave === 1) return slotIdx === 0 || slotIdx === 1;
    return slotIdx >= 0 && slotIdx <= 3;
  }

  isLeafUnlocked(leafId, theaterWave) {
    const idx = this.getSlotIndex(leafId);
    return this.isSlotUnlocked(idx, theaterWave);
  }

  /** 按当前波次更新组装偏移、屏风旋转与位置目标 */
  syncLayoutTargets(theaterWave, instant = false) {
    if (theaterWave <= 0) {
      this.targetAssemblyOffsetX = -SLOT_CENTERS_X[0]; // +38.4，使 Fanlou 居世界 (0,0,0)
    } else if (theaterWave === 1) {
      this.targetAssemblyOffsetX = -(SLOT_CENTERS_X[0] + SLOT_CENTERS_X[1]) * 0.5; // +25.6，使前两折双屏居中对齐
    } else {
      this.targetAssemblyOffsetX = 0.0; // 四折全展居中
    }

    for (let s = 0; s < 4; s++) {
      const leaf = this.leaves.get(this.slots[s]);
      if (!leaf) continue;

      const baseSlotX = (s - 1.5) * this.span;
      let rotY = 0;
      let zOff = 0;
      let xOff = 0;

      // V 形合页折叠：相邻两折向内收 24° 面对面斜对角弹射
      if (s > 0 && this.hinges[s - 1]) {
        rotY = -0.42;
        zOff = 2.4;
        xOff = -1.1;
      } else if (s < 3 && this.hinges[s]) {
        rotY = 0.42;
        zOff = 2.4;
        xOff = 1.1;
      }

      if (!leaf.dragging) {
        leaf.targetX = baseSlotX + xOff;
        leaf.targetZ = zOff;
        leaf.targetRotY = rotY;
      }

      if (instant) {
        leaf.curX = leaf.targetX;
        leaf.curZ = leaf.targetZ;
        leaf.curRotY = leaf.targetRotY;
        leaf.leafGroup.position.set(leaf.curX, 0, leaf.curZ);
        leaf.leafGroup.rotation.y = leaf.curRotY;
      }
    }

    if (instant) {
      this.assemblyOffsetX = this.targetAssemblyOffsetX;
      this.assemblyGroup.position.x = this.assemblyOffsetX;
    }
  }

  toggleHinge(hingeIdx, theaterWave) {
    if (hingeIdx < 0 || hingeIdx > 2) return false;
    if (!this.isSlotUnlocked(hingeIdx, theaterWave) || !this.isSlotUnlocked(hingeIdx + 1, theaterWave)) {
      return false;
    }
    const next = !this.hinges[hingeIdx];
    this.hinges[hingeIdx] = next;
    if (next) this.anyHingeUsed = true;
    // 防止同扇屏风两边同时折叠穿模
    if (next) {
      if (hingeIdx > 0) this.hinges[hingeIdx - 1] = false;
      if (hingeIdx < 2) this.hinges[hingeIdx + 1] = false;
    }
    this.syncLayoutTargets(theaterWave);
    return true;
  }

  pulseHinge(hingeIdx) {
    if (hingeIdx >= 0 && hingeIdx < 3) {
      this.hingePulseTimers[hingeIdx] = 2.0;
    }
  }

  swapSlots(slotA, slotB, theaterWave) {
    if (slotA === slotB) return false;
    if (!this.isSlotUnlocked(slotA, theaterWave) || !this.isSlotUnlocked(slotB, theaterWave)) return false;
    const tmp = this.slots[slotA];
    this.slots[slotA] = this.slots[slotB];
    this.slots[slotB] = tmp;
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

  /** 本地坐标 -> 世界坐标（自动计入 3D 折叠角与组装偏移） */
  leafToWorld(leafId, lx, ly, lz = 0, out = new THREE.Vector3()) {
    const leaf = this.leaves.get(leafId);
    if (!leaf) return out.set(lx, ly, lz);
    const cos = Math.cos(leaf.curRotY);
    const sin = Math.sin(leaf.curRotY);
    const rx = lx * cos + lz * sin;
    const rz = -lx * sin + lz * cos;
    return out.set(
      this.assemblyOffsetX + leaf.curX + rx,
      ly,
      leaf.curZ + rz
    );
  }

  /** 世界坐标 -> 指定屏风本地坐标 */
  worldToLeaf(leafId, wx, wy, wz = 0, out = new THREE.Vector3()) {
    const leaf = this.leaves.get(leafId);
    if (!leaf) return out.set(wx, wy, wz);
    const dx = wx - (this.assemblyOffsetX + leaf.curX);
    const dz = wz - leaf.curZ;
    const cos = Math.cos(-leaf.curRotY);
    const sin = Math.sin(-leaf.curRotY);
    return out.set(
      dx * cos + dz * sin,
      wy,
      -dx * sin + dz * cos
    );
  }

  /** 找到最接近世界坐标 wx 的已解锁屏风 */
  findClosestUnlockedLeaf(wx, theaterWave) {
    let bestId = 'leaf-fanlou';
    let bestDist = Infinity;
    for (let s = 0; s < 4; s++) {
      if (!this.isSlotUnlocked(s, theaterWave)) continue;
      const leafId = this.slots[s];
      const leaf = this.leaves.get(leafId);
      const centerWorldX = this.assemblyOffsetX + leaf.curX;
      const d = Math.abs(wx - centerWorldX);
      if (d < bestDist) {
        bestDist = d;
        bestId = leafId;
      }
    }
    return bestId;
  }

  /** 更新弹簧插值、提手高亮、合页显隐与拉洋片可见性 */
  update(dt, theaterWave, isDirectorMode, elapsed, hoveredHandleLeafId, hoveredHingeIdx, finaleProgress = 0) {
    this.assemblyOffsetX += (this.targetAssemblyOffsetX - this.assemblyOffsetX) * Math.min(1, dt * 4.5);
    this.assemblyGroup.position.x = this.assemblyOffsetX;

    // 终局合卷进度（>0 时逐渐收拢间隙并消融框体）
    if (finaleProgress > 0) {
      this.hinges = [false, false, false];
      this.span = THREE.MathUtils.lerp(PANEL_SPAN, 24.0, Math.min(1, finaleProgress * 1.4));
      this.syncLayoutTargets(2);
    }

    const showControls = theaterWave >= 1 && finaleProgress === 0;

    for (let s = 0; s < 4; s++) {
      const leafId = this.slots[s];
      const leaf = this.leaves.get(leafId);
      const unlocked = this.isSlotUnlocked(s, theaterWave);

      if (leafId === 'leaf-fanlou') {
        leaf.frame.frameRoot.visible = showControls || this.frameOpacity > 0.02;
      }

      if (leaf.dragging) {
        const localDragX = leaf.dragWorldX - this.assemblyOffsetX;
        leaf.curX += (localDragX - leaf.curX) * Math.min(1, dt * 16);
        leaf.curZ += (3.8 - leaf.curZ) * Math.min(1, dt * 14);
        leaf.curRotY += (0 - leaf.curRotY) * Math.min(1, dt * 12);
      } else {
        leaf.curX += (leaf.targetX - leaf.curX) * Math.min(1, dt * 11);
        leaf.curZ += (leaf.targetZ - leaf.curZ) * Math.min(1, dt * 11);
        leaf.curRotY += (leaf.targetRotY - leaf.curRotY) * Math.min(1, dt * 11);
      }

      leaf.leafGroup.position.set(leaf.curX, 0, leaf.curZ);
      leaf.leafGroup.rotation.y = leaf.curRotY;

      // 提手高亮反馈
      const handleHovered = isDirectorMode && unlocked && hoveredHandleLeafId === leafId;
      leaf.frame.handleGroup.visible = showControls && unlocked;
      leaf.frame.handleMat.emissiveIntensity = handleHovered ? 1.45 : isDirectorMode && unlocked ? 0.85 : 0.25;
      leaf.frame.handleGroup.scale.setScalar(handleHovered ? 1.18 : 1.0);

      // 寒霜遮罩随复活进度淡化
      if (leaf.revived) {
        leaf.warmth = Math.min(1, leaf.warmth + dt * 1.4);
      }
      const targetFrostOp = !unlocked ? 0.56 : leaf.revived ? 0.0 : 0.3;
      leaf.frame.frostVeilMat.opacity += (targetFrostOp - leaf.frame.frostVeilMat.opacity) * Math.min(1, dt * 4);
      leaf.frame.frostVeil.visible = leaf.frame.frostVeilMat.opacity > 0.015;

      // 终局破框消融边框
      if (finaleProgress > 0) {
        const alpha = Math.max(0, 1 - finaleProgress * 1.8);
        this._setFrameAlpha(leaf.frame, alpha);
      } else {
        this._setFrameAlpha(leaf.frame, 1.0);
      }
    }

    // 合页金枢显示与旋钮状态
    for (let h = 0; h < 3; h++) {
      const hm = this.hingeMedallions[h];
      if (this.hingePulseTimers[h] > 0) {
        this.hingePulseTimers[h] = Math.max(0, this.hingePulseTimers[h] - dt);
      }
      const bothUnlocked = this.isSlotUnlocked(h, theaterWave) && this.isSlotUnlocked(h + 1, theaterWave);
      hm.group.visible = showControls && bothUnlocked;
      if (hm.group.visible) {
        const lx = ((h - 1.5) * this.span + (h + 1 - 1.5) * this.span) * 0.5;
        hm.group.position.set(lx, 11.2, this.hinges[h] ? 3.2 : 1.9);
        const hovered = isDirectorMode && hoveredHingeIdx === h;
        const pulsing = this.hingePulseTimers[h] > 0;
        const pulseWave = pulsing ? 0.5 + 0.5 * Math.sin(elapsed * 12) : 0;
        hm.ringMat.emissiveIntensity = this.hinges[h] || hovered ? 1.35 : pulsing ? 0.85 + pulseWave * 0.9 : 0.45;
        hm.group.scale.setScalar(hovered ? 1.28 : pulsing ? 1.15 + pulseWave * 0.14 : 1.0);
        hm.bar.rotation.z = this.hinges[h] ? Math.PI / 4 : 0;
        hm.seamBarrier.visible = !this.hinges[h];
        hm.seamMat.opacity = pulsing ? 0.45 + pulseWave * 0.35 : 0.22;
        const showGuide = !this.hinges[h] && (!this.anyHingeUsed || pulsing);
        hm.guideSprite.material.opacity = showGuide ? 0.55 + Math.sin(elapsed * 4.5) * 0.28 : 0.0;
      }
    }

    // 拉洋片景片可见性（仅展示已解锁屏风上的景片）
    for (const sl of this.slides) {
      const hostUnlocked = this.isLeafUnlocked(sl.hostLeafId, theaterWave);
      sl.tabGroup.visible = showControls && hostUnlocked;
      sl.effectGroup.visible = theaterWave >= 1 && hostUnlocked;
      if (sl.id === 'slide-cold-window' && !sl.dragging) {
        // 仅当“寒月窗”插回樊楼且未进终局时，樊楼内置寒窗显示；移走即消失
        const fanlou = this.leaves.get('leaf-fanlou');
        if (fanlou?.setColdWindowVisible) {
          fanlou.setColdWindowVisible(sl.hostLeafId === 'leaf-fanlou');
        }
      }
    }
  }
}
