import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { damp } from '../core.js';

/**
 * 末道合成（接在原版"墨线 × 孔版"之后）：
 *  - 冲击色散、出手 / 妙手的径向冲刺模糊、金白闪光
 *  - 菜凉时屏幕四边结霜（冰花纹会随温度往里爬）
 *  - 揭幕与终局的电影黑边（靛蓝油墨 + 纸纹）
 * 全部归零时整道 pass 自动停用，不额外占一次全屏绘制。
 */
const PolishShader = {
  uniforms: {
    tDiffuse: { value: null },
    uRes: { value: new THREE.Vector2(1280, 720) },
    uTime: { value: 0 },
    uAberr: { value: 0 },
    uZoom: { value: 0 },
    uCenter: { value: new THREE.Vector2(0.5, 0.5) },
    uFrost: { value: 0 },
    uLetterbox: { value: 0 },
    uFlash: { value: 0 },
    uFlashColor: { value: new THREE.Color(1.0, 0.92, 0.7) },
    uWarm: { value: 0 },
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
    uniform vec2 uRes;
    uniform float uTime;
    uniform float uAberr;
    uniform float uZoom;
    uniform vec2 uCenter;
    uniform float uFrost;
    uniform float uLetterbox;
    uniform float uFlash;
    uniform vec3 uFlashColor;
    uniform float uWarm;
    varying vec2 vUv;

    float hash( vec2 p ) {
      vec3 p3 = fract( vec3( p.xyx ) * 0.1031 );
      p3 += dot( p3, p3.yzx + 33.33 );
      return fract( ( p3.x + p3.y ) * p3.z );
    }
    float vnoise( vec2 p ) {
      vec2 i = floor( p ); vec2 f = fract( p );
      f = f * f * ( 3.0 - 2.0 * f );
      return mix( mix( hash( i ), hash( i + vec2( 1.0, 0.0 ) ), f.x ),
                  mix( hash( i + vec2( 0.0, 1.0 ) ), hash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
    }
    float fbm( vec2 p ) {
      float v = 0.0; float a = 0.5;
      for ( int i = 0; i < 4; i++ ) { v += a * vnoise( p ); p = p * 2.03 + 7.1; a *= 0.5; }
      return v;
    }

    void main() {
      vec2 uv = vUv;
      vec3 col;
      if ( uZoom > 0.001 ) {
        // 冲刺模糊只拉外圈：焦点附近保持清楚，画面不会整屏糊成一片
        vec2 dir = uv - uCenter;
        float edge = smoothstep( 0.06, 0.55, length( dir * vec2( uRes.x / max( uRes.y, 1.0 ), 1.0 ) ) );
        vec3 acc = vec3( 0.0 );
        float wsum = 0.0;
        for ( int i = 0; i < 9; i++ ) {
          float k = float( i ) / 8.0;
          float w = 1.0 - k * 0.65;
          acc += texture2D( tDiffuse, uv - dir * k * uZoom * 0.032 * edge ).rgb * w;
          wsum += w;
        }
        col = acc / wsum;
      } else {
        col = texture2D( tDiffuse, uv ).rgb;
      }

      if ( uAberr > 0.001 ) {
        vec2 d = uv - 0.5;
        vec2 off = d * ( 0.0035 + dot( d, d ) * 0.022 ) * uAberr;
        col.r = mix( col.r, texture2D( tDiffuse, uv + off ).r, 0.9 );
        col.b = mix( col.b, texture2D( tDiffuse, uv - off ).b, 0.9 );
      }

      if ( uFrost > 0.001 ) {
        float aspect = uRes.x / max( uRes.y, 1.0 );
        vec2 q = vUv * vec2( aspect, 1.0 );
        float edge = min( min( vUv.x, 1.0 - vUv.x ) * aspect, min( vUv.y, 1.0 - vUv.y ) );
        float n = fbm( q * 5.0 + 3.0 );
        float reach = uFrost * 0.15;
        float x = edge - ( n - 0.5 ) * 0.11;
        float m = 1.0 - smoothstep( reach - 0.045, reach + 0.025, x );
        // 冰花：只在结霜带里出现的细碎羽状晶
        float f2 = fbm( q * 15.0 + n * 3.0 );
        float feathers = smoothstep( 0.5, 0.72, f2 ) * m;
        float sparkle = step( 0.965, hash( floor( vUv * uRes * 0.5 ) ) ) * m;
        // 霜线：结霜带内沿一道略亮的边
        float rim = smoothstep( 0.0, 0.012, reach + 0.025 - x ) * ( 1.0 - smoothstep( 0.012, 0.05, reach + 0.025 - x ) );
        vec3 frostCol = vec3( 0.89, 0.95, 1.0 ) * ( 0.94 + 0.06 * n );
        float amt = clamp( m * 0.4 + feathers * 0.32 + sparkle * 0.5 + rim * 0.3, 0.0, 0.82 ) * smoothstep( 0.0, 0.25, uFrost );
        col = mix( col, frostCol, amt );
        col = mix( col, col * vec3( 0.95, 0.99, 1.05 ), uFrost * 0.3 );
      }

      if ( uWarm > 0.001 ) {
        float d = distance( vUv, vec2( 0.5 ) );
        col += vec3( 1.0, 0.6, 0.22 ) * uWarm * smoothstep( 0.38, 0.9, d ) * 0.2;
      }

      if ( uFlash > 0.001 ) {
        float d = distance( vUv, uCenter );
        col = mix( col, uFlashColor, clamp( uFlash * ( 0.55 - 0.35 * smoothstep( 0.0, 0.8, d ) ), 0.0, 1.0 ) );
      }

      if ( uLetterbox > 0.001 ) {
        float h = uLetterbox * 0.085;
        float wob = ( vnoise( vec2( vUv.x * 36.0, uTime * 0.4 ) ) - 0.5 ) * 0.006;
        float bar = step( vUv.y, h + wob ) + step( 1.0 - h - wob, vUv.y );
        vec3 ink = vec3( 0.133, 0.188, 0.369 ) * ( 0.9 + 0.1 * vnoise( vUv * uRes * 0.3 ) );
        col = mix( col, ink, clamp( bar, 0.0, 1.0 ) );
      }

      gl_FragColor = vec4( clamp( col, 0.0, 1.0 ), 1.0 );
    }
  `,
};

export class PostFx {
  constructor({ composer, renderer }) {
    this.renderer = renderer;
    this.pass = new ShaderPass(PolishShader);
    this.pass.enabled = false;
    composer.addPass(this.pass);
    this.u = this.pass.uniforms;
    this.v = { aberr: 0, zoom: 0, flash: 0, frost: 0, letterbox: 0, warm: 0 };
    this.size = new THREE.Vector2();
    this.time = 0;
  }

  kick(name, amount, center = null) {
    if (name === 'aberr') this.v.aberr = Math.max(this.v.aberr, amount);
    else if (name === 'zoom') this.v.zoom = Math.max(this.v.zoom, amount);
    else if (name === 'flash') this.v.flash = Math.max(this.v.flash, amount);
    if (center) this.u.uCenter.value.set(center.x, center.y);
  }

  setFlashColor(hex) {
    this.u.uFlashColor.value.set(hex);
  }

  update(dt, targets) {
    this.time += dt;
    const v = this.v;
    v.aberr = damp(v.aberr, 0, 7, dt);
    v.zoom = damp(v.zoom, 0, 9, dt);
    v.flash = damp(v.flash, 0, 6, dt);
    v.frost = damp(v.frost, targets.frost, 1.6, dt);
    v.letterbox = damp(v.letterbox, targets.letterbox, 2.6, dt);
    v.warm = damp(v.warm, targets.warm, 2.0, dt);
    for (const k of Object.keys(v)) if (v[k] < 0.0015) v[k] = 0;

    const u = this.u;
    u.uAberr.value = v.aberr;
    u.uZoom.value = v.zoom;
    u.uFlash.value = v.flash;
    u.uFrost.value = v.frost;
    u.uLetterbox.value = v.letterbox;
    u.uWarm.value = v.warm;
    u.uTime.value = this.time;
    this.renderer.getDrawingBufferSize(this.size);
    u.uRes.value.copy(this.size);
    this.pass.enabled = v.aberr + v.zoom + v.flash + v.frost + v.letterbox + v.warm > 0;
  }
}
