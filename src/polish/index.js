/**
 * 热菜不能凉 · 打磨层入口（polish layer）
 *
 * 设计原则：零侵入。
 *  - 不修改任何原有源文件，只在 index.html 里多一行 <script type="module" src="./src/polish/index.js">
 *  - 通过 main.js 暴露的 window.__FANLOU_ENGINE__ / __FANLOU_DEBUG__ 在运行时挂接：
 *      · SongAudio 原型补丁：接管音效与合奏（未登记的新事件原样交还原版播放）
 *      · engine.update 包一层：每帧读取状态，驱动音乐 / 环境声 / 粒子 / 镜头 / 界面 / 手柄
 *      · engine._spawnParticles 包一层：按颜色给原版粒子"加料"
 *      · composer.render 包一层：只在渲染那一刻叠加镜头手感，渲染完还原；重屏截帧那一帧完全让路
 *  - 任何异常都被就地吞掉并计数，绝不冒泡进游戏主循环
 *  - URL 带 ?qa=… 时默认关闭（不干扰自动化检验），加 &polish=1 可强制开启；?polish=0 任何时候关闭
 */
import * as THREE from 'three';
import { SongAudio } from '../audio/SongAudio.js';
import { EventBus, Settings, reportError, errorCount, clamp, smoothstep, pentaFreq } from './core.js';
import { SoundEngine } from './audio/SoundEngine.js';
import { ksBuffer, clapsBuffer } from './audio/Voices.js';
import { MusicDirector } from './audio/MusicDirector.js';
import { THEATER_CHORUS_POS } from './audio/Scores.js';
import { SfxDesigner } from './audio/SfxDesigner.js';
import { Ambience } from './audio/Ambience.js';
import { WorldFx } from './fx/WorldFx.js';
import { PostFx } from './fx/PostFx.js';
import { CameraFeel } from './fx/CameraFeel.js';
import { PolishUI } from './ui/PolishUI.js';
import { GamepadInput } from './input/GamepadInput.js';

const params = new URLSearchParams(window.location.search);
const qa = params.get('qa');
const flag = params.get('polish');
const ENABLED = flag !== '0' && (!qa || flag === '1');

const SCENE_OF = {
  title: 'title',
  intro: 'fanlou',
  playing: 'fanlou',
  reveal: 'reveal',
  theater_wave1: 'theater',
  theater_wave2: 'theater',
  dragon: 'theater',
  finale: 'finale',
  chongping: 'study',
  ending: 'ending',
};

if (ENABLED) {
  injectCss();
  waitForHandles()
    .then(install)
    .catch((err) => console.warn('[polish] 未启用：', err?.message || err));
}

function injectCss() {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('./ui/polish.css', import.meta.url).href;
  document.head.appendChild(link);
}

function waitForHandles(timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    const t0 = performance.now();
    const check = () => {
      const engine = window.__FANLOU_ENGINE__;
      const debug = window.__FANLOU_DEBUG__;
      if (engine && debug?.composer && debug?.camera && debug?.renderer && debug?.scene) {
        resolve({ engine, debug });
        return;
      }
      if (performance.now() - t0 > timeoutMs) {
        reject(new Error('找不到 __FANLOU_ENGINE__ / __FANLOU_DEBUG__ 句柄'));
        return;
      }
      requestAnimationFrame(check);
    };
    check();
  });
}

