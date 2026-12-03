import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class", '[data-theme="dark"]'],
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          white: "#FFFFFF",
          black: "#111111",
          mist: "#F5F6F8",
          blue: {
            DEFAULT: "#315CF5",
            hover: "#244CE0",
            active: "#1B3EC2",
            soft: "#EEF2FF",
            lifted: "#4B74FF",
          },
          gold: {
            DEFAULT: "#C9A45C",
            hover: "#B58E44",
            active: "#9E7935",
            soft: "#FAF6EE",
            lifted: "#D4B26E",
          },
          muted: "#6B7280",
        },
        surface: {
          primary: "#FFFFFF",
          secondary: "#F5F6F8",
          tertiary: "#ECEEF2",
          dark: "#0B0D12",
          darkElevated: "#161A23",
        },
        border: {
          subtle: "#ECEEF2",
          DEFAULT: "#E2E5EB",
          strong: "#CBD0D9",
        },
      },
      fontFamily: {
        heading: ["var(--font-manrope)", "Manrope", "sans-serif"],
        sans: ["var(--font-inter)", "Inter", "sans-serif"],
        mono: ["var(--font-mono)", "JetBrains Mono", "monospace"],
      },
      borderRadius: {
        xs: "4px",
        sm: "8px",
        md: "12px",
        lg: "16px",
        xl: "24px",
      },
      boxShadow: {
        xs: "0 1px 2px rgba(17, 17, 17, 0.04)",
        sm: "0 2px 8px rgba(17, 17, 17, 0.05), 0 1px 2px rgba(17, 17, 17, 0.03)",
        md: "0 8px 24px rgba(17, 17, 17, 0.07), 0 2px 6px rgba(17, 17, 17, 0.04)",
        lg: "0 20px 48px rgba(17, 17, 17, 0.10), 0 4px 12px rgba(17, 17, 17, 0.05)",
      },
      maxWidth: {
        platform: "1280px",
      },
    },
  },
  plugins: [],
};

export default config;
