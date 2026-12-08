import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "var(--canvas)",
        surface: "var(--surface)",
        card: "var(--card)",
        creamstrong: "var(--cream-strong)",
        ink: "var(--ink)",
        body: "var(--body)",
        muted: "var(--muted)",
        hairline: "var(--hairline)",
        primary: "#cc785c",
        primaryactive: "#a9583e",
        teal: "#5db8a6",
        amber: "#e8a55a",
        darksurface: "#181715",
        darkelev: "#252320",
        error: "#c64545",
        success: "#5db872",
      },
      fontFamily: {
        serif: ["var(--font-serif)", "var(--font-devanagari)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "var(--font-devanagari)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "var(--font-devanagari)", "ui-monospace", "monospace"],
      },
      borderRadius: { md2: "8px", lg2: "12px", xl2: "16px" },
      boxShadow: {
        soft: "0 1px 3px rgba(20,20,19,0.08), 0 8px 24px rgba(20,20,19,0.06)",
        lift: "0 12px 32px rgba(20,20,19,0.14)",
      },
      keyframes: {
        fadeUp: {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        pulseDot: {
          "0%,100%": { opacity: "0.35", transform: "scale(0.85)" },
          "50%": { opacity: "1", transform: "scale(1.15)" },
        },
      },
      animation: {
        fadeUp: "fadeUp .45s cubic-bezier(.22,1,.36,1) both",
        pulseDot: "pulseDot 1.1s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
export default config;