function install({ engine, debug }) {
  if (window.__FANLOU_POLISH__) return;
  Settings.load();
  const bus = new EventBus();
  const { renderer, composer, camera, scene } = debug;
  const tmp = new THREE.Vector3();

  // —— 音频 ——
  const sound = new SoundEngine();
  let audioOk = false;
  try {
    audioOk = sound.init();
  } catch (err) {
    reportError('audio-init', err);
  }
  const music = audioOk ? new MusicDirector(sound) : null;

  // —— 音色预烤：拨弦音色是 JS 里逐采样合成、用到才合成的。开场音乐一响，几十个新音高同时第一次出现，
  //    就会叠成一下明显的卡顿。这里趁标题画面闲着，把五声音阶全音域的四种拨弦和喝彩声提前烤好（分帧，绝不阻塞）。——
  if (audioOk) {
    const jobs = [];
    // 扬琴（时代曲乐队里那台"走了音的酒吧钢琴"）先烤：封面一响就要用；D3–D7 五声全音域，半音外的蓝调音借最近一根变速
    for (let idx = -5; idx <= 15; idx++) jobs.push(() => ksBuffer(sound, 'yangqin', pentaFreq(idx)));
    for (const kind of ['ruan', 'pipa', 'zheng', 'qin']) {
      for (let idx = -10; idx <= 22; idx++) jobs.push(() => ksBuffer(sound, kind, pentaFreq(idx)));
    }
    jobs.push(() => clapsBuffer(sound));
    const pump = (deadline) => {
      const t0 = performance.now();
      while (jobs.length && (deadline && deadline.timeRemaining ? deadline.timeRemaining() > 3 : performance.now() - t0 < 4)) {
        try {
          jobs.shift()();
        } catch (err) {
          reportError('prebake', err);
          jobs.length = 0;
        }
      }
      if (jobs.length) schedule();
    };
    const schedule = () => (window.requestIdleCallback ? window.requestIdleCallback(pump, { timeout: 250 }) : setTimeout(pump, 16));
    schedule();
  }
  const sfx = audioOk ? new SfxDesigner(sound, music) : null;
  const amb = audioOk ? new Ambience(sound) : null;
  sfx?.attach(engine);

  // —— 视觉 / 镜头 / 界面 / 手柄 ——
  const fx = new WorldFx({ scene, camera, renderer, engine, bus });
  const post = new PostFx({ composer, renderer });
  const feel = new CameraFeel({ camera, engine });
  const ui = new PolishUI({ engine, camera, bus });
  const pad = new GamepadInput({ engine, ui });

  // —— 1. 接管 SongAudio（原型补丁）——
  const proto = SongAudio.prototype;
  const origPlay = proto.play;
  const origSetMuted = proto.setMuted;
  proto.play = function polishPlay(kind, param) {
    bus.emit('sfx', kind, param);
    if (audioOk && sfx?.has(kind)) {
      if (!this.muted) {
        try {
          sfx.play(kind, param);
        } catch (err) {
          reportError(`sfx:${kind}`, err);
        }
      }
      return undefined;
    }
    return origPlay.call(this, kind, param);
  };
  if (audioOk) {
    proto.updateEnsemble = function polishEnsemble() {
      /* 合奏由打磨层的音乐导演接管 */
    };
  }
  proto.setMuted = function polishSetMuted(flagMuted) {
    origSetMuted.call(this, flagMuted);
    sound.setMuted(flagMuted);
  };

  // —— 2. 原版粒子加料 ——
  if (typeof engine._spawnParticles === 'function') {
    const origSpawn = engine._spawnParticles;
    engine._spawnParticles = function polishSpawn(...args) {
      const r = origSpawn.apply(this, args);
      try {
        fx.onEngineSpawn(...args);
      } catch (err) {
        reportError('spawn-hook', err);
      }
      return r;
    };
  }

  // —— 3. 每帧状态机 ——
  const S = { state: undefined, stateTime: 0, floor: 1, revived: new Set(), lastVy: 0 };
  for (const [id, leaf] of Object.entries(engine.leavesMap || {})) if (leaf.revived) S.revived.add(id);

  function snapshot() {
    const e = engine;
    const d = e.dish || {};
    const st = e.state;
    const interactive = Boolean(e.isInteractivePlay?.());
    const ts = typeof e.timeScale === 'number' ? e.timeScale : 1;
    const aud = e.audienceCount || 0;
    let revivedCount = 0;
    for (const l of Object.values(e.leavesMap || {})) if (l.revived) revivedCount++;
    return {
      state: st,
      scene: SCENE_OF[st] || 'theater',
      interactive,
      sceneTime: S.stateTime,
      temp: typeof d.temp === 'number' ? d.temp : 96,
      floor: d.floor || 1,
      airborne: !d.onHostId,
      vx: d.vx || 0,
      vy: d.vy || 0,
      speed: Math.hypot(d.vx || 0, d.vy || 0),
      prevVy: d.vy || 0,
      charging: Boolean(e.charging),
      chargeRatio: e.chargeRatio || 0,
      bullet: interactive ? clamp((1 - ts) / 0.84, 0, 1) : 0,
      spiritFlying: Boolean(e.spirit?.flying),
      warmth: e.stageWarmth ?? 0,
      audience: aud / (e.grandTheater?.maxAudience || 88),
      tier: aud >= 80 ? 3 : aud >= 50 ? 2 : aud >= 16 ? 1 : 0,
      revivedCount,
      guide: e.guidePaused ? 1 : 0,
      dishVisible: e.dishMesh?.visible !== false && st !== 'dragon',
    };
  }

  function onState(prev, next) {
    S.stateTime = 0;
    S.floor = engine.dish?.floor || 1;
    if (next === 'chongping') fx.clearAll();
    if (next === 'playing' && prev && prev !== 'intro' && prev !== 'title') fx.clearAll();
    if (!music) return;
    switch (next) {
      case 'title':
        music.setCue('title');
        break;
      case 'intro':
        music.stinger('intro');
        music.setCue('fanlou', 0.86);
        break;
      case 'playing':
        if (prev === 'intro') {
          if (!music.cueName && !music._pendingCue) music.setCue('fanlou');
        } else if (prev && prev !== 'title') {
          music.stinger('intro');
          music.setCue('fanlou', 0.86);
        } else {
          music.setCue('fanlou');
        }
        break;
      case 'reveal':
        // 揭幕：大锣涌上来、二胡拉《月光谣》头一句；剧场音乐等这一句唱完、从第三小节接着往下奏
        music.setCue(null);
        music.stinger('reveal');
        break;
      case 'theater_wave1':
      case 'theater_wave2':
        if (music.cueName !== 'theater' && !music._pendingCue) {
          if (prev === 'reveal') music.setCue('theater', music.holdLeft(), music.revealStartPos());
          else if (prev === 'dragon') music.setCue('theater', 0.4, THEATER_CHORUS_POS);
          else music.setCue('theater');
        }
        break;
      case 'dragon':
        // 点睛：剧场音乐先断（让龙吟喘口气），龙吟之后《闹龙》起；万一没有龙吟，2.4 秒后自己起
        music.setCue(null);
        music.setCue('dragon', 2.4);
        break;
      case 'finale':
        music.setCue('finale');
        break;
      case 'chongping':
        music.setCue(null);
        break;
      case 'ending':
        music.setCue('ending', prev === 'chongping' ? 0.6 : 6);
        break;
      default:
        break;
    }
  }

  /** 画中取楼：楼被拎出去多远（0..1）。主线程若给了 moonWindow.pullProgress 就用它，否则按提手到缝的距离自己算 */
  const pullTmp = new THREE.Vector3();
  function pullProgress(mw) {
    if (!mw) return 0;
    if (typeof mw.pullProgress === 'number' && Number.isFinite(mw.pullProgress)) return clamp(mw.pullProgress, 0, 1);
    if (mw.state === 'settle') return 1;
    if (mw.state !== 'drag' || !mw.drag?.handle || typeof mw._gapAnchor !== 'function') return 0;
    const gap = mw._gapAnchor(pullTmp);
    return clamp(1 - mw.drag.handle.distanceTo(gap) / Math.max(1, mw.drag.startDist || 1), 0, 1);
  }

  let lastSnap = null;
  function frame(dt) {
    const s = snapshot();
    if (s.state !== S.state) {
      const prev = S.state;
      S.state = s.state;
      onState(prev, s.state);
    }
    S.stateTime += dt;
    s.sceneTime = S.stateTime;
    lastSnap = s;

    // 上楼 / 救活戏屏
    if (s.state === 'playing' && s.floor > S.floor) ui.onFloorUp(s.floor);
    S.floor = s.floor;
    for (const [id, leaf] of Object.entries(engine.leavesMap || {})) {
      if (leaf.revived && !S.revived.has(id)) {
        S.revived.add(id);
        if (id !== 'leaf-fanlou' && s.scene === 'theater') {
          ui.onRevive(id);
          fx.celebrateLeaf(id);
        }
      } else if (!leaf.revived && S.revived.has(id)) {
        S.revived.delete(id);
      }
    }

    if (music) {
      const mw = engine.moonWindow;
      const mwState = mw?.state || 'off';
      music.update(dt, {
        floor: s.floor,
        tier: s.tier,
        warm: s.revivedCount >= 2,
        cold: s.interactive ? smoothstep(45, 20, s.temp) : 0,
        bullet: s.bullet,
        guide: s.guide || ui.settingsOpen ? 1 : 0,
        piying: engine.shadowPlay?.active ? 1 : 0,
        // 镜头推进月洞那几秒：乐队像隔着一层绢，画里传出八音盒
        painting: s.scene !== 'theater' ? 0 : mwState === 'zoom' ? clamp(mw.cam?.w ?? 1, 0, 1) : mwState === 'entering' ? 0.5 : mwState === 'inside' ? 0.3 : 0,
        pullState: mwState,
        pull: pullProgress(mw),
        woke: Boolean(engine.studyFinale?.woke),
        dragon: s.state === 'dragon',
      });
    }
    sfx?.update(dt, s);
    amb?.update(dt, {
      scene: s.scene,
      floor: s.floor,
      warmth: s.warmth,
      audience: s.audience,
      bullet: s.bullet,
      snow: Boolean(engine._isSnowBlockingBianhe?.()),
    });

    fx.update(dt, s);
    feel.update(dt, s);
    post.update(dt, {
      frost: s.interactive && s.scene !== 'study' ? smoothstep(45, 15, s.temp) : 0,
      letterbox: s.scene === 'reveal' || s.scene === 'finale' ? 1 : s.state === 'dragon' ? 0.75 : 0,
      warm: s.scene === 'finale' ? 0.7 : 0,
    });
    ui.update(dt, s);
    pad.update();

    if (Settings.data.reduceShake && engine.cameraShake > 0) engine.cameraShake *= 0.35;
    S.lastVy = s.vy;
  }

  const origUpdate = engine.update;
  engine.update = function polishUpdate(dt, cam) {
    const r = origUpdate.call(this, dt, cam);
    try {
      frame(dt);
    } catch (err) {
      reportError('frame', err);
    }
    return r;
  };

  // —— 4. 渲染钩子：镜头手感只在这一刻生效；重屏截帧那一帧完全让路 ——
  const origRender = composer.render;
  composer.render = function polishRender(delta) {
    const capturing = Boolean(engine.wantFrameCapture);
    let applied = false;
    if (capturing) {
      post.pass.enabled = false;
    } else {
      try {
        feel.apply();
        applied = true;
      } catch (err) {
        reportError('feel-apply', err);
      }
    }
    try {
      return origRender.call(this, delta);
    } finally {
      if (applied) {
        try {
          feel.restore();
        } catch (err) {
          reportError('feel-restore', err);
        }
      }
    }
  };

  // —— 5. 事件路由 ——
  function dishScreen() {
    const m = engine.dishMesh;
    if (!m) return null;
    const p = m.getWorldPosition(tmp).project(camera);
    return { x: p.x * 0.5 + 0.5, y: p.y * 0.5 + 0.5 };
  }

  function feelFor(kind, param) {
    const center = dishScreen();
    const impact = clamp(-S.lastVy / 14, 0, 1);
    switch (kind) {
      case 'catch':
        feel.kick('catch', 0.5 + impact * 0.9);
        if (impact > 0.6 && engine.isInteractivePlay?.() && (engine.hitstopTimer || 0) < 0.03) engine.hitstopTimer = 0.03;
        break;
      case 'land':
        feel.kick('land', 0.4 + impact);
        break;
      case 'splat':
        feel.kick('splat', 1);
        post.kick('aberr', 0.6);
        break;
      case 'launch': {
        const full = Number(param) > 0;
        feel.kick('launch', full ? 1 : 0.55);
        if (full) post.kick('zoom', 0.45, center);
        break;
      }
      case 'perfectRelay':
        feel.kick('perfect', 1);
        post.setFlashColor(0xfff0c0);
        post.kick('zoom', 0.9, center);
        post.kick('flash', 0.22, center);
        break;
      case 'borderBreak':
        feel.kick('impact', 0.7);
        feel.kick('nudge', 0.6);
        post.kick('aberr', 0.8);
        post.kick('zoom', 0.35, center);
        break;
      case 'drum':
        feel.kick('impact', 1);
        post.kick('aberr', 0.9);
        break;
      case 'warDrum':
        feel.kick('impact', 1.6);
        post.kick('aberr', 1.4);
        post.setFlashColor(0xfff2cc);
        post.kick('flash', 0.16);
        break;
      case 'crowdCheer':
        feel.kick('perfect', 0.8);
        post.setFlashColor(0xffe2a0);
        post.kick('flash', 0.3);
        break;
      case 'iceShatter':
      case 'riverThaw':
        feel.kick('impact', 0.5);
        post.kick('aberr', 0.7);
        post.setFlashColor(0xe6f6ff);
        post.kick('flash', 0.18);
        break;
      case 'chimeBell':
        feel.kick('impact', 0.3);
        post.kick('aberr', 0.25 * clamp(Number(param) || 1, 1, 3));
        break;
      case 'ending':
        feel.kick('perfect', 1.2);
        post.setFlashColor(0xfff2cc);
        post.kick('flash', 0.45);
        break;
      case 'fail':
        feel.kick('splat', 0.6);
        post.kick('aberr', 0.8);
        break;
      case 'possess':
        feel.kick('catch', 0.35);
        break;
      case 'bulletEnter':
        post.kick('aberr', 0.3);
        break;
      case 'hingeFold':
      case 'mortiseLock':
        feel.kick('land', 0.45);
        break;
      case 'splash':
        feel.kick('splat', 0.7);
        post.kick('aberr', 0.4);
        break;
      case 'skip':
        feel.kick('catch', 0.4);
        break;
      case 'moonFull':
        feel.kick('perfect', 0.7);
        post.setFlashColor(0xfff4d6);
        post.kick('flash', 0.3);
        break;
      case 'moonPortal':
        feel.kick('perfect', 1);
        post.setFlashColor(0xfff4d6);
        post.kick('zoom', 1.0, center);
        post.kick('flash', 0.35, center);
        break;
      case 'dragonRoar':
        feel.kick('impact', 1.8);
        post.kick('aberr', 1.5);
        post.setFlashColor(0xffe0a0);
        post.kick('flash', 0.2);
        break;
      case 'eyeDot':
        feel.kick('impact', 0.6);
        post.kick('zoom', 0.6, center);
        break;
      case 'shadowLand':
        feel.kick('land', 0.5);
        break;
      case 'shadowCross':
        feel.kick('nudge', 0.5);
        post.kick('aberr', 0.5);
        break;
      case 'wheelLock':
      case 'waterLink':
        feel.kick('perfect', 1);
        post.setFlashColor(0xfff0c8);
        post.kick('flash', 0.25);
        post.kick('zoom', 0.5);
        break;
      case 'gongStrike':
        feel.kick('impact', Number(param) > 0 ? 1.5 : 0.6);
        post.kick('aberr', Number(param) > 0 ? 1.2 : 0.4);
        break;
      case 'malletHit':
        feel.kick('impact', 0.6);
        post.kick('aberr', 0.4);
        break;
      case 'puppetCut':
        feel.kick('perfect', 0.6);
        post.setFlashColor(0xffe2a0);
        post.kick('flash', 0.18);
        break;
      case 'danceRing':
        feel.kick('catch', 0.5);
        break;
      case 'shadowLock':
        feel.kick('perfect', 0.7);
        post.setFlashColor(0xfff2cc);
        post.kick('flash', 0.2);
        break;
      case 'wakeSlam':
        feel.kick('impact', 1.4);
        post.setFlashColor(0xfff2cc);
        post.kick('flash', 0.4);
        break;
      default:
        break;
    }
  }

  bus.on('sfx', (kind, param) => {
    if (S.state === 'chongping') return;
    fx.onSfx(kind, param);
    ui.onSfx(kind, param);
    pad.onSfx(kind, param);
    feelFor(kind, param);
  });
  // 游戏事件 → 音乐的"时刻"（月满跳副歌、画落位乐队齐奏、秀才醒谢幕曲转暖……）；重屏里也要听
  bus.on('sfx', (kind, param) => {
    try {
      music?.onEvent(kind, param);
    } catch (err) {
      reportError('music', err);
    }
  });
  bus.on('fx:firework', (phase, x01, size) => {
    sfx?.firework(phase, x01, size);
    if (phase === 'burst') pad.rumble(0.12 * size, 0.28, 90);
  });
  bus.on('ui', (what) => sfx?.ui(what));

  // —— 打磨层的粒子 / 后期 pass 也在加载时一次编译完，第一次放特效不再顿一下 ——
  try {
    window.__FANLOU_WARMUP__?.();
  } catch (err) {
    reportError('warmup', err);
  }

  // —— 调试 / 自检句柄 ——
  window.__FANLOU_POLISH__ = {
    version: 1,
    engine,
    sound,
    music,
    sfx,
    amb,
    fx,
    post,
    feel,
    ui,
    pad,
    bus,
    Settings,
    fire(kind, param) {
      bus.emit('sfx', kind, param);
      if (sfx?.has(kind)) sfx.play(kind, param);
    },
    status() {
      return {
        audio: audioOk,
        ctx: sound.ctx?.state || 'none',
        canPlay: sound.canPlay,
        cue: music?.cueName || null,
        state: engine.state,
        scene: lastSnap?.scene,
        particles: fx.soft.alive + fx.glow.alive,
        post: post.pass.enabled,
        errors: ['frame', 'music', 'spawn-hook', 'feel-apply'].map((k) => `${k}:${errorCount(k)}`).join(' '),
      };
    },
  };
}
