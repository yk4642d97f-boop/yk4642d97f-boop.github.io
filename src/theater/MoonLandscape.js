import * as THREE from 'three';

/**
 * 月洞画里的"画外之景"：一幅雪景青绿山水
 *
 * 汴河那一扇（"画里的楼"）收在台下很远处，月洞里那幅圆画是一扇传送门，照的就是它。
 * 原来楼的四周什么都没有（一片空的淡蓝）——画里除了那座楼，别的也得是画。
 * 这里在收纳处围着那扇楼铺一整幅雪景：远山（淡青、雪顶、雾）→ 中山（石青石绿、斧劈皴、积雪）→ 一道白雾 →
 * 近岸（寒林、雪松、红梅、一座小亭）→ 冰封的河、雪岸 → 前景一枝探进画里的红梅；天上一轮淡月、一行雁，雪一直在落。
 * 构图照宋人雪景（范宽《雪景寒林图》的寒林、王希孟《千里江山图》的青绿设色），用的是"三远"：
 * 远山平远、中山高远、近岸深远，层与层之间用雾隔开（"留白当雾"）。
 *
 * 楼被拎出去以后，它站过的地方留下一块楼形的"白"：纸色、淡墨描边、一圈泥金——像从画里剪走了一块（计白当黑）。
 * 只有传送门的虚拟相机看得见这些（它们在台下 150 个单位处，主镜头从不往那儿看）。
 */

const PAPER = '#f3ead6';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function tex(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}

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

/** 1D 值噪声（平滑），给山脊线添起伏 */
function noise1(seed) {
  const r = rng(seed);
  const N = 256;
  const v = Array.from({ length: N }, () => r());
  return (x) => {
    const i = Math.floor(x);
    const f = x - i;
    const a = v[((i % N) + N) % N];
    const b = v[(((i + 1) % N) + N) % N];
    const u = f * f * (3 - 2 * f);
    return a + (b - a) * u;
  };
}

/** 绢的纹理：极淡的经纬与纤维（叠在每一层上，统一"纸感"） */
function silk(g, w, h, alpha = 0.05, seed = 1) {
  const r = rng(seed);
  g.save();
  g.globalAlpha = alpha;
  g.strokeStyle = '#7a6a50';
  g.lineWidth = 1;
  for (let i = 0; i < w * h * 0.0006; i++) {
    const x = r() * w;
    const y = r() * h;
    const L = 6 + r() * 26;
    const a = (r() - 0.5) * 0.5;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + L * 0.5, y + (r() - 0.5) * 3, x + Math.cos(a) * L, y + Math.sin(a) * L);
    g.stroke();
  }
  g.restore();
}

/**
 * 一列山：山脊线 = 若干座峰（圆钝的"馒头峰"与尖峭的"斧劈峰"混合）+ 噪声；
 * 填色自上而下：雪顶 → 石青 / 石绿 → 赭石山脚 → 化进雾里；描一道带飞白的墨线；坡上斧劈皴；脊上点雪松。
 */
