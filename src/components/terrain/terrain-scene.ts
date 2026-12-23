import * as THREE from "three";

/**
 * 能力地形：纸雕分层地形，五座主峰对应五个面试维度。
 *
 * 从单文件原型移植而来，改造点：
 * - 尺寸跟随容器（ResizeObserver），不再用 window
 * - 分数由外部注入（setScores），不再写死、也不再读 localStorage
 * - 去掉调参面板，参数固定在 PARAMS
 * - 滚轮缩放只在按住 Ctrl / ⌘ 时生效，否则把滚动交还给页面
 */

export const TERRAIN_KEYS = [
  "communication",
  "technical",
  "logic",
  "depth",
  "roleFit",
] as const;
export type TerrainKey = (typeof TERRAIN_KEYS)[number];
export type TerrainScores = Record<TerrainKey, number>;

type PeakDef = {
  key: TerrainKey;
  x: number;
  z: number;
  sigma: number;
  /** 标签相对峰顶的偏移 [dx, dy, 方向]，方向 -1 表示标签在左侧 */
  off: readonly [number, number, number];
  hue: string;
};

/** 五座主峰的位置、宽度与标签偏移（世界坐标） */
export const PEAK_DEFS: readonly PeakDef[] = [
  {
    key: "communication",
    x: 1.3,
    z: -1.1,
    sigma: 0.78,
    off: [0, -66, 1],
    hue: "#CE7A5C",
  },
  {
    key: "technical",
    x: -1.9,
    z: -0.4,
    sigma: 0.7,
    off: [-54, -58, -1],
    hue: "#D4A066",
  },
  {
    key: "logic",
    x: 0.25,
    z: 0.75,
    sigma: 0.62,
    off: [52, -58, 1],
    hue: "#BC6456",
  },
  {
    key: "depth",
    x: -1.35,
    z: 1.85,
    sigma: 0.64,
    off: [0, -78, 1],
    hue: "#AD8472",
  },
  {
    key: "roleFit",
    x: 2.95,
    z: 0.95,
    sigma: 0.6,
    off: [46, -48, 1],
    hue: "#CC917F",
  },
];

export type TerrainSceneOptions = {
  /** 画布挂载容器，尺寸即视口尺寸 */
  host: HTMLElement;
  /** 首次构建时使用的分数，避免挂载后立刻重建一次 */
  initialScores: TerrainScores;
  /** 首次构建时使用的参数（来自调参面板的持久化结果） */
  initialParams?: Partial<TerrainParams>;
  /** 五座峰的标签根节点（按 PEAK_DEFS 顺序） */
  labels: Array<HTMLElement | null>;
  /** 标签里的数字节点，文本由场景逐帧写入 */
  numbers: Array<HTMLElement | null>;
  /** 引线与端点（SVG） */
  lines: Array<SVGLineElement | null>;
  dots: Array<SVGCircleElement | null>;
  /**
   * 地形应当占据的区域（画布坐标系，px）。返回 null 时按整张画布处理。
   * 场景会把地形中心对到这块区域的中心，并通知组件用 CSS 变量定位浮层。
   */
  getZone: () => TerrainZone | null;
  /** 区域变化时回调，用来定位维度列表、提示与调参面板 */
  onZoneChange?: (zone: TerrainZone) => void;
  /** 标签浮层所在的根节点，场景把标签缩放系数写到它的 --u 上 */
  overlay?: HTMLElement | null;
  reducedMotion: boolean;
  /** 悬停的山峰变化（-1 表示没有） */
  onHoverChange: (index: number) => void;
};

export type TerrainZone = {
  left: number;
  top: number;
  width: number;
  height: number;
  /** 左侧维度列表占掉的宽度，地形会相应右移半个列表宽 */
  padLeft: number;
};

export type TerrainSceneHandle = {
  setScores: (scores: TerrainScores) => void;
  setHover: (index: number) => void;
  setFocus: (index: number) => void;
  getParams: () => TerrainParams;
  setParams: (partial: Partial<TerrainParams>) => void;
  resetParams: () => void;
  dispose: () => void;
};

const W = 9.4;
const D = 6.6;
const Y0 = 0.012;
const BEVEL = 0.03;
const TRAIL = 24;
const HOVERS = 5;
const FOV = 28;

const PARAMS = {
  step: 0.11,
  maxH: 2.1,
  sigmaK: 1.0,
  nx: 320,
  baseT: 0.42,
  noise: 0.24,
  noiseK: 0.58,
  mist: 0.65,
  mapSpan: 30,
  mapMix: 0.25,
  mapFloor: 0.28,
  mapGamma: 1.0,
  cLow: "#D8CAB3",
  cHigh: "#FBF8F1",
  cRed: "#C8554A",
  cSlab: "#EAE5DD",
  redMin: 75,
  redLayers: 3,
  pn: 30000,
  pSize: 3.5,
  trailR: 1.0,
  trailK: 0.4,
  burstK: 0.85,
  decay: 0.965,
  phi: 0.8,
  theta: 0,
  parallax: 1.0,
  keyI: 1.65,
  ambI: 1.75,
  shadow: 0.08,
  /* 以下几项可在调参面板里调 */
  scale: 1,
  offsetX: 0,
  offsetY: 0,
};

/** 可在调参面板里调的参数 */
export type TerrainParams = {
  scale: number;
  offsetX: number;
  offsetY: number;
  pn: number;
  pSize: number;
  mist: number;
  maxH: number;
  step: number;
  noise: number;
  phi: number;
  theta: number;
  burstK: number;
  trailK: number;
  shadow: number;
};

export const TERRAIN_PARAM_DEFAULTS: TerrainParams = {
  scale: PARAMS.scale,
  offsetX: PARAMS.offsetX,
  offsetY: PARAMS.offsetY,
  pn: PARAMS.pn,
  pSize: PARAMS.pSize,
  mist: PARAMS.mist,
  maxH: PARAMS.maxH,
  step: PARAMS.step,
  noise: PARAMS.noise,
  phi: PARAMS.phi,
  theta: PARAMS.theta,
  burstK: PARAMS.burstK,
  trailK: PARAMS.trailK,
  shadow: PARAMS.shadow,
};

export type TerrainTunable = {
  key: keyof TerrainParams;
  label: string;
  min: number;
  max: number;
  step: number;
  /** 改动后需要重建几何 */
  rebuild: boolean;
};

