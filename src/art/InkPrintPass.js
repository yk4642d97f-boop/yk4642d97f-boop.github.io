import * as THREE from 'three';
import { Pass } from 'three/addons/postprocessing/Pass.js';

/**
 * 法线 + 深度预渲染：给"手绘墨线"提供可靠的轮廓与折痕信息。
 * 粒子 / 光晕 / 透明特效 / 隐形拾取盒都放在第 2 层，这一遍只画第 0 层。
 */
export class NormalDepthPass extends Pass {
  constructor(scene, camera) {
    super();
    this.scene = scene;
    this.camera = camera;
    this.needsSwap = false;
    this.clear = false;
    this.target = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });
    this.target.depthTexture = new THREE.DepthTexture(1, 1);
    this.target.depthTexture.type = THREE.UnsignedIntType;
    this.material = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
    this._clear = new THREE.Color();
  }

  setSize(w, h) {
    this.target.setSize(w, h);
  }

  render(renderer) {
    const scene = this.scene;
    const cam = this.camera;
    const bg = scene.background;
    const ov = scene.overrideMaterial;
    const mask = cam.layers.mask;
    const autoShadow = renderer.shadowMap.autoUpdate;
    renderer.getClearColor(this._clear);
    const clearAlpha = renderer.getClearAlpha();

    scene.background = null;
    scene.overrideMaterial = this.material;
    cam.layers.set(0);
    renderer.shadowMap.autoUpdate = false;
    renderer.setClearColor(0x7f7fff, 1);
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, cam);

    renderer.setClearColor(this._clear, clearAlpha);
    scene.background = bg;
    scene.overrideMaterial = ov;
    cam.layers.mask = mask;
    renderer.shadowMap.autoUpdate = autoShadow;
  }

  dispose() {
    this.target.dispose();
    this.material.dispose();
  }
}

/** 把特效类物体移到第 2 层（不参与描边 / AO），相机两层都看 */
export function tagFxLayers(root) {
  root.traverse((obj) => {
    if (obj.userData?.inkKeep) return;
    let fx = false;
    if (obj.isSprite || obj.isPoints || obj.isLine) fx = true;
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const m of mats) {
      if (!m) continue;
      if (m.visible === false) fx = true;
      if (m.blending === THREE.AdditiveBlending) fx = true;
      if (m.transparent && (m.opacity < 0.97 || m.depthWrite === false)) fx = true;
      if (m.wireframe) fx = true;
    }
    if (obj.userData?.inkFx) fx = true;
    if (fx) obj.layers.set(2);
  });
}

/**
 * 「绘本墨线 × 孔版颗粒」成片着色
 *  - 墨线：深度拉普拉斯（轮廓）+ 法线夹角（折痕）+ 色块边（花布 / 条纹），每秒 6 帧抖动
 *  - 体积：屏幕空间 AO（冷紫色），暗部斜向排线
 *  - 纸感：孔版印刷细颗粒 + 漏白斑点 + 宣纸纤维
 *  - 子弹时间：以寄身器物为圆心荡开的墨浪，浪内化为水墨淡彩
 */
