import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: { extend: { colors: { brand: { DEFAULT: "#f59e0b", dark: "#d97706" }, navy: "#0f172a" } } },
  plugins: [],
};
export default config;