export const TERRAIN_TUNABLES: readonly TerrainTunable[] = [
  { key: "scale", label: "整体大小", min: 0.5, max: 1.8, step: 0.01, rebuild: false },
  { key: "offsetY", label: "上下位置", min: -0.4, max: 0.4, step: 0.01, rebuild: false },
  { key: "offsetX", label: "左右位置", min: -0.4, max: 0.4, step: 0.01, rebuild: false },
  { key: "pn", label: "粒子数量", min: 0, max: 160000, step: 5000, rebuild: true },
  { key: "pSize", label: "粒子大小", min: 1, max: 12, step: 0.5, rebuild: false },
  { key: "mist", label: "雾气浓度", min: 0, max: 2.5, step: 0.05, rebuild: false },
  { key: "maxH", label: "山体高度", min: 1, max: 3.2, step: 0.05, rebuild: true },
  { key: "step", label: "纸层厚度", min: 0.06, max: 0.2, step: 0.005, rebuild: true },
  { key: "noise", label: "地表起伏", min: 0, max: 0.6, step: 0.01, rebuild: true },
  { key: "phi", label: "俯仰角", min: 0.5, max: 1.3, step: 0.01, rebuild: false },
  { key: "theta", label: "水平旋转", min: -1, max: 1, step: 0.01, rebuild: false },
  { key: "burstK", label: "悬停爆发", min: 0, max: 2, step: 0.05, rebuild: false },
  { key: "trailK", label: "划过解体", min: 0, max: 2, step: 0.05, rebuild: false },
  { key: "shadow", label: "地面阴影", min: 0, max: 0.4, step: 0.01, rebuild: false },
];

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const sstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

/* ===== 低幅自然起伏：固定种子，重建不抖动 ===== */
const hash2 = (ix: number, iz: number) => {
  const s = Math.sin(ix * 127.1 + iz * 311.7 + 1.7) * 43758.5453;
  return s - Math.floor(s);
};
function vnoise(x: number, z: number) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x: number, z: number) {
  let s = 0;
  let a = 0.5;
  let f = 1;
  for (let i = 0; i < 4; i += 1) {
    s += a * vnoise(x * f, z * f);
    f *= 2.03;
    a *= 0.5;
  }
  return s;
}

/* ===== 高度色带：暖灰纸 → 沙色 → 焦糖 → 陶土，峰顶留白 ===== */
const RAMP_STOPS: Array<[number, string]> = [
  [0.0, "#D8CAB3"],
  [0.13, "#DFD1BA"],
  [0.27, "#E5D6BC"],
  [0.43, "#E9D2B0"],
  [0.59, "#E4C2A0"],
  [0.75, "#D8A684"],
  [0.89, "#CB8E6D"],
  [1.0, "#BD7B5E"],
];
function rampAt(stops: Array<[number, THREE.Color]>, t: number) {
  for (let i = 1; i < stops.length; i += 1) {
    if (t <= stops[i][0]) {
      const a = stops[i - 1];
      const b = stops[i];
      return a[1].clone().lerp(b[1], (t - a[0]) / (b[0] - a[0]));
    }
  }
  return stops[stops.length - 1][1].clone();
}

function mask(x: number, z: number) {
  const nx = x / (W / 2);
  const nz = z / (D / 2);
  const a = Math.atan2(nz, nx);
  let d = Math.pow(Math.abs(nx), 3.4) + Math.pow(Math.abs(nz), 3.4);
  d += 0.055 * Math.sin(a * 5 + 0.6) + 0.035 * Math.sin(a * 9 - 1.2);
  return 1 - d;
}

type Peak = PeakDef & {
  score: number;
  shown: number;
  lvl: number;
  top: number;
  hs: number;
  revealed: boolean;
  dot: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  ring2: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  el: HTMLElement | null;
  numEl: HTMLElement | null;
  ln: SVGLineElement | null;
  ld: SVGCircleElement | null;
};

