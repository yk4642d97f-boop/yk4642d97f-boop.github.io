import * as THREE from 'three';

/**
 * GPU 点精灵粒子（CPU 积分、紧凑存活区间、单次 draw call）
 * 图集 4×2：柔光 / 花瓣 / 星芒 / 彩纸 / 冰碴 / 笔触圆环 / 水滴 / 火星
 * 放在第 2 层：不参与墨线与 AO 预渲染，和原版特效同一规矩。
 */
export const SHAPE = { soft: 0, petal: 1, star: 2, paper: 3, shard: 4, ring: 5, drop: 6, ember: 7 };

let _atlas = null;
export function makeAtlas() {
  if (_atlas) return _atlas;
  const cell = 128;
  const c = document.createElement('canvas');
  c.width = cell * 4;
  c.height = cell * 2;
  const g = c.getContext('2d');
  const origin = (i) => [(i % 4) * cell + cell / 2, Math.floor(i / 4) * cell + cell / 2];

  // 0 柔光
  {
    const [x, y] = origin(0);
    const grd = g.createRadialGradient(x, y, 0, x, y, 58);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.35, 'rgba(255,255,255,0.7)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.beginPath();
    g.arc(x, y, 60, 0, Math.PI * 2);
    g.fill();
  }
  // 1 花瓣（带浅墨描边）
  {
    const [x, y] = origin(1);
    g.save();
    g.translate(x, y);
    g.beginPath();
    g.moveTo(0, 48);
    g.bezierCurveTo(42, 28, 44, -28, 10, -44);
    g.quadraticCurveTo(0, -34, -10, -44);
    g.bezierCurveTo(-44, -28, -42, 28, 0, 48);
    g.closePath();
    const pg = g.createLinearGradient(0, 48, 0, -44);
    pg.addColorStop(0, 'rgba(255,255,255,1)');
    pg.addColorStop(1, 'rgba(236,236,236,1)');
    g.fillStyle = pg;
    g.fill();
    g.lineWidth = 5;
    g.strokeStyle = 'rgba(120,120,135,1)';
    g.stroke();
    g.beginPath();
    g.moveTo(0, 40);
    g.lineTo(0, -10);
    g.lineWidth = 2.5;
    g.strokeStyle = 'rgba(205,205,215,1)';
    g.stroke();
    g.restore();
  }
  // 2 星芒
  {
    const [x, y] = origin(2);
    const grd = g.createRadialGradient(x, y, 0, x, y, 34);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.beginPath();
    g.arc(x, y, 34, 0, Math.PI * 2);
    g.fill();
    g.save();
    g.translate(x, y);
    for (let k = 0; k < 2; k++) {
      g.rotate((Math.PI / 2) * k);
      const sg = g.createLinearGradient(-58, 0, 58, 0);
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.5, 'rgba(255,255,255,1)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = sg;
      g.beginPath();
      g.ellipse(0, 0, 58, 6, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
  // 3 彩纸
  {
    const [x, y] = origin(3);
    g.fillStyle = 'rgba(255,255,255,1)';
    g.fillRect(x - 34, y - 22, 68, 44);
    g.fillStyle = 'rgba(215,215,225,1)';
    g.fillRect(x - 34, y - 1, 68, 3);
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(140,140,155,1)';
    g.strokeRect(x - 34, y - 22, 68, 44);
  }
  // 4 冰碴
  {
    const [x, y] = origin(4);
    g.beginPath();
    g.moveTo(x - 30, y + 34);
    g.lineTo(x + 6, y - 46);
    g.lineTo(x + 34, y + 20);
    g.closePath();
    g.fillStyle = 'rgba(255,255,255,0.92)';
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = 'rgba(255,255,255,1)';
    g.stroke();
    g.beginPath();
    g.moveTo(x + 6, y - 40);
    g.lineTo(x - 4, y + 22);
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(190,205,230,1)';
    g.stroke();
  }
  // 5 笔触圆环
  {
    const [x, y] = origin(5);
    g.save();
    g.translate(x, y);
    for (let i = 0; i < 60; i++) {
      const a0 = (i / 60) * Math.PI * 2;
      const a1 = ((i + 1.4) / 60) * Math.PI * 2;
      const w = 7 + 5 * Math.sin(i * 0.37) + 3 * Math.sin(i * 1.3);
      g.beginPath();
      g.arc(0, 0, 50, a0, a1);
      g.lineWidth = Math.max(2, w);
      g.strokeStyle = `rgba(255,255,255,${0.75 + 0.25 * Math.sin(i * 0.21)})`;
      g.stroke();
    }
    g.restore();
  }
  // 6 水滴
  {
    const [x, y] = origin(6);
    const grd = g.createRadialGradient(x - 8, y - 8, 2, x, y, 30);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.3, 'rgba(235,235,235,1)');
    grd.addColorStop(1, 'rgba(200,200,200,1)');
    g.fillStyle = grd;
    g.beginPath();
    g.arc(x, y, 28, 0, Math.PI * 2);
    g.fill();
  }
  // 7 火星
  {
    const [x, y] = origin(7);
    const grd = g.createRadialGradient(x, y, 0, x, y, 40);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.18, 'rgba(255,255,255,0.95)');
    grd.addColorStop(0.45, 'rgba(255,255,255,0.3)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.beginPath();
    g.arc(x, y, 40, 0, Math.PI * 2);
    g.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  _atlas = tex;
  return tex;
}

const VERT = /* glsl */ `
  attribute vec3 aColor;
  attribute vec4 aData;
  uniform float uScale;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vRot;
  varying float vShape;
  void main() {
    vec4 mv = modelViewMatrix * vec4( position, 1.0 );
    gl_Position = projectionMatrix * mv;
    float dist = max( 0.2, -mv.z );
    gl_PointSize = aData.y > 0.002 ? aData.x * uScale / dist : 0.0;
    vColor = aColor;
    vAlpha = aData.y;
    vRot = aData.z;
    vShape = aData.w;
  }
`;

const FRAG = /* glsl */ `
  uniform sampler2D uAtlas;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vRot;
  varying float vShape;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float c = cos( vRot );
    float s = sin( vRot );
    p = mat2( c, -s, s, c ) * p * 1.08 + 0.5;
    if ( p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 ) discard;
    float sh = floor( vShape + 0.5 );
    vec2 cell = vec2( mod( sh, 4.0 ), floor( sh / 4.0 ) );
    vec2 uv = vec2( ( cell.x + p.x ) / 4.0, 1.0 - ( cell.y + p.y ) / 2.0 );
    vec4 tex = texture2D( uAtlas, uv );
    float a = tex.a * vAlpha;
    if ( a < 0.004 ) discard;
    gl_FragColor = vec4( tex.rgb * vColor, a );
  }
`;

const _c = new THREE.Color();

export class ParticleSystem {
  constructor(scene, { max = 800, additive = false, atlas = makeAtlas(), renderOrder = 6 } = {}) {
    this.max = max;
    this.alive = 0;
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.data = new Float32Array(max * 4);
    this.posAttr = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.colAttr = new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage);
    this.dataAttr = new THREE.BufferAttribute(this.data, 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.posAttr);
    geo.setAttribute('aColor', this.colAttr);
    geo.setAttribute('aData', this.dataAttr);
    geo.setDrawRange(0, 0);
    this.geo = geo;

    // 模拟数组（SoA）
    this.vel = new Float32Array(max * 3);
    this.c0 = new Float32Array(max * 3);
    this.c1 = new Float32Array(max * 3);
    this.age = new Float32Array(max);
    this.life = new Float32Array(max);
    this.size0 = new Float32Array(max);
    this.size1 = new Float32Array(max);
    this.alpha0 = new Float32Array(max);
    this.rot = new Float32Array(max);
    this.rotV = new Float32Array(max);
    this.grav = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.sway = new Float32Array(max);
    this.swayF = new Float32Array(max);
    this.phase = new Float32Array(max);
    this.fadeIn = new Float32Array(max);
    this.shape = new Float32Array(max);
    this.flutter = new Float32Array(max);

    this.material = new THREE.ShaderMaterial({
      uniforms: { uAtlas: { value: atlas }, uScale: { value: 900 } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = renderOrder;
    this.points.layers.set(2);
    this.points.userData.inkFx = true;
    scene.add(this.points);
  }

  setScale(drawingBufferHeight, fovDeg) {
    this.material.uniforms.uScale.value = drawingBufferHeight / (2 * Math.tan((fovDeg * Math.PI) / 360));
  }

  spawn(o) {
    if (this.alive >= this.max) return -1;
    const i = this.alive++;
    const i3 = i * 3;
    this.pos[i3] = o.x;
    this.pos[i3 + 1] = o.y;
    this.pos[i3 + 2] = o.z ?? 0;
    this.vel[i3] = o.vx ?? 0;
    this.vel[i3 + 1] = o.vy ?? 0;
    this.vel[i3 + 2] = o.vz ?? 0;
    _c.set(o.color ?? 0xffffff);
    this.c0[i3] = _c.r;
    this.c0[i3 + 1] = _c.g;
    this.c0[i3 + 2] = _c.b;
    if (o.colorEnd !== undefined) _c.set(o.colorEnd);
    this.c1[i3] = _c.r;
    this.c1[i3 + 1] = _c.g;
    this.c1[i3 + 2] = _c.b;
    this.age[i] = 0;
    this.life[i] = Math.max(0.05, o.life ?? 1);
    this.size0[i] = o.size ?? 0.4;
    this.size1[i] = o.sizeEnd ?? this.size0[i];
    this.alpha0[i] = o.alpha ?? 1;
    this.rot[i] = o.rot ?? Math.random() * Math.PI * 2;
    this.rotV[i] = o.rotV ?? 0;
    this.grav[i] = o.gravity ?? 0;
    this.drag[i] = o.drag ?? 0;
    this.sway[i] = o.sway ?? 0;
    this.swayF[i] = o.swayFreq ?? 1.5;
    this.phase[i] = Math.random() * Math.PI * 2;
    this.fadeIn[i] = o.fadeIn ?? 0;
    this.shape[i] = o.shape ?? SHAPE.soft;
    this.flutter[i] = o.flutter ?? 0;
    return i;
  }

  _copy(dst, src) {
    const d3 = dst * 3;
    const s3 = src * 3;
    for (let k = 0; k < 3; k++) {
      this.pos[d3 + k] = this.pos[s3 + k];
      this.vel[d3 + k] = this.vel[s3 + k];
      this.c0[d3 + k] = this.c0[s3 + k];
      this.c1[d3 + k] = this.c1[s3 + k];
    }
    this.age[dst] = this.age[src];
    this.life[dst] = this.life[src];
    this.size0[dst] = this.size0[src];
    this.size1[dst] = this.size1[src];
    this.alpha0[dst] = this.alpha0[src];
    this.rot[dst] = this.rot[src];
    this.rotV[dst] = this.rotV[src];
    this.grav[dst] = this.grav[src];
    this.drag[dst] = this.drag[src];
    this.sway[dst] = this.sway[src];
    this.swayF[dst] = this.swayF[src];
    this.phase[dst] = this.phase[src];
    this.fadeIn[dst] = this.fadeIn[src];
    this.shape[dst] = this.shape[src];
    this.flutter[dst] = this.flutter[src];
  }

  clear() {
    this.alive = 0;
    this.geo.setDrawRange(0, 0);
  }

  update(dt, time) {
    let i = 0;
    while (i < this.alive) {
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) {
        this.alive -= 1;
        if (i !== this.alive) this._copy(i, this.alive);
        continue;
      }
      const i3 = i * 3;
      const dr = this.drag[i];
      if (dr > 0) {
        const k = Math.exp(-dr * dt);
        this.vel[i3] *= k;
        this.vel[i3 + 1] *= k;
        this.vel[i3 + 2] *= k;
      }
      this.vel[i3 + 1] += this.grav[i] * dt;
      let sx = 0;
      if (this.sway[i] > 0) sx = Math.sin(time * this.swayF[i] + this.phase[i]) * this.sway[i];
      this.pos[i3] += (this.vel[i3] + sx) * dt;
      this.pos[i3 + 1] += this.vel[i3 + 1] * dt;
      this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      this.rot[i] += this.rotV[i] * dt;

      const t = this.age[i] / this.life[i];
      const fi = this.fadeIn[i];
      const aIn = fi > 0 ? Math.min(1, t / fi) : 1;
      const aOut = t < 0.62 ? 1 : 1 - (t - 0.62) / 0.38;
      let alpha = this.alpha0[i] * aIn * aOut * aOut;
      let size = this.size0[i] + (this.size1[i] - this.size0[i]) * t;
      if (this.flutter[i] > 0) size *= 0.75 + 0.25 * Math.abs(Math.sin(time * this.flutter[i] + this.phase[i]));
      const i4 = i * 4;
      this.data[i4] = size;
      this.data[i4 + 1] = alpha;
      this.data[i4 + 2] = this.rot[i];
      this.data[i4 + 3] = this.shape[i];
      this.col[i3] = this.c0[i3] + (this.c1[i3] - this.c0[i3]) * t;
      this.col[i3 + 1] = this.c0[i3 + 1] + (this.c1[i3 + 1] - this.c0[i3 + 1]) * t;
      this.col[i3 + 2] = this.c0[i3 + 2] + (this.c1[i3 + 2] - this.c0[i3 + 2]) * t;
      i += 1;
    }
    this.geo.setDrawRange(0, this.alive);
    if (this.alive > 0) {
      this.posAttr.needsUpdate = true;
      this.colAttr.needsUpdate = true;
      this.dataAttr.needsUpdate = true;
    }
  }
}

/** 笔触圆环冲击波（面朝镜头的平面） */
export class RingPool {
  constructor(scene, n = 16) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const g = c.getContext('2d');
    g.translate(128, 128);
    for (let i = 0; i < 90; i++) {
      const a0 = (i / 90) * Math.PI * 2;
      const a1 = ((i + 1.5) / 90) * Math.PI * 2;
      const w = 9 + 6 * Math.sin(i * 0.31) + 4 * Math.sin(i * 1.7);
      g.beginPath();
      g.arc(0, 0, 104, a0, a1);
      g.lineWidth = Math.max(3, w);
      g.strokeStyle = `rgba(255,255,255,${0.7 + 0.3 * Math.sin(i * 0.19)})`;
      g.stroke();
    }
    this.tex = new THREE.CanvasTexture(c);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.geo = new THREE.PlaneGeometry(1, 1);
    this.pool = [];
    for (let i = 0; i < n; i++) {
      const mat = new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false, opacity: 0, color: 0xffffff });
      const mesh = new THREE.Mesh(this.geo, mat);
      mesh.visible = false;
      mesh.layers.set(2);
      mesh.renderOrder = 5;
      mesh.userData.inkFx = true;
      scene.add(mesh);
      this.pool.push({ mesh, age: 0, life: 1, from: 0.5, to: 2, op: 0.9, active: false, spin: 0, rot0: 0 });
    }
  }

  spawn(x, y, z, o = {}) {
    let r = this.pool.find((p) => !p.active);
    if (!r) r = this.pool.reduce((a, b) => (a.age / a.life > b.age / b.life ? a : b));
    r.active = true;
    r.age = 0;
    r.life = o.life ?? 0.42;
    r.from = o.from ?? 0.5;
    r.to = o.to ?? 2.4;
    r.op = o.opacity ?? 0.9;
    r.spin = o.spin ?? (Math.random() - 0.5) * 2;
    r.mesh.position.set(x, y, z);
    r.mesh.material.color.set(o.color ?? 0xfff0d0);
    r.mesh.material.blending = o.additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    r.rot0 = Math.random() * Math.PI * 2;
    r.mesh.visible = true;
  }

  update(dt, camera) {
    for (const r of this.pool) {
      if (!r.active) continue;
      r.age += dt;
      const t = r.age / r.life;
      if (t >= 1) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const e = 1 - Math.pow(1 - t, 3);
      const s = r.from + (r.to - r.from) * e;
      r.mesh.scale.set(s, s, 1);
      if (camera) r.mesh.quaternion.copy(camera.quaternion);
      r.mesh.rotateZ(r.rot0 + r.age * r.spin);
      r.mesh.material.opacity = r.op * Math.pow(1 - t, 1.4);
    }
  }
}
