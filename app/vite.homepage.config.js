import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  root: fileURLToPath(new URL("./homepage", import.meta.url)),
  envDir: fileURLToPath(new URL(".", import.meta.url)),
  publicDir: false,
  plugins: [react()],
  build: {
    outDir: fileURLToPath(new URL("./homepage/dist", import.meta.url)),
    rolldownOptions: {
      input: {
        homepage: fileURLToPath(new URL("./homepage/index.html", import.meta.url)),
        login: fileURLToPath(new URL("./homepage/login.html", import.meta.url)),
      },
    },
  },
});
