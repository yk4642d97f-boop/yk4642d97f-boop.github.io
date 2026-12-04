/**
 * 100% 无文字宋代丝帛手卷引导与分剧场实时三步导引条（零汉字、零英文、零数字、零 <text>）
 * - #guide-scroll-modal：4 画印分页（0: 樊樓 / 1: 汴河冰渡 / 2: 瓦舍機關坊 / 3: 寒夜魚龍燈市），共 12 幅动态水墨描金图卷
 * - #theater-guide-strip：按当前所在剧场实时切换 3 枚步骤印记（进行中呼吸闪烁、已完成鎏金点亮，点击触发 3D 路标脉冲）
 */

const TAB0_FANLOU = [
  // 1) 附身跃迁（左键/长空格 + 水墨涟漪）
  `<svg class="vignette-svg" viewBox="0 0 220 148" aria-hidden="true">
    <defs>
      <radialGradient id="g-ink1" cx="38%" cy="62%" r="55%">
        <stop offset="0%" stop-color="#ffd56b" stop-opacity="0.35"/>
        <stop offset="100%" stop-color="#241d18" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect x="8" y="8" width="204" height="132" rx="10" fill="url(#g-ink1)" stroke="rgba(166,110,70,0.28)" stroke-width="1.2"/>
    <g transform="translate(26,22)">
      <rect x="0" y="0" width="22" height="32" rx="11" fill="#f7eed6" stroke="#241d18" stroke-width="2"/>
      <path d="M1,14 L21,14 M11,1 L11,14" stroke="#241d18" stroke-width="1.5"/>
      <path d="M2,13 L2,10 A9,9 0 0,1 10,2 L10,13 Z" fill="#c63d2f" class="vg-pulse-click"/>
      <rect x="28" y="18" width="42" height="11" rx="4" fill="#f7eed6" stroke="#241d18" stroke-width="1.8" class="vg-pulse-click"/>
      <line x1="36" y1="23.5" x2="62" y2="23.5" stroke="#c63d2f" stroke-width="2" stroke-linecap="round"/>
    </g>
    <g transform="translate(66,102)">
      <ellipse cx="0" cy="14" rx="22" ry="6" fill="rgba(36,29,24,0.16)"/>
      <rect x="-15" y="-12" width="30" height="24" rx="4" fill="#b8844c" stroke="#241d18" stroke-width="2"/>
      <line x1="-15" y1="-4" x2="15" y2="-4" stroke="#241d18" stroke-width="1.6"/>
      <line x1="-15" y1="4" x2="15" y2="4" stroke="#241d18" stroke-width="1.6"/>
      <circle cx="0" cy="-2" r="14" fill="none" stroke="#241d18" stroke-width="2" stroke-dasharray="6 4" class="vg-ink-ripple"/>
      <circle cx="0" cy="-2" r="24" fill="none" stroke="#e3a832" stroke-width="1.6" class="vg-ink-ripple-delay"/>
    </g>
    <g transform="translate(164,96)">
      <ellipse cx="0" cy="20" rx="20" ry="5" fill="rgba(36,29,24,0.16)"/>
      <path d="M-11,18 L-7,-6 L7,-6 L11,18 Z" fill="#4b777c" stroke="#241d18" stroke-width="2"/>
      <circle cx="0" cy="-13" r="7" fill="#f0c7a8" stroke="#241d18" stroke-width="1.8"/>
      <rect x="-20" y="-23" width="40" height="4.5" rx="2" fill="#c63d2f" stroke="#241d18" stroke-width="1.6"/>
      <circle cx="0" cy="-27" r="14" fill="none" stroke="#e3a832" stroke-width="2" class="vg-target-ring"/>
    </g>
    <path d="M68,84 Q116,32 162,70" fill="none" stroke="#c63d2f" stroke-width="3" stroke-linecap="round" stroke-dasharray="6 5" class="vg-arc-flow"/>
    <circle cx="68" cy="84" r="6" fill="#ffdf7a" stroke="#c63d2f" stroke-width="2" class="vg-spirit-hop"/>
  </svg>`,

  // 2) 四向/右键蓄力抛射 + 吊篮开闸上楼
  `<svg class="vignette-svg" viewBox="0 0 220 148" aria-hidden="true">
    <rect x="8" y="8" width="204" height="132" rx="10" fill="rgba(108,161,147,0.08)" stroke="rgba(166,110,70,0.28)" stroke-width="1.2"/>
    <g transform="translate(36,34)">
      <rect x="-9" y="-22" width="18" height="16" rx="4" fill="#f7eed6" stroke="#241d18" stroke-width="1.6" class="vg-up-press"/>
      <polygon points="0,-18 -4.5,-11 4.5,-11" fill="#c63d2f"/>
      <rect x="-29" y="-3" width="18" height="16" rx="4" fill="#f7eed6" stroke="#241d18" stroke-width="1.6"/>
      <polygon points="-24,5 -17,1 -17,9" fill="#241d18"/>
      <rect x="-9" y="-3" width="18" height="16" rx="4" fill="#f7eed6" stroke="#241d18" stroke-width="1.6"/>
      <polygon points="0,9 -4.5,2 4.5,2" fill="#241d18"/>
      <rect x="11" y="-3" width="18" height="16" rx="4" fill="#f7eed6" stroke="#241d18" stroke-width="1.6"/>
      <polygon points="24,5 17,1 17,9" fill="#241d18"/>
    </g>
    <line x1="20" y1="122" x2="146" y2="122" stroke="#4c2d1f" stroke-width="4" stroke-linecap="round"/>
    <line x1="20" y1="62" x2="126" y2="62" stroke="#4c2d1f" stroke-width="4" stroke-linecap="round"/>
    <line x1="186" y1="62" x2="204" y2="62" stroke="#4c2d1f" stroke-width="4" stroke-linecap="round"/>
    <rect x="130" y="59" width="24" height="5" rx="2" fill="#e3a832" stroke="#241d18" stroke-width="1.2" class="vg-shutter-l"/>
    <rect x="158" y="59" width="24" height="5" rx="2" fill="#e3a832" stroke="#241d18" stroke-width="1.2" class="vg-shutter-r"/>
    <line x1="156" y1="16" x2="156" y2="108" stroke="#c9a86a" stroke-width="1.8" stroke-dasharray="3 3"/>
    <g class="vg-pulley-lift">
      <rect x="140" y="96" width="32" height="9" rx="3" fill="#c9a86a" stroke="#241d18" stroke-width="1.8"/>
      <circle cx="156" cy="91" r="6" fill="#e87b24" stroke="#241d18" stroke-width="1.6"/>
    </g>
    <path d="M58,112 Q102,68 144,96" fill="none" stroke="#e3a832" stroke-width="2.4" stroke-dasharray="4 4"/>
    <circle cx="58" cy="112" r="11" fill="none" stroke="#c63d2f" stroke-width="2.5" class="vg-charge-ring"/>
    <path d="M50,112 A8,8 0 0,0 66,112 Z" fill="#6ca193" stroke="#241d18" stroke-width="1.6"/>
    <circle cx="58" cy="109" r="5" fill="#e87b24"/>
  </svg>`,

  // 3) 汤瓶/醒木鼓晕掌柜 + 走马灯过月洞门
  `<svg class="vignette-svg" viewBox="0 0 220 148" aria-hidden="true">
    <rect x="8" y="8" width="204" height="132" rx="10" fill="rgba(227,168,50,0.08)" stroke="rgba(166,110,70,0.28)" stroke-width="1.2"/>
    <g transform="translate(36,96)">
      <path d="M-9,18 L-7,-2 L7,-2 L9,18 Z" fill="#d47e39" stroke="#241d18" stroke-width="1.8"/>
      <path d="M7,4 Q16,-2 18,-10" fill="none" stroke="#d47e39" stroke-width="3" stroke-linecap="round"/>
      <ellipse cx="32" cy="-6" rx="14" ry="8" fill="rgba(255,250,235,0.88)" stroke="#6ca193" stroke-width="1.4" class="vg-steam-puff"/>
    </g>
    <g transform="translate(88,100)" class="vg-manager-dizzy">
      <path d="M-9,16 L-6,-6 L6,-6 L9,16 Z" fill="#3b2d4a" stroke="#241d18" stroke-width="1.8"/>
      <circle cx="0" cy="-12" r="6.5" fill="#f0c7a8" stroke="#241d18" stroke-width="1.6"/>
      <circle cx="-6" cy="-22" r="2.2" fill="#ffd25a"/>
      <circle cx="0" cy="-24" r="2.5" fill="#ffd25a"/>
      <circle cx="6" cy="-22" r="2.2" fill="#ffd25a"/>
    </g>
    <line x1="112" y1="22" x2="112" y2="126" stroke="rgba(166,110,70,0.32)" stroke-width="1.4" stroke-dasharray="4 4"/>
    <path d="M198,42 Q170,40 144,44" fill="none" stroke="#7cb8e8" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M200,56 Q172,54 146,58" fill="none" stroke="#7cb8e8" stroke-width="2.6" stroke-linecap="round"/>
    <g transform="translate(158,76)" class="vg-lantern-glide">
      <circle cx="0" cy="-6" r="22" fill="rgba(255,200,92,0.28)" stroke="#e3a832" stroke-width="1.8" stroke-dasharray="5 3"/>
      <rect x="-10" y="0" width="20" height="22" rx="3" fill="#ffdf99" stroke="#4c2d1f" stroke-width="1.8"/>
      <path d="M-8,-14 A8,8 0 0,0 8,-14 Z" fill="#6ca193" stroke="#241d18" stroke-width="1.5"/>
      <circle cx="0" cy="-17" r="4.5" fill="#e87b24"/>
    </g>
  </svg>`,
];