function paintRange(o) {
  const { w, h, seed } = o;
  const c = canvas(w, h);
  const g = c.getContext('2d');
  const r = rng(seed);
  const n = noise1(seed + 7);
  const n2 = noise1(seed + 19);
  const ridge = new Float32Array(w);
  const peakH = new Float32Array(w);
  for (let x = 0; x < w; x++) {
    const u = x / w;
    let y = 0;
    for (const p of o.peaks) {
      const d = Math.abs(u - p[0]) / p[2];
      if (d >= 1) continue;
      // k < 1：圆浑厚重（宋人"主峰居中"的大山）；k > 1：尖峭
      const k = p[3] ?? 0.8;
      y = Math.max(y, p[1] * Math.pow(1 - d * d, k));
    }
    y += (n(u * o.rough) - 0.5) * o.jag + (n2(u * o.rough * 3.7) - 0.5) * o.jag * 0.35;
    y = Math.max(o.minH, y);
    peakH[x] = y;
    ridge[x] = h - y * h;
  }
  // 向背：平滑过的坡向（< 0 朝左上受光，> 0 背光）
  const face = new Float32Array(w);
  const RW = Math.max(6, Math.round(w / 140));
  for (let x = 0; x < w; x++) {
    const a = ridge[Math.max(0, x - RW)];
    const b = ridge[Math.min(w - 1, x + RW)];
    face[x] = Math.max(-1, Math.min(1, (b - a) / (RW * 1.4)));
  }
  // 竖向渐变"笔条"（一次画好，逐列缩放贴上去：又快、又没有一条条的硬边）
  const strip = (stops) => {
    const s = canvas(1, 128);
    const sg = s.getContext('2d');
    const gr = sg.createLinearGradient(0, 0, 0, 128);
    for (const [k, col] of stops) gr.addColorStop(k, col);
    sg.fillStyle = gr;
    sg.fillRect(0, 0, 1, 128);
    return s;
  };
  const litStrip = strip([[0, 'rgba(255,252,240,0.9)'], [1, 'rgba(255,252,240,0)']]);
  const shStrip = strip([[0, o.shadow], [1, 'rgba(0,0,0,0)']]);
  const snowStrip = strip([[0, 'rgba(253,253,251,1)'], [0.6, 'rgba(244,248,250,0.9)'], [1, 'rgba(240,246,250,0)']]);
  g.save();
  g.beginPath();
  g.moveTo(0, h);
  for (let x = 0; x < w; x++) g.lineTo(x, ridge[x]);
  g.lineTo(w, h);
  g.closePath();
  g.clip();
  let top = h;
  for (let x = 0; x < w; x++) top = Math.min(top, ridge[x]);
  const grd = g.createLinearGradient(0, top, 0, h);
  for (const [k, col] of o.fill) grd.addColorStop(k, col);
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);
  // 阴阳向背：受光坡提亮、背光坡压暗（从脊线往下渐隐）
  for (let x = 0; x < w; x++) {
    const f = face[x];
    const depth = (h - ridge[x]) * 0.75;
    g.globalAlpha = Math.min(1, Math.abs(f)) * o.shade * (f < 0 ? 0.32 : 0.55);
    g.drawImage(f < 0 ? litStrip : shStrip, x, ridge[x], 1.6, depth);
  }
  g.globalAlpha = 1;
  // 内里的褶皱：几道顺着主脊、往下错开的淡墨脊线（山不是一张平剪纸）
  for (let k = 1; k <= o.folds; k++) {
    const off = h * (0.08 + 0.13 * k);
    const nn = noise1(seed + 40 + k);
    g.strokeStyle = o.ink;
    g.lineWidth = o.lineW * 0.55;
    g.beginPath();
    let pen = false;
    for (let x = 0; x < w; x += 3) {
      const y = ridge[x] + off * (0.6 + 0.8 * nn(x / 90));
      const show = peakH[x] > o.minH * 1.6 && nn(x / 40 + 3) > 0.42;
      if (show && !pen) {
        g.moveTo(x, y);
        pen = true;
      } else if (show) g.lineTo(x, y);
      else pen = false;
    }
    g.globalAlpha = o.lineAlpha * 0.35;
    g.stroke();
  }
  g.globalAlpha = 1;
  // 雨点皴（范宽）：背光一侧密密的墨点与短竖，雪线以下
  for (let i = 0; i < o.cun; i++) {
    const x = r() * w;
    const xi = x | 0;
    const f = face[xi];
    if (r() > 0.35 + Math.max(0, f) * 0.65) continue;
    const span = h - ridge[xi];
    const y0 = ridge[xi] + span * (o.snow * 0.5 + Math.pow(r(), 1.3) * 0.55);
    const L = 2 + r() * o.cunLen;
    g.strokeStyle = r() < 0.75 ? o.ink : o.cunCol;
    g.globalAlpha = 0.12 + r() * 0.3;
    g.lineWidth = 0.8 + r() * 1.8;
    g.beginPath();
    g.moveTo(x, y0);
    g.lineTo(x + (r() - 0.5) * 2, y0 + L);
    g.stroke();
  }
  g.globalAlpha = 1;
  // 积雪：脊线一带与受光的缓坡是白的；背光的陡坡只挂一点
  if (o.snow > 0) {
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const span = h - ridge[x];
      const f = face[x];
      const lit = f < 0 ? 1 : 1 - f * 0.75;
      const d = o.snow * span * (0.3 + 0.7 * n(u * o.rough * 2.3 + 11)) * lit;
      if (d < 1) continue;
      g.globalAlpha = 0.96;
      g.drawImage(snowStrip, x, ridge[x] - 0.5, 1.6, d);
    }
    // 雪沟：从脊上往下拖的干笔白（冲沟里的积雪）
    g.strokeStyle = 'rgba(252,252,250,0.85)';
    g.lineCap = 'round';
    for (let i = 0; i < o.cun * 0.08; i++) {
      const x = r() * w;
      const xi = x | 0;
      const span = h - ridge[xi];
      const L = span * (0.2 + r() * 0.45);
      g.globalAlpha = 0.35 + r() * 0.45;
      g.lineWidth = 1 + r() * 2.4;
      g.beginPath();
      g.moveTo(x, ridge[xi] + 2);
      g.quadraticCurveTo(x + (r() - 0.5) * 8, ridge[xi] + L * 0.5, x + (r() - 0.5) * 14, ridge[xi] + L);
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  // 山脚化进雾里（留白当雾）
  const mg = g.createLinearGradient(0, h * o.mistFrom, 0, h);
  mg.addColorStop(0, 'rgba(240,238,230,0)');
  mg.addColorStop(1, `rgba(240,238,230,${o.mistAlpha})`);
  g.fillStyle = mg;
  g.fillRect(0, h * o.mistFrom, w, h * (1 - o.mistFrom));
  g.restore();
  // 墨线：沿山脊一道，提按起伏、带飞白
  g.save();
  g.strokeStyle = o.ink;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  let x0 = 0;
  while (x0 < w - 2) {
    const seg = 24 + r() * 80;
    const x1 = Math.min(w - 1, x0 + seg);
    g.globalAlpha = o.lineAlpha * (0.6 + r() * 0.4);
    g.lineWidth = o.lineW * (0.65 + r() * 0.75);
    g.beginPath();
    g.moveTo(x0, ridge[x0 | 0] + 0.6);
    for (let x = x0; x <= x1; x += 2) g.lineTo(x, ridge[x | 0] + 0.6 + (r() - 0.5) * 0.5);
    g.stroke();
    x0 = x1 + (r() < 0.2 ? 3 + r() * 8 : 0);
  }
  g.restore();
  // 脊上雪松：一簇簇墨青点，顶上一点白
  if (o.pines > 0) {
    for (let i = 0; i < o.pines; i++) {
      const x = r() * w;
      const xi = x | 0;
      if (peakH[xi] < o.minH * 1.5) continue;
      const y = ridge[xi] + 2 + r() * (h - ridge[xi]) * 0.25;
      const s = o.pineSize * (0.6 + r() * 0.7);
      g.fillStyle = o.pineCol;
      g.globalAlpha = 0.6 + r() * 0.35;
      for (let k = 0; k < 4; k++) {
        g.beginPath();
        g.ellipse(x + (r() - 0.5) * s * 0.5, y - k * s * 0.5, s * (0.6 - k * 0.12), s * 0.3, 0, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#fbfcfd';
      g.globalAlpha = 0.9;
      for (let k = 0; k < 3; k++) {
        g.beginPath();
        g.ellipse(x + (r() - 0.5) * s * 0.3, y - k * s * 0.5 - s * 0.18, s * (0.42 - k * 0.1), s * 0.14, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.globalAlpha = 1;
  }
  silk(g, w, h, 0.035, seed + 3);
  return c;
}

/** 月：素白、淡淡的桂影、一圈泥金细边与月晕（单独一张，清楚） */
function paintMoon() {
  const s = 256;
  const c = canvas(s, s);
  const g = c.getContext('2d');
  const m = s / 2;
  const halo = g.createRadialGradient(m, m, s * 0.18, m, m, s * 0.5);
  halo.addColorStop(0, 'rgba(255,246,214,0.55)');
  halo.addColorStop(0.5, 'rgba(250,238,206,0.18)');
  halo.addColorStop(1, 'rgba(250,238,206,0)');
  g.fillStyle = halo;
  g.fillRect(0, 0, s, s);
  const body = g.createRadialGradient(m - 10, m - 12, 4, m, m, s * 0.22);
  body.addColorStop(0, '#fffdf4');
  body.addColorStop(1, '#f6ecd2');
  g.fillStyle = body;
  g.beginPath();
  g.arc(m, m, s * 0.22, 0, Math.PI * 2);
  g.fill();
  const r = rng(61);
  for (let i = 0; i < 7; i++) {
    g.fillStyle = `rgba(200,182,140,${0.12 + r() * 0.12})`;
    g.beginPath();
    g.ellipse(m + (r() - 0.5) * s * 0.26, m + (r() - 0.5) * s * 0.26, 6 + r() * 12, 4 + r() * 8, r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = 'rgba(190,150,80,0.75)';
  g.lineWidth = 2;
  g.beginPath();
  g.arc(m, m, s * 0.22, 0, Math.PI * 2);
  g.stroke();
  return c;
}

/** 天：上淡青、下近地平线泛暖；一轮淡月 + 月晕；几缕横云 */
function paintSky() {
  const w = 1024;
  const h = 512;
  const c = canvas(w, h);
  const g = c.getContext('2d');
  // 雪夜的天：顶上沉一点的青灰，往下渐淡，近地平线泛一点暖
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, '#6f8ea3');
  grd.addColorStop(0.35, '#97afbd');
  grd.addColorStop(0.62, '#c3d1d4');
  grd.addColorStop(0.85, '#e2e0d4');
  grd.addColorStop(1, '#ece5d3');
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);
  // 横云：几道淡白，压在山头上方
  const r = rng(41);
  for (let i = 0; i < 9; i++) {
    const y = h * (0.3 + r() * 0.4);
    const x = r() * w;
    const L = 160 + r() * 360;
    const cg = g.createLinearGradient(x, 0, x + L, 0);
    cg.addColorStop(0, 'rgba(255,255,255,0)');
    cg.addColorStop(0.5, `rgba(250,250,248,${0.18 + r() * 0.22})`);
    cg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = cg;
    g.beginPath();
    g.ellipse(x + L / 2, y, L / 2, 5 + r() * 9, 0, 0, Math.PI * 2);
    g.fill();
  }
  // 天上也飘雪（极淡的白点）
  for (let i = 0; i < 380; i++) {
    g.fillStyle = `rgba(255,255,255,${0.25 + r() * 0.45})`;
    g.beginPath();
    g.arc(r() * w, r() * h * 0.85, 0.6 + r() * 1.6, 0, Math.PI * 2);
    g.fill();
  }
  silk(g, w, h, 0.05, 5);
  return c;
}

/** 冰河：淡青白，几道冰裂纹，近岸压一层薄雪 */
function paintIce() {
  const w = 1024;
  const h = 512;
  const c = canvas(w, h);
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, '#e9f0ef');
  grd.addColorStop(0.5, '#d7e6e8');
  grd.addColorStop(1, '#cfe1e4');
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);
  const r = rng(77);
  // 冰面上横向的亮纹（月光）
  for (let i = 0; i < 60; i++) {
    g.fillStyle = `rgba(255,255,255,${0.12 + r() * 0.2})`;
    g.fillRect(r() * w, r() * h, 30 + r() * 140, 1 + r() * 2);
  }
  // 冰裂：从几个点放射的折线
  g.strokeStyle = 'rgba(70,100,120,0.35)';
  g.lineCap = 'round';
  for (let k = 0; k < 9; k++) {
    let x = r() * w;
    let y = r() * h;
    for (let j = 0; j < 5; j++) {
      g.lineWidth = 0.6 + r();
      g.beginPath();
      g.moveTo(x, y);
      const a = r() * Math.PI * 2;
      const L = 20 + r() * 60;
      x += Math.cos(a) * L;
      y += Math.sin(a) * L * 0.35;
      g.lineTo(x, y);
      g.stroke();
    }
  }
  // 薄雪：一团团不规则的白
  for (let i = 0; i < 70; i++) {
    const x = r() * w;
    const y = r() * h;
    const rx = 20 + r() * 90;
    const sg = g.createRadialGradient(x, y, 2, x, y, rx);
    sg.addColorStop(0, 'rgba(255,255,255,0.55)');
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sg;
    g.beginPath();
    g.ellipse(x, y, rx, rx * 0.3, 0, 0, Math.PI * 2);
    g.fill();
  }
  silk(g, w, h, 0.04, 9);
  return c;
}

/** 雪岸：白里带青灰的影子，几块露出的石头、一丛丛枯苇 */
function paintBank() {
  const w = 1024;
  const h = 256;
  const c = canvas(w, h);
  const g = c.getContext('2d');
  const n = noise1(91);
  const r = rng(93);
  g.beginPath();
  g.moveTo(0, h);
  for (let x = 0; x <= w; x += 4) g.lineTo(x, 26 + n(x / 60) * 40);
  g.lineTo(w, h);
  g.closePath();
  const grd = g.createLinearGradient(0, 20, 0, h);
  grd.addColorStop(0, '#fbfbf8');
  grd.addColorStop(0.5, '#eef2f1');
  grd.addColorStop(1, '#e2e9ea');
  g.fillStyle = grd;
  g.fill();
  g.strokeStyle = 'rgba(60,80,110,0.45)';
  g.lineWidth = 2;
  g.stroke();
  // 雪下的石头：赭色 + 石青，顶上压白
  for (let i = 0; i < 26; i++) {
    const x = r() * w;
    const y = 60 + r() * 150;
    const s = 8 + r() * 20;
    g.fillStyle = r() < 0.5 ? '#6f8a90' : '#8a7a62';
    g.globalAlpha = 0.65;
    g.beginPath();
    g.ellipse(x, y, s, s * 0.55, (r() - 0.5) * 0.4, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 0.95;
    g.fillStyle = '#fbfcfc';
    g.beginPath();
    g.ellipse(x - s * 0.1, y - s * 0.32, s * 0.9, s * 0.32, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  // 枯苇
  g.strokeStyle = '#6b5a3e';
  for (let i = 0; i < 46; i++) {
    const x = r() * w;
    const y = 50 + r() * 160;
    for (let k = 0; k < 5; k++) {
      g.globalAlpha = 0.35 + r() * 0.35;
      g.lineWidth = 0.8 + r() * 0.8;
      g.beginPath();
      g.moveTo(x + k * 2, y);
      g.quadraticCurveTo(x + k * 2 + (r() - 0.3) * 8, y - 14, x + k * 2 + (r() - 0.2) * 14, y - 22 - r() * 16);
      g.stroke();
    }
  }
  g.globalAlpha = 1;
  silk(g, w, h, 0.04, 13);
  return c;
}

/** 一棵雪松：墨干、一层层松针（深青 + 墨），每层顶上压一团雪（下面一道青灰的影） */
function paintPine(seed) {
  const w = 256;
  const h = 512;
  const c = canvas(w, h);
  const g = c.getContext('2d');
  const r = rng(seed);
  const cx = w * (0.45 + r() * 0.1);
  g.strokeStyle = '#2c2a28';
  g.lineCap = 'round';
  g.lineWidth = 9;
  g.beginPath();
  g.moveTo(cx, h - 4);
  g.bezierCurveTo(cx - 10, h * 0.7, cx + 14, h * 0.45, cx + (r() - 0.5) * 12, h * 0.08);
  g.stroke();
  const tiers = 6 + ((r() * 3) | 0);
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const y = h * (0.86 - t * 0.74);
    const span = (1 - t * 0.7) * w * 0.42 * (0.8 + r() * 0.4);
    const side = i % 2 === 0 ? -1 : 1;
    for (const s of [side, -side]) {
      const len = span * (s === side ? 1 : 0.7);
      // 枝
      g.strokeStyle = '#33302c';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(cx, y + 6);
      g.quadraticCurveTo(cx + s * len * 0.5, y - 4, cx + s * len, y + 2);
      g.stroke();
      // 松针团
      for (let k = 0; k < 9; k++) {
        const px = cx + s * len * (0.25 + 0.75 * r());
        const py = y + (r() - 0.6) * 12;
        g.fillStyle = r() < 0.6 ? '#2f4f46' : '#22302c';
        g.globalAlpha = 0.85;
        g.beginPath();
        g.ellipse(px, py, 10 + r() * 14, 5 + r() * 5, (r() - 0.5) * 0.4, 0, Math.PI * 2);
        g.fill();
      }
      // 雪
      g.globalAlpha = 1;
      g.fillStyle = 'rgba(120,145,165,0.45)';
      g.beginPath();
      g.ellipse(cx + s * len * 0.55, y - 2, len * 0.5, 6, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#fdfdfc';
      g.beginPath();
      g.ellipse(cx + s * len * 0.55, y - 6, len * 0.5, 6.5, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.globalAlpha = 1;
  return c;
}

/** 一株红梅（踏雪寻梅）：虬曲的墨干、细枝、朱红五瓣花、枝上一线雪 */
function paintPlum(seed, branchOnly = false) {
  const w = branchOnly ? 512 : 256;
  const h = 512;
  const c = canvas(w, h);
  const g = c.getContext('2d');
  const r = rng(seed);
  const blossoms = [];
  g.lineCap = 'round';
  const branch = (x, y, a, len, wdt, depth) => {
    const x2 = x + Math.cos(a) * len;
    const y2 = y + Math.sin(a) * len;
    const mx = (x + x2) / 2 + (r() - 0.5) * len * 0.35;
    const my = (y + y2) / 2 + (r() - 0.5) * len * 0.35;
    g.strokeStyle = '#2a2420';
    g.lineWidth = wdt;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(mx, my, x2, y2);
    g.stroke();
    // 枝上的雪
    if (wdt > 2.5) {
      g.strokeStyle = 'rgba(253,253,252,0.95)';
      g.lineWidth = wdt * 0.45;
      g.beginPath();
      g.moveTo(x, y - wdt * 0.45);
      g.quadraticCurveTo(mx, my - wdt * 0.45, x2, y2 - wdt * 0.45);
      g.stroke();
    }
    if (depth <= 0 || len < 10) {
      blossoms.push([x2, y2]);
      return;
    }
    const kids = 2 + (r() < 0.4 ? 1 : 0);
    for (let i = 0; i < kids; i++) {
      branch(x2, y2, a + (r() - 0.5) * 1.3, len * (0.62 + r() * 0.2), Math.max(1, wdt * 0.62), depth - 1);
    }
    if (r() < 0.6) blossoms.push([mx, my]);
  };
  if (branchOnly) branch(w * 0.02, h * 0.1, 0.35, 150, 11, 4);
  else branch(w * 0.5, h - 6, -Math.PI / 2 + (r() - 0.5) * 0.4, 130, 13, 5);
  for (const [x, y] of blossoms) {
    const n = 1 + ((r() * 3) | 0);
    for (let k = 0; k < n; k++) {
      const bx = x + (r() - 0.5) * 14;
      const by = y + (r() - 0.5) * 14;
      const s = 3.2 + r() * 3.2;
      g.fillStyle = r() < 0.75 ? '#c8323a' : '#e0525a';
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2 + r();
        g.beginPath();
        g.arc(bx + Math.cos(a) * s * 0.7, by + Math.sin(a) * s * 0.7, s * 0.62, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#f2c14e';
      g.beginPath();
      g.arc(bx, by, s * 0.32, 0, Math.PI * 2);
      g.fill();
    }
  }
  return c;
}

/** 寒林里的枯树（蟹爪枝） */
function paintBare(seed) {
  const w = 256;
  const h = 512;
  const c = canvas(w, h);
  const g = c.getContext('2d');
  const r = rng(seed);
  g.lineCap = 'round';
  const branch = (x, y, a, len, wdt, depth) => {
    const x2 = x + Math.cos(a) * len;
    const y2 = y + Math.sin(a) * len;
    g.strokeStyle = '#2b2622';
    g.globalAlpha = 0.9;
    g.lineWidth = wdt;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo((x + x2) / 2 + (r() - 0.5) * len * 0.3, (y + y2) / 2, x2, y2);
    g.stroke();
    if (depth <= 0) {
      // 蟹爪：末梢往下勾
      g.lineWidth = Math.max(0.8, wdt * 0.6);
      g.beginPath();
      g.moveTo(x2, y2);
      g.quadraticCurveTo(x2 + 6, y2 + 2, x2 + 8, y2 + 9);
      g.stroke();
      return;
    }
    const kids = 2;
    for (let i = 0; i < kids; i++) branch(x2, y2, a + (i === 0 ? -1 : 1) * (0.3 + r() * 0.5), len * (0.66 + r() * 0.12), Math.max(0.8, wdt * 0.66), depth - 1);
  };
  branch(w * 0.5, h - 4, -Math.PI / 2, 150, 12, 5);
  g.globalAlpha = 1;
  return c;
}

/** 小亭（六角攒尖、朱柱、顶上积雪） */
function paintPavilion() {
  const w = 256;
  const h = 256;
  const c = canvas(w, h);
  const g = c.getContext('2d');
  // 台基
  g.fillStyle = '#9a8a72';
  g.fillRect(56, 200, 144, 16);
  g.fillStyle = '#fbfbfa';
  g.fillRect(52, 196, 152, 6);
  // 柱
  g.fillStyle = '#a8312c';
  for (const x of [72, 116, 140, 184]) g.fillRect(x - 4, 116, 8, 84);
  // 栏杆
  g.strokeStyle = '#6b2420';
  g.lineWidth = 3;
  g.strokeRect(70, 168, 116, 18);
  // 攒尖顶：翘角
  g.fillStyle = '#3d4a52';
  g.beginPath();
  g.moveTo(128, 34);
  g.quadraticCurveTo(150, 90, 214, 112);
  g.quadraticCurveTo(170, 108, 128, 112);
  g.quadraticCurveTo(86, 108, 42, 112);
  g.quadraticCurveTo(106, 90, 128, 34);
  g.fill();
  // 顶上的雪
  g.fillStyle = '#fdfdfc';
  g.beginPath();
  g.moveTo(128, 30);
  g.quadraticCurveTo(146, 80, 200, 104);
  g.quadraticCurveTo(160, 96, 128, 94);
  g.quadraticCurveTo(96, 96, 56, 104);
  g.quadraticCurveTo(110, 80, 128, 30);
  g.fill();
  g.fillStyle = '#c9a24a';
  g.beginPath();
  g.arc(128, 30, 5, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(40,40,50,0.6)';
  g.lineWidth = 2;
  g.stroke();
  return c;
}

/** 一行雁（人字，几笔淡墨） */
function paintGeese() {
  const w = 512;
  const h = 128;
  const c = canvas(w, h);
  const g = c.getContext('2d');
  g.strokeStyle = '#3a3a40';
  g.lineCap = 'round';
  const birds = [[60, 70], [100, 56], [140, 44], [180, 34], [100, 86], [146, 98], [190, 108]];
  for (const [x, y] of birds) {
    g.lineWidth = 2.6;
    g.beginPath();
    g.moveTo(x - 12, y + 3);
    g.quadraticCurveTo(x - 5, y - 4, x, y + 1);
    g.quadraticCurveTo(x + 5, y - 4, x + 12, y + 3);
    g.stroke();
  }
  return c;
}

/** 楼被拎走后留下的"白"：纸色、内缘一圈淡淡的影（像剪开的纸边）、淡墨虚线描边、一道泥金 */
function paintHole() {
  const w = 512;
  const h = 560;
  const c = canvas(w, h);
  const g = c.getContext('2d');
  // 楼形：屏风方框 + 一道翘角屋顶（照汴河那一扇的外形：宽 24.8、身高 23.8、顶到 25.6）
  const sx = w / 28;
  const sy = h / 28;
  const X = (x) => w / 2 + x * sx;
  const Y = (y) => h - (y + 1.2) * sy;
  const path = () => {
    g.beginPath();
    g.moveTo(X(-12.4), Y(-0.6));
    g.lineTo(X(12.4), Y(-0.6));
    g.lineTo(X(12.4), Y(21.6));
    g.quadraticCurveTo(X(13.4), Y(22.2), X(13.9), Y(23.1));
    g.quadraticCurveTo(X(9), Y(22.8), X(5), Y(24.6));
    g.lineTo(X(0), Y(25.6));
    g.lineTo(X(-5), Y(24.6));
    g.quadraticCurveTo(X(-9), Y(22.8), X(-13.9), Y(23.1));
    g.quadraticCurveTo(X(-13.4), Y(22.2), X(-12.4), Y(21.6));
    g.closePath();
  };
  g.save();
  path();
  g.clip();
  g.fillStyle = PAPER;
  g.fillRect(0, 0, w, h);
  silk(g, w, h, 0.08, 21);
  // 内缘的影：纸被剪开后，边上略暗
  g.shadowColor = 'rgba(90,70,40,0.45)';
  g.shadowBlur = 26;
  g.lineWidth = 18;
  g.strokeStyle = 'rgba(90,70,40,0.25)';
  path();
  g.stroke();
  g.restore();
  // 泥金边 + 淡墨虚线
  g.lineJoin = 'round';
  g.strokeStyle = 'rgba(201,162,74,0.9)';
  g.lineWidth = 4;
  path();
  g.stroke();
  g.setLineDash([10, 8]);
  g.strokeStyle = 'rgba(40,46,70,0.55)';
  g.lineWidth = 2;
  path();
  g.stroke();
  g.setLineDash([]);
  return c;
}

function card(texCanvas, w, h, opts = {}) {
  const mat = new THREE.MeshBasicMaterial({
    map: tex(texCanvas),
    transparent: true,
    depthWrite: opts.depthWrite ?? false,
    alphaTest: opts.alphaTest ?? 0.02,
    fog: false,
    toneMapped: true,
    side: THREE.DoubleSide,
  });
  if (opts.opacity !== undefined) mat.opacity = opts.opacity;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.frustumCulled = false;
  m.renderOrder = opts.order ?? 0;
  return m;
}

function snowTexture() {
  const c = canvas(64, 64);
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.4, 'rgba(255,255,255,0.75)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  return tex(c);
}

export class MoonLandscape {
  /**
   * @param {THREE.Scene} scene
   * @param {{x:number,y:number,z:number}} origin 收纳处（汴河那一扇在台下的位置，世界坐标）
   */
  constructor(scene, origin) {
    this.root = new THREE.Group();
    this.root.name = 'moon-landscape';
    this.root.position.set(origin.x, origin.y, origin.z);
    this.root.visible = false;
    scene.add(this.root);
    const R = this.root;
    // 构图按月洞里看得见的那一圈来排（楼居中，四周一圈景）：月洞照见的是以 (0, 11.9) 为心、半径约 20 的圆，越远越大一点
    // 天
    const sky = card(paintSky(), 1100, 520, { order: -10, alphaTest: 0 });
    sky.position.set(0, 80, -300);
    R.add(sky);
    // 一轮淡月（左上，压在主峰左肩上方）
    const moon = card(paintMoon(), 34, 34, { order: -9, alphaTest: 0 });
    moon.position.set(-46, 50, -290);
    R.add(moon);
    this.moon = moon;
    // 远山：淡青、雪顶、墨很淡
    const far = card(
      paintRange({
        w: 2048, h: 300, seed: 3, rough: 7, jag: 0.05, minH: 0.12, shade: 0.7, snow: 0.42, cun: 1400, cunLen: 6, folds: 1,
        peaks: [[0.06, 0.6, 0.04, 1.2], [0.15, 0.78, 0.045, 1.3], [0.26, 0.55, 0.04, 1.2], [0.37, 0.74, 0.045, 1.2], [0.44, 0.62, 0.035, 1.3], [0.56, 0.66, 0.035, 1.3], [0.63, 0.7, 0.045, 1.2], [0.74, 0.84, 0.045, 1.4], [0.86, 0.6, 0.04, 1.2], [0.95, 0.72, 0.04, 1.2]],
        fill: [[0, '#7795a8'], [0.55, '#93a9b4'], [1, '#d6dad4']], shadow: 'rgba(52,72,92,0.9)',
        ink: '#45586a', cunCol: '#6b8191', lineAlpha: 0.45, lineW: 2.2, mistFrom: 0.5, mistAlpha: 0.95, pines: 0, pineSize: 4, pineCol: '#33463f',
      }),
      1500, 150, { order: -8 }
    );
    far.position.set(0, 34, -235);
    R.add(far);
    // 中山：主峰居中（正在楼后），宾峰左右拱揖；石青石绿、赭石山脚、雨点皴、积雪、脊上雪松
    const mid = card(
      paintRange({
        w: 2048, h: 400, seed: 11, rough: 10, jag: 0.045, minH: 0.08, shade: 1, snow: 0.3, cun: 9000, cunLen: 7, folds: 3,
        peaks: [[0.5, 0.9, 0.05, 1.05], [0.455, 0.66, 0.032, 1.1], [0.548, 0.7, 0.032, 1.1], [0.405, 0.52, 0.03, 1.3], [0.6, 0.55, 0.03, 1.3], [0.33, 0.62, 0.04, 1.0], [0.67, 0.64, 0.04, 1.0], [0.27, 0.44, 0.03, 1.4], [0.73, 0.47, 0.03, 1.4], [0.18, 0.56, 0.045, 1.1], [0.82, 0.58, 0.045, 1.1], [0.08, 0.42, 0.05], [0.92, 0.45, 0.05]],
        fill: [[0, '#2b6784'], [0.32, '#357f6d'], [0.68, '#8a714d'], [1, '#d8cfba']], shadow: 'rgba(12,34,48,0.95)',
        ink: '#152029', cunCol: '#24505e', lineAlpha: 0.85, lineW: 3.2, mistFrom: 0.56, mistAlpha: 1.0, pines: 260, pineSize: 7, pineCol: '#173530',
      }),
      900, 124, { order: -7 }
    );
    mid.position.set(0, 12, -140);
    R.add(mid);
    // 一道白雾，隔开中山与近岸
    const mc = canvas(512, 64);
    {
      const g = mc.getContext('2d');
      const grd = g.createLinearGradient(0, 0, 0, 64);
      grd.addColorStop(0, 'rgba(243,240,232,0)');
      grd.addColorStop(0.5, 'rgba(246,244,238,0.75)');
      grd.addColorStop(1, 'rgba(243,240,232,0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, 512, 64);
    }
    const mist = card(mc, 900, 18, { order: -6, alphaTest: 0 });
    mist.position.set(0, 1.5, -102);
    R.add(mist);
    this.mist = mist;
    // 远岸一道雪堤（把冰河的尽头收住）
    const dike = card(paintBank(), 600, 10, { order: -6 });
    dike.position.set(0, 1.2, -86);
    R.add(dike);
    // 近岸的山石：两边高、中间低（中间正被楼挡住），墨重
    const near = card(
      paintRange({
        w: 2048, h: 320, seed: 23, rough: 12, jag: 0.07, minH: 0.04, shade: 1.1, snow: 0.28, cun: 7000, cunLen: 8, folds: 2,
        peaks: [[0.1, 0.66, 0.08, 0.7], [0.2, 0.42, 0.06], [0.3, 0.3, 0.06], [0.7, 0.32, 0.06], [0.8, 0.46, 0.06], [0.9, 0.7, 0.08, 0.75]],
        fill: [[0, '#25586b'], [0.4, '#336d59'], [0.8, '#7b6847'], [1, '#d6d0c2']], shadow: 'rgba(10,26,34,0.95)',
        ink: '#121c24', cunCol: '#22465a', lineAlpha: 0.9, lineW: 3.4, mistFrom: 0.64, mistAlpha: 1.0, pines: 90, pineSize: 9, pineCol: '#15302b',
      }),
      380, 60, { order: -5 }
    );
    near.position.set(0, 9, -62);
    R.add(near);
    // 冰河（平铺在地上）+ 雪岸
    const ice = card(paintIce(), 420, 80, { order: -5, alphaTest: 0 });
    ice.rotation.x = -Math.PI / 2;
    ice.position.set(0, -0.35, -45);
    R.add(ice);
    const bank = card(paintBank(), 320, 36, { order: -4 });
    bank.rotation.x = -Math.PI / 2;
    bank.position.set(0, -0.25, -6);
    R.add(bank);
    // 寒林：雪松夹着楼（月洞那一圈的左右两边），枯树在后，红梅在前
    const trees = [
      ['pine', -17.5, -9, 27], ['pine', -23.5, -16, 22], ['bare', -29, -24, 19], ['plum', -14.6, -3.5, 11.5],
      ['pine', 18, -10, 26], ['pine', 24.5, -18, 21], ['bare', 30, -27, 18], ['plum', 15.2, -4.5, 10.5],
      ['pine', -38, -34, 24], ['pine', 40, -36, 23], ['bare', -48, -44, 22], ['bare', 52, -46, 21],
    ];
    let seed = 100;
    for (const [kind, x, z, hgt] of trees) {
      const cv = kind === 'pine' ? paintPine(seed++) : kind === 'plum' ? paintPlum(seed++) : paintBare(seed++);
      const t = card(cv, hgt * 0.5, hgt, { order: -3 });
      t.position.set(x, hgt / 2 - 0.4, z);
      R.add(t);
    }
    // 左岸一座小亭（踏雪访友）
    const pav = card(paintPavilion(), 8, 8, { order: -3 });
    pav.position.set(-27.5, 3.6, -30);
    R.add(pav);
    // 一行雁，从月下飞过
    this.geese = card(paintGeese(), 20, 5, { order: -7 });
    this.geese.position.set(-40, 40, -160);
    R.add(this.geese);
    // 前景：一枝红梅从左上角探进画里（压在月洞圆框的边上）
    const fg = card(paintPlum(7, true), 15, 15, { order: 2 });
    fg.position.set(-15.2, 26.8, 4.6);
    fg.rotation.z = -0.25;
    R.add(fg);
    // 楼被拎走后留下的"白"
    this.hole = card(paintHole(), 28, 28 * (560 / 512), { order: -1, alphaTest: 0.01, opacity: 0 });
    this.hole.position.set(0, 13.2, -1.9);
    this.hole.visible = false;
    R.add(this.hole);
    this.holeT = 0;
    this.holeWant = 0;
    // 雪：一直在落（只在画里）
    const N = 460;
    const pos = new Float32Array(N * 3);
    this.flakes = [];
    const r = rng(501);
    for (let i = 0; i < N; i++) {
      const f = { x: (r() - 0.5) * 80, y: r() * 50, z: -36 + r() * 42, v: 1.2 + r() * 2.2, ph: r() * 6.28, sw: 0.4 + r() * 1.2 };
      this.flakes.push(f);
      pos[i * 3] = f.x;
      pos[i * 3 + 1] = f.y;
      pos[i * 3 + 2] = f.z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.snowGeo = geo;
    const pm = new THREE.PointsMaterial({ size: 0.42, map: snowTexture(), transparent: true, depthWrite: false, sizeAttenuation: true, color: 0xffffff, fog: false });
    this.snow = new THREE.Points(geo, pm);
    this.snow.frustumCulled = false;
    this.snow.renderOrder = 1;
    R.add(this.snow);
    this.t = 0;
  }

  /** 楼形留白：1 = 楼被拎走了（白显出来），0 = 楼在 */
  setHole(on) {
    this.holeWant = on ? 1 : 0;
  }

  update(dt) {
    if (!this.root.visible) return;
    this.t += dt;
    // 留白显隐：揭下来那一下很快，放回去时也快
    this.holeT += (this.holeWant - this.holeT) * Math.min(1, dt * (this.holeWant ? 7 : 9));
    this.hole.material.opacity = this.holeT;
    this.hole.visible = this.holeT > 0.01;
    // 雪
    const p = this.snowGeo.attributes.position.array;
    for (let i = 0; i < this.flakes.length; i++) {
      const f = this.flakes[i];
      f.y -= f.v * dt;
      if (f.y < -0.3) {
        f.y = 50 + Math.random() * 4;
        f.x = (Math.random() - 0.5) * 90;
      }
      p[i * 3] = f.x + Math.sin(this.t * 0.8 + f.ph) * f.sw;
      p[i * 3 + 1] = f.y;
      p[i * 3 + 2] = f.z;
    }
    this.snowGeo.attributes.position.needsUpdate = true;
    // 雁慢慢飞过，飞出去再从另一头回来
    this.geese.position.x += dt * 2.4;
    if (this.geese.position.x > 70) this.geese.position.x = -70;
    this.geese.position.y = 46 + Math.sin(this.t * 0.4) * 1.2;
  }
}