export function createTerrainScene(
  opts: TerrainSceneOptions,
): TerrainSceneHandle {
  const P = { ...PARAMS, ...opts.initialParams };
  const host = opts.host;
  const overlay = opts.overlay ?? host;
  const reduced = opts.reducedMotion;
  let dirty = true;
  let needRebuild = false;

  const scores: TerrainScores = { ...opts.initialScores };

  /* ===== 分数 → 高度映射 =====
     把当前这组分数的区间拉伸到完整高度区间（差几分也看得出），
     再按 mapMix 混入一部分绝对分数，保证整体水平仍可比。 */
  let range = { lo: 0, span: 1 };
  const refreshRange = () => {
    const vals = PEAK_DEFS.map((p) => scores[p.key]);
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    range = { lo, span: Math.max(hi - lo, P.mapSpan) };
  };
  const scoreToH = (s: number) => {
    const t = clamp((s - range.lo) / range.span, 0, 1);
    const rel = P.mapFloor + (1 - P.mapFloor) * Math.pow(t, P.mapGamma);
    const abs = clamp(s / 100, 0, 1);
    return P.maxH * (rel * (1 - P.mapMix) + abs * P.mapMix);
  };

  function smoothH(x: number, z: number) {
    let h = 0.04;
    for (const p of PEAK_DEFS) {
      const dx = x - p.x;
      const dz = z - p.z;
      const sg = p.sigma * P.sigmaK;
      h += scoreToH(scores[p.key]) * Math.exp(-(dx * dx + dz * dz) / (2 * sg * sg));
    }
    h += P.noise * Math.pow(fbm(x * P.noiseK + 11.3, z * P.noiseK + 4.7), 1.5);
    h += 0.04 * Math.sin(x * 1.7 + 0.5) * Math.cos(z * 1.9 - 0.3);
    return Math.max(0, h);
  }
  function levelAt(x: number, z: number) {
    const m = mask(x, z);
    if (m <= 0) return -1;
    return Math.floor((smoothH(x, z) * sstep(0, 0.2, m)) / P.step);
  }

  /* ===== 场景 ===== */
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    FOV,
    Math.max(1, host.clientWidth) / Math.max(1, host.clientHeight),
    0.1,
    100,
  );

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  // 画布铺满整页时限制一下分辨率，避免高分屏上像素过多
  const pixelRatio = () =>
    Math.min(
      window.devicePixelRatio || 1,
      2,
      2600 / Math.max(1, host.clientWidth),
    );
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(
    Math.max(1, host.clientWidth),
    Math.max(1, host.clientHeight),
  );
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.appendChild(renderer.domElement);
  const canvas = renderer.domElement;

  const ambient = new THREE.AmbientLight(0xffffff, P.ambI);
  scene.add(ambient);
  scene.add(new THREE.HemisphereLight(0xfffaf0, 0xdcc49c, 0.35));
  const key = new THREE.DirectionalLight(0xffffff, P.keyI);
  key.position.set(-5.5, 9, 4.5);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -7;
  key.shadow.camera.right = 7;
  key.shadow.camera.top = 6;
  key.shadow.camera.bottom = -6;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 30;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.03;
  scene.add(key);

  /* ===== 共享 uniform ===== */
  const U = {
    uTime: { value: 0 },
    uGrow: { value: reduced ? 1 : 0 },
    uAccent: { value: new THREE.Color(P.cRed) },
    uTrail: {
      value: Array.from(
        { length: TRAIL },
        () => new THREE.Vector4(0, -99, 0, 0),
      ),
    },
    uHovers: {
      value: Array.from(
        { length: HOVERS },
        () => new THREE.Vector4(0, -99, 0, 0),
      ),
    },
    uTrailR: { value: P.trailR },
    uTrailK: { value: P.trailK },
    uBurstK: { value: P.burstK },
    uStep: { value: P.step },
    uMist: { value: P.mist },
    uPixelRatio: { value: pixelRatio() },
    uSize: { value: P.pSize },
  };

  let slab: THREE.Mesh | null = null;
  let terrain: THREE.Mesh | null = null;
  let points: THREE.Points | null = null;
  let proxy: THREE.Mesh | null = null;
  const orbits: THREE.Line[] = [];
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40),
    new THREE.ShadowMaterial({ opacity: P.shadow }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  /* ===== 纸雕地形材质（生长 + 划过下陷 + 悬停抬升染色 + 细等高线 + 山间雾气） ===== */
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0,
  });
  terrainMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
      attribute float aH; attribute float aLevel;
      varying float vH; varying float vHover; varying float vTrail; varying float vNy; varying vec2 vXZ; varying vec3 vWPos;
      uniform float uGrow, uTrailR; uniform vec4 uTrail[${TRAIL}]; uniform vec4 uHovers[${HOVERS}];`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
      float g = clamp(uGrow * 1.7 - aLevel * 0.7, 0.0, 1.0);
      g = 1.0 - pow(1.0 - g, 3.0);
      transformed.y *= g;
      float dent = 0.0;
      for (int i = 0; i < ${TRAIL}; i++) {
        vec4 t = uTrail[i];
        dent = max(dent, t.w * (1.0 - smoothstep(0.0, uTrailR, distance(transformed.xz, t.xz))));
      }
      // 纸层压到地面为止：再往下会穿出底座、露出底座顶面（鼠标划过时的白色色块）
      transformed.y = max(transformed.y - dent * 0.2, ${Y0} * g);
      vTrail = dent;
      vHover = 0.0;
      for (int i = 0; i < ${HOVERS}; i++) {
        vec4 hv = uHovers[i];
        float w = hv.w * (1.0 - smoothstep(0.0, 1.25, distance(transformed.xz, hv.xz)));
        transformed.y += w * 0.16;
        vHover += w;
      }
      vH = aH; vNy = objectNormal.y; vXZ = transformed.xz; vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
      varying float vH; varying float vHover; varying float vTrail; varying float vNy; varying vec2 vXZ; varying vec3 vWPos;
      uniform vec3 uAccent; uniform float uStep; uniform float uTime; uniform float uMist;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn2(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x), u.y); }
      float fbm2(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ s += a * vn2(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
      float flatTop = smoothstep(0.86, 0.985, vNy);          // 只在纸层顶面画线，侧壁不画（避免锯齿）
      float lv = vH / uStep;
      float fr = lv - floor(lv);                             // 0 = 外沿，1 = 内沿
      // 细等高线：每层中线一条
      float fh = vH / (uStep * 0.5);
      float fw = max(fwidth(fh), 0.0001);
      float ln = (1.0 - smoothstep(0.0, fw * 1.3, abs(fract(fh + 0.5) - 0.5))) * flatTop;
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.86, 0.82, 0.76), ln * 0.85);
      // 计曲线：每 5 层的外沿加一条更深的边
      float isIndex = (1.0 - step(0.5, abs(mod(floor(lv), 5.0)))) * step(0.5, floor(lv));
      float rim = isIndex * (1.0 - smoothstep(0.0, 0.45, fr)) * flatTop;
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.80, 0.74, 0.68), rim * 0.85);
      // 层内渐变：外沿略暗、内沿略亮，像纸层的倒角
      diffuseColor.rgb *= mix(0.93, 1.04, smoothstep(0.0, 1.0, fr));
      // 纸纤维颗粒
      float grain = fract(sin(dot(floor(vXZ * 26.0), vec2(12.9898, 78.233))) * 43758.5453);
      diffuseColor.rgb *= 1.0 + (grain - 0.5) * 0.03;
      // 纸层侧壁：略深一点的接触阴影（偏中性，不把粉和绿压脏）
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.84, 0.79, 0.73), 1.0 - clamp(vNy, 0.0, 1.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, uAccent, clamp(vHover, 0.0, 1.0) * 0.24);
      diffuseColor.rgb = mix(diffuseColor.rgb, uAccent, clamp(vTrail, 0.0, 1.0) * 0.13);`,
      )
      .replace(
        "#include <tonemapping_fragment>",
        `
      // 山间雾气：按视线穿过雾层的长度累积，低处谷地更浓，缓慢流动
      vec3 Vd = normalize(vWPos - cameraPosition);
      float upv = max(-Vd.y, 0.08);
      float fogTop = 0.7;
      float fogLen = max(fogTop - vWPos.y, 0.0) / upv;
      vec3 pm = vWPos - Vd * (fogLen * 0.5);
      float nz = fbm2(pm.xz * 0.42 + vec2(uTime * 0.028, uTime * 0.017));
      float dens = uMist * mix(0.08, 1.9, smoothstep(0.4, 0.74, nz));
      float fogA = 1.0 - exp(-dens * fogLen * 0.55);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.99, 0.975, 0.94), clamp(fogA, 0.0, 0.92));
      #include <tonemapping_fragment>`,
      );
  };

  /* ===== 粒子材质 ===== */
  const pMat = new THREE.ShaderMaterial({
    uniforms: U,
    transparent: true,
    depthWrite: false,
    vertexShader: `
    attribute vec3 aColor; attribute vec3 aRand; attribute float aLevel;
    uniform float uTime, uGrow, uSize, uPixelRatio, uTrailR, uTrailK, uBurstK;
    uniform vec4 uTrail[${TRAIL}]; uniform vec4 uHovers[${HOVERS}]; uniform vec3 uAccent;
    varying float vAlpha; varying vec3 vColor;
    void main(){
      vec3 p = position;
      float g = clamp(uGrow * 1.7 - aLevel * 0.7, 0.0, 1.0);
      g = 1.0 - pow(1.0 - g, 3.0);
      p.y *= g;
      float lift = 0.0; vec2 bdir = vec2(0.0); vec3 off = vec3(0.0);
      for (int i = 0; i < ${TRAIL}; i++) {
        vec4 t = uTrail[i];
        float w = t.w * uTrailK * (1.0 - smoothstep(0.0, uTrailR, distance(p.xz, t.xz)));
        if (w > lift) { lift = w; bdir = normalize(p.xz - t.xz + vec2(0.0001)); }
      }
      lift = clamp(lift, 0.0, 1.6);
      off.xz = bdir * lift * (0.25 + 0.55 * aRand.x);
      off.y  = lift * (0.3 + 1.35 * aRand.y);
      float burst = 0.0;
      for (int i = 0; i < ${HOVERS}; i++) {
        vec4 hv = uHovers[i];
        burst += hv.w * uBurstK * (1.0 - smoothstep(0.0, 1.05, distance(p, hv.xyz))) * step(0.52, aRand.z);
      }
      burst = clamp(burst, 0.0, 1.5);
      off.y  += burst * (0.12 + 0.7 * aRand.y);
      off.xz += (aRand.xz - 0.5) * burst * 1.9;
      off.y  += sin(uTime * 1.7 + aRand.x * 30.0) * 0.06 * lift;
      off.xz += vec2(sin(uTime * 0.9 + aRand.z * 20.0), cos(uTime * 1.1 + aRand.x * 17.0)) * 0.03 * lift;
      p += off;
      vAlpha = clamp(lift * 2.4 + burst * 0.8, 0.0, 1.0) * (0.45 + 0.55 * aRand.z);
      vColor = mix(aColor, uAccent, clamp(lift * 1.5 + burst * 0.5, 0.0, 1.0) * 0.8);
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = uSize * uPixelRatio * (0.6 + 0.9 * aRand.z) * (1.0 + lift * 1.3 + burst) * (10.0 / -mv.z);
    }`,
    fragmentShader: `
    varying float vAlpha; varying vec3 vColor;
    void main(){
      float r = length(gl_PointCoord - 0.5);
      float a = smoothstep(0.5, 0.12, r) * vAlpha;
      if (a < 0.01) discard;
      gl_FragColor = vec4(vColor, a);
      #include <colorspace_fragment>
    }`,
  });

  /* ===== 山峰标记与脉冲环 ===== */
  const ringGeo = new THREE.RingGeometry(0.17, 0.2, 48);
  ringGeo.rotateX(-Math.PI / 2);
  const peaks: Peak[] = PEAK_DEFS.map((def, i) => {
    const dot = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x282019 }),
    );
    scene.add(dot);
    const ringMat = () =>
      new THREE.MeshBasicMaterial({
        color: 0xc8554a,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
    const ring = new THREE.Mesh(ringGeo, ringMat());
    ring.visible = false;
    scene.add(ring);
    const ring2 = new THREE.Mesh(ringGeo, ringMat());
    ring2.visible = false;
    scene.add(ring2);
    return {
      ...def,
      score: 0,
      shown: 0,
      lvl: 0,
      top: 0,
      hs: 0,
      revealed: false,
      dot,
      ring,
      ring2,
      el: opts.labels[i] ?? null,
      numEl: opts.numbers[i] ?? null,
      ln: opts.lines[i] ?? null,
      ld: opts.dots[i] ?? null,
    };
  });

  /* ===== 构建 / 重建场景几何 ===== */
  const disposeMesh = (m: THREE.Mesh | THREE.Points | null) => {
    if (!m) return;
    scene.remove(m);
    m.geometry.dispose();
  };
  function orbit(
    rx: number,
    rz: number,
    dash: number,
    gap: number,
    opacity: number,
    y: number,
  ) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 240; i += 1) {
      const a = (i / 240) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * rx, y, Math.sin(a) * rz));
    }
    const l = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineDashedMaterial({
        color: 0x8e806b,
        dashSize: dash,
        gapSize: gap,
        transparent: true,
        opacity,
      }),
    );
    l.computeLineDistances();
    scene.add(l);
    orbits.push(l);
  }

  function build() {
    const NX = Math.round(P.nx);
    const NZ = Math.round((P.nx * D) / W);
    const maxLvl = Math.ceil((P.maxH * 1.1) / P.step);
    const ramp = RAMP_STOPS.map(
      ([t, hex], i) =>
        [t, new THREE.Color(i === 0 ? P.cLow : hex)] as [number, THREE.Color],
    );
    const cCap = new THREE.Color(P.cHigh);
    const cSand = new THREE.Color("#F0E7D6");
    const hues = peaks.map((p) => new THREE.Color(p.hue));
    U.uAccent.value.set(P.cRed);
    U.uStep.value = P.step;

    peaks.forEach((p) => {
      p.score = scores[p.key];
      if (reduced) p.shown = p.score;
    });
    refreshRange();
    peaks.forEach((p) => {
      p.lvl = levelAt(p.x, p.z);
      p.top = Math.max(p.lvl, 0) * P.step + Y0;
    });

    const tintFor = (x: number, z: number, lvl: number) => {
      // 找到这一点的“主峰”：色带按该峰自己的相对高度走，矮峰也有完整的绿→粉过渡
      let best = -1;
      let bw = 0;
      let tr = 0;
      let tg = 0;
      let tb = 0;
      let tw = 0;
      for (let i = 0; i < peaks.length; i += 1) {
        const p = peaks[i];
        const d = Math.hypot(x - p.x, z - p.z) / (p.sigma * P.sigmaK);
        const w = Math.exp(-d * d * 0.55);
        if (w > bw) {
          bw = w;
          best = i;
        }
        if (w > 0.004) {
          tr += hues[i].r * w;
          tg += hues[i].g * w;
          tb += hues[i].b * w;
          tw += w;
        }
      }
      const tG = Math.min(lvl / maxLvl, 1);
      const tL =
        best >= 0 ? Math.min(lvl / Math.max(peaks[best].lvl, 1), 1) : tG;
      const wk = Math.min(1, bw * 1.5);
      const t = tG * (1 - wk) + tL * wk;
      const c = rampAt(ramp, t);
      // 低地里的浅色沙洲（过渡放软，避免一块一块的硬边）
      const sand = sstep(0.4, 0.8, fbm(x * 0.42 + 2.7, z * 0.42 + 8.3));
      c.lerp(cSand, sand * (1 - sstep(0.02, 0.16, t)) * 0.42);
      // 每座主峰自己的色相，越往上越明显
      if (tw > 0) {
        c.lerp(
          new THREE.Color(tr / tw, tg / tw, tb / tw),
          sstep(0.36, 0.78, t) * Math.min(1, tw * 1.2) * 0.7,
        );
      }
      // 手工纸的大尺度色调起伏
      c.multiplyScalar(1 + (fbm(x * 0.55 + 5.2, z * 0.55 + 9.1) - 0.47) * 0.1);
      // 每两层交替深浅，形成纸层节奏
      c.multiplyScalar(Math.floor(lvl / 2) % 2 ? 0.976 : 1);
      // 每一层纸略有色差
      c.multiplyScalar(1 + (hash2(lvl * 7.13, 3.7) - 0.5) * 0.022);
      // 峰顶留白：顶部几层是象牙白，向下、向外平滑过渡
      for (const p of peaks) {
        const d = Math.hypot(x - p.x, z - p.z) / (p.sigma * P.sigmaK);
        if (d > 0.85) continue;
        const depth = Math.max(2.2, p.lvl * 0.26) * (P.redLayers / 3);
        const w =
          (1 - sstep(0.3, 0.8, d)) *
          (1 - sstep(depth - 1.2, depth + 1.6, p.lvl - lvl));
        if (w > 0) c.lerp(cCap, w * 0.96);
      }
      return c;
    };

    // 底座
    if (slab) {
      scene.remove(slab);
      slab.geometry.dispose();
      (slab.material as THREE.Material).dispose();
    }
    const shape = new THREE.Shape();
    for (let k = 0; k <= 260; k += 1) {
      const a = (k / 260) * Math.PI * 2;
      let lo = 0;
      let hi = 1.5;
      for (let it = 0; it < 26; it += 1) {
        const r = (lo + hi) / 2;
        if (mask((W / 2) * r * Math.cos(a), (D / 2) * r * Math.sin(a)) > 0) {
          lo = r;
        } else {
          hi = r;
        }
      }
      const x = (W / 2) * lo * Math.cos(a);
      const z = (D / 2) * lo * Math.sin(a);
      if (k === 0) shape.moveTo(x, z);
      else shape.lineTo(x, z);
    }
    const slabGeo = new THREE.ExtrudeGeometry(shape, {
      depth: P.baseT,
      bevelEnabled: true,
      bevelThickness: BEVEL,
      bevelSize: BEVEL,
      bevelSegments: 3,
      curveSegments: 1,
    });
    slabGeo.rotateX(Math.PI / 2);
    slab = new THREE.Mesh(
      slabGeo,
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(P.cSlab),
        roughness: 0.95,
        metalness: 0,
      }),
    );
    slab.position.y = -BEVEL - 0.004;
    slab.castShadow = true;
    slab.receiveShadow = true;
    scene.add(slab);

    // 地形
    disposeMesh(terrain);
    const tPos: number[] = [];
    const tCol: number[] = [];
    const tH: number[] = [];
    const tLv: number[] = [];
    const tIdx: number[] = [];
    const inside = new Uint8Array((NX + 1) * (NZ + 1));
    for (let j = 0; j <= NZ; j += 1) {
      for (let i = 0; i <= NX; i += 1) {
        const x = -W / 2 + (W * i) / NX;
        const z = -D / 2 + (D * j) / NZ;
        const k = j * (NX + 1) + i;
        const lvl = levelAt(x, z);
        inside[k] = lvl >= 0 ? 1 : 0;
        const y = lvl < 0 ? Y0 : lvl * P.step + Y0;
        tPos.push(x, y, z);
        tH.push(lvl < 0 ? 0 : smoothH(x, z) * sstep(0, 0.2, mask(x, z)));
        tLv.push(Math.min(Math.max(lvl, 0) / maxLvl, 1));
        const c = tintFor(x, z, Math.max(lvl, 0));
        c.multiplyScalar(1 + (Math.random() - 0.5) * 0.025);
        tCol.push(c.r, c.g, c.b);
      }
    }
    for (let j = 0; j < NZ; j += 1) {
      for (let i = 0; i < NX; i += 1) {
        const a = j * (NX + 1) + i;
        const b = a + 1;
        const c2 = a + NX + 1;
        const d = c2 + 1;
        if (inside[a] && inside[b] && inside[c2] && inside[d]) {
          tIdx.push(a, c2, b, b, c2, d);
        }
      }
    }
    const terrainGeo = new THREE.BufferGeometry();
    terrainGeo.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(tPos, 3),
    );
    terrainGeo.setAttribute("color", new THREE.Float32BufferAttribute(tCol, 3));
    terrainGeo.setAttribute("aH", new THREE.Float32BufferAttribute(tH, 1));
    terrainGeo.setAttribute("aLevel", new THREE.Float32BufferAttribute(tLv, 1));
    terrainGeo.setIndex(tIdx);
    terrainGeo.computeVertexNormals();
    terrain = new THREE.Mesh(terrainGeo, terrainMat);
    terrain.castShadow = true;
    terrain.receiveShadow = true;
    scene.add(terrain);

    // 粒子（减弱动效时不生成）
    disposeMesh(points);
    points = null;
    const PN = reduced ? 0 : Math.round(P.pn);
    if (PN > 0) {
      const pPos = new Float32Array(PN * 3);
      const pCol = new Float32Array(PN * 3);
      const pRand = new Float32Array(PN * 3);
      const pLv = new Float32Array(PN);
      let n = 0;
      while (n < PN) {
        const x = (Math.random() - 0.5) * W;
        const z = (Math.random() - 0.5) * D;
        const lvl = levelAt(x, z);
        if (lvl < 0) continue;
        pPos[n * 3] = x;
        pPos[n * 3 + 1] = lvl * P.step + Y0 + 0.006;
        pPos[n * 3 + 2] = z;
        const c = tintFor(x, z, lvl);
        pCol[n * 3] = c.r;
        pCol[n * 3 + 1] = c.g;
        pCol[n * 3 + 2] = c.b;
        pRand[n * 3] = Math.random();
        pRand[n * 3 + 1] = Math.random();
        pRand[n * 3 + 2] = Math.random();
        pLv[n] = Math.min(lvl / maxLvl, 1);
        n += 1;
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
      pGeo.setAttribute("aColor", new THREE.BufferAttribute(pCol, 3));
      pGeo.setAttribute("aRand", new THREE.BufferAttribute(pRand, 3));
      pGeo.setAttribute("aLevel", new THREE.BufferAttribute(pLv, 1));
      points = new THREE.Points(pGeo, pMat);
      points.frustumCulled = false;
      scene.add(points);
    }

    // 拾取代理
    if (proxy) proxy.geometry.dispose();
    const PX = 110;
    const PZ = 78;
    const qPos: number[] = [];
    const qIdx: number[] = [];
    for (let j = 0; j <= PZ; j += 1) {
      for (let i = 0; i <= PX; i += 1) {
        const x = -W / 2 + (W * i) / PX;
        const z = -D / 2 + (D * j) / PZ;
        qPos.push(x, smoothH(x, z) * sstep(0, 0.2, mask(x, z)) + 0.04, z);
      }
    }
    for (let j = 0; j < PZ; j += 1) {
      for (let i = 0; i < PX; i += 1) {
        const a = j * (PX + 1) + i;
        const b = a + 1;
        const c2 = a + PX + 1;
        const d = c2 + 1;
        qIdx.push(a, c2, b, b, c2, d);
      }
    }
    const proxyGeo = new THREE.BufferGeometry();
    proxyGeo.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(qPos, 3),
    );
    proxyGeo.setIndex(qIdx);
    proxy = new THREE.Mesh(proxyGeo, new THREE.MeshBasicMaterial());
    proxy.updateMatrixWorld(true);

    // 地面阴影与虚线轨道
    const gy = -P.baseT - 2 * BEVEL - 0.012;
    ground.position.y = gy;
    orbits.forEach((l) => {
      scene.remove(l);
      l.geometry.dispose();
      (l.material as THREE.Material).dispose();
    });
    orbits.length = 0;
    orbit(6.0, 4.15, 0.13, 0.11, 0.5, gy + 0.004);
    orbit(6.8, 4.75, 0.05, 0.15, 0.32, gy + 0.004);

    // 圆点与环的颜色
    peaks.forEach((p) => {
      p.dot.material.color.set(p.hue);
      p.ring.material.color.set(P.cRed);
      p.ring2.material.color.set(P.cRed);
    });
  }

  /* ===== 相机控制 ===== */
  const target = new THREE.Vector3(0, 0.3, 0);
  const cam = {
    theta: P.theta,
    phi: P.phi,
    r: 30,
    tTheta: P.theta,
    tPhi: P.phi,
    tR: 30,
  };
  // 滚轮缩放：1 为适配距离，越大越近
  let zoom = 1;
  // 地形应当占据的区域（画布坐标）
  let zone: TerrainZone = { left: 0, top: 0, width: 1, height: 1, padLeft: 0 };
  let zoneKey = "";
  // 标签与引线的缩放系数，跟随地形的屏幕尺寸
  let labelScale = 1;

  const PAD_TOP = 16; // 本体上沿留白
  const PAD_BOTTOM = 20; // 本体下沿留白
  const RIGHT_GAP = 12; // 本体右沿与区域右沿的最小间距
  const LIST_OVERLAP = 0.4; // 允许本体压住左侧列表的比例

  // 量地形用的临时相机：只投影底座四角，峰顶和标签允许探到区域上方
  const fitCam = new THREE.PerspectiveCamera(FOV, 1, 0.1, 400);
  const fitPts: THREE.Vector3[] = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      fitPts.push(new THREE.Vector3((sx * W) / 2, 0, (sz * D) / 2));
      fitPts.push(new THREE.Vector3((sx * W) / 2, -0.3, (sz * D) / 2));
    }
  }
  const fitV = new THREE.Vector3();

  /** 把底座投影到画布，量出屏幕包围盒 */
  function measure(r: number, w: number, h: number) {
    fitCam.aspect = w / h;
    fitCam.clearViewOffset();
    fitCam.updateProjectionMatrix();
    const sp = Math.sin(P.phi);
    const cp = Math.cos(P.phi);
    fitCam.position.set(
      target.x + r * sp * Math.sin(P.theta),
      target.y + r * cp,
      target.z + r * sp * Math.cos(P.theta),
    );
    fitCam.lookAt(target);
    fitCam.updateMatrixWorld(true);

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of fitPts) {
      fitV.copy(p).project(fitCam);
      const x = (fitV.x * 0.5 + 0.5) * w;
      const y = (-fitV.y * 0.5 + 0.5) * h;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    return { minX, maxX, minY, maxY, w: maxX - minX, h: maxY - minY };
  }

  function fitCamera() {
    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    camera.aspect = w / h;

    const zw = Math.max(160, zone.width);
    const zh = Math.max(160, zone.height);
    // 宽度：右侧不出界，左侧允许压住一部分维度列表
    const availW = Math.max(
      200,
      zw - zone.padLeft * (1 - LIST_OVERLAP) - RIGHT_GAP,
    );
    const availH = Math.max(140, zh - PAD_TOP - PAD_BOTTOM);

    // 迭代几次：量包围盒 → 按比例调整距离，直到本体刚好放进区域
    let r = 30;
    let box = measure(r, w, h);
    for (let i = 0; i < 4; i += 1) {
      const k = Math.max(box.w / availW, box.h / availH);
      r = clamp(r * k, 5, 120);
      box = measure(r, w, h);
    }
    cam.tR = clamp(r / (zoom * P.scale), 5, 120);

    // 把本体中心对到区域中心；右侧放不下就整体左移
    const cx = Math.min(
      zone.left + (zw + zone.padLeft) / 2 + P.offsetX * zw,
      zone.left + zw - box.w / 2 - RIGHT_GAP,
    );
    const cy = zone.top + PAD_TOP + availH / 2 + P.offsetY * zh;
    camera.setViewOffset(
      w,
      h,
      -(cx - (box.minX + box.maxX) / 2),
      -(cy - (box.minY + box.maxY) / 2),
      w,
      h,
    );
    camera.updateProjectionMatrix();

    // 标签缩放：按地形本体在屏幕上的宽度折算
    labelScale = clamp(box.w / 900, 0.55, 1.9);
    overlay.style.setProperty("--u", labelScale.toFixed(3));
  }

  function readZone() {
    const next = opts.getZone() ?? {
      left: 0,
      top: 0,
      width: Math.max(1, host.clientWidth),
      height: Math.max(1, host.clientHeight),
      padLeft: 0,
    };
    const key = `${Math.round(next.left)}|${Math.round(next.top)}|${Math.round(next.width)}|${Math.round(next.height)}|${Math.round(next.padLeft)}`;
    if (key === zoneKey) return;
    zoneKey = key;
    zone = next;
    opts.onZoneChange?.(next);
    fitCamera();
    dirty = true;
  }
  readZone();
  const mouseN = { x: 0, y: 0, tx: 0, ty: 0 };

  /* ===== 视角聚焦：悬停左侧维度时，镜头平滑推向对应山峰 ===== */
  const focus = { idx: -1, k: 0, vk: 0, x: 0, vx: 0, y: 0, vy: 0, z: 0, vz: 0 };
  // 临界阻尼平滑：目标随时可改，速度连续，中途打断不会顿一下
  function damp(
    s: Record<string, number>,
    key: string,
    goal: number,
    smoothTime: number,
    dt: number,
  ) {
    const omega = 2 / smoothTime;
    const x = omega * dt;
    const e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const change = s[key] - goal;
    const temp = (s[`v${key}`] + omega * change) * dt;
    s[`v${key}`] = (s[`v${key}`] - omega * temp) * e;
    s[key] = goal + (change + temp) * e;
  }
  function updateCamera(t: number, dt: number) {
    const k1 = 1 - Math.exp(-dt * 4.2);
    const k2 = 1 - Math.exp(-dt * 2.7);
    const k3 = 1 - Math.exp(-dt * 3.0);
    cam.theta += (cam.tTheta - cam.theta) * k1;
    cam.phi += (cam.tPhi - cam.phi) * k1;
    cam.r += (cam.tR - cam.r) * k2;
    mouseN.x += (mouseN.tx - mouseN.x) * k3;
    mouseN.y += (mouseN.ty - mouseN.y) * k3;

    const fp = focus.idx >= 0 ? peaks[focus.idx] : null;
    damp(focus, "k", fp ? 1 : 0, 0.46, dt);
    damp(focus, "x", fp ? fp.x * 0.62 : 0, 0.4, dt);
    damp(focus, "y", fp ? fp.top * 0.5 : 0, 0.4, dt);
    damp(focus, "z", fp ? fp.z * 0.62 : 0, 0.4, dt);

    const r = cam.r * (1 - 0.3 * focus.k);
    const ph = cam.phi + 0.05 * focus.k;
    const sp = Math.sin(ph);
    const cp = Math.cos(ph);
    const th =
      cam.theta +
      mouseN.x * 0.07 * P.parallax +
      (reduced ? 0 : Math.sin(t * 0.22) * 0.03);
    const tx = target.x + focus.x;
    const ty = target.y + focus.y;
    const tz = target.z + focus.z;
    camera.position.set(
      tx + r * sp * Math.sin(th),
      ty + r * cp + mouseN.y * 0.4 * P.parallax,
      tz + r * sp * Math.cos(th),
    );
    camera.lookAt(tx, ty, tz);
  }

  /* ===== 交互：悬停山峰 + 划过山体解体 ===== */
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const trail: Array<{
    x: number;
    y: number;
    z: number;
    s: number;
    t: number;
    age: number;
  }> = [];
  const cursor = { x: 0, y: 0, z: 0, on: false, speed: 0 };
  let lastRaw: THREE.Vector3 | null = null;
  let hoverIdx = -1;
  let drag: { x: number; y: number } | null = null;

  function setHover(i: number) {
    if (i === hoverIdx) return;
    hoverIdx = i;
    dirty = true;
    opts.onHoverChange(i);
  }
  function pick(e: PointerEvent) {
    if (!proxy) return null;
    const r = canvas.getBoundingClientRect();
    ndc.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    ndc.y = -((e.clientY - r.top) / r.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObject(proxy, false)[0];
    if (!hit || mask(hit.point.x, hit.point.z) < -0.02) return null;
    return hit.point;
  }

  const controller = new AbortController();
  const signal = controller.signal;
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      drag = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
    },
    { signal },
  );
  canvas.addEventListener("pointerup", () => {
    drag = null;
  }, { signal });
  canvas.addEventListener("pointercancel", () => {
    drag = null;
  }, { signal });
  canvas.addEventListener(
    "pointerleave",
    () => {
      setHover(-1);
      cursor.on = false;
      lastRaw = null;
    },
    { signal },
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      const r = canvas.getBoundingClientRect();
      mouseN.tx = ((e.clientX - r.left) / r.width) * 2 - 1;
      mouseN.ty = -(((e.clientY - r.top) / r.height) * 2 - 1);
      if (drag) {
        cam.tTheta = clamp(
          cam.tTheta - (e.clientX - drag.x) * 0.003,
          -1.0,
          1.0,
        );
        cam.tPhi = clamp(cam.tPhi - (e.clientY - drag.y) * 0.004, 0.5, 1.3);
        drag.x = e.clientX;
        drag.y = e.clientY;
      }
      const p = pick(e);
      if (!p) {
        setHover(-1);
        cursor.on = false;
        lastRaw = null;
        return;
      }
      cursor.speed = lastRaw ? p.distanceTo(lastRaw) : 0;
      if (!cursor.on) {
        cursor.x = p.x;
        cursor.y = p.y;
        cursor.z = p.z;
        cursor.on = true;
      }
      lastRaw = p.clone();
      let best = -1;
      let bd = 0.74;
      peaks.forEach((pk, i) => {
        const d = Math.hypot(p.x - pk.x, p.z - pk.z);
        if (d < bd) {
          bd = d;
          best = i;
        }
      });
      setHover(best);
    },
    { signal },
  );
  canvas.addEventListener(
    "wheel",
    (e) => {
      // 不按修饰键时把滚动交还给页面，避免在首页里滚不动
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoom = clamp(zoom * Math.exp(-e.deltaY * 0.0012), 0.6, 1.8);
      fitCamera();
      dirty = true;
    },
    { passive: false, signal },
  );

  const ro = new ResizeObserver(() => {
    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    renderer.setSize(w, h);
    const ratio = pixelRatio();
    renderer.setPixelRatio(ratio);
    U.uPixelRatio.value = ratio;
    zoneKey = "";
    readZone();
    dirty = true;
  });
  ro.observe(host);

  /* ===== 渲染循环 ===== */
  const clock = new THREE.Clock();
  const v3 = new THREE.Vector3();
  const project = (x: number, y: number, z: number) => {
    v3.set(x, y, z).project(camera);
    return {
      x: (v3.x * 0.5 + 0.5) * host.clientWidth,
      y: (-v3.y * 0.5 + 0.5) * host.clientHeight,
    };
  };
  let lastT = 0;
  let raf = 0;
  let disposed = false;
  let fadeTimer = 0;
  let rebuildTimer = 0;
  let pendingScores: TerrainScores | null = null;

  build();

  function applyScores(next: TerrainScores) {
    (Object.keys(next) as TerrainKey[]).forEach((k) => {
      scores[k] = next[k];
    });
    needRebuild = true;
    dirty = true;
    canvas.style.opacity = "1";
  }

  // 重建几何有几十到几百毫秒的停顿，先淡出再重建，避免看起来卡住
  function scheduleRebuild() {
    if (reduced) {
      needRebuild = true;
      dirty = true;
      return;
    }
    canvas.style.opacity = "0.3";
    window.clearTimeout(rebuildTimer);
    rebuildTimer = window.setTimeout(() => {
      if (disposed) return;
      needRebuild = true;
      dirty = true;
      canvas.style.opacity = "1";
    }, 140);
  }

  function applyParams(partial: Partial<TerrainParams>) {
    const bag = P as unknown as Record<string, number>;
    let rebuild = false;
    for (const tunable of TERRAIN_TUNABLES) {
      const value = partial[tunable.key];
      if (typeof value !== "number" || !Number.isFinite(value)) continue;
      if (bag[tunable.key] === value) continue;
      bag[tunable.key] = value;
      if (tunable.rebuild) rebuild = true;
    }
    U.uMist.value = P.mist;
    U.uSize.value = P.pSize;
    U.uBurstK.value = P.burstK;
    U.uTrailK.value = P.trailK;
    ground.material.opacity = P.shadow;
    if (typeof partial.phi === "number") cam.tPhi = P.phi;
    if (typeof partial.theta === "number") cam.tTheta = P.theta;
    fitCamera();
    dirty = true;
    if (rebuild) scheduleRebuild();
  }

  function frame() {
    if (disposed) return;
    const t = clock.getElapsedTime();
    const dt = Math.min(0.05, Math.max(0.001, t - lastT));
    lastT = t;
    U.uTime.value = reduced ? 0 : t;
    U.uGrow.value = reduced ? 1 : clamp((t - 0.15) / 2.4, 0, 1);
    if (needRebuild) {
      needRebuild = false;
      build();
    }

    // 光标在山体上：低通跟随 + 每帧沿轨迹写入尾迹点，强度随速度变化（静止时很轻）
    if (cursor.on && lastRaw) {
      const kc = 1 - Math.exp(-dt * 26);
      cursor.x += (lastRaw.x - cursor.x) * kc;
      cursor.y += (lastRaw.y - cursor.y) * kc;
      cursor.z += (lastRaw.z - cursor.z) * kc;
      trail.unshift({
        x: cursor.x,
        y: cursor.y,
        z: cursor.z,
        s: 0,
        t: clamp(0.12 + cursor.speed * 5.0, 0.12, 1.0),
        age: 0,
      });
      if (trail.length > TRAIL) trail.pop();
      cursor.speed *= Math.pow(0.7, dt * 60);
      dirty = true;
    }
    const kA = 1 - Math.exp(-dt * 22);
    const kD = Math.pow(P.decay, dt * 60);
    for (let i = 0; i < TRAIL; i += 1) {
      const it = trail[i];
      if (it) {
        it.s += (it.t - it.s) * kA;
        if (it.age > 6) it.s *= kD;
        it.age += 1;
        if (it.s < 0.008) it.s = 0;
        U.uTrail.value[i].set(it.x, it.y, it.z, it.s);
      } else {
        U.uTrail.value[i].set(0, -99, 0, 0);
      }
    }

    const kh = 1 - Math.exp(-dt * 9);
    peaks.forEach((p, i) => {
      p.hs += ((i === hoverIdx ? 1 : 0) - p.hs) * kh;
      if (Math.abs(p.hs - (i === hoverIdx ? 1 : 0)) > 0.002) dirty = true;
      U.uHovers.value[i].set(p.x, p.top, p.z, p.hs);
      p.dot.position.set(p.x, p.top + 0.05 + p.hs * 0.15, p.z);
      p.dot.scale.setScalar(1 + p.hs * 0.6);
      if (p.hs > 0.01) {
        const ph = (t * 0.85 + i * 0.2) % 1;
        p.ring.visible = true;
        p.ring.position.set(p.x, p.top + 0.03 + p.hs * 0.15, p.z);
        p.ring.scale.setScalar(1 + ph * 3.6);
        p.ring.material.opacity = (1 - ph) * 0.85 * p.hs;
      } else {
        p.ring.visible = false;
      }
      // 优势山峰的缓慢呼吸环
      if (p.score >= P.redMin && !reduced) {
        const ph2 = (t * 0.28 + i * 0.37) % 1;
        p.ring2.visible = true;
        p.ring2.position.set(p.x, p.top + 0.03, p.z);
        p.ring2.scale.setScalar(1 + ph2 * 3.4);
        p.ring2.material.opacity =
          (1 - ph2) * (1 - ph2) * 0.34 * (1 - p.hs) * U.uGrow.value;
      } else {
        p.ring2.visible = false;
      }
    });

    updateCamera(t, dt);
    const camMoving =
      Math.abs(cam.tR - cam.r) > 0.01 ||
      Math.abs(cam.tTheta - cam.theta) > 0.001 ||
      Math.abs(cam.tPhi - cam.phi) > 0.001 ||
      Math.abs(focus.vk) + Math.abs(focus.vx) + Math.abs(focus.vz) > 0.001;
    if (camMoving) dirty = true;

    // 区域位置可能随上方内容高度变化，每帧读一次（只有变化时才重新适配）
    readZone();

    // 减弱动效时只在有变化时重绘
    if (!reduced || dirty) {
      const s = labelScale;
      peaks.forEach((p, i) => {
        const t0 = reduced ? -1 : 1.1 + i * 0.12;
        if (!p.revealed && t > t0) {
          p.revealed = true;
          if (p.el) p.el.style.opacity = "1";
        }
        if (p.shown !== p.score) {
          p.shown += (p.score - p.shown) * (1 - Math.exp(-dt * 7));
          if (Math.abs(p.score - p.shown) < 0.5) p.shown = p.score;
          if (p.numEl) p.numEl.textContent = String(Math.round(p.shown));
        } else if (p.numEl && p.numEl.textContent !== String(p.score)) {
          p.numEl.textContent = String(p.score);
        }
        const a = project(p.x, p.top + 0.05 + p.hs * 0.15, p.z);
        const ex = a.x + p.off[0] * s;
        const ey = a.y + p.off[1] * s;
        const k = reduced ? 1 : easeOut(clamp((t - t0) / 0.7, 0, 1));
        if (p.ln) {
          p.ln.setAttribute("x1", String(a.x));
          p.ln.setAttribute("y1", String(a.y));
          p.ln.setAttribute("x2", String(a.x + (ex - a.x) * k));
          p.ln.setAttribute("y2", String(a.y + (ey - a.y) * k));
        }
        if (p.ld) {
          p.ld.setAttribute("cx", String(ex));
          p.ld.setAttribute("cy", String(ey));
          p.ld.style.opacity = String(k);
        }
        if (p.el) {
          p.el.style.setProperty("--x", `${a.x}px`);
          p.el.style.setProperty("--y", `${a.y}px`);
          p.el.style.setProperty("--ex", `${ex + p.off[2] * 13 * s - a.x}px`);
          p.el.style.setProperty("--ey", `${ey - a.y}px`);
        }
      });
      renderer.render(scene, camera);
      dirty = false;
    }

    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  return {
    setScores(next) {
      pendingScores = next;
      if (reduced) {
        applyScores(pendingScores);
        pendingScores = null;
        return;
      }
      // 重建几何有几十毫秒的停顿，先淡出再重建，避免看起来卡住
      canvas.style.opacity = "0.3";
      window.clearTimeout(fadeTimer);
      fadeTimer = window.setTimeout(() => {
        if (disposed || !pendingScores) return;
        applyScores(pendingScores);
        pendingScores = null;
      }, 150);
    },
    setHover(i) {
      setHover(i);
    },
    setFocus(i) {
      focus.idx = i;
      dirty = true;
    },
    getParams() {
      const bag = P as unknown as Record<string, number>;
      const out = {} as TerrainParams;
      for (const tunable of TERRAIN_TUNABLES) {
        out[tunable.key] = bag[tunable.key];
      }
      return out;
    },
    setParams(partial) {
      applyParams(partial);
    },
    resetParams() {
      applyParams(TERRAIN_PARAM_DEFAULTS);
    },
    dispose() {
      disposed = true;
      controller.abort();
      ro.disconnect();
      window.clearTimeout(fadeTimer);
      window.clearTimeout(rebuildTimer);
      cancelAnimationFrame(raf);
      terrain?.geometry.dispose();
      points?.geometry.dispose();
      proxy?.geometry.dispose();
      if (slab) {
        slab.geometry.dispose();
        (slab.material as THREE.Material).dispose();
      }
      orbits.forEach((l) => {
        l.geometry.dispose();
        (l.material as THREE.Material).dispose();
      });
      terrainMat.dispose();
      pMat.dispose();
      ringGeo.dispose();
      ground.geometry.dispose();
      (ground.material as THREE.Material).dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
