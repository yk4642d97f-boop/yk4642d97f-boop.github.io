import * as THREE from 'three';
import { KP, PAT, Sculptor, kitMaterial } from '../art/ClayKit.js';
import { PUPPETS } from './PuppetTheater.js';

/**
 * 案上戏 · 终局（重屏之后的那一层）
 *
 * 合卷那一刻，四件影人的彩影一齐落回各自出身的那一折（樊楼的祥云、汴河的虹桥、机关坊的木人、灯市的龙），
 * 整台戏被拷成一幅画。镜头一退：那是秀才书房里的一架四折屏风——灯檠还亮着，四个影子却从画里退了下去，
 * 只剩下四块"留白"（计白当黑：画里缺的那一块，本身就是形）。
 *
 * 那四块白，就是刚才那四个影子在画里的位置与轮廓——是拷帧那一刻量出来的，分毫不差。
 * 案头四样东西：如意的云头、桥形笔架、幞头小木人、盘龙镇纸——它们在灯前的影子，正是那四件影人。
 * 把东西提到灯前，影子靠近那块白就会"落"进去（位置、远近一步到位），白里重新显出原来那片彩影，那一折就醒了。
 *
 * 四影归位，人还睡着。案头那方砚台，墨池满满的——一碰，墨泼了秀才一袖，他一个激灵坐起来：
 * 唐人王洽作画，先把墨泼在绢上，再顺着墨迹画成山水，叫"泼墨"。这一泼，泼醒了一个梦。
 */

