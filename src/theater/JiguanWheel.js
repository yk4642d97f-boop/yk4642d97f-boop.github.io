import * as THREE from 'three';
import { KP, PAT, Sculptor, kitMaterial } from '../art/ClayKit.js';
import { createPiyingBridgeTexture } from './PiyingTextures.js';

/** 画师留下的"打稿线"：一整座虹桥的轮廓（纸色、金边、虚线慢慢走），缺着的上半圈就是桥洞那一弧 */
function createDraftMaterial(tex, center, size) {
  return new THREE.ShaderMaterial({
    uniforms: {
      map: { value: tex },
      uOpacity: { value: 0 },
      uWarm: { value: 0 },
      uTime: { value: 0 },
      uCenter: { value: new THREE.Vector2(center.x, center.y) },
      uSize: { value: new THREE.Vector2(size.x, size.y) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      uniform float uOpacity;
      uniform float uWarm;
      uniform float uTime;
      uniform vec2 uCenter;
      uniform vec2 uSize;
      varying vec2 vUv;
      void main() {
        float lx = uCenter.x + (vUv.x - 0.5) * uSize.x;
        if (abs(lx) > 11.88) discard;
        float a = texture2D(map, vUv).a;
        float ex = 0.0055;
        float ey = ex * uSize.x / uSize.y;
        float n = texture2D(map, vUv + vec2(ex, 0.0)).a + texture2D(map, vUv - vec2(ex, 0.0)).a
          + texture2D(map, vUv + vec2(0.0, ey)).a + texture2D(map, vUv - vec2(0.0, ey)).a;
        float edge = clamp(abs(n * 0.25 - a) * 4.0, 0.0, 1.0);
        float body = smoothstep(0.3, 0.6, a);
        // 打稿虚线：沿着轮廓慢慢走
        float dash = step(0.42, fract((vUv.x * uSize.x * 0.9 + vUv.y * uSize.y * 0.9) - uTime * 0.7));
        vec3 paper = vec3(0.99, 0.95, 0.86);
        vec3 gold = vec3(1.0, 0.8, 0.36);
        vec3 col = mix(paper, gold, clamp(edge * (0.65 + 0.35 * dash) + uWarm * 0.45, 0.0, 1.0));
        float alpha = uOpacity * max(body * (0.1 + 0.22 * uWarm), edge * (0.35 + 0.4 * dash + 0.25 * uWarm));
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
  });
}

/**
 * 机关坊 · 水运仪象（取北宋苏颂《新仪象法要》里水运仪象台的"枢轮"）
 *
 * 真的枢轮：轮周挂一圈受水壶，水从上面注下来，壶一满就压下"天衡"（擒纵机构），轮子才放过去一格——
 * 所以它不是一直转，而是"满一壶、走一格"，咔、嗒、咔、嗒，一格一刻。
 *
 * 在这里：
 *  - 轮子只画了下半圈（画师没画完）。上半圈缺着的那一道弧，正好是汴河那座虹桥桥洞的弧——
 *    把剪下来的"虹桥"影子贴上去、大小对准，月轮就成了水轮（一轮明月 → 一轮水轮）。
 *  - 水从左边画框外流进来：只有汴河正好排在机关坊左手边（水道口对得上），水才过得来。
 *  - 热菜顺水漂进木渠，落进轮底的受水壶，被一格一格送到轮顶，轮顶一翻，菜就倒在编钟架上。
 */

export const WHEEL = {
  cx: -6.5,
  cy: 5.7,
  R: 3.25,
  buckets: 12,
  inletY: 3.95,
  flumeX0: -11.75,
  flumeX1: -9.35,
  flumeY0: 3.85,
  flumeY1: 3.05,
  dumpAngle: Math.PI / 3, // 一点钟方向翻壶
  stepDeg: 30,
};

function flumeY(x) {
  const t = THREE.MathUtils.clamp((x - WHEEL.flumeX0) / (WHEEL.flumeX1 - WHEEL.flumeX0), 0, 1);
  return THREE.MathUtils.lerp(WHEEL.flumeY0, WHEEL.flumeY1, t);
}

function createWaterRibbonMaterial() {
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
        vec3 deep = vec3(0.12, 0.45, 0.6);
        vec3 lite = vec3(0.7, 0.93, 1.0);
        float s = sin((vUv.x * 18.0 - uTime * 6.0) + sin(vUv.y * 6.0) * 0.8);
        float streak = smoothstep(0.65, 0.98, s);
        vec3 col = mix(deep, lite, 0.35 + 0.65 * streak);
        float edge = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.7, vUv.y);
        gl_FragColor = vec4(col, uAlpha * (0.55 + 0.35 * streak) * edge);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export class JiguanWheel {
  constructor(leaf) {
    this.leaf = leaf;
    const root = leaf.root;
    this.linked = false;
    this.complete = false;
    this.angle = 0; // 轮子转过的角度（顺时针为负）
    this.target = 0;
    this.stepTimer = 0;
    this.revealT = 0;
    this.shudder = 0;
    this.fill = 0;
    this.carry = null; // { bucket } 菜在哪个受水壶里
    this._v = new THREE.Vector3();

    // —— 木渠（从左画框的水道口斜斜通到轮底） ——
    const S = new Sculptor();
    const wood = { color: KP.woodLight, color2: KP.woodDark, pat: PAT.PLANK, patScale: 1.6 };
    const len = Math.hypot(WHEEL.flumeX1 - WHEEL.flumeX0, WHEEL.flumeY1 - WHEEL.flumeY0);
    const ang = Math.atan2(WHEEL.flumeY1 - WHEEL.flumeY0, WHEEL.flumeX1 - WHEEL.flumeX0);
    const mx = (WHEEL.flumeX0 + WHEEL.flumeX1) / 2;
    const my = (WHEEL.flumeY0 + WHEEL.flumeY1) / 2;
    S.push([mx, my - 0.18, 0.2], [0, 0, ang]);
    S.box(len + 0.3, 0.14, 1.1, { r: 0.04, ...wood });
    S.box(len + 0.3, 0.36, 0.1, { r: 0.03, ...wood }, [0, 0.16, 0.5]);
    S.box(len + 0.3, 0.36, 0.1, { r: 0.03, ...wood }, [0, 0.16, -0.5]);
    S.pop();
    // 渠下两根支柱
    for (const x of [-11.0, -9.8]) S.box(0.16, flumeY(x) - 0.3, 0.16, { r: 0.04, color: KP.woodDark }, [x, (flumeY(x) - 0.3) / 2, 0.2]);
    // 水道口：画框上一道刻出来的小拱门（对上了才有水）
    S.torus(0.62, 0.09, { color: KP.bronze, metal: 0.5, rough: 0.35, arc: Math.PI, tseg: 16 }, [WHEEL.flumeX0 + 0.05, WHEEL.flumeY0 - 0.1, 0.2], [0, Math.PI / 2, 0]);
    // 轮轴座 + 天衡（擒纵杆）
    S.box(0.5, WHEEL.cy, 0.5, { r: 0.08, color: KP.woodDark }, [WHEEL.cx, WHEEL.cy / 2, -0.9]);
    S.box(4.2, 0.16, 0.16, { r: 0.05, color: KP.bronze, metal: 0.55, rough: 0.3 }, [WHEEL.cx + 1.4, WHEEL.cy + WHEEL.R + 0.9, -0.4]);
    S.sphere(0.28, { color: KP.bronze, metal: 0.6, rough: 0.3, ws: 12, hs: 10 }, [WHEEL.cx + 3.4, WHEEL.cy + WHEEL.R + 0.6, -0.4]);
    this.staticMesh = S.build(kitMaterial(), { name: 'jiguan-flume' });
    root.add(this.staticMesh);

    // —— 枢轮：下半圈是画好的，上半圈先是一道虚线（缺） ——
    this.wheel = new THREE.Group();
    this.wheel.position.set(WHEEL.cx, WHEEL.cy, 0.05);
    root.add(this.wheel);
    const bronze = { color: KP.bronze, metal: 0.55, rough: 0.32 };
    const makeHalf = (top) => {
      const H = new Sculptor();
      // 轮辋半圈
      H.torus(WHEEL.R, 0.13, { ...bronze, arc: Math.PI, tseg: 36, rseg: 8 }, [0, 0, 0], [0, 0, top ? 0 : Math.PI]);
      H.torus(WHEEL.R - 0.55, 0.07, { color: KP.coral, arc: Math.PI, tseg: 30 }, [0, 0, 0], [0, 0, top ? 0 : Math.PI]);
      // 辐条 + 受水壶
      for (let i = 0; i < WHEEL.buckets / 2; i++) {
        const a = (top ? 0 : Math.PI) + ((i + 0.5) / (WHEEL.buckets / 2)) * Math.PI;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        H.box(WHEEL.R - 0.2, 0.09, 0.09, { r: 0.03, color: KP.woodDark }, [ca * (WHEEL.R - 0.2) * 0.5, sa * (WHEEL.R - 0.2) * 0.5, 0], [0, 0, a]);
      }
      return H.build(kitMaterial(), { name: top ? 'wheel-top' : 'wheel-bottom' });
    };
    this.bottomHalf = makeHalf(false);
    this.topHalf = makeHalf(true);
    this.topHalf.visible = false;
    this.wheel.add(this.bottomHalf, this.topHalf);
    const hub = new Sculptor();
    hub.puck(0.55, 0.5, { color: KP.mint, seg: 18 }, [0, 0, 0], [Math.PI / 2, 0, 0]);
    hub.puck(0.3, 0.6, { ...bronze, seg: 14 }, [0, 0, 0], [Math.PI / 2, 0, 0]);
    this.wheel.add(hub.build(kitMaterial(), { name: 'wheel-hub' }));
    // 缺着的上半圈：一道发亮的虚线弧（画师留下的"打稿线"）
    const dashPts = [];
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI;
      dashPts.push(new THREE.Vector3(Math.cos(a) * WHEEL.R, Math.sin(a) * WHEEL.R, 0.1));
    }
    const dashGeo = new THREE.BufferGeometry().setFromPoints(dashPts);
    this.dashMat = new THREE.LineDashedMaterial({ color: 0xffe9a8, dashSize: 0.32, gapSize: 0.22, transparent: true, opacity: 0.85 });
    this.dash = new THREE.Line(dashGeo, this.dashMat);
    this.dash.computeLineDistances();
    this.dash.userData.inkFx = true;
    this.wheel.add(this.dash);
    // 受水壶（单独的小斗，随轮转，但壶口永远朝上——真的受水壶是吊挂的）
    this.buckets = [];
    for (let i = 0; i < WHEEL.buckets; i++) {
      const B = new Sculptor();
      B.box(0.78, 0.5, 0.8, { r: 0.08, color: KP.woodLight, color2: KP.woodDark, pat: PAT.PLANK, patScale: 1.2 }, [0, -0.1, 0]);
      B.box(0.86, 0.08, 0.86, { r: 0.03, color: KP.coral }, [0, 0.17, 0]);
      const m = B.build(kitMaterial(), { name: 'bucket' });
      const water = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.62), new THREE.MeshBasicMaterial({ color: 0x8fd6ee, transparent: true, opacity: 0 }));
      water.position.y = 0.06;
      m.add(water);
      root.add(m);
      this.buckets.push({ mesh: m, water, half: null });
    }
    // 水：缝里那一道（两折之间的"渡槽"）由引擎在世界坐标里放；这里是渠里的水
    this.waterMat = createWaterRibbonMaterial();
    const wgeo = new THREE.PlaneGeometry(len, 0.9);
    this.flumeWater = new THREE.Mesh(wgeo, this.waterMat);
    this.flumeWater.position.set(mx, my + 0.05, 0.2);
    this.flumeWater.rotation.set(-Math.PI / 2 + 0.0001, 0, 0);
    this.flumeWater.rotation.order = 'ZXY';
    this.flumeWater.rotation.z = ang;
    this.flumeWater.userData.inkFx = true;
    root.add(this.flumeWater);
    // 注水细流：从渠尾落进轮底的壶
    this.fallMat = createWaterRibbonMaterial();
    this.fall = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 1.0), this.fallMat);
    this.fall.position.set(WHEEL.flumeX1 + 0.1, WHEEL.flumeY1 - 0.4, 0.25);
    this.fall.rotation.z = Math.PI / 2;
    this.fall.userData.inkFx = true;
    root.add(this.fall);
    // 打稿线：虹桥影子该落的那一档（桥洞圆心 = 轮心，桥洞半径 = 轮半径）
    {
      const sw = WHEEL.R / 0.289;
      const sh = (sw * 2.19) / 7.0;
      const c = new THREE.Vector2(WHEEL.cx, WHEEL.cy + 0.48 * sh);
      this.draftMat = createDraftMaterial(createPiyingBridgeTexture(), c, new THREE.Vector2(sw, sh));
      this.draft = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.draftMat);
      this.draft.scale.set(sw, sh, 1);
      this.draft.position.set(c.x, c.y, -0.12);
      this.draft.renderOrder = 1;
      this.draft.visible = false;
      this.draft.userData.inkFx = true;
      root.add(this.draft);
      this.draftAlpha = 0;
      this.draftWant = 0;
      this.draftWarm = 0;
    }
    this._layoutBuckets();
  }

  /** 打稿线显不显、热不热（虹桥影子离那一档越近越亮） */
  setDraft(on, warm = 0) {
    this.draftWant = on ? 1 : 0;
    this.draftWarm = warm || 0;
  }

  reset() {
    this.linked = false;
    this.complete = false;
    this.angle = 0;
    this.target = 0;
    this.stepTimer = 0;
    this.revealT = 0;
    this.shudder = 0;
    this.fill = 0;
    this.carry = null;
    this.topHalf.visible = false;
    this.dash.visible = true;
    this.waterMat.uniforms.uAlpha.value = 0;
    this.fallMat.uniforms.uAlpha.value = 0;
    this.draftAlpha = 0;
    this.draftWant = 0;
    if (this.draft) this.draft.visible = false;
    this._layoutBuckets();
  }

  setLinked(on) {
    this.linked = Boolean(on);
  }

  /** 虹桥影子离那一档有多近（0..1）：缺着的上半圈虚线越亮越暖 */
  setNear(n) {
    this.near = n || 0;
  }

  /** 某个受水壶此刻的屏风局部位置（壶口中心） */
  bucketPos(i, out = this._v) {
    const a = this._bucketAngle(i);
    return out.set(WHEEL.cx + Math.cos(a) * WHEEL.R, WHEEL.cy + Math.sin(a) * WHEEL.R - 0.05, 0.6);
  }

  _bucketAngle(i) {
    return -Math.PI / 2 - (2 * Math.PI * i) / WHEEL.buckets + this.angle;
  }

  _layoutBuckets() {
    for (let i = 0; i < this.buckets.length; i++) {
      const a = this._bucketAngle(i);
      const b = this.buckets[i];
      const upper = Math.sin(a) > 0.02;
      // 上半圈的壶要等轮子补全了才出现
      b.mesh.visible = this.complete || !upper || this.revealT > 0.5;
      b.mesh.position.set(WHEEL.cx + Math.cos(a) * WHEEL.R, WHEEL.cy + Math.sin(a) * WHEEL.R, 0.55);
    }
  }

  /**
   * 虹桥影子对上缺着的上半圈了吗？
   * info：影子在这一折里的投影信息（cx, cy, sw, sh, flip, solid）
   * 桥洞（刻空的那一轮月）在影人归一化坐标 (0, −0.48) 处，横半径 0.289·宽。
   */
  matchArch(info, loose = false) {
    if (!info || !info.visible || (!info.solid && !loose)) return { ok: false, d: 99, ratio: 0 };
    const ax = info.cx;
    const ay = info.cy - 0.48 * info.sh;
    const rx = 0.289 * info.sw;
    const d = Math.hypot(ax - WHEEL.cx, ay - WHEEL.cy);
    const ratio = rx / WHEEL.R;
    return { ok: Boolean(info.solid) && d < 0.85 && ratio > 0.8 && ratio < 1.22, d, ratio };
  }

  /** 补全：上半圈从影子里"长"出来，轮子开始一格一格地走 */
  completeWheel() {
    if (this.complete) return;
    this.complete = true;
    this.revealT = 0.001;
    this.topHalf.visible = true;
    this.topHalf.scale.setScalar(0.001);
  }

  /** 每帧：返回本帧是否走了一格（给声音） */
  update(dt, elapsed) {
    let stepped = false;
    const wAlpha = this.linked ? 1 : 0;
    const u = this.waterMat.uniforms;
    u.uTime.value = elapsed;
    u.uAlpha.value += (wAlpha - u.uAlpha.value) * Math.min(1, dt * 3);
    this.fallMat.uniforms.uTime.value = elapsed * 1.6;
    this.fallMat.uniforms.uAlpha.value = u.uAlpha.value;
    this.fill = this.linked ? Math.min(1, this.fill + dt * 0.8) : Math.max(0, this.fill - dt * 0.3);
    if (this.revealT > 0 && this.revealT < 1) {
      this.revealT = Math.min(1, this.revealT + dt * 1.4);
      const k = this.revealT;
      this.topHalf.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.08);
      this.topHalf.scale.multiplyScalar(Math.min(1, k * 1.6));
      this.dashMat.opacity = 0.85 * (1 - k);
      if (k >= 1) this.dash.visible = false;
    }
    if (!this.complete) {
      const n = this.near || 0;
      this.dashMat.opacity = Math.min(1, 0.5 + 0.3 * Math.sin(elapsed * (3.2 + n * 6)) + n * 0.45);
      this.dashMat.color.setHex(n > 0.6 ? 0xffd36b : 0xffe9a8);
      this.dash.scale.setScalar(1 + n * 0.035 * Math.sin(elapsed * 14));
    }
    // 打稿线：水到了才显；轮子补全那一下随上半圈"长"出来而淡去
    if (this.draft) {
      const want = this.complete ? 0 : this.draftWant;
      this.draftAlpha += (want - this.draftAlpha) * Math.min(1, dt * (want > this.draftAlpha ? 1.6 : 3.5));
      this.draft.visible = this.draftAlpha > 0.01;
      const u = this.draftMat.uniforms;
      u.uOpacity.value = this.draftAlpha * (0.8 + 0.2 * Math.sin(elapsed * 2.2));
      u.uWarm.value += (this.draftWarm - u.uWarm.value) * Math.min(1, dt * 8);
      u.uTime.value = elapsed;
    }
    if (this.complete && this.linked) {
      // 满一壶、走一格：天衡一放，咔嗒一声
      this.stepTimer += dt;
      if (this.stepTimer >= 0.95) {
        this.stepTimer = 0;
        this.target -= THREE.MathUtils.degToRad(WHEEL.stepDeg);
        stepped = true;
      }
    } else if (this.linked && !this.complete) {
      // 水注进来了，可半个轮子转不过去：一抽一抽地想转
      this.shudder = Math.max(0, this.shudder - dt);
      this.stepTimer += dt;
      if (this.stepTimer > 1.6) {
        this.stepTimer = 0;
        this.shudder = 0.35;
      }
    }
    // 走格的动作：先快后顿（擒纵的手感）
    const diff = this.target - this.angle;
    this.angle += diff * Math.min(1, dt * 9);
    const wob = this.shudder > 0 ? Math.sin(this.shudder * 40) * 0.025 * (this.shudder / 0.35) : 0;
    this.wheel.rotation.z = this.angle + wob;
    this._layoutBuckets();
    for (let i = 0; i < this.buckets.length; i++) {
      const a = this._bucketAngle(i);
      const low = Math.sin(a) < 0.3;
      this.buckets[i].water.material.opacity = this.linked ? (low ? 0.75 * this.fill : 0.4 * this.fill) : 0;
    }
    return stepped;
  }

  /**
   * 热菜在机关坊里与渠、轮的互动。返回 true 表示本子步由这里接管。
   * hooks: { onCatch(), onDump(vx, vy) }
   */
  dishStep(d, dt, hooks) {
    // 1) 在壶里：跟着壶走；到了一点钟方向翻出去
    if (this.carry) {
      const i = this.carry.bucket;
      const p = this.bucketPos(i);
      d.x = p.x;
      d.y = p.y + 0.45;
      d.vx = 0;
      d.vy = 0;
      d.onHostId = null;
      let a = this._bucketAngle(i) % (Math.PI * 2);
      if (a < -Math.PI) a += Math.PI * 2;
      if (a > Math.PI) a -= Math.PI * 2;
      if (this.complete && a < WHEEL.dumpAngle + 0.05 && a > 0 && Math.sin(a) > 0.5) {
        this.carry = null;
        d.vx = 3.6;
        d.vy = 3.4;
        d.launchGrace = 0.25;
        hooks.onDump?.();
      }
      return true;
    }
    if (!this.linked) return false;
    // 2) 在渠里：顺水往轮底漂
    if (d.x <= WHEEL.flumeX1 + 0.15 && d.x >= WHEEL.flumeX0 - 0.2) {
      const fy = flumeY(d.x) + 0.32;
      if (d.y <= fy + 0.35 && d.y >= fy - 0.9 && d.vy <= 1.0) {
        d.y = fy;
        d.vy = 0;
        d.vx = THREE.MathUtils.lerp(d.vx, 3.4, Math.min(1, dt * 4));
        d.onWater = true;
        // 漂到渠尾：落进正好在轮底的那只壶
        if (d.x >= WHEEL.flumeX1 - 0.1) {
          let best = 0;
          let bestY = Infinity;
          for (let i = 0; i < WHEEL.buckets; i++) {
            const p = this.bucketPos(i, new THREE.Vector3());
            if (p.x < WHEEL.cx && p.y < bestY) {
              bestY = p.y;
              best = i;
            }
          }
          this.carry = { bucket: best };
          d.onWater = false;
          hooks.onCatch?.();
        }
        return true;
      }
    }
    return false;
  }
}
