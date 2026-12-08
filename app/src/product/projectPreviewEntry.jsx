import { createRoot } from "react-dom/client";
import { getProjectById } from "./projectCatalog.js";
import { ProjectProvider } from "../project/ProjectContext.jsx";
import { canOpenInventoryPreview } from "../project/ProjectWorkspacePolicy.js";
import ProjectInventoryPreview from "./ProjectInventoryPreview.jsx";
import "../styles/plotflow-tokens.css";
import "./ProjectInventoryPreview.css";

const project = getProjectById(new URLSearchParams(location.search).get("project"));
const root = createRoot(document.getElementById("root"));

root.render(canOpenInventoryPreview(project) ? (
  <ProjectProvider project={project}>
    <ProjectInventoryPreview />
  </ProjectProvider>
) : (
  <main className="pf-inventory-preview">
    <h1>Preview giỏ hàng dự án</h1>
    <p>Dự án này chưa có preview giỏ hàng.</p>
    <a href="?project=vinhomes-green-paradise">Mở preview Vinhomes Green Paradise</a>
  </main>
));
