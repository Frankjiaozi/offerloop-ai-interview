"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

export interface InterviewerOrbProps {
  /** 0~1 的实时音量读取函数（每帧调用一次）。读不到音量时会退回说话状态的模拟律动。 */
  getAudioLevel?: () => number;
  userSpeaking?: boolean;
  botSpeaking?: boolean;
  paused?: boolean;
  className?: string;
}

const ORB_RADIUS = 1.12;
/** 传输层给的音量已经是 0~1，这里只做一点放大，让正常说话也有明显律动。 */
const LEVEL_GAIN = 1.7;
/** 低于这个值视为静音，避免底噪让球体一直微微抖动。 */
const LEVEL_GATE = 0.02;
/** 球体本身是柔焦材质，不必按超高分屏的原生像素密度渲染。 */
const MAX_PIXEL_RATIO = 1.5;
/** 限制内部画布宽度，避免大尺寸舞台加上 4x MSAA/Bloom 压垮核显。 */
const MAX_RENDER_WIDTH = 1280;
const TONE_EXPOSURE = 1.06;
/** 泛光参数和单文件案例一致；强度会随音量再涨一点。 */
const BLOOM_STRENGTH = 0.28;
const BLOOM_RADIUS = 0.7;
const BLOOM_THRESHOLD = 0.9;
/** 案例页面的底色（线性），用来还原球后面那块浅灰舞台。 */
const CASE_BACKGROUND: [number, number, number] = [0.835, 0.822, 0.79];
/** 舞台压到多接近案例底色：0 = 直接用页面底色（泛光几乎看不见），1 = 和案例一样。 */
const STAGE_STRENGTH = 1;
/** 没有语音时的呼吸幅度（球体半径的百分比）。 */
const IDLE_BREATH = 0.022;
/** 没有语音时的上下浮动幅度（场景单位，球体半径是 1.12）。 */
const IDLE_FLOAT = 0.035;
/** 表面流光的强度：一条很柔的亮带慢慢滑过球面。调成 0 可以关掉。 */
const SHEEN_STRENGTH = 0.06;
/** 声波涟漪在安静时的可见度：0 = 安静时完全看不见，只在出声时出现。 */
const RIPPLE_IDLE = 0.05;

function shouldUseStaticOrb() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return true;
  }
  const navigation = navigator as Navigator & { deviceMemory?: number };
  if (
    typeof navigation.deviceMemory === "number" &&
    navigation.deviceMemory <= 2
  ) {
    return true;
  }
  return (
    typeof navigator.hardwareConcurrency === "number" &&
    navigator.hardwareConcurrency > 0 &&
    navigator.hardwareConcurrency <= 2
  );
}

// three 的 ACES 色调映射（tonemapping_pars_fragment），这里做正反算：
// 画布要显示成页面底色，得先知道它在线性空间里该是多少。
const ACES_INPUT = new THREE.Matrix3().set(
  0.59719, 0.35458, 0.04823,
  0.076, 0.90834, 0.01566,
  0.0284, 0.13383, 0.83777,
);
const ACES_OUTPUT = new THREE.Matrix3().set(
  1.60475, -0.53108, -0.07367,
  -0.10208, 1.10813, -0.00605,
  -0.00327, -0.07276, 1.07602,
);
const ACES_INPUT_INV = ACES_INPUT.clone().invert();
const ACES_OUTPUT_INV = ACES_OUTPUT.clone().invert();

function clamp01(value: number) {
  return Math.min(1, Math.max(0, value));
}

function acesFit(v: number) {
  return (
    (v * (v + 0.0245786) - 0.000090537) /
    (v * (0.983729 * v + 0.432951) + 0.238081)
  );
}

function acesFitInverse(y: number) {
  const yy = Math.min(Math.max(y, 0), 0.995);
  const a = 1 - 0.983729 * yy;
  const b = 0.0245786 - 0.432951 * yy;
  const c = -0.000090537 - 0.238081 * yy;
  return (-b + Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a);
}

/** 线性场景色 → 屏幕显示色（sRGB 数值）。 */
function toneMapToDisplay(scene: THREE.Color) {
  const v = scene
    .clone()
    .multiplyScalar(TONE_EXPOSURE / 0.6)
    .applyMatrix3(ACES_INPUT);
  const fitted = new THREE.Color(
    acesFit(v.r),
    acesFit(v.g),
    acesFit(v.b),
  ).applyMatrix3(ACES_OUTPUT);
  fitted.setRGB(clamp01(fitted.r), clamp01(fitted.g), clamp01(fitted.b));
  return fitted.convertLinearToSRGB();
}

