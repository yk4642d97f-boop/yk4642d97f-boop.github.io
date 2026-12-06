/**
 * 三折屏风的"画心底子"（背景壁画）—— 重画版
 *
 * 原来的底子只有几块平涂：一座像富士山的单峰、两片椭圆云、一面空的奶油色墙、一块平的夜空。
 * 这回每一折都按它自己的宋代出处画满（仍是本作的画法：平涂设色 + 靛青墨线 + 孔版颗粒，前景的立体机关在它前面）：
 *  - 汴河：青绿远山（王希孟《千里江山图》的设色）、开宝寺"铁塔"、汴京城墙与城门楼、两岸垂柳、远处漕船（《清明上河图》的汴河）。
 *  - 机巧坊：一幅"界画"——用界尺画的水运仪象台剖面（苏颂《新仪象法要》的图式：顶上浑仪、中层浑象、前面五层木阁报时、底下枢轮与天梯），
 *    旁边一轮星图（苏州石刻天文图的式样：内规、赤道、外规、二十八宿）。
 *  - 鱼龙夜：元宵的鳌山——灯山上双龙盘绕（《东京梦华录》"以草把缚成戏龙之状……望之蜿蜒，如双龙飞走"），
 *    两边店铺扎着彩楼欢门、挂满灯，街上人影提着灯走，天上飘着天灯、放着烟火。
 */

const INK = '#22305e';

function rng(seed) {
  let s = (seed * 2654435761) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function stroke(ctx, lw = 3, col = INK, a = 1) {
  ctx.save();
  ctx.globalAlpha = a;
  ctx.strokeStyle = col;
  ctx.lineWidth = lw;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
}

function glow(ctx, x, y, r, col, a = 1) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, col);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha = a;
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}

/** 祥云：一条云带，两头卷成涡（宋式"如意云"） */
function ruyiCloud(ctx, x, y, s, fill = '#fffdf6') {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(-90, 10);
  ctx.bezierCurveTo(-90, -14, -60, -24, -44, -10);
  ctx.bezierCurveTo(-36, -34, 0, -38, 10, -16);
  ctx.bezierCurveTo(24, -36, 62, -30, 64, -6);
  ctx.bezierCurveTo(84, -10, 96, 6, 86, 18);
  ctx.lineTo(-84, 18);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  stroke(ctx, 3.2);
  // 涡卷
  for (const [cx, cy, r] of [[-62, -2, 13], [-6, -12, 15], [44, -6, 12]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.9, Math.PI * 2.6);
    ctx.arc(cx + r * 0.25, cy + r * 0.1, r * 0.5, Math.PI * 2.6, Math.PI * 1.2, true);
    stroke(ctx, 2.4);
  }
  ctx.restore();
}

/** 一列山（平涂 + 墨线 + 雪顶）：peaks = [[x, top, halfWidth, sharp]] */
function range(ctx, w, baseY, peaks, col, snow, seed) {
  const r = rng(seed);
  const pts = [];
  for (let x = -10; x <= w + 10; x += 6) {
    let y = baseY;
    for (const [px, top, hw, sharp] of peaks) {
      const d = Math.abs(x - px) / hw;
      if (d >= 1) continue;
      const v = baseY - (baseY - top) * Math.pow(1 - d * d, sharp ?? 1);
      y = Math.min(y, v);
    }
    pts.push([x, y + (r() - 0.5) * 2.4]);
  }
  ctx.beginPath();
  ctx.moveTo(-10, baseY + 400);
  for (const [x, y] of pts) ctx.lineTo(x, y);
  ctx.lineTo(w + 10, baseY + 400);
  ctx.closePath();
  ctx.fillStyle = col;
  ctx.fill();
  // 皴：顺坡几道淡墨
  ctx.save();
  ctx.clip();
  for (let i = 0; i < 70; i++) {
    const k = (r() * (pts.length - 1)) | 0;
    const [x, y] = pts[k];
    if (y > baseY - 8) continue;
    const L = 14 + r() * 40;
    ctx.beginPath();
    ctx.moveTo(x, y + 6);
    ctx.quadraticCurveTo(x + (r() - 0.5) * 18, y + L * 0.6, x + (r() - 0.5) * 26, y + L);
    stroke(ctx, 1.6, INK, 0.25);
  }
  if (snow) {
    // 雪顶：脊线往下一小段白，边缘带锯齿
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const [x, y] = pts[i];
      const depth = Math.max(0, (baseY - y) * 0.28 - 4) * (0.7 + 0.6 * r());
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
      pts[i][2] = y + depth;
    }
    for (let i = pts.length - 1; i >= 0; i--) ctx.lineTo(pts[i][0], pts[i][2]);
    ctx.closePath();
    ctx.fillStyle = '#fbf8f0';
    ctx.fill();
  }
  ctx.restore();
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  stroke(ctx, 3);
}

