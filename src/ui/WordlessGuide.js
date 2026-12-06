/**
 * 100% 无文字宋代丝帛手卷引导与分剧场实时三步导引条（零汉字、零英文、零数字、零 <text>）
 * - #guide-scroll-modal：4 画印分页（0: 樊樓 / 1: 汴河虹橋 / 2: 瓦舍機關坊 / 3: 寒夜魚龍燈市），共 12 幅动态水墨描金图卷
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
  // 1) 影不受框：灯在画外，影子横跨两扇画框，把菜捎过去（左键按住拖 = 主签）
  `<svg class="vignette-svg" viewBox="0 0 220 148" aria-hidden="true">
    <rect x="8" y="8" width="204" height="132" rx="10" fill="rgba(227,168,50,0.08)" stroke="rgba(166,110,70,0.28)" stroke-width="1.2"/>
    <rect x="18" y="46" width="88" height="86" rx="3" fill="rgba(214,190,148,0.55)" stroke="#1e1613" stroke-width="3"/>
    <rect x="114" y="46" width="88" height="86" rx="3" fill="rgba(155,205,232,0.45)" stroke="#1e1613" stroke-width="3"/>
    <g transform="translate(110,18)">
      <polygon points="-9,-6 9,-6 12,6 -12,6" fill="#e8583a" stroke="#241d18" stroke-width="1.5"/>
      <circle cx="0" cy="9" r="3.5" fill="#ffd36b"/>
      <polygon points="-3,12 3,12 30,74 -30,74" fill="rgba(255,226,160,0.25)"/>
    </g>
    <g class="vg-slide-move">
      <path d="M86,92 q6,-12 18,-8 q8,-12 20,-4 q12,-4 14,8 q8,4 2,12 l-54,0 q-8,-4 0,-8 z" fill="#141a3c" opacity="0.85"/>
      <circle cx="110" cy="80" r="6" fill="#ff9b29" stroke="#c63d2f" stroke-width="2"/>
    </g>
    <g transform="translate(30,16)">
      <rect x="0" y="0" width="18" height="26" rx="9" fill="#f7eed6" stroke="#241d18" stroke-width="1.8"/>
      <path d="M1,11 L17,11 M9,1 L9,11" stroke="#241d18" stroke-width="1.3"/>
      <path d="M2,10 L2,8 A7,7 0 0,1 8,2 L8,10 Z" fill="#c63d2f" class="vg-pulse-click"/>
    </g>
  </svg>`,

  // 2) 贴影为实、离影为虚：滚轮让影人贴近画面（影小、清、踩得住）或退向灯焰（影大、虚、一踩就空）
  `<svg class="vignette-svg" viewBox="0 0 220 148" aria-hidden="true">
    <rect x="8" y="8" width="204" height="132" rx="10" fill="rgba(108,161,147,0.08)" stroke="rgba(166,110,70,0.28)" stroke-width="1.2"/>
    <g transform="translate(101,18)">
      <rect x="0" y="0" width="18" height="28" rx="9" fill="#f7eed6" stroke="#241d18" stroke-width="1.8"/>
      <rect x="7" y="5" width="4" height="8" rx="2" fill="#c63d2f" class="vg-pulse-click"/>
      <polygon points="9,-8 4,-2 14,-2" fill="#241d18"/>
      <polygon points="9,36 4,30 14,30" fill="#241d18"/>
    </g>
    <line x1="110" y1="56" x2="110" y2="132" stroke="rgba(166,110,70,0.32)" stroke-width="1.4" stroke-dasharray="4 4"/>
    <path d="M34,104 q4,-8 12,-5 q6,-8 14,-3 q8,-3 10,5 q6,3 1,8 l-37,0 q-5,-3 0,-5 z" fill="#141a3c"/>
    <circle cx="52" cy="92" r="6" fill="#ff9b29" stroke="#c63d2f" stroke-width="2"/>
    <circle cx="52" cy="92" r="11" fill="none" stroke="#e3a832" stroke-width="1.6" class="vg-target-ring"/>
    <g opacity="0.45" class="vg-shadow-lift">
      <path d="M128,110 q7,-14 22,-9 q11,-14 26,-5 q14,-5 18,9 q11,5 2,14 l-66,0 q-9,-5 0,-9 z" fill="#141a3c" filter="url(#blur-soft)"/>
    </g>
    <defs><filter id="blur-soft"><feGaussianBlur stdDeviation="2.2"/></filter></defs>
    <circle cx="164" cy="74" r="6" fill="#ff9b29" stroke="#c63d2f" stroke-width="2"/>
    <path d="M164,82 L164,128" stroke="#c63d2f" stroke-width="2" stroke-dasharray="4 4" class="vg-arc-flow"/>
    <polygon points="164,134 158,124 170,124" fill="#c63d2f"/>
  </svg>`,

  // 3) 半座虹桥 + 半个倒影 = 满月；桥下贴着冰面走，热气化开冰；从倒影那半边入水，潮汐把菜牵进月心
  `<svg class="vignette-svg" viewBox="0 0 220 148" aria-hidden="true">
    <rect x="8" y="8" width="204" height="132" rx="10" fill="rgba(124,184,232,0.1)" stroke="rgba(166,110,70,0.28)" stroke-width="1.2"/>
    <rect x="14" y="80" width="192" height="52" rx="4" fill="rgba(76,160,170,0.35)"/>
    <circle cx="110" cy="80" r="24" fill="rgba(255,226,140,0.32)" class="vg-ink-ripple"/>
    <path d="M14,56 Q110,24 206,56" fill="none" stroke="#7c4b2e" stroke-width="5" stroke-linecap="round"/>
    <path d="M84,80 A26,26 0 0,1 136,80" fill="none" stroke="#c9a878" stroke-width="8"/>
    <path d="M84,80 A26,26 0 0,0 136,80" fill="none" stroke="#c9a878" stroke-width="5" stroke-dasharray="5 4" opacity="0.8"/>
    <line x1="14" y1="80" x2="206" y2="80" stroke="#e9f6ff" stroke-width="1.6"/>
    <path d="M30,74 q3,-6 9,-4 q5,-6 11,-2 q6,-2 8,4 q5,2 1,6 l-28,0 q-4,-2 0,-4 z" fill="#141a3c" opacity="0.85"/>
    <circle cx="44" cy="66" r="5" fill="#ff9b29" stroke="#c63d2f" stroke-width="1.8"/>
    <path d="M36,82 q4,-4 8,0 q4,4 8,0" fill="none" stroke="#f4f8ff" stroke-width="1.6" class="vg-steam-puff"/>
    <path d="M58,70 Q70,96 88,104 Q100,108 106,88" fill="none" stroke="#ff9b29" stroke-width="2.6" stroke-dasharray="5 4" class="vg-arc-flow"/>
  </svg>`,
];

const TAB2_JIGUAN = [
  // 1) 排屏引水：拖动屏风顶上的金提手，把机关坊排到汴河右手边——水才流得过去
  `<svg class="vignette-svg" viewBox="0 0 220 148" aria-hidden="true">
    <rect x="8" y="8" width="204" height="132" rx="10" fill="rgba(108,161,147,0.09)" stroke="rgba(166,110,70,0.28)" stroke-width="1.2"/>
    <rect x="16" y="50" width="62" height="78" rx="3" fill="rgba(155,205,232,0.45)" stroke="#1e1613" stroke-width="2.6"/>
    <rect x="16" y="104" width="62" height="24" fill="rgba(76,160,170,0.55)"/>
    <g class="vg-slide-move">
      <rect x="86" y="50" width="62" height="78" rx="3" fill="rgba(200,238,219,0.55)" stroke="#1e1613" stroke-width="2.6"/>
      <path d="M104,40 A13,13 0 0,1 130,40" fill="none" stroke="#e3a832" stroke-width="4"/>
      <circle cx="117" cy="98" r="14" fill="none" stroke="#b98a3e" stroke-width="3"/>
    </g>
    <rect x="154" y="50" width="52" height="78" rx="3" fill="rgba(58,74,134,0.35)" stroke="#1e1613" stroke-width="2.6" opacity="0.6"/>
    <path d="M78,112 L90,112" stroke="#7cd0e8" stroke-width="5" stroke-linecap="round" class="vg-arc-flow"/>
    <path d="M168,30 L120,30" stroke="#c63d2f" stroke-width="2.4" stroke-dasharray="5 4"/>
    <polygon points="112,30 122,25 122,35" fill="#c63d2f"/>
  </svg>`,

  // 2) 一轮明月成一轮水轮：虹桥影子的桥洞那一弧，正好补上水轮缺着的上半圈
  `<svg class="vignette-svg" viewBox="0 0 220 148" aria-hidden="true">
    <rect x="8" y="8" width="204" height="132" rx="10" fill="rgba(227,168,50,0.08)" stroke="rgba(166,110,70,0.28)" stroke-width="1.2"/>
    <g transform="translate(110,92)">
      <path d="M-34,0 A34,34 0 0,0 34,0" fill="none" stroke="#b98a3e" stroke-width="5"/>
      <g stroke="#6b3d24" stroke-width="2">
        <line x1="0" y1="0" x2="-24" y2="24"/><line x1="0" y1="0" x2="0" y2="34"/><line x1="0" y1="0" x2="24" y2="24"/>
      </g>
      <path d="M-34,0 A34,34 0 0,1 34,0" fill="none" stroke="#ffe9a8" stroke-width="2" stroke-dasharray="5 4" class="vg-pulse-click"/>
      <circle cx="0" cy="0" r="5" fill="#8fd8b4" stroke="#241d18" stroke-width="1.5"/>
    </g>
    <g class="vg-shadow-lift">
      <path d="M48,70 L60,70 A50,40 0 0,1 160,70 L172,70 L172,58 Q110,30 48,58 Z" fill="#141a3c" opacity="0.8"/>
    </g>
    <circle cx="110" cy="92" r="40" fill="none" stroke="#e3a832" stroke-width="1.6" class="vg-ink-ripple"/>
  </svg>`,

  // 3) 满一壶走一格：轮子把菜一格格送上去，翻在编钟架上；走满四格，钟自己响，钟声把菜送进浑仪
  `<svg class="vignette-svg" viewBox="0 0 220 148" aria-hidden="true">
    <rect x="8" y="8" width="204" height="132" rx="10" fill="rgba(108,161,147,0.09)" stroke="rgba(166,110,70,0.28)" stroke-width="1.2"/>
    <g transform="translate(66,94)"><g class="vg-wheel-spin">
      <circle cx="0" cy="0" r="30" fill="none" stroke="#b98a3e" stroke-width="4"/>
      <g stroke="#6b3d24" stroke-width="2"><line x1="-30" y1="0" x2="30" y2="0"/><line x1="0" y1="-30" x2="0" y2="30"/><line x1="-21" y1="-21" x2="21" y2="21"/><line x1="-21" y1="21" x2="21" y2="-21"/></g>
    </g></g>
    <circle cx="44" cy="76" r="5" fill="#ff9b29" stroke="#c63d2f" stroke-width="1.8" class="vg-spirit-hop"/>
    <g transform="translate(128,92)">
      <line x1="-14" y1="-14" x2="30" y2="-14" stroke="#e8583a" stroke-width="4"/>
      <path d="M-8,-12 l-3,12 l10,0 z M6,-12 l-3,14 l10,0 z M20,-12 l-3,12 l10,0 z" fill="#b98a3e" stroke="#241d18" stroke-width="1.2"/>
      <circle cx="8" cy="-4" r="16" fill="none" stroke="#ffd25a" stroke-width="1.6" class="vg-ink-ripple"/>
    </g>
    <g transform="translate(176,40)">
      <circle cx="0" cy="0" r="14" fill="none" stroke="#b98a3e" stroke-width="2.4"/>
      <ellipse cx="0" cy="0" rx="7" ry="14" fill="none" stroke="#8fd8b4" stroke-width="2"/>
      <circle cx="0" cy="0" r="4" fill="#ff9b29"/>
    </g>
    <path d="M136,74 Q150,40 166,44" fill="none" stroke="#ff9b29" stroke-width="2.6" stroke-dasharray="5 4" class="vg-arc-flow"/>
  </svg>`,
];

const TAB3_DENGSHI = [
  // 1) 换上木人影（换影人），按住手签抬槌、松手落槌：槌头的影子敲在画里的开市锣上
  `<svg class="vignette-svg" viewBox="0 0 220 148" aria-hidden="true">
    <rect x="8" y="8" width="204" height="132" rx="10" fill="rgba(58,74,134,0.12)" stroke="rgba(166,110,70,0.28)" stroke-width="1.2"/>
    <g transform="translate(70,84)">
      <path d="M-12,40 L-9,-6 L9,-6 L12,40 Z" fill="#141a3c"/>
      <circle cx="0" cy="-14" r="8" fill="#141a3c"/>
      <rect x="-14" y="-26" width="28" height="6" rx="2" fill="#141a3c"/>
      <g class="vg-puppet-push">
        <line x1="6" y1="-4" x2="40" y2="-32" stroke="#141a3c" stroke-width="5" stroke-linecap="round"/>
        <circle cx="44" cy="-36" r="8" fill="#141a3c"/>
      </g>
    </g>
    <g transform="translate(160,58)">
      <rect x="-26" y="-22" width="52" height="58" rx="3" fill="none" stroke="#e8583a" stroke-width="3"/>
      <circle cx="0" cy="10" r="18" fill="#d9a443" stroke="#b98a3e" stroke-width="2.4"/>
      <circle cx="0" cy="10" r="26" fill="none" stroke="#ffd25a" stroke-width="1.8" class="vg-ink-ripple"/>
    </g>
    <g transform="translate(26,22)">
      <rect x="0" y="0" width="20" height="18" rx="4" fill="#f7eed6" stroke="#241d18" stroke-width="1.6" class="vg-pulse-click"/>
      <path d="M6,12 L10,5 L14,12" fill="none" stroke="#c63d2f" stroke-width="2"/>
    </g>
  </svg>`,

  // 2) 热菜一擦而过，鱼龙灯一盏引一盏；八灯齐明（有了气韵），再把菜轻轻送进龙眼
  `<svg class="vignette-svg" viewBox="0 0 220 148" aria-hidden="true">
    <rect x="8" y="8" width="204" height="132" rx="10" fill="rgba(58,74,134,0.12)" stroke="rgba(166,110,70,0.28)" stroke-width="1.2"/>
    <g>
      <circle cx="40" cy="112" r="8" fill="#ffd275" stroke="#c63d2f" stroke-width="1.6"/>
      <circle cx="70" cy="96" r="8" fill="#ffd275" stroke="#c63d2f" stroke-width="1.6" class="vg-pulse-click"/>
      <circle cx="100" cy="82" r="8" fill="#4b4363" stroke="#c63d2f" stroke-width="1.6" class="vg-lantern-glide"/>
      <circle cx="130" cy="72" r="8" fill="#4b4363" stroke="#c63d2f" stroke-width="1.6"/>
    </g>
    <path d="M26,124 Q50,104 70,96" fill="none" stroke="#ff9b29" stroke-width="2.4" stroke-dasharray="4 4" class="vg-arc-flow"/>
    <g transform="translate(176,46)">
      <path d="M-26,8 Q-10,-14 18,-6 L28,-2 L16,6 Q0,18 -26,8 Z" fill="#e9a33b" stroke="#241d18" stroke-width="1.8"/>
      <circle cx="4" cy="-2" r="5" fill="#fff" stroke="#241d18" stroke-width="1.4"/>
      <circle cx="4" cy="-2" r="10" fill="none" stroke="#ffd25a" stroke-width="1.8" class="vg-target-ring"/>
    </g>
  </svg>`,

  // 3) 舞龙：龙珠在你手里——引着它一上一下穿过彩球圈，龙身就舞成一串"8"字
  `<svg class="vignette-svg" viewBox="0 0 220 148" aria-hidden="true">
    <rect x="8" y="8" width="204" height="132" rx="10" fill="rgba(227,168,50,0.08)" stroke="rgba(166,110,70,0.28)" stroke-width="1.2"/>
    <circle cx="70" cy="58" r="12" fill="none" stroke="#ffd36b" stroke-width="3"/>
    <circle cx="110" cy="96" r="12" fill="none" stroke="#ffd36b" stroke-width="3"/>
    <circle cx="150" cy="58" r="12" fill="none" stroke="#ffd36b" stroke-width="3" class="vg-pulse-click"/>
    <path d="M20,96 C40,96 50,58 70,58 C90,58 90,96 110,96 C130,96 134,62 146,58" fill="none" stroke="#e9a33b" stroke-width="9" stroke-linecap="round"/>
    <path d="M20,96 C40,96 50,58 70,58 C90,58 90,96 110,96 C130,96 134,62 146,58" fill="none" stroke="#d8442b" stroke-width="2" stroke-dasharray="3 5"/>
    <circle cx="160" cy="54" r="6" fill="#ff9b29" stroke="#c63d2f" stroke-width="2" class="vg-spirit-hop"/>
    <g transform="translate(182,92)">
      <rect x="0" y="0" width="18" height="26" rx="9" fill="#f7eed6" stroke="#241d18" stroke-width="1.8"/>
      <path d="M1,11 L17,11 M9,1 L9,11" stroke="#241d18" stroke-width="1.3"/>
    </g>
  </svg>`,
];

const ALL_TABS = [TAB0_FANLOU, TAB1_BIANHE, TAB2_JIGUAN, TAB3_DENGSHI];

const STRIP_ICONS_BY_THEATER = {
  'leaf-bianhe': [
    `<svg viewBox="0 0 36 28" width="30" height="24" aria-hidden="true">
      <circle cx="21" cy="12" r="9.2" fill="rgba(170,220,225,0.35)" stroke="#c63d2f" stroke-width="2.2"/>
      <circle cx="21" cy="12" r="11" fill="none" stroke="#e3a832" stroke-width="0.9"/>
      <path d="M14.6,15 Q21,8.6 27.4,15" fill="none" stroke="#e3a832" stroke-width="1.6"/>
      <line x1="21" y1="22.5" x2="21" y2="27" stroke="#7c4b2e" stroke-width="1.8"/>
      <path d="M3.5,21 Q7.5,11.5 14.5,12.2" fill="none" stroke="#ffd56b" stroke-width="1.3" stroke-dasharray="2 2"/>
      <circle cx="4.6" cy="20.6" r="2.6" fill="#ff9b29" stroke="#c63d2f" stroke-width="0.8"/>
    </svg>`,
    `<svg viewBox="0 0 36 28" width="30" height="24" aria-hidden="true">
      <line x1="4" y1="6" x2="32" y2="6" stroke="#e3a832" stroke-width="2"/>
      <rect x="7" y="7" width="22" height="6" rx="2" fill="#c63d2f" stroke="#ffd56b" stroke-width="1.2"/>
      <polygon points="18,13 26,25 10,25" fill="rgba(255,213,107,0.45)"/>
    </svg>`,
    `<svg viewBox="0 0 36 28" width="30" height="24" aria-hidden="true">
      <path d="M9,14 A9,9 0 0,1 27,14" fill="none" stroke="#e3a832" stroke-width="2.6"/>
      <path d="M9,14 A9,9 0 0,0 27,14" fill="none" stroke="#7cb8e8" stroke-width="1.8" stroke-dasharray="2.5 2"/>
      <line x1="2" y1="14" x2="34" y2="14" stroke="#e9f6ff" stroke-width="1.2"/>
      <circle cx="18" cy="16" r="3" fill="#ff9b29"/>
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
      <polygon points="3,3 10,3 11,9 2,9" fill="#e8583a" stroke="#ffd56b" stroke-width="1"/>
      <path d="M10,23 q3,-5 8,-3 q4,-5 8,0 q4,0 3,4 l-19,0 z" fill="#141a3c" stroke="#ffd56b" stroke-width="1"/>
      <circle cx="28" cy="8" r="4.2" fill="#fff" stroke="#ffd56b" stroke-width="1.4"/>
      <circle cx="28" cy="8" r="1.6" fill="#241d18"/>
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
