import * as THREE from 'three';
import { ParticleSystem, RingPool, SHAPE, makeAtlas } from './Particles.js';
import { clamp, lerp, rand, pick } from '../core.js';

/**
 * 世界特效：
 *  - 事件特效（出手尘环与火星、接菜金光圈、落地尘浪、汤汁飞溅、妙手星爆、破框彩纸、终局烟花）
 *  - 给原版 _spawnParticles 按颜色"加料"（金光→星芒、冰蓝→冰碴、橙火→火星）
 *  - 氛围：飘落花瓣、灶口火星、远空飞鸟、菜凉起霜 / 滚烫金尘、灶火小灵的拖尾、剧场暖尘、终局彩纸雨
 */
const CONFETTI = [0xe8583a, 0xf7d35a, 0x2f6ac8, 0x8fd8b4, 0xf5aac4, 0xfdf6e6];
const PETALS = [0xf5aac4, 0xffe2ea, 0xf9c08a, 0xfff4f6];
const FIREWORKS = [
  [0xffd36b, 0xff8a3c],
  [0xff6b5a, 0xffd0a0],
  [0x8fe8d2, 0xfffbe8],
  [0xf5aac4, 0xfff0f6],
  [0x9cc8ff, 0xffffff],
  [0xf7d35a, 0xe8583a],
];
const GOLD = 0xf2bd45;
const MOON = 0xfff1c6;
const WATER = 0xd8f4ff;
const SHADOW = 0xcfd6ff;
const ICE = new Set([0xbbe6ff, 0x9bdcff]);
const FIRE = new Set([0xffae3b, 0xffaa38, 0xffb347, 0xe3a832, 0xffe08a]);
const BIRD_Z = -38;

const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);

export class WorldFx {
  constructor({ scene, camera, renderer, engine, bus }) {
    this.scene = scene;
    this.camera = camera;
    this.renderer = renderer;
    this.engine = engine;
    this.bus = bus;
    const atlas = makeAtlas();
    this.soft = new ParticleSystem(scene, { max: 900, additive: false, atlas, renderOrder: 6 });
    this.glow = new ParticleSystem(scene, { max: 1200, additive: true, atlas, renderOrder: 7 });
    this.rings = new RingPool(scene, 18);
    this.birds = new Birds(scene);
    this.time = 0;
    this.k = 1;
    this.prevVy = 0;
    this.v = new THREE.Vector3();
    this.v2 = new THREE.Vector3();
    this.bufSize = new THREE.Vector2();
    this.acc = { petal: 0, ember: 0, frost: 0, vapor: 0, heat: 0, spirit: 0, trail: 0, motes: 0, confetti: 0 };
    this.fw = { active: false, timer: 0, until: 0, shells: [] };
    this.birdTimer = rand(3, 7);
    this.snap = null;
  }

  dishPos(out = this.v) {
    this.engine.dishMesh.getWorldPosition(out);
    return out;
  }

  _kAt(p) {
    return clamp(this.camera.position.distanceTo(p) / 20, 1, 3.8);
  }

  // ------------------------------------------------------------ 事件
  onSfx(kind, param) {
    switch (kind) {
      case 'launch':
        return this._launch(Number(param) > 0);
      case 'catch':
        return this._catch();
      case 'land':
        return this._land(false);
      case 'splat':
        return this._land(true);
      case 'perfectRelay':
        return this._perfect();
      case 'borderBreak':
        return this._borderBreak(Number(param) || 1);
      case 'possess':
        return this._possess();
      case 'fail': {
        const p = this.dishPos();
        return this._puff(p, 0xb9b3ab, 10, this._kAt(p));
      }
      case 'ending':
        return this.startFireworks(16);
      case 'splash': {
        const p = this.dishPos();
        const k = this._kAt(p);
        this.rings.spawn(p.x, p.y + 0.1 * k, p.z + 0.4, { color: 0xe8f8ff, from: 0.4 * k, to: 2.8 * k, life: 0.5, opacity: 0.8 });
        return this.rings.spawn(p.x, p.y + 0.1 * k, p.z + 0.4, { color: 0xbfe6ff, from: 0.3 * k, to: 1.7 * k, life: 0.38, opacity: 0.7 });
      }
      case 'moonPortal': {
        const p = this.dishPos();
        const k = this._kAt(p);
        this.rings.spawn(p.x, p.y, p.z + 0.5, { color: 0xfff1c6, additive: true, from: 0.4 * k, to: 4.5 * k, life: 0.6, opacity: 0.7 });
        return this.rings.spawn(p.x, p.y, p.z + 0.5, { color: 0xffffff, from: 0.3 * k, to: 2.4 * k, life: 0.4, opacity: 0.6 });
      }
      case 'eyeDot': {
        const p = this.dishPos();
        const k = this._kAt(p);
        for (let i = 0; i < 14; i++) {
          const a = rand(0, Math.PI * 2);
          const s = rand(2, 6) * k;
          this.soft.spawn({
            x: p.x, y: p.y, z: p.z + 0.6, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
            life: rand(0.35, 0.6), size: rand(0.16, 0.3) * k, sizeEnd: 0.1 * k, color: 0x22305e, shape: SHAPE.drop, drag: 6,
          });
        }
        return this.rings.spawn(p.x, p.y, p.z + 0.6, { color: 0x22305e, from: 0.2 * k, to: 1.6 * k, life: 0.3, opacity: 0.7 });
      }
      case 'dragonRoar': {
        const cam = this.camera;
        const z = 8;
        const { halfW } = this._viewAt(z);
        const k = this._viewAt(z).dist / 20;
        for (let i = 0; i < 40; i++) {
          this.glow.spawn({
            x: cam.position.x + rand(-halfW, halfW), y: rand(0, 4) * k, z, vx: rand(-1, 1) * k, vy: rand(3, 8) * k,
            life: rand(0.9, 1.6), size: 0.3 * k, sizeEnd: 0.05 * k, color: 0xffd36b, colorEnd: 0xff4a1a, shape: SHAPE.ember, drag: 1.2, sway: 1 * k, swayFreq: 5,
          });
        }
        return undefined;
      }
      default:
        return undefined;
    }
  }

