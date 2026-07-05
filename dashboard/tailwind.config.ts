import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "../shared/**/*.ts"
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        void: "#050710",
        primary: "#080b14",
        secondary: "#0d1120",
        agent: "#8b5cf6",
        live: "#f59e0b",
        mock: "#06b6d4",
      },
    },
  },
  plugins: [],
};
export default config;
