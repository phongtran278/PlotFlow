import { copyFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { build } from "vite";

const path = relative => fileURLToPath(new URL(relative, import.meta.url));
const productionOrigin = "https://plotflow.phongtran.tech";
const stagingOrigin = "https://plotflow-ui-staging.phongtran7076.workers.dev";
const publicOrigin = process.env.PLOTFLOW_PUBLIC_SITE_ORIGIN || productionOrigin;
if (![productionOrigin, stagingOrigin].includes(publicOrigin)) {
  throw new Error("Unexpected public site metadata origin");
}

await build({
  configFile: false,
  root: path("../site"),
  publicDir: false,
  base: "/site/",
  plugins: [
    react(),
    {
      name: "plotflow-public-social-metadata",
      transformIndexHtml: {
        order: "pre",
        handler: html => html.replaceAll("__PLOTFLOW_PUBLIC_ORIGIN__", publicOrigin),
      },
    },
  ],
  build: { outDir: path("../dist/site"), emptyOutDir: true },
});
await copyFile(path("../public/favicon.svg"), path("../dist/site/plotflow.svg"));
await copyFile(path("../site/plotflow-og.jpg"), path("../dist/site/plotflow-og.jpg"));
