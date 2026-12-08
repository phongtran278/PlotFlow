import { defineConfig, mergeConfig } from "vite";
import appConfig from "./vite.config.js";

export default defineConfig(mergeConfig(appConfig, {
  publicDir: false,
  build: {
    outDir: "dist-project-preview",
    rollupOptions: { input: "project-preview.html" },
  },
}));
