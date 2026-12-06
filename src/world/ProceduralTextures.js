import * as THREE from 'three';
import { paintBianheMural, paintJiguanMural, paintDengshiMural } from '../art/LeafMurals.js';

const textureCache = new Map();

function getOrCreate(key, width, height, drawFn, { srgb = true, repeatX = 1, repeatY = 1 } = {}) {
  if (textureCache.has(key)) return textureCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/** 蜜色暖木纹与木板接缝（黏土微缩质感：低对比、圆润、无脏污） */
export function createWoodTexture(baseHex = '#b57a4e', grainHex = '#9a5f38', planks = 6, repeat = [1, 1]) {
  const key = `wood_${baseHex}_${grainHex}_${planks}_${repeat.join('x')}`;
  return getOrCreate(
    key,
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, w, h);

      const plankH = h / planks;
      for (let p = 0; p < planks; p++) {
        const y0 = p * plankH;
        // 每块木板只做极轻的明暗差，靠"色温"而不是"污渍"区分
        ctx.fillStyle = p % 2 === 0 ? 'rgba(255,226,186,0.10)' : 'rgba(120,66,32,0.07)';
        ctx.fillRect(0, y0, w, plankH);

        // 手绘木纹：两三笔宽笔触，而不是密集丝线
        ctx.strokeStyle = grainHex;
        ctx.globalAlpha = 0.18;
        ctx.lineCap = 'round';
        for (let g = 0; g < 3; g++) {
          const gy = y0 + (g + 0.5) * (plankH / 3);
          ctx.lineWidth = 2 + (g % 2) * 1.6;
          ctx.beginPath();
          ctx.moveTo(0, gy);
          for (let x = 0; x <= w; x += 48) {
            ctx.lineTo(x, gy + Math.sin(x * 0.028 + p * 1.9 + g) * 2.2);
          }
          ctx.stroke();
        }
        ctx.globalAlpha = 1;

        // 板缝：浅而暖，像压出的凹痕
        ctx.fillStyle = 'rgba(74, 40, 20, 0.30)';
        ctx.fillRect(0, y0, w, 1.6);
        ctx.fillStyle = 'rgba(255, 226, 180, 0.16)';
        ctx.fillRect(0, y0 + 1.6, w, 1.2);
      }
    },
    { srgb: true, repeatX: repeat[0], repeatY: repeat[1] }
  );
}

/** 奶油黄灰墙：大笔触粉刷的糯米色，暖阳下略透橘（参考图主墙） */
export function createPlasterWallTexture(baseHex = '#f6e3ae', accentHex = '#e8cf92') {
  const key = `plaster_clean_${baseHex}_${accentHex}`;
  return getOrCreate(
    key,
    256,
    256,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#fdf1cd');
      grad.addColorStop(0.45, baseHex);
      grad.addColorStop(1, accentHex);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // 宽幅横向粉刷笔触：只留下极轻的色带
      ctx.globalAlpha = 0.10;
      for (let y = 10; y < h; y += 22) {
        ctx.fillStyle = y % 44 === 10 ? '#ffffff' : '#d8b878';
        ctx.fillRect(0, y, w, 9);
      }
      ctx.globalAlpha = 1;

      // 柔和斑驳：几个大圆晕，边缘虚化
      for (const [bx, by, br, col] of [
        [58, 62, 52, 'rgba(255,247,214,0.30)'],
        [188, 148, 66, 'rgba(224,190,132,0.20)'],
        [96, 206, 48, 'rgba(255,244,208,0.24)'],
      ]) {
        const g = ctx.createRadialGradient(bx, by, 0, bx, by, br);
        g.addColorStop(0, col);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(bx - br, by - br, br * 2, br * 2);
      }

      // 墙裙：一抹钴蓝，呼应参考图的蓝色百叶与护墙板
      ctx.fillStyle = 'rgba(47, 106, 200, 0.30)';
      ctx.fillRect(0, h - 26, w, 26);
      ctx.fillStyle = 'rgba(255, 246, 220, 0.55)';
      ctx.fillRect(0, h - 29, w, 3);
    },
    { srgb: true, repeatX: 2, repeatY: 1 }
  );
}

/** 珊瑚红筒瓦：圆润陶土瓦楞（参考图屋顶的主色） */
export function createRoofTileTexture() {
  return getOrCreate(
    'roof_tile',
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#e85a34';
      ctx.fillRect(0, 0, w, h);
      const cols = 10;
      const colW = w / cols;
      for (let c = 0; c < cols; c++) {
        const x = c * colW;
        // 瓦楞：中间亮、两侧暗，形成圆管
        const g = ctx.createLinearGradient(x, 0, x + colW, 0);
        g.addColorStop(0.0, '#bf3f26');
        g.addColorStop(0.18, '#e05834');
        g.addColorStop(0.46, '#fa8a5c');
        g.addColorStop(0.62, '#f3734a');
        g.addColorStop(0.88, '#cc4729');
        g.addColorStop(1.0, '#a9361f');
        ctx.fillStyle = g;
        ctx.fillRect(x, 0, colW, h);
      }
      // 瓦当横缝：略深的暖褐
      ctx.strokeStyle = 'rgba(150, 58, 34, 0.45)';
      ctx.lineWidth = 2.5;
      for (let y = 0; y < h; y += 34) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      // 高光扫过（釉面反光）
      ctx.strokeStyle = 'rgba(255, 210, 178, 0.22)';
      ctx.lineWidth = 5;
      for (let y = 8; y < h; y += 34) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    },
    { srgb: true, repeatX: 4, repeatY: 1 }
  );
}

