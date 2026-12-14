import { copyFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { build } from "vite";

const path = relative => fileURLToPath(new URL(relative, import.meta.url));
await build({
  configFile: false,
  root: path("../site"),
  publicDir: false,
  base: "/site/",
  plugins: [react()],
  build: { outDir: path("../dist/site"), emptyOutDir: true },
});
await copyFile(path("../public/favicon.svg"), path("../dist/site/plotflow.svg"));
