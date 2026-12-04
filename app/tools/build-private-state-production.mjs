import { spawnSync } from "node:child_process";
import { copyFileSync } from "node:fs";
import { loadEnv } from "vite";

const origin = "https://plotflow.phongtran.tech";
const project = "vinhomes-saigon-park";
const configured = loadEnv("production", process.cwd(), "VITE_");
if (configured.VITE_PROJECT_STATE_URL || configured.VITE_PLOTFLOW_PRIVATE_STAGING === "1"
  || (configured.VITE_STATE_API_BASE_URL && configured.VITE_STATE_API_BASE_URL !== origin)
  || (configured.VITE_CLOUD_PROJECT_ID && configured.VITE_CLOUD_PROJECT_ID !== project)) {
  throw new Error("Production needs the same-origin State API and the configured PlotFlow project.");
}

const result = spawnSync("npm", ["run", "build"], {
  stdio: "inherit",
  env: {
    ...process.env,
    VITE_PROJECT_STATE_URL: "",
    VITE_STATE_API_BASE_URL: origin,
    VITE_CLOUD_PROJECT_ID: project,
    VITE_PLOTFLOW_PRIVATE_PRODUCTION: "1",
  },
});
if (result.error || result.status !== 0) throw new Error("Production build failed");
for (const file of ["login.html", "login.vi.html"]) copyFileSync(`homepage/${file}`, `dist/${file}`);