  /** 救活一折戏屏：整幅屏风上空撒一阵彩纸与金星 */
  celebrateLeaf(leafId) {
    const ss = this.engine.screenSystem;
    if (!ss?.leafToWorld) return;
    const c = ss.leafToWorld(leafId, 0, 14, 1.6, new THREE.Vector3());
    const k = this._kAt(c);
    for (let i = 0; i < 70; i++) {
      const lx = rand(-11, 11);
      const p = ss.leafToWorld(leafId, lx, rand(18, 23), rand(1.2, 2.4), this.v2);
      this._confetti(p.x, p.y, p.z, k, rand(-1.5, 1.5) * k, rand(-1, 3) * k);
    }
    for (let i = 0; i < 24; i++) {
      const p = ss.leafToWorld(leafId, rand(-10, 10), rand(4, 20), 1.8, this.v2);
      this.glow.spawn({
        x: p.x, y: p.y, z: p.z, vx: rand(-0.5, 0.5), vy: rand(0.5, 2),
        life: rand(0.8, 1.6), size: 0.36 * k, sizeEnd: 0.05 * k, color: 0xfff1b0, colorEnd: 0xffa63c, shape: SHAPE.star, rotV: rand(-3, 3), fadeIn: 0.1,
      });
    }
    this.rings.spawn(c.x, c.y, c.z + 0.5, { color: 0xffc94a, additive: true, from: 1 * k, to: 9 * k, life: 0.7, opacity: 0.5 });
  }

  /** 重屏定格后的书房：清掉戏台上的一切粒子，免得飘进梦外 */
  clearAll() {
    this.soft.clear();
    this.glow.clear();
    this.fw.active = false;
    this.fw.shells.length = 0;
    for (const r of this.rings.pool) {
      r.active = false;
      r.mesh.visible = false;
    }
    for (const b of this.birds.list) {
      b.active = false;
      b.sp.visible = false;
    }
  }

  _launch(full) {
    const p = this.dishPos();
    const k = this._kAt(p);
    const vx = this.engine.dish?.vx || 0;
    const vy = this.engine.dish?.vy || 1;
    const sp = Math.hypot(vx, vy) || 1;
    const back = Math.atan2(-vy / sp, -vx / sp);
    for (let i = 0; i < (full ? 8 : 5); i++) {
      this.soft.spawn({
        x: p.x + rand(-0.3, 0.3) * k, y: p.y - 0.2 * k, z: p.z + 0.3,
        vx: rand(-1.8, 1.8) * k, vy: rand(0.1, 1.1) * k,
        life: rand(0.45, 0.8), size: 0.45 * k, sizeEnd: 1.3 * k, alpha: 0.5,
        color: 0xfff3dc, shape: SHAPE.soft, drag: 3.2,
      });
    }
    if (full) {
      for (let i = 0; i < 12; i++) {
        const a = back + rand(-0.95, 0.95);
        const s = rand(4, 9) * k;
        this.glow.spawn({
          x: p.x, y: p.y, z: p.z + 0.4, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
          life: rand(0.25, 0.5), size: 0.34 * k, sizeEnd: 0.05 * k,
          color: 0xffe08a, colorEnd: 0xff7a2a, shape: SHAPE.ember, drag: 3.5, gravity: -6 * k,
        });
      }
    }
    this.rings.spawn(p.x, p.y - 0.1 * k, p.z + 0.35, { color: 0xfff3dc, from: 0.4 * k, to: (full ? 2.6 : 1.8) * k, life: 0.32, opacity: 0.7 });
  }

