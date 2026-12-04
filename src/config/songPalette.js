/**
 * 大宋市井「陶土微缩 × 绢本设色」美术总纲
 *
 * 依据美术参考定调：
 *  - 晴天奶油墙 / 钴蓝百叶 / 珊瑚红瓦 / 薄荷青水 —— 定格动画黏土市集的饱和主色；
 *  - 所有暗部都不是黑，而是偏暖的陶土棕，避免写实脏灰；
 *  - 冷色只作为天光反射与边缘补光出现，永不做大面积阴影。
 */
export const SONG_PALETTE = {
  // —— 基础 ——
  ink: 0x3a2a22,          // 暖褐墨（不用纯黑）
  paper: 0xfdf3de,        // 米白宣纸
  paperWarm: 0xf8e6c4,

  // —— 木构（改成蜜色暖木，而非深酱色）——
  timberDark: 0x8a5535,
  timberWarm: 0xb57a4e,
  timberLight: 0xd9a97a,

  // —— 墙面 ——
  plasterWarm: 0xf6e3ae,  // 奶油黄（参考主墙色）
  plasterCool: 0xd7ebf2,  // 天光青白
  wallSun: 0xf9d77a,      // 阳光柠檬黄
  wallCream: 0xfdf6e6,

  // —— 青瓷 / 水 ——
  celadon: 0x4fbfab,
  celadonBright: 0x8fe8d2,
  mint: 0x93d9b8,
  mintDeep: 0x4a9c86,
  waterTeal: 0x2e8f92,
  waterShallow: 0x7fd0cf,

  // —— 朱砂 / 珊瑚（全面提亮去浊）——
  cinnabar: 0xe2503a,
  vermilion: 0xee6a45,
  terracotta: 0xd4553c,
  roofCoral: 0xe85a34,
  roofDeep: 0xc43f26,

  // —— 金 · 琥珀 ——
  gold: 0xf2bd45,
  goldDeep: 0xc9912a,
  amberGlow: 0xffb347,

  // —— 钴蓝（参考里的百叶与招牌色，极关键）——
  cobalt: 0x2f6ac8,
  cobaltDeep: 0x1f4c96,
  cobaltPale: 0x8cc0e8,
  indigo: 0x2f5fa8,
  slateNight: 0x2b4a68,

  // —— 天光 ——
  skyTop: 0x4fa8e0,
  skyHorizon: 0xa9dcf2,
  cloudWhite: 0xfdfbf3,

  // —— 市集辅色 ——
  orangeCrab: 0xf2762c,
  apricot: 0xf9a35c,
  blossom: 0xf5aac4,
  leafGreen: 0x5aa85f,
  bamboo: 0xe3c688,
  sandStone: 0xefdcae,
  sandShadow: 0xc2a075,
  canvasStripe: 0xfdf6e6,

  // —— 陶土明暗（材质层用）——
  clayShadow: 0xa8785c,
  clayLift: 0xffe9c9,
};

export const FLOOR_LAYOUT = {
  width: 24,
  floor1Y: 0,
  floor2Y: 7.2,
  floor3Y: 14.4,
  roofY: 21.6,
  wallLeft: -11.5,
  wallRight: 11.5,
  // 1F -> 2F 传菜口（右侧）; 2F -> 3F 挑空天井（左侧）
  hatch12: { xMin: 5.6, xMax: 8.4, y: 7.2 },
  hatch23: { xMin: -8.4, xMax: -5.4, y: 14.4 },
  checkpoints: [
    { floor: 1, x: -7.8, y: 1.5, label: '一楼后厨灶台' },
    { floor: 2, x: 7.0, y: 8.8, label: '二楼传菜温灶' },
    { floor: 3, x: -6.8, y: 16.0, label: '三楼廊下炭炉' },
  ],
  goal: { x: 8.8, y: 15.65, radius: 1.5 },
};
