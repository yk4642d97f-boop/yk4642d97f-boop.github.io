import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { buildFanlouWorld } from './world/FanlouBuilder.js';
import { GameEngine } from './game/GameEngine.js';
import { InkPrintShader, NormalDepthPass, tagFxLayers } from './art/InkPrintPass.js';
import { LightPool } from './art/LightPool.js';
import { updateKitTime } from './art/ClayKit.js';
import { updateClayUniforms } from './world/ClayMaterial.js';
import { TheaterScript } from './theater/TheaterScript.js';
import { SongAudio } from './audio/SongAudio.js';
import { WordlessGuide } from './ui/WordlessGuide.js';

const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const MAX_PIXEL_RATIO = Math.min(window.devicePixelRatio || 1, 1.6);
let pixelRatio = MAX_PIXEL_RATIO;
renderer.setPixelRatio(pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
// Neutral 色调映射比 ACES 更能保住黏土与绢本设色的饱和度
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbfe2ef);
scene.fog = new THREE.FogExp2(0xd6ebf3, 0.0042);

const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.5, 260);
camera.position.set(3.2, 10.6, 34.5);
camera.layers.enable(2);

const fanlouRefs = buildFanlouWorld(scene, scene);

// 成片管线：法线深度预渲染 -> 场景 -> 半分辨率灯火辉光 -> 色调映射 -> 绘本墨线 × 孔版颗粒
const composer = new EffectComposer(
  renderer,
  new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
);
composer.setPixelRatio(pixelRatio);
composer.setSize(window.innerWidth, window.innerHeight);
const normalDepthPass = new NormalDepthPass(scene, camera);
composer.addPass(normalDepthPass);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(Math.floor(window.innerWidth * 0.5), Math.floor(window.innerHeight * 0.5)),
  0.26,
  0.55,
  0.9
);
// 辉光入口消毒：任何 NaN / Inf 像素在这里归零。否则一个坏像素会被五级模糊链放大成大半屏的黑块（开场"黑白闪"）
{
  const hp = bloomPass.materialHighPassFilter;
  hp.fragmentShader = hp.fragmentShader.replace(
    'vec4 texel = texture2D( tDiffuse, vUv );',
    'vec4 texel = min( max( texture2D( tDiffuse, vUv ), vec4( 0.0 ) ), vec4( 64.0 ) );'
  );
  hp.needsUpdate = true;
}
composer.addPass(bloomPass);
composer.addPass(new OutputPass());
const inkPass = new ShaderPass(InkPrintShader);
inkPass.uniforms.tNormal.value = normalDepthPass.target.texture;
inkPass.uniforms.tDepth.value = normalDepthPass.target.depthTexture;
inkPass.uniforms.cameraNear.value = camera.near;
inkPass.uniforms.cameraFar.value = camera.far;
composer.addPass(inkPass);

function syncInkResolution() {
  const w = Math.floor(window.innerWidth * pixelRatio);
  const h = Math.floor(window.innerHeight * pixelRatio);
  inkPass.uniforms.uResolution.value.set(w, h);
  inkPass.uniforms.uLineScale.value = THREE.MathUtils.clamp(h / 820, 1.0, 2.4);
}
syncInkResolution();

const hud = document.getElementById('hud');
const floorRail = document.getElementById('floor-rail');
const theaterHud = document.getElementById('theater-hud');
const audienceCountEl = document.getElementById('audience-count');
const comboStampEl = document.getElementById('combo-stamp');
const theaterGuideStripEl = document.getElementById('theater-guide-strip');
const guideScrollRootEl = document.getElementById('guide-scroll-root');
const commentaryFeed = document.getElementById('commentary-feed');
const titleOverlay = document.getElementById('title-overlay');
const endingOverlay = document.getElementById('ending-overlay');

const tempValEl = document.getElementById('temp-value');
const tempBarEl = document.getElementById('temp-bar-fill');
const floorDots = [...document.querySelectorAll('.floor-dot')];
const leafBadges = [...document.querySelectorAll('.leaf-badge')];
let lastHudTemp = -1;
let lastHudAudience = -1;

const audio = new SongAudio();
const theaterScript = new TheaterScript();

