import * as THREE from 'three';

/**
 * 皮影 · 影人贴图（全部用画布程序化"雕"出来）
 *
 * 真皮影是驴皮 / 牛皮刮薄、透亮，再用红、黄、绿、黑几种透明色染过；
 * 刻刀走过的地方是镂空的（阳刻留线、阴刻留面），灯一照，镂空处透出白光，染色处透出彩光。
 * 所以一张画布两用：
 *   RGB  = 染色皮面（影人正面的样子，也是投到画上的"彩影"的颜色）
 *   A    = 皮面遮罩（镂空 = 0，透光）
 *   B 通道里额外藏不了东西，所以"透色程度"由着色器按亮度推：越浅的染色越透。
 *
 * 每张图都配一份"落脚面"描述（归一化坐标 u ∈ [-0.5,0.5] 横向、v ∈ [-0.5,0.5] 纵向，向上为正），
 * 物理按同一条曲线走，画出来的和踩上去的永远对得上。
 */

const INK = '#22182a';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function toTexture(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** 镂空：destination-out */
function carve(g, fn) {
  g.save();
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = '#000';
  g.strokeStyle = '#000';
  fn(g);
  g.restore();
}

function dot(g, x, y, r) {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

/** 一枚卷云纹（螺旋），用来镂刻 */
function spiral(g, cx, cy, r0, turns, dir = 1, lw = 5) {
  g.lineWidth = lw;
  g.lineCap = 'round';
  g.beginPath();
  for (let i = 0; i <= 48; i++) {
    const t = i / 48;
    const a = dir * t * turns * Math.PI * 2;
    const r = r0 * (1 - t * 0.85);
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke();
}

/** 月牙（鳞片）镂空 */
function crescent(g, cx, cy, r, ang) {
  g.save();
  g.translate(cx, cy);
  g.rotate(ang);
  g.beginPath();
  g.arc(0, 0, r, Math.PI * 0.15, Math.PI * 0.85);
  g.arc(0, -r * 0.35, r * 0.82, Math.PI * 0.82, Math.PI * 0.18, true);
  g.closePath();
  g.fill();
  g.restore();
}

// ===========================================================================
// 虹桥（汴河那一折剪下来的景片）
// ===========================================================================

/** 桥面上缘（可站立）：拱顶高、两头低 */
export function bridgeDeckV(u) {
  const a = Math.min(1, Math.abs(u) * 2);
  return 0.08 + 0.34 * (1 - a * a);
}

let _bridgeTex = null;
export function createPiyingBridgeTexture() {
  if (_bridgeTex) return _bridgeTex;
  const W = 1024;
  const H = 320;
  const c = canvas(W, H);
  const g = c.getContext('2d');
  const yTop = (x) => H / 2 - bridgeDeckV((x - W / 2) / W) * H;

  // 桥台（两端石墩）
  const pier = (x0, x1) => {
    g.beginPath();
    g.moveTo(x0, yTop(x0) + 18);
    g.lineTo(x1, yTop(x1) + 18);
    g.lineTo(x1 + (x0 < W / 2 ? 30 : -30), H - 8);
    g.lineTo(x0, H - 8);
    g.closePath();
  };
  g.fillStyle = '#b8462f';
  pier(4, 210);
  g.fill();
  pier(1020, 814);
  g.fill();

  // 拱券（木拱 · 杏黄）
  const archCx = W / 2;
  const archCy = H - 6;
  g.fillStyle = '#e9a33b';
  g.beginPath();
  g.ellipse(archCx, archCy, 336, 236, 0, Math.PI, Math.PI * 2);
  g.closePath();
  g.fill();
  // 拱与桥面之间的撑木（石绿）
  g.fillStyle = '#2f9e86';
  g.beginPath();
  g.moveTo(170, yTop(170) + 10);
  for (let x = 170; x <= 854; x += 8) g.lineTo(x, yTop(x) + 10);
  g.lineTo(854, H - 60);
  g.lineTo(170, H - 60);
  g.closePath();
  g.fill();
  // 桥面（朱红厚板）
  g.fillStyle = '#d8442b';
  g.beginPath();
  g.moveTo(0, yTop(0));
  for (let x = 0; x <= W; x += 8) g.lineTo(x, yTop(x));
  for (let x = W; x >= 0; x -= 8) g.lineTo(x, yTop(x) + 30);
  g.closePath();
  g.fill();
  // 栏杆（石绿）：立柱 + 扶手
  g.fillStyle = '#2f9e86';
  for (let x = 30; x <= W - 30; x += 62) {
    g.fillRect(x - 6, yTop(x) - 40, 12, 42);
    g.beginPath();
    g.arc(x, yTop(x) - 42, 9, 0, Math.PI * 2);
    g.fill();
  }
  g.beginPath();
  g.moveTo(24, yTop(24) - 34);
  for (let x = 24; x <= W - 24; x += 8) g.lineTo(x, yTop(x) - 34);
  for (let x = W - 24; x >= 24; x -= 8) g.lineTo(x, yTop(x) - 26);
  g.closePath();
  g.fill();

  // 墨线勾边（刻刀留下的线）
  g.strokeStyle = INK;
  g.lineWidth = 5;
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(0, yTop(0));
  for (let x = 0; x <= W; x += 8) g.lineTo(x, yTop(x));
  g.stroke();
  g.beginPath();
  g.moveTo(0, yTop(0) + 30);
  for (let x = 0; x <= W; x += 8) g.lineTo(x, yTop(x) + 30);
  g.stroke();
  g.beginPath();
  g.ellipse(archCx, archCy, 336, 236, 0, Math.PI, Math.PI * 2);
  g.stroke();
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(24, yTop(24) - 34);
  for (let x = 24; x <= W - 24; x += 8) g.lineTo(x, yTop(x) - 34);
  g.stroke();

  // —— 镂刻 ——
  carve(g, (k) => {
    // 拱洞：桥下的那一轮"月"是空的（灯光直接透过去）
    k.beginPath();
    k.ellipse(archCx, archCy, 296, 200, 0, Math.PI, Math.PI * 2);
    k.closePath();
    k.fill();
    // 栏板之间的空当
    for (let x = 30; x < W - 60; x += 62) {
      const x0 = x + 10;
      const x1 = x + 52;
      k.beginPath();
      k.moveTo(x0, yTop(x0) - 24);
      k.lineTo(x1, yTop(x1) - 24);
      k.lineTo(x1, yTop(x1) - 4);
      k.lineTo(x0, yTop(x0) - 4);
      k.closePath();
      k.fill();
    }
    // 桥面上一排小圆孔（钉帽）
    for (let x = 20; x < W; x += 31) dot(k, x, yTop(x) + 15, 4);
    // 撑木间的菱形镂空（木拱的斜撑）
    for (let x = 200; x < 830; x += 48) {
      const yy = Math.max(yTop(x) + 46, 0);
      if (yy > H - 250 + Math.abs(x - archCx) * 0.3) continue;
      k.beginPath();
      k.moveTo(x, yy);
      k.lineTo(x + 16, yy + 18);
      k.lineTo(x, yy + 36);
      k.lineTo(x - 16, yy + 18);
      k.closePath();
      k.fill();
    }
    // 拱券上一圈卷云
    for (let i = 0; i < 9; i++) {
      const a = Math.PI + ((i + 0.5) / 9) * Math.PI;
      spiral(k, archCx + Math.cos(a) * 318, archCy + Math.sin(a) * 218, 11, 1.3, i % 2 ? 1 : -1, 3.5);
    }
    // 桥墩回纹
    for (const x0 of [40, 862]) {
      for (let j = 0; j < 3; j++) {
        const y0 = H - 110 + j * 30;
        k.lineWidth = 5;
        k.beginPath();
        k.moveTo(x0, y0);
        k.lineTo(x0 + 110, y0);
        k.lineTo(x0 + 110, y0 + 16);
        k.lineTo(x0 + 24, y0 + 16);
        k.stroke();
      }
    }
  });
  _bridgeTex = toTexture(c);
  return _bridgeTex;
}

// ===========================================================================
// 报时木人（机关坊那一折剪下来的影人）：幞头、朱袍、木槌
// ===========================================================================

let _figureTex = null;
export function createPiyingFigureTexture() {
  if (_figureTex) return _figureTex;
  const W = 256;
  const H = 512;
  const c = canvas(W, H);
  const g = c.getContext('2d');

  // 靴
  g.fillStyle = '#2a2230';
  g.beginPath();
  g.moveTo(84, 436);
  g.lineTo(122, 436);
  g.lineTo(128, 488);
  g.lineTo(160, 492);
  g.lineTo(160, 504);
  g.lineTo(80, 504);
  g.closePath();
  g.fill();
  g.beginPath();
  g.moveTo(132, 436);
  g.lineTo(168, 436);
  g.lineTo(176, 486);
  g.lineTo(212, 492);
  g.lineTo(212, 504);
  g.lineTo(130, 504);
  g.closePath();
  g.fill();

  // 朱袍（宽袖长袍，下摆外撇）
  g.fillStyle = '#d23f2c';
  g.beginPath();
  g.moveTo(96, 168);
  g.quadraticCurveTo(128, 158, 176, 170);
  g.lineTo(196, 280);
  g.quadraticCurveTo(214, 380, 220, 440);
  g.lineTo(52, 440);
  g.quadraticCurveTo(62, 360, 78, 280);
  g.closePath();
  g.fill();
  // 背后那只手（折在胸前，画死在身上）
  g.fillStyle = '#e9a33b';
  g.beginPath();
  g.moveTo(98, 186);
  g.quadraticCurveTo(70, 250, 108, 286);
  g.lineTo(150, 270);
  g.quadraticCurveTo(116, 240, 122, 196);
  g.closePath();
  g.fill();
  // 腰带（杏黄）+ 蔽膝（石绿）
  g.fillStyle = '#f0b53c';
  g.fillRect(74, 262, 128, 18);
  g.fillStyle = '#2f9e86';
  g.beginPath();
  g.moveTo(112, 280);
  g.lineTo(160, 280);
  g.lineTo(168, 400);
  g.lineTo(104, 400);
  g.closePath();
  g.fill();
  // 颈 + 交领
  g.fillStyle = '#f3dcc0';
  g.fillRect(118, 140, 30, 30);
  g.fillStyle = '#2f9e86';
  g.beginPath();
  g.moveTo(108, 166);
  g.lineTo(140, 196);
  g.lineTo(176, 168);
  g.lineTo(166, 162);
  g.lineTo(140, 182);
  g.lineTo(116, 160);
  g.closePath();
  g.fill();

  // 脸（侧面）：先整块填，再把脸面镂空——"阴刻空脸"，正角都这么刻，灯一照脸是亮的
  g.fillStyle = '#f3dcc0';
  g.beginPath();
  g.moveTo(112, 84);
  g.lineTo(158, 84);
  g.quadraticCurveTo(164, 100, 168, 112); // 额
  g.lineTo(178, 124); // 鼻尖
  g.lineTo(166, 128);
  g.quadraticCurveTo(170, 136, 164, 140); // 唇
  g.quadraticCurveTo(158, 152, 140, 150); // 下巴
  g.lineTo(112, 146);
  g.closePath();
  g.fill();

  // 幞头（黑），两侧展脚
  g.fillStyle = '#2a2230';
  g.beginPath();
  g.moveTo(104, 92);
  g.quadraticCurveTo(106, 40, 140, 34);
  g.quadraticCurveTo(170, 36, 166, 92);
  g.closePath();
  g.fill();
  g.fillRect(28, 62, 82, 9);
  g.fillRect(160, 62, 70, 9);
  dot(g, 30, 66, 9);
  dot(g, 230, 66, 9);

  // 墨线勾边
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(96, 168);
  g.quadraticCurveTo(128, 158, 176, 170);
  g.lineTo(196, 280);
  g.quadraticCurveTo(214, 380, 220, 440);
  g.lineTo(52, 440);
  g.quadraticCurveTo(62, 360, 78, 280);
  g.closePath();
  g.stroke();
  g.beginPath();
  g.moveTo(158, 84);
  g.quadraticCurveTo(164, 100, 168, 112);
  g.lineTo(178, 124);
  g.lineTo(166, 128);
  g.quadraticCurveTo(170, 136, 164, 140);
  g.quadraticCurveTo(158, 152, 140, 150);
  g.stroke();

  carve(g, (k) => {
    // 空脸：脸面镂空，只留眉、眼、鼻、唇的线
    k.beginPath();
    k.moveTo(118, 96);
    k.lineTo(154, 96);
    k.quadraticCurveTo(158, 106, 161, 114);
    k.lineTo(168, 122);
    k.lineTo(160, 124);
    k.quadraticCurveTo(162, 134, 156, 138);
    k.quadraticCurveTo(150, 144, 138, 142);
    k.lineTo(118, 140);
    k.closePath();
    k.fill();
  });
  // 刻刀留下的眉眼线（在镂空的脸上补回细线）
  g.strokeStyle = INK;
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(132, 108);
  g.quadraticCurveTo(146, 101, 158, 108); // 眉
  g.stroke();
  g.beginPath();
  g.moveTo(138, 116);
  g.quadraticCurveTo(148, 111, 157, 117); // 凤眼
  g.quadraticCurveTo(148, 120, 138, 116);
  g.stroke();
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(122, 132);
  g.quadraticCurveTo(128, 136, 124, 142); // 耳
  g.stroke();

  carve(g, (k) => {
    // 袍上卷云 / 碎花
    for (const [x, y, r, d] of [[110, 330, 16, 1], [168, 350, 14, -1], [92, 400, 12, -1], [186, 412, 12, 1], [132, 214, 10, 1]]) spiral(k, x, y, r, 1.4, d, 4);
    for (let i = 0; i < 7; i++) dot(k, 84 + i * 18, 271, 3.2);
    for (const [x, y] of [[136, 310], [136, 340], [136, 370]]) dot(k, x, y, 5);
    // 幞头上的一道镂空纹
    k.lineWidth = 3;
    k.beginPath();
    k.moveTo(116, 76);
    k.quadraticCurveTo(136, 66, 158, 76);
    k.stroke();
    for (let i = 0; i < 4; i++) dot(k, 44 + i * 16, 66, 2.6);
    for (let i = 0; i < 3; i++) dot(k, 178 + i * 16, 66, 2.6);
  });
  _figureTex = toTexture(c);
  return _figureTex;
}

/** 木人手臂 + 木槌（单独一片，绕肩头转） 枢轴在 (64, 22) */
let _armTex = null;
export function createPiyingArmTexture() {
  if (_armTex) return _armTex;
  const W = 128;
  const H = 320;
  const c = canvas(W, H);
  const g = c.getContext('2d');
  // 广袖
  g.fillStyle = '#d23f2c';
  g.beginPath();
  g.moveTo(46, 10);
  g.quadraticCurveTo(64, 2, 84, 12);
  g.lineTo(98, 120);
  g.quadraticCurveTo(70, 150, 34, 128);
  g.closePath();
  g.fill();
  g.fillStyle = '#2f9e86';
  g.fillRect(38, 116, 58, 12);
  // 手
  g.fillStyle = '#f3dcc0';
  g.beginPath();
  g.ellipse(66, 150, 15, 18, 0, 0, Math.PI * 2);
  g.fill();
  // 槌柄
  g.fillStyle = '#8c5434';
  g.fillRect(60, 150, 10, 120);
  // 槌头（杏黄鼓形）
  g.fillStyle = '#f0b53c';
  g.beginPath();
  g.ellipse(65, 284, 30, 24, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.beginPath();
  g.ellipse(65, 284, 30, 24, 0, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.moveTo(46, 10);
  g.quadraticCurveTo(64, 2, 84, 12);
  g.lineTo(98, 120);
  g.quadraticCurveTo(70, 150, 34, 128);
  g.closePath();
  g.stroke();
  carve(g, (k) => {
    spiral(k, 66, 64, 14, 1.4, 1, 4);
    dot(k, 65, 284, 7);
    for (let i = 0; i < 6; i++) dot(k, 41 + i * 9, 122, 2.5);
  });
  _armTex = toTexture(c);
  return _armTex;
}

// ===========================================================================
// 皮影龙（鱼龙灯市剪下来的影人；终局案上戏的压轴）
// ===========================================================================

let _dragonTex = null;
export function createPiyingDragonTexture() {
  if (_dragonTex) return _dragonTex;
  const W = 1024;
  const H = 384;
  const c = canvas(W, H);
  const g = c.getContext('2d');
  // 龙身中线（从尾到颈）
  const P = [
    [40, 250],
    [150, 210],
    [270, 280],
    [400, 300],
    [520, 210],
    [620, 150],
    [720, 190],
    [790, 230],
  ];
  const curve = (t) => {
    const n = P.length - 1;
    const f = Math.min(n - 1e-6, t * n);
    const i = Math.floor(f);
    const u = f - i;
    const p0 = P[Math.max(0, i - 1)];
    const p1 = P[i];
    const p2 = P[i + 1];
    const p3 = P[Math.min(n, i + 2)];
    const cr = (a, b, cc, d) => 0.5 * (2 * b + (-a + cc) * u + (2 * a - 5 * b + 4 * cc - d) * u * u + (-a + 3 * b - 3 * cc + d) * u * u * u);
    return [cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1])];
  };
  const rad = (t) => 10 + 34 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.5) * (1 - 0.25 * t);
  // 背鳍火焰（朱红）
  g.fillStyle = '#d8442b';
  for (let i = 1; i < 26; i++) {
    const t = i / 26;
    const [x, y] = curve(t);
    const [x2, y2] = curve(Math.min(1, t + 0.01));
    const ang = Math.atan2(y2 - y, x2 - x) - Math.PI / 2;
    const r = rad(t);
    g.save();
    g.translate(x + Math.cos(ang) * r * 0.8, y + Math.sin(ang) * r * 0.8);
    g.rotate(ang + Math.PI / 2 - 0.5);
    g.beginPath();
    g.moveTo(-9, 0);
    g.quadraticCurveTo(-6, -22, 8, -30);
    g.quadraticCurveTo(4, -12, 10, 0);
    g.closePath();
    g.fill();
    g.restore();
  }
  // 龙身（杏黄 + 石绿腹甲）
  const bodyPath = (k, scale = 1) => {
    k.beginPath();
    for (let i = 0; i <= 80; i++) {
      const t = i / 80;
      const [x, y] = curve(t);
      const [x2, y2] = curve(Math.min(1, t + 0.005));
      const ang = Math.atan2(y2 - y, x2 - x) - Math.PI / 2;
      const r = rad(t) * scale;
      const px = x + Math.cos(ang) * r;
      const py = y + Math.sin(ang) * r;
      if (i === 0) k.moveTo(px, py);
      else k.lineTo(px, py);
    }
    for (let i = 80; i >= 0; i--) {
      const t = i / 80;
      const [x, y] = curve(t);
      const [x2, y2] = curve(Math.min(1, t + 0.005));
      const ang = Math.atan2(y2 - y, x2 - x) + Math.PI / 2;
      const r = rad(t) * scale;
      k.lineTo(x + Math.cos(ang) * r, y + Math.sin(ang) * r);
    }
    k.closePath();
  };
  g.fillStyle = '#e9a33b';
  bodyPath(g);
  g.fill();
  g.fillStyle = '#2f9e86';
  g.save();
  bodyPath(g);
  g.clip();
  g.beginPath();
  for (let i = 0; i <= 80; i++) {
    const t = i / 80;
    const [x, y] = curve(t);
    const [x2, y2] = curve(Math.min(1, t + 0.005));
    const ang = Math.atan2(y2 - y, x2 - x) + Math.PI / 2;
    const r = rad(t) * 0.35;
    const px = x + Math.cos(ang) * r;
    const py = y + Math.sin(ang) * r;
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.lineTo(1024, 384);
  g.lineTo(0, 384);
  g.closePath();
  g.fill();
  g.restore();
  g.strokeStyle = INK;
  g.lineWidth = 5;
  bodyPath(g);
  g.stroke();
  // 四爪
  g.fillStyle = '#d8442b';
  for (const t of [0.3, 0.42, 0.66, 0.78]) {
    const [x, y] = curve(t);
    g.beginPath();
    g.moveTo(x - 10, y + 10);
    g.quadraticCurveTo(x - 4, y + 52, x + 20, y + 62);
    g.lineTo(x + 26, y + 54);
    g.lineTo(x + 34, y + 64);
    g.lineTo(x + 30, y + 46);
    g.quadraticCurveTo(x + 16, y + 34, x + 12, y + 8);
    g.closePath();
    g.fill();
    g.stroke();
  }
  // 尾鳍
  g.beginPath();
  g.moveTo(44, 246);
  g.quadraticCurveTo(0, 200, 8, 150);
  g.quadraticCurveTo(30, 210, 46, 228);
  g.quadraticCurveTo(10, 250, 4, 312);
  g.quadraticCurveTo(40, 268, 56, 262);
  g.closePath();
  g.fill();
  g.stroke();
  // 龙头（朝右）
  const hx = 820;
  const hy = 214;
  g.fillStyle = '#e9a33b';
  g.beginPath();
  g.moveTo(hx - 40, hy - 40);
  g.quadraticCurveTo(hx + 20, hy - 70, hx + 90, hy - 34);
  g.lineTo(hx + 150, hy - 22); // 上颚
  g.quadraticCurveTo(hx + 164, hy - 8, hx + 150, hy + 2);
  g.lineTo(hx + 96, hy + 4);
  g.lineTo(hx + 140, hy + 30); // 下颚
  g.quadraticCurveTo(hx + 120, hy + 48, hx + 70, hy + 40);
  g.quadraticCurveTo(hx + 10, hy + 60, hx - 40, hy + 36);
  g.closePath();
  g.fill();
  g.stroke();
  // 鹿角
  g.fillStyle = '#d8442b';
  g.beginPath();
  g.moveTo(hx + 20, hy - 54);
  g.quadraticCurveTo(hx - 10, hy - 120, hx - 60, hy - 140);
  g.quadraticCurveTo(hx - 20, hy - 112, hx - 18, hy - 90);
  g.quadraticCurveTo(hx - 50, hy - 96, hx - 70, hy - 84);
  g.quadraticCurveTo(hx - 30, hy - 76, hx + 4, hy - 50);
  g.closePath();
  g.fill();
  g.stroke();
  // 鬃毛
  g.fillStyle = '#2f9e86';
  for (let i = 0; i < 5; i++) {
    g.beginPath();
    g.moveTo(hx - 30 - i * 14, hy - 30 + i * 10);
    g.quadraticCurveTo(hx - 90 - i * 10, hy - 60 + i * 18, hx - 120 - i * 6, hy - 20 + i * 20);
    g.quadraticCurveTo(hx - 70 - i * 10, hy - 18 + i * 14, hx - 24 - i * 14, hy - 10 + i * 10);
    g.closePath();
    g.fill();
  }
  // 须
  g.strokeStyle = '#d8442b';
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(hx + 140, hy - 16);
  g.bezierCurveTo(hx + 180, hy - 60, hx + 200, hy - 10, hx + 190, hy + 40);
  g.stroke();
  carve(g, (k) => {
    // 鳞：沿身一排排月牙镂空
    for (let row = -1; row <= 1; row++) {
      for (let i = 2; i < 46; i++) {
        const t = i / 48;
        const [x, y] = curve(t);
        const [x2, y2] = curve(Math.min(1, t + 0.005));
        const ang = Math.atan2(y2 - y, x2 - x);
        const r = rad(t);
        const off = row * r * 0.42;
        const px = x + Math.cos(ang - Math.PI / 2) * off;
        const py = y + Math.sin(ang - Math.PI / 2) * off;
        crescent(k, px, py, Math.max(4, r * 0.22), ang + Math.PI / 2);
      }
    }
    // 龙眼（凤眼镂空）+ 鼻孔 + 颊上卷云
    k.beginPath();
    k.ellipse(hx + 52, hy - 22, 14, 7, -0.25, 0, Math.PI * 2);
    k.fill();
    dot(k, hx + 132, hy - 18, 4);
    spiral(k, hx + 18, hy + 6, 18, 1.5, 1, 4.5);
    spiral(k, hx - 46, hy - 112, 9, 1.3, -1, 3);
  });
  // 眼珠（点睛那一笔：一颗朱砂）
  g.fillStyle = '#c0281c';
  dot(g, hx + 56, hy - 22, 5.5);
  _dragonTex = toTexture(c);
  return _dragonTex;
}