const TAB1_BIANHE = [
  // 1) 点按金合页折成 V 形 -> 破框入汴河
  `<svg class="vignette-svg" viewBox="0 0 220 148" aria-hidden="true">
    <rect x="8" y="8" width="204" height="132" rx="10" fill="rgba(227,168,50,0.08)" stroke="rgba(166,110,70,0.28)" stroke-width="1.2"/>
    <polygon points="36,36 104,48 104,118 36,126" fill="rgba(214,190,148,0.65)" stroke="#1e1613" stroke-width="3"/>
    <polygon points="184,36 116,48 116,118 184,126" fill="rgba(155,205,232,0.45)" stroke="#1e1613" stroke-width="3"/>
    <circle cx="110" cy="82" r="9" fill="#e3a832" stroke="#c63d2f" stroke-width="2.4" class="vg-hinge-pop"/>
    <path d="M84,26 A28,28 0 0,1 136,26" fill="none" stroke="#c63d2f" stroke-width="2.2" stroke-linecap="round"/>
    <polygon points="90,29 81,27 86,20" fill="#c63d2f"/>
    <polygon points="130,29 139,27 134,20" fill="#c63d2f"/>
    <path d="M58,86 Q110,54 164,86" fill="none" stroke="#ff9b29" stroke-width="3" stroke-dasharray="6 4"/>
    <circle cx="58" cy="86" r="6" fill="#ffdf7a" stroke="#c63d2f" stroke-width="2" class="vg-cross-dish"/>
  </svg>`,

  // 2) 大红帷幕挡雪 + 聚光暖灯化冰船
  `<svg class="vignette-svg" viewBox="0 0 220 148" aria-hidden="true">
    <rect x="8" y="8" width="204" height="132" rx="10" fill="rgba(124,184,232,0.1)" stroke="rgba(166,110,70,0.28)" stroke-width="1.2"/>
    <g stroke="#7cb8e8" stroke-width="2" stroke-dasharray="2 5">
      <line x1="62" y1="14" x2="62" y2="38"/>
      <line x1="86" y1="14" x2="86" y2="38"/>
      <line x1="110" y1="14" x2="110" y2="38"/>
    </g>
    <g class="vg-curtain-slide">
      <line x1="42" y1="36" x2="132" y2="36" stroke="#e3a832" stroke-width="3"/>
      <rect x="48" y="38" width="78" height="16" rx="3" fill="#a8251e" stroke="#241d18" stroke-width="1.6"/>
    </g>
    <g transform="translate(154,28)">
      <polygon points="-8,0 8,0 12,14 -12,14" fill="#e3a832" stroke="#241d18" stroke-width="1.6"/>
      <polygon points="-10,14 10,14 28,88 -28,88" fill="rgba(255,217,125,0.28)" class="vg-spot-beam"/>
    </g>
    <g transform="translate(148,108)">
      <rect x="-22" y="-12" width="44" height="24" rx="4" fill="rgba(155,220,255,0.45)" stroke="#5ea7de" stroke-width="1.6" stroke-dasharray="4 3"/>
      <rect x="-18" y="-4" width="36" height="10" rx="3" fill="#7c4b2e" stroke="#241d18" stroke-width="1.6"/>
      <polygon points="0,-22 12,-4 -12,-4" fill="#f4ead2" stroke="#241d18" stroke-width="1.4"/>
    </g>
  </svg>`,

  // 3) 虹桥水转翻车击碎冰穹 -> 送达虹桥渡口
  `<svg class="vignette-svg" viewBox="0 0 220 148" aria-hidden="true">
    <rect x="8" y="8" width="204" height="132" rx="10" fill="rgba(227,168,50,0.08)" stroke="rgba(166,110,70,0.28)" stroke-width="1.2"/>
    <path d="M26,120 Q110,64 194,76" fill="none" stroke="#7c4b2e" stroke-width="8" stroke-linecap="round"/>
    <g transform="translate(86,86)">
      <circle cx="0" cy="0" r="18" fill="none" stroke="#c78d3a" stroke-width="3.5" class="vg-wheel-spin"/>
      <line x1="-18" y1="0" x2="18" y2="0" stroke="#7c4b2e" stroke-width="2" class="vg-wheel-spin"/>
      <line x1="0" y1="-18" x2="0" y2="18" stroke="#7c4b2e" stroke-width="2" class="vg-wheel-spin"/>
    </g>
    <path d="M96,74 Q134,36 168,60" fill="none" stroke="#ff9b29" stroke-width="2.8" stroke-dasharray="5 4"/>
    <g transform="translate(170,66)">
      <polygon points="0,-16 14,-4 10,12 -10,12 -14,-4" fill="rgba(155,220,255,0.45)" stroke="#76b8f5" stroke-width="1.8" class="vg-hinge-pop"/>
      <circle cx="0" cy="0" r="6" fill="#ffd25a"/>
    </g>
  </svg>`,
];