  _catch() {
    const p = this.dishPos();
    const k = this._kAt(p);
    const impact = clamp(-this.prevVy / 14, 0, 1);
    this.rings.spawn(p.x, p.y - 0.25 * k, p.z + 0.35, { color: 0xffe9a8, from: 0.35 * k, to: (1.5 + impact) * k, life: 0.34, opacity: 0.85 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + rand(-0.3, 0.3);
      const s = rand(2.2, 4.2) * k;
      this.glow.spawn({
        x: p.x, y: p.y, z: p.z + 0.4, vx: Math.cos(a) * s, vy: Math.abs(Math.sin(a)) * s * 0.8 + k,
        life: rand(0.3, 0.5), size: 0.26 * k, sizeEnd: 0.05 * k,
        color: 0xfff1b0, colorEnd: 0xffb347, shape: SHAPE.star, drag: 4, gravity: -5 * k, rotV: rand(-6, 6),
      });
    }
    const n = 2 + Math.round(impact * 5);
    for (let i = 0; i < n; i++) {
      const dir = i % 2 ? 1 : -1;
      this.soft.spawn({
        x: p.x + dir * rand(0.1, 0.4) * k, y: p.y - 0.3 * k, z: p.z + 0.3,
        vx: dir * rand(1.2, 3.2) * k, vy: rand(0.1, 0.7) * k,
        life: rand(0.4, 0.7), size: 0.35 * k, sizeEnd: 1.0 * k, alpha: 0.45, color: 0xf3e6c4, shape: SHAPE.soft, drag: 3.5,
      });
    }
  }

  _land(splat) {
    const p = this.dishPos();
    const k = this._kAt(p);
    const impact = clamp(-this.prevVy / 14, 0.25, 1);
    const n = Math.round(5 + impact * 7);
    for (let i = 0; i < n; i++) {
      const dir = i % 2 ? 1 : -1;
      this.soft.spawn({
        x: p.x + dir * rand(0, 0.5) * k, y: p.y - 0.3 * k, z: p.z + 0.3,
        vx: dir * rand(1.5, 5) * k * impact, vy: rand(0.2, 1.2) * k,
        life: rand(0.5, 0.9), size: 0.45 * k, sizeEnd: 1.5 * k, alpha: 0.5, color: 0xefdcae, shape: SHAPE.soft, drag: 3,
      });
    }
    this.rings.spawn(p.x, p.y - 0.3 * k, p.z + 0.3, { color: 0xf3e2b8, from: 0.4 * k, to: (1.4 + impact * 1.6) * k, life: 0.38, opacity: 0.6 });
    if (splat) {
      for (let i = 0; i < 16; i++) {
        this.soft.spawn({
          x: p.x + rand(-0.3, 0.3) * k, y: p.y, z: p.z + 0.45,
          vx: rand(-6, 6) * k, vy: rand(3, 8.5) * k,
          life: rand(0.5, 0.9), size: rand(0.18, 0.3) * k, sizeEnd: 0.12 * k,
          color: 0xf4a640, colorEnd: 0xe8783a, shape: SHAPE.drop, gravity: -22 * k, drag: 0.6,
        });
      }
    }
  }

  _perfect() {
    const p = this.dishPos();
    const k = this._kAt(p);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2 + rand(-0.15, 0.15);
      const s = rand(5, 10) * k;
      this.glow.spawn({
        x: p.x, y: p.y + 0.2 * k, z: p.z + 0.5, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: rand(0.45, 0.8), size: 0.44 * k, sizeEnd: 0.06 * k,
        color: 0xfff0a0, colorEnd: 0xff6a3a, shape: SHAPE.star, drag: 3.2, rotV: rand(-5, 5),
      });
    }
    for (let i = 0; i < 10; i++) {
      this.glow.spawn({
        x: p.x + rand(-0.5, 0.5) * k, y: p.y, z: p.z + 0.5, vx: rand(-1, 1) * k, vy: rand(2, 5) * k,
        life: rand(0.7, 1.2), size: 0.24 * k, sizeEnd: 0.04 * k,
        color: 0xffe08a, colorEnd: 0xff8a3c, shape: SHAPE.ember, sway: 1.2 * k, swayFreq: 5, drag: 1.5,
      });
    }
    this.rings.spawn(p.x, p.y + 0.2 * k, p.z + 0.5, { color: 0xffc94a, additive: true, from: 0.3 * k, to: 3.4 * k, life: 0.5, opacity: 0.75 });
    this.rings.spawn(p.x, p.y + 0.2 * k, p.z + 0.5, { color: 0xffffff, from: 0.3 * k, to: 2.2 * k, life: 0.32, opacity: 0.7 });
  }

  _borderBreak(combo) {
    const p = this.dishPos();
    const k = this._kAt(p);
    const n = 16 + 4 * Math.min(combo, 6);
    for (let i = 0; i < n; i++) this._confetti(p.x, p.y, p.z + 0.5, k, rand(-6, 6) * k, rand(2, 9) * k);
    for (let i = 0; i < 10; i++) {
      const a = rand(0, Math.PI * 2);
      const s = rand(3, 7) * k;
      this.glow.spawn({
        x: p.x, y: p.y, z: p.z + 0.5, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: rand(0.35, 0.6), size: 0.32 * k, sizeEnd: 0.05 * k, color: 0xffe08a, colorEnd: 0xff9a3c, shape: SHAPE.star, drag: 3,
      });
    }
    this.rings.spawn(p.x, p.y, p.z + 0.5, { color: 0xf7d35a, additive: true, from: 0.4 * k, to: (2.6 + combo * 0.2) * k, life: 0.45, opacity: 0.7 });
  }

