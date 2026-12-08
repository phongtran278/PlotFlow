import { readFileSync } from "node:fs";
import { defineConfig, mergeConfig } from "vite";
import appConfig from "./vite.config.js";

const previewFonts = ["Regular", "Medium", "SemiBold", "Bold"].map(weight => `assets/font/SVN-Gilroy-${weight}.otf`);

export default defineConfig(mergeConfig(appConfig, {
  publicDir: false,
  plugins: [{
    name: "plotflow-preview-fonts",
    apply: "build",
    generateBundle() {
      for (const fileName of previewFonts) {
        this.emitFile({ type: "asset", fileName, source: readFileSync(new URL(`./public/${fileName}`, import.meta.url)) });
      }
    },
  }],
  build: {
    outDir: "dist-project-preview",
    rollupOptions: { input: "project-preview.html" },
  },
}));
