import * as THREE from 'three';
import { KP, PAT, PROJ, Sculptor, kitMaterial } from '../art/ClayKit.js';
import * as D from '../art/Decor.js';
import { createStoryNpcMesh, createDishMesh } from '../world/SongPropsBuilder.js';
import { createSteamPuffTexture, createCalligraphyPlaqueTexture } from '../world/ProceduralTextures.js';
import { PUPPETS, TABLEAU } from './PuppetTheater.js';

/**
 * 重屏 · 黄粱（终局的最后一层画框）
 *
 * 典出两处：
 *  - 五代·周文矩《重屏会棋图》：屏风里画着屏风，屏风里又画着屏风；
 *  - 唐·沈既济《枕中记》：卢生枕青瓷枕入梦，历尽一生，醒来时店家蒸的黄粱还没熟。
 *
 * 大幕合卷那一刻，四件影人的彩影一齐落回各自那一折，整座戏台被"定格"成一幅画（真的把最后一帧拷贝成贴图），
 * 镜头往后一退：它只是老秀才书房里一架四折屏风上的画——灯檠亮着，案头摆着如意、笔架、木人、镇纸。
 * 四个影子从画里退下去，只留下四块"留白"（就是那四个影子的位置与轮廓）。案上戏由此开演。
 * 而这间书房，正是樊楼三楼那一间：楼在戏台的屏风里，戏台又在楼里的屏风上。
 */

export const STUDY_ORIGIN = new THREE.Vector3(0, -320, 0);
const SCREEN_H = 9.0;
const SCREEN_BASE_Y = 1.15;
const SCREEN_Z = -3.0;
const WAKE_T = 5.0;
const DONE_T = 6.6;

