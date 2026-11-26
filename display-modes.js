// Presentation only: market polling, watchlists and alerts remain in their owners.
export const DISPLAY_MODE_KEY = "zmetrics_display_mode_v1";
export const DISPLAY_REQUEST = "zmetrics:display";
const WINDOW_KEY = "zmetrics_floating_window_id";
const PANEL_WINDOWS_KEY = "zmetrics_panel_windows_v1";
const PANEL_OPEN_KEY = "zmetrics_panel_open_v1";
const PANEL_PATH = "window.html";
const modeOf = value => value === "side-panel" ? "side-panel" : "floating";

export function createDisplayModes(chrome) {
  let preferred = "floating", popupId = null, busy = false, handoff = null, panelWindows = {}, panelOpen = {}, lastNormalId = null, hydrated = false;
  const transient = chrome.storage.session || chrome.storage.local;
  const storage = (area, method, value) => new Promise((resolve, reject) => {
    area[method](value, result => {
      const error = chrome.runtime.lastError;
      error ? reject(new Error("Display preferences unavailable. Try again.")) : resolve(result);
    });
  });
  const ready = Promise.all([
    storage(chrome.storage.local, "get", { [DISPLAY_MODE_KEY]: "floating" }).then(v => { preferred = modeOf(v[DISPLAY_MODE_KEY]); }),
    storage(transient, "get", { [WINDOW_KEY]: null, [PANEL_WINDOWS_KEY]: {}, [PANEL_OPEN_KEY]: {} }).then(v => {
      popupId = v[WINDOW_KEY]; panelWindows = v[PANEL_WINDOWS_KEY] || {}; panelOpen = { ...(v[PANEL_OPEN_KEY] || {}), ...panelOpen };
    }),
    chrome.windows.getLastFocused({ windowTypes: ["normal"] }).then(window => { lastNormalId = window.id; }).catch(() => {})
  ]).then(() => { hydrated = true; });
  // Keep failures observable to operations without an unhandled startup rejection.
  void ready.catch(() => {});
  const savePanelState = () => storage(transient, "set", { [PANEL_WINDOWS_KEY]: { ...panelWindows }, [PANEL_OPEN_KEY]: { ...panelOpen } }).catch(() => {});
  chrome.sidePanel?.onOpened?.addListener(info => { panelOpen[info.windowId] = true; void savePanelState(); });
  chrome.sidePanel?.onClosed?.addListener(info => { panelOpen[info.windowId] = false; void savePanelState(); });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[DISPLAY_MODE_KEY]) preferred = modeOf(changes[DISPLAY_MODE_KEY].newValue);
  });
  const saveMode = async mode => {
    await ready;
    await storage(chrome.storage.local, "set", { [DISPLAY_MODE_KEY]: mode });
    preferred = mode;
  };
  const remember = async id => {
    popupId = id;
    // Session state is a hint. Discovery remains authoritative after a write failure.
    await storage(transient, "set", { [WINDOW_KEY]: id }).catch(() => {});
  };
  const isTracker = context => {
    const url = context?.documentUrl || "";
    try { return new URL(url).origin === new URL(chrome.runtime.getURL("window.html")).origin && new URL(url).pathname === "/window.html"; }
    catch { return false; }
  };
  async function findFloating() {
    // Chrome omits even own tab URLs from windows.getAll without the tabs
    // permission. getContexts identifies only our extension's documents instead.
    const contexts = (await chrome.runtime.getContexts({ contextTypes: ["TAB"] })).filter(isTracker);
    if (Number.isInteger(popupId)) {
      try {
        const window = await chrome.windows.get(popupId, { populate: true });
        if (window.type === "popup" && contexts.some(c => c.windowId === popupId)) return window;
      } catch { /* A closed window or a stale ID after browser restart. */ }
    }
    popupId = null;
    const windows = await chrome.windows.getAll({ windowTypes: ["popup"], populate: true });
    const found = windows.find(window => contexts.some(c => c.windowId === window.id));
    if (found) await remember(found.id);
    return found || null;
  }
  async function ensureFloating(hash = "") {
    let window = await findFloating();
    if (window) {
      await chrome.windows.update(window.id, { focused: true });
      if (hash && window.tabs?.[0]?.id !== undefined) await chrome.tabs.update(window.tabs[0].id, { url: chrome.runtime.getURL("window.html" + hash) });
    } else {
      window = await chrome.windows.create({ url: "window.html" + hash, type: "popup", width: hash ? 400 : 380, height: hash ? 620 : 460,
        focused: true, ...(hash ? {} : { left: 1200, top: 120 }) });
      if (!Number.isInteger(window?.id)) throw new Error("Floating window did not open. Try again.");
      await remember(window.id);
    }
    return window;
  }
  async function panels() {
    const contexts = await chrome.runtime.getContexts({ contextTypes: ["SIDE_PANEL"] });
    const live = new Set(contexts.map(c => c.documentId));
    panelWindows = Object.fromEntries(Object.entries(panelWindows).filter(([id]) => live.has(id)));
    return contexts.map(c => ({ ...c, windowId: c.windowId >= 0 ? c.windowId : panelWindows[c.documentId] }))
      .filter(c => Number.isInteger(c.windowId) && c.windowId >= 0);
  }
  async function closePanels(windowIds) {
    if (!windowIds.length) return;
    if (typeof chrome.sidePanel.close === "function") {
      await Promise.all([...new Set(windowIds)].map(windowId => chrome.sidePanel.close({ windowId })));
    } else {
      // Chrome 120–140 has no per-window close API. Disabling the global panel
      // closes it in every window; immediately restore availability for next use.
      await chrome.sidePanel.setOptions({ enabled: false });
      await chrome.sidePanel.setOptions({ enabled: true, path: PANEL_PATH });
    }
    if (!chrome.sidePanel.close) panelOpen = {};
    else for (const id of windowIds) panelOpen[id] = false;
    await savePanelState();
  }
  async function closeFloating() {
    const window = await findFloating();
    if (window) await chrome.windows.remove(window.id);
    popupId = null;
    await storage(transient, "remove", WINDOW_KEY).catch(() => {});
  }
  function run(operation) {
    if (busy) return Promise.resolve({ error: "Display is already changing. Please wait." });
    busy = true;
    // Invoke immediately: do not queue the user activation behind another task.
    let promise;
    try { promise = operation(); } catch (error) { promise = Promise.reject(error); }
    return Promise.resolve(promise).catch(error => {
      handoff = null;
      return { error: error.message || "Could not change display. Try again." };
    })
      .finally(() => { busy = false; });
  }
  async function context(sender, mode, ownWindowId, ownDocumentId = sender.documentId, visible = true) {
    await ready;
    const window = await chrome.windows.getLastFocused({ windowTypes: ["normal"] }).catch(() => null);
    if (window) lastNormalId = window.id;
    if (mode === "side-panel" && ownDocumentId && Number.isInteger(ownWindowId) && ownWindowId >= 0) {
      panelWindows[ownDocumentId] = ownWindowId;
      panelOpen[ownWindowId] = visible;
      await savePanelState();
    }
    const targetWindowId = mode === "side-panel" ? ownWindowId : window?.id;
    const state = handoff && handoff.mode === mode && (mode === "floating" || handoff.windowId === ownWindowId) ? handoff.state : null;
    if (state) handoff = null;
    return { windowId: targetWindowId, state };
  }
  function switchMode(message, sender) {
    return run(async () => {
      const state = message.state && typeof message.state === "object" ? message.state : {};
      if (message.mode === "side-panel") {
        if (!Number.isInteger(message.windowId) || !chrome.sidePanel?.open) throw new Error("Open a regular Chrome window, then try docking again.");
        handoff = { mode: "side-panel", windowId: message.windowId, state };
        // The first API call in this message's user-gesture stack MUST be open.
        // Target discovery and UI state capture happen before the click.
        await chrome.sidePanel.open({ windowId: message.windowId });
        try { await saveMode("side-panel"); }
        catch (error) { await closePanels([message.windowId]).catch(() => {}); throw error; }
        panelOpen[message.windowId] = true;
        await savePanelState();
        const others = (await panels()).filter(item => item.windowId !== message.windowId);
        // Legacy close is global, so leave other deliberately opened panels alone.
        if (chrome.sidePanel.close) await closePanels(others.map(item => item.windowId));
        await closeFloating();
      } else if (message.mode === "floating") {
        handoff = { mode: "floating", state };
        const existing = await findFloating();
        const destination = await ensureFloating(state.section === "alerts" ? "#alerts" : "");
        try { await saveMode("floating"); }
        catch (error) {
          if (!existing) await chrome.windows.remove(destination.id).catch(() => {});
          throw error;
        }
        const ids = (await panels()).map(item => item.windowId);
        if (Number.isInteger(message.windowId) && message.windowId >= 0) ids.push(message.windowId);
        await closePanels(ids);
      } else throw new Error("Unknown display mode.");
      return { ok: true };
    });
  }
  function command(tab) {
    // Chrome restores an extension interaction inside an API callback. A new
    // read started by this command keeps that interaction; awaiting startup's
    // existing Promise does not. Open directly in the callback on cold starts.
    return run(() => {
      if (hydrated) return executeCommand(tab, preferred);
      return new Promise((resolve, reject) => {
        chrome.storage.local.get({ [DISPLAY_MODE_KEY]: "floating" }, values => {
          if (chrome.runtime.lastError) { reject(new Error("Display preferences unavailable. Try again.")); return; }
          resolve(executeCommand(tab, modeOf(values[DISPLAY_MODE_KEY])));
        });
      });
    });
  }
  async function executeCommand(tab, mode) {
    const windowId = tab?.windowId === popupId ? lastNormalId : tab?.windowId ?? lastNormalId;
    // Open in the event stack, before even an already-resolved Promise await.
    // Compare document identities afterward for toggle behavior; a manually
    // closed panel creates a new identity and must reopen, not immediately close.
    const previousDocuments = new Set(Object.entries(panelWindows).filter(([, id]) => id === windowId).map(([id]) => id));
    const wasOpen = panelOpen[windowId] === true;
    let opening;
    if (mode === "side-panel" && chrome.sidePanel?.open && Number.isInteger(windowId)) {
      try { opening = chrome.sidePanel.open({ windowId }); }
      catch (error) { opening = Promise.reject(error); }
      // Startup can still be pending; observe an early API rejection now.
      void opening.catch(() => {});
    }
    await ready;
    if (mode === "side-panel") {
      if (!opening) {
        handoff = { mode: "floating", state: { notice: "The side panel is unavailable in this window. Your floating window is available; try docking from a regular Chrome window." } };
        await ensureFloating();
        return { ok: true, fallback: true };
      }
      try { await opening; }
      catch {
        handoff = { mode: "floating", state: { notice: "Chrome could not open the side panel. Your floating window is available; try docking again." } };
        await ensureFloating();
        return { ok: true, fallback: true };
      }
      const contexts = await chrome.runtime.getContexts({ contextTypes: ["SIDE_PANEL"] });
      if (wasOpen && contexts.some(c => previousDocuments.has(c.documentId))) await closePanels([windowId]);
      else {
        panelOpen[windowId] = true; await savePanelState();
        await closeFloating();
      }
    } else {
      const existing = await findFloating();
      if (existing) await closeFloating();
      else await ensureFloating();
    }
    return { ok: true };
  }
  // Register synchronously during worker evaluation, including on cold starts.
  chrome.windows.onRemoved.addListener(id => { if (popupId === id) popupId = null; });
  return { ready, command, context, switchMode, openAlerts: () => run(async () => {
    await ensureFloating("#alerts");
    await closePanels((await panels()).map(item => item.windowId));
    return { ok: true };
  }) };
}
