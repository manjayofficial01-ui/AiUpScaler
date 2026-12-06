import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // WCAG 2.2 SC 1.4.3: overridden grays carry text on ink-850/900 surfaces;
        // both pass ≥ 4.5:1 at the worst-case background (measured).
        zinc: {
          500: "#82828b",
          600: "#7b7b84",
        },
        ink: {
          950: "#07070a",
          900: "#0b0b0f",
          850: "#0f0f14",
          800: "#13131a",
          750: "#181820",
          700: "#1e1e27",
          600: "#2a2a35",
        },
        line: {
          DEFAULT: "#232330",
          soft: "#1b1b24",
          strong: "#33333f",
        },
        accent: {
          DEFAULT: "#c6f75a",
          soft: "#e4ffab",
          deep: "#9ed12f",
          dim: "rgba(198, 247, 90, 0.12)",
        },
        creative: {
          DEFAULT: "#a78bfa",
          dim: "rgba(167, 139, 250, 0.14)",
        },
        info: "#67e8f9",
        success: "#34d399",
        warn: "#fbbf24",
        danger: "#fb7185",
      },
      fontFamily: {
        sans: [
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Inter",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
        mono: [
          "ui-monospace",
          "SFMono-Regular",
          "JetBrains Mono",
          "Menlo",
          "Consolas",
          "Liberation Mono",
          "monospace",
        ],
      },
      fontSize: {
        "2xs": ["10px", "13px"],
        xs: ["11px", "15px"],
      },
      // Full 0-100 opacity scale so every `/nn` color modifier resolves.
      opacity: Object.fromEntries(
        Array.from({ length: 101 }, (_, index) => [String(index), String(index / 100)]),
      ),
      boxShadow: {
        panel: "0 24px 60px -20px rgba(0, 0, 0, 0.85)",
        float: "0 10px 30px -12px rgba(0, 0, 0, 0.8), 0 0 0 1px rgba(255,255,255,0.04)",
        glow: "0 0 40px -12px rgba(198, 247, 90, 0.45)",
        inset: "inset 0 1px 0 0 rgba(255,255,255,0.05)",
      },
      keyframes: {
        "fade-in": {
          from: { opacity: "0", transform: "translateY(4px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "scale-in": {
          from: { opacity: "0", transform: "scale(0.97)" },
          to: { opacity: "1", transform: "scale(1)" },
        },
        sweep: {
          "0%": { transform: "translateX(-100%)" },
          "100%": { transform: "translateX(300%)" },
        },
        "pulse-ring": {
          "0%": { boxShadow: "0 0 0 0 rgba(198,247,90,0.35)" },
          "70%": { boxShadow: "0 0 0 8px rgba(198,247,90,0)" },
          "100%": { boxShadow: "0 0 0 0 rgba(198,247,90,0)" },
        },
        "slide-up": {
          from: { opacity: "0", transform: "translateY(12px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        "fade-in": "fade-in 160ms ease-out",
        "scale-in": "scale-in 140ms ease-out",
        sweep: "sweep 1.8s ease-in-out infinite",
        "pulse-ring": "pulse-ring 1.8s ease-out infinite",
        "slide-up": "slide-up 220ms cubic-bezier(0.16, 1, 0.3, 1)",
      },
      transitionTimingFunction: {
        studio: "cubic-bezier(0.16, 1, 0.3, 1)",
      },
    },
  },
  plugins: [animate],
};

export default config;