function smoother(t) {
  const x = THREE.MathUtils.clamp(t, 0, 1);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

function nightGardenTexture() {
  // 墙外的雪夜小园。贴图 46×18 挂在后墙后 3.1 处；按案上戏机位算过：
  //   月洞门里看见的是 u≈0.10–0.25、v(自上)≈0.45–0.82 一块；冰裂纹窗里看见的是 u≈0.73–0.85、v≈0.41–0.71 一块。
  // 所以：窗里是一轮满月（醒来时一抬头，月正在窗里）和几竿雪竹；门里是红梅、太湖石、石灯笼和雪地。
  const W = 2048;
  const H = 800;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  let s = 97;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  const INK = '#22305e';
  const line = (lw = 3, col = INK, a = 1) => {
    g.save();
    g.globalAlpha = a;
    g.strokeStyle = col;
    g.lineWidth = lw;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.stroke();
    g.restore();
  };
  const glow = (x, y, r, col) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, col);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
    g.restore();
  };
  // 天：上深下浅，近地平线泛一点月光的青
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#121c48');
  sky.addColorStop(0.45, '#26397a');
  sky.addColorStop(0.72, '#5a74b0');
  sky.addColorStop(1, '#8fa4cf');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 220; i++) {
    g.fillStyle = `rgba(255,248,220,${0.3 + rnd() * 0.5})`;
    g.beginPath();
    g.arc(rnd() * W, rnd() * H * 0.6, 0.8 + rnd() * 1.6, 0, Math.PI * 2);
    g.fill();
  }
  // 满月（窗里）
  const mx = W * 0.795;
  const my = H * 0.5;
  glow(mx, my, 230, 'rgba(255,240,200,0.55)');
  g.fillStyle = '#fff6d6';
  g.beginPath();
  g.arc(mx, my, 70, 0, Math.PI * 2);
  g.fill();
  for (let i = 0; i < 6; i++) {
    g.fillStyle = `rgba(214,196,150,${0.18 + rnd() * 0.12})`;
    g.beginPath();
    g.ellipse(mx + (rnd() - 0.5) * 70, my + (rnd() - 0.5) * 70, 10 + rnd() * 16, 7 + rnd() * 10, rnd() * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.beginPath();
  g.arc(mx, my, 70, 0, Math.PI * 2);
  line(3, 'rgba(190,150,80,0.8)');
  // 一缕薄云掠过月下
  const cg = g.createLinearGradient(mx - 220, 0, mx + 220, 0);
  cg.addColorStop(0, 'rgba(255,255,255,0)');
  cg.addColorStop(0.5, 'rgba(240,244,255,0.45)');
  cg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = cg;
  g.beginPath();
  g.ellipse(mx, my + 52, 220, 12, 0, 0, Math.PI * 2);
  g.fill();
  // 远处一排积雪的屋脊（园墙外的邻家）
  g.fillStyle = '#3a4f88';
  g.beginPath();
  g.moveTo(0, H * 0.74);
  for (let x = 0; x <= W; x += 120) {
    const top = H * (0.66 + (Math.sin(x * 0.013) * 0.5 + 0.5) * 0.04);
    g.lineTo(x, top + 18);
    g.quadraticCurveTo(x + 60, top - 6, x + 120, top + 18);
  }
  g.lineTo(W, H);
  g.lineTo(0, H);
  g.closePath();
  g.fill();
  line(2.4);
  for (let x = 0; x <= W; x += 120) {
    const top = H * (0.66 + (Math.sin(x * 0.013) * 0.5 + 0.5) * 0.04);
    g.fillStyle = '#eef3fb';
    g.beginPath();
    g.moveTo(x + 6, top + 14);
    g.quadraticCurveTo(x + 60, top - 10, x + 114, top + 14);
    g.quadraticCurveTo(x + 60, top + 4, x + 6, top + 14);
    g.fill();
  }
  // 园墙（白粉墙、黛瓦顶，压一道雪）
  g.fillStyle = '#e8ecf4';
  g.fillRect(0, H * 0.74, W, H * 0.08);
  g.fillStyle = '#2c3a6a';
  g.fillRect(0, H * 0.735, W, 12);
  g.fillStyle = '#fbfcff';
  g.fillRect(0, H * 0.728, W, 7);
  // 雪地
  const snow = g.createLinearGradient(0, H * 0.8, 0, H);
  snow.addColorStop(0, '#dfe7f6');
  snow.addColorStop(1, '#c9d5ec');
  g.fillStyle = snow;
  g.fillRect(0, H * 0.8, W, H * 0.2);
  // —— 月洞门里：太湖石 + 红梅 + 石灯笼 ——
  // 太湖石（瘦、皱、漏、透）
  // 太湖石（瘦、皱、漏、透）：小一点、偏到门洞右下，只开一个斜斜的"漏"——别开成两只眼睛
  const rx = W * 0.225;
  const ry = H * 0.81;
  g.save();
  g.translate(rx, ry);
  g.scale(0.72, 0.72);
  g.beginPath();
  g.moveTo(-60, 0);
  g.bezierCurveTo(-96, -110, -18, -150, -40, -224);
  g.bezierCurveTo(-26, -292, 54, -270, 34, -196);
  g.bezierCurveTo(96, -150, 40, -70, 74, 0);
  g.closePath();
  g.fillStyle = '#8b98b8';
  g.fill();
  line(3.4);
  // 皱：几道顺势的淡墨
  for (const [x0, y0, x1, y1] of [[-30, -40, -6, -120], [10, -150, 30, -210], [-44, -170, -20, -240], [30, -60, 50, -110]]) {
    g.beginPath();
    g.moveTo(x0, y0);
    g.quadraticCurveTo((x0 + x1) / 2 + 12, (y0 + y1) / 2, x1, y1);
    line(2, INK, 0.45);
  }
  g.beginPath();
  g.ellipse(18, -128, 9, 22, 0.55, 0, Math.PI * 2);
  g.fillStyle = '#2a3866';
  g.fill();
  line(2);
  g.fillStyle = '#f6f9ff';
  g.beginPath();
  g.ellipse(-4, -262, 44, 12, -0.3, 0, Math.PI * 2);
  g.fill();
  g.restore();
  // 红梅：从左下伸出，横过门洞
  const branch = (x, y, a, len, wdt, depth) => {
    const x2 = x + Math.cos(a) * len;
    const y2 = y + Math.sin(a) * len;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo((x + x2) / 2 + (rnd() - 0.5) * len * 0.4, (y + y2) / 2 + (rnd() - 0.5) * len * 0.4, x2, y2);
    line(wdt, '#2a2033');
    if (wdt > 4) {
      g.beginPath();
      g.moveTo(x, y - wdt * 0.5);
      g.lineTo(x2, y2 - wdt * 0.5);
      line(wdt * 0.4, 'rgba(250,252,255,0.9)');
    }
    if (depth <= 0) {
      for (let k = 0; k < 3; k++) {
        const bx = x2 + (rnd() - 0.5) * 22;
        const by = y2 + (rnd() - 0.5) * 22;
        g.fillStyle = rnd() < 0.7 ? '#d23a44' : '#ef6a72';
        for (let p = 0; p < 5; p++) {
          const pa = (p / 5) * Math.PI * 2;
          g.beginPath();
          g.arc(bx + Math.cos(pa) * 5, by + Math.sin(pa) * 5, 4.6, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = '#ffe08a';
        g.beginPath();
        g.arc(bx, by, 2.4, 0, Math.PI * 2);
        g.fill();
      }
      return;
    }
    for (let i = 0; i < 2; i++) branch(x2, y2, a + (rnd() - 0.5) * 1.2, len * 0.7, Math.max(1.5, wdt * 0.62), depth - 1);
  };
  branch(W * 0.075, H * 0.95, -1.0, 170, 15, 5);
  branch(W * 0.11, H * 0.58, -0.35, 130, 10, 4);
  branch(W * 0.1, H * 0.5, 0.15, 110, 8, 4);
  // 石灯笼（一点暖光）
  const lx = W * 0.25;
  const ly = H * 0.78;
  g.fillStyle = '#9aa3bf';
  g.fillRect(lx - 10, ly - 70, 20, 70);
  g.fillRect(lx - 30, ly - 104, 60, 36);
  g.beginPath();
  g.moveTo(lx - 42, ly - 104);
  g.lineTo(lx, ly - 140);
  g.lineTo(lx + 42, ly - 104);
  g.closePath();
  g.fill();
  line(2.4);
  g.fillStyle = '#ffd27a';
  g.fillRect(lx - 14, ly - 98, 28, 24);
  glow(lx, ly - 86, 90, 'rgba(255,200,110,0.6)');
  g.fillStyle = '#f6f9ff';
  g.beginPath();
  g.moveTo(lx - 40, ly - 106);
  g.lineTo(lx, ly - 138);
  g.lineTo(lx + 40, ly - 106);
  g.quadraticCurveTo(lx, ly - 118, lx - 40, ly - 106);
  g.fill();
  // —— 窗里：几竿雪竹，从窗下沿探上来 ——
  for (let k = 0; k < 4; k++) {
    const bx = W * (0.745 + k * 0.03);
    g.beginPath();
    g.moveTo(bx, H);
    g.lineTo(bx + (k - 1.5) * 10, H * 0.5);
    line(6, '#2c5a50');
    for (let j = 0; j < 6; j++) {
      const ny = H * (0.92 - j * 0.07);
      g.beginPath();
      g.moveTo(bx - 6 + (k - 1.5) * 10 * (1 - ny / H), ny);
      g.lineTo(bx + 6 + (k - 1.5) * 10 * (1 - ny / H), ny);
      line(2, '#1a3a34');
      for (const sd of [-1, 1]) {
        g.beginPath();
        const x0 = bx + (k - 1.5) * 10 * (1 - ny / H);
        g.moveTo(x0, ny);
        g.quadraticCurveTo(x0 + sd * 30, ny - 14, x0 + sd * 62, ny + 6);
        g.quadraticCurveTo(x0 + sd * 30, ny - 2, x0, ny);
        g.fillStyle = '#2f6a5a';
        g.fill();
        g.fillStyle = 'rgba(250,252,255,0.85)';
        g.beginPath();
        g.ellipse(x0 + sd * 32, ny - 10, 16, 4, sd * 0.2, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  // 雪片
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(255,255,255,${0.5 + rnd() * 0.4})`;
    g.beginPath();
    g.arc(rnd() * W, rnd() * H, 1.4 + rnd() * 2.6, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class StudyFinale {
  constructor(scene) {
    this.root = new THREE.Group();
    this.root.position.copy(STUDY_ORIGIN);
    this.root.visible = false;
    scene.add(this.root);
    this.t = 0;
    this.active = false;
    this.done = false;
    this.woke = false;
    this.screenW = 16;
    this.screenH = SCREEN_H;
    this.blank = [0, 0, 0, 0];
    this.blankLock = [false, false, false, false];
    this.warm = [0, 0, 0, 0];
    this.warmWant = [0, 0, 0, 0];
    this._look = new THREE.Vector3();
    this._camFrom = new THREE.Vector3();
    this._lookFrom = new THREE.Vector3();
    this._camTo = new THREE.Vector3();
    this._lookTo = new THREE.Vector3();
    this._buildRoom();
    this._buildScreen();
    this._buildDesk();
    this._buildAtmosphere();
  }

  _buildRoom() {
    const S = new Sculptor();
    // 地板 + 地毯
    S.box(44, 0.4, 24, { r: 0.06, color: KP.woodLight, color2: KP.woodDark, pat: PAT.PLANK, patScale: 1.4, proj: PROJ.TOP }, [0, -0.2, 3]);
    S.box(9.5, 0.06, 6.2, { r: 0.03, color: KP.coralDeep, color2: KP.butter, pat: PAT.CENTER_BAND, aspect: 0.25 }, [7.0, 0.03, 1.6]);
    // 后墙：月洞门 + 冰裂纹窗两个洞
    const wall = new THREE.Shape();
    wall.moveTo(-22, 0);
    wall.lineTo(22, 0);
    wall.lineTo(22, 15);
    wall.lineTo(-22, 15);
    wall.closePath();
    const gate = new THREE.Path();
    gate.absarc(-12.4, 4.6, 2.9, 0, Math.PI * 2, true);
    wall.holes.push(gate);
    const win = new THREE.Path();
    win.moveTo(10.0, 3.4);
    win.lineTo(10.0, 8.2);
    win.lineTo(14.8, 8.2);
    win.lineTo(14.8, 3.4);
    win.closePath();
    wall.holes.push(win);
    S.extrude(wall, 0.4, { color: KP.creamLight, color2: 0xf1dfb6, pat: PAT.SPRINKLE, patScale: 2.2, proj: PROJ.FRONT, curveSeg: 48 }, [0, 0, -5.4]);
    S.box(44, 1.1, 0.12, { r: 0.03, color: KP.cobalt, color2: KP.white, pat: PAT.ZIGZAG, patScale: 2.6, proj: PROJ.FRONT }, [0, 0.55, -5.15]);
    S.box(44, 0.3, 0.5, { r: 0.05, color: KP.woodDeep }, [0, 14.85, -5.2]);
    // 月洞门圈 + 冰裂纹窗棂
    S.torus(2.95, 0.16, { color: KP.coral, tseg: 48 }, [-12.4, 4.6, -5.1]);
    S.torus(3.15, 0.06, { color: KP.gold, metal: 0.45, tseg: 48 }, [-12.4, 4.6, -5.08]);
    for (const [x0, x1, y] of [[10, 14.8, 3.4], [10, 14.8, 8.2]]) S.box(x1 - x0 + 0.3, 0.22, 0.3, { r: 0.05, color: KP.cobaltDeep }, [(x0 + x1) / 2, y, -5.1]);
    for (const x of [10, 14.8]) S.box(0.22, 5.0, 0.3, { r: 0.05, color: KP.cobaltDeep }, [x, 5.8, -5.1]);
    const crack = [
      [[10.2, 4.4], [12.1, 5.1], [14.6, 4.6]],
      [[11.0, 3.5], [12.1, 5.1], [11.7, 6.9], [10.1, 7.4]],
      [[12.1, 5.1], [13.6, 6.4], [14.7, 7.0]],
      [[11.7, 6.9], [13.0, 8.1]],
      [[13.6, 6.4], [13.9, 3.5]],
    ];
    for (const line of crack) S.tube(line.map(([x, y]) => [x, y, -5.12]), 0.06, { color: KP.cobaltDeep, rseg: 4 });
    // 侧墙
    S.box(0.4, 15, 24, { r: 0.05, color: 0xf3e3bd, color2: 0xe8d29f, pat: PAT.SPRINKLE, patScale: 2.2, proj: PROJ.SIDE }, [-21.8, 7.5, 3]);
    S.box(0.4, 15, 24, { r: 0.05, color: 0xf3e3bd, color2: 0xe8d29f, pat: PAT.SPRINKLE, patScale: 2.2, proj: PROJ.SIDE }, [21.8, 7.5, 3]);
    // 书架 + 瓶花
    S.box(3.2, 6.2, 1.1, { r: 0.06, color: KP.woodDark }, [-18.6, 3.1, -4.4]);
    for (let s = 0; s < 4; s++) {
      S.box(3.0, 0.1, 1.0, { r: 0.03, color: KP.woodLight }, [-18.6, 1.0 + s * 1.5, -4.3]);
      for (let b = 0; b < 7; b++) {
        const bc = [KP.cobalt, KP.coral, KP.butter, KP.pineGreen, KP.cream, KP.purple, KP.teal][(b + s * 2) % 7];
        S.box(0.3, 0.9 + (b % 3) * 0.12, 0.7, { r: 0.03, color: bc }, [-19.8 + b * 0.38, 1.55 + s * 1.5, -4.25], [0, 0, b === 6 ? 0.22 : 0]);
      }
    }
    S.push([17.6, 0, -3.6]);
    S.box(1.6, 1.6, 1.6, { r: 0.1, color: KP.woodDeep }, [0, 0.8, 0]);
    S.push([0, 1.6, 0], null, 2.2);
    D.vase(S, { h: 0.9, r: 0.32, color: KP.cobalt, color2: KP.white, shape: 'meiping' });
    S.pop();
    S.tube([[0, 3.4, 0], [0.4, 4.6, 0.1], [1.1, 5.4, 0.2]], 0.05, { color: KP.ink, rseg: 4 });
    for (let i = 0; i < 7; i++) S.sphere(0.11, { color: i % 2 ? KP.rose : KP.pink, ws: 8, hs: 6 }, [0.1 + i * 0.16, 3.7 + ((i * 0.43) % 1.6), 0.15]);
    S.pop();
    this.root.add(S.build(kitMaterial(), { name: 'study-room' }));

    // 墙外夜色：雪夜、月、墨梅（从月洞门与窗里看得见）
    const night = new THREE.Mesh(new THREE.PlaneGeometry(46, 18), new THREE.MeshBasicMaterial({ map: nightGardenTexture() }));
    night.position.set(0, 7.0, -8.5);
    night.userData.inkKeep = true;
    this.root.add(night);

    // 墙上挂轴「重屏」
    const scroll = new THREE.Group();
    const SS = new Sculptor();
    SS.box(1.7, 4.4, 0.06, { r: 0.02, color: KP.paper }, [0, 0, 0]);
    SS.box(2.0, 0.12, 0.12, { r: 0.04, color: KP.woodDeep }, [0, 2.26, 0.03]);
    SS.cyl(0.07, 0.07, 2.1, { color: KP.woodDeep, seg: 8 }, [0, -2.26, 0.03], [0, 0, Math.PI / 2]);
    scroll.add(SS.build(kitMaterial(), { name: 'study-scroll' }));
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 3.6), new THREE.MeshBasicMaterial({ map: createCalligraphyPlaqueTexture('重屏', true), transparent: true }));
    face.position.z = 0.05;
    face.userData.inkKeep = true;
    scroll.add(face);
    scroll.position.set(-7.6, 7.4, -5.1);
    this.root.add(scroll);
  }

  _buildScreen() {
    this.screen = new THREE.Group();
    this.screen.position.set(0, SCREEN_BASE_Y + SCREEN_H / 2, SCREEN_Z);
    this.root.add(this.screen);
    // 拷下来的画面是 sRGB 编码的原始字节：在这里解码回线性，再交给管线重新编码，定格画面才与刚才的戏台一模一样。
    // 四块"留白"：拷帧那一刻量出的四个影子的画面矩形 + 那件影人的轮廓（纸色、金边）；影子归位时，白退下去、原来那片彩影显回来
    this.pictureMat = new THREE.ShaderMaterial({
      uniforms: {
        map: { value: null },
        uGain: { value: 0.95 },
        uRect: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },
        uBlank: { value: [0, 0, 0, 0] },
        uWarm: { value: [0, 0, 0, 0] },
        uS0: { value: PUPPETS[TABLEAU[0].id].tex() },
        uS1: { value: PUPPETS[TABLEAU[1].id].tex() },
        uS2: { value: PUPPETS[TABLEAU[2].id].tex() },
        uS3: { value: PUPPETS[TABLEAU[3].id].tex() },
        uAspect: { value: 16 / 9 },
        uTime: { value: 0 },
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
        uniform float uGain;
        uniform vec4 uRect[4];
        uniform float uBlank[4];
        uniform float uWarm[4];
        uniform sampler2D uS0;
        uniform sampler2D uS1;
        uniform sampler2D uS2;
        uniform sampler2D uS3;
        uniform float uAspect;
        uniform float uTime;
        varying vec2 vUv;
        const vec3 PAPER = vec3(0.967, 0.879, 0.708);
        const vec3 GOLD = vec3(1.0, 0.604, 0.107);
        vec3 toLinear(vec3 c) {
          return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
        }
        vec3 applySlot(vec3 c, sampler2D s, vec4 r, float blank, float warm) {
          if (blank < 0.002 && warm < 0.002) return c;
          vec2 sz = max(r.zw - r.xy, vec2(1e-5));
          vec2 l = (vUv - r.xy) / sz;
          if (l.x < -0.03 || l.y < -0.03 || l.x > 1.03 || l.y > 1.03) return c;
          float a = texture2D(s, l).a;
          float ex = 0.0035 / sz.x;
          float ey = 0.0035 * uAspect / sz.y;
          float n = texture2D(s, l + vec2(ex, 0.0)).a + texture2D(s, l - vec2(ex, 0.0)).a + texture2D(s, l + vec2(0.0, ey)).a + texture2D(s, l - vec2(0.0, ey)).a;
          float edge = clamp(abs(n * 0.25 - a) * 3.0, 0.0, 1.0);
          float body = smoothstep(0.28, 0.6, a);
          float shimmer = 0.5 + 0.5 * sin(uTime * 3.0 + (vUv.x + vUv.y * 0.6) * 60.0);
          c = mix(c, PAPER * (0.95 + 0.05 * shimmer), body * blank * 0.97);
          c = mix(c, GOLD, clamp(edge * (blank * (0.5 + 0.3 * shimmer) + warm * 0.95), 0.0, 1.0));
          c += GOLD * body * warm * blank * 0.16;
          return c;
        }
        void main() {
          vec3 c = toLinear(texture2D(map, vUv).rgb) * uGain;
          c = applySlot(c, uS0, uRect[0], uBlank[0], uWarm[0]);
          c = applySlot(c, uS1, uRect[1], uBlank[1], uWarm[1]);
          c = applySlot(c, uS2, uRect[2], uBlank[2], uWarm[2]);
          c = applySlot(c, uS3, uRect[3], uBlank[3], uWarm[3]);
          gl_FragColor = vec4(c, 1.0);
        }
      `,
    });
    const lacquer = new THREE.MeshStandardMaterial({ color: 0x3a1f22, roughness: 0.35, metalness: 0.15 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xf2bd45, roughness: 0.3, metalness: 0.6, emissive: 0x6a4210, emissiveIntensity: 0.3 });
    this.leaves = [];
    for (let i = 0; i < 4; i++) {
      const leaf = new THREE.Group();
      const geo = new THREE.PlaneGeometry(1, 1);
      const uv = geo.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / 4);
      uv.needsUpdate = true;
      const pic = new THREE.Mesh(geo, this.pictureMat);
      pic.userData.inkKeep = true;
      leaf.add(pic);
      const bars = {
        top: new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), lacquer),
        bottom: new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), lacquer),
        left: new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), lacquer),
        right: new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), lacquer),
        goldTop: new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), gold),
        footL: new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), lacquer),
        footR: new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), lacquer),
      };
      for (const b of Object.values(bars)) {
        b.castShadow = true;
        leaf.add(b);
      }
      this.screen.add(leaf);
      this.leaves.push({ group: leaf, pic, bars });
    }
    this._layoutScreen(16 / 9, 0, 0);
  }

  /**
   * @param {number} aspect 画面宽高比
   * @param {number} theta  之字折角（案上戏要影子落得正，现在一直是 0：屏风平立）
   * @param {number} dividers 0..1 扇与扇之间的框长出来（定格那一刻画面必须是一整张）
   */
  _layoutScreen(aspect, theta, dividers = 1) {
    const H = SCREEN_H;
    const Wt = H * aspect;
    this.screenW = Wt;
    const w = Wt / 4;
    const t = 0.16; // 框厚
    const dv = THREE.MathUtils.clamp(dividers, 0, 1);
    // 之字折：相邻两扇反向偏转，边线首尾相接
    let ex = 0;
    let ez = 0;
    const centers = [];
    for (let i = 0; i < 4; i++) {
      const a = (i % 2 === 0 ? 1 : -1) * theta;
      const dx = Math.cos(a) * w;
      const dz = -Math.sin(a) * w;
      centers.push([ex + dx / 2, ez + dz / 2, a]);
      ex += dx;
      ez += dz;
    }
    for (let i = 0; i < 4; i++) {
      const L = this.leaves[i];
      const [cx, cz, a] = centers[i];
      L.group.position.set(cx - ex / 2, 0, cz);
      L.group.rotation.y = a;
      L.pic.scale.set(w, H, 1);
      const b = L.bars;
      b.top.scale.set(w + t, t * 1.6, t * 1.4);
      b.top.position.set(0, H / 2 + t * 0.8, 0);
      b.bottom.scale.set(w + t, t * 2.2, t * 1.4);
      b.bottom.position.set(0, -H / 2 - t * 1.1, 0);
      b.goldTop.scale.set(w + t * 0.6, t * 0.35, t * 1.6);
      b.goldTop.position.set(0, H / 2 + t * 1.75, 0);
      // 中间的扇框先藏起来（零宽的框也会被墨线勾出来），镜头一退再"长"出来：一整张画原来是四扇屏
      const side = t * (i === 0 ? 1 : dv) * 0.8;
      b.left.visible = side > 0.004;
      b.left.scale.set(Math.max(0.0001, side), H + t * 3, t * 1.4);
      b.left.position.set(-w / 2, 0, 0.01);
      const sideR = t * (i === 3 ? 1 : dv) * 0.8;
      b.right.visible = sideR > 0.004;
      b.right.scale.set(Math.max(0.0001, sideR), H + t * 3, t * 1.4);
      b.right.position.set(w / 2, 0, 0.01);
      for (const [f, sx] of [[b.footL, -1], [b.footR, 1]]) {
        f.scale.set(0.5, SCREEN_BASE_Y, 0.9);
        f.position.set(sx * (w / 2 - 0.3), -H / 2 - SCREEN_BASE_Y / 2 - t * 0.6, 0);
      }
    }
  }

  _buildDesk() {
    this.desk = createStoryNpcMesh('scholar');
    this.desk.scale.setScalar(1.8);
    this.desk.position.set(7.0, 0, 0.8);
    this.desk.rotation.y = -0.32;
    this.root.add(this.desk);
    const person = this.desk.userData.scholar;
    this.person = person;
    // 伏案而眠：人退到案后，前倾，额头枕在青瓷枕上
    person.position.set(0.12, -0.43, -0.9);
    person.rotation.set(0.5, 0, 0);

    // 书案前的裙板：把伏案人的身子挡在案后，只露出枕在青瓷枕上的头
    const AP = new Sculptor();
    AP.box(1.86, 0.5, 0.05, { r: 0.02, color: KP.woodDeep, color2: KP.gold, pat: PAT.CENTER_BAND, aspect: 0.08 }, [0, 0.42, 0.47]);
    AP.box(1.9, 0.06, 0.08, { r: 0.02, color: KP.gold, metal: 0.4 }, [0, 0.66, 0.48]);
    this.desk.add(AP.build(kitMaterial(), { name: 'desk-apron' }));

    const P = new Sculptor();
    const celadon = { color: 0x9ad9c4, color2: 0x6cc0a8, pat: PAT.STRIPE_U, patScale: 10, rough: 0.2 };
    P.box(0.64, 0.16, 0.34, { r: 0.06, ...celadon }, [0, 0.08, 0]);
    for (const sx of [-1, 1]) P.box(0.16, 0.12, 0.34, { r: 0.05, ...celadon }, [sx * 0.26, 0.2, 0]);
    P.box(0.5, 0.03, 0.2, { r: 0.01, color: KP.cobalt, color2: KP.white, pat: PAT.DOTS_SMALL, patScale: 5 }, [0, 0.17, 0.18]);
    const pillow = P.build(kitMaterial(), { name: 'celadon-pillow' });
    pillow.position.set(0.12, 0.77, -0.26);
    this.desk.add(pillow);

    this.dish = createDishMesh();
    this.dish.scale.setScalar(0.52);
    this.dish.position.set(-0.46, 0.77 + 0.33 * 0.52, 0.2);
    this.dish.userData.glowLight.intensity = 1.6;
    this.dish.userData.glowLight.distance = 6;
    this.desk.add(this.dish);

    this.steam = [];
    const steamTex = createSteamPuffTexture();
    for (let i = 0; i < 7; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamTex, color: 0xfff6e5, transparent: true, opacity: 0, depthWrite: false }));
      sp.userData.phase = i / 7;
      this.root.add(sp);
      this.steam.push(sp);
    }
  }

  _buildAtmosphere() {
    this.warmLight = new THREE.PointLight(0xffb260, 16, 30, 1.2);
    this.warmLight.position.set(7.6, 3.6, 2.6);
    this.moonLight = new THREE.PointLight(0x9cc4ff, 9, 32, 1.2);
    this.moonLight.position.set(12.4, 6.2, -3.6);
    this.fillLight = new THREE.PointLight(0xffe2b8, 11, 60, 1.0);
    this.fillLight.position.set(-2, 10, 12);
    this.root.add(this.warmLight, this.moonLight, this.fillLight);
    const snowTex = createSteamPuffTexture();
    this.snow = [];
    for (let i = 0; i < 26; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: snowTex, color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }));
      const s = 0.12 + Math.random() * 0.14;
      sp.scale.set(s, s, 1);
      const inGate = i % 2 === 0;
      sp.userData = { gx: inGate ? -12.4 : 12.4, spread: inGate ? 2.6 : 2.4, x: (Math.random() - 0.5) * 5, y: Math.random() * 9, v: 0.8 + Math.random() * 0.8, ph: Math.random() * 6 };
      this.root.add(sp);
      this.snow.push(sp);
    }
  }

  /**
   * 截下的最后一帧贴到屏风上；摄像机对准屏风，使画面严丝合缝
   * @param {THREE.Texture} texture
   * @param {THREE.PerspectiveCamera} camera
   * @param {Array<{u0:number,v0:number,u1:number,v1:number}>|null} rects 拷帧那一刻四个影子在画面里的矩形
   */
  begin(texture, camera, rects = null) {
    this.active = true;
    this.cameraFree = false;
    this.done = false;
    this.woke = false;
    this.wakeAt = null;
    this.tableDone = false;
    this.t = 0;
    this.root.visible = true;
    this.aspect = camera.aspect || 16 / 9;
    const u = this.pictureMat.uniforms;
    u.map.value = texture;
    u.uAspect.value = this.aspect;
    for (let i = 0; i < 4; i++) {
      const r = rects && rects[i];
      if (r) u.uRect.value[i].set(r.u0, r.v0, r.u1, r.v1);
      else u.uRect.value[i].set(-1, -1, -1, -1);
      this.blank[i] = 0;
      this.blankLock[i] = false;
      this.warm[i] = 0;
      this.warmWant[i] = 0;
      u.uBlank.value[i] = 0;
      u.uWarm.value[i] = 0;
    }
    this._layoutScreen(this.aspect, 0, 0);
    this.person.rotation.set(0.5, 0, 0);
    this.person.position.set(0.12, -0.43, -0.9);
    const fov = THREE.MathUtils.degToRad(camera.fov);
    const d = SCREEN_H / 2 / Math.tan(fov / 2);
    const c = this.screen.position.clone().add(this.root.position);
    this._camFrom.set(c.x, c.y, c.z + d);
    this._lookFrom.copy(c);
    camera.position.copy(this._camFrom);
    camera.up.set(0, 1, 0);
    camera.lookAt(this._lookFrom);
    // 案上戏的东西一开场就在：灯檠点着、四样东西在案头、砚台在秀才手边；推镜的终点就是案上戏的机位
    if (this.table) {
      this.table.prepare(rects);
      const cam = this.table.computeCamera(this.aspect);
      this._camTo.copy(cam.pos);
      this._lookTo.copy(cam.look);
      // 量不到矩形时，用案上戏的保底位置挖白
      for (let i = 0; i < 4; i++) {
        if (rects && rects[i]) continue;
        const s = this.table.slots[i];
        if (s?.rect) u.uRect.value[i].set(s.rect.u0, s.rect.v0, s.rect.u1, s.rect.v1);
      }
    } else {
      const O = this.root.position;
      this._camTo.set(O.x + 5.6, O.y + 4.9, O.z + 16.4);
      this._lookTo.set(O.x + 3.0, O.y + 3.7, O.z - 1.0);
    }
  }

  /** 那件影子归位了：留白退下去，画里显回原来那片彩影 */
  fillSlot(i) {
    if (i >= 0 && i < 4) this.blankLock[i] = true;
  }

  /** 手里那件的影子离它那块白有多近（金边发热） */
  setWarm(i, w) {
    if (i >= 0 && i < 4) this.warmWant[i] = w || 0;
  }

  /** 案上戏泼了墨：此刻醒来 */
  forceWake() {
    if (this.wakeAt === null || this.wakeAt === undefined) this.wakeAt = this.t;
  }

  update(dt, camera, elapsed) {
    if (!this.root.visible) return false;
    this.t += dt;
    const t = this.t;
    const O = this.root.position;
    const table = this.table;
    const tableOn = Boolean(table && (table.active || this.tableDone));
    // 1) 定格 0.75s，然后缓缓后退、抬升，退到案上戏的机位（一口气退到位，中间不换第二个镜头）
    const k = smoother((t - 0.75) / 4.0);
    if (!this.cameraFree && !tableOn) {
      camera.position.lerpVectors(this._camFrom, this._camTo, k);
      camera.position.y += Math.sin(k * Math.PI) * 1.0;
      this._look.lerpVectors(this._lookFrom, this._lookTo, k);
      camera.lookAt(this._look);
    }
    // 2) 画面裂成四扇：扇与扇之间的框"长"出来（屏风平立，不再折之字——案上戏的影子要落得正）
    if (!tableOn) this._layoutScreen(this.aspect, 0, smoother((t - 1.5) / 1.0));
    // 3) 四个影子从画里退下去，只剩"留白"；影子归位的那一块，白再退回去
    const u = this.pictureMat.uniforms;
    u.uTime.value = elapsed;
    for (let i = 0; i < 4; i++) {
      const target = this.blankLock[i] ? 0 : smoother((t - 1.3 - i * 0.22) / 0.8);
      this.blank[i] += (target - this.blank[i]) * Math.min(1, dt * (this.blankLock[i] ? 2.4 : 7));
      u.uBlank.value[i] = this.blank[i];
      this.warm[i] += (this.warmWant[i] - this.warm[i]) * Math.min(1, dt * 8);
      u.uWarm.value[i] = this.warm[i];
    }
    table?.idleUpdate(dt, elapsed);
    // 4) 案上戏：推镜到位就开演；泼墨才醒
    if (table && !table.active && !this.tableDone && t >= 4.8) table.begin(camera);
    if (table && table.active && !this.cameraFree) {
      if (table.update(dt, camera, elapsed)) {
        this.tableDone = true;
        table.active = false;
      }
    }
    const wakeStart = table ? this.wakeAt : WAKE_T;
    // 5) 醒来：墨溅上袖子那一下，一个激灵坐直（往后一仰再回来），转头望向那碗热菜
    const tw = wakeStart === null || wakeStart === undefined ? -1 : t - wakeStart;
    let w = 0;
    let hop = 0;
    let turn = 0;
    if (tw >= 0) {
      const x = Math.min(1, tw / 0.5);
      const c1 = 1.9;
      w = 1 + (c1 + 1) * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
      hop = tw < 0.45 ? Math.sin((tw / 0.45) * Math.PI) * 0.1 : 0;
      turn = smoother((tw - 0.35) / 1.1);
    }
    this.person.rotation.x = THREE.MathUtils.lerp(0.5, 0.04, w);
    this.person.rotation.y = THREE.MathUtils.lerp(0, -0.42, turn);
    this.person.position.y = THREE.MathUtils.lerp(-0.43, -0.34, Math.min(1, w)) + hop;
    this.person.position.z = THREE.MathUtils.lerp(-0.9, -0.82, Math.min(1, w));
    if (!this.woke && tw >= 0) this.woke = true;
    // 热气：等着的时候一点点细下去；醒来时腾起一大团
    const dishW = new THREE.Vector3();
    this.dish.getWorldPosition(dishW);
    const awake = this.woke && tw < 1.6;
    const burst = awake ? 1.7 : 1.0;
    const thin = table && !this.woke ? 1 - 0.55 * (table.cool || 0) : 1;
    for (const sp of this.steam) {
      const ph = (elapsed * 0.32 + sp.userData.phase) % 1;
      sp.position.set(dishW.x - O.x + Math.sin(ph * 6 + sp.userData.phase * 9) * 0.25, dishW.y - O.y + 0.5 + ph * 2.6, dishW.z - O.z + 0.1);
      const s = (0.4 + ph * 1.3) * burst * (0.6 + 0.4 * thin);
      sp.scale.set(s, s, 1);
      sp.material.opacity = Math.sin(ph * Math.PI) * 0.55 * thin;
    }
    for (const sp of this.snow) {
      const u2 = sp.userData;
      u2.y -= u2.v * dt;
      if (u2.y < 0) u2.y = 9;
      sp.position.set(u2.gx + Math.max(-u2.spread, Math.min(u2.spread, u2.x + Math.sin(elapsed * 0.9 + u2.ph) * 0.4)), 1.6 + u2.y, -6.4);
    }
    this.warmLight.intensity = 15.5 + Math.sin(elapsed * 13) * 0.9;
    const finished = table ? this.tableDone : t >= DONE_T;
    if (!this.done && finished) {
      this.done = true;
      return true;
    }
    return false;
  }

  reset() {
    this.active = false;
    this.cameraFree = false;
    this.done = false;
    this.woke = false;
    this.wakeAt = null;
    this.tableDone = false;
    this.t = 0;
    this.root.visible = false;
    this.table?.reset();
  }
}
