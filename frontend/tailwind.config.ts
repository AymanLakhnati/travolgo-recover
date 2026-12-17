import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#08080a",
        surface: "#0f0f12",
        raised: "#16161a",
        line: "#232328",
        "line-strong": "#2f2f36",
        fg: "#ededef",
        muted: "#8b8b94",
        faint: "#5c5c66",
        accent: { DEFAULT: "#34d399", dim: "#10b981", ink: "#052e1f" },
        wa: { out: "#005c4b", in: "#202c33", bg: "#0b141a" },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "var(--font-arabic)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
        arabic: ["var(--font-arabic)", "var(--font-sans)", "sans-serif"],
      },
      keyframes: {
        shimmer: { "100%": { transform: "translateX(100%)" } },
        flagPulse: {
          "0%": { boxShadow: "0 0 0 0 rgba(56,189,248,.6)" },
          "100%": { boxShadow: "0 0 0 12px rgba(56,189,248,0)" },
        },
        pulseRing: {
          "0%": { boxShadow: "0 0 0 0 rgba(244,63,94,.55)" },
          "100%": { boxShadow: "0 0 0 14px rgba(244,63,94,0)" },
        },
      },
      animation: { shimmer: "shimmer 1.6s infinite", pulseRing: "pulseRing 1.8s infinite", flagPulse: "flagPulse 1.2s 2" },
    },
  },
  plugins: [],
};
export default config;