  _possess() {
    const host = this.engine.getCurrentHost?.();
    if (!host?.mesh) return;
    const p = host.mesh.getWorldPosition(this.v);
    if (!host.isOuterRig) p.y += (host.height || 1) * 0.6;
    const k = this._kAt(p);
    this.rings.spawn(p.x, p.y, p.z + 0.6, { color: 0xffb347, additive: true, from: 0.3 * k, to: 2.0 * k, life: 0.36, opacity: 0.65 });
    for (let i = 0; i < 8; i++) {
      this.glow.spawn({
        x: p.x + rand(-0.4, 0.4) * k, y: p.y, z: p.z + 0.6, vx: rand(-1.2, 1.2) * k, vy: rand(1.2, 3.4) * k,
        life: rand(0.4, 0.8), size: 0.26 * k, sizeEnd: 0.04 * k, color: 0xffd36b, colorEnd: 0xff5a2a, shape: SHAPE.ember, drag: 1.8,
      });
    }
  }

  _confetti(x, y, z, k, vx, vy, color) {
    this.soft.spawn({
      x, y, z, vx, vy, vz: rand(-0.6, 0.6),
      life: rand(1.2, 2.1), size: rand(0.26, 0.36) * k, sizeEnd: 0.26 * k,
      color: color ?? pick(CONFETTI), shape: SHAPE.paper,
      gravity: -9 * k, drag: 1.7, rotV: rand(-9, 9), sway: 1.1 * k, swayFreq: rand(3, 6), flutter: rand(6, 11),
    });
  }

  _puff(p, color, n, k) {
    for (let i = 0; i < n; i++) {
      this.soft.spawn({
        x: p.x + rand(-0.4, 0.4) * k, y: p.y + rand(-0.1, 0.4) * k, z: p.z + 0.4,
        vx: rand(-1.4, 1.4) * k, vy: rand(0.4, 1.6) * k,
        life: rand(0.7, 1.1), size: 0.6 * k, sizeEnd: 1.8 * k, alpha: 0.5, color, shape: SHAPE.soft, drag: 2.4,
      });
    }
  }