/** 十字交叉竹编纹理（暖金竹篾） */
export function createBambooWeaveTexture() {
  return getOrCreate(
    'bamboo_weave',
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#e3c688';
      ctx.fillRect(0, 0, w, h);
      const step = 16;
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          const even = ((x / step) + (y / step)) % 2 === 0;
          ctx.fillStyle = even ? '#f0d9a0' : '#cfae6e';
          ctx.fillRect(x + 1, y + 1, step - 2, step - 2);
          ctx.fillStyle = 'rgba(130, 96, 44, 0.22)';
          ctx.fillRect(x, y, step, 1.5);
        }
      }
    },
    { srgb: true, repeatX: 2, repeatY: 1 }
  );
}

/** 天青 / 薄荷青瓷冰裂纹釉面（提亮提饱和） */
export function createCeladonGlazeTexture() {
  return getOrCreate('celadon_glaze', 256, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#b9f2e2');
    grad.addColorStop(0.45, '#8fe0cb');
    grad.addColorStop(1, '#5cbfa9');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 冰裂纹开片：细而淡的青色丝，不脏
    ctx.strokeStyle = 'rgba(46, 120, 106, 0.22)';
    ctx.lineWidth = 1.1;
    const pts = [];
    for (let i = 0; i < 26; i++) {
      pts.push([(i * 97 + 23) % w, (i * 61 + 41) % h]);
    }
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
        if (d < 68) {
          ctx.beginPath();
          ctx.moveTo(pts[i][0], pts[i][1]);
          ctx.lineTo((pts[i][0] + pts[j][0]) * 0.5 + 3, (pts[i][1] + pts[j][1]) * 0.5 - 2);
          ctx.lineTo(pts[j][0], pts[j][1]);
          ctx.stroke();
        }
      }
    }
  });
}

/** 宋代《青绿山水》屏风画：改成与参考图同源的明丽绘本设色 */
export function createScreenPaintingTexture() {
  return getOrCreate('song_screen_festival', 768, 480, paintFestivalScreen);
  // eslint-disable-next-line no-unreachable
  return getOrCreate('song_screen', 512, 320, (ctx, w, h) => {
    // 绢本底色
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#bfe0ea');
    bg.addColorStop(0.55, '#e8efd8');
    bg.addColorStop(1, '#f6e6bc');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 远山青绿叠嶂
    const drawMountain = (peakX, peakY, baseW, color, capColor) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(peakX - baseW, h);
      ctx.quadraticCurveTo(peakX - baseW * 0.35, peakY + 40, peakX, peakY);
      ctx.quadraticCurveTo(peakX + baseW * 0.35, peakY + 40, peakX + baseW, h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = capColor;
      ctx.globalAlpha = 0.42;
      ctx.beginPath();
      ctx.moveTo(peakX - baseW * 0.45, peakY + 55);
      ctx.quadraticCurveTo(peakX, peakY, peakX + baseW * 0.42, peakY + 52);
      ctx.lineTo(peakX, peakY + 80);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    };

    drawMountain(130, 82, 160, '#7fc7b4', '#4a9bb0');
    drawMountain(350, 56, 195, '#6bb9c8', '#3f7fae');
    drawMountain(230, 125, 175, '#a8dcc4', '#6fb8a8');

    // 云气留白
    ctx.fillStyle = 'rgba(253, 249, 236, 0.78)';
    ctx.beginPath();
    ctx.ellipse(240, 215, 220, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // 悬崖孤松与墨石
    ctx.fillStyle = '#5d6f7a';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, 195);
    ctx.lineTo(85, 218);
    ctx.lineTo(118, h);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#7a4a30';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(48, 212);
    ctx.quadraticCurveTo(72, 165, 112, 145);
    ctx.stroke();

    // 松针墨团
    ctx.fillStyle = '#4f9e60';
    for (const [cx, cy, rx] of [
      [108, 138, 28],
      [135, 146, 22],
      [85, 152, 20],
    ]) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, 11, -0.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // 右上角一枚宋代朱砂闲章
    ctx.fillStyle = '#e2503a';
    ctx.fillRect(w - 42, 24, 18, 28);
  });
}