const TAB2_JIGUAN = [
  // 1) 醒木巨鼓震醒三、四折戏屏
  `<svg class="vignette-svg" viewBox="0 0 220 148" aria-hidden="true">
    <rect x="8" y="8" width="204" height="132" rx="10" fill="rgba(108,161,147,0.09)" stroke="rgba(166,110,70,0.28)" stroke-width="1.2"/>
    <g transform="translate(66,94)">
      <rect x="-18" y="8" width="36" height="12" rx="3" fill="#5e3723" stroke="#241d18" stroke-width="1.6"/>
      <circle cx="0" cy="-2" r="20" fill="#c63d2f" stroke="#241d18" stroke-width="2"/>
      <circle cx="0" cy="-2" r="13" fill="#f5e5c4"/>
      <circle cx="0" cy="-2" r="28" fill="none" stroke="#e3a832" stroke-width="2.2" class="vg-ink-ripple"/>
      <circle cx="0" cy="-2" r="38" fill="none" stroke="#ff9b29" stroke-width="1.6" class="vg-ink-ripple-delay"/>
    </g>
    <rect x="132" y="34" width="54" height="86" rx="5" fill="rgba(108,161,147,0.38)" stroke="#1e1613" stroke-width="2.4"/>
    <circle cx="159" cy="68" r="15" fill="none" stroke="#ffd25a" stroke-width="2.4" class="vg-hinge-pop"/>
  </svg>`,

  // 2) 弹射铜轮 + 编钟二叠共振解除双锁
  `<svg class="vignette-svg" viewBox="0 0 220 148" aria-hidden="true">
    <rect x="8" y="8" width="204" height="132" rx="10" fill="rgba(108,161,147,0.09)" stroke="rgba(166,110,70,0.28)" stroke-width="1.2"/>
    <g transform="translate(56,92)">
      <circle cx="0" cy="0" r="18" fill="#c78d3a" stroke="#241d18" stroke-width="2" class="vg-wheel-spin"/>
      <circle cx="0" cy="0" r="7" fill="#6ca193"/>
    </g>
    <path d="M72,82 Q110,36 146,72" fill="none" stroke="#ff9b29" stroke-width="2.6" stroke-dasharray="5 4"/>
    <g transform="translate(154,78)">
      <line x1="-26" y1="-22" x2="26" y2="-22" stroke="#5c3822" stroke-width="4" stroke-linecap="round"/>
      <polygon points="-18,-20 -10,-20 -7,-4 -21,-4" fill="#c78d3a" stroke="#241d18" stroke-width="1.4"/>
      <polygon points="-4,-20 4,-20 7,-2 -7,-2" fill="#c78d3a" stroke="#241d18" stroke-width="1.4"/>
      <polygon points="10,-20 18,-20 21,-4 7,-4" fill="#c78d3a" stroke="#241d18" stroke-width="1.4"/>
      <circle cx="0" cy="-10" r="24" fill="none" stroke="#ffd25a" stroke-width="2" class="vg-ink-ripple"/>
    </g>
  </svg>`,

  // 3) 破除天枢双印 -> 直冲浑象仪
  `<svg class="vignette-svg" viewBox="0 0 220 148" aria-hidden="true">
    <rect x="8" y="8" width="204" height="132" rx="10" fill="rgba(227,168,50,0.08)" stroke="rgba(166,110,70,0.28)" stroke-width="1.2"/>
    <g transform="translate(110,56)">
      <circle cx="-36" cy="0" r="10" fill="none" stroke="#ffd25a" stroke-width="3" class="vg-hinge-pop"/>
      <circle cx="36" cy="0" r="10" fill="none" stroke="#ffd25a" stroke-width="3" class="vg-hinge-pop"/>
      <circle cx="0" cy="0" r="24" fill="none" stroke="#c78d3a" stroke-width="3"/>
      <ellipse cx="0" cy="0" rx="14" ry="24" fill="none" stroke="#8bc7b6" stroke-width="2.4"/>
      <circle cx="0" cy="0" r="9" fill="#ff9b29" stroke="#241d18" stroke-width="1.6"/>
    </g>
    <path d="M58,118 Q84,82 108,68" fill="none" stroke="#e3a832" stroke-width="3" stroke-dasharray="5 4"/>
    <circle cx="58" cy="118" r="6" fill="#e87b24" stroke="#241d18" stroke-width="1.6" class="vg-cross-dish"/>
  </svg>`,
];