  /** 原版粒子按颜色加料 */
  onEngineSpawn(x, y, count, color, upward, z) {
    if (!(count > 1)) return;
    const p = this.v2.set(x, y, z ?? 0.35);
    const k = this._kAt(p);
    if (color === GOLD) {
      const n = Math.min(24, count);
      for (let i = 0; i < n; i++) {
        const a = rand(0, Math.PI * 2);
        const s = rand(2.5, 6.5) * k;
        this.glow.spawn({
          x: p.x, y: p.y, z: p.z + 0.2, vx: Math.cos(a) * s, vy: Math.sin(a) * s + (upward ? 2 * k : 0),
          life: rand(0.4, 0.8), size: 0.3 * k, sizeEnd: 0.05 * k, color: 0xfff1b0, colorEnd: 0xffa63c, shape: SHAPE.star, drag: 3, rotV: rand(-5, 5),
        });
      }
      if (count >= 18) this.rings.spawn(p.x, p.y, p.z + 0.3, { color: 0xffc94a, additive: true, from: 0.5 * k, to: 4.2 * k, life: 0.55, opacity: 0.6 });
    } else if (color === MOON) {
      for (let i = 0; i < Math.min(28, count + 6); i++) {
        const a = rand(0, Math.PI * 2);
        const s = rand(1.5, 5) * k;
        this.glow.spawn({
          x: p.x + rand(-0.6, 0.6) * k, y: p.y, z: p.z + 0.3, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6 + (upward ? 1.5 * k : 0),
          life: rand(0.7, 1.3), size: rand(0.22, 0.4) * k, sizeEnd: 0.04 * k, color: 0xfffbe8, colorEnd: 0xffd88a,
          shape: i % 2 ? SHAPE.star : SHAPE.ember, drag: 2, rotV: rand(-3, 3), fadeIn: 0.08,
        });
      }
      this.rings.spawn(p.x, p.y, p.z + 0.3, { color: 0xfff1c6, additive: true, from: 0.6 * k, to: 5 * k, life: 0.7, opacity: 0.45 });
    } else if (color === WATER) {
      const n = Math.min(18, count + 3);
      for (let i = 0; i < n; i++) {
        this.soft.spawn({
          x: p.x + rand(-0.3, 0.3) * k, y: p.y, z: p.z + 0.3, vx: rand(-3.5, 3.5) * k, vy: rand(2.5, 7) * k * (count >= 10 ? 1.2 : 0.7),
          life: rand(0.45, 0.8), size: rand(0.14, 0.26) * k, sizeEnd: 0.1 * k, color: 0xeaf8ff, colorEnd: 0xbfe0ff,
          shape: SHAPE.drop, gravity: -20 * k, drag: 0.5,
        });
      }
      this.rings.spawn(p.x, p.y, p.z + 0.3, { color: 0xeaf8ff, from: 0.3 * k, to: (count >= 10 ? 2.2 : 1.2) * k, life: 0.36, opacity: 0.7 });
    } else if (color === SHADOW) {
      for (let i = 0; i < 14; i++) {
        this.soft.spawn({
          x: p.x + rand(-0.8, 0.8) * k, y: p.y + rand(-0.5, 0.5) * k, z: p.z + 0.3, vx: rand(-1.5, 1.5) * k, vy: rand(-0.5, 1.2) * k,
          life: rand(0.7, 1.2), size: 0.6 * k, sizeEnd: 1.6 * k, alpha: 0.35, color: 0x3a4478, shape: SHAPE.soft, drag: 1.6, fadeIn: 0.1,
        });
      }
    } else if (ICE.has(color)) {
      const n = Math.min(24, count + 4);
      for (let i = 0; i < n; i++) {
        const a = rand(0, Math.PI * 2);
        const s = rand(3, 8) * k;
        this.soft.spawn({
          x: p.x + rand(-0.3, 0.3) * k, y: p.y, z: p.z + 0.3, vx: Math.cos(a) * s, vy: Math.abs(Math.sin(a)) * s + 2 * k,
          life: rand(0.6, 1.1), size: rand(0.24, 0.4) * k, sizeEnd: 0.18 * k, color: 0xd8f0ff, colorEnd: 0xffffff,
          shape: SHAPE.shard, gravity: -14 * k, drag: 1.2, rotV: rand(-10, 10),
        });
      }
      for (let i = 0; i < 8; i++) {
        this.glow.spawn({
          x: p.x + rand(-1, 1) * k, y: p.y + rand(-0.5, 1) * k, z: p.z + 0.4, vx: rand(-1, 1), vy: rand(-0.5, 1),
          life: rand(0.4, 0.7), size: 0.28 * k, sizeEnd: 0.02, color: 0xffffff, colorEnd: 0x9cc8ff, shape: SHAPE.star, rotV: rand(-4, 4),
        });
      }
    } else if (FIRE.has(color)) {
      const n = Math.min(18, count);
      for (let i = 0; i < n; i++) {
        this.glow.spawn({
          x: p.x + rand(-0.5, 0.5) * k, y: p.y, z: p.z + 0.3, vx: rand(-2, 2) * k, vy: rand(2, 6) * k,
          life: rand(0.6, 1.2), size: 0.26 * k, sizeEnd: 0.04 * k, color: 0xffe08a, colorEnd: 0xff4a1a,
          shape: SHAPE.ember, drag: 1.4, sway: 0.8 * k, swayFreq: 6,
        });
      }
    } else if (color === 0xcdeaff) {
      for (let i = 0; i < 12; i++) {
        this.soft.spawn({
          x: p.x + rand(-1, 1) * k, y: p.y + rand(-1.5, 1.5) * k, z: p.z + 0.5, vx: rand(10, 16) * k, vy: rand(-0.5, 0.5),
          life: rand(0.5, 0.8), size: 0.7 * k, sizeEnd: 1.6 * k, alpha: 0.3, color: 0xeaf6ff, shape: SHAPE.soft, drag: 1,
        });
      }
    } else if (count >= 12 && color !== 0xfff3dc && color !== 0xfff6e5 && color !== 0xf7f2e8 && color !== 0xf6b844 && color !== 0xd9eeff) {
      for (let i = 0; i < Math.min(18, count); i++) this._confetti(p.x, p.y, p.z + 0.3, k, rand(-5, 5) * k, rand(1, 7) * k, i % 3 === 0 ? 0xf7d35a : color);
    }
  }

  // ------------------------------------------------------------ 烟花
  startFireworks(duration) {
    this.fw.active = true;
    this.fw.until = this.time + duration;
    this.fw.timer = 0.15;
  }

  _launchShell() {
    const cam = this.camera;
    const z = rand(5, 13);
    const dist = Math.max(10, cam.position.z - z);
    const halfH = Math.tan((cam.fov * Math.PI) / 360) * dist;
    const halfW = halfH * cam.aspect;
    const x = cam.position.x + rand(-halfW * 0.78, halfW * 0.78);
    const shell = {
      x, z,
      y0: cam.position.y - halfH * 0.15,
      y1: cam.position.y + halfH * rand(0.32, 0.7),
      t: 0, dur: rand(0.7, 1.0),
      pal: pick(FIREWORKS), size: rand(0.8, 1.25), k: dist / 20, done: false,
    };
    this.fw.shells.push(shell);
    this.bus?.emit('fx:firework', 'launch', this._x01(x, shell.y0, z), shell.size);
  }

  _x01(x, y, z) {
    this.v2.set(x, y, z).project(this.camera);
    return clamp(this.v2.x * 0.5 + 0.5, 0, 1);
  }

