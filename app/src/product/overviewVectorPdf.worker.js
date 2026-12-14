import { exportOverviewVectorPdf } from "./overviewVectorPdf.js";

self.onmessage = async ({ data: snapshot }) => {
  try {
    self.postMessage({ blob: await exportOverviewVectorPdf(snapshot) });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
