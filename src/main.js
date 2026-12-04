import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { buildFanlouWorld } from './world/FanlouBuilder.js';
import { GameEngine } from './game/GameEngine.js';
import { InkPrintShader, NormalDepthPass, tagFxLayers } from './art/InkPrintPass.js';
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
    hud.classList.remove('hidden');
    commentaryFeed.classList.remove('hidden');
    if (!autoGuideShown && !new URLSearchParams(window.location.search).get('qa')) {
      autoGuideShown = true;
      wordlessGuide.open(0);
    }
  },
  onTheaterEntered: () => {
    floorRail.classList.add('hidden');
    theaterHud.classList.remove('hidden');
    wordlessGuide.setTheaterUnlocked(true, engine.theaterWave >= 2);
    wordlessGuide.showTheaterStrip();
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
      if (engine.state === 'finale' || engine.state === 'ending') {
        wordlessGuide.hideTheaterStrip();
      } else {
        wordlessGuide.syncTheaterStrip(theaterGuidance);
      }
    }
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
  if (e.repeat && (e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp' || e.code === 'KeyJ')) {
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

// 预热编译全剧场所有 Shader，彻底消除揭晓大剧场瞬间卡顿
engine.grandTheater.root.visible = true;
for (const leaf of engine.screenSystem.leaves.values()) leaf.leafGroup.visible = true;
renderer.compile(scene, camera);
engine.grandTheater.root.visible = false;
engine.syncLeafVisibility?.();

// 暴露只读调试句柄以便浏览器内端到端检验（非游玩路径）
window.__FANLOU_ENGINE__ = engine;
window.__FANLOU_DEBUG__ = { renderer, composer, inkPass, camera, scene, getPixelRatio: () => pixelRatio };

const qaStage = new URLSearchParams(window.location.search).get('qa');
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
  } else if (qaStage === 'wave1') {
    engine.resetGame('playing');
    engine._startPullbackReveal();
    engine.revealTimer = 3.2;
    engine.update(0.016, camera);
  } else if (qaStage === 'wave2') {
    engine.resetGame('playing');
    engine._startPullbackReveal();
    engine.revealTimer = 3.2;
    engine.update(0.016, camera);
    const curtain = engine.vessels.find((v) => v.id === 'rig-curtain');
    if (curtain) curtain.wx = -12.8;
    const boat = engine.vessels.find((v) => v.id === 'bianhe-boat');
    if (boat) engine._thawSailBoat(boat);
    engine._unlockBianheBridge();
    engine._reviveLeaf('leaf-bianhe');
    engine.wave2DrumAwakened = true;
    engine.screenSystem.toggleHinge(0, 2);
    engine.dish.leafId = 'leaf-fanlou';
    engine.dish.x = 11.4;
    engine.dish.y = 9.0;
    engine.dish.vx = 10.0;
    engine.dish.vy = 5.0;
    engine.dish.onHostId = null;
  } else if (qaStage === 'finale') {
    engine.resetGame('playing');
    engine._startPullbackReveal();
    engine.revealTimer = 3.2;
    engine.update(0.016, camera);
    const curtain = engine.vessels.find((v) => v.id === 'rig-curtain');
    if (curtain) curtain.wx = -12.8;
    const boat = engine.vessels.find((v) => v.id === 'bianhe-boat');
    if (boat) engine._thawSailBoat(boat);
    engine._unlockBianheBridge();
    engine._reviveLeaf('leaf-bianhe');
    engine.wave2DrumAwakened = true;
    engine._reviveLeaf('leaf-jiguan');
    engine._reviveLeaf('leaf-dengshi');
  }
}

// 自适应分辨率：连续 2 秒超过 19ms/帧就降一档，保证手感优先
const perf = { acc: 0, frames: 0, cooldown: 3 };
function adaptQuality(rawDt) {
  perf.acc += rawDt;
  perf.frames += 1;
  perf.cooldown -= rawDt;
  if (perf.acc >= 2.0) {
    const avg = perf.acc / perf.frames;
    perf.acc = 0;
    perf.frames = 0;
    if (perf.cooldown <= 0 && avg > 0.019 && pixelRatio > 0.85) {
      pixelRatio = Math.max(0.85, pixelRatio - 0.2);
      perf.cooldown = 4;
      applySize();
    } else if (perf.cooldown <= 0 && avg < 0.0125 && pixelRatio < MAX_PIXEL_RATIO - 0.01) {
      pixelRatio = Math.min(MAX_PIXEL_RATIO, pixelRatio + 0.1);
      perf.cooldown = 6;
      applySize();
    }
  }
}

let prevTime = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const rawDt = Math.max(0, (now - prevTime) / 1000);
  prevTime = now;
  const dt = Math.min(rawDt, 0.05);
  if (rawDt < 0.25) adaptQuality(rawDt);

  engine.update(dt, camera);
  updateClayUniforms(engine.elapsed);
  updateKitTime(engine.elapsed);

  const u = inkPass.uniforms;
  u.uInkMix.value = engine.inkMix;
  u.uTime.value = engine.elapsed;
  u.uHeatNorm.value = engine.dish.temp / 100;
  u.uRippleCenter.value.copy(engine.rippleCenter);
  u.uBorderFlash.value = engine.borderFlash;
  u.uStageWarmth.value = engine.stageWarmth;

  composer.render(dt);
}
requestAnimationFrame(animate);
