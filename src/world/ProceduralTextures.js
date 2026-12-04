import * as THREE from 'three';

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

/** 暖漆木纹与木板接缝 */
export function createWoodTexture(baseHex = '#6c3f28', grainHex = '#4a2817', planks = 6, repeat = [1, 1]) {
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
        // 轻微色差
        ctx.fillStyle = p % 2 === 0 ? 'rgba(255,235,205,0.04)' : 'rgba(20,10,5,0.06)';
        ctx.fillRect(0, y0, w, plankH);

        // 木纹丝
        ctx.strokeStyle = grainHex;
        ctx.globalAlpha = 0.25;
        for (let g = 0; g < 9; g++) {
          const gy = y0 + (g + 0.5) * (plankH / 9);
          ctx.lineWidth = 1 + (g % 2);
          ctx.beginPath();
          ctx.moveTo(0, gy);
          for (let x = 0; x <= w; x += 32) {
            ctx.lineTo(x, gy + Math.sin(x * 0.04 + p * 1.9 + g) * 2.5);
          }
          ctx.stroke();
        }
        ctx.globalAlpha = 1;

        // 板缝
        ctx.fillStyle = 'rgba(20, 12, 8, 0.45)';
        ctx.fillRect(0, y0, w, 2);
      }
    },
    { srgb: true, repeatX: repeat[0], repeatY: repeat[1] }
  );
}

/** 宋代白灰墙宣纸微细粉刷纹理（干净雅致，无圆斑噪点） */
export function createPlasterWallTexture(baseHex = '#e6d8be', accentHex = '#d5c2a0') {
  const key = `plaster_clean_${baseHex}_${accentHex}`;
  return getOrCreate(
    key,
    256,
    256,
    (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, baseHex);
      grad.addColorStop(0.6, baseHex);
      grad.addColorStop(1, accentHex);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // 极细腻横向刷痕与宣纸纤维
      ctx.strokeStyle = 'rgba(130, 108, 82, 0.08)';
      ctx.lineWidth = 1;
      for (let y = 8; y < h; y += 10) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y + ((y % 20 === 0) ? 1 : -1));
        ctx.stroke();
      }
      // 淡雅木质墙裙线
      ctx.fillStyle = 'rgba(92, 56, 34, 0.14)';
      ctx.fillRect(0, h - 18, w, 18);
    },
    { srgb: true, repeatX: 2, repeatY: 1 }
  );
}

/** 青灰釉面宋代筒瓦/板瓦凹凸纹理 */
export function createRoofTileTexture() {
  return getOrCreate(
    'roof_tile',
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#334656';
      ctx.fillRect(0, 0, w, h);
      const cols = 12;
      const colW = w / cols;
      for (let c = 0; c < cols; c++) {
        const x = c * colW;
        const g = ctx.createLinearGradient(x, 0, x + colW, 0);
        g.addColorStop(0, '#22303c');
        g.addColorStop(0.45, '#4b6375');
        g.addColorStop(1, '#22303c');
        ctx.fillStyle = g;
        ctx.fillRect(x, 0, colW, h);
      }
      ctx.strokeStyle = 'rgba(18, 26, 34, 0.55)';
      ctx.lineWidth = 2;
      for (let y = 0; y < h; y += 28) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    },
    { srgb: true, repeatX: 4, repeatY: 1 }
  );
}

/** 十字交叉竹编纹理 */
export function createBambooWeaveTexture() {
  return getOrCreate(
    'bamboo_weave',
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#bd975a';
      ctx.fillRect(0, 0, w, h);
      const step = 16;
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          const even = ((x / step) + (y / step)) % 2 === 0;
          ctx.fillStyle = even ? '#d5b274' : '#9c7840';
          ctx.fillRect(x + 1, y + 1, step - 2, step - 2);
          ctx.fillStyle = 'rgba(65, 42, 18, 0.25)';
          ctx.fillRect(x, y, step, 1.5);
        }
      }
    },
    { srgb: true, repeatX: 2, repeatY: 1 }
  );
}

