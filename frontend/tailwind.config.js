/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        // Fraunces is the Latin display face (headings, wordmark); Inter carries
        // the interface at every script. Five self-hosted Noto faces follow so
        // Indic headings fall back cleanly. The unicode-range blocks in
        // fonts.css mean a Hindi reader never downloads Tamil or Malayalam.
        sans: [
          "Inter",
          "Noto Sans Devanagari",
          "Noto Sans Bengali",
          "Noto Sans Telugu",
          "Noto Sans Tamil",
          "Noto Sans Malayalam",
          "system-ui",
          "sans-serif",
        ],
        display: [
          "Fraunces",
          "Inter",
          "Noto Sans Devanagari",
          "Noto Sans Bengali",
          "Noto Sans Telugu",
          "Noto Sans Tamil",
          "Noto Sans Malayalam",
          "system-ui",
          "sans-serif",
        ],
      },
      colors: {
        // Semantic layer. New components reach for these, not for a numbered
        // grey: `text-ink-muted` follows the theme, tokens.json and the
        // contrast gate, while `text-gray-500` is a fixed hex.
        surface: {
          DEFAULT: "var(--color-surface)",
          raised: "var(--color-surface-raised)",
          sunken: "var(--color-surface-sunken)",
        },
        ink: {
          DEFAULT: "var(--color-text-primary)",
          secondary: "var(--color-text-secondary)",
          muted: "var(--color-text-muted)",
        },
        line: {
          DEFAULT: "var(--color-border)",
          strong: "var(--color-border-strong)",
        },
        // Marigold accent from the token layer: rules, active markers, the
        // verified spark. Tailwind needs the name mapped for `bg-accent`,
        // `border-accent`, `text-accent` and `decoration-accent` to exist.
        accent: "var(--color-accent)",
        "on-accent": "var(--color-on-accent)",
        // Bridge-teal ramp. 600 is the primary (#0e7480, the light-theme
        // brand), 500 is the lighter step.
        brand: {
          50: "#eaf7f7",
          100: "#c9edee",
          200: "#97dddf",
          300: "#5cc9cd",
          400: "#2fb0b6",
          500: "#178f97",
          600: "#0e7480",
          700: "#0b5e68",
          800: "#0e4a52",
          900: "#0f3d44",
          950: "#06262b",
        },
        // Neutral ramp with a green-grey cast, so greys sit in the teal world
        // instead of reading as default blue-slate.
        gray: {
          50: "#f4f7f6",
          100: "#e8eeec",
          200: "#d5e0dd",
          300: "#b8c9c6",
          400: "#8fa5a2",
          500: "#6b827f",
          600: "#4e6663",
          700: "#3a504d",
          800: "#243b39",
          900: "#122624",
          950: "#071918",
        },
        // Same ramp, named for the executive console vocabulary.
        slate: {
          50: "#f4f7f6",
          100: "#e8eeec",
          200: "#d5e0dd",
          300: "#b8c9c6",
          400: "#8fa5a2",
          500: "#6b827f",
          600: "#4e6663",
          700: "#3a504d",
          800: "#243b39",
          900: "#122624",
          950: "#071918",
        },
        // Marigold accent, used sparingly for the verified mark, the active
        // marker and the bridge-arch highlight.
        gold: {
          50: "#fff9eb",
          100: "#fef0cc",
          200: "#fce19a",
          300: "#f8cc5c",
          400: "#f2b441",
          500: "#e9a116",
          600: "#c9820d",
        },
      },
      // Tighter corner language than the default kit: identity cards are cut
      // close, not inflated. This overrides the built-in xl/2xl steps too, so
      // existing rounded-xl/2xl call sites follow.
      borderRadius: {
        sm: "var(--radius-sm)",
        md: "var(--radius-md)",
        lg: "var(--radius-lg)",
        xl: "0.5rem",
        "2xl": "0.75rem",
      },
      minHeight: {
        tap: "var(--tap-min)",
      },
      minWidth: {
        tap: "var(--tap-min)",
      },
      boxShadow: {
        "glow-brand": "0 0 24px -6px rgba(14, 116, 128, 0.4)",
        "glow-brand-lg": "0 8px 40px -8px rgba(14, 116, 128, 0.45)",
        // Flat, ink-edged elevations. A document on a desk casts a short
        // shadow; the default soft SaaS blur read as generic fog.
        card: "0 1px 2px rgba(8, 30, 28, 0.05), 0 1px 1px rgba(8, 30, 28, 0.04)",
        "card-hover":
          "0 2px 6px -1px rgba(8, 30, 28, 0.06), 0 12px 22px -12px rgba(8, 30, 28, 0.22)",
        lift: "0 1px 2px rgba(8, 30, 28, 0.06), 0 10px 24px -10px rgba(8, 30, 28, 0.2)",
        dock: "0 8px 40px -4px rgba(8, 30, 28, 0.18), 0 2px 8px -2px rgba(8, 30, 28, 0.08)",
        "ring-inner": "inset 0 1px 0 0 rgba(255, 255, 255, 0.08)",
      },
      keyframes: {
        "fade-up": {
          from: { opacity: "0", transform: "translateY(14px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        "scale-in": {
          from: { opacity: "0", transform: "scale(0.96)" },
          to: { opacity: "1", transform: "scale(1)" },
        },
        shimmer: {
          from: { backgroundPosition: "200% 0" },
          to: { backgroundPosition: "-200% 0" },
        },
        "pulse-soft": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.55" },
        },
        "pop-in": {
          "0%": { opacity: "0", transform: "scale(0.9) translateY(6px)" },
          "70%": { transform: "scale(1.02) translateY(0)" },
          "100%": { opacity: "1", transform: "scale(1) translateY(0)" },
        },
      },
      animation: {
        "fade-up": "fade-up 0.2s cubic-bezier(0.16, 1, 0.3, 1) both",
        "fade-in": "fade-in 0.2s ease-out both",
        "scale-in": "scale-in 0.2s cubic-bezier(0.16, 1, 0.3, 1) both",
        shimmer: "shimmer 1.8s linear infinite",
        "pulse-soft": "pulse-soft 2.2s ease-in-out infinite",
        "pop-in": "pop-in 0.2s cubic-bezier(0.2, 0.8, 0.3, 1) both",
      },
    },
  },
  plugins: [],
};
