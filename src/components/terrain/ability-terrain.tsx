"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, RefObject } from "react";

import type { DimensionKey } from "@/contracts/common";

import {
  createTerrainScene,
  PEAK_DEFS,
  TERRAIN_KEYS,
  TERRAIN_PARAM_DEFAULTS,
  TERRAIN_TUNABLES,
  type TerrainKey,
  type TerrainParams,
  type TerrainSceneHandle,
  type TerrainScores,
  type TerrainZone,
} from "./terrain-scene";
import { TerrainTuningPanel } from "./terrain-tuning-panel";
import styles from "./ability-terrain.module.css";

export type TerrainDimension = {
  key: DimensionKey;
  label: string;
  score: number;
};

type AbilityTerrainProps = {
  /** 五个维度的分数，顺序不限，缺失的维度按 0 处理 */
  dimensions: TerrainDimension[];
  /** 所选时间范围内的平均分，没有数据时传 null */
  averageScore: number | null;
  /** 所选时间范围内的面试场次 */
  sessionCount: number;
  /** 没有数据时显示的提示，不传则不显示 */
  emptyHint?: string | null;
  /** 地形应当占据的区域；不传则铺满整个挂载容器 */
  zoneRef?: RefObject<HTMLElement | null>;
  /** 是否显示调参面板 */
  tuning?: boolean;
};

const FALLBACK_LABEL: Record<TerrainKey, string> = {
  communication: "表达沟通",
  technical: "技术正确性",
  logic: "逻辑严谨性",
  depth: "知识深度",
  roleFit: "岗位匹配度",
};

const STORAGE_KEY = "offerloop:terrain-params:v2";

function clampScore(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

function toScores(
  ordered: Array<{ key: TerrainKey; score: number }>,
): TerrainScores {
  const scores = {} as TerrainScores;
  for (const item of ordered) scores[item.key] = item.score;
  return scores;
}

/** 读取上次调好的参数，只接受已知的键和数值 */
function loadStoredParams(): Partial<TerrainParams> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, number> = {};
    for (const tunable of TERRAIN_TUNABLES) {
      const value = parsed[tunable.key];
      if (typeof value !== "number" || !Number.isFinite(value)) continue;
      out[tunable.key] = Math.min(
        tunable.max,
        Math.max(tunable.min, value),
      );
    }
    return out as Partial<TerrainParams>;
  } catch {
    return {};
  }
}