/** 翘角屋顶（一道曲线屋面 + 正脊 + 两头鸱吻） */
function roof(ctx, cx, y, hw, h, col, ridge = '#3a4370') {
  ctx.beginPath();
  ctx.moveTo(cx - hw - h * 0.5, y + h * 0.15);
  ctx.quadraticCurveTo(cx - hw * 0.7, y + h * 0.05, cx - hw * 0.55, y - h);
  ctx.lineTo(cx + hw * 0.55, y - h);
  ctx.quadraticCurveTo(cx + hw * 0.7, y + h * 0.05, cx + hw + h * 0.5, y + h * 0.15);
  ctx.quadraticCurveTo(cx, y - h * 0.15, cx - hw - h * 0.5, y + h * 0.15);
  ctx.closePath();
  ctx.fillStyle = col;
  ctx.fill();
  stroke(ctx, 2.6);
  // 瓦垄
  ctx.save();
  ctx.clip();
  for (let x = cx - hw - h; x < cx + hw + h; x += 9) {
    ctx.beginPath();
    ctx.moveTo(x, y + h * 0.2);
    ctx.lineTo(x + (cx - x) * 0.18, y - h);
    stroke(ctx, 1.2, INK, 0.3);
  }
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(cx - hw * 0.58, y - h);
  ctx.lineTo(cx + hw * 0.58, y - h);
  stroke(ctx, 5, ridge);
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + s * hw * 0.58, y - h);
    ctx.quadraticCurveTo(cx + s * hw * 0.62, y - h - h * 0.5, cx + s * hw * 0.5, y - h - h * 0.45);
    stroke(ctx, 3, ridge);
  }
}

/** 一盏灯笼（带光晕） */
function lantern(ctx, x, y, r, col = '#e8462e', lit = true) {
  if (lit) glow(ctx, x, y, r * 4, 'rgba(255,190,90,0.55)');
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 1.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = col;
  ctx.fill();
  stroke(ctx, Math.max(1.2, r * 0.18));
  ctx.fillStyle = '#f2c14e';
  ctx.fillRect(x - r * 0.45, y - r * 1.35, r * 0.9, r * 0.28);
  ctx.fillRect(x - r * 0.45, y + r * 1.08, r * 0.9, r * 0.28);
  ctx.beginPath();
  ctx.moveTo(x, y + r * 1.35);
  ctx.lineTo(x, y + r * 2.1);
  stroke(ctx, Math.max(1, r * 0.12), '#f2c14e');
}

function grain(ctx, w, h, amount = 0.07, seed = 7) {
  let s = seed;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  const n = Math.floor(w * h * amount);
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,252,240,0.35)' : 'rgba(34,48,94,0.08)';
    ctx.fillRect(rnd() * w, rnd() * h, 1.4, 1.4);
  }
}