export const InkPrintShader = {
  uniforms: {
    tDiffuse: { value: null },
    tNormal: { value: null },
    tDepth: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    cameraNear: { value: 0.5 },
    cameraFar: { value: 220 },
    uTime: { value: 0 },
    uLineScale: { value: 1.2 },
    uLineStrength: { value: 1.0 },
    uGrain: { value: 1.0 },
    uHatch: { value: 0.55 },
    uAO: { value: 0.9 },
    uPaper: { value: 1.0 },
    uInkMix: { value: 0 },
    uRippleCenter: { value: new THREE.Vector2(0.5, 0.5) },
    uBorderFlash: { value: 0 },
    uHeatNorm: { value: 0.9 },
    uStageWarmth: { value: 0.25 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
    }
  `,
  fragmentShader: /* glsl */ `
    #include <packing>
    uniform sampler2D tDiffuse;
    uniform sampler2D tNormal;
    uniform sampler2D tDepth;
    uniform vec2 uResolution;
    uniform float cameraNear;
    uniform float cameraFar;
    uniform float uTime;
    uniform float uLineScale;
    uniform float uLineStrength;
    uniform float uGrain;
    uniform float uHatch;
    uniform float uAO;
    uniform float uPaper;
    uniform float uInkMix;
    uniform vec2 uRippleCenter;
    uniform float uBorderFlash;
    uniform float uHeatNorm;
    uniform float uStageWarmth;
    varying vec2 vUv;

    const vec3 INK = vec3( 0.118, 0.157, 0.330 );
    const vec3 PAPER = vec3( 0.986, 0.955, 0.880 );
    const vec3 GOLD = vec3( 1.0, 0.76, 0.33 );

    float hash12( vec2 p ) {
      vec3 p3 = fract( vec3( p.xyx ) * 0.1031 );
      p3 += dot( p3, p3.yzx + 33.33 );
      return fract( ( p3.x + p3.y ) * p3.z );
    }
    float vnoise( vec2 p ) {
      vec2 i = floor( p ); vec2 f = fract( p );
      f = f * f * ( 3.0 - 2.0 * f );
      return mix( mix( hash12( i ), hash12( i + vec2( 1.0, 0.0 ) ), f.x ),
                  mix( hash12( i + vec2( 0.0, 1.0 ) ), hash12( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
    }
    float luma( vec3 c ) { return dot( c, vec3( 0.299, 0.587, 0.114 ) ); }
    // 消毒：NaN / Inf 一律收进 [0, 64]（D3D 规定 max(NaN, x) 返回 x），坏像素不会把墨线和纸纹一起染黑
    vec3 inkSafe( vec3 c ) { return min( max( c, vec3( 0.0 ) ), vec3( 64.0 ) ); }
    vec3 sampleCol( vec2 uv ) { return inkSafe( texture2D( tDiffuse, uv ).rgb ); }
    float viewZ( vec2 uv ) {
      float d = texture2D( tDepth, uv ).x;
      return -perspectiveDepthToViewZ( d, cameraNear, cameraFar );
    }
    vec3 viewN( vec2 uv ) { return unpackRGBToNormal( min( max( texture2D( tNormal, uv ).rgb, vec3( 0.0 ) ), vec3( 1.0 ) ) ); }

    void main() {
      vec2 texel = 1.0 / uResolution;
      vec2 px = vUv * uResolution;
      float boil = floor( uTime * 6.0 );
      float farZ = cameraFar * 0.96;

      vec3 base = sampleCol( vUv );
      float zCenter = viewZ( vUv );
      float onGeoC = step( zCenter, farZ );

      // ================= 墨线 =================
      vec2 jit = ( vec2( vnoise( px * 0.03 + boil * 3.17 ), vnoise( px * 0.03 + 17.3 + boil * 1.91 ) ) - 0.5 ) * 1.5 * texel * uLineScale;
      vec2 uv = vUv + jit;
      float distW = mix( 1.0, 0.72, smoothstep( 30.0, 120.0, zCenter ) );
      float w = uLineScale * distW * ( 0.72 + 0.62 * vnoise( px * 0.011 + boil * 0.37 ) );
      vec2 o = texel * w;

      float zc = viewZ( uv );
      float zl = viewZ( uv - vec2( o.x, 0.0 ) );
      float zr = viewZ( uv + vec2( o.x, 0.0 ) );
      float zu = viewZ( uv + vec2( 0.0, o.y ) );
      float zd = viewZ( uv - vec2( 0.0, o.y ) );
      float zMin = min( zc, min( min( zl, zr ), min( zu, zd ) ) );
      float lap = abs( zl + zr - 2.0 * zc ) + abs( zu + zd - 2.0 * zc );
      float silhouette = smoothstep( 0.016, 0.05, lap / max( zMin, 0.5 ) );

      vec3 nc = viewN( uv );
      float nd = 1.0 - dot( nc, viewN( uv - vec2( o.x, 0.0 ) ) );
      nd = max( nd, 1.0 - dot( nc, viewN( uv + vec2( o.x, 0.0 ) ) ) );
      nd = max( nd, 1.0 - dot( nc, viewN( uv + vec2( 0.0, o.y ) ) ) );
      nd = max( nd, 1.0 - dot( nc, viewN( uv - vec2( 0.0, o.y ) ) ) );
      float crease = smoothstep( 0.2, 0.55, nd );

      vec3 cl = sampleCol( uv - vec2( o.x, 0.0 ) );
      vec3 cr = sampleCol( uv + vec2( o.x, 0.0 ) );
      vec3 cu = sampleCol( uv + vec2( 0.0, o.y ) );
      vec3 cd = sampleCol( uv - vec2( 0.0, o.y ) );
      float cEdge = length( cr - cl ) + length( cu - cd );
      float colorLine = smoothstep( 0.42, 0.8, cEdge );

      float line = max( silhouette, crease * 0.92 );
      line = max( line, colorLine * 0.42 );
      line *= step( zMin, farZ );
      line *= mix( 1.0, 0.62, smoothstep( 40.0, 160.0, zMin ) );
      line *= 0.76 + 0.24 * vnoise( px * 0.085 + boil * 5.0 );
      line = clamp( line * uLineStrength, 0.0, 1.0 );

      // ================= 体积：AO + 排线 =================
      vec3 col = base;
      float ao = 0.0;
      if ( uAO > 0.0 && onGeoC > 0.5 ) {
        float radPx = clamp( 240.0 / zCenter, 3.0, 40.0 ) * ( uResolution.y / 1000.0 );
        float rot = hash12( px ) * 6.2831;
        for ( int i = 0; i < 8; i++ ) {
          float fi = float( i );
          float a = fi * 2.399963 + rot;
          float rr = sqrt( ( fi + 0.5 ) / 8.0 );
          vec2 off = vec2( cos( a ), sin( a ) ) * radPx * rr * texel;
          float dz = zCenter - viewZ( vUv + off );
          float rangeK = 0.04 + zCenter * 0.004;
          ao += smoothstep( rangeK, rangeK * 6.0, dz ) * ( 1.0 - smoothstep( 0.9 + zCenter * 0.03, 2.8 + zCenter * 0.06, dz ) );
        }
        ao /= 8.0;
      }
      col *= mix( vec3( 1.0 ), vec3( 0.70, 0.66, 0.86 ), clamp( ao * 1.2, 0.0, 1.0 ) * uAO );

      float l = luma( col );
      float shade = smoothstep( 0.36, 0.06, l ) * onGeoC;
      float hl = abs( fract( ( px.x + px.y * 0.92 ) / ( 4.6 * max( uLineScale, 1.0 ) ) ) - 0.5 );
      float hatch = ( 1.0 - smoothstep( 0.1, 0.2, hl ) ) * shade * ( 0.5 + 0.5 * vnoise( px * 0.035 ) );
      col = mix( col, col * 0.5 + INK * 0.3, hatch * uHatch );

      // ================= 孔版颗粒 + 纸 =================
      float sat = max( col.r, max( col.g, col.b ) ) - min( col.r, min( col.g, col.b ) );
      float fine = vnoise( px * 0.6 );
      float coarse = vnoise( px * 0.1 + 3.7 );
      col *= 1.0 + ( ( fine - 0.5 ) * 0.13 + ( coarse - 0.5 ) * 0.08 ) * uGrain;
      float speck = step( 0.978, hash12( floor( px * 0.42 ) + 11.0 ) );
      col = mix( col, PAPER, speck * ( 0.08 + 0.26 * sat ) * uGrain * onGeoC );
      float fiber = vnoise( vec2( px.x * 0.07, px.y * 1.2 ) );
      float blot = vnoise( px * 0.005 + 1.3 );
      vec3 paperTone = vec3( 1.0, 0.982, 0.945 ) * ( 0.978 + 0.022 * fiber ) * ( 0.988 + 0.024 * blot );
      col *= mix( vec3( 1.0 ), paperTone, uPaper );
      // 印刷油墨的饱和：比屏幕渲染更"浓"，暗部不跟着糊
      float lg = luma( col );
      col = mix( vec3( lg ), col, 1.14 + 0.08 * smoothstep( 0.25, 0.7, lg ) );

      // 冷热体感：烫的时候暖阳，凉了偏青
      vec3 heatTint = mix( vec3( 0.965, 0.99, 1.03 ), vec3( 1.02, 1.0, 0.975 ), uHeatNorm );
      col *= heatTint;
      col += vec3( 0.03, 0.016, -0.004 ) * uStageWarmth * smoothstep( 0.3, 0.9, l );

      // 上墨
      vec3 lineCol = mix( INK, base * 0.3 + INK * 0.45, 0.22 );
      col = mix( col, lineCol, line );

      // ================= 子弹时间：墨浪 =================
      float inkAmount = clamp( uInkMix, 0.0, 1.0 );
      if ( inkAmount > 0.004 ) {
        float aspect = uResolution.x / max( uResolution.y, 1.0 );
        vec2 delta = ( vUv - uRippleCenter ) * vec2( aspect, 1.0 );
        float edgeWob = ( vnoise( vUv * 22.0 + uTime * 1.1 ) - 0.5 ) * 0.08 + ( vnoise( vUv * 60.0 - uTime * 0.7 ) - 0.5 ) * 0.03;
        float dist = length( delta ) + edgeWob;
        float radius = inkAmount * 1.9;
        float mask = smoothstep( radius + 0.05, radius - 0.07, dist );
        float ring = smoothstep( 0.08, 0.0, abs( dist - radius ) ) * sin( inkAmount * 3.14159 );

        float bl = luma( base );
        float tone = floor( ( 1.0 - bl ) * 4.0 + 0.4 ) / 4.0;
        vec3 wash = mix( PAPER, INK * 0.92, tone * 0.82 );
        float warm = smoothstep( 0.1, 0.32, base.r - base.b ) * smoothstep( 0.35, 0.75, base.r );
        wash = mix( wash, base * 1.05, warm * 0.75 );
        wash *= paperTone / PAPER;
        float strongLine = clamp( line * 1.7, 0.0, 1.0 );
        wash = mix( wash, INK, strongLine * 0.9 );
        col = mix( col, wash, mask );
        col = mix( col, INK, ring * 0.5 );
      }

      // ================= 边缘：金墨灵光 + 暗角 =================
      float d = distance( vUv, vec2( 0.5 ) );
      float vig = smoothstep( 0.95, 0.42, d );
      col *= mix( 0.9, 1.0, vig );
      col += GOLD * uBorderFlash * ( 0.14 + 0.42 * smoothstep( 0.32, 0.95, d ) );

      gl_FragColor = vec4( clamp( col, 0.0, 1.0 ), 1.0 );
    }
  `,
};