/** 屏幕显示色（sRGB 数值）→ 线性场景色。 */
function displayToScene(display: THREE.Color) {
  const y = display.clone().convertSRGBToLinear().applyMatrix3(ACES_OUTPUT_INV);
  return new THREE.Color(
    acesFitInverse(y.r),
    acesFitInverse(y.g),
    acesFitInverse(y.b),
  )
    .applyMatrix3(ACES_INPUT_INV)
    .multiplyScalar(0.6 / TONE_EXPOSURE);
}

/** 把祖先链上的背景色叠起来，得到画布所在位置的页面底色（sRGB 数值）。 */
function readPageColor(start: HTMLElement | null) {
  const layers: { r: number; g: number; b: number; a: number }[] = [];
  let node: HTMLElement | null = start;
  while (node) {
    const match = getComputedStyle(node).backgroundColor.match(/rgba?\(([^)]+)\)/);
    if (match) {
      const parts = match[1]
        .split(/[ ,/]+/)
        .filter(Boolean)
        .map(Number);
      const alpha = parts.length > 3 ? parts[3] : 1;
      if (alpha > 0) {
        layers.push({
          r: parts[0] / 255,
          g: parts[1] / 255,
          b: parts[2] / 255,
          a: alpha,
        });
      }
    }
    node = node.parentElement;
  }
  // 兜底用设计变量里的画布底色 #f4f3f1。
  const result = new THREE.Color().setRGB(244 / 255, 243 / 255, 241 / 255);
  for (let i = layers.length - 1; i >= 0; i--) {
    const layer = layers[i];
    result.setRGB(
      layer.r * layer.a + result.r * (1 - layer.a),
      layer.g * layer.a + result.g * (1 - layer.a),
      layer.b * layer.a + result.b * (1 - layer.a),
    );
  }
  return result;
}

