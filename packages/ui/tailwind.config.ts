import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/**/*.{ts,tsx}",
    "../../apps/web/src/**/*.{ts,tsx}",
    "../../apps/web/app/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          50: "#f7f7f7",
          100: "#ebebeb",
          200: "#d9d9d9",
          300: "#b0b0b0",
          400: "#888888",
          500: "#6a6a6a",
          600: "#484848",
          700: "#333333",
          800: "#222222",
          900: "#171717",
          950: "#0a0a0a",
          DEFAULT: "#222222",
        },
        secondary: {
          50: "#fffbeb",
          100: "#fef3c7",
          200: "#fde68a",
          300: "#fcd34d",
          400: "#fbbf24",
          500: "#f59e0b",
          600: "#d97706",
          700: "#b45309",
          800: "#92400e",
          900: "#78350f",
          950: "#451a03",
          DEFAULT: "#f59e0b",
        },
        background: {
          DEFAULT: "#ffffff",
          secondary: "#f7f7f7",
          tertiary: "#ebebeb",
          inverse: "#222222",
        },
        surface: {
          DEFAULT: "#ffffff",
          raised: "#f7f7f7",
          overlay: "#ebebeb",
        },
        border: {
          DEFAULT: "#dddddd",
          strong: "#b0b0b0",
          subtle: "#ebebeb",
        },
        destructive: {
          DEFAULT: "#c13515",
          foreground: "#ffffff",
        },
        success: {
          DEFAULT: "#008a05",
          foreground: "#ffffff",
        },
        warning: {
          DEFAULT: "#e07912",
          foreground: "#ffffff",
        },
      },
      fontFamily: {
        sans: [
          "Inter",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
        heading: [
          "Inter",
          "ui-sans-serif",
          "system-ui",
          "sans-serif",
        ],
        mono: [
          "JetBrains Mono",
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Monaco",
          "Consolas",
          "monospace",
        ],
      },
      borderRadius: {
        xl: "12px",
        lg: "8px",
        md: "6px",
        sm: "4px",
      },
      keyframes: {
        "slide-in-from-right": {
          from: { transform: "translateX(100%)" },
          to: { transform: "translateX(0)" },
        },
        "slide-out-to-right": {
          from: { transform: "translateX(0)" },
          to: { transform: "translateX(100%)" },
        },
        "slide-in-from-left": {
          from: { transform: "translateX(-100%)" },
          to: { transform: "translateX(0)" },
        },
        "slide-out-to-left": {
          from: { transform: "translateX(0)" },
          to: { transform: "translateX(-100%)" },
        },
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        "fade-out": {
          from: { opacity: "1" },
          to: { opacity: "0" },
        },
        "scale-in": {
          from: { opacity: "0", transform: "scale(0.95)" },
          to: { opacity: "1", transform: "scale(1)" },
        },
        spin: {
          from: { transform: "rotate(0deg)" },
          to: { transform: "rotate(360deg)" },
        },
      },
      animation: {
        "slide-in-from-right":
          "slide-in-from-right 0.3s cubic-bezier(0.16, 1, 0.3, 1)",
        "slide-out-to-right":
          "slide-out-to-right 0.2s cubic-bezier(0.16, 1, 0.3, 1)",
        "slide-in-from-left":
          "slide-in-from-left 0.3s cubic-bezier(0.16, 1, 0.3, 1)",
        "slide-out-to-left":
          "slide-out-to-left 0.2s cubic-bezier(0.16, 1, 0.3, 1)",
        "fade-in": "fade-in 0.2s ease-out",
        "fade-out": "fade-out 0.15s ease-in",
        "scale-in": "scale-in 0.2s ease-out",
        spin: "spin 1s linear infinite",
      },
    },
  },
  plugins: [],
};

export default config;
