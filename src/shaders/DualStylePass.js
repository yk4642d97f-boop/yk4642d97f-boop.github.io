import * as THREE from 'three';

/**
 * 双态水墨宣纸涟漪后处理着色器：
 * - 普通 3D 模式下：保留通透暖光绘本微缩质感 + 极轻轮廓线 + 随菜温/剧场暖意变化的冷暖色温
 * - 进入子弹时间（班主导演态）：以当前寄身器物屏幕 UV（uRippleCenter）为圆心荡开一圈浓墨宣纸波纹，
 *   波纹扫过处实时化为宣纸纤维 + Sobel 墨线 + 淡青赭石水彩画卷，同时高亮朱砂与琥珀金目标
 * - 破框连击或新屏复活时触发 uBorderFlash 瞬时金墨灵光闪耀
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
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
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
    varying vec2 vUv;

    float luma(vec3 c) {
      return dot(c, vec3(0.299, 0.587, 0.114));
    }

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), f.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
        f.y
      );
    }

    void main() {
      vec2 texel = 1.0 / uResolution;
      vec3 col = texture2D(tDiffuse, vUv).rgb;

      vec3 inkColor = vec3(0.15, 0.11, 0.09);
      vec3 coldShift = vec3(0.87, 0.93, 1.05);
      vec3 warmShift = vec3(1.04 + 0.04 * uStageWarmth, 1.0 + 0.01 * uStageWarmth, 0.93);
      vec3 tempTinted = col * mix(coldShift, warmShift, clamp(uHeatNorm * 0.75 + uStageWarmth * 0.25, 0.0, 1.0));
      float edgeVig = smoothstep(0.35, 0.95, distance(vUv, vec2(0.5)));
      float vig = smoothstep(0.88, 0.30, distance(vUv, vec2(0.5)));

      // 高速通道：非子弹时间普通 3D 渲染（5 次采样 + 单次 hash 肌理，零 Perlin 噪声开销）
      if (uInkMix < 0.004) {
        float tc = luma(texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).rgb);
        float bc = luma(texture2D(tDiffuse, vUv - vec2(0.0, texel.y)).rgb);
        float ml = luma(texture2D(tDiffuse, vUv - vec2(texel.x, 0.0)).rgb);
        float mr = luma(texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).rgb);
        float fastEdge = smoothstep(0.14, 0.46, abs(mr - ml) + abs(tc - bc));
        float fastGrain = hash(vUv * uResolution * 0.5);
        vec3 fastCol = mix(tempTinted, inkColor, fastEdge * 0.11) * (0.985 + 0.03 * fastGrain);
        fastCol += vec3(1.0, 0.72, 0.28) * uBorderFlash * (0.28 + 0.55 * edgeVig);
        fastCol *= mix(0.82, 1.0, vig);
        gl_FragColor = vec4(fastCol, 1.0);
        return;
      }

      // 宣纸纤维肌理
      float grain = noise(vUv * vec2(260.0, 180.0)) * 0.5 + noise(vUv * vec2(68.0, 46.0)) * 0.5;
      vec3 paperTone = vec3(0.96, 0.92, 0.82) * (0.94 + 0.10 * grain);

      // Sobel 墨线边缘检测
      float tl = luma(texture2D(tDiffuse, vUv + texel * vec2(-1.0,  1.0)).rgb);
      float tc = luma(texture2D(tDiffuse, vUv + texel * vec2( 0.0,  1.0)).rgb);
      float tr = luma(texture2D(tDiffuse, vUv + texel * vec2( 1.0,  1.0)).rgb);
      float ml = luma(texture2D(tDiffuse, vUv + texel * vec2(-1.0,  0.0)).rgb);
      float mr = luma(texture2D(tDiffuse, vUv + texel * vec2( 1.0,  0.0)).rgb);
      float bl = luma(texture2D(tDiffuse, vUv + texel * vec2(-1.0, -1.0)).rgb);
      float bc = luma(texture2D(tDiffuse, vUv + texel * vec2( 0.0, -1.0)).rgb);
      float br = luma(texture2D(tDiffuse, vUv + texel * vec2( 1.0, -1.0)).rgb);

      float gx = -tl - 2.0 * ml - bl + tr + 2.0 * mr + br;
      float gy = -tl - 2.0 * tc - tr + bl + 2.0 * bc + br;
      float edge = smoothstep(0.17, 0.52, length(vec2(gx, gy)));

      // 水彩分层晕染：高亮朱砂红与琥珀金保留，其余景物转透亮宣纸水彩
      vec3 lifted = pow(max(col, vec3(0.0)), vec3(0.84));
      vec3 quantized = floor(lifted * 6.5 + 0.35) / 6.5;
      float warmAccent = smoothstep(0.12, 0.34, col.r - col.g) * smoothstep(0.20, 0.50, col.r - col.b) * smoothstep(0.34, 0.78, col.r);
      vec3 mutedWash = mix(paperTone * (0.64 + 0.42 * luma(quantized)), quantized * paperTone * 1.1, 0.46);
      vec3 watercolor = mix(mutedWash, col * 1.24, warmAccent * 0.95);

      vec3 inkedWatercolor = mix(watercolor, inkColor, edge * 0.78);
      vec3 normalSubtle = mix(tempTinted, inkColor, edge * 0.11) * (0.98 + 0.04 * grain);

      // 以 uRippleCenter 为圆心的水墨涟漪扩散（带毛边扰动）
      float aspect = uResolution.x / max(uResolution.y, 1.0);
      vec2 delta = (vUv - uRippleCenter) * vec2(aspect, 1.0);
      float wobble = (noise(vUv * 18.0 + uTime * 1.5) - 0.5) * 0.06;
      float distFromHost = length(delta) + wobble;

      float inkAmount = clamp(uInkMix, 0.0, 1.0);
      float radius = inkAmount * 1.75;
      float rippleMask = smoothstep(radius + 0.05, radius - 0.08, distFromHost) * step(0.005, inkAmount);
      float ringBand = smoothstep(0.09, 0.0, abs(distFromHost - radius)) * sin(inkAmount * 3.14159);

      vec3 finalCol = mix(normalSubtle, inkedWatercolor, rippleMask);
      finalCol = mix(finalCol, inkColor, ringBand * 0.62);

      // 破框/复活瞬间的边缘暖金光晕闪
      finalCol += vec3(1.0, 0.72, 0.28) * uBorderFlash * (0.28 + 0.55 * edgeVig);

      // 轻柔画卷暗角
      finalCol *= mix(0.82, 1.0, vig);

      gl_FragColor = vec4(finalCol, 1.0);
    }
  `,
};
