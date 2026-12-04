import * as THREE from 'three';

/**
 * 「绢本设色」后处理
 *
 * 与参考美术对齐的三件事：
 *  1. 常时：像定格动画摆拍的黏土市集 —— 高饱和奶油主色、暖陶土暗部、钴蓝天光反射、
 *     极浅的暖褐轮廓（不是黑色卡通描边）、宣纸纤维颗粒。
 *  2. 子弹时间：从当前寄身器物处荡开的墨浪。波纹扫过处实时化为绢本设色：
 *     湿边晕染、纸面吸水、暖墨轮廓，彩色收拢成几层透明水色。
 *  3. 破框连击 / 新屏复活：边缘一圈金墨灵光。
 */
export const DualWatercolorShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uInkMix: { value: 0.0 },
    uTime: { value: 0.0 },
    uHeatNorm: { value: 0.9 },
    uRippleCenter: { value: new THREE.Vector2(0.5, 0.5) },
    uBorderFlash: { value: 0.0 },
    uStageWarmth: { value: 0.25 },
    uPaint: { value: 1.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uInkMix;
    uniform float uTime;
    uniform float uHeatNorm;
    uniform vec2 uRippleCenter;
    uniform float uBorderFlash;
    uniform float uStageWarmth;
    uniform float uPaint;
    varying vec2 vUv;

    const vec3 INK       = vec3( 0.155, 0.108, 0.083 );
    const vec3 PAPER     = vec3( 0.965, 0.930, 0.860 );
    const vec3 CONTOUR   = vec3( 0.560, 0.470, 0.430 );
    const vec3 GOLD      = vec3( 1.000, 0.760, 0.330 );

    float luma( vec3 c ) { return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); }

    float hash( vec2 p ) {
      return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453123 );
    }

    float vnoise( vec2 p ) {
      vec2 i = floor( p );
      vec2 f = fract( p );
      f = f * f * ( 3.0 - 2.0 * f );
      return mix(
        mix( hash( i ), hash( i + vec2( 1.0, 0.0 ) ), f.x ),
        mix( hash( i + vec2( 0.0, 1.0 ) ), hash( i + vec2( 1.0, 1.0 ) ), f.x ),
        f.y
      );
    }

    /** 常时调色：绢本设色（保留参考图的高饱和 + 暖暗部 + 冷天光） */
    vec3 gradeGouache( vec3 col ) {
      float l = luma( col );

      // 饱和度：绘本比物理渲染更浓，但暗部不跟着一起糊
      float satAmt = 1.18 - 0.12 * smoothstep( 0.45, 0.0, l );
      col = mix( vec3( l ), col, satAmt );

      // 分离色调：暗部推向天青，亮部推向奶油暖阳
      float split = smoothstep( 0.10, 0.72, l );
      vec3 coolShadow = vec3( 0.90, 0.965, 1.075 );
      vec3 warmHigh   = vec3( 1.055, 1.018, 0.955 );
      vec3 tint = mix( coolShadow, warmHigh, split );
      // 剧场暖意把亮部再往琥珀推一点
      tint += vec3( 0.045, 0.022, -0.010 ) * uStageWarmth * split;
      // 冷了就把整体压向青，热了回到暖阳
      tint *= mix( vec3( 0.955, 0.995, 1.035 ), vec3( 1.030, 1.004, 0.965 ), uHeatNorm );
      col *= tint;

      // 提亮暗部：黏土/绢本都不会黑到底，否则像写实 CG
      float toes = smoothstep( 0.34, 0.0, l );
      col = col * ( 1.0 - 0.06 * toes ) + vec3( 0.040, 0.026, 0.014 ) * toes;

      // 柔和 S 曲线（按亮度做，保住色相）
      float shaped = mix( l, smoothstep( 0.03, 0.97, l ), 0.30 );
      col *= mix( 1.0, shaped / max( l, 0.001 ), 0.85 );

      return col;
    }

    /** 宣纸/画布肌理：纤维 + 细颗粒 + 低频吸水斑 */
    vec3 paperTexture( vec2 uv, vec3 col, float strength ) {
      vec2 px = uv * uResolution;

      float fine = vnoise( px * 0.55 );
      float coarse = vnoise( px * 0.085 );
      float fiber = vnoise( vec2( px.x * 0.10, px.y * 1.9 ) );

      vec3 tex = vec3( 0.966 + 0.052 * fine );
      tex *= 1.0 - 0.030 * smoothstep( 0.55, 0.95, coarse );
      tex *= 0.992 + 0.018 * fiber;

      return mix( col, col * tex, strength );
    }

    /** 暖褐轮廓：厚涂绘本的边缘不是黑线，是被压深的固有色 */
    vec3 contour( vec2 uv, vec3 col, float amount ) {
      vec2 texel = 1.0 / uResolution;
      float lC = luma( col );
      float lL = luma( texture2D( tDiffuse, uv - vec2( texel.x * 1.35, 0.0 ) ).rgb );
      float lR = luma( texture2D( tDiffuse, uv + vec2( texel.x * 1.35, 0.0 ) ).rgb );
      float lU = luma( texture2D( tDiffuse, uv + vec2( 0.0, texel.y * 1.35 ) ).rgb );
      float lD = luma( texture2D( tDiffuse, uv - vec2( 0.0, texel.y * 1.35 ) ).rgb );

      float g = length( vec2( lR - lL, lU - lD ) );
      float edge = smoothstep( 0.055, 0.30, g );

      // 笔触断续：让线条不是完美的机器边
      float breakup = 0.65 + 0.35 * vnoise( uv * uResolution * 0.06 + lC * 9.0 );
      edge *= breakup;

      vec3 lineCol = mix( CONTOUR, INK, 0.35 );
      return mix( col, lineCol * ( 0.35 + 0.75 * lC ), edge * amount );
    }

    /** 湿边晕染：把彩色压成几层透明水色，边缘聚色（真实水彩的"水痕"） */
    vec3 watercolorWash( vec3 col, vec2 uv, float amount ) {
      float l = luma( col );

      // 分层：少量台阶，模拟颜料沉降
      float steps = 7.0;
      vec3 layered = floor( pow( max( col, vec3( 0.0 ) ), vec3( 0.92 ) ) * steps + 0.35 ) / steps;
      layered = mix( layered, col, 0.55 );

      // 纸白透出来
      vec3 wash = mix( PAPER, layered, 0.80 + 0.14 * smoothstep( 0.0, 0.6, l ) );

      // 朱砂与琥珀保留饱和度（画面焦点不吃灰）
      float warmAccent =
        smoothstep( 0.10, 0.30, col.r - col.g ) *
        smoothstep( 0.16, 0.42, col.r - col.b ) *
        smoothstep( 0.30, 0.72, col.r );
      wash = mix( wash, col * 1.10 , warmAccent * 0.85 );

      return mix( col, wash, amount );
    }

    void main() {
      vec2 texel = 1.0 / uResolution;
      vec3 col = texture2D( tDiffuse, vUv ).rgb;

      float inkAmount = clamp( uInkMix, 0.0, 1.0 );

      // ===== 常时：绢本设色 =====
      if ( inkAmount < 0.004 ) {
        col = gradeGouache( col );
        col = contour( vUv, col, 0.16 * uPaint );
        col = paperTexture( vUv, col, 0.9 );

        // 画卷暗角：轻，只压四角，且是暖褐不是黑
        float d = distance( vUv, vec2( 0.5 ) );
        float vig = smoothstep( 0.92, 0.38, d );
        col *= mix( 0.90, 1.0, vig );

        // 热菜高温时画面整体透出一点琥珀暖意（玩法反馈，但不刺眼）
        float heat = clamp( ( uHeatNorm - 0.55 ) / 0.45, 0.0, 1.0 );
        col += GOLD * heat * 0.020 * ( 1.0 - vig * 0.4 );

        // 破框/复活的金墨灵光
        float edgeVig = smoothstep( 0.30, 0.95, d );
        col += GOLD * uBorderFlash * ( 0.16 + 0.42 * edgeVig );

        gl_FragColor = vec4( col, 1.0 );
        return;
      }

      // ===== 子弹时间：墨浪 =====
      // 笔触位移：让 3D 的直线在纸上微微"抖"成手绘线
      float wob = vnoise( vUv * uResolution * 0.012 + uTime * 0.35 ) - 0.5;
      vec2 paintUv = vUv + vec2( wob, wob * 0.7 ) * 0.0016 * inkAmount;
      col = texture2D( tDiffuse, paintUv ).rgb;

      // —— 涟漪几何：以寄身器物为圆心的湿墨扩散（带毛边扰动）
      float aspect = uResolution.x / max( uResolution.y, 1.0 );
      vec2 delta = ( vUv - uRippleCenter ) * vec2( aspect, 1.0 );
      float edgeWobble =
        ( vnoise( vUv * 24.0 + uTime * 1.1 ) - 0.5 ) * 0.075 +
        ( vnoise( vUv * 62.0 - uTime * 0.7 ) - 0.5 ) * 0.030;
      float dist = length( delta ) + edgeWobble;

      float radius = inkAmount * 1.85;
      float rippleMask = smoothstep( radius + 0.055, radius - 0.075, dist );
      rippleMask *= step( 0.005, inkAmount );

      // 水痕环：湿边比中心更浓
      float ringBand = smoothstep( 0.085, 0.0, abs( dist - radius ) ) * sin( inkAmount * 3.14159 );

      // —— 纸面化的画面
      vec3 baseGrade = gradeGouache( col );

      // 强墨线（比常时更宽更重）
      vec2 st = texel * 1.9;
      float lC = luma( baseGrade );
      float lL = luma( texture2D( tDiffuse, paintUv - vec2( st.x, 0.0 ) ).rgb );
      float lR = luma( texture2D( tDiffuse, paintUv + vec2( st.x, 0.0 ) ).rgb );
      float lU = luma( texture2D( tDiffuse, paintUv + vec2( 0.0, st.y ) ).rgb );
      float lD = luma( texture2D( tDiffuse, paintUv - vec2( 0.0, st.y ) ).rgb );
      float inkEdge = smoothstep( 0.075, 0.42, length( vec2( lR - lL, lU - lD ) ) );

      // 墨线断笔：沿笔势有粗细变化
      float strokeVar = 0.55 + 0.45 * vnoise( vec2( vUv.x * 30.0, vUv.y * 160.0 ) + uTime * 0.4 );
      inkEdge *= strokeVar;

      vec3 washed = watercolorWash( baseGrade, vUv, 1.0 );
      washed = mix( washed, INK, inkEdge * 0.82 );
      washed = paperTexture( vUv, washed, 1.0 );

      // 纸面吸水：低频大斑让大片留白不呆板
      float bloom = vnoise( vUv * 7.0 + uTime * 0.25 );
      washed *= 0.955 + 0.075 * bloom;

      // 主色焦点：朱砂、琥珀、天青在墨里依然认得出来
      float keepWarm = smoothstep( 0.12, 0.34, baseGrade.r - baseGrade.g );
      washed = mix( washed, baseGrade * 1.06, keepWarm * 0.32 );

      // —— 合成涟漪
      vec3 finalCol = mix( baseGrade, washed, rippleMask );
      // 湿边墨圈
      finalCol = mix( finalCol, INK, ringBand * 0.55 );
      // 环内再压一层纸色，让墨"洇开"
      finalCol = mix( finalCol, PAPER, rippleMask * 0.10 );

      // 金墨边缘灵光
      float edgeVig = smoothstep( 0.35, 0.95, distance( vUv, vec2( 0.5 ) ) );
      finalCol += GOLD * uBorderFlash * ( 0.16 + 0.42 * edgeVig );

      // 暗角
      float d = distance( vUv, vec2( 0.5 ) );
      float vig = smoothstep( 0.94, 0.40, d );
      finalCol *= mix( 0.88, 1.0, vig );

      gl_FragColor = vec4( finalCol, 1.0 );
    }
  `,
};