  _burst(sh) {
    const y = sh.y1;
    const n = Math.round(58 * sh.size);
    for (let i = 0; i < n; i++) {
      const u = rand(-1, 1);
      const th = rand(0, Math.PI * 2);
      const r = Math.sqrt(1 - u * u);
      const s = rand(5.2, 8.8) * sh.k * sh.size;
      this.glow.spawn({
        x: sh.x, y, z: sh.z,
        vx: r * Math.cos(th) * s, vy: r * Math.sin(th) * s, vz: u * s * 0.4,
        life: rand(1.1, 1.7), size: 0.44 * sh.k, sizeEnd: 0.08 * sh.k,
        color: sh.pal[0], colorEnd: sh.pal[1], shape: i % 3 === 0 ? SHAPE.star : SHAPE.ember,
        gravity: -4 * sh.k, drag: 1.4, flutter: i % 4 === 0 ? 14 : 0, rotV: rand(-3, 3),
      });
    }
    this.rings.spawn(sh.x, y, sh.z, { color: sh.pal[0], additive: true, from: 0.5 * sh.k, to: 6.5 * sh.k * sh.size, life: 0.42, opacity: 0.55 });
    for (let i = 0; i < 4; i++) {
      this.soft.spawn({
        x: sh.x + rand(-1, 1) * sh.k, y: y + rand(-1, 1) * sh.k, z: sh.z - 0.5, vx: rand(-0.4, 0.4), vy: rand(-0.3, 0.2),
        life: rand(2, 3), size: 2.2 * sh.k, sizeEnd: 4 * sh.k, alpha: 0.16, color: 0x9aa3c0, shape: SHAPE.soft, drag: 0.5, fadeIn: 0.1,
      });
    }
    this.bus?.emit('fx:firework', 'burst', this._x01(sh.x, y, sh.z), sh.size);
  }

  _updateFireworks(dt) {
    const fw = this.fw;
    if (fw.active) {
      fw.timer -= dt;
      if (fw.timer <= 0) {
        this._launchShell();
        fw.timer = rand(0.35, 0.95);
      }
      if (this.time > fw.until) fw.active = false;
    }
    for (const sh of fw.shells) {
      if (sh.done) continue;
      sh.t += dt;
      const y = lerp(sh.y0, sh.y1, easeOut(sh.t / sh.dur));
      this.glow.spawn({
        x: sh.x + rand(-0.05, 0.05) * sh.k, y, z: sh.z, vx: rand(-0.3, 0.3), vy: rand(-1.5, -0.5) * sh.k,
        life: rand(0.25, 0.45), size: 0.3 * sh.k, sizeEnd: 0.04 * sh.k, color: 0xffe9b0, colorEnd: 0xff8a3c, shape: SHAPE.ember,
      });
      if (sh.t >= sh.dur) {
        sh.done = true;
        this._burst(sh);
      }
    }
    if (fw.shells.length > 12) fw.shells = fw.shells.filter((s) => !s.done);
  }

