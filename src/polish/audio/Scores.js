/**
 * 原创曲谱 · 时代曲 × 宋乐（全部旋律均为本作原创，未摘录任何现成歌曲）
 *
 * 记法：简谱（1 = D，与音效同调；D 宫五声是骨架，时代曲的 4、7 与蓝调的降三、降七只作经过）
 *   音：1–7；前缀 b / # 为降 / 升；后缀 ' 高八度、, 低八度（可叠用）；r = 休止
 *   时值：冒号后，以十六分音符为单位（4 = 四分音符，16 = 全音符）
 *   装饰：~ 长音润（二胡揉弦 / 琵琶轮指 / 扬琴轮竹）  / 滑入（蓝调"推上去"）  \ 尾音下滑  ^ 上方倚音  > 重音
 * 和弦：每小节一个或两个（两个则各占半小节），写法 D、Bm、F#m、Em7、A7、G7、D7、D6、Gmaj7……
 * 竖线只为读谱方便；解析时逐小节核对时值与和弦数，对不上就直接报错（谱子错了宁可不响）。
 */

export const ROOT_MIDI = 62; // 简谱 1 = D4，与 core.js 的 D 宫同一个主音
const MAJOR = [0, 2, 4, 5, 7, 9, 11];

/** 简谱解析：返回 { notes, total, bars, at(step) }；每个音带 prevMidi / gap（给二胡滑音用） */
export function parseJianpu(src, stepsPerBar = 16, label = 'score') {
  const notes = [];
  let pos = 0;
  let barStart = 0;
  let barNo = 1;
  for (const raw of src.split(/\s+/)) {
    const tok = raw.trim();
    if (!tok) continue;
    if (tok === '|') {
      if (pos - barStart !== stepsPerBar) throw new Error(`${label}: 第 ${barNo} 小节时值 ${pos - barStart} ≠ ${stepsPerBar}`);
      barStart = pos;
      barNo++;
      continue;
    }
    const m = /^(r|[b#]?[1-7])([',]*):(\d+)([~/\\^>]*)$/.exec(tok);
    if (!m) throw new Error(`${label}: 看不懂的音符 ${tok}`);
    const dur = Number(m[3]);
    const flags = m[4] || '';
    if (m[1] !== 'r') {
      let deg = m[1];
      let acc = 0;
      if (deg[0] === 'b') {
        acc = -1;
        deg = deg.slice(1);
      } else if (deg[0] === '#') {
        acc = 1;
        deg = deg.slice(1);
      }
      let oct = 0;
      for (const c of m[2] || '') oct += c === "'" ? 1 : -1;
      const d = Number(deg);
      notes.push({
        midi: ROOT_MIDI + MAJOR[d - 1] + acc + 12 * oct,
        deg: d,
        acc,
        start: pos,
        dur,
        trem: flags.includes('~'),
        scoop: flags.includes('/'),
        fall: flags.includes('\\'),
        grace: flags.includes('^'),
        accent: flags.includes('>'),
        prevMidi: 0,
        gap: 999,
      });
    }
    pos += dur;
  }
  if (pos - barStart !== stepsPerBar && pos !== barStart) throw new Error(`${label}: 末小节时值 ${pos - barStart} ≠ ${stepsPerBar}`);
  for (let i = 1; i < notes.length; i++) {
    notes[i].prevMidi = notes[i - 1].midi;
    notes[i].gap = notes[i].start - (notes[i - 1].start + notes[i - 1].dur);
  }
  const byStart = new Map();
  for (const n of notes) {
    if (!byStart.has(n.start)) byStart.set(n.start, []);
    byStart.get(n.start).push(n);
  }
  const EMPTY = [];
  return {
    notes,
    total: pos,
    bars: Math.round(pos / stepsPerBar),
    at(step) {
      return byStart.get(step) || EMPTY;
    },
  };
}

const NOTE_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const QUAL = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  '6': [0, 4, 7, 9],
  m6: [0, 3, 7, 9],
  '7': [0, 4, 7, 10],
  m7: [0, 3, 7, 10],
  maj7: [0, 4, 7, 11],
  '9': [0, 4, 7, 10, 14],
  '69': [0, 4, 7, 9, 14],
  '7#9': [0, 4, 7, 10, 15],
  sus4: [0, 5, 7],
  m7b5: [0, 3, 6, 10],
  dim7: [0, 3, 6, 9],
  add9: [0, 4, 7, 14],
};

export function parseChord(name) {
  const m = /^([A-G])([#b]?)(.*)$/.exec(name);
  if (!m || !QUAL[m[3]]) throw new Error(`看不懂的和弦 ${name}`);
  const pc = (NOTE_PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
  const iv = QUAL[m[3]];
  return {
    name,
    pc,
    iv,
    minor: iv[1] === 3,
    dom: iv.includes(4) && iv.includes(10),
    third: iv[1] === 3 ? 3 : iv[1] === 5 ? 5 : 4,
    seventh: iv.includes(10) ? 10 : iv.includes(11) ? 11 : iv.includes(9) ? 9 : 0,
  };
}

export function parseChords(src) {
  return src
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((bar) => bar.split(/\s+/).map(parseChord));
}

/**
 * 一段（section）：主旋律 + 和弦 + 若干副声部（同样是简谱，长度必须一致）
 * @param {string} name
 * @param {string} melody
 * @param {string} chords
 * @param {object} parts  例如 { resp: '...', fill: '...' }
 */
export function section(name, melody, chords, parts = {}, stepsPerBar = 16) {
  const mel = parseJianpu(melody, stepsPerBar, name);
  const ch = parseChords(chords);
  if (ch.length !== mel.bars) throw new Error(`${name}: 和弦 ${ch.length} 小节 ≠ 旋律 ${mel.bars} 小节`);
  const sec = { name, mel, chords: ch, bars: ch.length, spb: stepsPerBar, total: ch.length * stepsPerBar };
  for (const [k, v] of Object.entries(parts)) {
    const p = parseJianpu(v, stepsPerBar, `${name}.${k}`);
    if (p.total !== sec.total) throw new Error(`${name}.${k}: 长度 ${p.total} ≠ ${sec.total}`);
    sec[k] = p;
  }
  return sec;
}

/** 一首（form）：若干段首尾相接 */
export function form(...sections) {
  let total = 0;
  const starts = [];
  for (const s of sections) {
    starts.push(total);
    total += s.total;
  }
  return { sections, starts, total };
}

/** 曲式里的第 pos 步落在哪一段、哪一小节、小节里第几步；pass = 第几遍 */
export function locate(F, pos) {
  const pass = Math.floor(pos / F.total);
  const p = ((pos % F.total) + F.total) % F.total;
  let si = F.sections.length - 1;
  for (let i = 0; i < F.sections.length; i++) {
    if (p < F.starts[i] + F.sections[i].total) {
      si = i;
      break;
    }
  }
  const sec = F.sections[si];
  const local = p - F.starts[si];
  const bar = Math.floor(local / sec.spb);
  return { sec, si, local, bar, sib: local % sec.spb, pass, p };
}

export function chordAt(sec, bar, sib) {
  const cs = sec.chords[((bar % sec.bars) + sec.bars) % sec.bars];
  if (cs.length === 1) return cs[0];
  return cs[Math.min(cs.length - 1, Math.floor(sib / (sec.spb / cs.length)))];
}

/** 下一个和弦（走句低音往那儿"接"） */
export function nextChord(F, pos) {
  const L = locate(F, pos);
  const cs = L.sec.chords[L.bar];
  const half = L.sec.spb / cs.length;
  const nextBoundary = pos - L.sib + (Math.floor(L.sib / half) + 1) * half;
  const N = locate(F, nextBoundary);
  return chordAt(N.sec, N.bar, N.sib);
}

// =============================================================================
// 一、《月光谣》——全作的主题（原创）。4/4，抒情慢板，D 宫。
//    骨架是五声的"3 2 3 5 | 6 5 3 2"，时代曲式的和声（I–vi–IV–V、iii–vi–ii–V），副歌往上扬到高音 1。
// =============================================================================
const MOON_A_MEL = `
3:6 2:2 3:4 5:4 | 6:4 5:2 3:2 2:8 | 1:4 2:2 3:2 5,:2 6,:2 1:4 | 2:10~ 3:2 2:2 7,:2 |
1:6 3:2 5:4 6:4 | 7:2 6:2 5:4 3:4 2:2 3:2 | 5:4 3:2 2:2 1:4 6,:4 | 2:6 1:2 7,:4 5,:4
`;
const MOON_A_CH = `D | Bm | G | A7 | D | F#m Bm | Em7 | A7`;
// 对位声部（箫 / 笛在第二遍里吹）：长音为主，避开主旋律的动处
const MOON_A_ALT = `
r:8 5:8~ | 3:8 6,:8 | r:4 1:4 5,:8 | 7,:8 5,:8 |
r:8 5:8 | 3:8 2:8 | 3:8 1:8 | 2:8 4:8~
`;

const MOON_B_MEL = `
5:4 6:4 1':6 7:2 | 6:4 5:4 2:8 | 3:4 5:4 7:6 6:2 | 6:12~ r:4 |
6:4 5:2 6:2 3:4 2:4 | 3:2 4:2 3:2 2:2 1:4 2:4 | 2:4 5:4 3:2 2:2 1:2 7,:2 | 1:12~ r:4
`;
const MOON_B_CH = `G | A | F#m | Bm | Em7 | A7 | Em7 A7 | D`;
const MOON_B_ALT = `
2':8 1':8 | 7:8 6:8 | 5:8 3':8~ | 1':12 r:4 |
1':8 6:8 | 5:8 4:8 | 4:8 7:8 | 3:12~ r:4
`;

// 过板《戏台月》（剧场里第二段，关系小调，原创）
const BRIDGE_MEL = `
6,:4 1:4 2:4 3:4 | 3:6 5:2 3:4 2:4 | 1:4 2:2 1:2 6,:4 5,:4 | 3:12~ r:4 |
2:4 3:4 5:4 6:4 | 6:6 5:2 3:8 | 5:4 3:4 2:4 1:4 | 2:12~ r:4
`;
const BRIDGE_CH = `Bm | F#m | G | D | Em7 | Bm | Em7 | A7`;

// =============================================================================
// 二、《打工仔》——樊楼序幕（原创 shuffle 蓝调，12 小节布鲁斯，D7–G7–A7）
//    A 遍：琵琶"叫"、二胡"应"（一问一答，像跑堂的吆喝与回话）；
//    B 遍：扬琴平行四度（"香港蓝调"的东方味儿），琵琶在长音里塞小过门。
// =============================================================================
const BLUES_CH = `D7 | G7 | D7 | D7 | G7 | G7 | D7 | D7 | A7 | G7 | D7 | A7`;
const BLUES_A_CALL = `
r:2 5:2 6:2 1':2 6:4 5:2 3:2/ | b3:4/ 2:2 1:2 5,:4 r:4 | r:16 | r:16 |
r:2 1':2 b7:2 5:2 b7:4 5:2 b3:2/ | 2:4 1:2 6,:2 5,:4 r:4 | r:16 | r:16 |
r:2 3:2 5:2 6:2 1':2 6:2 5:2 3:2 | 5:4 b3:4/ 2:2 1:2 6,:4 | r:16 | r:16
`;
const BLUES_A_RESP = `
r:16 | r:16 | r:4 3:4/ 5:6~ 3:2 | 2:2 1:2 6,:4 1:8\\ |
r:16 | r:16 | r:4 6:4/ 5:4 3:2 5:2 | 1':8~ 6:4 r:4 |
r:16 | r:16 | r:2 3:2/ 5:2 6:2 5:4 3:2 2:2 | 1:2 7,:2 6,:2 5,:2 r:8
`;
const BLUES_B_TOP = `
6:2 5:2 6:2 1':2 6:4 5:4 | b7:2 5:2 b7:2 1':2 b7:4 5:4 | 1':2 6:2 5:2 6:2 1':4 2':4 | 1':8~ r:8 |
2':2 1':2 b7:2 5:2 b7:4 1':4 | 5:8~ r:8 | 6:2 5:2 3:2 5:2 6:4 1':4 | 6:8~ r:8 |
3':2 2':2 1':2 6:2 5:4 6:4 | 1':2 6:2 5:2 b3:2 5:4 b7:4 | 6:2 5:2 3:2 2:2 1:4 5,:4 | 1:2 2:2 3:2 5:2 7:4 r:4
`;
const BLUES_B_FILL = `
r:16 | r:16 | r:16 | r:8 5:2 b3:2/ 2:2 1:2 |
r:16 | r:8 1':2 b7:2 5:2 b3:2/ | r:16 | r:8 3:2/ 5:2 6:2 1':2 |
r:16 | r:16 | r:16 | r:8 7,:2 2:2 5:2 b7:2
`;

// =============================================================================
// 三、《闹龙》——舞龙（原创，快板 swing，八小节一轮）
// =============================================================================
const DRAGON_MEL = `
1':2 6:2 5:2 3:2 5:2 6:2 1':4 | 2':2 1':2 6:2 5:2 6:4 r:4 | 5:2 6:2 1':2 2':2 1':2 6:2 5:4 | 6:2 5:2 3:2 2:2 1:4 r:4 |
3:2 5:2 6:2 1':2 2':4 1':2 6:2 | 5:2 b3:2/ 2:2 1:2 5,:4 r:4 | 1':2 6:2 5:2 6:2 1':2 2':2 3':4 | 2':4 1':2 7:2 6:4 5:4
`;
const DRAGON_CH = `D | D | G | D | A7 | G7 | D | A7`;

const MOON_A = section('moonA', MOON_A_MEL, MOON_A_CH, { alt: MOON_A_ALT });
const MOON_B = section('moonB', MOON_B_MEL, MOON_B_CH, { alt: MOON_B_ALT });
const BRIDGE = section('bridge', BRIDGE_MEL, BRIDGE_CH);
const BLUES_A = section('bluesA', BLUES_A_CALL, BLUES_CH, { resp: BLUES_A_RESP });
const BLUES_B = section('bluesB', BLUES_B_TOP, BLUES_CH, { fill: BLUES_B_FILL });
const DRAGON = section('dragon', DRAGON_MEL, DRAGON_CH);

export const SONGS = {
  /** 封面 / 谢幕：月光谣全曲（A + B） */
  moon: form(MOON_A, MOON_B),
  /** 剧场：月光谣 A → 过板 → 副歌（副歌那一段是"月满"时要跳过去的地方） */
  theater: form(MOON_A, BRIDGE, MOON_B),
  /** 终局：只奏副歌 */
  chorus: form(MOON_B),
  /** 序幕：打工仔蓝调两遍（叫应 → 平行四度） */
  blues: form(BLUES_A, BLUES_B),
  dragon: form(DRAGON),
  sections: { MOON_A, MOON_B, BRIDGE, BLUES_A, BLUES_B, DRAGON },
};

/** 剧场曲式里副歌从第几步开始（"月满"时往这儿跳） */
export const THEATER_CHORUS_POS = MOON_A.total + BRIDGE.total;