const TAB3_DENGSHI = [
  // 1) 后台大风箱或移入寒月窗借东风
  `<svg class="vignette-svg" viewBox="0 0 220 148" aria-hidden="true">
    <rect x="8" y="8" width="204" height="132" rx="10" fill="rgba(255,138,61,0.09)" stroke="rgba(166,110,70,0.28)" stroke-width="1.2"/>
    <g transform="translate(46,74)">
      <rect x="-16" y="-20" width="28" height="40" rx="4" fill="#5e3723" stroke="#241d18" stroke-width="2"/>
      <polygon points="12,-8 28,0 12,8" fill="#e3a832" stroke="#241d18" stroke-width="1.6"/>
    </g>
    <g stroke="#9fd6ff" stroke-width="2.8" stroke-linecap="round" class="vg-steam-puff">
      <line x1="82" y1="54" x2="152" y2="54"/>
      <line x1="90" y1="74" x2="176" y2="74"/>
      <line x1="82" y1="94" x2="152" y2="94"/>
    </g>
    <g class="vg-slide-move">
      <rect x="76" y="18" width="16" height="26" rx="3" fill="#7cb8e8" stroke="#241d18" stroke-width="1.6"/>
    </g>
  </svg>`,

  // 2) 梨花竹火筒借风连点 8 盏鱼龙灯
  `<svg class="vignette-svg" viewBox="0 0 220 148" aria-hidden="true">
    <rect x="8" y="8" width="204" height="132" rx="10" fill="rgba(255,138,61,0.09)" stroke="rgba(166,110,70,0.28)" stroke-width="1.2"/>
    <g transform="translate(44,108)">
      <rect x="-12" y="6" width="24" height="8" rx="2" fill="#402736" stroke="#241d18" stroke-width="1.6"/>
      <rect x="-5" y="-12" width="10" height="20" rx="2" fill="#c63d2f" stroke="#241d18" stroke-width="1.6"/>
    </g>
    <path d="M44,94 Q102,42 174,48" fill="none" stroke="#ff9b29" stroke-width="2.4" stroke-dasharray="4 4"/>
    <circle cx="80" cy="70" r="8" fill="#ffd275" stroke="#c63d2f" stroke-width="1.6" class="vg-hinge-pop"/>
    <circle cx="110" cy="54" r="8" fill="#ffd275" stroke="#c63d2f" stroke-width="1.6" class="vg-hinge-pop"/>
    <circle cx="142" cy="48" r="8" fill="#ffd275" stroke="#c63d2f" stroke-width="1.6" class="vg-hinge-pop"/>
    <circle cx="174" cy="48" r="8" fill="#ffd275" stroke="#c63d2f" stroke-width="1.6" class="vg-hinge-pop"/>
  </svg>`,

  // 3) 燕尾鸢直上点亮鳌山龙头主灯
  `<svg class="vignette-svg" viewBox="0 0 220 148" aria-hidden="true">
    <rect x="8" y="8" width="204" height="132" rx="10" fill="rgba(227,168,50,0.09)" stroke="rgba(166,110,70,0.28)" stroke-width="1.2"/>
    <g transform="translate(154,48)">
      <polygon points="0,-16 14,-5 10,12 -10,12 -14,-5" fill="#ffc95c" stroke="#c63d2f" stroke-width="2"/>
      <circle cx="0" cy="0" r="24" fill="none" stroke="#ffd25a" stroke-width="2" stroke-dasharray="4 4" class="vg-ink-ripple"/>
    </g>
    <g transform="translate(64,104)" class="vg-kite-rise">
      <polygon points="0,-10 22,6 -22,6" fill="#f5dfae" stroke="#4c2d1f" stroke-width="1.8"/>
      <circle cx="0" cy="-14" r="5" fill="#e87b24" stroke="#241d18" stroke-width="1.4"/>
    </g>
  </svg>`,
];

