import * as THREE from 'three';

/**
 * 恒定灯池（消除转场卡顿）
 *
 * three.js 按"本帧可见的灯有几盏"来拼装每个受光材质的着色器。戏屏、剧场、书房里的灯都挂在各自的分组下，
 * 分组一显一隐，灯数就变；灯数一变，全场几十个材质得当场重新编译链接——揭幕、救活一折、进书房时
 * 卡上一两秒（实测救活汴河那一帧要重新链接 23 个着色器程序）就是这么来的。
 *
 * 做法：场景里所有点光 / 聚光都成为"逻辑灯"，游戏代码照旧读写它们（亮度、颜色、距离、所在分组的显隐），
 * 但它们自己永不进入渲染灯表；真正照亮场景的是固定数量的"灯槽"。每帧把真正生效的逻辑灯
 * （祖先全部可见、亮度 > 0）按离镜头远近挑进灯槽，多出来的槽亮度归零。
 * 灯数从此永远不变，着色器永不因开关灯而重编。
 */
export class LightPool {
  constructor(scene, { pointSlots = 10, spotSlots = 1 } = {}) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'light-pool';
    scene.add(this.group);
    this.points = [];
    this.spots = [];
    for (let i = 0; i < pointSlots; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 10, 2);
      l.userData.poolSlot = true;
      this.group.add(l);
      this.points.push(l);
    }
    for (let i = 0; i < spotSlots; i++) {
      const l = new THREE.SpotLight(0xffffff, 0, 10, 0.5, 0.5, 2);
      l.userData.poolSlot = true;
      l.target.userData.poolSlot = true;
      this.group.add(l, l.target);
      this.spots.push(l);
    }
    this.logical = [];
    this._cam = new THREE.Vector3();
    this._candPoint = [];
    this._candSpot = [];
    this._adoptTimer = 0;
    this.stats = { point: 0, spot: 0, dropped: 0 };
    /** 额外关注点（例如透过画中画看见的另一处世界）：离这些点近的灯也优先进槽 */
    this.focusPoints = [];
  }

  /** 收编场景里所有尚未收编的点光 / 聚光（可反复调用，新加入场景的灯也会被收编） */
  adopt(root = this.scene) {
    root.traverse((o) => {
      if (!(o.isPointLight || o.isSpotLight)) return;
      if (o.userData.poolSlot || o.userData.poolLogical) return;
      o.userData.poolLogical = true;
      o.userData.poolWp = new THREE.Vector3();
      o.visible = false; // 逻辑灯本身永不进入渲染灯表
      this.logical.push(o);
    });
    return this.logical.length;
  }

  static ancestorsVisible(o) {
    let p = o.parent;
    if (!p) return false;
    while (p) {
      if (!p.visible) return false;
      p = p.parent;
    }
    return true;
  }

  _score(L) {
    let d = L.userData.poolWp.distanceTo(this._cam);
    for (const fp of this.focusPoints) d = Math.min(d, L.userData.poolWp.distanceTo(fp));
    const range = L.distance > 0 ? L.distance : 80;
    // 光照范围先够得着镜头周围的灯优先；都够不着时按远近排
    return Math.max(0, d - range * 1.6) + d * 0.02;
  }

  /**
   * 每帧调用一次：须在 scene.updateMatrixWorld() 之后、渲染之前。
   * @param {THREE.Camera} camera
   * @param {number} dt
   */
  update(camera, dt = 0.016) {
    this._adoptTimer -= dt;
    if (this._adoptTimer <= 0) {
      this._adoptTimer = 1.0;
      this.adopt();
    }
    this._cam.copy(camera.position);
    const cp = this._candPoint;
    const cs = this._candSpot;
    cp.length = 0;
    cs.length = 0;
    for (const L of this.logical) {
      if (!(L.intensity > 0) || !L.parent) continue;
      if (!LightPool.ancestorsVisible(L)) continue;
      L.userData.poolWp.setFromMatrixPosition(L.matrixWorld);
      L.userData.poolScore = this._score(L);
      (L.isSpotLight ? cs : cp).push(L);
    }
    if (cp.length > this.points.length) cp.sort((a, b) => a.userData.poolScore - b.userData.poolScore);
    if (cs.length > this.spots.length) cs.sort((a, b) => a.userData.poolScore - b.userData.poolScore);
    this.stats.point = Math.min(cp.length, this.points.length);
    this.stats.spot = Math.min(cs.length, this.spots.length);
    this.stats.dropped = Math.max(0, cp.length - this.points.length) + Math.max(0, cs.length - this.spots.length);

    for (let i = 0; i < this.points.length; i++) {
      const slot = this.points[i];
      const L = cp[i];
      if (!L) {
        slot.intensity = 0;
        continue;
      }
      slot.color.copy(L.color);
      slot.intensity = L.intensity;
      slot.distance = L.distance;
      slot.decay = L.decay;
      slot.position.copy(L.userData.poolWp);
    }
    for (let i = 0; i < this.spots.length; i++) {
      const slot = this.spots[i];
      const L = cs[i];
      if (!L) {
        slot.intensity = 0;
        continue;
      }
      slot.color.copy(L.color);
      slot.intensity = L.intensity;
      slot.distance = L.distance;
      slot.decay = L.decay;
      slot.angle = L.angle;
      slot.penumbra = L.penumbra;
      slot.position.copy(L.userData.poolWp);
      if (L.target) {
        L.target.updateWorldMatrix(true, false);
        slot.target.position.setFromMatrixPosition(L.target.matrixWorld);
      }
    }
    this.group.updateMatrixWorld(true);
  }
}
