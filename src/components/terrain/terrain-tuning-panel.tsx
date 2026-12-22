"use client";

import { TERRAIN_TUNABLES, type TerrainParams } from "./terrain-scene";
import styles from "./ability-terrain.module.css";

type TerrainTuningPanelProps = {
  open: boolean;
  onToggle: () => void;
  params: TerrainParams;
  onChange: (key: keyof TerrainParams, value: number) => void;
  onReset: () => void;
};

function formatValue(key: keyof TerrainParams, value: number, step: number) {
  if (key === "pn") return `${Math.round(value / 1000)}k`;
  if (step >= 1) return String(Math.round(value));
  if (step >= 0.1) return value.toFixed(1);
  return value.toFixed(2);
}

export function TerrainTuningPanel({
  open,
  onToggle,
  params,
  onChange,
  onReset,
}: TerrainTuningPanelProps) {
  return (
    <div className={styles.tuning}>
      {open ? (
        <div className={styles.tuningPanel} role="group" aria-label="地形参数">
          <div className={styles.tuningHead}>
            <span>地形参数</span>
            <button type="button" className={styles.tuningReset} onClick={onReset}>
              恢复默认
            </button>
          </div>
          {TERRAIN_TUNABLES.map((item) => (
            <label key={item.key} className={styles.tuningRow}>
              <span>{item.label}</span>
              <input
                type="range"
                min={item.min}
                max={item.max}
                step={item.step}
                value={params[item.key]}
                onChange={(event) => onChange(item.key, Number(event.target.value))}
              />
              <output className={styles.tuningValue}>
                {formatValue(item.key, params[item.key], item.step)}
              </output>
            </label>
          ))}
        </div>
      ) : null}
      <button
        type="button"
        className={styles.tuningToggle}
        onClick={onToggle}
        aria-expanded={open}
      >
        {open ? "收起" : "调参"}
      </button>
    </div>
  );
}
