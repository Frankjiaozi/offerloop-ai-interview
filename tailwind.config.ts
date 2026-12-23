import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{ts,tsx}",
    "./src/components/**/*.{ts,tsx}",
    "./src/app/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: "var(--color-text)",
        "ink-soft": "var(--color-text-soft)",
        muted: "var(--color-text-muted)",
        paper: "var(--color-canvas)",
        canvas: "var(--color-canvas)",
        surface: "var(--color-surface)",
        "surface-strong": "var(--color-surface-strong)",
        line: "var(--color-border)",
        "line-strong": "var(--color-border-strong)",
        accent: "var(--color-accent)",
        "accent-bright": "var(--color-accent-bright)",
        "accent-soft": "var(--color-accent-soft)",
        "accent-ink": "var(--color-accent-ink)",
        "accent-border": "var(--color-accent-border)",
        "accent-border-soft": "var(--color-accent-border-soft)",
        signal: "var(--color-warning)",
        "signal-soft": "var(--color-warning-soft)",
        "warning-ink": "var(--color-warning-ink)",
        "warning-border": "var(--color-warning-border)",
        info: "var(--color-info)",
        "info-soft": "var(--color-info-soft)",
        danger: "var(--color-danger)",
        "danger-soft": "var(--color-danger-soft)",
        "danger-border": "var(--color-danger-border)",
      },
      borderRadius: {
        "4xl": "2rem",
      },
      boxShadow: {
        soft: "0 18px 60px rgba(23, 33, 27, 0.08)",
        "focus-inset": "inset 0 0 0 4px var(--color-accent-soft)",
      },
      fontFamily: {
        display: ["Georgia", "Songti SC", "serif"],
        sans: ["Aptos", "PingFang SC", "Microsoft YaHei", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
