/**
 * 纯手工文学级大宋戏台词库与题跋生成器（100% 本地原生，零网络/AI 依赖）
 */

const COMMENTARY_POOL = {
  steamBoost: [
    ['厨娘', '灶火旺，这碗橘子越蒸越飞！'],
    ['茶博士', '好一柱滚气，比点茶汤还沸！'],
    ['说书人', '借气腾空，一碗热汤拔地起！'],
  ],
  stunManager: [
    ['帮厨', '哈哈，掌柜被滚汤泼了个跳脚！'],
    ['掌柜', '哎哟烫死老夫也！谁的汤瓶？！'],
  ],
  cujuKick: [
    ['酒客', '好一脚风摆柳，踢得太准！'],
    ['说书人', '十二片蹴鞠凌空传热菜！'],
  ],
  drumBoom: [
    ['说书人', '醒木山响，震懵二楼掌柜！'],
    ['醉汉', '嗝——谁在楼里打闷雷？！'],
  ],
  officialHat: [
    ['茶客', '快瞧，赵通判长翅帽变跷跷板啦！'],
    ['通判', '怪哉，今日官帽怎地热乎乎？'],
  ],
  lanternFlight: [
    ['画眉', '走马灯借风起，护菜过寒窗！'],
    ['说书人', '一盏暖灯，莫叫热菜凉在夜里。'],
  ],
  floorUp: [
    ['说书人', '步步登高，热气未散！'],
    ['看客', '不走楼梯硬从天井飞上来！'],
  ],
  reset: [
    ['厨娘', '莫慌，灶上温着，咱再来！'],
    ['掌柜', '哼，看你们把私菜藏到几时！'],
  ],
  revealPullback: [
    ['老班主', '原来整座樊楼，只是老戏台四折屏风之一……'],
    ['夜风', '门外落雪了，台下空无一人，可热气还没散。'],
  ],
  curtainShield: [
    ['老班主', '红幕一拉，风雪进了不来，热汤留得住！'],
    ['场务', '丝绒挡寒风，幕后温灶如春！'],
  ],
  spotlightMelt: [
    ['司灯', '走马大灯扫过去，坚冰都化作春水了！'],
    ['老秀才', '好亮堂的一束暖光，照进冰封画屏里！'],
  ],
  borderBreak: [
    ['说书人', '一碗热菜撞破画框，串进别出戏去啦！'],
    ['画外人', '好一招破框借景，两出宋戏接上火了！'],
  ],
  hingeFold: [
    ['木匠', '合页咔哒一折，隔山也能传热汤！'],
    ['说书人', '折屏贴面相对，正是借力打力之妙！'],
  ],
  slideSwap: [
    ['画师', '好一手拉洋片移花接木！风景换了，法则也变！'],
    ['说书人', '抽出一片景，整座屏风都换了天时！'],
  ],
  iceShatter: [
    ['船家', '咔嚓冰开！汴河冰船终于活过来啦！'],
    ['说书人', '寒冰碎作琼花，暖灶热气正当时！'],
  ],
  gearPinball: [
    ['巧匠', '铜轮连弹！水运仪象把热菜送得飞起！'],
    ['看客', '叮当一撞，滚烫得直冒金星！'],
  ],
  chimeResonance: [
    ['乐师', '编钟三叠共振，声浪把热碗托上天枢！'],
    ['说书人', '金石之声起，整座机关坊都跟着醒了！'],
  ],
  lanternChain: [
    ['灯匠', '鱼龙灯一盏引一盏，夜里炸开千树星火！'],
    ['看客', '好热的气浪！越烧越旺，把雪都烘化了！'],
  ],
  warDrumAll: [
    ['鼓师', '醒木巨鼓震四屏！门外躲雪的百姓都听见了！'],
    ['众看客', '咦？老戏台今夜怎地这般热闹，快进去瞧瞧！'],
  ],
  bellowsGale: [
    ['帮厨', '大风箱一推，四折屏风借足八面春风！'],
    ['船家', '好风！风帆吃满，冰船破浪冲过桥去！'],
  ],
  pulleyCatch: [
    ['戏班', '高空吊钩稳稳捞住！荡过半个台面空投！'],
    ['看客', '凌空飞渡接热碗，这班主手稳得神了！'],
  ],
  leafRevived1: [
    ['门外百姓', '快进戏园子避雪！里头开演《汴河冰渡》了！'],
  ],
  leafRevived2: [
    ['二楼茶客', '百工齐鸣、钟鼓大作！老戏班今夜复活啦！'],
  ],
  leafRevived3: [
    ['满堂看客', '鱼龙千灯齐亮，整座戏台滚烫如昼！'],
  ],
  grandFinale: [
    ['老班主', '四屏破框合卷，满座烟火共此一夜！'],
  ],
};

export class TheaterScript {
  constructor() {
    this._lastIndexByEvent = new Map();
  }

  getReaction(ctx) {
    if (ctx.overrideText && ctx.overrideSpeaker) {
      return { speaker: ctx.overrideSpeaker, text: ctx.overrideText };
    }
    const list = COMMENTARY_POOL[ctx.eventType] || [['看客', '好身手，满台热气还在往外窜！']];
    const prevIdx = this._lastIndexByEvent.get(ctx.eventType) ?? -1;
    const idx = list.length > 1 ? (prevIdx + 1) % list.length : 0;
    this._lastIndexByEvent.set(ctx.eventType, idx);
    const item = list[idx];
    return { speaker: item[0], text: item[1] };
  }

  buildGrandEnding({ temp, maxCombo, audience, hops, elapsed }) {
    if (audience >= 88) {
      const comboNote = maxCombo >= 2 ? `（更创下 ${maxCombo} 连破框传菜奇招）` : '';
      return {
        seal: '滿堂\n大彩',
        title: '四屏合卷，一碗热菜暖透百年戏台',
        story: `亥时初的一碗蟹酿橙，穿樊楼、化汴河、震编钟、燃鱼龙${comboNote}，终将四折冰冷残屏合为一卷不夜汴京。${audience}位风雪夜归人挤满百年老看台，满堂掌声把屋顶积雪都烘作金烟。`,
        poem: `莫道空台孤灯冷，一缕灶火破画来。\n四折屏开春色满，人间烟火正重排。`,
      };
    }
    if (temp >= 55) {
      return {
        seal: '戲暖\n人歸',
        title: '残雪融尽，老戏班今夜不散场',
        story: `热汤未凉，八方看客踏雪推门而入。折屏合页收拢又展平，樊楼厨娘、冰渡船夫、机关巧匠与点灯画眉在同一个舞台上碰了杯。`,
        poem: `醒木惊风催鼓起，鱼龙百盏照长街。\n戏匣虽小容天地，热气腾时百客来。`,
      };
    }
    return {
      seal: '煙火\n重燃',
      title: '虽经风雪折腾，整座戏台滚烫如初',
      story: `历经 ${hops} 次借身飞渡、最高 ${maxCombo} 连破框，你硬生生用一口滚烫烟火把将拆的老瓦舍演成全城最暖的灯市。`,
      poem: `雪落百年檐角冷，心头灶火未曾灰。\n今宵看罢梦华卷，明朝戏鼓再惊雷。`,
    };
  }
}