/** 龙泉/汝窑天青冰裂纹釉面 */
export function createCeladonGlazeTexture() {
  return getOrCreate('celadon_glaze', 256, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#9bd4c4');
    grad.addColorStop(0.55, '#76b3a3');
    grad.addColorStop(1, '#588c7f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 冰裂纹开片金丝铁线
    ctx.strokeStyle = 'rgba(54, 72, 65, 0.34)';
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

/** 宋代《青绿山水》屏风水墨远山孤松画 */
export function createScreenPaintingTexture() {
  return getOrCreate('song_screen', 512, 320, (ctx, w, h) => {
    // 绢本底色
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#e5d4ae');
    bg.addColorStop(1, '#d2bc8e');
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
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.moveTo(peakX - baseW * 0.45, peakY + 55);
      ctx.quadraticCurveTo(peakX, peakY, peakX + baseW * 0.42, peakY + 52);
      ctx.lineTo(peakX, peakY + 80);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    };

    drawMountain(130, 82, 160, '#5a8275', '#2c4c57');
    drawMountain(350, 56, 195, '#4c756c', '#26434d');
    drawMountain(230, 125, 175, '#739988', '#3c615f');

    // 云气留白
    ctx.fillStyle = 'rgba(244, 234, 210, 0.65)';
    ctx.beginPath();
    ctx.ellipse(240, 215, 220, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // 悬崖孤松与墨石
    ctx.fillStyle = '#332922';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, 195);
    ctx.lineTo(85, 218);
    ctx.lineTo(118, h);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#241d18';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(48, 212);
    ctx.quadraticCurveTo(72, 165, 112, 145);
    ctx.stroke();

    // 松针墨团
    ctx.fillStyle = '#2c453a';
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
    ctx.fillStyle = '#b93728';
    ctx.fillRect(w - 42, 24, 18, 28);
  });
}

/** 暖光丝绸灯笼 / 走马灯奔马剪影贴图 */
export function createLanternSilkTexture(variant = 'blossom') {
  return getOrCreate(`lantern_${variant}`, 256, 128, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#ffd478');
    grad.addColorStop(0.5, '#ffebad');
    grad.addColorStop(1, '#f7b44f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    if (variant === 'horse') {
      // 走马灯剪影奔马循环序列
      ctx.fillStyle = '#3a2216';
      for (let i = 0; i < 4; i++) {
        const bx = 28 + i * 64;
        const by = 68 + (i % 2 === 0 ? -4 : 4);
        ctx.save();
        ctx.translate(bx, by);
        // 简练写意剪影马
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
      // 梅枝暗纹
      ctx.strokeStyle = 'rgba(130, 56, 28, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(20, h - 10);
      ctx.quadraticCurveTo(95, 58, 210, 28);
      ctx.stroke();
      ctx.fillStyle = 'rgba(198, 61, 47, 0.65)';
      for (const [fx, fy] of [
        [75, 72],
        [120, 52],
        [165, 42],
        [200, 30],
      ]) {
        ctx.beginPath();
        ctx.arc(fx, fy, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

/** 宋代十二片拼缝革制蹴鞠贴图 */
export function createCujuLeatherTexture() {
  return getOrCreate('cuju_leather', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#cf9456';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#633519';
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
    ctx.fillStyle = '#f2dfc0';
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

/** 精细宋楷/行楷金字黑漆匾额或竖幅酒旗 */
export function createCalligraphyPlaqueTexture(text, vertical = false) {
  const key = `plaque_${text}_${vertical ? 'v' : 'h'}`;
  const width = vertical ? 160 : 512;
  const height = vertical ? 384 : 192;
  return getOrCreate(key, width, height, (ctx, w, h) => {
    ctx.fillStyle = vertical ? '#9e3326' : '#211914';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#d9a136';
    ctx.lineWidth = vertical ? 8 : 12;
    ctx.strokeRect(10, 10, w - 20, h - 20);

    ctx.fillStyle = vertical ? '#f7e9cb' : '#f4cf6a';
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

    // 淡金外光晕
    const aura = ctx.createRadialGradient(cx, cy, 8, cx, cy, 78);
    aura.addColorStop(0, 'rgba(255, 224, 148, 0.36)');
    aura.addColorStop(1, 'rgba(255, 224, 148, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#ffdf88';
    ctx.fillStyle = '#ffdf88';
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
 * 剧场另外三折屏风的宋代绢本工笔背景画卷：
 * - 'bianhe' : 靛青霜夜汴河远山、孤月光晕、寒柳剪影
 * - 'jiguan' : 翠玉赭石水运仪象图、星宿天枢暗纹、祥云
 * - 'dengshi': 黛紫夜汴京叠檐剪影、星火点尘、花灯云纹
 */
export function createTheatricalScrollBackdropTexture(theme = 'bianhe') {
  return getOrCreate(`scroll_bg_${theme}`, 512, 512, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    if (theme === 'bianhe') {
      grad.addColorStop(0, '#101d30');
      grad.addColorStop(0.55, '#1d324d');
      grad.addColorStop(1, '#29425c');
    } else if (theme === 'jiguan') {
      grad.addColorStop(0, '#162928');
      grad.addColorStop(0.55, '#213b36');
      grad.addColorStop(1, '#364438');
    } else {
      grad.addColorStop(0, '#161229');
      grad.addColorStop(0.55, '#261b3d');
      grad.addColorStop(1, '#3b243e');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 淡雅绢本横纹纤维
    ctx.strokeStyle = 'rgba(255, 240, 210, 0.04)';
    ctx.lineWidth = 1;
    for (let y = 6; y < h; y += 8) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    if (theme === 'bianhe') {
      // 寒月晕染
      const moonGrad = ctx.createRadialGradient(w * 0.72, h * 0.24, 12, w * 0.72, h * 0.24, 110);
      moonGrad.addColorStop(0, 'rgba(245, 232, 196, 0.75)');
      moonGrad.addColorStop(0.35, 'rgba(180, 212, 245, 0.22)');
      moonGrad.addColorStop(1, 'rgba(180, 212, 245, 0)');
      ctx.fillStyle = moonGrad;
      ctx.fillRect(0, 0, w, h);

      // 远山雪峰剪影
      ctx.fillStyle = 'rgba(18, 30, 48, 0.75)';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, h * 0.66);
      ctx.quadraticCurveTo(w * 0.22, h * 0.48, w * 0.45, h * 0.68);
      ctx.quadraticCurveTo(w * 0.72, h * 0.50, w, h * 0.65);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // 岸边寒柳枝条
      ctx.strokeStyle = 'rgba(16, 26, 40, 0.65)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(42, h * 0.8);
      ctx.quadraticCurveTo(78, h * 0.56, 130, h * 0.5);
      ctx.stroke();
    } else if (theme === 'jiguan') {
      // 淡金水运仪象天球暗纹
      ctx.strokeStyle = 'rgba(227, 168, 50, 0.22)';
      ctx.lineWidth = 2.5;
      for (const r of [90, 142, 195]) {
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.36, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(139, 199, 182, 0.16)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(w * 0.5, h * 0.36);
        ctx.lineTo(w * 0.5 + Math.cos(ang) * 195, h * 0.36 + Math.sin(ang) * 195);
        ctx.stroke();
      }
      // 底部墨绿青绿山水山峦
      ctx.fillStyle = 'rgba(32, 62, 54, 0.78)';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.quadraticCurveTo(w * 0.28, h * 0.68, w * 0.56, h * 0.84);
      ctx.quadraticCurveTo(w * 0.82, h * 0.66, w, h * 0.82);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    } else {
      // 汴京城楼飞檐剪影与漫天星火
      ctx.fillStyle = 'rgba(18, 13, 30, 0.82)';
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
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 210, 110, 0.45)' : 'rgba(255, 240, 200, 0.25)';
        ctx.beginPath();
        ctx.arc(sx, sy, (i % 3) + 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}