let commentTimeout = null;
function pushCommentBubble({ speaker, text }) {
  commentaryFeed.innerHTML = '';
  const el = document.createElement('div');
  el.className = 'comment-bubble';
  el.innerHTML = `<span class="speaker">${speaker}·</span>${text}`;
  commentaryFeed.appendChild(el);
  if (commentTimeout) clearTimeout(commentTimeout);
  commentTimeout = setTimeout(() => {
    if (el.parentNode) el.remove();
  }, 4200);
}

let autoGuideShown = false;
const wordlessGuide = new WordlessGuide({
  modalRoot: guideScrollRootEl,
  stripEl: theaterGuideStripEl,
  onPauseChange: (paused) => engine?.setGuidePaused(paused),
  onPingStep: () => engine?.pingActiveStep(),
});

const engine = new GameEngine(scene, fanlouRefs, {
  onAudio: (kind, param) => audio.play(kind, param),
  onEnsembleTick: (dt, tier, active) => audio.updateEnsemble(dt, tier, active),
  onIntroDone: () => {
    // 不再一开局就弹图解卷轴：引导全在戏台上（光、声、看客的眼、手影），卷轴只在右上角按钮里备查
    hud.classList.remove('hidden');
    commentaryFeed.classList.remove('hidden');
    autoGuideShown = true;
  },
  onTheaterEntered: () => {
    floorRail.classList.add('hidden');
    theaterHud.classList.remove('hidden');
    wordlessGuide.setTheaterUnlocked(true, engine.theaterWave >= 2);
    wordlessGuide.hideTheaterStrip();
  },
  onDirectorUsed: () => {},
  onComboChange: (combo) => {
    if (combo >= 1) {
      comboStampEl.textContent = combo === 1 ? '破框傳菜！' : `破框連擊 ×${combo}！`;
      comboStampEl.classList.remove('hidden');
      comboStampEl.style.animation = 'none';
      void comboStampEl.offsetWidth;
      comboStampEl.style.animation = '';
    } else {
      comboStampEl.classList.add('hidden');
    }
  },
  onCommentaryEvent: (ctx) => {
    const msg = theaterScript.getReaction(ctx);
    pushCommentBubble(msg);
  },
  onHudUpdate: ({ temp, floor, hostFloor, inTheater, audience, maxAudience, leafStates, theaterGuidance }) => {
    if (temp !== lastHudTemp) {
      lastHudTemp = temp;
      tempValEl.textContent = `${temp}°`;
      tempValEl.classList.toggle('cold', temp < 45);
      tempBarEl.style.width = `${temp}%`;
      tempBarEl.classList.toggle('cold', temp < 45);
    }

    for (const dot of floorDots) {
      const f = Number(dot.dataset.floor);
      dot.classList.toggle('active', f === floor);
      dot.classList.toggle('cleared', f < floor);
      dot.classList.toggle('host-here', f === hostFloor && f !== floor);
    }

    if (inTheater && leafStates) {
      if (audience !== lastHudAudience) {
        lastHudAudience = audience;
        audienceCountEl.textContent = `${audience} / ${maxAudience}`;
      }
      for (const badge of leafBadges) {
        const st = leafStates[badge.dataset.leaf];
        if (!st) continue;
        badge.classList.toggle('lit', st.revived);
        badge.classList.toggle('locked', !st.unlocked);
        badge.classList.toggle('current', st.current);
      }
      wordlessGuide.setTheaterUnlocked(true, engine.theaterWave >= 2);
      wordlessGuide.hideTheaterStrip();
    }
  },
  onChongping: () => {
    // 重屏：戏台定格成画，HUD 一并收起，只留旁白
    hud.classList.add('hidden');
    wordlessGuide.hideTheaterStrip();
    wordlessGuide.close();
  },
  onFinish: (stats) => {
    wordlessGuide.hideTheaterStrip();
    const res = theaterScript.buildGrandEnding(stats);
    document.getElementById('ending-seal').innerText = res.seal;
    document.getElementById('ending-title').textContent = res.title;
    document.getElementById('ending-story').textContent = res.story;
    document.getElementById('ending-poem').textContent = res.poem;
    document.getElementById('ending-stats').innerHTML = `
      <div class="ending-stat-box">送达菜温<strong>${stats.temp}°C</strong></div>
      <div class="ending-stat-box">满座看客<strong>${stats.audience} 人</strong></div>
      <div class="ending-stat-box">最高连破<strong>×${stats.maxCombo}</strong></div>
      <div class="ending-stat-box">总耗时<strong>${stats.elapsed} 秒</strong></div>
    `;
    setTimeout(() => {
      endingOverlay.classList.remove('hidden');
    }, 950);
  },
});