  // ------------------------------------------------------------ 每帧
  update(dt, s) {
    this.snap = s;
    this.prevVy = s.prevVy;
    const engine = this.engine;
    const interactive = s.interactive;
    let fxDt = dt;
    if (interactive) fxDt = dt * clamp(engine.timeScale ?? 1, 0.12, 1) * (engine.hitstopTimer > 0 ? 0.06 : 1);
    this.time += fxDt;

    if (this.renderer) {
      this.renderer.getDrawingBufferSize(this.bufSize);
      this.soft.setScale(this.bufSize.y, this.camera.fov);
      this.glow.setScale(this.bufSize.y, this.camera.fov);
    }

    const scene = s.scene;
    if (scene === 'study') {
      this.soft.update(fxDt, this.time);
      this.glow.update(fxDt, this.time);
      this.rings.update(fxDt, this.camera);
      return;
    }
    const acc = this.acc;
    const emit = (key, rate, fn) => {
      acc[key] += rate * fxDt;
      let guard = 0;
      while (acc[key] >= 1 && guard++ < 40) {
        acc[key] -= 1;
        fn();
      }
    };

    // 飘落花瓣
    if (scene === 'title' || scene === 'fanlou') {
      emit('petal', scene === 'title' ? 1.6 : 0.8, () => this._spawnPetal(scene === 'title'));
    }
    // 灶口火星
    if ((scene === 'title' || scene === 'fanlou') && s.floor === 1) {
      emit('ember', 3.2, () => this._spawnStoveEmber());
    }

    // 菜温：凉了起霜，滚烫冒金尘
    if (interactive && s.dishVisible) {
      const p = this.dishPos();
      const k = this._kAt(p);
      if (s.temp < 45) {
        emit('frost', (45 - s.temp) * 0.5, () =>
          this.glow.spawn({
            x: p.x + rand(-0.7, 0.7) * k, y: p.y + rand(-0.3, 0.8) * k, z: p.z + 0.5, vx: rand(-0.3, 0.3), vy: rand(-0.4, 0.2),
            life: rand(0.5, 0.9), size: rand(0.14, 0.26) * k, sizeEnd: 0.02, color: 0xe6f6ff, colorEnd: 0x8cbcff,
            shape: SHAPE.star, rotV: rand(-3, 3), fadeIn: 0.2,
          })
        );
        emit('vapor', (45 - s.temp) * 0.08, () =>
          this.soft.spawn({
            x: p.x + rand(-0.3, 0.3) * k, y: p.y - 0.1 * k, z: p.z + 0.4, vx: rand(-0.3, 0.3) * k, vy: rand(-0.6, -0.2) * k,
            life: rand(0.9, 1.4), size: 0.4 * k, sizeEnd: 1.2 * k, alpha: 0.28, color: 0xd5ecff, shape: SHAPE.soft, drag: 1.2, fadeIn: 0.2,
          })
        );
      } else if (s.temp > 88) {
        emit('heat', (s.temp - 88) * 0.55, () =>
          this.glow.spawn({
            x: p.x + rand(-0.4, 0.4) * k, y: p.y + 0.3 * k, z: p.z + 0.45, vx: rand(-0.3, 0.3), vy: rand(1.0, 2.2) * k,
            life: rand(0.5, 0.9), size: 0.17 * k, sizeEnd: 0.03 * k, color: 0xffe9a0, colorEnd: 0xff8a3a,
            shape: SHAPE.ember, sway: 0.5 * k, swayFreq: 4,
          })
        );
      }
      // 高速飞行时沿途掉落星屑
      if (s.airborne && s.speed > 7) {
        emit('trail', (s.speed - 7) * 2.6, () =>
          this.glow.spawn({
            x: p.x + rand(-0.2, 0.2) * k, y: p.y + rand(-0.2, 0.2) * k, z: p.z + 0.2, vx: rand(-0.4, 0.4), vy: rand(-0.4, 0.4),
            life: rand(0.3, 0.5), size: rand(0.14, 0.24) * k, sizeEnd: 0.02, color: 0xfff0b0, colorEnd: 0xff9a3c, shape: SHAPE.star, rotV: rand(-4, 4),
          })
        );
      }
    }

    // 灶火小灵：飞行拖尾 / 平时零星火苗
    if (interactive && engine.spiritGroup && engine.spiritGroup.visible !== false) {
      const sp = engine.spiritGroup.position;
      const kk = this._kAt(sp);
      emit('spirit', s.spiritFlying ? 70 : interactive ? 3 : 0, () =>
        this.glow.spawn({
          x: sp.x + rand(-0.15, 0.15) * kk, y: sp.y + rand(-0.15, 0.15) * kk, z: sp.z, vx: rand(-0.5, 0.5), vy: rand(0.2, 1.2) * kk,
          life: rand(0.3, 0.55), size: (s.spiritFlying ? 0.34 : 0.2) * kk, sizeEnd: 0.04 * kk, color: 0xffd36b, colorEnd: 0xff5a2a, shape: SHAPE.ember,
        })
      );
    }

    // 剧场回暖的暖尘 / 终局彩纸雨
    if ((scene === 'theater' || scene === 'finale' || scene === 'ending') && s.warmth > 0.35) {
      emit('motes', (s.warmth - 0.3) * 9, () => this._spawnStageMote());
    }
    if (scene === 'finale' || (scene === 'ending' && s.sceneTime < 12)) {
      emit('confetti', scene === 'finale' ? 34 : 18, () => this._spawnConfettiRain());
    }

    // 飞鸟
    if (scene === 'title' || scene === 'fanlou') {
      this.birdTimer -= fxDt;
      if (this.birdTimer <= 0) {
        this.birdTimer = rand(14, 26);
        this.birds.launch(this.camera);
      }
    }

    this._updateFireworks(fxDt);
    this.soft.update(fxDt, this.time);
    this.glow.update(fxDt, this.time);
    this.rings.update(fxDt, this.camera);
    this.birds.update(fxDt, this.time);
  }

  _viewAt(z) {
    const cam = this.camera;
    const dist = Math.max(2, cam.position.z - z);
    const halfH = Math.tan((cam.fov * Math.PI) / 360) * dist;
    return { halfH, halfW: halfH * cam.aspect, dist };
  }

  _spawnPetal(title) {
    const cam = this.camera;
    const z = title ? cam.position.z - rand(10, 24) : cam.position.z - rand(7, 16);
    const { halfH, halfW } = this._viewAt(z);
    const k = title ? 1.7 : 1.15;
    this.soft.spawn({
      x: cam.position.x + rand(-halfW * 1.15, halfW * 0.7),
      y: cam.position.y + halfH * rand(0.95, 1.2),
      z,
      vx: rand(0.5, 1.4), vy: rand(-1.1, -0.6), vz: rand(-0.1, 0.1),
      life: 16, size: rand(0.24, 0.36) * k, color: pick(PETALS), shape: SHAPE.petal,
      rotV: rand(-1.6, 1.6), sway: rand(0.5, 1.2) * k, swayFreq: rand(1.0, 2.0), flutter: rand(2, 4), fadeIn: 0.04, alpha: 0.95,
    });
  }

  _spawnStoveEmber() {
    const st = this.engine.vessels?.find((v) => v.id === 'steamer-1');
    if (!st || st.leafId !== 'leaf-fanlou') return;
    const ss = this.engine.screenSystem;
    const p = ss?.leafToWorld ? ss.leafToWorld('leaf-fanlou', st.lx + rand(-0.32, 0.32), (st.ly || 0) + 0.45, 0.7, this.v2) : this.v2.set(st.lx, 0.45, 0.7);
    this.glow.spawn({
      x: p.x, y: p.y, z: p.z, vx: rand(-0.35, 0.35), vy: rand(0.9, 2.0),
      life: rand(0.8, 1.5), size: rand(0.1, 0.17), sizeEnd: 0.02, color: 0xffd27a, colorEnd: 0xff3a10,
      shape: SHAPE.ember, sway: 0.5, swayFreq: rand(4, 8), drag: 0.4,
    });
  }

