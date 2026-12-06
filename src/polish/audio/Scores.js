/**
 * 原创五声曲谱（D 宫系统，五声音级下标记谱）
 *
 * 记法：每个音写作  音级:时值[装饰]
 *   音级：0=宫 1=商 2=角 3=徵 4=羽，5=高八度宫…；负数为低八度（-1=低羽 -2=低徵）；r=休止
 *   时值：以十六分音符为单位
 *   装饰：~ 长音润饰（琵琶轮指 / 琴吟猱 / 笛颤音）  / 滑入  ^ 上方倚音（笛子打音）  \ 尾音下滑
 * 竖线只为读谱方便，解析时忽略。每段另附逐小节的根音（同样用五声音级）。
 */

export function parseScore(src, stepsPerBar, roots) {
  const notes = [];
  let pos = 0;
  for (const raw of src.split(/\s+/)) {
    const tok = raw.trim();
    if (!tok || tok === '|') continue;
    const m = /^(r|-?\d+):(\d+)([~/^\\]*)$/.exec(tok);
    if (!m) throw new Error(`bad score token: ${tok}`);
    const dur = Number(m[2]);
    const flags = m[3] || '';
    if (m[1] !== 'r') {
      notes.push({
        idx: Number(m[1]),
        start: pos,
        dur,
        trem: flags.includes('~'),
        scoop: flags.includes('/'),
        grace: flags.includes('^'),
        fall: flags.includes('\\'),
      });
    }
    pos += dur;
  }
  const byStart = new Map();
  for (const n of notes) {
    if (!byStart.has(n.start)) byStart.set(n.start, []);
    byStart.get(n.start).push(n);
  }
  const bars = Math.round(pos / stepsPerBar);
  if (roots && roots.length !== bars) throw new Error(`roots/bars mismatch: ${roots.length} vs ${bars}`);
  const EMPTY = [];
  return {
    notes,
    total: pos,
    stepsPerBar,
    bars,
    roots: roots || [],
    at(step) {
      return byStart.get(step) || EMPTY;
    },
  };
}

// —— 樊楼市声（2/4，活泼的江南丝竹气口）——
const FANLOU_A = `
3:2/ 4:2 5:2 4:2 | 3:2 2:2 1:2 2:2 | 3:3 4:1 3:2 2:2 | 1:6~ r:2 |
2:2 3:2 1:2 2:2 | 0:2 -1:2 0:2 1:2 | 2:2 1:2 0:2 -1:2 | -2:6~ r:2 |
-1:2 0:2 1:2 2:2 | 3:2 2:2 3:2 4:2 | 5:2 4:2 3:2 2:2 | 1:2 2:1 1:1 0:4~ |
-1:2 0:2 1:2 2:2 | 3:2 4:2 2:2 1:2 | 0:2 1:2 -1:2 -2:2 | 0:6~ r:2
`;
const FANLOU_A_ROOTS = [0, 3, 3, 1, -1, 0, -1, 3, -1, 3, 0, 0, -1, 3, 3, 0];

const FANLOU_B = `
5:3/ 6:1 5:2 4:2 | 3:6~ 2:2 | 2:2 3:2 4:2 5:2 | 4:8~ |
5:2 4:2 3:2 4:2 | 5:2 6:2 7:2 6:2 | 5:2 4:2 3:1 4:1 3:2 | 3:6~ r:2
`;
const FANLOU_B_ROOTS = [0, 3, 1, -1, -1, 0, 3, 3];

// —— 封面：古琴与箫，徵调式，散板般舒缓 ——
const TITLE_QIN = `
-2:4/ -1:4 0:8~ | 1:4 2:2 1:2 0:8\\ | -1:8 -2:8~ | -1:4 0:4 1:8~ |
2:4/ 3:2 2:2 1:8 | 0:4 1:4 -1:8\\ | -2:16~ | r:16
`;
const TITLE_XIAO = `
r:16 | r:16 | r:8 3:8~ | 1:16 |
r:16 | r:8 4:8~ | 3:4 2:4 1:8 | 0:16~
`;
const TITLE_ROOTS = [-7, -5, -7, -6, -5, -6, -7, -5];

// —— 剧场：空台落雪的羽调（冷）与满堂回暖的宫调（暖）——
const THEATER_COLD = `
-1:4/ 0:4 1:4 2:4 | 1:4 0:4 -1:8~ | 2:4 3:4 4:4 3:4 | 2:8~ 1:8 |
0:4 1:4 2:4 3:4 | 4:4 3:4 2:4 1:4 | 0:4 1:4 -1:4 -2:4 | -1:16~
`;
const THEATER_COLD_ROOTS = [-1, -1, -1, 1, 0, 1, 3, -1];

const THEATER_WARM = `
0:4/ 1:4 2:4 3:4 | 4:4 3:4 2:8~ | 3:4 4:4 5:4 4:4 | 3:8~ 2:8 |
1:4 2:4 3:4 4:4 | 5:4 4:4 3:4 2:4 | 1:4 2:4 0:4 -1:4 | 0:16~
`;
const THEATER_WARM_ROOTS = [0, 3, 0, 3, 1, 0, 3, 0];

// —— 终局：锣鼓喧天的快板（2/4）——
const FINALE = `
0:2 1:2 2:2 3:2 | 4:2 3:2 2:4~ | 3:2 4:2 5:2 4:2 | 3:4~ 2:4 |
1:2 2:2 3:2 4:2 | 5:2 4:2 3:2 2:2 | 1:2 2:2 0:2 -1:2 | 0:4~ r:4 |
5:2^ 5:1 6:1 5:2 4:2 | 3:2 4:2 5:4~ | 6:2 5:2 4:2 3:2 | 2:2 3:2 4:4~ |
5:2 4:2 3:2 2:2 | 3:2 2:2 1:2 0:2 | 1:2 2:2 -1:2 -2:2 | 0:6~ r:2
`;
const FINALE_ROOTS = [0, 3, 0, 3, 1, 0, 3, 0, 0, 3, 1, -1, 0, 3, 3, 0];

export const SCORES = {
  fanlouA: parseScore(FANLOU_A, 8, FANLOU_A_ROOTS),
  fanlouB: parseScore(FANLOU_B, 8, FANLOU_B_ROOTS),
  titleQin: parseScore(TITLE_QIN, 16, TITLE_ROOTS),
  titleXiao: parseScore(TITLE_XIAO, 16),
  theaterCold: parseScore(THEATER_COLD, 16, THEATER_COLD_ROOTS),
  theaterWarm: parseScore(THEATER_WARM, 16, THEATER_WARM_ROOTS),
  finale: parseScore(FINALE, 8, FINALE_ROOTS),
};