const ALL_TABS = [TAB0_FANLOU, TAB1_BIANHE, TAB2_JIGUAN, TAB3_DENGSHI];

const STRIP_ICONS_BY_THEATER = {
  'leaf-bianhe': [
    `<svg viewBox="0 0 36 28" width="30" height="24" aria-hidden="true">
      <polygon points="3,5 17,9 17,24 3,21" fill="rgba(246,238,220,0.22)" stroke="#e3a832" stroke-width="1.8"/>
      <polygon points="33,5 19,9 19,24 33,21" fill="rgba(246,238,220,0.22)" stroke="#e3a832" stroke-width="1.8"/>
      <circle cx="18" cy="16" r="4" fill="#c63d2f" stroke="#ffd56b" stroke-width="1.6"/>
    </svg>`,
    `<svg viewBox="0 0 36 28" width="30" height="24" aria-hidden="true">
      <line x1="4" y1="6" x2="32" y2="6" stroke="#e3a832" stroke-width="2"/>
      <rect x="7" y="7" width="22" height="6" rx="2" fill="#c63d2f" stroke="#ffd56b" stroke-width="1.2"/>
      <polygon points="18,13 26,25 10,25" fill="rgba(255,213,107,0.45)"/>
    </svg>`,
    `<svg viewBox="0 0 36 28" width="30" height="24" aria-hidden="true">
      <circle cx="11" cy="17" r="7" fill="none" stroke="#e3a832" stroke-width="2"/>
      <path d="M16,13 Q23,5 29,11" fill="none" stroke="#ff9b29" stroke-width="2"/>
      <polygon points="29,6 34,11 31,17 25,15" fill="#76b8f5" stroke="#fff" stroke-width="1"/>
    </svg>`,
  ],
  'leaf-jiguan': [
    `<svg viewBox="0 0 36 28" width="30" height="24" aria-hidden="true">
      <circle cx="18" cy="15" r="8" fill="#c63d2f" stroke="#ffd56b" stroke-width="1.8"/>
      <circle cx="18" cy="15" r="4.5" fill="#f5e5c4"/>
    </svg>`,
    `<svg viewBox="0 0 36 28" width="30" height="24" aria-hidden="true">
      <circle cx="10" cy="16" r="5.5" fill="#c78d3a" stroke="#ffd56b" stroke-width="1.5"/>
      <line x1="18" y1="7" x2="32" y2="7" stroke="#ffd56b" stroke-width="2"/>
      <polygon points="20,8 24,8 25,18 19,18" fill="#c78d3a"/>
      <polygon points="26,8 30,8 31,18 25,18" fill="#c78d3a"/>
    </svg>`,
    `<svg viewBox="0 0 36 28" width="30" height="24" aria-hidden="true">
      <circle cx="18" cy="14" r="9" fill="none" stroke="#8bc7b6" stroke-width="2"/>
      <ellipse cx="18" cy="14" rx="5" ry="9" fill="none" stroke="#ffd56b" stroke-width="1.5"/>
      <circle cx="18" cy="14" r="3" fill="#ff9b29"/>
    </svg>`,
  ],
  'leaf-dengshi': [
    `<svg viewBox="0 0 36 28" width="30" height="24" aria-hidden="true">
      <rect x="5" y="7" width="11" height="14" rx="2" fill="#7c4b2e" stroke="#e3a832" stroke-width="1.6"/>
      <line x1="19" y1="10" x2="32" y2="10" stroke="#9fd6ff" stroke-width="2" stroke-linecap="round"/>
      <line x1="19" y1="15" x2="34" y2="15" stroke="#9fd6ff" stroke-width="2" stroke-linecap="round"/>
      <line x1="19" y1="20" x2="31" y2="20" stroke="#9fd6ff" stroke-width="2" stroke-linecap="round"/>
    </svg>`,
    `<svg viewBox="0 0 36 28" width="30" height="24" aria-hidden="true">
      <circle cx="9" cy="17" r="4" fill="#ffd275" stroke="#c63d2f" stroke-width="1.4"/>
      <circle cx="18" cy="11" r="4" fill="#ffd275" stroke="#c63d2f" stroke-width="1.4"/>
      <circle cx="27" cy="15" r="4" fill="#ffd275" stroke="#c63d2f" stroke-width="1.4"/>
    </svg>`,
    `<svg viewBox="0 0 36 28" width="30" height="24" aria-hidden="true">
      <polygon points="6,20 14,13 22,20" fill="#f5dfae" stroke="#ffd56b" stroke-width="1.4"/>
      <polygon points="26,5 32,10 29,17 23,15" fill="#ffc95c" stroke="#c63d2f" stroke-width="1.5"/>
    </svg>`,
  ],
};

