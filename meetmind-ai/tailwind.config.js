/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{ts,tsx}",
    "./contents/**/*.{ts,tsx}",
    "./background/**/*.{ts,tsx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "-apple-system", "BlinkMacSystemFont", "sans-serif"],
      },
      colors: {
        brand: {
          primary: "#6366f1",
          secondary: "#8b5cf6",
          accent: "#14b8a6",
        },
        surface: {
          900: "#0d0f1a",
          800: "#13162a",
          700: "#1a1f3a",
          600: "#232847",
          500: "#2d3460",
        },
      },
      animation: {
        "slide-up": "slide-up 0.25s ease-out",
        "fade-in": "fade-in 0.2s ease-out",
        "pulse-glow": "pulse-glow 2s ease-in-out infinite",
        "spin-slow": "spin-slow 2s linear infinite",
        recording: "recording-blink 1.5s ease-in-out infinite",
      },
      keyframes: {
        "slide-up": {
          from: { opacity: 0, transform: "translateY(8px)" },
          to: { opacity: 1, transform: "translateY(0)" },
        },
        "fade-in": {
          from: { opacity: 0 },
          to: { opacity: 1 },
        },
        "pulse-glow": {
          "0%, 100%": { boxShadow: "0 0 8px rgba(99,102,241,0.4)" },
          "50%": { boxShadow: "0 0 16px rgba(99,102,241,0.8), 0 0 24px rgba(99,102,241,0.4)" },
        },
        "spin-slow": {
          to: { transform: "rotate(360deg)" },
        },
        "recording-blink": {
          "0%, 100%": { opacity: 1 },
          "50%": { opacity: 0.3 },
        },
      },
      borderRadius: {
        "2xl": "16px",
        "3xl": "24px",
      },
    },
  },
  plugins: [],
};