// 特效类物体（粒子 / 光晕 / 拾取盒 / 透明特效）不参与描边与 AO
tagFxLayers(scene);
engine.raycaster.layers.enableAll();

// 恒定灯池：灯数永远不变，着色器永不因开关灯 / 分组显隐而当场重编（转场卡顿的根因）
const lightPool = new LightPool(scene, { pointSlots: 12, spotSlots: 1 });
engine.lightPool = lightPool;
lightPool.adopt();

function beginAdventure() {
  titleOverlay.classList.add('hidden');
  theaterHud.classList.add('hidden');
  floorRail.classList.remove('hidden');
  comboStampEl.classList.add('hidden');
  wordlessGuide.hideTheaterStrip();
  wordlessGuide.setTheaterUnlocked(false);
  wordlessGuide.close();
  audio.play('bulletEnter');
  engine.startIntro();
}

function restartAll() {
  endingOverlay.classList.add('hidden');
  hud.classList.remove('hidden');
  commentaryFeed.classList.remove('hidden');
  theaterHud.classList.add('hidden');
  floorRail.classList.remove('hidden');
  comboStampEl.classList.add('hidden');
  wordlessGuide.hideTheaterStrip();
  wordlessGuide.setTheaterUnlocked(false);
  wordlessGuide.close();
  engine.resetGame('playing');
}

document.getElementById('btn-start').addEventListener('click', beginAdventure);
document.getElementById('btn-guide').addEventListener('click', () => {
  const focusTabMap = { 'leaf-fanlou': 0, 'leaf-bianhe': 1, 'leaf-jiguan': 2, 'leaf-dengshi': 3 };
  const tab = engine.isInTheater() ? (focusTabMap[engine.activeTheaterFocus] ?? 1) : 0;
  wordlessGuide.toggle(tab);
});
document.getElementById('btn-title-guide').addEventListener('click', () => {
  wordlessGuide.toggle(0);
});
const LEAF_TO_TAB = { 'leaf-fanlou': 0, 'leaf-bianhe': 1, 'leaf-jiguan': 2, 'leaf-dengshi': 3 };
for (const badge of leafBadges) {
  badge.addEventListener('click', () => {
    if (badge.classList.contains('locked')) return;
    const leafId = badge.dataset.leaf;
    engine.setTheaterFocus(leafId);
    wordlessGuide.open(LEAF_TO_TAB[leafId] ?? 1);
  });
}
document.getElementById('btn-restart').addEventListener('click', restartAll);
document.getElementById('btn-replay').addEventListener('click', restartAll);
document.getElementById('btn-ending-close').addEventListener('click', () => {
  endingOverlay.classList.add('hidden');
});

