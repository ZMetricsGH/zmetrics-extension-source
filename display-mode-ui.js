import { DISPLAY_REQUEST } from "./display-modes.js";

// Give this shared document an identity, then ask Chrome which surface owns it.
// The manifest deliberately uses a plain file path: Chrome 120 validates it as
// a filesystem path and rejects a default_path containing a query string.
const documentURL = new URL(location.href);
documentURL.searchParams.set("instance", crypto.randomUUID());
history.replaceState(null, "", documentURL);
const ownContext = (await chrome.runtime.getContexts({ documentUrls: [location.href] }))[0];
const panel = ownContext?.contextType === "SIDE_PANEL";
const mode = panel ? "side-panel" : "floating";
if (panel) {
  documentURL.searchParams.set("display", "side-panel");
  history.replaceState(null, "", documentURL);
}
document.documentElement.dataset.zmetricsSurface = panel ? "side_panel" : "floating_window";
document.title = panel ? "ZMetrics - Side Panel" : "ZMetrics - Window";
const button = document.getElementById("display-mode-btn");
const status = document.getElementById("display-mode-status");
button.title = button.ariaLabel = panel ? "Open floating window" : "Dock to side panel";
button.querySelector("[data-dock-icon]").classList.toggle("hidden", panel);
button.querySelector("[data-float-icon]").classList.toggle("hidden", !panel);
let windowId, busy = false, contextRevision = 0;
const request = fields => new Promise((resolve, reject) => {
  chrome.runtime.sendMessage({ type: DISPLAY_REQUEST, ...fields }, response => {
    const error = chrome.runtime.lastError;
    error || response?.error || !response ? reject(new Error(response?.error || "Could not change display. Your current view is still available. Try again.")) : resolve(response);
  });
});
function capture() {
  const settings = !document.getElementById("settings-panel").classList.contains("hidden");
  return { section: settings ? (!document.getElementById("alerts-panel").classList.contains("hidden") ? "alerts" : "options") : "watchlist",
    radar: document.getElementById("radar-toggle").getAttribute("aria-expanded") === "true", scroll: scrollY };
}
function restore(state) {
  if (!state) return;
  if (typeof state.notice === "string") status.textContent = state.notice;
  if (state.section === "alerts") document.getElementById("alerts-btn").click();
  else if (state.section === "options") document.getElementById("settings-btn").click();
  const radar = document.getElementById("radar-toggle");
  if (state.radar && radar.getAttribute("aria-expanded") !== "true") radar.click();
  requestAnimationFrame(() => scrollTo(0, Number(state.scroll) || 0));
}
async function prepare() {
  const revision = ++contextRevision;
  try {
    const ownWindow = await chrome.windows.getCurrent();
    const context = await request({ action: "context", mode, ownWindowId: ownWindow.id, ownDocumentId: ownContext?.documentId,
      visible: document.visibilityState === "visible" });
    if (revision === contextRevision) windowId = context.windowId;
    if (context.state) restore(context.state);
  } catch { /* A click can retry worker startup. Keep the existing view usable. */ }
}
void prepare();
chrome.windows.onFocusChanged.addListener(() => { if (!busy) void prepare(); });
document.addEventListener("visibilitychange", () => { if (panel) void prepare(); });
button.addEventListener("click", async () => {
  if (busy) return;
  busy = true; button.disabled = true; button.setAttribute("aria-busy", "true"); status.textContent = "";
  try {
    // No await before sendMessage: Chrome propagates this real click's gesture.
    await request({ action: "switch", mode: panel ? "floating" : "side-panel", windowId, state: capture() });
  } catch (error) { status.textContent = error.message; }
  finally { busy = false; button.disabled = false; button.removeAttribute("aria-busy"); }
});
