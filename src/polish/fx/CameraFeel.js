import * as THREE from 'three';
import { Spring, Settings, clamp, damp } from '../core.js';

/**
 * 镜头手感（只在渲染那一刻叠加，渲染完立刻还原，绝不污染原版阻尼弹簧镜头的状态）：
 *  - 接菜 / 落地：镜头随重量往下一沉再弹回
 *  - 蓄力：随力度缓缓推近；出手：像弹弓一样往后一弹
 *  - 飞行：顺着菜的横向速度轻微侧倾
 *  - 重击 / 妙手：FOV 冲击与轻微翻滚
 */
export class CameraFeel {
  constructor({ camera, engine }) {
    this.cam = camera;
    this.engine = engine;
    this.dip = new Spring(210, 17);
    this.push = new Spring(150, 14);
    this.side = new Spring(180, 15);
    this.rollS = new Spring(140, 12);
    this.fovS = new Spring(170, 15);
    this.lean = 0;
    this.charge = 0;
    this._pos = new THREE.Vector3();
    this._quat = new THREE.Quaternion();
    this._fov = 0;
    this._applied = false;
    this._fwd = new THREE.Vector3();
    this._up = new THREE.Vector3();
    this._right = new THREE.Vector3();
  }

  get enabled() {
    return Settings.data.cameraFx;
  }

  kick(kind, a = 1) {
    if (!this.enabled) return;
    const r = () => (Math.random() < 0.5 ? -1 : 1);
    switch (kind) {
      case 'catch':
        this.dip.kick(-2.2 * a);
        break;
      case 'land':
        this.dip.kick(-3.0 * a);
        break;
      case 'splat':
        this.dip.kick(-4.4 * a);
        this.rollS.kick(r() * 0.12 * a);
        break;
      case 'launch':
        this.push.kick(2.8 * a);
        this.dip.kick(1.1 * a);
        break;
      case 'perfect':
        this.fovS.kick(-15 * a);
        break;
      case 'impact':
        this.fovS.kick(-10 * a);
        this.rollS.kick(r() * 0.16 * a);
        break;
      case 'nudge':
        this.side.kick(r() * 2.0 * a);
        break;
      default:
        break;
    }
  }

  update(dt, s) {
    this.dip.step(dt);
    this.push.step(dt);
    this.side.step(dt);
    this.rollS.step(dt);
    this.fovS.step(dt);
    const leanT = s.interactive && s.airborne ? clamp(-s.vx * 0.0028, -0.02, 0.02) : 0;
    this.lean = damp(this.lean, leanT, 4, dt);
    const chT = s.interactive && s.charging ? s.chargeRatio : 0;
    this.charge = damp(this.charge, chT, s.charging ? 5 : 16, dt);
  }

  apply() {
    if (!this.enabled) return;
    const cam = this.cam;
    this._pos.copy(cam.position);
    this._quat.copy(cam.quaternion);
    this._fov = cam.fov;
    const dist = clamp(Math.abs(cam.position.z) / 20, 1, 4);
    this._fwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
    this._up.set(0, 1, 0).applyQuaternion(cam.quaternion);
    this._right.set(1, 0, 0).applyQuaternion(cam.quaternion);
    const fwdAmt = (this.charge * 0.9 - this.push.x * 1.6) * dist;
    cam.position.addScaledVector(this._fwd, fwdAmt);
    cam.position.addScaledVector(this._up, this.dip.x * 0.8 * dist);
    cam.position.addScaledVector(this._right, this.side.x * 0.6 * dist);
    const roll = this.lean + this.rollS.x;
    if (Math.abs(roll) > 1e-5) cam.rotateZ(roll);
    const fovOff = this.fovS.x * 2.0;
    if (Math.abs(fovOff) > 0.002) {
      cam.fov = this._fov + fovOff;
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();
    this._applied = true;
  }

  restore() {
    if (!this._applied) return;
    const cam = this.cam;
    cam.position.copy(this._pos);
    cam.quaternion.copy(this._quat);
    if (cam.fov !== this._fov) {
      cam.fov = this._fov;
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();
    this._applied = false;
  }
}
