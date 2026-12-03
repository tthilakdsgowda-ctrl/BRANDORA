import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/context/**/*.{js,ts,jsx,tsx,mdx}",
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
          },
          gold: {
            DEFAULT: "#C9A45C",
            hover: "#B58E44",
            soft: "#FAF6EE",
          },
          muted: "#6B7280",
        },
      },
      fontFamily: {
        heading: ["var(--font-manrope)", "Manrope", "sans-serif"],
        sans: ["var(--font-inter)", "Inter", "sans-serif"],
      },
      boxShadow: {
        soft: "0 2px 8px rgba(17, 17, 17, 0.05), 0 1px 2px rgba(17, 17, 17, 0.03)",
        card: "0 8px 24px rgba(17, 17, 17, 0.07), 0 2px 6px rgba(17, 17, 17, 0.04)",
      },
    },
  },
  plugins: [],
};

export default config;
