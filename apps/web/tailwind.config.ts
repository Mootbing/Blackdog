import type { Config } from "tailwindcss";
import baseConfig from "@blackdog/ui/tailwind.config";

const config: Config = {
  ...baseConfig,
  darkMode: "media",
  content: [
    "./src/**/*.{ts,tsx}",
    "../../packages/ui/src/**/*.{ts,tsx}",
  ],
};

export default config;