/** 纸灯笼丝绸贴图：参考图里那种高饱和橙红 + 白纸带 */
export function createLanternSilkTexture(variant = 'blossom') {
  return getOrCreate(`lantern_${variant}`, 256, 128, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#ff8a4c');
    grad.addColorStop(0.32, '#ffd98a');
    grad.addColorStop(0.7, '#ffeec0');
    grad.addColorStop(1, '#ff9a52');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 竹骨白箍：纸灯笼最标志性的横向白带
    ctx.fillStyle = 'rgba(253, 247, 232, 0.92)';
    ctx.fillRect(0, 6, w, 7);
    ctx.fillRect(0, h - 13, w, 7);

    if (variant === 'horse') {
      // 走马灯剪影奔马循环序列
      ctx.fillStyle = '#3a2216';
      for (let i = 0; i < 4; i++) {
        const bx = 28 + i * 64;
        const by = 68 + (i % 2 === 0 ? -4 : 4);
        ctx.save();
        ctx.translate(bx, by);
        ctx.beginPath();
        ctx.ellipse(0, 0, 16, 7, -0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(10, -4);
        ctx.lineTo(18, -16);
        ctx.lineTo(24, -12);
        ctx.lineTo(14, 2);
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#3a2216';
        ctx.beginPath();
        ctx.moveTo(-10, 4);
        ctx.lineTo(-18, 16);
        ctx.moveTo(10, 4);
        ctx.lineTo(18, 15);
        ctx.stroke();
        ctx.restore();
      }
    } else {
      // 梅枝暗纹 → 改成参考图里的粗笔红白圆点装饰
      ctx.fillStyle = 'rgba(226, 80, 58, 0.88)';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(36 + i * 46, h * 0.52, 9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(47, 106, 200, 0.55)';
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(58 + i * 46, h * 0.52, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

/** 十二片拼缝革制蹴鞠贴图（提亮为暖橙革） */
export function createCujuLeatherTexture() {
  return getOrCreate('cuju_leather', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f0a866';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#a55c2c';
    ctx.lineWidth = 5;
    for (let x = 0; x <= w; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    // 缝线虚线点
    ctx.fillStyle = '#fff4dd';
    for (let x = 32; x < w; x += 64) {
      for (let y = 8; y < h; y += 14) {
        ctx.fillRect(x - 1.5, y, 3, 6);
      }
    }
  });
}

/** 柔和笔触云气/蒸汽 Sprite 贴图（替代生硬球体粒子） */
export function createSteamPuffTexture() {
  return getOrCreate('steam_puff', 128, 128, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, w * 0.46);
    grad.addColorStop(0, 'rgba(255, 250, 238, 0.92)');
    grad.addColorStop(0.45, 'rgba(252, 240, 218, 0.52)');
    grad.addColorStop(0.8, 'rgba(240, 224, 198, 0.14)');
    grad.addColorStop(1, 'rgba(240, 224, 198, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  });
}

/** 宋楷/行楷匾额与竖幅酒旗：改成参考图的钴蓝漆底 + 珊瑚红边 + 奶油字 */
export function createCalligraphyPlaqueTexture(text, vertical = false) {
  const key = `plaque_${text}_${vertical ? 'v' : 'h'}`;
  const width = vertical ? 160 : 512;
  const height = vertical ? 384 : 192;
  return getOrCreate(key, width, height, (ctx, w, h) => {
    ctx.fillStyle = vertical ? '#e2503a' : '#2f6ac8';
    ctx.fillRect(0, 0, w, h);

    // 手工漆牌的内层浅色描边（黏土微缩的"贴纸"感）
    ctx.fillStyle = vertical ? 'rgba(255, 228, 200, 0.22)' : 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(8, 8, w - 16, h - 16);

    ctx.strokeStyle = vertical ? '#f6d68a' : '#fdf3de';
    ctx.lineWidth = vertical ? 8 : 12;
    ctx.strokeRect(10, 10, w - 20, h - 20);

    ctx.fillStyle = vertical ? '#fff6e2' : '#fff6e2';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (vertical) {
      ctx.font = 'bold 74px "STKaiti", "KaiTi", "Noto Serif SC", serif';
      const chars = [...text];
      const step = (h - 56) / Math.max(1, chars.length);
      chars.forEach((ch, idx) => {
        ctx.fillText(ch, w / 2, 34 + step * (idx + 0.5));
      });
    } else {
      ctx.font = 'bold 104px "STKaiti", "KaiTi", "Noto Serif SC", serif';
      ctx.fillText(text, w / 2, h / 2 + 4);
    }
  });
}

/**
 * 极简前卫 3D 空间无字毛笔引导符号（零汉字负担）：
 * move-lr | charge-up | move-4 | tilt-arc | wave | dash-ring
 */
export function createDiegeticGlyphTexture(kind) {
  return getOrCreate(`glyph_${kind}`, 192, 192, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    ctx.clearRect(0, 0, w, h);

    // 奶油纸色光晕 + 靛蓝墨笔（与成片墨线同色）
    const aura = ctx.createRadialGradient(cx, cy, 8, cx, cy, 82);
    aura.addColorStop(0, 'rgba(255, 248, 228, 0.82)');
    aura.addColorStop(0.68, 'rgba(255, 248, 228, 0.38)');
    aura.addColorStop(1, 'rgba(255, 248, 228, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#22305e';
    ctx.fillStyle = '#22305e';
    ctx.shadowColor = 'rgba(255, 250, 236, 0.95)';
    ctx.shadowBlur = 6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 7;

    const drawArrowHead = (x, y, ang, size = 14) => {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - Math.cos(ang - 0.55) * size, y - Math.sin(ang - 0.55) * size);
      ctx.moveTo(x, y);
      ctx.lineTo(x - Math.cos(ang + 0.55) * size, y - Math.sin(ang + 0.55) * size);
      ctx.stroke();
    };

    if (kind === 'move-lr') {
      ctx.beginPath();
      ctx.moveTo(cx - 48, cy);
      ctx.quadraticCurveTo(cx, cy - 16, cx + 48, cy);
      ctx.stroke();
      drawArrowHead(cx - 52, cy, Math.PI - 0.25);
      drawArrowHead(cx + 52, cy, 0.25);
    } else if (kind === 'charge-up') {
      ctx.beginPath();
      ctx.moveTo(cx, cy + 44);
      ctx.quadraticCurveTo(cx + 8, cy, cx, cy - 42);
      ctx.stroke();
      drawArrowHead(cx, cy - 46, -Math.PI / 2, 16);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy + 44, 14, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    } else if (kind === 'move-4') {
      for (const [dx, dy, ang] of [
        [0, -46, -Math.PI / 2],
        [0, 46, Math.PI / 2],
        [-46, 0, Math.PI],
        [46, 0, 0],
      ]) {
        ctx.beginPath();
        ctx.moveTo(cx + dx * 0.28, cy + dy * 0.28);
        ctx.lineTo(cx + dx, cy + dy);
        ctx.stroke();
        drawArrowHead(cx + dx, cy + dy, ang, 12);
      }
    } else if (kind === 'tilt-arc') {
      ctx.beginPath();
      ctx.arc(cx, cy + 16, 48, Math.PI * 1.18, Math.PI * 1.82);
      ctx.stroke();
      drawArrowHead(cx - 41, cy - 9, Math.PI * 0.72, 13);
      drawArrowHead(cx + 41, cy - 9, Math.PI * 0.28, 13);
    } else if (kind === 'wave') {
      for (const r of [24, 42, 60]) {
        ctx.lineWidth = 6 - r * 0.04;
        ctx.beginPath();
        ctx.arc(cx, cy, r, -Math.PI * 0.78, -Math.PI * 0.22);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(cx, cy + 12, 8, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'dash-ring') {
      ctx.setLineDash([12, 10]);
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(cx, cy, 52, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (kind === 'hold-possess') {
      // 极简毛笔鼠绘 + 朱砂左键点 + 扩张涟漪 + 跃迁金弧（零文字）
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#ffdf88';
      ctx.beginPath();
      ctx.arc(cx - 20, cy + 12, 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx - 20, cy + 12, 38, -Math.PI * 0.65, Math.PI * 0.25);
      ctx.stroke();
      // 鼠身轮廓
      ctx.fillStyle = 'rgba(255, 223, 136, 0.22)';
      ctx.beginPath();
      ctx.roundRect(cx - 34, cy - 10, 28, 42, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e04836';
      ctx.beginPath();
      ctx.roundRect(cx - 32, cy - 8, 12, 18, 6);
      ctx.fill();
      // 跃迁金弧
      ctx.strokeStyle = '#ffdf88';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(cx + 2, cy + 4);
      ctx.quadraticCurveTo(cx + 28, cy - 42, cx + 52, cy - 10);
      ctx.stroke();
      drawArrowHead(cx + 54, cy - 7, Math.PI * 0.35, 13);
    } else if (kind === 'fold-hinge') {
      // V 形双屏折合 + 金枢圆钮 + 内收箭头（零文字）
      ctx.strokeStyle = '#ffdf88';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(cx - 52, cy - 30);
      ctx.lineTo(cx, cy + 18);
      ctx.lineTo(cx + 52, cy - 30);
      ctx.stroke();
      ctx.fillStyle = '#e04836';
      ctx.beginPath();
      ctx.arc(cx, cy + 18, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffdf88';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cx, cy - 12, 36, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      drawArrowHead(cx - 30, cy - 28, Math.PI * 0.85, 11);
      drawArrowHead(cx + 30, cy - 28, Math.PI * 0.15, 11);
    }
  });
}

/**
 * 剧场另外三折屏风的宋代绢本工笔背景画卷（晴天高彩灰底，不是夜色）：
 * - 'bianhe' : 晴空汴河远山、淡日光晕、青绿岸柳
 * - 'jiguan' : 翠玉赭石水运仪象图、金线星宿、祥云
 * - 'dengshi': 暖赭汴京叠檐剪影、灯笼点点、花灯云纹
 */
export function createTheatricalScrollBackdropTexture(theme = 'bianhe') {
  return getOrCreate(`scroll_bg_${theme}`, 512, 512, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    if (theme === 'bianhe') {
      grad.addColorStop(0, '#cfe6f2');
      grad.addColorStop(0.52, '#e9f0dd');
      grad.addColorStop(1, '#9ed4dd');
    } else if (theme === 'jiguan') {
      grad.addColorStop(0, '#f6e6bc');
      grad.addColorStop(0.52, '#d9ecdc');
      grad.addColorStop(1, '#8fd2c2');
    } else {
      grad.addColorStop(0, '#ffe6c2');
      grad.addColorStop(0.52, '#ffd9bd');
      grad.addColorStop(1, '#f6b79a');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 淡雅绢本横纹纤维
    ctx.strokeStyle = 'rgba(255, 253, 244, 0.22)';
    ctx.lineWidth = 1;
    for (let y = 6; y < h; y += 8) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    if (theme === 'bianhe') {
      // 淡日暖晕
      const sunGrad = ctx.createRadialGradient(w * 0.72, h * 0.22, 12, w * 0.72, h * 0.22, 130);
      sunGrad.addColorStop(0, 'rgba(255, 244, 204, 0.95)');
      sunGrad.addColorStop(0.32, 'rgba(255, 214, 140, 0.30)');
      sunGrad.addColorStop(1, 'rgba(255, 214, 140, 0)');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, 0, w, h);

      // 青绿远山：近处的色重、远处的色淡，用三层叠出空气透视
      ctx.fillStyle = 'rgba(140, 205, 200, 0.52)';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, h * 0.60);
      ctx.quadraticCurveTo(w * 0.24, h * 0.40, w * 0.46, h * 0.62);
      ctx.quadraticCurveTo(w * 0.74, h * 0.44, w, h * 0.60);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(79, 168, 158, 0.62)';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, h * 0.70);
      ctx.quadraticCurveTo(w * 0.30, h * 0.56, w * 0.58, h * 0.73);
      ctx.quadraticCurveTo(w * 0.80, h * 0.62, w, h * 0.71);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // 岸边柳枝：暖墨而不是黑
      ctx.strokeStyle = 'rgba(58, 42, 34, 0.62)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(42, h * 0.82);
      ctx.quadraticCurveTo(78, h * 0.56, 132, h * 0.5);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(111, 185, 118, 0.55)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(96 + i * 10, h * 0.56 + i * 2);
        ctx.quadraticCurveTo(104 + i * 12, h * 0.66 + i * 3, 100 + i * 14, h * 0.74 + i * 3);
        ctx.stroke();
      }
    } else if (theme === 'jiguan') {
      // 金线水运仪象天球纹
      ctx.strokeStyle = 'rgba(226, 168, 52, 0.52)';
      ctx.lineWidth = 2.5;
      for (const r of [90, 142, 195]) {
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.34, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(47, 106, 200, 0.22)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(w * 0.5, h * 0.34);
        ctx.lineTo(w * 0.5 + Math.cos(ang) * 195, h * 0.34 + Math.sin(ang) * 195);
        ctx.stroke();
      }
      // 底部青绿山水山峦
      ctx.fillStyle = 'rgba(74, 156, 134, 0.68)';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.quadraticCurveTo(w * 0.28, h * 0.66, w * 0.56, h * 0.84);
      ctx.quadraticCurveTo(w * 0.82, h * 0.64, w, h * 0.80);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(42, 110, 98, 0.42)';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.quadraticCurveTo(w * 0.34, h * 0.80, w * 0.64, h * 0.92);
      ctx.quadraticCurveTo(w * 0.86, h * 0.78, w, h * 0.90);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    } else {
      // 汴京城楼飞檐剪影与点点灯色
      ctx.fillStyle = 'rgba(58, 42, 34, 0.80)';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, h * 0.74);
      ctx.lineTo(w * 0.18, h * 0.69);
      ctx.lineTo(w * 0.32, h * 0.75);
      ctx.lineTo(w * 0.55, h * 0.66);
      ctx.lineTo(w * 0.76, h * 0.74);
      ctx.lineTo(w, h * 0.68);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      for (let i = 0; i < 42; i++) {
        const sx = (i * 137 + 29) % w;
        const sy = (i * 89 + 41) % (h * 0.72);
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 226, 150, 0.85)' : 'rgba(255, 120, 80, 0.55)';
        ctx.beginPath();
        ctx.arc(sx, sy, (i % 3) + 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}


/** 孔版印刷式颗粒（给画布纹理补纸感） */
function risoGrain(ctx, w, h, amount = 0.08, seed = 7) {
  let s = seed;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  const n = Math.floor(w * h * amount);
  for (let i = 0; i < n; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,252,240,0.35)' : 'rgba(34,48,94,0.08)';
    ctx.fillRect(x, y, 1.2, 1.2);
  }
}

/** 参考图同源的屏风画：雪顶山、云片蓝松、樱花、朱红拱桥、横云，靛蓝墨线 */
function paintFestivalScreen(ctx, w, h) {
  const INK = '#22305e';
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#6fb2e6');
  sky.addColorStop(0.6, '#cfe8f3');
  sky.addColorStop(1, '#f6ecd0');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const outline = (lw = 3) => {
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw;
    ctx.stroke();
  };

  // 雪顶山
  ctx.beginPath();
  ctx.moveTo(w * 0.28, h * 0.72);
  ctx.lineTo(w * 0.52, h * 0.16);
  ctx.lineTo(w * 0.6, h * 0.17);
  ctx.lineTo(w * 0.86, h * 0.72);
  ctx.closePath();
  ctx.fillStyle = '#3f78c6';
  ctx.fill();
  outline(3);
  ctx.beginPath();
  ctx.moveTo(w * 0.44, h * 0.36);
  ctx.lineTo(w * 0.52, h * 0.16);
  ctx.lineTo(w * 0.6, h * 0.17);
  ctx.lineTo(w * 0.68, h * 0.37);
  ctx.lineTo(w * 0.63, h * 0.33);
  ctx.lineTo(w * 0.59, h * 0.39);
  ctx.lineTo(w * 0.55, h * 0.32);
  ctx.lineTo(w * 0.5, h * 0.4);
  ctx.closePath();
  ctx.fillStyle = '#fbf6ea';
  ctx.fill();
  outline(2.5);

  // 横云
  for (const [cx, cy, cw] of [
    [w * 0.22, h * 0.3, w * 0.3],
    [w * 0.78, h * 0.42, w * 0.32],
  ]) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, cw / 2, h * 0.035, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#fffdf6';
    ctx.fill();
    outline(2);
  }

  // 青绿圆丘
  for (const [cx, cy, rx, ry, col] of [
    [w * 0.15, h * 0.86, w * 0.3, h * 0.28, '#7fcfb0'],
    [w * 0.8, h * 0.88, w * 0.34, h * 0.26, '#5fb89c'],
    [w * 0.5, h * 0.95, w * 0.4, h * 0.2, '#9fdcbc'],
  ]) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, Math.PI, 0);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
    outline(2.5);
  }

  // 朱红拱桥
  ctx.beginPath();
  ctx.moveTo(w * 0.36, h * 0.84);
  ctx.quadraticCurveTo(w * 0.5, h * 0.62, w * 0.64, h * 0.84);
  ctx.lineWidth = 12;
  ctx.strokeStyle = '#e8583a';
  ctx.stroke();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = INK;
  ctx.stroke();
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const x = w * (0.38 + t * 0.24);
    const y = h * 0.84 - Math.sin(t * Math.PI) * h * 0.11;
    ctx.beginPath();
    ctx.moveTo(x, y - 6);
    ctx.lineTo(x, y - 20);
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // 云片松（蓝 / 绿交替）
  const pine = (x, y, s, flip) => {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + 10 * s * flip, y - 30 * s, x - 8 * s * flip, y - 60 * s, x + 6 * s * flip, y - 95 * s);
    ctx.lineWidth = 6 * s;
    ctx.strokeStyle = '#7a4a2e';
    ctx.stroke();
    const pads = [
      [0, -95, 40, '#3a7ec8'],
      [-28, -70, 32, '#3e9a64'],
      [26, -52, 30, '#3a7ec8'],
      [-18, -32, 26, '#3e9a64'],
    ];
    for (const [dx, dy, r, col] of pads) {
      ctx.beginPath();
      ctx.ellipse(x + dx * s * flip, y + dy * s, r * s, r * 0.42 * s, 0, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      outline(2);
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      for (let k = 0; k < 6; k++) {
        ctx.beginPath();
        ctx.arc(x + (dx + (k - 3) * 8) * s * flip, y + (dy - 2) * s, 2.2 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };
  pine(w * 0.1, h * 0.92, 1.25, 1);
  pine(w * 0.92, h * 0.95, 1.1, -1);

  // 樱花枝
  ctx.beginPath();
  ctx.moveTo(w, h * 0.05);
  ctx.quadraticCurveTo(w * 0.86, h * 0.12, w * 0.74, h * 0.08);
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#5b3424';
  ctx.stroke();
  for (let i = 0; i < 22; i++) {
    const t = i / 21;
    const x = w - t * w * 0.28 + Math.sin(i * 2.3) * 14;
    const y = h * (0.06 + 0.06 * Math.sin(t * 3.0)) + Math.cos(i * 1.7) * 12;
    ctx.beginPath();
    ctx.arc(x, y, 7 + (i % 3) * 2, 0, Math.PI * 2);
    ctx.fillStyle = i % 3 === 0 ? '#fbd5df' : '#f4a3b6';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }

  // 朱印
  ctx.fillStyle = '#e2503a';
  ctx.fillRect(w * 0.06, h * 0.08, 26, 34);
  ctx.fillStyle = '#fff3dc';
  ctx.fillRect(w * 0.06 + 6, h * 0.08 + 8, 14, 3);
  ctx.fillRect(w * 0.06 + 6, h * 0.08 + 16, 14, 3);
  risoGrain(ctx, w, h, 0.09, 11);
}

/** 朱砂金笔圈（瞄准环）：outer = 一笔带飞白的朱砂圈，inner = 金点印章圈 */
export function createBrushRingTexture(kind = 'outer') {
  return getOrCreate(`brush_ring_${kind}`, 256, 256, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    ctx.clearRect(0, 0, w, h);
    ctx.lineCap = 'round';
    if (kind === 'outer' || kind === 'white') {
      const brushRGB = kind === 'white' ? '255, 255, 255' : '232, 88, 58';
      const R = 104;
      ctx.strokeStyle = 'rgba(255, 247, 226, 0.9)';
      ctx.lineWidth = 26;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0.2 * Math.PI, 1.92 * Math.PI);
      ctx.stroke();
      const N = 140;
      for (let i = 0; i < N; i++) {
        const t = i / N;
        const a0 = 0.2 * Math.PI + t * 1.72 * Math.PI;
        const a1 = a0 + (1.72 * Math.PI) / N + 0.01;
        const press = Math.sin(t * Math.PI) * 0.75 + 0.25;
        ctx.lineWidth = 6 + press * 11;
        ctx.strokeStyle = `rgba(${brushRGB}, ${0.75 + press * 0.25})`;
        ctx.beginPath();
        ctx.arc(cx, cy, R + Math.sin(t * 9.0) * 1.5, a0, a1);
        ctx.stroke();
      }
      // 飞白
      ctx.strokeStyle = 'rgba(255, 247, 226, 0.55)';
      ctx.lineWidth = 1.4;
      for (let k = 0; k < 4; k++) {
        ctx.beginPath();
        ctx.arc(cx, cy, R - 4 + k * 2.6, 0.5 * Math.PI + k * 0.2, 1.4 * Math.PI + k * 0.15);
        ctx.stroke();
      }
      ctx.strokeStyle = '#22305e';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx, cy, R + 12, 0.25 * Math.PI, 1.85 * Math.PI);
      ctx.stroke();
    } else {
      const R = 84;
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const x = cx + Math.cos(a) * R;
        const y = cy + Math.sin(a) * R;
        ctx.beginPath();
        ctx.arc(x, y, i % 2 === 0 ? 9 : 6, 0, Math.PI * 2);
        ctx.fillStyle = i % 2 === 0 ? '#f2bd45' : '#fff4dc';
        ctx.fill();
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = '#22305e';
        ctx.stroke();
      }
    }
  });
}


/** 冰封屏风的霜花纸 */
export function createFrostVeilTexture() {
  return getOrCreate('frost_veil', 512, 512, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, w * 0.1, w / 2, h / 2, w * 0.75);
    g.addColorStop(0, 'rgba(236, 246, 255, 0.55)');
    g.addColorStop(1, 'rgba(206, 228, 246, 1.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    let s = 3;
    const rnd = () => {
      s = (s * 16807) % 2147483647;
      return s / 2147483647;
    };
    ctx.lineCap = 'round';
    for (let i = 0; i < 46; i++) {
      const x = rnd() * w;
      const y = rnd() * h;
      const r = 8 + rnd() * 22;
      ctx.strokeStyle = `rgba(255,255,255,${0.55 + rnd() * 0.4})`;
      ctx.lineWidth = 1.6 + rnd() * 1.6;
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + rnd() * 0.2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55);
        ctx.lineTo(x + Math.cos(a + 0.5) * r * 0.75, y + Math.sin(a + 0.5) * r * 0.75);
        ctx.stroke();
      }
    }
    ctx.strokeStyle = 'rgba(34, 48, 94, 0.25)';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, w - 12, h - 12);
  });
}

/** 三折戏屏的背景壁画（参考图画风 + 靛蓝墨线） */
export function createLeafMuralTexture(theme = 'bianhe') {
  // 画心底子：每一折按它自己的宋代出处画满（见 src/art/LeafMurals.js）；2 倍分辨率，近景也看得清笔触
  return getOrCreate(`leaf_mural_v2_${theme}`, 1280, 1120, (ctx, w, h) => {
    if (theme === 'bianhe') paintBianheMural(ctx, w, h);
    else if (theme === 'jiguan') paintJiguanMural(ctx, w, h);
    else paintDengshiMural(ctx, w, h);
  });
}

/** 旧版画心底子（留作对照，已不用） */
export function createLeafMuralTextureV1(theme = 'bianhe') {
  return getOrCreate(`leaf_mural_${theme}`, 640, 600, (ctx, w, h) => {
    const INK = '#22305e';
    const line = (lw = 2.5) => {
      ctx.strokeStyle = INK;
      ctx.lineWidth = lw;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
    };
    const hill = (cx, cy, rx, ry, col) => {
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = col;
      ctx.fill();
      line(2.5);
    };
    const cloud = (cx, cy, s) => {
      ctx.beginPath();
      ctx.ellipse(cx, cy, 60 * s, 14 * s, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#fffdf6';
      ctx.fill();
      line(2);
    };
    if (theme === 'bianhe') {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#5aa6e2');
      sky.addColorStop(0.55, '#cfe8f4');
      sky.addColorStop(1, '#eaf5f6');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      // 雪顶远山
      ctx.beginPath();
      ctx.moveTo(w * 0.05, h * 0.62);
      ctx.lineTo(w * 0.3, h * 0.26);
      ctx.lineTo(w * 0.55, h * 0.62);
      ctx.closePath();
      ctx.fillStyle = '#4f8ed0';
      ctx.fill();
      line(2.5);
      ctx.beginPath();
      ctx.moveTo(w * 0.22, h * 0.37);
      ctx.lineTo(w * 0.3, h * 0.26);
      ctx.lineTo(w * 0.38, h * 0.37);
      ctx.lineTo(w * 0.33, h * 0.35);
      ctx.lineTo(w * 0.3, h * 0.39);
      ctx.lineTo(w * 0.27, h * 0.35);
      ctx.closePath();
      ctx.fillStyle = '#fbf8f0';
      ctx.fill();
      line(2);
      cloud(w * 0.7, h * 0.2, 1.4);
      cloud(w * 0.2, h * 0.14, 1.0);
      // 远塔
      for (let k = 0; k < 5; k++) {
        ctx.beginPath();
        ctx.rect(w * 0.76 - 14 + k * 1.5, h * 0.36 + k * 26, 28 - k * 3, 20);
        ctx.fillStyle = k % 2 ? '#e8583a' : '#fbe4a2';
        ctx.fill();
        line(1.6);
      }
      hill(w * 0.72, h * 0.66, w * 0.36, h * 0.16, '#7fcfb0');
      hill(w * 0.2, h * 0.68, w * 0.3, h * 0.12, '#9fdcbc');
      // 河面
      ctx.fillStyle = '#4fb7b4';
      ctx.fillRect(0, h * 0.68, w, h * 0.32);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 14; i++) {
        const x = (i * 97) % w;
        const y = h * 0.72 + ((i * 53) % (h * 0.24));
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + 18, y - 6, x + 36, y);
        ctx.stroke();
      }
      // 小舟
      ctx.beginPath();
      ctx.moveTo(w * 0.42, h * 0.78);
      ctx.quadraticCurveTo(w * 0.48, h * 0.83, w * 0.56, h * 0.78);
      ctx.closePath();
      ctx.fillStyle = '#c0814f';
      ctx.fill();
      line(2);
      // 雪点
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      for (let i = 0; i < 70; i++) {
        ctx.beginPath();
        ctx.arc((i * 131) % w, (i * 71) % (h * 0.7), 2 + (i % 3), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (theme === 'jiguan') {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#fbecc4');
      bg.addColorStop(1, '#d8efe0');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      // 天窗
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.24, w * 0.2, Math.PI, 0);
      ctx.lineTo(w * 0.7, h * 0.36);
      ctx.lineTo(w * 0.3, h * 0.36);
      ctx.closePath();
      ctx.fillStyle = '#6fb2e6';
      ctx.fill();
      line(3);
      // 星图
      ctx.strokeStyle = 'rgba(217, 164, 67, 0.85)';
      ctx.lineWidth = 3;
      for (const r of [w * 0.16, w * 0.26, w * 0.36]) {
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.3, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#22305e';
      for (let i = 0; i < 30; i++) {
        const a = i * 0.83;
        const rr = w * (0.12 + (i % 5) * 0.06);
        ctx.beginPath();
        ctx.arc(w * 0.5 + Math.cos(a) * rr, h * 0.3 + Math.sin(a) * rr * 0.8, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      // 图纸齿轮
      const gear = (cx, cy, r) => {
        ctx.beginPath();
        for (let k = 0; k < 24; k++) {
          const a = (k / 24) * Math.PI * 2;
          const rr = k % 2 ? r : r * 1.14;
          ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
        }
        ctx.closePath();
        ctx.fillStyle = 'rgba(63, 127, 214, 0.35)';
        ctx.fill();
        line(2);
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.35, 0, Math.PI * 2);
        line(2);
      };
      gear(w * 0.18, h * 0.62, 56);
      gear(w * 0.82, h * 0.56, 70);
      gear(w * 0.66, h * 0.8, 40);
      hill(w * 0.3, h * 1.02, w * 0.45, h * 0.16, '#8fd3a8');
      hill(w * 0.8, h * 1.02, w * 0.4, h * 0.13, '#6cc2a6');
    } else {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#1d2a5e');
      sky.addColorStop(0.6, '#3a4a86');
      sky.addColorStop(1, '#7a5a8a');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      ctx.beginPath();
      ctx.arc(w * 0.78, h * 0.18, 46, 0, Math.PI * 2);
      ctx.fillStyle = '#fff1c4';
      ctx.fill();
      line(2.5);
      ctx.fillStyle = 'rgba(255, 246, 214, 0.9)';
      for (let i = 0; i < 60; i++) {
        ctx.beginPath();
        ctx.arc((i * 137) % w, (i * 59) % (h * 0.55), 1.5 + (i % 3), 0, Math.PI * 2);
        ctx.fill();
      }
      // 烟花
      for (const [cx, cy, col] of [
        [w * 0.25, h * 0.2, '#f7d35a'],
        [w * 0.5, h * 0.12, '#f4a3b6'],
        [w * 0.4, h * 0.34, '#8fd8b4'],
      ]) {
        ctx.strokeStyle = col;
        ctx.lineWidth = 3;
        for (let k = 0; k < 14; k++) {
          const a = (k / 14) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a) * 12, cy + Math.sin(a) * 12);
          ctx.lineTo(cx + Math.cos(a) * 42, cy + Math.sin(a) * 42);
          ctx.stroke();
        }
      }
      // 城郭剪影 + 亮窗
      const roofs = [
        [0, 0.66, 0.2],
        [0.18, 0.6, 0.22],
        [0.38, 0.68, 0.2],
        [0.56, 0.58, 0.24],
        [0.78, 0.65, 0.22],
      ];
      for (const [x0, y0, ww] of roofs) {
        ctx.beginPath();
        ctx.rect(w * x0, h * y0, w * ww, h * (1 - y0));
        ctx.fillStyle = '#2a3366';
        ctx.fill();
        line(2);
        ctx.beginPath();
        ctx.moveTo(w * x0 - 12, h * y0);
        ctx.quadraticCurveTo(w * (x0 + ww / 2), h * y0 - 40, w * (x0 + ww) + 12, h * y0);
        ctx.closePath();
        ctx.fillStyle = '#c43f26';
        ctx.fill();
        line(2);
        ctx.fillStyle = '#ffd27a';
        for (let k = 0; k < 4; k++) ctx.fillRect(w * x0 + 14 + k * (w * ww / 4.4), h * y0 + 30, 14, 18);
      }
      // 漂浮天灯
      for (let i = 0; i < 16; i++) {
        const x = (i * 157) % w;
        const y = h * 0.25 + ((i * 89) % (h * 0.4));
        ctx.beginPath();
        ctx.ellipse(x, y, 9, 12, 0, 0, Math.PI * 2);
        ctx.fillStyle = i % 2 ? '#f28a2e' : '#e8583a';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = INK;
        ctx.stroke();
      }
    }
    risoGrain(ctx, w, h, 0.07, theme.length * 13);
  });
}
