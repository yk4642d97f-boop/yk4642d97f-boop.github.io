import * as THREE from 'three';
import { KP, PAT, Sculptor, kitMaterial } from '../art/ClayKit.js';

/**
 * 画与画之间的几样"道具"
 *  - 渡槽：汴河的水从画框右边漫出去，流进机关坊左边的水道口（两折排对了才有）
 *  - 开市锣：灯市左上角那面大锣。灯市冻着，人进不去；只有画外报时木人的影子举槌，才敲得到它。
 */

function waterMat() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uAlpha;
      varying vec2 vUv;
      void main() {
        float s = sin(vUv.x * 22.0 - uTime * 7.0 + sin(vUv.y * 5.0 + uTime) * 0.7);
        float streak = smoothstep(0.6, 0.98, s);
        vec3 col = mix(vec3(0.16, 0.5, 0.66), vec3(0.78, 0.96, 1.0), 0.3 + 0.7 * streak);
        float edge = smoothstep(0.0, 0.3, vUv.y) * smoothstep(1.0, 0.65, vUv.y);
        gl_FragColor = vec4(col, uAlpha * (0.6 + 0.35 * streak) * edge);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export class Aqueduct {
  constructor(scene) {
    this.mat = waterMat();
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mat);
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.userData.inkFx = true;
    scene.add(this.mesh);
    // 渡槽的木槽（两头搭在两扇画框上）
    const S = new Sculptor();
    S.box(1, 0.16, 1.2, { r: 0.04, color: KP.woodLight, color2: KP.woodDark, pat: PAT.PLANK, patScale: 1.2 });
    S.box(1, 0.4, 0.1, { r: 0.03, color: KP.woodDark }, [0, 0.18, 0.56]);
    S.box(1, 0.4, 0.1, { r: 0.03, color: KP.woodDark }, [0, 0.18, -0.56]);
    this.trough = S.build(kitMaterial(), { name: 'aqueduct-trough' });
    this.trough.visible = false;
    scene.add(this.trough);
    this.alpha = 0;
    this._a = new THREE.Vector3();
    this._b = new THREE.Vector3();
  }

  /** a、b：两头的世界坐标；on：通没通 */
  update(dt, a, b, on, elapsed) {
    this.alpha += ((on ? 1 : 0) - this.alpha) * Math.min(1, dt * 3);
    const vis = this.alpha > 0.01;
    this.mesh.visible = vis;
    this.trough.visible = vis;
    if (!vis) return;
    const len = Math.max(0.2, a.distanceTo(b));
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const mz = Math.max(a.z, b.z) + 0.25;
    this.mesh.position.set(mx, my + 0.12, mz);
    this.mesh.rotation.set(-Math.PI / 2, 0, 0);
    this.mesh.scale.set(len, 1.0, 1);
    this.trough.position.set(mx, my - 0.08, mz);
    this.trough.scale.set(len + 0.6, 1, 1);
    this.mat.uniforms.uTime.value = elapsed;
    this.mat.uniforms.uAlpha.value = this.alpha;
  }
}

export class GatheringGong {
  /**
   * @param {object} leaf 灯市那一折（leavesMap['leaf-dengshi']）
   */
  constructor(leaf, x = -8.4, y = 15.0) {
    this.x = x;
    this.y = y;
    this.r = 1.05;
    this.struck = false;
    this.swing = 0;
    this.swingVel = 0;
    this.flash = 0;
    this.group = new THREE.Group();
    this.group.position.set(x, y, -0.3);
    leaf.root.add(this.group);
    const S = new Sculptor();
    // 锣架：朱漆木架、两头卷云
    for (const sx of [-1, 1]) {
      S.box(0.22, 3.6, 0.3, { r: 0.07, color: KP.coral, color2: KP.coralDeep, pat: PAT.BANDS_V, patScale: 2 }, [sx * 1.45, -0.55, 0]);
      S.sphere(0.24, { color: KP.gold, metal: 0.5, ws: 12, hs: 10 }, [sx * 1.45, 1.38, 0]);
    }
    S.box(3.3, 0.24, 0.3, { r: 0.07, color: KP.coralDeep }, [0, 1.22, 0]);
    S.box(3.1, 0.18, 0.5, { r: 0.05, color: KP.woodDark }, [0, -2.35, 0]);
    this.frame = S.build(kitMaterial(), { name: 'gong-frame' });
    this.group.add(this.frame);
    // 锣（单独一组，挨打会荡）
    this.pivot = new THREE.Group();
    this.pivot.position.set(0, 1.1, 0.05);
    this.group.add(this.pivot);
    const G = new Sculptor();
    G.cyl(0.02, 0.02, 0.5, { color: KP.black, seg: 4 }, [-0.45, -0.2, 0]);
    G.cyl(0.02, 0.02, 0.5, { color: KP.black, seg: 4 }, [0.45, -0.2, 0]);
    G.puck(this.r, 0.12, { color: KP.brass, color2: KP.gold, pat: PAT.BANDS_V, patScale: 6, metal: 0.75, rough: 0.25, seg: 40 }, [0, -1.45, 0], [Math.PI / 2, 0, 0]);
    G.torus(this.r, 0.07, { color: KP.bronze, metal: 0.7, rough: 0.3, tseg: 40 }, [0, -1.45, 0.06]);
    G.puck(0.32, 0.14, { color: KP.gold, metal: 0.8, rough: 0.2, seg: 24 }, [0, -1.45, 0.06], [Math.PI / 2, 0, 0]);
    this.gongMesh = G.build(kitMaterial(), { name: 'gong' });
    this.pivot.add(this.gongMesh);
    // 一圈声浪
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(1.0, 1.25, 48),
      new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
    );
    this.ring.position.set(0, -0.35, 0.4);
    this.ring.userData.inkFx = true;
    this.group.add(this.ring);
    this.ringT = -1;
    // 锣心那一点"该敲这儿"的光（引导用，平时极淡）
    this.glow = new THREE.Mesh(
      new THREE.CircleGeometry(0.55, 32),
      new THREE.MeshBasicMaterial({ color: 0xffe6a0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    this.glow.position.set(0, -0.35, 0.3);
    this.glow.userData.inkFx = true;
    this.group.add(this.glow);
    this.invite = 0;
  }

  /** 锣面中心（屏风局部） */
  get center() {
    return { x: this.x, y: this.y - 0.35 };
  }

  reset() {
    this.struck = false;
    this.swing = 0;
    this.swingVel = 0;
    this.flash = 0;
    this.ringT = -1;
    this.ring.material.opacity = 0;
  }

  hit(strength = 1) {
    this.swingVel += 3.2 * strength;
    this.flash = 1;
    this.ringT = 0;
    const first = !this.struck;
    this.struck = true;
    return first;
  }

  update(dt, elapsed) {
    // 摆：阻尼弹簧
    this.swingVel += -this.swing * 38 * dt;
    this.swingVel *= Math.exp(-dt * 2.4);
    this.swing += this.swingVel * dt;
    this.pivot.rotation.x = this.swing * 0.35;
    this.pivot.rotation.z = Math.sin(elapsed * 7) * this.swing * 0.05;
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 1.6);
    if (this.ringT >= 0) {
      this.ringT += dt;
      const k = this.ringT / 0.9;
      this.ring.scale.setScalar(1 + k * 5.5);
      this.ring.material.opacity = Math.max(0, 0.85 * (1 - k));
      if (k >= 1) this.ringT = -1;
    }
    this.glow.material.opacity = this.struck ? this.flash * 0.6 : this.invite * (0.35 + 0.25 * Math.sin(elapsed * 4.5));
  }
}