export default function AbilityTerrain({
  dimensions,
  averageScore,
  sessionCount,
  emptyHint,
  zoneRef,
  tuning = true,
}: AbilityTerrainProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const dimsRef = useRef<HTMLDivElement>(null);
  const labelRefs = useRef<Array<HTMLDivElement | null>>([]);
  const numberRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const lineRefs = useRef<Array<SVGLineElement | null>>([]);
  const dotRefs = useRef<Array<SVGCircleElement | null>>([]);
  const sceneRef = useRef<TerrainSceneHandle | null>(null);
  const leaveTimerRef = useRef<number | null>(null);
  const [hoverIdx, setHoverIdx] = useState(-1);
  const [failed, setFailed] = useState(false);
  const [tuningOpen, setTuningOpen] = useState(false);
  const [params, setParams] = useState<TerrainParams>(() => ({
    ...TERRAIN_PARAM_DEFAULTS,
    ...loadStoredParams(),
  }));

  const ordered = useMemo(() => {
    const map = new Map(dimensions.map((item) => [item.key, item]));
    return TERRAIN_KEYS.map((key) => {
      const found = map.get(key);
      return {
        key,
        label: found?.label ?? FALLBACK_LABEL[key],
        score: Math.round(clampScore(found?.score ?? 0)),
      };
    });
  }, [dimensions]);

  const scoreKey = ordered.map((item) => item.score).join(",");
  // 场景只在挂载时创建一次，首次构建用当时的分数与参数
  const initialScoresRef = useRef<TerrainScores | null>(null);
  if (!initialScoresRef.current) initialScoresRef.current = toScores(ordered);
  const initialParamsRef = useRef<TerrainParams | null>(null);
  if (!initialParamsRef.current) initialParamsRef.current = params;
  const appliedKeyRef = useRef(scoreKey);

  const handleZoneChange = useCallback((zone: TerrainZone) => {
    const stage = stageRef.current;
    if (!stage) return;
    stage.style.setProperty("--zx", `${zone.left}px`);
    stage.style.setProperty("--zy", `${zone.top}px`);
    stage.style.setProperty("--zw", `${zone.width}px`);
    stage.style.setProperty("--zh", `${zone.height}px`);
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    const stage = stageRef.current;
    const initialScores = initialScoresRef.current;
    const initialParams = initialParamsRef.current;
    if (!host || !stage || !initialScores || !initialParams) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    let handle: TerrainSceneHandle | null = null;
    try {
      handle = createTerrainScene({
        host,
        overlay: stage,
        initialScores,
        initialParams,
        labels: labelRefs.current,
        numbers: numberRefs.current,
        lines: lineRefs.current,
        dots: dotRefs.current,
        getZone: () => {
          const zoneEl = zoneRef?.current;
          if (!zoneEl) return null;
          const zoneRect = zoneEl.getBoundingClientRect();
          const hostRect = host.getBoundingClientRect();
          const dimsRect = dimsRef.current?.getBoundingClientRect();
          const padLeft =
            dimsRect && dimsRect.width > 0
              ? Math.max(0, dimsRect.right - zoneRect.left)
              : 0;
          return {
            left: zoneRect.left - hostRect.left,
            top: zoneRect.top - hostRect.top,
            width: zoneRect.width,
            height: zoneRect.height,
            padLeft: Math.min(padLeft, zoneRect.width * 0.4),
          };
        },
        onZoneChange: handleZoneChange,
        reducedMotion,
        onHoverChange: setHoverIdx,
      });
      sceneRef.current = handle;
    } catch {
      // WebGL 不可用时退化成纯列表
      setFailed(true);
    }

    return () => {
      handle?.dispose();
      sceneRef.current = null;
    };
    // zoneRef 是稳定的 ref 对象，不需要进依赖
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handleZoneChange]);

  useEffect(() => {
    const handle = sceneRef.current;
    if (!handle) return;
    if (appliedKeyRef.current === scoreKey) return;
    appliedKeyRef.current = scoreKey;
    handle.setScores(toScores(ordered));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scoreKey]);

  // 调好的参数存一份，下次打开页面还在
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(params));
      } catch {
        // 隐私模式下写不进去就算了
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [params]);

  useEffect(
    () => () => {
      if (leaveTimerRef.current) window.clearTimeout(leaveTimerRef.current);
    },
    [],
  );

  const enter = (index: number) => {
    if (leaveTimerRef.current) {
      window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    sceneRef.current?.setHover(index);
    sceneRef.current?.setFocus(index);
  };

  const leave = () => {
    if (leaveTimerRef.current) window.clearTimeout(leaveTimerRef.current);
    // 70ms 防抖：从一行划到下一行时不会先缩回再推出
    leaveTimerRef.current = window.setTimeout(() => {
      leaveTimerRef.current = null;
      sceneRef.current?.setHover(-1);
      sceneRef.current?.setFocus(-1);
    }, 70);
  };

  const updateParam = (key: keyof TerrainParams, value: number) => {
    setParams((previous) => ({ ...previous, [key]: value }));
    sceneRef.current?.setParams({ [key]: value });
  };

  const resetParams = () => {
    setParams(TERRAIN_PARAM_DEFAULTS);
    sceneRef.current?.resetParams();
  };

  return (
    <div
      className={`${styles.stage} ${hoverIdx >= 0 ? styles.hovering : ""}`}
      ref={stageRef}
    >
      {!failed && (
        <>
          <div className={styles.canvasHost} ref={hostRef} aria-hidden="true" />
          <svg className={styles.leaders} aria-hidden="true">
            {PEAK_DEFS.map((peak, index) => (
              <line
                key={`line-${peak.key}`}
                ref={(el) => {
                  lineRefs.current[index] = el;
                }}
              />
            ))}
            {PEAK_DEFS.map((peak, index) => (
              <circle
                key={`dot-${peak.key}`}
                r={3}
                fill={peak.hue}
                ref={(el) => {
                  dotRefs.current[index] = el;
                }}
              />
            ))}
          </svg>
          <div className={styles.labels} aria-hidden="true">
            {PEAK_DEFS.map((peak, index) => (
              <div
                key={peak.key}
                ref={(el) => {
                  labelRefs.current[index] = el;
                }}
                className={`${styles.pl} ${
                  peak.off[2] < 0 ? styles.left : ""
                } ${hoverIdx === index ? styles.hot : ""}`}
                style={{ "--hue": peak.hue } as CSSProperties}
              >
                <span className={styles.plText}>
                  <span className={styles.plName}>{ordered[index].label}</span>
                  <span
                    className={styles.plNum}
                    ref={(el) => {
                      numberRefs.current[index] = el;
                    }}
                  />
                </span>
              </div>
            ))}
          </div>
          <p className={styles.hint}>拖拽旋转 · Ctrl + 滚轮缩放 · 划过山体</p>
        </>
      )}

      <div className={styles.dims} ref={dimsRef}>
        {ordered.map((item, index) => (
          <div
            key={item.key}
            className={`${styles.dimRow} ${
              hoverIdx === index ? styles.hot : ""
            }`}
            onMouseEnter={() => enter(index)}
            onMouseLeave={leave}
          >
            <span className={styles.dimName}>{item.label}</span>
            <span className={styles.dimScore}>{item.score}</span>
          </div>
        ))}
        <p className={styles.stats}>
          <span>平均 {averageScore === null ? "—" : Math.round(averageScore)}</span>
          <span aria-hidden="true">·</span>
          <span>{sessionCount} 场面试</span>
        </p>
      </div>

      {emptyHint ? <p className={styles.emptyHint}>{emptyHint}</p> : null}

      {tuning && !failed ? (
        <TerrainTuningPanel
          open={tuningOpen}
          onToggle={() => setTuningOpen((value) => !value)}
          params={params}
          onChange={updateParam}
          onReset={resetParams}
        />
      ) : null}
    </div>
  );
}