function shadowMat(tex) {
  return new THREE.ShaderMaterial({
    uniforms: {
      map: { value: tex },
      uInk: { value: new THREE.Color(0x161a36) },
      uOpacity: { value: 0 },
      uDye: { value: 0.35 },
      uBlur: { value: 0.003 },
      uTime: { value: 0 },
      uRim: { value: 0 },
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
      uniform vec3 uInk;
      uniform float uOpacity;
      uniform float uDye;
      uniform float uBlur;
      uniform float uTime;
      uniform float uRim;
      varying vec2 vUv;
      void main() {
        vec4 c0 = texture2D(map, vUv);
        float a = c0.a * 0.4 + texture2D(map, vUv + vec2(uBlur, 0.0)).a * 0.15 + texture2D(map, vUv - vec2(uBlur, 0.0)).a * 0.15
          + texture2D(map, vUv + vec2(0.0, uBlur)).a * 0.15 + texture2D(map, vUv - vec2(0.0, uBlur)).a * 0.15;
        float m = smoothstep(0.25, 0.7, a);
        float rim = smoothstep(0.16, 0.42, a) * (1.0 - smoothstep(0.5, 0.92, a));
        if (max(m, rim * uRim) < 0.01) discard;
        float lum = dot(sqrt(max(c0.rgb, vec3(0.0))), vec3(0.299, 0.587, 0.114));
        vec3 col = mix(uInk, c0.rgb * (0.9 + 0.1 * sin(uTime * 7.0)), smoothstep(0.12, 0.7, lum) * uDye);
        col = mix(col, vec3(1.0, 0.82, 0.42), clamp(rim * uRim * 2.0, 0.0, 0.9));
        gl_FragColor = vec4(col, max(m, rim * uRim) * uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/** 一滩墨：边缘不齐、带几个溅点，中间一抹亮（墨是湿的） */
function inkBlotTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.translate(128, 128);
  g.fillStyle = '#ffffff';
  g.beginPath();
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const r = 82 + Math.sin(a * 3 + 0.7) * 16 + Math.sin(a * 7 + 1.3) * 9 + Math.sin(a * 13) * 4;
    const x = Math.cos(a) * r * 1.15;
    const y = Math.sin(a) * r * 0.8;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.closePath();
  g.fill();
  for (const [x, y, r] of [[-112, 22, 9], [-100, -40, 6], [96, 58, 7], [-60, 76, 5], [118, -30, 4], [30, -88, 6]]) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

const ITEMS = [
  { id: 'ruyi', name: '如意', puppet: 'cloud', voice: 'flute', slot: 0 },
  { id: 'brushrest', name: '桥形笔架', puppet: 'bridge', voice: 'zheng', slot: 1 },
  { id: 'figure', name: '幞头木人', puppet: 'figure', voice: 'bells', slot: 2 },
  { id: 'dragon', name: '盘龙镇纸', puppet: 'dragon', voice: 'sheng', slot: 3 },
];

/** 拷帧量不到时（调试直跳）用的四块留白：大致是四个影子在四扇画上的位置（画面坐标） */
const FALLBACK_RECTS = [
  { u0: 0.04, v0: 0.6, u1: 0.13, v1: 0.69 },
  { u0: 0.27, v0: 0.33, u1: 0.42, v1: 0.42 },
  { u0: 0.62, v0: 0.4, u1: 0.665, v1: 0.55 },
  { u0: 0.79, v0: 0.62, u1: 0.93, v1: 0.68 },
];

const K_MIN = 1.2;
const K_MAX = 4.0;
const K_TARGET = 2.0;

export class TableStage {
  /**
   * @param {import('./StudyFinale.js').StudyFinale} study
   * @param {(kind:string, param?:any)=>void} audio
   */
  constructor(study, audio) {
    this.study = study;
    this.audio = audio || (() => {});
    this.root = study.root;
    this.active = false;
    this.prepared = false;
    this.phase = 'idle';
    this.t = 0;
    this.items = [];
    this.slots = [];
    this.held = null;
    this.mouse = new THREE.Vector2(0, 0);
    this.ray = new THREE.Raycaster();
    this._v = new THREE.Vector3();
    this._w = new THREE.Vector3();
    this._m = new THREE.Vector3();
    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this.done = false;
    this.cool = 0;
    this.lightT = 0;
    this._buildLampStand();
    this._buildItems();
    this._buildInk();
  }

  // —— 灯檠：一盏立在书案左前的油灯（戏里那盏影戏灯，原来是它） ——
  _buildLampStand() {
    const S = new Sculptor();
    S.puck(0.55, 0.12, { color: KP.bronze, metal: 0.55, rough: 0.35, seg: 20 }, [0, 0.06, 0]);
    S.cyl(0.06, 0.08, 4.0, { color: KP.bronze, metal: 0.55, rough: 0.35, seg: 10 }, [0, 2.1, 0]);
    S.lathe([[0, 0], [0.42, 0.02], [0.46, 0.1], [0.34, 0.16], [0, 0.15]], { color: KP.bronze, metal: 0.6, rough: 0.3, seg: 18 }, [0, 4.1, 0]);
    S.lathe([[0, 0], [0.3, 0.0], [0.33, 0.1], [0.24, 0.16], [0, 0.15]], { color: 0xf2e7cf, color2: KP.cobalt, pat: PAT.BANDS_V, patScale: 3, rough: 0.3, seg: 18 }, [0, 4.25, 0]);
    this.lampStand = S.build(kitMaterial(), { name: 'study-lampstand' });
    this.lampStand.position.set(4.0, 0, 2.7);
    this.root.add(this.lampStand);
    this.flame = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffd36b }));
    this.flame.scale.set(0.8, 1.6, 0.8);
    this.flame.position.set(4.0, 4.62, 2.7);
    this.root.add(this.flame);
    this.flameLight = new THREE.PointLight(0xffb45a, 0, 18, 1.4);
    this.flameLight.position.copy(this.flame.position);
    this.root.add(this.flameLight);
    this.L = this.flame.position; // 影子的灯心（书房局部）
    this.lampStand.visible = false;
    this.flame.visible = false;
  }

  // —— 案头四样 + 砚台 ——
  _buildItems() {
    const mk = (fn, name) => {
      const S = new Sculptor();
      fn(S);
      return S.build(kitMaterial(), { name });
    };
    const jade = { color: 0x7fcfae, color2: 0x4fa685, pat: PAT.STRIPE_U, patScale: 6, rough: 0.25 };
    const meshes = {
      ruyi: mk((S) => {
        S.tube([[-0.9, 0, 0], [-0.3, 0.06, 0], [0.3, 0.02, 0], [0.75, 0.12, 0]], 0.06, { ...jade, rseg: 8 });
        // 灵芝云头（如意的头就是一朵云）
        for (const [x, y, r] of [[0.95, 0.22, 0.2], [0.78, 0.32, 0.13], [1.12, 0.33, 0.13], [0.95, 0.4, 0.12], [0.72, 0.18, 0.1], [1.18, 0.18, 0.1]]) S.sphere(r, { ...jade, ws: 12, hs: 10 }, [x, y, 0], null, [1, 0.8, 0.5]);
        S.sphere(0.1, { color: KP.gold, metal: 0.6, ws: 10, hs: 8 }, [-0.9, 0, 0]);
        S.torus(0.09, 0.025, { color: KP.coral, tseg: 12 }, [-0.98, -0.05, 0]);
      }, 'desk-ruyi'),
      brushrest: mk((S) => {
        const cel = { color: 0x9ad9c4, color2: 0x6cc0a8, pat: PAT.STRIPE_U, patScale: 8, rough: 0.2 };
        // 桥形笔架：一座单拱小桥（拱洞正好搁一支笔）
        S.box(1.5, 0.12, 0.3, { r: 0.05, ...cel }, [0, 0.06, 0]);
        S.torus(0.32, 0.07, { ...cel, arc: Math.PI, tseg: 16 }, [0, 0.12, 0]);
        S.tube([[-0.75, 0.14, 0], [-0.4, 0.34, 0], [0, 0.46, 0], [0.4, 0.34, 0], [0.75, 0.14, 0]], 0.06, { ...cel, rseg: 8 });
        for (const x of [-0.6, -0.3, 0.3, 0.6]) S.cyl(0.015, 0.015, 0.14, { color: KP.coral, seg: 5 }, [x, 0.38 - Math.abs(x) * 0.25, 0.1]);
      }, 'desk-brushrest'),
      figure: mk((S) => {
        S.lathe([[0, 0], [0.18, 0], [0.2, 0.08], [0.15, 0.5], [0.11, 0.62], [0, 0.64]], { color: KP.coral, color2: KP.coralDeep, pat: PAT.DOTS_SMALL, patScale: 6, seg: 14 }, [0, 0, 0]);
        S.sphere(0.12, { color: KP.skin, ws: 12, hs: 10 }, [0, 0.74, 0]);
        S.box(0.22, 0.12, 0.2, { r: 0.04, color: KP.lacquer }, [0, 0.86, 0]);
        S.box(0.5, 0.025, 0.05, { r: 0.01, color: KP.lacquer }, [0, 0.84, -0.02]);
        S.cyl(0.02, 0.02, 0.36, { color: KP.woodDark, seg: 6 }, [0.17, 0.42, 0.06], [0, 0, 0.5]);
        S.sphere(0.05, { color: KP.gold, ws: 8, hs: 6 }, [0.27, 0.58, 0.06]);
        S.puck(0.22, 0.05, { color: KP.woodDark, seg: 16 }, [0, 0.0, 0]);
      }, 'desk-figure'),
      dragon: mk((S) => {
        const br = { color: KP.bronze, color2: KP.gold, pat: PAT.BANDS_V, patScale: 8, metal: 0.65, rough: 0.3 };
        S.box(1.4, 0.1, 0.32, { r: 0.04, color: KP.lacquer }, [0, 0.05, 0]);
        S.tube([[-0.65, 0.12, 0], [-0.35, 0.3, 0.05], [-0.05, 0.14, -0.05], [0.25, 0.32, 0.04], [0.5, 0.2, 0]], 0.07, { ...br, rseg: 8 });
        S.sphere(0.12, { ...br, ws: 12, hs: 10 }, [0.6, 0.26, 0]);
        S.cone(0.04, 0.2, { color: KP.coral, seg: 6 }, [0.58, 0.42, 0], [0, 0, -0.4]);
      }, 'desk-dragon'),
    };
    // 案头摆放：书案局部坐标（案面 y≈0.78），开演时换算到书房里
    this.restLocal = {
      ruyi: [-0.78, 0.79, 0.4, 0.15],
      brushrest: [-0.12, 0.79, 0.42, -0.05],
      dragon: [0.42, 0.79, 0.38, 0.1],
      figure: [0.86, 0.79, 0.16, 0.0],
    };
    for (const def of ITEMS) {
      const mesh = meshes[def.id];
      mesh.scale.setScalar(0.62);
      mesh.visible = false;
      this.root.add(mesh);
      const tex = PUPPETS[def.puppet].tex();
      const sm = shadowMat(tex);
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sm);
      shadow.visible = false;
      shadow.renderOrder = 3;
      shadow.userData.inkKeep = true;
      this.root.add(shadow);
      const halo = new THREE.Mesh(
        new THREE.RingGeometry(0.42, 0.52, 32),
        new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
      );
      halo.rotation.x = -Math.PI / 2;
      this.root.add(halo);
      const pd = PUPPETS[def.puppet];
      this.items.push({
        ...def,
        def,
        aspect: pd.h / pd.w,
        mesh,
        shadow,
        sm,
        halo,
        rest: new THREE.Vector3(),
        restRy: 0,
        s: new THREE.Vector3(),
        k: K_TARGET,
        kWant: K_TARGET,
        w0: 0.6,
        lift: 0,
        locked: false,
        lockT: 0,
        snapped: false,
        snapT: 0,
        fade: 0,
      });
    }
  }

  // —— 砚台：一方端砚、墨池满满；一碰就翻 ——
  _buildInk() {
    const desk = this.study.desk;
    // 翻倒的轴在砚台靠秀才那一边的底棱上：砚台挂在一个枢轴组里
    this.inkPivot = new THREE.Group();
    this.inkPivot.position.set(0.47, 0.775, -0.12);
    this.inkPivot.rotation.y = 0.25;
    desk.add(this.inkPivot);
    const S = new Sculptor();
    const stone = { color: 0x3b3f52, color2: 0x2a2d3c, pat: PAT.SPRINKLE, patScale: 5, rough: 0.5 };
    S.box(0.34, 0.07, 0.24, { r: 0.03, ...stone }, [0.17, 0.035, 0]);
    S.box(0.3, 0.02, 0.2, { r: 0.02, color: 0x24273a, rough: 0.35 }, [0.17, 0.072, 0]);
    // 一支墨锭斜搭在砚上
    S.box(0.05, 0.05, 0.2, { r: 0.015, color: 0x1a1c28, color2: KP.gold, pat: PAT.CENTER_BAND, aspect: 0.2 }, [0.26, 0.11, 0.05], [0.4, 0.6, 0]);
    this.inkstone = S.build(kitMaterial(), { name: 'desk-inkstone' });
    this.inkPivot.add(this.inkstone);
    // 墨池：一汪亮亮的黑
    this.inkWell = new THREE.Mesh(new THREE.CircleGeometry(0.09, 24), new THREE.MeshStandardMaterial({ color: 0x07080f, roughness: 0.08, metalness: 0.2 }));
    this.inkWell.rotation.x = -Math.PI / 2;
    this.inkWell.position.set(0.12, 0.084, 0);
    this.inkPivot.add(this.inkWell);
    this.inkPivot.visible = false;
    // 墨泼在案上的那一滩（书案局部，贴着案面）
    this.puddleMat = new THREE.MeshBasicMaterial({ map: null, alphaMap: inkBlotTexture(), color: 0x05060d, transparent: true, opacity: 0, depthWrite: false });
    this.puddle = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.puddleMat);
    this.puddle.rotation.x = -Math.PI / 2;
    this.puddle.position.set(0.5, 0.826, 0.0);
    this.puddle.visible = false;
    this.puddle.renderOrder = 2;
    desk.add(this.puddle);
    // 溅起来的墨点
    this.drops = [];
    const dm = new THREE.MeshBasicMaterial({ color: 0x0b0d18 });
    for (let i = 0; i < 12; i++) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.018 + (i % 3) * 0.008, 6, 5), dm);
      d.visible = false;
      desk.add(d);
      this.drops.push({ mesh: d, v: new THREE.Vector3(), life: 0 });
    }
    // 砚台底下那一圈"该碰这儿"的暖光
    this.inkHalo = new THREE.Mesh(
      new THREE.RingGeometry(0.2, 0.26, 32),
      new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
    );
    this.inkHalo.rotation.x = -Math.PI / 2;
    this.inkHalo.position.set(0.64, 0.79, -0.08);
    desk.add(this.inkHalo);
  }

  /** 书案前、灯檠后：看得见案头、灯、屏风四扇（书房的推镜终点 = 案上戏的机位，中间不再挪第二次） */
  computeCamera(aspect) {
    const O = this.root.position;
    const back = THREE.MathUtils.clamp(1.7 / (aspect || 1.6), 1, 1.5);
    this.camPos.set(O.x + 1.9, O.y + 5.1, O.z + 12.4 * back);
    this.camLook.set(O.x + 1.0, O.y + 4.3, O.z - 2.0);
    return { pos: this.camPos, look: this.camLook };
  }

  /** 泼墨、惊醒那一下：镜头凑到书案前，看秀才一个激灵坐起来 */
  _wakeCamera(outPos, outLook) {
    const desk = this.study.desk;
    desk.updateMatrixWorld(true);
    // 从书案右前方看过去（灯檠在左，不挡镜头）：秀才的脸、砚台、那一滩墨、那碗菜都在框里
    desk.localToWorld(outPos.set(0.78, 1.95, 1.5));
    desk.localToWorld(outLook.set(0.18, 0.9, -0.12));
  }

  /** 屏风上四块留白（书房局部）：由拷帧那一刻量出的画面矩形换算 */
  _layoutSlots(rects) {
    const st = this.study;
    const W = st.screenW;
    const H = st.screenH;
    const sp = st.screen.position;
    this.slots = [];
    for (let i = 0; i < 4; i++) {
      const r = (rects && rects[i]) || FALLBACK_RECTS[i];
      const uc = (r.u0 + r.u1) / 2;
      const vc = (r.v0 + r.v1) / 2;
      const w = Math.max(0.15, (r.u1 - r.u0) * W);
      const h = Math.max(0.15, (r.v1 - r.v0) * H);
      this.slots.push({ i, rect: r, center: new THREE.Vector3(sp.x + (uc - 0.5) * W, sp.y + (vc - 0.5) * H, sp.z + 0.04), w, h, filled: false });
    }
    for (const it of this.items) {
      const s = this.slots[it.slot];
      it.slotRef = s;
      // 影子的"本尺寸"：远近在中间（k≈2）时正好盖满那块白
      it.w0 = s.w / K_TARGET;
      it.capture = Math.max(0.42, Math.min(s.w, s.h) * 1.1);
      it.release = it.capture * 2.3;
    }
  }

  /** 书房一现身就摆好：灯檠点着、四样东西在案头、砚台在秀才手边（不等案上戏开演才"闪"出来） */
  prepare(rects) {
    this.prepared = true;
    this.active = false;
    this.done = false;
    this.phase = 'idle';
    this.t = 0;
    this.held = null;
    this.cool = 0;
    this.lightT = 0;
    this.lampStand.visible = true;
    this.flame.visible = true;
    this.flameLight.intensity = 0;
    const desk = this.study.desk;
    desk.updateMatrixWorld(true);
    const toStudy = (lx, ly, lz) => desk.localToWorld(new THREE.Vector3(lx, ly, lz)).sub(this.root.position);
    for (const it of this.items) {
      const [lx, ly, lz, ry] = this.restLocal[it.id];
      it.rest.copy(toStudy(lx, ly, lz));
      it.restRy = ry + desk.rotation.y;
      it.mesh.visible = true;
      it.mesh.position.copy(it.rest);
      it.mesh.rotation.set(0, it.restRy, 0);
      it.locked = false;
      it.lockT = 0;
      it.snapped = false;
      it.snapT = 0;
      it.lift = 0;
      it.fade = 0;
      it.k = K_TARGET;
      it.kWant = K_TARGET;
      it.shadow.visible = false;
      it.sm.uniforms.uOpacity.value = 0;
      it.halo.material.opacity = 0;
    }
    this._layoutSlots(rects);
    this.inkPivot.visible = true;
    this.inkPivot.rotation.set(0, 0.25, 0);
    this.inkWell.visible = true;
    this.puddle.visible = false;
    this.puddleMat.opacity = 0;
    for (const d of this.drops) d.mesh.visible = false;
    this.inkHalo.material.opacity = 0;
    this.spillT = -1;
  }

  begin(camera) {
    if (!this.prepared) this.prepare(null);
    this.active = true;
    this.done = false;
    this.phase = 'play';
    this.t = 0;
    this._camP = null;
    this._camL = null;
    this.camFrom = camera.position.clone();
    this.lookFrom = new THREE.Vector3();
    camera.getWorldDirection(this.lookFrom);
    this.lookFrom.multiplyScalar(10).add(camera.position);
    this.audio('deskBegin');
  }

  reset() {
    this.active = false;
    this.prepared = false;
    this.done = false;
    this.phase = 'idle';
    this.held = null;
    this.lampStand.visible = false;
    this.flame.visible = false;
    this.flameLight.intensity = 0;
    for (const it of this.items) {
      it.mesh.visible = false;
      it.shadow.visible = false;
      it.halo.material.opacity = 0;
    }
    this.inkPivot.visible = false;
    this.puddle.visible = false;
    this.inkHalo.material.opacity = 0;
    for (const d of this.drops) d.mesh.visible = false;
  }

  // ---------------------------------------------------------------------------
  // 输入：左键提起 / 放下案头的东西（影子靠近那块白就会被吸进去）；滚轮 / Z X 进退；四影归位后点一下砚台
  // ---------------------------------------------------------------------------
  onPointerMove(ndc) {
    this.mouse.copy(ndc);
  }

  onPointerDown(button, camera) {
    if (!this.active || !camera) return;
    if (this.phase === 'ink') {
      if (this._overInk(camera)) this._tipInk();
      return;
    }
    if (this.phase !== 'play') return;
    if (this.held) {
      if (this.held.snapped) this._lock(this.held);
      else this._drop();
      return;
    }
    const it = this._pick(camera);
    if (it && !it.locked) {
      this.held = it;
      this._shadowFromObject(it);
      it.kWant = THREE.MathUtils.clamp(it.k, K_MIN, K_MAX);
      this.audio('deskLift', it.id);
    }
  }

  onPointerUp() {}

  onWheel(dy) {
    if (!this.active || !this.held) return;
    this.held.kWant = THREE.MathUtils.clamp(this.held.kWant + (dy > 0 ? 0.14 : -0.14), K_MIN, K_MAX);
    this.audio('puppetDepth', this.held.kWant);
  }

  onKey(code, down) {
    if (!this.active || !down) return;
    if (this.phase === 'ink' && (code === 'Space' || code === 'KeyJ' || code === 'Enter')) {
      this._tipInk();
      return;
    }
    if (this.phase !== 'play') return;
    if (this.held && (code === 'KeyZ' || code === 'KeyX')) {
      this.held.kWant = THREE.MathUtils.clamp(this.held.kWant + (code === 'KeyZ' ? 0.15 : -0.15), K_MIN, K_MAX);
    }
    if (code === 'Escape') this._drop();
  }

  _pick(camera) {
    this.ray.setFromCamera(this.mouse, camera);
    let best = null;
    let bestD = Infinity;
    for (const it of this.items) {
      if (it.locked) continue;
      it.mesh.getWorldPosition(this._v);
      const d = this.ray.ray.distanceToPoint(this._v);
      if (d < 0.8 && d < bestD) {
        bestD = d;
        best = it;
      }
    }
    return best;
  }

  _overInk(camera) {
    this.ray.setFromCamera(this.mouse, camera);
    this.inkPivot.getWorldPosition(this._v);
    return this.ray.ray.distanceToPoint(this._v) < 0.85;
  }

  _drop() {
    if (!this.held) return;
    this.audio('deskPut', this.held.id);
    this.held.snapped = false;
    this.held = null;
  }

  /** 由物件位置反推它此刻投在屏风上的影子中心与远近 */
  _shadowFromObject(it) {
    const f = this._screenFrame();
    const L = this.L;
    const P = it.mesh.position;
    const k = (L.z - f.z) / Math.max(0.3, L.z - P.z);
    it.k = THREE.MathUtils.clamp(k, K_MIN, K_MAX);
    it.s.set(L.x + (P.x - L.x) * it.k, L.y + (P.y + 0.3 - L.y) * it.k, f.z);
  }

  _screenFrame() {
    const st = this.study;
    const W = st.screenW;
    const cy = st.screen.position.y;
    return { W, z: st.screen.position.z + 0.03, y0: cy - st.screenH / 2, y1: cy + st.screenH / 2 };
  }

  /** 鼠标在屏风平面上指的点（书房局部） */
  _mouseOnScreen(camera, out) {
    const f = this._screenFrame();
    this.ray.setFromCamera(this.mouse, camera);
    const o = this._w.copy(this.ray.ray.origin).sub(this.root.position);
    const d = this.ray.ray.direction;
    if (Math.abs(d.z) < 1e-4) return null;
    const t = (f.z - o.z) / d.z;
    if (t < 0) return null;
    return out.set(o.x + d.x * t, o.y + d.y * t, f.z);
  }

  /** 书房一现身就开始走：灯焰跳、灯光慢慢亮起来（不论案上戏开没开演） */
  idleUpdate(dt, elapsed) {
    if (!this.prepared) return;
    this.lightT = Math.min(1, this.lightT + dt / 1.6);
    const ramp = this.lightT * this.lightT * (3 - 2 * this.lightT);
    this.flameLight.intensity = ramp * (7.5 + Math.sin(elapsed * 13) * 0.6 + Math.sin(elapsed * 29) * 0.3);
    this.flame.scale.set(0.8 + Math.sin(elapsed * 17) * 0.06, 1.6 + Math.sin(elapsed * 11) * 0.12, 0.8);
  }

  update(dt, camera, elapsed) {
    if (!this.active) return false;
    this.t += dt;
    const st = this.study;
    this.cool = Math.min(1, this.cool + dt / 150);

    // —— 镜头：书房推镜的终点就是这儿，对位时一动不动（镜头一挪，手没动影子也会跑）；泼墨那一下才凑到书案前 ——
    const wakeShot = this.phase === 'spill' || this.phase === 'wake';
    const want = this._v;
    const look = this._w;
    if (wakeShot) this._wakeCamera(want, look);
    else {
      this.computeCamera(camera.aspect);
      want.copy(this.camPos);
      look.copy(this.camLook);
    }
    this._camP = this._camP || camera.position.clone();
    this._camL = this._camL || this.lookFrom.clone();
    const kc = 1 - Math.exp(-dt * (wakeShot ? 3.0 : 4.0));
    this._camP.lerp(want, kc);
    this._camL.lerp(look, kc);
    camera.position.copy(this._camP);
    camera.lookAt(this._camL);

    const f = this._screenFrame();
    // —— 提在手里的那件：影子跟着手走，靠近那块白就整个"落"进去 ——
    if (this.held && this.phase === 'play') {
      const it = this.held;
      const s = it.slotRef;
      const m = this._mouseOnScreen(camera, this._m);
      if (m) {
        m.x = THREE.MathUtils.clamp(m.x, -f.W / 2 + 0.2, f.W / 2 - 0.2);
        m.y = THREE.MathUtils.clamp(m.y, f.y0 + 0.2, f.y1 - 0.2);
        const handD = Math.hypot(m.x - s.center.x, m.y - s.center.y);
        const shadowD = Math.hypot(it.s.x - s.center.x, it.s.y - s.center.y);
        if (!it.snapped && shadowD < it.capture) {
          it.snapped = true;
          it.snapT = 0;
          this.audio('deskSnap', it.id);
        } else if (it.snapped && handD > it.release) {
          it.snapped = false;
        }
        const target = it.snapped ? s.center : m;
        it.s.lerp(target, 1 - Math.exp(-dt / (it.snapped ? 0.06 : 0.02)));
        it.s.z = f.z;
      }
      const kT = it.snapped ? s.w / it.w0 : it.kWant;
      it.k += (kT - it.k) * (1 - Math.exp(-dt * (it.snapped ? 14 : 10)));
      if (it.snapped) {
        it.snapT += dt;
        if (it.snapT > 0.32) this._lock(it);
      }
      // 物件位置：P = L + (S − L)/k
      const L = this.L;
      const P = this._v.set(L.x + (it.s.x - L.x) / it.k, L.y + (it.s.y - L.y) / it.k - 0.3, L.z + (f.z - L.z) / it.k);
      it.mesh.position.lerp(P, 1 - Math.exp(-dt * 14));
      it.mesh.rotation.y += (0 - it.mesh.rotation.y) * Math.min(1, dt * 6);
      it.mesh.rotation.z = Math.sin(elapsed * 2.4) * 0.04;
      it.lift = 1;
    }

    for (const it of this.items) {
      const sm = it.sm.uniforms;
      sm.uTime.value = elapsed;
      const s = it.slotRef;
      // 没拿着、没归位：慢慢落回案头
      if (it !== this.held && !it.locked) {
        it.mesh.position.lerp(it.rest, Math.min(1, dt * 5));
        it.mesh.rotation.y += (it.restRy - it.mesh.rotation.y) * Math.min(1, dt * 5);
        it.mesh.rotation.z *= 0.9;
        it.lift = Math.max(0, it.lift - dt * 2);
        this._shadowFromObject(it);
      }
      if (it.locked) {
        it.lockT += dt;
        // 归位的那件：悬在灯前不落（它的影子正演着戏），影子交还给画（画里显出原来那片彩影）
        const L = this.L;
        const P = this._v.set(L.x + (s.center.x - L.x) / it.k, L.y + (s.center.y - L.y) / it.k - 0.3, L.z + (f.z - L.z) / it.k);
        it.mesh.position.lerp(P, Math.min(1, dt * 6));
        it.mesh.position.y += Math.sin(elapsed * 1.6 + it.rest.x) * 0.003;
        it.fade = Math.max(0, it.fade - dt * 2.2);
      } else {
        const held = it === this.held;
        it.fade += ((held ? 1 : it.lift * 0.4) - it.fade) * Math.min(1, dt * 9);
      }
      // 影子（贴图影）
      const w = it.locked ? s.w : it.w0 * it.k;
      const h = w * it.aspect;
      it.shadow.visible = it.fade > 0.01;
      if (it.shadow.visible) {
        const cx = it.locked ? s.center.x : it.s.x;
        const cy = it.locked ? s.center.y : it.s.y;
        it.shadow.position.set(cx, cy, f.z + 0.02);
        it.shadow.scale.set(w, h, 1);
        sm.uBlur.value = THREE.MathUtils.clamp((it.k - 1.2) * 0.004, 0.0015, 0.012);
        sm.uOpacity.value = 0.92 * it.fade;
        sm.uRim.value = it === this.held ? (it.snapped ? 1 : 0.55) : 0;
      }
      // 留白"发热"：手里那件的影子越靠近它的那块白，白的金边越亮
      let warm = 0;
      if (it === this.held && !it.locked) {
        warm = it.snapped ? 1 : THREE.MathUtils.clamp(1 - Math.hypot(it.s.x - s.center.x, it.s.y - s.center.y) / (it.capture * 4), 0, 1);
      }
      st.setWarm?.(it.slot, warm);
      // 案头那件"该拿起来"的东西：灯下一圈暖光
      const next = !it.locked && this.phase === 'play' && !this.held;
      it.halo.position.set(it.rest.x, it.rest.y + 0.01, it.rest.z);
      it.halo.material.opacity += ((next ? 0.35 + 0.25 * Math.sin(elapsed * 4 + it.rest.x) : 0) - it.halo.material.opacity) * Math.min(1, dt * 5);
    }

    // —— 四影归位 → 砚台 ——
    if (this.phase === 'play' && this.items.every((x) => x.locked)) {
      this.phase = 'ink';
      this.t = 0;
      this.held = null;
      this.audio('inkReady');
    }
    if (this.phase === 'ink') {
      const ready = this.t > 0.5;
      this.inkHalo.material.opacity = ready ? 0.45 + 0.3 * Math.sin(elapsed * 4.2) : 0;
      this.inkHalo.scale.setScalar(1 + 0.12 * Math.sin(elapsed * 4.2));
      // 墨池轻轻一晃（等人去碰）
      this.inkPivot.rotation.z = ready ? Math.sin(elapsed * 9) * 0.01 : 0;
    }
    if (this.phase === 'spill' || this.phase === 'wake') this._updateSpill(dt);
    if (this.phase === 'wake') {
      this.wakeT = (this.wakeT || 0) + dt;
      if (this.wakeT > 2.4 && !this.done) {
        this.done = true;
        return true;
      }
    }
    return false;
  }

  _lock(it) {
    it.locked = true;
    it.snapped = false;
    it.lockT = 0;
    it.slotRef.filled = true;
    it.k = it.slotRef.w / it.w0;
    if (this.held === it) this.held = null;
    this.study.fillSlot?.(it.slot);
    this.study.setWarm?.(it.slot, 0);
    this.audio('shadowLock', { item: it.id, voice: it.voice, n: this.items.filter((x) => x.locked).length });
  }

  /** 一碰：砚台往秀才那边一翻，墨泼出去 */
  _tipInk() {
    if (this.phase !== 'ink') return;
    this.phase = 'spill';
    this.spillT = 0;
    this.inkHalo.material.opacity = 0;
    this.puddle.visible = true;
    this.puddleMat.opacity = 0;
    this.puddle.scale.set(0.05, 0.05, 1);
    for (let i = 0; i < this.drops.length; i++) {
      const d = this.drops[i];
      d.mesh.visible = true;
      d.mesh.position.set(0.58, 0.86, -0.1);
      // 往秀才那边（−x，向后）溅过去，高低远近各不同
      d.v.set(-0.9 - Math.random() * 1.4, 0.9 + Math.random() * 1.2, -0.3 - Math.random() * 0.7);
      d.life = 0.9 + Math.random() * 0.4;
    }
    this.audio('inkTip');
  }

  _updateSpill(dt) {
    if (this.spillT < 0) return;
    this.spillT += dt;
    const t = this.spillT;
    // 砚台翻：先快后停（磕在案上一弹）
    const k = THREE.MathUtils.clamp(t / 0.22, 0, 1);
    const bounce = t > 0.22 ? Math.sin(Math.min(1, (t - 0.22) / 0.25) * Math.PI) * 0.12 : 0;
    this.inkPivot.rotation.z = k * k * 1.25 - bounce;
    this.inkWell.visible = t < 0.12;
    // 墨在案上漫开、流向秀才的袖子
    const g = THREE.MathUtils.clamp((t - 0.08) / 0.9, 0, 1);
    const e = 1 - Math.pow(1 - g, 3);
    // 墨从砚台口泼出来，在枕前的案面上漫开、淌到秀才搭在案上的袖口（青瓷枕又高又宽，墨得漫在它前头才看得见）
    this.puddle.scale.set(0.05 + e * 0.66, 0.05 + e * 0.44, 1);
    this.puddle.position.set(0.5 - e * 0.2, 0.826, 0.0 + e * 0.07);
    this.puddleMat.opacity = Math.min(0.96, g * 3);
    // 溅点
    for (const d of this.drops) {
      if (!d.mesh.visible) continue;
      d.life -= dt;
      d.v.y -= 6.5 * dt;
      d.mesh.position.addScaledVector(d.v, dt);
      if (d.mesh.position.y < 0.83 || d.life <= 0) d.mesh.visible = false;
    }
    // 墨溅上袖子那一下：秀才一个激灵
    if (t > 0.42 && this.phase === 'spill') {
      this.phase = 'wake';
      this.wakeT = 0;
      this.study.forceWake?.();
      this.audio('wakeSlam');
    }
  }
}