// ---------------------------------------------------------------------------
// 汴河：青绿远山 · 铁塔 · 城门楼 · 垂柳 · 漕船
// ---------------------------------------------------------------------------
export function paintBianheMural(ctx, w, h) {
  const r = rng(17);
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#3f8fd6');
  sky.addColorStop(0.42, '#9ccbe9');
  sky.addColorStop(0.62, '#dceff3');
  sky.addColorStop(1, '#eef6f2');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  // 日：一轮淡金（冬日的太阳不刺眼）
  glow(ctx, w * 0.82, h * 0.13, 120, 'rgba(255,236,170,0.55)');
  ctx.beginPath();
  ctx.arc(w * 0.82, h * 0.13, 34, 0, Math.PI * 2);
  ctx.fillStyle = '#fff3c8';
  ctx.fill();
  stroke(ctx, 3);
  // 祥云
  ruyiCloud(ctx, w * 0.24, h * 0.12, 1.25);
  ruyiCloud(ctx, w * 0.62, h * 0.2, 1.0);
  ruyiCloud(ctx, w * 0.93, h * 0.3, 0.8);
  // 远山两重（青绿、雪顶）
  // 远山：淡青、雪顶，起伏大而缓（平远）
  range(ctx, w, h * 0.6, [[w * 0.06, h * 0.4, w * 0.1, 1.0], [w * 0.3, h * 0.24, w * 0.16, 1.6], [w * 0.5, h * 0.36, w * 0.09, 1.1], [w * 0.72, h * 0.29, w * 0.13, 1.4], [w * 0.95, h * 0.37, w * 0.12, 1.0]], '#86b5dc', true, 3);
  // 近山：石青石绿、一高一低错落（主峰在左、宾峰在右），只在最高的峰头挂一点雪，其余是青绿 + 赭石山脚
  range(ctx, w, h * 0.65, [[w * 0.02, h * 0.5, w * 0.08], [w * 0.2, h * 0.36, w * 0.09, 0.8], [w * 0.31, h * 0.48, w * 0.06], [w * 0.47, h * 0.53, w * 0.07], [w * 0.62, h * 0.45, w * 0.08, 0.9], [w * 0.78, h * 0.51, w * 0.07], [w * 0.97, h * 0.44, w * 0.09, 0.9]], '#3a86b8', false, 5);
  {
    // 近山山脚的赭石与山腰的石绿（千里江山图"青绿以赭石打底"）
    const foot = ctx.createLinearGradient(0, h * 0.5, 0, h * 0.65);
    foot.addColorStop(0, 'rgba(80,160,120,0)');
    foot.addColorStop(0.55, 'rgba(80,160,120,0.45)');
    foot.addColorStop(1, 'rgba(176,128,78,0.6)');
    ctx.fillStyle = foot;
    ctx.fillRect(0, h * 0.5, w, h * 0.15);
    // 主峰头上一点雪
    ctx.beginPath();
    ctx.moveTo(w * 0.2 - 46, h * 0.385);
    ctx.quadraticCurveTo(w * 0.2, h * 0.345, w * 0.2 + 46, h * 0.385);
    ctx.quadraticCurveTo(w * 0.2, h * 0.372, w * 0.2 - 46, h * 0.385);
    ctx.fillStyle = '#fbf8f0';
    ctx.fill();
    stroke(ctx, 2);
    // 山腰几簇青松点
    const rr = rng(9);
    for (let i = 0; i < 46; i++) {
      const x = rr() * w;
      const y = h * (0.52 + rr() * 0.1);
      ctx.beginPath();
      ctx.ellipse(x, y, 7 + rr() * 6, 5 + rr() * 3, 0, 0, Math.PI * 2);
      ctx.fillStyle = rr() < 0.5 ? '#2f6f5a' : '#3f8a6a';
      ctx.fill();
      stroke(ctx, 1.4, INK, 0.6);
    }
  }
  // 一道白雾压住山脚
  const mist = ctx.createLinearGradient(0, h * 0.55, 0, h * 0.64);
  mist.addColorStop(0, 'rgba(238,246,242,0)');
  mist.addColorStop(1, 'rgba(238,246,242,0.95)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, h * 0.55, w, h * 0.09);
  // 铁塔（开宝寺塔：八角十三层，琉璃砖褐色，像铁）——立在左边的岗上
  const tx = w * 0.13;
  const tBase = h * 0.6;
  ctx.beginPath();
  ctx.ellipse(tx, tBase + 6, w * 0.09, 18, 0, Math.PI, 0);
  ctx.fillStyle = '#8fcfa8';
  ctx.fill();
  stroke(ctx, 2.6);
  for (let k = 0; k < 13; k++) {
    const ww = 46 - k * 2.4;
    const hh = 19 - k * 0.5;
    const y = tBase - k * (hh + 4);
    ctx.beginPath();
    ctx.rect(tx - ww / 2, y - hh, ww, hh);
    ctx.fillStyle = k % 2 ? '#9a5a3c' : '#8a4c34';
    ctx.fill();
    stroke(ctx, 1.6);
    ctx.beginPath();
    ctx.moveTo(tx - ww / 2 - 9, y - hh + 2);
    ctx.quadraticCurveTo(tx, y - hh - 8, tx + ww / 2 + 9, y - hh + 2);
    ctx.lineTo(tx + ww / 2 + 2, y - hh + 6);
    ctx.lineTo(tx - ww / 2 - 2, y - hh + 6);
    ctx.closePath();
    ctx.fillStyle = '#5a3a3a';
    ctx.fill();
    stroke(ctx, 1.4);
    ctx.fillStyle = '#ffd98a';
    ctx.fillRect(tx - 3, y - hh * 0.75, 6, hh * 0.5);
  }
  ctx.beginPath();
  ctx.moveTo(tx, tBase - 13 * 19.5);
  ctx.lineTo(tx, tBase - 13 * 19.5 - 30);
  stroke(ctx, 3, '#c9a24a');
  // 汴京城墙与城门楼（右）
  const wy = h * 0.6;
  ctx.beginPath();
  ctx.rect(w * 0.52, wy - 34, w * 0.5, 40);
  ctx.fillStyle = '#d8c49c';
  ctx.fill();
  stroke(ctx, 2.6);
  for (let x = w * 0.52; x < w; x += 22) {
    ctx.beginPath();
    ctx.rect(x, wy - 44, 12, 10);
    ctx.fillStyle = '#d8c49c';
    ctx.fill();
    stroke(ctx, 1.6);
  }
  for (let x = w * 0.54; x < w; x += 34) {
    ctx.beginPath();
    ctx.moveTo(x, wy - 30);
    ctx.lineTo(x, wy + 4);
    stroke(ctx, 1, INK, 0.25);
  }
  // 城门洞 + 门楼（两层重檐）
  const gx = w * 0.76;
  ctx.beginPath();
  ctx.moveTo(gx - 26, wy + 6);
  ctx.lineTo(gx - 26, wy - 12);
  ctx.arc(gx, wy - 12, 26, Math.PI, 0);
  ctx.lineTo(gx + 26, wy + 6);
  ctx.closePath();
  ctx.fillStyle = '#3a4370';
  ctx.fill();
  stroke(ctx, 2.4);
  ctx.beginPath();
  ctx.rect(gx - 70, wy - 92, 140, 46);
  ctx.fillStyle = '#f3e6c4';
  ctx.fill();
  stroke(ctx, 2.4);
  for (let k = 0; k < 6; k++) {
    ctx.beginPath();
    ctx.rect(gx - 64 + k * 24, wy - 88, 6, 42);
    ctx.fillStyle = '#c43f26';
    ctx.fill();
  }
  roof(ctx, gx, wy - 90, 82, 26, '#4a5a8c');
  ctx.beginPath();
  ctx.rect(gx - 46, wy - 140, 92, 30);
  ctx.fillStyle = '#f3e6c4';
  ctx.fill();
  stroke(ctx, 2.2);
  roof(ctx, gx, wy - 138, 56, 22, '#4a5a8c');
  // 城里的屋脊（墙后露出的一排排灰瓦）
  for (let i = 0; i < 9; i++) {
    const x = w * 0.55 + i * w * 0.05 + (r() - 0.5) * 10;
    if (Math.abs(x - gx) < 90) continue;
    roof(ctx, x, wy - 40, 22 + r() * 10, 10 + r() * 5, '#6b7fa6');
  }
  // 两岸的青绿小坡与垂柳
  const bank = (cx, cy, rx, ry, col) => {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, Math.PI, 0);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
    stroke(ctx, 2.8);
  };
  bank(w * 0.22, h * 0.72, w * 0.32, h * 0.1, '#9fdcbc');
  bank(w * 0.8, h * 0.71, w * 0.3, h * 0.09, '#7fcfb0');
  const willow = (x, y, s) => {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x - 6 * s, y - 40 * s, x + 4 * s, y - 80 * s);
    stroke(ctx, 6 * s, '#5a4632');
    for (let k = 0; k < 16; k++) {
      const a = -Math.PI / 2 + (k / 15 - 0.5) * 2.4;
      const sx = x + 4 * s + Math.cos(a) * 26 * s;
      const sy = y - 80 * s + Math.sin(a) * 18 * s;
      ctx.beginPath();
      ctx.moveTo(x + 4 * s, y - 78 * s);
      ctx.quadraticCurveTo(sx, sy - 10 * s, sx + Math.cos(a) * 10 * s, sy + 60 * s * (0.6 + r() * 0.5));
      stroke(ctx, 2.2 * s, '#5f9e58', 0.9);
    }
  };
  willow(w * 0.05, h * 0.69, 1.25);
  willow(w * 0.31, h * 0.68, 1.0);
  willow(w * 0.68, h * 0.68, 1.05);
  willow(w * 0.95, h * 0.69, 1.3);
  // 远河上的漕船（帆）
  ctx.fillStyle = '#4fb7b4';
  ctx.fillRect(0, h * 0.72, w, h * 0.28);
  for (const [x, y, s] of [[w * 0.42, h * 0.75, 1], [w * 0.57, h * 0.77, 0.8]]) {
    ctx.beginPath();
    ctx.moveTo(x - 40 * s, y);
    ctx.quadraticCurveTo(x, y + 16 * s, x + 44 * s, y);
    ctx.closePath();
    ctx.fillStyle = '#b8794a';
    ctx.fill();
    stroke(ctx, 2.2);
    ctx.beginPath();
    ctx.moveTo(x, y - 2);
    ctx.lineTo(x, y - 70 * s);
    stroke(ctx, 2.4);
    ctx.beginPath();
    ctx.moveTo(x + 2, y - 66 * s);
    ctx.quadraticCurveTo(x + 34 * s, y - 40 * s, x + 2, y - 12 * s);
    ctx.closePath();
    ctx.fillStyle = '#f3e6c4';
    ctx.fill();
    stroke(ctx, 2);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 26; i++) {
    const x = r() * w;
    const y = h * 0.74 + r() * h * 0.24;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 18, y - 6, x + 36, y);
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  // 细雪
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = 0; i < 110; i++) {
    ctx.beginPath();
    ctx.arc(r() * w, r() * h * 0.7, 1.5 + r() * 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  grain(ctx, w, h, 0.06, 23);
}

// ---------------------------------------------------------------------------
// 机巧坊：水运仪象台界画 · 星图
// ---------------------------------------------------------------------------
export function paintJiguanMural(ctx, w, h) {
  const r = rng(29);
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#f8e9c2');
  bg.addColorStop(0.7, '#f1ecd2');
  bg.addColorStop(1, '#d8efe0');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  // 界尺打的格（界画先打格再画）
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.strokeStyle = '#b88a3a';
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y < h; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.restore();
  // 画心布局对着前面的立体机关：浑仪在 (0.5w, 0.18h)，枢轮在 (0.31w, 0.54h) 一带
  const cx = w * 0.5;
  const wy = h * 0.18;
  const WR = w * 0.155;
  const left = w * 0.16;
  const right = w * 0.84;
  const floorY = h * 0.94;
  // —— 大屋顶（整座台的歇山顶）——
  roof(ctx, cx, h * 0.035 + 40, w * 0.36, 36, '#3f5f86');
  // —— 顶层：观天的敞台，正中一轮"天窗"（窗里是星图——前面那架浑仪就在这儿观天）——
  ctx.beginPath();
  ctx.rect(left + 30, h * 0.035 + 40, right - left - 60, h * 0.31);
  ctx.fillStyle = 'rgba(255,250,236,0.55)';
  ctx.fill();
  stroke(ctx, 3);
  for (const fx of [0.02, 0.2, 0.8, 0.98]) {
    const x = left + 30 + fx * (right - left - 60);
    ctx.beginPath();
    ctx.rect(x - 7, h * 0.035 + 40, 14, h * 0.31);
    ctx.fillStyle = '#c43f26';
    ctx.fill();
    stroke(ctx, 1.6);
  }
  // 斗拱一排
  for (let x = left + 50; x < right - 40; x += 46) {
    ctx.beginPath();
    ctx.rect(x - 12, h * 0.035 + 42, 24, 12);
    ctx.fillStyle = '#3f9a72';
    ctx.fill();
    stroke(ctx, 1.4);
    ctx.beginPath();
    ctx.rect(x - 6, h * 0.035 + 54, 12, 10);
    ctx.fillStyle = '#d8a03a';
    ctx.fill();
    stroke(ctx, 1.2);
  }
  // 天窗 · 星图（内规、赤道、外规、二十八宿、黄道、星点）
  ctx.beginPath();
  ctx.arc(cx, wy, WR * 1.06, 0, Math.PI * 2);
  ctx.fillStyle = '#22336a';
  ctx.fill();
  stroke(ctx, 4);
  for (const k of [0.34, 0.66, 0.98]) {
    ctx.beginPath();
    ctx.arc(cx, wy, WR * k, 0, Math.PI * 2);
    stroke(ctx, k === 0.66 ? 2.6 : 1.6, '#e8c46a', 0.9);
  }
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * WR * 0.34, wy + Math.sin(a) * WR * 0.34);
    ctx.lineTo(cx + Math.cos(a) * WR * 0.98, wy + Math.sin(a) * WR * 0.98);
    stroke(ctx, 1, '#e8c46a', 0.4);
  }
  ctx.beginPath();
  ctx.arc(cx + WR * 0.1, wy - WR * 0.05, WR * 0.68, 0, Math.PI * 2);
  stroke(ctx, 1.6, '#e8583a', 0.8);
  for (let i = 0; i < 120; i++) {
    const a = r() * Math.PI * 2;
    const rr = Math.sqrt(r()) * WR * 0.97;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * rr, wy + Math.sin(a) * rr, 1.1 + r() * 2.1, 0, Math.PI * 2);
    ctx.fillStyle = '#fff6d8';
    ctx.fill();
  }
  // 北斗（七颗连起来）
  const dip = [[-0.5, -0.3], [-0.36, -0.36], [-0.22, -0.3], [-0.12, -0.18], [0.0, -0.22], [0.06, -0.08], [-0.08, -0.04]];
  ctx.beginPath();
  dip.forEach(([dx, dy], i) => {
    const x = cx + dx * WR;
    const y = wy + dy * WR;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  stroke(ctx, 1.4, '#ffe9a0', 0.8);
  for (const [dx, dy] of dip) glow(ctx, cx + dx * WR, wy + dy * WR, 9, 'rgba(255,240,190,0.9)');
  // 露台栏杆
  const balY = h * 0.035 + 40 + h * 0.31;
  ctx.beginPath();
  ctx.rect(left + 10, balY, right - left - 20, 16);
  ctx.fillStyle = '#c43f26';
  ctx.fill();
  stroke(ctx, 2.4);
  for (let x = left + 22; x < right - 20; x += 18) {
    ctx.beginPath();
    ctx.moveTo(x, balY);
    ctx.lineTo(x, balY - 22);
    stroke(ctx, 2, INK, 0.75);
  }
  ctx.beginPath();
  ctx.moveTo(left + 10, balY - 22);
  ctx.lineTo(right - 10, balY - 22);
  stroke(ctx, 3);
  // —— 中层：浑象间（右边一只天球，左边棂窗）——
  const m0 = balY + 16;
  const m1 = h * 0.6;
  ctx.beginPath();
  ctx.rect(left, m0, right - left, m1 - m0);
  ctx.fillStyle = 'rgba(255,250,236,0.6)';
  ctx.fill();
  stroke(ctx, 3);
  roof(ctx, cx, m0 + 4, (right - left) * 0.56, 20, '#4a6f8c');
  const gx = w * 0.68;
  const gy = (m0 + m1) / 2 + 10;
  const GR = (m1 - m0) * 0.32;
  ctx.beginPath();
  ctx.arc(gx, gy, GR, 0, Math.PI * 2);
  ctx.fillStyle = '#e8d49a';
  ctx.fill();
  stroke(ctx, 2.4);
  for (const k of [0.25, 0.6, 1]) {
    ctx.beginPath();
    ctx.ellipse(gx, gy, GR, GR * k, 0, 0, Math.PI * 2);
    stroke(ctx, 1.2, INK, 0.55);
  }
  for (const k of [0.4, 0.8]) {
    ctx.beginPath();
    ctx.ellipse(gx, gy, GR * k, GR, 0, 0, Math.PI * 2);
    stroke(ctx, 1.2, INK, 0.45);
  }
  ctx.beginPath();
  ctx.rect(gx - GR * 1.1, gy + GR * 0.95, GR * 2.2, 14);
  ctx.fillStyle = '#8a5a2a';
  ctx.fill();
  stroke(ctx, 1.8);
  for (let k = 0; k < 3; k++) {
    const x = left + 40 + k * 64;
    if (x > w * 0.42) break;
    ctx.beginPath();
    ctx.rect(x, m0 + 30, 50, m1 - m0 - 54);
    ctx.fillStyle = '#f6efd8';
    ctx.fill();
    stroke(ctx, 1.6);
    for (let j = 1; j < 5; j++) {
      ctx.beginPath();
      ctx.moveTo(x, m0 + 30 + j * (m1 - m0 - 54) / 5);
      ctx.lineTo(x + 50, m0 + 30 + j * (m1 - m0 - 54) / 5);
      stroke(ctx, 1, INK, 0.45);
    }
  }
  // —— 下层：枢轮间（梁、柱、两只水柜；天梯链条从这儿一路通到顶上）——
  ctx.beginPath();
  ctx.rect(left, m1, right - left, floorY - m1);
  ctx.fillStyle = 'rgba(255,250,236,0.45)';
  ctx.fill();
  stroke(ctx, 3);
  for (const fx of [0, 0.5, 1]) {
    const x = left + fx * (right - left);
    ctx.beginPath();
    ctx.rect(x - 8, m1, 16, floorY - m1);
    ctx.fillStyle = '#c43f26';
    ctx.fill();
    stroke(ctx, 1.6);
  }
  ctx.beginPath();
  ctx.moveTo(left, m1 + 40);
  ctx.lineTo(right, m1 + 40);
  stroke(ctx, 5, '#8a5a2a');
  for (const [x, y, ww, hh, lab] of [[w * 0.66, h * 0.7, 96, 70, '天池'], [w * 0.66, h * 0.84, 120, 54, '平水']]) {
    ctx.beginPath();
    ctx.rect(x - ww / 2, y - hh / 2, ww, hh);
    ctx.fillStyle = '#7fc6d8';
    ctx.fill();
    stroke(ctx, 2.4);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillRect(x - ww / 2 + 6, y - hh / 2 + 6, ww - 12, 6);
    ctx.font = 'bold 22px "KaiTi","STKaiti","SimSun",serif';
    ctx.fillStyle = '#22305e';
    ctx.textAlign = 'center';
    ctx.fillText(lab, x, y + 8);
  }
  // 漏水细流
  ctx.beginPath();
  ctx.moveTo(w * 0.66, h * 0.7 + 35);
  ctx.lineTo(w * 0.66, h * 0.84 - 27);
  stroke(ctx, 3, '#5aa8d0');
  ctx.save();
  ctx.setLineDash([5, 6]);
  ctx.beginPath();
  ctx.moveTo(w * 0.44, floorY - 40);
  ctx.lineTo(w * 0.44, h * 0.035 + 46);
  stroke(ctx, 3.4, '#8a5a2a', 0.85);
  ctx.restore();
  // —— 前面的五层木阁（报时：每层一个木人，摇铃、击钟、打鼓）——
  const px = w * 0.9;
  for (let k = 0; k < 5; k++) {
    const y = floorY - 8 - k * h * 0.095;
    const ww = 92 - k * 6;
    const hh = h * 0.075;
    ctx.beginPath();
    ctx.rect(px - ww / 2, y - hh, ww, hh);
    ctx.fillStyle = '#f6e6be';
    ctx.fill();
    stroke(ctx, 2);
    roof(ctx, px, y - hh + 2, ww * 0.6, 11, '#4a6f8c');
    ctx.beginPath();
    ctx.arc(px, y - hh * 0.62, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#f2c9a0';
    ctx.fill();
    stroke(ctx, 1.4);
    ctx.beginPath();
    ctx.rect(px - 8, y - hh * 0.62 + 7, 16, 16);
    ctx.fillStyle = ['#c43f26', '#2f7ab8', '#3f9a72', '#d8a03a', '#7a4a9a'][k];
    ctx.fill();
    stroke(ctx, 1.2);
  }
  // 台基
  ctx.beginPath();
  ctx.rect(left - 30, floorY, right - left + 60, h - floorY);
  ctx.fillStyle = '#c9b48a';
  ctx.fill();
  stroke(ctx, 3);
  // 题签（朱框竖写）
  ctx.font = 'bold 30px "KaiTi","STKaiti","Songti SC","SimSun",serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tag = (txt, x, y) => {
    const n = txt.length;
    ctx.beginPath();
    ctx.rect(x - 21, y - 23, 42, n * 34 + 12);
    ctx.fillStyle = 'rgba(255,248,230,0.94)';
    ctx.fill();
    stroke(ctx, 2.2, '#b8322a');
    ctx.fillStyle = '#22305e';
    for (let i = 0; i < n; i++) ctx.fillText(txt[i], x, y + i * 34);
  };
  tag('渾儀', cx - WR - 46, wy - WR * 0.6);
  tag('渾象', gx + GR + 40, gy - GR * 0.7);
  tag('樞輪', left + 34, m1 + 70);
  tag('報時', px - 66, floorY - h * 0.42);
  // 左下角：齿轮图样（淡）
  const gear = (gx2, gy2, gr, teeth) => {
    ctx.beginPath();
    for (let k = 0; k < teeth * 2; k++) {
      const a = (k / (teeth * 2)) * Math.PI * 2;
      const rr = k % 2 ? gr : gr * 1.13;
      ctx.lineTo(gx2 + Math.cos(a) * rr, gy2 + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(63,127,214,0.2)';
    ctx.fill();
    stroke(ctx, 2, INK, 0.55);
    ctx.beginPath();
    ctx.arc(gx2, gy2, gr * 0.3, 0, Math.PI * 2);
    stroke(ctx, 2, INK, 0.55);
  };
  gear(w * 0.07, h * 0.3, 52, 12);
  gear(w * 0.06, h * 0.5, 34, 9);
  gear(w * 0.95, h * 0.12, 44, 11);
  grain(ctx, w, h, 0.06, 31);
}

// ---------------------------------------------------------------------------
// 鱼龙夜：鳌山灯 · 彩楼欢门 · 人影提灯 · 天灯烟火
// ---------------------------------------------------------------------------
export function paintDengshiMural(ctx, w, h) {
  const r = rng(43);
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#141f4e');
  sky.addColorStop(0.5, '#2c3c7c');
  sky.addColorStop(0.85, '#6a4c86');
  sky.addColorStop(1, '#a0607a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  // 星
  for (let i = 0; i < 160; i++) {
    ctx.beginPath();
    ctx.arc(r() * w, r() * h * 0.55, 0.8 + r() * 1.8, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,246,214,${0.4 + r() * 0.5})`;
    ctx.fill();
  }
  // 月（元宵的满月）
  glow(ctx, w * 0.82, h * 0.15, 150, 'rgba(255,236,180,0.45)');
  ctx.beginPath();
  ctx.arc(w * 0.82, h * 0.15, 52, 0, Math.PI * 2);
  ctx.fillStyle = '#fff1c4';
  ctx.fill();
  stroke(ctx, 3);
  // 烟火：点点散开的一团团（中间一点白、外圈彩点、拖尾）
  for (const [fx, fy, col, n] of [[w * 0.22, h * 0.16, '#f7d35a', 28], [w * 0.5, h * 0.09, '#f4a3b6', 32], [w * 0.38, h * 0.3, '#8fd8b4', 24], [w * 0.66, h * 0.26, '#ffb36b', 26]]) {
    glow(ctx, fx, fy, 70, 'rgba(255,220,160,0.35)');
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      for (let j = 1; j <= 4; j++) {
        const rr = 14 + j * 12;
        ctx.beginPath();
        ctx.arc(fx + Math.cos(a) * rr, fy + Math.sin(a) * rr + j * j * 0.8, 2.6 - j * 0.4, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.globalAlpha = 1 - j * 0.18;
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
  // 鳌山：一座灯扎的山，层层是灯，双龙盘着往上走
  const mx = w * 0.5;
  const mb = h * 0.72;
  const mt = h * 0.3;
  ctx.beginPath();
  ctx.moveTo(mx - w * 0.3, mb);
  ctx.quadraticCurveTo(mx - w * 0.16, mt + h * 0.08, mx - w * 0.05, mt);
  ctx.quadraticCurveTo(mx, mt - h * 0.03, mx + w * 0.05, mt);
  ctx.quadraticCurveTo(mx + w * 0.16, mt + h * 0.08, mx + w * 0.3, mb);
  ctx.closePath();
  ctx.fillStyle = '#3d2f5e';
  ctx.fill();
  stroke(ctx, 3);
  ctx.save();
  ctx.clip();
  for (let row = 0; row < 11; row++) {
    const y = mt + 20 + row * ((mb - mt) / 11);
    const half = (w * 0.05 + (w * 0.25 * row) / 10);
    for (let x = mx - half; x <= mx + half; x += 30) {
      const col = ['#ff7a3a', '#ffd25a', '#ff5a6a', '#ffe9a0'][(row + ((x / 30) | 0)) % 4];
      glow(ctx, x, y, 22, 'rgba(255,190,100,0.45)');
      ctx.beginPath();
      ctx.arc(x + (r() - 0.5) * 6, y + (r() - 0.5) * 6, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
    }
  }
  ctx.restore();
  // 双龙（金、青）沿着灯山蜿蜒上行
  for (const [s, col] of [[-1, '#ffcf5a'], [1, '#6fd0c0']]) {
    ctx.beginPath();
    for (let k = 0; k <= 40; k++) {
      const t = k / 40;
      const y = mb - t * (mb - mt) * 0.95;
      const half = w * 0.05 + w * 0.25 * (1 - t);
      const x = mx + s * Math.cos(t * Math.PI * 3.2) * half * 0.85;
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    stroke(ctx, 12, INK);
    stroke(ctx, 8, col);
    // 龙鳞点
    ctx.save();
    ctx.setLineDash([2, 10]);
    stroke(ctx, 4, '#fff3c8', 0.8);
    ctx.restore();
  }
  // 彩楼欢门两边的店：檐下挂灯、门头扎彩
  const shop = (x0, ww, top, bot, col, flip) => {
    ctx.beginPath();
    ctx.rect(x0, top, ww, bot - top);
    ctx.fillStyle = col;
    ctx.fill();
    stroke(ctx, 2.6);
    // 窗里的灯光
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.rect(x0 + 14 + k * (ww - 28) / 3, top + 30, (ww - 28) / 3 - 10, 34);
      ctx.fillStyle = '#ffd27a';
      ctx.fill();
      stroke(ctx, 1.6);
      glow(ctx, x0 + 14 + k * (ww - 28) / 3 + 16, top + 46, 40, 'rgba(255,200,110,0.4)');
    }
    roof(ctx, x0 + ww / 2, top + 2, ww * 0.5, 22, '#c43f26');
    // 欢门：彩条扎的门框（红绿交错的竖条 + 顶上一排三角彩旗）
    const gx0 = x0 + ww * 0.18;
    const gx1 = x0 + ww * 0.82;
    for (const gx of [gx0, gx1]) {
      ctx.beginPath();
      ctx.rect(gx - 5, top - 64, 10, bot - top + 64);
      ctx.fillStyle = '#e8462e';
      ctx.fill();
      stroke(ctx, 1.6);
      for (let y = top - 60; y < bot; y += 18) {
        ctx.fillStyle = '#3f9a72';
        ctx.fillRect(gx - 5, y, 10, 7);
      }
    }
    ctx.beginPath();
    ctx.moveTo(gx0 - 10, top - 64);
    ctx.quadraticCurveTo((gx0 + gx1) / 2, top - 92, gx1 + 10, top - 64);
    stroke(ctx, 6, '#ffcf5a');
    for (let k = 0; k < 7; k++) {
      const x = gx0 + (k + 0.5) * (gx1 - gx0) / 7;
      ctx.beginPath();
      ctx.moveTo(x - 8, top - 70);
      ctx.lineTo(x + 8, top - 70);
      ctx.lineTo(x, top - 52);
      ctx.closePath();
      ctx.fillStyle = ['#e8462e', '#3f9a72', '#2f7ab8', '#ffcf5a'][k % 4];
      ctx.fill();
    }
    // 檐下一串灯
    for (let k = 0; k < 4; k++) lantern(ctx, x0 + 18 + k * (ww - 36) / 3, top + 12, 10, k % 2 ? '#e8462e' : '#f28a2e');
    // 酒旗
    const fx = flip ? x0 + ww - 6 : x0 + 6;
    ctx.beginPath();
    ctx.moveTo(fx, top - 20);
    ctx.lineTo(fx, top - 130);
    stroke(ctx, 3);
    ctx.beginPath();
    ctx.rect(flip ? fx - 34 : fx, top - 128, 34, 64);
    ctx.fillStyle = '#f3e6c4';
    ctx.fill();
    stroke(ctx, 2);
    ctx.font = 'bold 22px "KaiTi","STKaiti","SimSun",serif';
    ctx.fillStyle = '#b8322a';
    ctx.textAlign = 'center';
    ctx.fillText('酒', flip ? fx - 17 : fx + 17, top - 100);
  };
  shop(-20, w * 0.26, h * 0.6, h * 0.86, '#2f3a6e', false);
  shop(w * 0.76, w * 0.26, h * 0.62, h * 0.86, '#323c72', true);
  // 街上的人影：一个个提着灯走（剪影 + 一点灯光）
  for (let i = 0; i < 26; i++) {
    const x = r() * w;
    const y = h * (0.82 + r() * 0.1);
    const s = 0.7 + r() * 0.6;
    ctx.beginPath();
    ctx.arc(x, y - 30 * s, 7 * s, 0, Math.PI * 2);
    ctx.moveTo(x - 9 * s, y);
    ctx.quadraticCurveTo(x - 10 * s, y - 22 * s, x, y - 24 * s);
    ctx.quadraticCurveTo(x + 10 * s, y - 22 * s, x + 9 * s, y);
    ctx.closePath();
    ctx.fillStyle = '#1a2148';
    ctx.fill();
    if (r() < 0.6) lantern(ctx, x + 12 * s, y - 14 * s, 4.5 * s, r() < 0.5 ? '#ff7a3a' : '#ffd25a');
  }
  // 天灯
  for (let i = 0; i < 18; i++) {
    const x = r() * w;
    const y = h * 0.08 + r() * h * 0.45;
    const s = 6 + r() * 6;
    glow(ctx, x, y, s * 4, 'rgba(255,170,80,0.5)');
    ctx.beginPath();
    ctx.moveTo(x - s * 0.8, y + s);
    ctx.lineTo(x - s, y - s);
    ctx.quadraticCurveTo(x, y - s * 1.6, x + s, y - s);
    ctx.lineTo(x + s * 0.8, y + s);
    ctx.closePath();
    ctx.fillStyle = i % 2 ? '#f28a2e' : '#ffb347';
    ctx.fill();
    stroke(ctx, 1.4);
  }
  // 地面：街
  const ground = ctx.createLinearGradient(0, h * 0.86, 0, h);
  ground.addColorStop(0, '#5a4a7a');
  ground.addColorStop(1, '#3a3060');
  ctx.fillStyle = ground;
  ctx.fillRect(0, h * 0.86, w, h * 0.14);
  // 雪
  for (let i = 0; i < 90; i++) {
    ctx.beginPath();
    ctx.arc(r() * w, r() * h * 0.8, 1.2 + r() * 2.2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fill();
  }
  grain(ctx, w, h, 0.05, 47);
}
