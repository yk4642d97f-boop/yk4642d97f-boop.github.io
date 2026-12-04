import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { buildFanlouWorld } from './world/FanlouBuilder.js';
import { GameEngine } from './game/GameEngine.js';
import { DualWatercolorShader } from './shaders/DualStylePass.js';
import { TheaterScript } from './theater/TheaterScript.js';
import { SongAudio } from './audio/SongAudio.js';
import { WordlessGuide } from './ui/WordlessGuide.js';

const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0f1724);
scene.fog = new THREE.FogExp2(0x0f1724, 0.013);

const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.5, 220);
camera.position.set(3.2, 10.6, 34.5);

const fanlouRefs = buildFanlouWorld(scene, scene);

// 后处理管线：Render -> 半分辨率柔和灯火辉光 -> 双态水墨宣纸涟漪 Shader -> Output
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(Math.floor(window.innerWidth * 0.5), Math.floor(window.innerHeight * 0.5)),
  0.34,
  0.52,
  0.84
);
composer.addPass(bloomPass);

const dualStylePass = new ShaderPass(DualWatercolorShader);
dualStylePass.uniforms.uResolution.value.set(window.innerWidth, window.innerHeight);
composer.addPass(dualStylePass);

composer.addPass(new OutputPass());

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

function beginAdventure() {
  titleOverlay.classList.add('hidden');
  theaterHud.classList.add('hidden');
  floorRail.classList.remove('hidden');
  comboStampEl.classList.add('hidden');
  wordlessGuide.hideTheaterStrip();
  wordlessGuide.setTheaterUnlocked(false);
  wordlessGuide.close();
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
  if (e.code === 'Escape' && wordlessGuide.isOpen) {
    wordlessGuide.close();
    return;
  }
  if (e.code === 'Space') {
    e.preventDefault();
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

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloomPass.resolution.set(Math.floor(w * 0.5), Math.floor(h * 0.5));
  dualStylePass.uniforms.uResolution.value.set(w, h);
});

// 预热编译全剧场所有 WebGL Shader，彻底消除揭晓大剧场瞬间卡顿
engine.grandTheater.root.visible = true;
renderer.compile(scene, camera);
engine.grandTheater.root.visible = false;

// 暴露只读调试句柄以便浏览器内端到端检验（非游玩路径）
window.__FANLOU_ENGINE__ = engine;

const qaStage = new URLSearchParams(window.location.search).get('qa');
if (qaStage) {
  titleOverlay.classList.add('hidden');
  hud.classList.remove('hidden');
  commentaryFeed.classList.remove('hidden');
  if (qaStage === 'reveal') {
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

let prevTime = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.max(0, (now - prevTime) / 1000);
  prevTime = now;

  engine.update(dt, camera);

  dualStylePass.uniforms.uInkMix.value = engine.inkMix;
  dualStylePass.uniforms.uTime.value = engine.elapsed;
  dualStylePass.uniforms.uHeatNorm.value = engine.dish.temp / 100;
  dualStylePass.uniforms.uRippleCenter.value.copy(engine.rippleCenter);
  dualStylePass.uniforms.uBorderFlash.value = engine.borderFlash;
  dualStylePass.uniforms.uStageWarmth.value = engine.stageWarmth;

  composer.render();
}
requestAnimationFrame(animate);