const muteBtn = document.getElementById('btn-mute');
muteBtn.addEventListener('click', () => {
  audio.setMuted(!audio.muted);
  muteBtn.classList.toggle('muted', audio.muted);
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Tab') e.preventDefault();
  if (e.repeat && (e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp' || e.code === 'KeyJ' || e.code === 'KeyQ' || e.code === 'KeyE' || e.code === 'KeyF' || e.code === 'Tab')) {
    e.preventDefault();
    return;
  }
  if (e.code === 'Escape' && wordlessGuide.isOpen) {
    wordlessGuide.close();
    return;
  }
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  if (e.code === 'Space') {
    if (wordlessGuide.isOpen) {
      wordlessGuide.close();
      return;
    }
    if (engine.state === 'title') {
      beginAdventure();
      return;
    }
  }
  engine.onKeyDown(e.code);
});

window.addEventListener('keyup', (e) => {
  engine.onKeyUp(e.code);
});

window.addEventListener('blur', () => {
  engine.releaseAllInputs?.();
});

canvas.addEventListener('pointermove', (e) => {
  const rect = canvas.getBoundingClientRect();
  const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  const ndcY = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
  engine.updateMouseWorld(ndcX, ndcY, camera);
});

canvas.addEventListener('pointerdown', (e) => {
  if (e.button === 0 || e.button === 2) {
    const rect = canvas.getBoundingClientRect();
    const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    engine.updateMouseWorld(ndcX, ndcY, camera);
    engine.onPointerDown(e.button);
  }
});

window.addEventListener('pointerup', (e) => {
  engine.onPointerUp(e.button);
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
// 滚轮：影人进退（贴画 / 靠灯）
canvas.addEventListener(
  'wheel',
  (e) => {
    if (engine.isInTheater() || engine.state === 'chongping') e.preventDefault();
    engine.onWheel?.(e.deltaY);
  },
  { passive: false }
);

function applySize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(w, h);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(w, h);
  bloomPass.resolution.set(Math.floor(w * 0.5), Math.floor(h * 0.5));
  syncInkResolution();
}
window.addEventListener('resize', applySize);

/**
 * 预热：把全剧每一个材质 × 每一条渲染路径（主渲染 / 墨线法线预渲染 / 阴影深度 / 实例化 / 后期）都在加载时编译完。
 * 做法：临时把所有隐藏物体显出来、关掉视锥裁剪、打开所有后期 pass，离屏完整渲染一帧（不上屏），再原样还原。
 * 灯数由灯池固定，所以这里编译出的程序就是游戏全程会用到的程序——揭幕、救活、飞龙、书房都不会再临时编译。
 * 打磨层装好自己的粒子 / 后期后会再调一次（window.__FANLOU_WARMUP__）。
 */
function warmupEverything() {
  const restoreVis = [];
  const restoreCull = [];
  scene.traverse((o) => {
    // 透明 + 双面的薄片（指示圈、光晕、水面、霜纸）：three 默认拆成"先背后正"两遍画，且每遍都把材质标脏，
    // 每帧白白重走几十次着色器选择。薄片没有自遮挡，一遍画完即可。
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      if (m && m.transparent && m.side === THREE.DoubleSide && !m.userData?.keepTwoPass) m.forceSinglePass = true;
    }
    if (o.userData?.poolLogical) return; // 逻辑灯永远不进渲染灯表
    if (!o.visible) {
      restoreVis.push(o);
      o.visible = true;
    }
    if (o.frustumCulled) {
      restoreCull.push(o);
      o.frustumCulled = false;
    }
  });
  const passStates = composer.passes.map((p) => p.enabled);
  for (const p of composer.passes) p.enabled = true;
  const prevToScreen = composer.renderToScreen;
  composer.renderToScreen = false;
  const t0 = performance.now();
  try {
    scene.updateMatrixWorld(true);
    lightPool.update(camera, 0);
    renderer.compile(scene, camera);
    composer.render(0);
    // 上屏变体：最后一道后期直接画到画布（输出 sRGB）时是另一个着色器变体，离屏渲染编不到它，这里单独编一次
    renderer.setRenderTarget(null);
    for (const p of composer.passes) {
      const quadMesh = p._fsQuad?._mesh || p.fsQuad?._mesh;
      if (quadMesh) renderer.compile(quadMesh, camera);
    }
  } catch (err) {
    console.warn('[warmup]', err);
  }
  composer.renderToScreen = prevToScreen;
  composer.passes.forEach((p, i) => {
    p.enabled = passStates[i];
  });
  for (const o of restoreCull) o.frustumCulled = true;
  for (const o of restoreVis) o.visible = false;
  // dt = 0：按当前波次立即同步屏风显隐（不传 dt 会让展开进度变成 NaN，那扇屏风就再也展不开）
  engine.syncLeafVisibility?.(0);
  return Math.round(performance.now() - t0);
}
warmupEverything();
window.__FANLOU_WARMUP__ = warmupEverything;

// 暴露只读调试句柄以便浏览器内端到端检验（非游玩路径）
window.__FANLOU_ENGINE__ = engine;
window.__FANLOU_DEBUG__ = { renderer, composer, inkPass, camera, scene, lightPool, getPixelRatio: () => pixelRatio };

const qaStage = new URLSearchParams(window.location.search).get('qa');
/**
 * 调试入口（不在游玩路径上）：
 *   play / reveal       序幕
 *   wave1               揭幕后，祥云已挂上影戏灯
 *   moon                汴河冰已化，菜漂在水上
 *   wave2 | ch2         汴河已活、虹桥影人在手，机关坊还排在最右（要排屏）
 *   wheel               水已通进机关坊，附身影戏灯、虹桥在手（对轮）
 *   ch3                 机关坊已活、木人在手（敲锣）
 *   dragon              锣已响、灯已明、菜在龙睛边
 *   finale              直通终局
 */
const qa = {
  finishCut() {
    const sp = engine.shadowPlay;
    if (sp.acquireFx && !sp.acquireFx.done) {
      sp.acquireFx.done = true;
      sp.fly.visible = false;
      sp.acquire(sp.acquireFx.id);
    }
  },
  toTheater() {
    engine.resetGame('playing');
    engine._startPullbackReveal();
    engine.revealTimer = 3.2;
    engine.update(0.016, camera);
    engine.stage.cloudCut = true;
    engine.revealCutTimer = 0;
    engine.cloudPanel.material.opacity = 0.16;
    engine.shadowPlay.acquire('cloud');
  },
  /** 菜直接落进月洞里那幅画（汴河还收在画里） */
  intoWindow() {
    const mw = engine.moonWindow;
    if (mw.state === 'off') mw.begin();
    if (mw.state === 'idle') {
      mw.state = 'inside';
      mw.t = 0;
      mw.dishIn = true;
      mw.entry.liveTarget = 1;
      engine._onDishIntoPainting();
    }
  },
  /** 画直接提出来、排进屏风（三扇变四扇） */
  pullOut() {
    qa.intoWindow();
    const mw = engine.moonWindow;
    if (mw.state !== 'done') {
      engine.screenSystem.setGapOpen(true, engine.theaterWave);
      engine._onPaintingInserted();
      mw.state = 'done';
      mw.inserted = true;
      engine.portals.setOverride(null, null);
      mw.entry.reveal = 0;
      mw.entry.group.visible = false;
      mw.slotFrame.visible = false;
      if (engine.lightPool) engine.lightPool.focusPoints = [];
    }
    engine.screenSystem.syncLayoutTargets(engine.theaterWave, true);
  },
  /** 春暖 / 冬寒两块匾直接对调 */
  swapPlaques() {
    qa.pullOut();
    const pl = engine.plaques;
    if (!pl.swapped) {
      pl._hangAt('spring', 'leaf-bianhe');
      pl._hangAt('winter', 'leaf-fanlou');
      pl.swapped = true;
      pl.state = 'done';
      engine._onPlaquesSwapped();
    }
  },
  reviveBianhe() {
    qa.swapPlaques();
    const boat = engine.vessels.find((v) => v.id === 'bianhe-boat');
    if (boat) engine._thawSailBoat(boat);
    engine._reviveLeaf('leaf-bianhe');
    qa.finishCut();
    engine.screenSystem.syncLayoutTargets(2, true);
  },
  /** 机关坊排到汴河右手边，再把两扇之间的合页折起来（河掉头往右流） */
  linkWater() {
    const ss = engine.screenSystem;
    if (ss.neighborOf('leaf-bianhe', 1, 2) !== 'leaf-jiguan') {
      ss.swapSlots(ss.getSlotIndex('leaf-dengshi'), ss.getSlotIndex('leaf-jiguan'), 2);
    }
    const h = ss.hingeBetween('leaf-bianhe', 'leaf-jiguan');
    ss.foldEnabled = true;
    if (h >= 0 && !ss.hinges[h]) ss.toggleHinge(h, 2);
    ss.hingeFoldT[h] = 1;
    ss.syncLayoutTargets(2, true);
    engine.stage.riverFlow = 1;
    engine.update(0.016, camera);
  },
  reviveJiguan() {
    engine._onWheelComplete();
    const jg = engine.leavesMap['leaf-jiguan'];
    jg.chimeActivated = true;
    engine._checkJiguanCoreUnlock(jg);
    engine._reviveLeaf('leaf-jiguan');
    qa.finishCut();
  },
  holdLamp(puppet, lx, ly, leafId) {
    engine.currentHostId = 'rig-shadowlamp';
    const sp = engine.shadowPlay;
    if (puppet) sp.setActive(puppet);
    sp.state.swap = 1;
    if (leafId) {
      const w = engine.screenSystem.leafToWorld(leafId, lx, ly, 0);
      sp.setTarget(w.x, w.y);
      sp.state.sx = w.x;
      sp.state.sy = w.y;
      const lamp = engine.vessels.find((v) => v.id === 'rig-shadowlamp');
      if (lamp) lamp.wx = w.x;
    }
  },
  dishTo(leafId, x, y) {
    Object.assign(engine.dish, { leafId, x, y, vx: 0, vy: 0, onHostId: null, onShadow: false, underwater: false });
  },
};
if (qaStage) {
  titleOverlay.classList.add('hidden');
  hud.classList.remove('hidden');
  commentaryFeed.classList.remove('hidden');
  if (qaStage === 'play') {
    engine.resetGame('playing');
  } else if (qaStage === 'reveal') {
    engine.resetGame('playing');
    engine.dish.x = 8.7;
    engine.dish.y = 15.6;
  } else if (qaStage === 'wave1' || qaStage === 'window') {
    qa.toTheater();
  } else if (qaStage === 'ring') {
    qa.toTheater();
    qa.intoWindow();
  } else if (qaStage === 'plaque') {
    qa.toTheater();
    qa.pullOut();
  } else if (qaStage === 'moon') {
    qa.toTheater();
    qa.swapPlaques();
    const boat = engine.vessels.find((v) => v.id === 'bianhe-boat');
    if (boat) engine._thawSailBoat(boat);
    qa.dishTo('leaf-bianhe', -6.8, 3.95);
  } else if (qaStage === 'fold') {
    qa.toTheater();
    qa.reviveBianhe();
    const ss = engine.screenSystem;
    ss.swapSlots(ss.getSlotIndex('leaf-dengshi'), ss.getSlotIndex('leaf-jiguan'), 2);
    ss.syncLayoutTargets(2, true);
  } else if (qaStage === 'wave2' || qaStage === 'ch2' || qaStage === 'shadow') {
    qa.toTheater();
    qa.reviveBianhe();
    qa.holdLamp('bridge', 0, 12, 'leaf-bianhe');
  } else if (qaStage === 'wheel') {
    qa.toTheater();
    qa.reviveBianhe();
    qa.linkWater();
    qa.holdLamp('bridge', -6.5, 12.5, 'leaf-jiguan');
  } else if (qaStage === 'ch3') {
    qa.toTheater();
    qa.reviveBianhe();
    qa.linkWater();
    qa.reviveJiguan();
    qa.holdLamp('figure', -7.5, 12.5, 'leaf-dengshi');
  } else if (qaStage === 'dragon') {
    qa.toTheater();
    qa.reviveBianhe();
    qa.linkWater();
    qa.reviveJiguan();
    engine._onGongHit({ speed: 10 });
    const dl = engine.leavesMap['leaf-dengshi'];
    for (const fl of dl.fishLanterns) engine._completeLanternIgnition(fl);
    const eye = dl.dragonEyeLocal;
    qa.holdLamp('cloud', eye.lx - 2.2, eye.ly - 0.8, 'leaf-dengshi');
    qa.dishTo('leaf-dengshi', eye.lx - 2.2, eye.ly + 1.2);
  } else if (qaStage === 'finale') {
    qa.toTheater();
    qa.reviveBianhe();
    qa.linkWater();
    qa.reviveJiguan();
    engine._onGongHit({ speed: 10 });
    engine._reviveLeaf('leaf-dengshi');
    qa.finishCut();
  }
}
window.__FANLOU_QA__ = qa;

// 自适应分辨率：按 2 秒窗口的帧间隔"中位数"判断，偶发尖峰（加载、截帧）不算数；
// 连续两个窗口吃紧才降一档；要升回去，得连续三个窗口都有明显余量（每次切换都要重建全部渲染目标，本身就会顿一下，绝不能来回抖）
const perf = { gaps: [], work: [], t: 0, cooldown: 4, bad: 0, good: 0 };
function adaptQuality(rawDt, workMs) {
  perf.gaps.push(rawDt);
  perf.work.push(workMs);
  perf.t += rawDt;
  perf.cooldown -= rawDt;
  if (perf.t < 2.0) return;
  const gaps = perf.gaps.sort((a, b) => a - b);
  const work = perf.work.sort((a, b) => a - b);
  const medianGap = gaps[Math.floor(gaps.length * 0.5)];
  const workP90 = work[Math.floor(work.length * 0.9)];
  perf.gaps.length = 0;
  perf.work.length = 0;
  perf.t = 0;
  if (medianGap > 0.0185) {
    perf.bad += 1;
    perf.good = 0;
  } else if (medianGap < 0.0176 && workP90 < 7.5) {
    perf.good += 1;
    perf.bad = 0;
  } else {
    perf.bad = 0;
    perf.good = 0;
  }
  if (perf.cooldown > 0) return;
  if (perf.bad >= 2 && pixelRatio > 0.85) {
    pixelRatio = Math.max(0.85, pixelRatio - 0.15);
    perf.cooldown = 6;
    perf.bad = 0;
    applySize();
  } else if (perf.good >= 3 && pixelRatio < MAX_PIXEL_RATIO - 0.01) {
    pixelRatio = Math.min(MAX_PIXEL_RATIO, pixelRatio + 0.1);
    perf.cooldown = 10;
    perf.good = 0;
    applySize();
  }
}

let prevTime = performance.now();
let lastWorkMs = 8;
function animate(now) {
  requestAnimationFrame(animate);
  const rawDt = Math.max(0, (now - prevTime) / 1000);
  prevTime = now;
  const dt = Math.min(rawDt, 0.05);
  if (rawDt < 0.25) adaptQuality(rawDt, lastWorkMs);
  const workStart = performance.now();

  engine.update(dt, camera);
  // 辉光门槛随场景走：樊楼夜里低一点（灯笼要晕开）；戏台上灯一亮、画纸本身就亮——门槛抬高，只让真正发光的东西晕开
  //（否则整扇画蒙一层雾：影子、墨线都被洗白，机关坊那种浅底的画尤其明显）
  {
    const st = engine.state;
    const onStage = engine.isInTheater() || st === 'reveal' || st === 'dragon' || st === 'finale' || st === 'chongping' || st === 'ending';
    const want = onStage ? 1.32 : 0.95;
    bloomPass.threshold += (want - bloomPass.threshold) * Math.min(1, dt * 2.5);
  }
  updateClayUniforms(engine.elapsed);
  updateKitTime(engine.elapsed);

  const u = inkPass.uniforms;
  u.uInkMix.value = engine.inkMix;
  u.uTime.value = engine.elapsed;
  u.uHeatNorm.value = engine.dish.temp / 100;
  u.uRippleCenter.value.copy(engine.rippleCenter);
  u.uBorderFlash.value = engine.borderFlash;
  u.uStageWarmth.value = engine.stageWarmth;
  u.uLineStrength.value = engine.inkLineStrength ?? 1;

  // 每帧只做一次全场景矩阵更新：法线预渲染、主渲染、阴影都复用它（原先每个 render 调用各算一遍）
  scene.updateMatrixWorld();
  lightPool.update(camera, dt);
  scene.matrixWorldAutoUpdate = false;
  try {
    // 画中画：先把每柄团扇里的那一折画进它自己的渲染目标，主渲染再把扇面贴出来
    engine.portals?.render(renderer, scene, camera);
    composer.render(dt);
  } finally {
    scene.matrixWorldAutoUpdate = true;
  }
  lastWorkMs = performance.now() - workStart;

  // 重屏：终局最后一帧渲染完后立刻拷成贴图（同一帧内，绘图缓冲尚未交换），交给书房屏风
  if (engine.wantFrameCapture) {
    engine.wantFrameCapture = false;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    if (captureTex) captureTex.dispose();
    // 保持线性 RGBA8：sRGB 内部格式无法从画布帧缓冲 copyTexSubImage（WebGL2 规定），解码交给书房屏风的着色器
    captureTex = new THREE.FramebufferTexture(size.x, size.y);
    renderer.copyFramebufferToTexture(captureTex);
    engine.collectFinaleSlots?.(camera);
    engine.beginChongping(captureTex, camera);
  }
}
let captureTex = null;
requestAnimationFrame(animate);
