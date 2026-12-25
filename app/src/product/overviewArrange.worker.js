import { createOverviewArrangeSolver } from "./overviewArrangeSolver.js";

self.onmessage = ({ data: { geometry, mode } }) => {
  try {
    self.postMessage(createOverviewArrangeSolver(geometry).resolve(mode));
  } catch {
    self.postMessage({ error: true });
  }
};
