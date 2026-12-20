/** @type {import('tailwindcss').Config} */
export default {
  // Tailwind only generates classes found in these files.
  // If you add a new source folder (e.g. hooks/ or src/), add it here too.
  content: [
    "./index.html",
    "./components/**/*.{js,ts,jsx,tsx}",
    "./*.{js,ts,jsx,tsx}",
    "./prototipi/**/*.{html,ts,tsx}",
    "./tavolo/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Figtree", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ['"Bodoni Moda"', "ui-serif", "Georgia", "serif"],
      },
      colors: {
        felt: "#1E5B3A",
        "felt-deep": "#113522",
        porcelain: "#F8F8F5",
        gold: "#C9A445",
        ink: "#1A2620",
        win: "#9FE0B0",
        loss: "#FFB4A8",
      },
      keyframes: {
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
      },
    },
  },
  plugins: [],
}
