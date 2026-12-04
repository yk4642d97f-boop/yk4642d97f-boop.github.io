/**
 * 宋代配色与楼阁空间布局常量（为 12月18日 赛题热插拔预留数据驱动配置）
 */
export const SONG_PALETTE = {
  ink: 0x241d18,
  paper: 0xf4ebd6,
  timberDark: 0x4c2d1f,
  timberWarm: 0x73442c,
  timberLight: 0xa66e46,
  plasterWarm: 0xe6d6b8,
  plasterCool: 0xcbd4d9,
  celadon: 0x6ca193,
  celadonBright: 0x8bc7b6,
  cinnabar: 0xc93d2b,
  gold: 0xe3a832,
  amberGlow: 0xffb347,
  indigo: 0x2c4257,
  slateNight: 0x162133,
  orangeCrab: 0xe87b24,
  bamboo: 0xc9a86a,
  terracotta: 0xb85239,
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