  _spawnStageMote() {
    const z = rand(3, 10);
    const { halfW } = this._viewAt(z);
    const k = this._viewAt(z).dist / 20;
    this.glow.spawn({
      x: this.camera.position.x + rand(-halfW, halfW), y: rand(0, 6), z,
      vx: rand(-0.4, 0.4), vy: rand(0.5, 1.4),
      life: rand(3, 5), size: rand(0.18, 0.3) * k, sizeEnd: 0.05 * k, color: 0xffe2a0, colorEnd: 0xff9a4a,
      shape: SHAPE.ember, sway: 0.6 * k, swayFreq: rand(1, 2.5), fadeIn: 0.15, alpha: 0.85,
    });
  }

  _spawnConfettiRain() {
    const z = rand(4, 16);
    const { halfH, halfW, dist } = this._viewAt(z);
    const k = dist / 20;
    this.soft.spawn({
      x: this.camera.position.x + rand(-halfW, halfW), y: this.camera.position.y + halfH * 1.05, z,
      vx: rand(-1, 1) * k, vy: rand(-3.2, -1.6) * k, life: 9,
      size: rand(0.26, 0.36) * k, color: pick(CONFETTI), shape: Math.random() < 0.25 ? SHAPE.petal : SHAPE.paper,
      gravity: -0.6 * k, drag: 0.4, rotV: rand(-6, 6), sway: 1.5 * k, swayFreq: rand(1.5, 3), flutter: rand(5, 10),
    });
  }
}

/** 远空飞鸟：靛蓝墨点"人"字，两帧振翅 */
class Birds {
  constructor(scene) {
    this.frames = [this._tex(true), this._tex(false)];
    this.list = [];
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.SpriteMaterial({ map: this.frames[0], transparent: true, depthWrite: false, opacity: 0.85 });
      const sp = new THREE.Sprite(mat);
      sp.visible = false;
      sp.layers.set(2);
      sp.userData.inkFx = true;
      scene.add(sp);
      this.list.push({ sp, active: false, vx: 0, phase: 0, baseY: 0, flap: 8 });
    }
  }

  _tex(up) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 64;
    const g = c.getContext('2d');
    g.strokeStyle = '#22305e';
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.lineWidth = 7;
    g.beginPath();
    if (up) {
      g.moveTo(10, 18);
      g.quadraticCurveTo(38, 14, 64, 40);
      g.quadraticCurveTo(90, 14, 118, 18);
    } else {
      g.moveTo(12, 46);
      g.quadraticCurveTo(38, 30, 64, 38);
      g.quadraticCurveTo(90, 30, 116, 46);
    }
    g.stroke();
    g.fillStyle = '#22305e';
    g.beginPath();
    g.ellipse(64, 39, 7, 5, 0, 0, Math.PI * 2);
    g.fill();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  launch(camera) {
    const z = BIRD_Z;
    const dist = camera.position.z - z;
    const halfH = Math.tan((camera.fov * Math.PI) / 360) * dist;
    const halfW = halfH * camera.aspect;
    const dir = Math.random() < 0.5 ? 1 : -1;
    const n = 3 + ((Math.random() * 3) | 0);
    const y0 = camera.position.y + halfH * rand(0.3, 0.62);
    const speed = rand(5.5, 8.5);
    let used = 0;
    for (const b of this.list) {
      if (b.active || used >= n) continue;
      b.active = true;
      b.sp.visible = true;
      b.vx = dir * speed * rand(0.94, 1.06);
      b.baseY = y0 + rand(-1.6, 1.6) + used * 0.5;
      b.phase = rand(0, Math.PI * 2);
      b.flap = rand(7, 10);
      b.sp.position.set(camera.position.x - dir * (halfW + 4 + used * rand(1.2, 2.4)), b.baseY, z + rand(-3, 3));
      const s = rand(1.1, 1.5);
      b.sp.scale.set(s * 1.6 * (dir > 0 ? 1 : -1), s * 0.8, 1);
      b.limit = camera.position.x + dir * (halfW + 12);
      b.dir = dir;
      used++;
    }
  }

  update(dt, time) {
    for (const b of this.list) {
      if (!b.active) continue;
      b.sp.position.x += b.vx * dt;
      b.sp.position.y = b.baseY + Math.sin(time * 1.3 + b.phase) * 0.5;
      const flapPhase = Math.sin(time * b.flap + b.phase);
      b.sp.material.map = flapPhase > 0 ? this.frames[0] : this.frames[1];
      if ((b.dir > 0 && b.sp.position.x > b.limit) || (b.dir < 0 && b.sp.position.x < b.limit)) {
        b.active = false;
        b.sp.visible = false;
      }
    }
  }
}