export class WordlessGuide {
  constructor({ modalRoot, stripEl, onPauseChange, onPingStep }) {
    this.modalRoot = modalRoot;
    this.stripEl = stripEl;
    this.onPauseChange = onPauseChange;
    this.onPingStep = onPingStep;
    this.isOpen = false;
    this.activeTab = 0; // 0: 樊樓, 1: 冰渡, 2: 機關, 3: 魚龍
    this.theaterUnlocked = false;
    this.wave2Unlocked = false;
    this.currentStripTheater = null;

    this._buildModal();
    this._buildStrip();
  }

  _buildModal() {
    const backdrop = document.createElement('div');
    backdrop.id = 'guide-scroll-modal';
    backdrop.className = 'guide-scroll-backdrop hidden';

    backdrop.innerHTML = `
      <div class="silk-handscroll" role="dialog" aria-modal="true">
        <div class="scroll-roller scroll-roller-left">
          <span class="roller-cap"></span>
          <span class="roller-rod"></span>
          <span class="roller-cap"></span>
        </div>
        <div class="scroll-canvas">
          <div class="scroll-header">
            <div class="guide-tabs">
              <button class="guide-tab active" data-tab="0" type="button">
                <svg viewBox="0 0 36 36" width="24" height="24" aria-hidden="true">
                  <path d="M7,19 A11,10 0 0,0 29,19 Z" fill="#6ca193" stroke="#241d18" stroke-width="2"/>
                  <circle cx="18" cy="15" r="5.5" fill="#e87b24" stroke="#241d18" stroke-width="1.6"/>
                  <path d="M13,8 Q11,5 13,2 M18,7 Q20,4 18,1 M23,8 Q21,5 23,2" fill="none" stroke="#e3a832" stroke-width="2" stroke-linecap="round"/>
                </svg>
              </button>
              <button class="guide-tab locked" data-tab="1" type="button">
                <svg viewBox="0 0 36 36" width="24" height="24" aria-hidden="true">
                  <path d="M5,24 Q18,13 31,24" fill="none" stroke="#4c2d1f" stroke-width="3" stroke-linecap="round"/>
                  <polygon points="18,8 25,18 11,18" fill="#7cb8e8" stroke="#241d18" stroke-width="1.6"/>
                  <rect x="9" y="20" width="18" height="6" rx="2" fill="#7c4b2e" stroke="#241d18" stroke-width="1.4"/>
                </svg>
              </button>
              <button class="guide-tab locked" data-tab="2" type="button">
                <svg viewBox="0 0 36 36" width="24" height="24" aria-hidden="true">
                  <circle cx="18" cy="18" r="10" fill="none" stroke="#c78d3a" stroke-width="3"/>
                  <ellipse cx="18" cy="18" rx="5.5" ry="10" fill="none" stroke="#6ca193" stroke-width="2"/>
                  <circle cx="18" cy="18" r="3.5" fill="#e3a832"/>
                </svg>
              </button>
              <button class="guide-tab locked" data-tab="3" type="button">
                <svg viewBox="0 0 36 36" width="24" height="24" aria-hidden="true">
                  <ellipse cx="18" cy="18" rx="10" ry="7.5" fill="#ff9b29" stroke="#241d18" stroke-width="1.8"/>
                  <polygon points="6,18 1,13 1,23" fill="#c63d2f" stroke="#241d18" stroke-width="1.4"/>
                  <circle cx="22" cy="16.5" r="2" fill="#241d18"/>
                </svg>
              </button>
            </div>
            <button id="btn-guide-close" class="seal-close-stamp" type="button">
              <svg viewBox="0 0 32 32" width="20" height="20" aria-hidden="true">
                <path d="M16,4 C21,10 24,14 23,20 C22,25 18,28 16,28 C12,28 9,24 10,19 C11,15 14,13 13,9 C15,11 17,9 16,4 Z" fill="#fff6e5"/>
                <circle cx="16" cy="21" r="3" fill="#c63d2f"/>
              </svg>
            </button>
          </div>
          <div class="guide-vignettes-grid"></div>
          <div class="guide-dots-row">
            <span class="guide-dot active"></span>
            <span class="guide-dot"></span>
            <span class="guide-dot"></span>
          </div>
        </div>
        <div class="scroll-roller scroll-roller-right">
          <span class="roller-cap"></span>
          <span class="roller-rod"></span>
          <span class="roller-cap"></span>
        </div>
      </div>
    `;

    this.modalRoot.appendChild(backdrop);
    this.backdropEl = backdrop;
    this.gridEl = backdrop.querySelector('.guide-vignettes-grid');
    this.tabEls = [...backdrop.querySelectorAll('.guide-tab')];
    this.dotEls = [...backdrop.querySelectorAll('.guide-dot')];

    this.tabEls.forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.tab);
        if (idx === 1 && !this.theaterUnlocked) return;
        if ((idx === 2 || idx === 3) && !this.wave2Unlocked) return;
        this.setTab(idx);
      });
    });

    backdrop.querySelector('#btn-guide-close').addEventListener('click', () => this.close());
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.close();
    });

    this._renderTab();
  }

  _buildStrip() {
    this._renderStripForTheater('leaf-bianhe');
    this.stripEl.addEventListener('click', () => {
      this.onPingStep?.();
    });
  }

  _renderStripForTheater(theaterId) {
    if (this.currentStripTheater === theaterId) return;
    this.currentStripTheater = theaterId;
    const icons = STRIP_ICONS_BY_THEATER[theaterId] || STRIP_ICONS_BY_THEATER['leaf-bianhe'];
    this.stripEl.innerHTML = `
      <div class="strip-item" data-step-idx="0">${icons[0]}</div>
      <div class="strip-sep"></div>
      <div class="strip-item" data-step-idx="1">${icons[1]}</div>
      <div class="strip-sep"></div>
      <div class="strip-item" data-step-idx="2">${icons[2]}</div>
    `;
  }

  _renderTab() {
    const list = ALL_TABS[this.activeTab] || ALL_TABS[0];
    this.gridEl.innerHTML = '';
    list.forEach((svgHtml, i) => {
      const card = document.createElement('div');
      card.className = 'guide-vignette-card';
      card.innerHTML = svgHtml;
      card.addEventListener('mouseenter', () => this._highlightDot(i));
      card.addEventListener('click', () => {
        card.classList.remove('boost');
        void card.offsetWidth;
        card.classList.add('boost');
        this._highlightDot(i);
      });
      this.gridEl.appendChild(card);
    });
    this.tabEls.forEach((el, idx) => el.classList.toggle('active', idx === this.activeTab));
    this._highlightDot(0);
  }

  _highlightDot(index) {
    this.dotEls.forEach((d, i) => d.classList.toggle('active', i === index));
  }

  setTheaterUnlocked(flag, wave2 = false) {
    this.theaterUnlocked = Boolean(flag);
    this.wave2Unlocked = Boolean(wave2);
    if (this.tabEls[1]) this.tabEls[1].classList.toggle('locked', !this.theaterUnlocked);
    if (this.tabEls[2]) this.tabEls[2].classList.toggle('locked', !this.wave2Unlocked);
    if (this.tabEls[3]) this.tabEls[3].classList.toggle('locked', !this.wave2Unlocked);
  }

  setTab(tabIdx) {
    if (tabIdx === 1 && !this.theaterUnlocked) tabIdx = 0;
    if ((tabIdx === 2 || tabIdx === 3) && !this.wave2Unlocked) tabIdx = this.theaterUnlocked ? 1 : 0;
    this.activeTab = Math.max(0, Math.min(3, tabIdx));
    this._renderTab();
  }

  open(tabIdx = null) {
    if (tabIdx !== null) this.setTab(tabIdx);
    this.isOpen = true;
    this.backdropEl.classList.remove('hidden');
    requestAnimationFrame(() => this.backdropEl.classList.add('open'));
    this.onPauseChange?.(true);
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.backdropEl.classList.remove('open');
    setTimeout(() => {
      if (!this.isOpen) this.backdropEl.classList.add('hidden');
    }, 240);
    this.onPauseChange?.(false);
  }

  toggle(defaultTab = null) {
    if (this.isOpen) this.close();
    else this.open(defaultTab);
  }

  showTheaterStrip() {
    this.stripEl.classList.remove('hidden');
    this.stripEl.style.opacity = '1';
  }

  hideTheaterStrip() {
    this.stripEl.classList.add('hidden');
  }

  syncTheaterStrip(theaterGuidance) {
    if (!theaterGuidance || this.stripEl.classList.contains('hidden')) return;
    this._renderStripForTheater(theaterGuidance.theaterId);
    const items = this.stripEl.querySelectorAll('.strip-item');
    items.forEach((item, idx) => {
      const done = Boolean(theaterGuidance.steps?.[idx]);
      const isActive = idx === theaterGuidance.activeStepIdx && !done;
      item.classList.toggle('done', done);
      item.classList.toggle('active-step', isActive);
    });
  }
}