function makeRadialTexture(inner: string, middle: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  gradient.addColorStop(0, inner);
  gradient.addColorStop(0.36, middle);
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function InterviewerOrb({
  getAudioLevel,
  userSpeaking = false,
  botSpeaking = false,
  paused = false,
  className,
}: InterviewerOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  const levelRef = useRef(getAudioLevel);
  const speakingRef = useRef({ userSpeaking, botSpeaking });
  const pausedRef = useRef(paused);
  levelRef.current = getAudioLevel;
  speakingRef.current = { userSpeaking, botSpeaking };
  pausedRef.current = paused;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (shouldUseStaticOrb()) {
      setFailed(true);
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: false,
        alpha: false,
        preserveDrawingBuffer: true,
        powerPreference: "default",
      });
    } catch {
      setFailed(true);
      return;
    }

    // 清屏色必须是页面暖白；即使浏览器在重建缓冲时提交了清屏帧，也不会闪黑。
    renderer.setClearColor(0xf4f3f1, 1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = TONE_EXPOSURE;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    camera.position.set(0, 0, 7.25);

    // 球体是高细分曲面且经过 Bloom 柔化，关闭昂贵的 MSAA，优先保证持续稳定出帧。
    const composer = new EffectComposer(
      renderer,
      new THREE.WebGLRenderTarget(1, 1, {
        type: THREE.HalfFloatType,
        samples: 0,
      }),
    );
    composer.addPass(new RenderPass(scene, camera));
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(1, 1),
      BLOOM_STRENGTH,
      BLOOM_RADIUS,
      BLOOM_THRESHOLD,
    );
    // 背景把 alpha 记成 0，这里按 alpha 把它挡在泛光之外。
    // 不挡的话，米白页面反推回线性空间后亮度远高于阈值，整张画布都会泛白。
    bloomPass.materialHighPassFilter.fragmentShader = /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform vec3 defaultColor;
      uniform float defaultOpacity;
      uniform float luminosityThreshold;
      uniform float smoothWidth;
      varying vec2 vUv;
      void main() {
        vec4 texel = texture2D(tDiffuse, vUv);
        float v = dot(texel.xyz, vec3(0.2126729, 0.7151522, 0.0721750));
        float alpha = smoothstep(luminosityThreshold, luminosityThreshold + smoothWidth, v);
        alpha *= smoothstep(0.05, 0.4, texel.a);
        gl_FragColor = mix(vec4(defaultColor, defaultOpacity), texel, alpha);
      }
    `;
    bloomPass.materialHighPassFilter.needsUpdate = true;
    composer.addPass(bloomPass);

    const world = new THREE.Group();
    scene.add(world);

    const disposables: { dispose: () => void }[] = [];
    const track = <T extends { dispose: () => void }>(item: T) => {
      disposables.push(item);
      return item;
    };

    // ===== 背景：球后面是案例里的浅灰舞台，往外淡出到页面底色 =====
    const pageDisplay = readPageColor(canvas.parentElement);
    renderer.setClearColor(pageDisplay, 1);
    const caseDisplay = toneMapToDisplay(
      new THREE.Color().setRGB(...CASE_BACKGROUND),
    );
    const stageDisplay = pageDisplay.clone().lerp(caseDisplay, STAGE_STRENGTH);
    const backgroundMaterial = track(
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: {
          uEdge: { value: displayToScene(pageDisplay) },
          uStage: { value: displayToScene(stageDisplay) },
          uOpaque: { value: 0 },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = vec4(position.xy, 0.999999, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uEdge;
          uniform vec3 uStage;
          uniform float uOpaque;
          varying vec2 vUv;
          void main() {
            float e = length((vUv - 0.5) * 2.0);
            float stage = 1.0 - smoothstep(0.55, 0.98, e);
            // alpha 记 0：泛光的高亮提取靠 alpha 认出背景，不让背景参与泛光。
            gl_FragColor = vec4(mix(uEdge, uStage, stage), uOpaque);
          }
        `,
      }),
    );
    const background = new THREE.Mesh(
      track(new THREE.PlaneGeometry(2, 2)),
      backgroundMaterial,
    );
    background.frustumCulled = false;
    background.renderOrder = -100;
    scene.add(background);

    // 画布必须完全不透明：背景把 alpha 记成 0 只是为了不让它参与泛光，
    // 输出时要把 alpha 写回 1。three 的画布始终带 alpha 通道，不写回的话
    // 背景会变成透明的、直接露出页面，球后面的浅灰舞台就没了。
    const outputPass = new OutputPass();
    const opaqueLine = "gl_FragColor = sRGBTransferOETF( gl_FragColor );";
    let bloomEnabled = true;
    if (outputPass.material.fragmentShader.includes(opaqueLine)) {
      outputPass.material.fragmentShader =
        outputPass.material.fragmentShader.replace(
          opaqueLine,
          `${opaqueLine}\n\t\t\t\tgl_FragColor.a = 1.0;`,
        );
    } else {
      // 兜底：输出着色器对不上就关掉泛光、背景改回不透明，保证画布不会变透明。
      bloomEnabled = false;
      composer.removePass(bloomPass);
      backgroundMaterial.uniforms.uOpaque.value = 1;
    }
    composer.addPass(outputPass);

    // ===== 球体：缎面珍珠 + 金色内光 + 内球壳 + 声波环 =====
    const sphereUniforms = {
      uTime: { value: 0 },
      uAudio: { value: 0 },
      /** 主光方向：每帧缓慢游移，明暗交界和高光才不是一张静态图。 */
      uLight: { value: new THREE.Vector3(-0.55, 0.85, 0.72) },
    };
    const sphereMaterial = track(
      new THREE.ShaderMaterial({
        uniforms: sphereUniforms,
        transparent: true,
        vertexShader: /* glsl */ `
          uniform float uTime;
          uniform float uAudio;
          varying vec3 vNormal;
          varying vec3 vWorldPosition;
          varying vec3 vLocal;
          // 极低频、极小幅度的呼吸波：轮廓始终是干净的圆，只让表面有一点流动的光。
          float rippleField(vec3 p) {
            vec3 n = normalize(p);
            float wave = sin(n.y * 2.6 + uTime * 0.9) * 0.5 + sin(n.x * 2.1 - uTime * 0.7) * 0.5;
            return wave * (0.004 + uAudio * 0.012) + sin(uTime * 1.35) * 0.008;
          }
          void main() {
            vec3 baseNormal = normalize(normal);
            vec3 transformed = position + baseNormal * rippleField(position);

            // 形变后重算法线（幅度很小，只是为了让受光有细微流动）。
            vec3 tangent = normalize(cross(baseNormal, abs(baseNormal.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
            vec3 bitangent = normalize(cross(baseNormal, tangent));
            float radius = length(position);
            float epsilon = 0.022;
            vec3 pT = normalize(position + tangent * epsilon) * radius;
            vec3 pB = normalize(position + bitangent * epsilon) * radius;
            vec3 dT = pT + normalize(pT) * rippleField(pT);
            vec3 dB = pB + normalize(pB) * rippleField(pB);
            vec3 displacedNormal = normalize(cross(dT - transformed, dB - transformed));
            if (dot(displacedNormal, baseNormal) < 0.0) displacedNormal = -displacedNormal;

            vec4 worldPosition = modelMatrix * vec4(transformed, 1.0);
            vWorldPosition = worldPosition.xyz;
            vNormal = normalize(mat3(modelMatrix) * displacedNormal);
            vLocal = position;
            gl_Position = projectionMatrix * viewMatrix * worldPosition;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uAudio;
          uniform vec3 uLight;
          varying vec3 vNormal;
          varying vec3 vWorldPosition;
          varying vec3 vLocal;
          void main() {
            vec3 N = normalize(vNormal);
            vec3 V = normalize(cameraPosition - vWorldPosition);
            vec3 L = normalize(uLight);
            float wrap = dot(N, L) * 0.5 + 0.5;
            float facing = max(dot(N, V), 0.0);
            float fresnel = pow(1.0 - facing, 2.6);
            // 呼吸相位：和球体的缩放、内球壳用同一条曲线，只是错开一点。
            float breath = sin(uTime * 1.05);
            float breathLag = sin(uTime * 1.05 - 0.9);

            vec3 lightTone = vec3(0.958, 0.930, 0.880);
            vec3 shadeTone = vec3(0.330, 0.225, 0.120);
            vec3 deepTone = vec3(0.175, 0.110, 0.055);
            vec3 gold = vec3(1.0, 0.800, 0.500);

            // 缎面珍珠：柔和的明暗过渡，没有褶皱，也没有湿润的镜面反光。
            float lightAmount = smoothstep(0.36, 0.96, wrap);
            vec3 color = mix(shadeTone, lightTone, lightAmount);

            // 明暗交界带透出金色：像内部的光把过渡带染暖。
            float terminator = smoothstep(0.0, 0.45, lightAmount) * (1.0 - smoothstep(0.45, 1.0, lightAmount));
            color = mix(color, gold, terminator * 0.22);

            // 下半球压暗：暗部是暖棕褐，不是中性灰。
            float under = smoothstep(0.35, -0.85, N.y);
            color = mix(color, deepTone, under * 0.46);

            // 球心金色内光：以球心为原点向外衰减，安静时跟着呼吸一起明暗。
            float radial = length(vLocal.xy) / 1.12;
            float coreGlow = exp(-radial * radial * 3.6) * facing;
            color = mix(color, vec3(1.0, 0.860, 0.600), coreGlow * (0.26 + 0.05 * breath + uAudio * 0.34));
            color += vec3(1.0, 0.910, 0.700) * exp(-radial * radial * 9.0) * facing * (0.08 + 0.03 * breath + uAudio * 0.24);

            // 内层球壳：透过外壳能看到里面还有一层发光的壳，安静时一张一合，说话时再张开一点。
            float shellRadius = 0.64 + 0.022 * breathLag + uAudio * 0.06;
            float shellEdge = exp(-pow((radial - shellRadius) / 0.075, 2.0));
            color = mix(color, mix(vec3(1.0, 0.950, 0.860), gold, 0.45), shellEdge * facing * (0.20 + 0.05 * breathLag + uAudio * 0.30));

            // 声波环：从球心向外扩散的柔光带，安静时几乎看不见，出声时浮现。
            float ringPhase = radial * 4.0 - uTime * 0.55;
            float ring = pow(0.5 + 0.5 * sin(ringPhase * 6.2831853), 4.0);
            float ringMask = smoothstep(0.06, 0.34, radial) * (1.0 - smoothstep(0.70, 1.0, radial)) * facing;
            color = mix(color, vec3(1.0, 0.870, 0.620), ring * ringMask * (0.03 + uAudio * 0.34));

            // 缎面高光：宽而柔，不做湿亮的镜面反光。
            vec3 H = normalize(L + V);
            float ndh = max(dot(N, H), 0.0);
            color += vec3(1.0, 0.985, 0.940) * pow(ndh, 14.0) * 0.20;
            color += vec3(1.0, 1.000, 0.980) * pow(ndh, 70.0) * 0.38;

            // 表面流光：一条很柔的亮带在球面上缓慢滑过，轮廓保持正圆。
            float sweep = uTime * 0.13;
            float band = dot(N.xy, vec2(cos(sweep), sin(sweep)));
            float sheen = exp(-pow((band - 0.30 * sin(uTime * 0.31)) / 0.26, 2.0));
            color += vec3(1.0, 0.985, 0.940) * sheen * facing * (${SHEEN_STRENGTH.toFixed(3)} + uAudio * 0.08);

            // 背光透射：光从左后方穿过球体，在边缘透出来。
            vec3 Lb = normalize(vec3(-0.62, 0.68, -0.40));
            float back = pow(clamp(dot(N, Lb) * 0.5 + 0.5, 0.0, 1.0), 2.2);
            color += vec3(1.0, 0.970, 0.900) * back * 0.14 * (0.35 + 0.65 * (1.0 - facing));

            // 发光边缘：受光一侧被内部的光照亮，背光一侧保持柔和的暖暗边。
            float rimLight = fresnel * mix(0.16, 0.70, smoothstep(0.20, 0.92, wrap));
            color = mix(color, vec3(1.0, 0.985, 0.945), rimLight + uAudio * 0.08 * fresnel);
            color += vec3(1.0, 0.970, 0.900) * pow(fresnel, 1.6) * (0.05 + 0.12 * smoothstep(0.20, 0.92, wrap) + uAudio * 0.16);
            color += gold * fresnel * (0.05 + uAudio * 0.08);

            // 外壳略微透光：正对视线处能透出一点内核的光，边缘和暗部保持实心。
            float shellAlpha = clamp(0.92 + fresnel * 0.12 + under * 0.08, 0.0, 1.0);
            gl_FragColor = vec4(color, shellAlpha);
          }
        `,
      }),
    );
    const sphereGeometry = track(new THREE.SphereGeometry(ORB_RADIUS, 192, 128));
    const sphere = new THREE.Mesh(sphereGeometry, sphereMaterial);
    sphere.rotation.z = -0.16;
    world.add(sphere);

    // ===== 外圈光晕：只画边缘的一圈柔光 =====
    const auraMaterial = track(
      new THREE.ShaderMaterial({
        uniforms: sphereUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          varying vec3 vNormal;
          varying vec3 vWorldPosition;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vNormal = normalize(mat3(modelMatrix) * normal);
            vWorldPosition = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uAudio;
          varying vec3 vNormal;
          varying vec3 vWorldPosition;
          void main() {
            vec3 V = normalize(cameraPosition - vWorldPosition);
            float rim = pow(1.0 - abs(dot(normalize(vNormal), V)), 3.1);
            float alpha = rim * (0.09 + 0.025 * sin(uTime * 1.05 + 0.5) + uAudio * 0.14);
            float tint = smoothstep(-0.8, 0.8, vNormal.y + sin(vNormal.x * 3.0) * 0.25);
            vec3 halo = mix(vec3(0.83, 0.94, 1.0), vec3(1.0, 0.93, 0.82), tint);
            gl_FragColor = vec4(halo, alpha);
          }
        `,
      }),
    );
    const aura = new THREE.Mesh(sphereGeometry, auraMaterial);
    aura.scale.setScalar(1.055);
    aura.renderOrder = -2;
    world.add(aura);

    // ===== 声波涟漪：从球体轮廓外侧向外扩散的暖棕细环 =====
    // 安静时很淡、扩得很慢，跟着呼吸一起动；出声时变明显、扩得更快。
    const rippleMaterial = track(
      new THREE.ShaderMaterial({
        uniforms: {
          uRipple: { value: 0 },
          uAudio: sphereUniforms.uAudio,
        },
        transparent: true,
        depthWrite: false,
        vertexShader: /* glsl */ `
          varying vec2 vPos;
          void main() {
            vPos = position.xy;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uRipple;
          uniform float uAudio;
          varying vec2 vPos;
          void main() {
            float r = length(vPos);
            float rings = 0.0;
            for (int i = 0; i < 3; i++) {
              float phase = fract(uRipple + float(i) / 3.0);
              float radius = mix(1.22, 1.70, phase);
              float width = 0.028 + 0.022 * phase;
              float ring = exp(-pow((r - radius) / width, 2.0));
              rings += ring * (1.0 - phase) * smoothstep(0.0, 0.12, phase);
            }
            // 舞台底色很浅，叠加发光看不出来，所以用暖棕色的普通混合。
            float alpha = rings * (${RIPPLE_IDLE.toFixed(3)} + uAudio * 0.50);
            gl_FragColor = vec4(0.09, 0.045, 0.012, alpha);
          }
        `,
      }),
    );
    const ripple = new THREE.Mesh(
      track(new THREE.CircleGeometry(1.78, 96)),
      rippleMaterial,
    );
    // 放在球心稍后：环从球体轮廓外侧冒出来，被球体挡住的部分不显示。
    ripple.position.z = -0.06;
    ripple.renderOrder = -1;
    world.add(ripple);

    // ===== 球后光、球外光晕、球心发光核、球下阴影 =====
    const glowTexture = makeRadialTexture(
      "rgba(255,255,252,0.82)",
      "rgba(249,249,244,0.32)",
    );
    const haloTexture = makeRadialTexture(
      "rgba(255,251,242,0.60)",
      "rgba(255,248,234,0.17)",
    );
    const coreTexture = makeRadialTexture(
      "rgba(255,238,196,0.98)",
      "rgba(255,206,138,0.46)",
    );
    const shadowTexture = makeRadialTexture(
      "rgba(80,73,61,0.22)",
      "rgba(95,87,72,0.07)",
    );
    for (const texture of [glowTexture, haloTexture, coreTexture, shadowTexture]) {
      if (texture) track(texture);
    }

    function makeSprite(
      map: THREE.Texture | null,
      color: number,
      opacity: number,
      additive: boolean,
    ) {
      return new THREE.Sprite(
        track(
          new THREE.SpriteMaterial({
            map,
            color,
            transparent: true,
            opacity,
            depthWrite: false,
            blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
          }),
        ),
      );
    }

    const glow = makeSprite(glowTexture, 0xffedc8, 0.15, true);
    glow.position.set(-0.28, 0.22, -1.2);
    glow.renderOrder = -4;
    world.add(glow);

    // 球外光晕：球体像光源一样把周围背景照亮。
    const halo = makeSprite(haloTexture, 0xffe6b8, 0.15, true);
    halo.position.set(-0.12, 0.14, -1.7);
    halo.renderOrder = -4;
    world.add(halo);

    // 发光内核：放在球心，先于外壳绘制，光透过半透明外壳散出来。
    const core = makeSprite(coreTexture, 0xffe2a6, 0.22, true);
    core.position.set(-0.06, 0.05, 0);
    core.renderOrder = -3;
    world.add(core);

    const shadow = makeSprite(shadowTexture, 0xffffff, 0.34, false);
    shadow.position.set(0.1, -1.38, -0.7);
    shadow.scale.set(3.25, 0.48, 1);
    shadow.renderOrder = -4;
    world.add(shadow);

    // ===== 环境微粒 =====
    const particleCount = 340;
    const particlePositions = new Float32Array(particleCount * 3);
    const particleSizes = new Float32Array(particleCount);
    for (let i = 0; i < particleCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 1.6 + Math.random() * 2.35;
      particlePositions[i * 3] = Math.cos(angle) * radius;
      particlePositions[i * 3 + 1] = (Math.random() - 0.5) * 3.4;
      particlePositions[i * 3 + 2] = (Math.random() - 0.5) * 2.4 - 0.8;
      particleSizes[i] = 0.65 + Math.random() * 1.65;
    }
    const particleGeometry = track(new THREE.BufferGeometry());
    particleGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(particlePositions, 3),
    );
    particleGeometry.setAttribute(
      "aSize",
      new THREE.BufferAttribute(particleSizes, 1),
    );
    const particleMaterial = track(
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: sphereUniforms.uTime,
          uAudio: sphereUniforms.uAudio,
          uPixelRatio: { value: 1 },
        },
        transparent: true,
        depthWrite: false,
        vertexShader: /* glsl */ `
          attribute float aSize;
          uniform float uTime;
          uniform float uAudio;
          uniform float uPixelRatio;
          varying float vAlpha;
          void main() {
            vec3 p = position;
            p.y += sin(uTime * 0.22 + position.x * 1.7) * 0.085;
            p.x += cos(uTime * 0.16 + position.y) * 0.04;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = aSize * uPixelRatio * (6.5 / -mv.z) * (1.0 + uAudio * 0.45);
            // 各自慢慢闪烁，安静时也不会是一片静止的灰点。
            float twinkle = 0.62 + 0.38 * sin(uTime * (0.5 + aSize * 0.45) + position.x * 9.0 + position.y * 5.0);
            vAlpha = (0.12 + aSize * 0.025) * twinkle;
          }
        `,
        fragmentShader: /* glsl */ `
          varying float vAlpha;
          void main() {
            float d = length(gl_PointCoord - 0.5);
            float alpha = smoothstep(0.5, 0.08, d) * vAlpha;
            gl_FragColor = vec4(vec3(0.55, 0.54, 0.50), alpha);
          }
        `,
      }),
    );
    const particles = new THREE.Points(particleGeometry, particleMaterial);
    particles.renderOrder = -4;
    world.add(particles);

    // ===== 尺寸：跟随容器 =====
    let lastWidth = 0;
    let lastHeight = 0;
    let lastPixelRatio = 0;

    function resize() {
      const parent = canvas?.parentElement;
      if (!parent) return;
      const width = Math.max(1, parent.clientWidth);
      const height = Math.max(1, parent.clientHeight);
      const pixelRatio = Math.min(
        window.devicePixelRatio || 1,
        MAX_PIXEL_RATIO,
        MAX_RENDER_WIDTH / width,
      );
      if (
        width === lastWidth &&
        height === lastHeight &&
        pixelRatio === lastPixelRatio
      ) {
        return;
      }
      lastWidth = width;
      lastHeight = height;
      lastPixelRatio = pixelRatio;
      const aspect = width / height;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(width, height, false);
      // EffectComposer 的像素比是构造时从渲染器读来的，之后不会跟着变；
      // 不显式同步的话，高分屏上会按 1x 渲染再拉伸到画布，球体就是糊的。
      composer.setPixelRatio(pixelRatio);
      composer.setSize(width, height);
      particleMaterial.uniforms.uPixelRatio.value = pixelRatio;
      // 球体大小跟着容器高度走；容器太窄时按宽度收一点，球体不会被裁掉。
      world.scale.setScalar(Math.min(1.3, Math.max(0.55, aspect * 0.93)));
    }
    const resizeObserver = new ResizeObserver(resize);
    if (canvas.parentElement) resizeObserver.observe(canvas.parentElement);
    resize();

    // ===== 主循环 =====
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    let rafId = 0;
    let previousTime = performance.now();
    let audioLevel = 0;
    let orbScale = 1;
    let orbScaleVelocity = 0;
    let rippleTime = 0;
    let speechPresence = 0;
    let pausedAt: number | null = null;
    let pausedOffset = 0;

    function readLevel(elapsed: number, dt: number) {
      const measured = clamp01((levelRef.current?.() ?? 0) * LEVEL_GAIN);
      const { userSpeaking: user, botSpeaking: bot } = speakingRef.current;
      const speaking = user || bot;

      // 说话状态只改变一个连续的 0~1 权重，不直接切换目标值或重置相位。
      // 开麦时较快淡入，停麦时较慢淡出，避免音频门限附近的帧跳变。
      const presenceTarget = speaking ? 1 : 0;
      const presenceRate = speaking ? 5.5 : 2.8;
      speechPresence +=
        (presenceTarget - speechPresence) *
        (1 - Math.exp(-presenceRate * dt));

      // 真实音量持续有效；只有读不到音量时，才用淡入的兜底律动补齐。
      const syllables = Math.abs(Math.sin(elapsed * 5.4) * Math.sin(elapsed * 2.15));
      const texture =
        0.78 + Math.sin(elapsed * 11.3) * 0.12 + Math.sin(elapsed * 17.7) * 0.06;
      const simulated = clamp01(0.1 + syllables * 0.55 * texture);
      const voiceSignal = Math.max(measured, simulated * speechPresence);
      const idleSignal = 0.016 + Math.sin(elapsed * 1.3) * 0.008;
      return Math.max(idleSignal, voiceSignal);
    }

    function animate(now: number) {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - previousTime) / 1000);
      previousTime = now;
      if (pausedRef.current) {
        pausedAt ??= now;
        return;
      }
      if (pausedAt !== null) {
        pausedOffset += now - pausedAt;
        pausedAt = null;
      }
      const elapsed = (now - pausedOffset) / 1000;

      const target = readLevel(elapsed, dt);
      const levelRate = target > audioLevel ? 8 : 4.5;
      const blend = 1 - Math.exp(-levelRate * dt);
      audioLevel += (target - audioLevel) * blend;

      const motionTime = reducedMotion ? elapsed * 0.22 : elapsed;
      sphereUniforms.uTime.value = motionTime;
      sphereUniforms.uAudio.value = audioLevel;
      if (bloomEnabled) {
        bloomPass.strength = BLOOM_STRENGTH + audioLevel * 0.18;
      }

      // ===== 安静时的呼吸与浮动：没有语音时球也在慢慢呼吸、轻轻飘 =====
      const breath = Math.sin(motionTime * 1.05);
      const bob = Math.sin(motionTime * 0.62);
      // 主光缓慢游移：明暗交界和高光跟着慢慢挪。
      sphereUniforms.uLight.value.set(
        -0.55 + 0.16 * Math.sin(motionTime * 0.31),
        0.85 + 0.1 * Math.sin(motionTime * 0.23 + 1.1),
        0.72,
      );
      world.position.y = bob * IDLE_FLOAT;
      world.position.x = Math.sin(motionTime * 0.41 + 1.3) * 0.012;
      world.rotation.y = Math.sin(motionTime * 0.19) * 0.025;
      world.rotation.x = Math.sin(motionTime * 0.27 + 0.8) * 0.02;
      world.rotation.z = Math.sin(motionTime * 0.33) * 0.03;
      // 球下阴影留在原地，球飘高时淡一点：球才是浮在空中的。
      shadow.position.y = -1.38 - (bob * IDLE_FLOAT) / world.scale.x;
      shadow.material.opacity = (0.34 - audioLevel * 0.06) * (1 - bob * 0.18);

      // 柔和的次临界阻尼：起步和收口都连续，只保留很轻的弹性。
      const targetScale =
        1 + breath * IDLE_BREATH + Math.min(audioLevel, 0.9) * 0.15;
      orbScaleVelocity +=
        ((targetScale - orbScale) * 74 - orbScaleVelocity * 15.2) * dt;
      orbScale += orbScaleVelocity * dt;
      sphere.scale.setScalar(orbScale);
      aura.scale.setScalar(
        orbScale * (1.055 + 0.012 * breath + audioLevel * 0.05),
      );
      core.scale.setScalar(orbScale * (2.3 + 0.06 * breath + audioLevel * 0.45));
      core.material.opacity = 0.22 + 0.04 * breath + audioLevel * 0.4;
      glow.material.opacity = 0.15 + 0.03 * breath + audioLevel * 0.18;
      glow.scale.setScalar(3.7 + 0.12 * breath + audioLevel * 0.65);
      halo.material.opacity = 0.15 + 0.03 * breath + audioLevel * 0.14;
      halo.scale.setScalar(5.2 + 0.16 * breath + audioLevel * 0.7);

      // 声波涟漪：安静时慢慢扩、出声时扩得快。
      rippleTime += dt * (0.26 + audioLevel * 0.8);
      rippleMaterial.uniforms.uRipple.value = rippleTime;
      particles.rotation.y = elapsed * 0.008;

      composer.render();
    }
    rafId = requestAnimationFrame(animate);

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      cancelAnimationFrame(rafId);
      // 上下文无法继续渲染时直接切回静态图，避免反复出现空缓冲黑帧。
      setFailed(true);
    };
    canvas.addEventListener("webglcontextlost", handleContextLost);

    return () => {
      cancelAnimationFrame(rafId);
      canvas.removeEventListener("webglcontextlost", handleContextLost);
      resizeObserver.disconnect();
      for (const item of disposables) item.dispose();
      bloomPass.dispose();
      outputPass.dispose();
      composer.dispose();
      renderer.dispose();
    };
  }, []);

  if (failed) {
    return <img className="interviewer-orb" src="/interviewer-orb.png" alt="" />;
  }
  return (
    <canvas
      ref={canvasRef}
      className={className ?? "interviewer-orb-canvas"}
      aria-hidden="true"
    />
  );
}
