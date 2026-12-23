import { renderShot } from "../lib/production-3d/render.js";
const status = document.getElementById("status");
try {
  const response = await fetch("/__palace-smoke-space");
  if (!response.ok) throw Error("Missing compiled space");
  const space = await response.json();
  const result = renderShot(document.getElementById("preview"), space, [], space.analysisCamera);
  const saved = await fetch("/__palace-smoke-preview", { method: "POST", body: result.png });
  if (!saved.ok) throw Error("Preview save failed");
  status.textContent = "PASS: current palace preview rendered and saved.";
} catch (error) {
  status.textContent = "FAIL: " + error.message;
}
