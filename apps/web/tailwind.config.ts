import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        sand: "#f4efe7",
        ink: "#132238",
        ember: "#c65d3a",
        olive: "#6e7b4a",
        mist: "#dae4ea",
      },
      boxShadow: {
        glow: "0 25px 70px rgba(19, 34, 56, 0.16)",
      },
      fontFamily: {
        display: ["Georgia", "Times New Roman", "serif"],
        body: ["Aptos", "Segoe UI", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
