import { ALERTS_KEY, ALERTS_REQUEST, alertPrice, parseAlertTarget } from "./price-alerts.js";

export function createPriceAlertsUI({ document, chrome, openOptions, closeOptions }) {
  const root = document.getElementById("alerts-panel");
  if (!root) return null;
  const byId = id => document.getElementById(id);
  const list = byId("alerts-list"), form = byId("alert-form"), message = byId("alerts-message");
  const asset = byId("alert-asset"), target = byId("alert-target"), currency = byId("alert-currency"), direction = byId("alert-direction");
  const submit = byId("alert-save"), cancel = byId("alert-cancel");
  let data, editing = null, busy = false, revision = 0;
  const send = fields => new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ type: ALERTS_REQUEST, ...fields }, response => {
      const error = chrome.runtime.lastError;
      if (error || !response?.data) reject(new Error(error?.message || response?.error || "Alerts unavailable. Try again."));
      else resolve(response.data);
    });
  });
  function reset() {
    editing = null; target.value = ""; submit.textContent = "Create alert";
    cancel.classList.add("hidden");
  }
  function element(tag, text, className) {
    const node = document.createElement(tag); node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function render() {
    const selected = asset.value;
    asset.replaceChildren(...data.assets.map(item => {
      const option = element("option", `${item.symbol.toUpperCase()} · ${item.id}`); option.value = item.id; return option;
    }));
    if (data.assets.some(item => item.id === selected)) asset.value = selected;
    byId("alerts-count").textContent = `${data.alerts.filter(item => item.status === "active").length}/10 active`;
    const notice = byId("alerts-notice");
    notice.textContent = data.permission === "granted" ? "" : "Chrome notifications are disabled or unavailable. Enable them in Chrome and your system settings to receive alerts.";
    notice.classList.toggle("hidden", data.permission === "granted");
    byId("alerts-check-state").textContent = data.issue || (data.lastCheck ? `Last market check: ${new Date(data.lastCheck).toLocaleTimeString()}` : "Waiting for the first market check.");
    const rows = data.alerts.map(item => {
      const row = element("article", "", "alert-row"); row.dataset.alertId = item.id;
      const header = element("div", "", "alert-row-heading");
      header.append(element("strong", item.asset.symbol.toUpperCase()), element("span", item.status[0].toUpperCase() + item.status.slice(1), `alert-status alert-${item.status}`));
      row.append(header, element("p", `${item.direction === "gte" ? "At or above" : "At or below"} ${alertPrice(item.target, item.currency)}`, "alert-target-summary"));
      let detail = item.pauseReason || (item.status === "active" ? (item.baseline ? `Last observed: ${alertPrice(item.baseline.price, item.currency)}` : "Waiting for a fresh baseline. No immediate notification.") : "Reactivate manually to watch for another crossing.");
      if (item.delivery?.status === "blocked") detail = "Crossing observed. Notification unavailable or expired.";
      if (["attempted", "failed"].includes(item.delivery?.status)) detail = "Crossing observed. Notification delivery could not be confirmed.";
      row.append(element("p", detail, "alert-row-detail"));
      const actions = element("div", "", "alert-row-actions");
      for (const [action, label] of [["edit", "Edit"], [item.status === "active" ? "pause" : "activate", item.status === "active" ? "Pause" : "Reactivate"], ["delete", "Delete"]]) {
        const button = element("button", label); button.type = "button"; button.disabled = busy;
        button.setAttribute("aria-label", `${label} ${item.asset.symbol.toUpperCase()} alert`);
        button.addEventListener("click", () => {
          if (action === "edit") {
            if (!data.assets.some(asset => asset.id === item.asset.id)) { message.textContent = "Add this asset to the watchlist before editing."; return; }
            editing = item.id;
            asset.value = item.asset.id; target.value = item.target; currency.value = item.currency; direction.value = item.direction;
            submit.textContent = "Save alert"; cancel.classList.remove("hidden"); target.focus();
          } else void mutate({ action, id: item.id });
        });
        actions.append(button);
      }
      row.append(actions); return row;
    });
    list.replaceChildren(...(rows.length ? rows : [element("p", "No price alerts yet.", "alert-empty")]));
    submit.disabled = busy || !data.assets.length;
    byId("alerts-retry").classList.add("hidden");
  }
  async function refresh() {
    const token = ++revision;
    try { const next = await send({ action: "list" }); if (token === revision) { data = next; render(); } }
    catch (error) { if (token === revision) { message.textContent = error.message; byId("alerts-retry").classList.remove("hidden"); } }
  }
  async function mutate(fields) {
    if (busy) return;
    busy = true; submit.disabled = true; message.textContent = "";
    ++revision;
    try {
      data = await send(fields);
      if (fields.action === "create" || fields.action === "edit" || fields.id === editing) reset();
      message.textContent = fields.action === "delete" ? "Alert deleted." : "Alert saved.";
    } catch (error) { message.textContent = error.message; }
    finally { busy = false; if (data) render(); else submit.disabled = false; }
  }
  function selectTab(alerts) {
    byId("settings-general").classList.toggle("hidden", alerts);
    root.classList.toggle("hidden", !alerts);
    byId("options-watchlist-tab").setAttribute("aria-pressed", String(!alerts));
    byId("options-alerts-tab").setAttribute("aria-pressed", String(alerts));
    if (alerts) void refresh();
  }
  byId("options-watchlist-tab").addEventListener("click", () => selectTab(false));
  byId("options-alerts-tab").addEventListener("click", () => selectTab(true));
  byId("alerts-btn").addEventListener("click", () => {
    const alertsOpen = !byId("settings-panel").classList.contains("hidden") && !root.classList.contains("hidden");
    if (alertsOpen) {
      closeOptions();
      return;
    }
    openOptions();
    selectTab(true);
  });
  byId("alerts-retry").addEventListener("click", () => void refresh());
  cancel.addEventListener("click", reset);
  form.addEventListener("submit", event => {
    event.preventDefault();
    try { parseAlertTarget(target.value); }
    catch (error) { message.textContent = error.message; target.focus(); return; }
    void mutate({ action: editing ? "edit" : "create", id: editing, assetId: asset.value,
      target: target.value, currency: currency.value, direction: direction.value });
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (!root.classList.contains("hidden") && !busy &&
        ((area === "local" && changes[ALERTS_KEY]) || area === "sync")) void refresh();
  });
  if (globalThis.location?.hash === "#alerts") { openOptions(); selectTab(true); }
  return { refresh, selectTab };
}
