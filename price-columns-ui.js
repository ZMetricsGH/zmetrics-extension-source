import { METRICS, DEFAULT_COLUMNS, normalizeColumns, moveColumn } from "./price-columns.js";

export function createColumnsUI({ document, onChange }) {
  const root = document.getElementById("columns-list");
  if (!root) return { update() {} };
  const panel = document.getElementById("columns-popover");
  const trigger = document.getElementById("columns-button");
  const reset = document.getElementById("columns-reset");
  const error = document.getElementById("columns-error");
  let config = normalizeColumns(), busy = false, dragged = null;
  const rows = new Map();
  const node = (tag, className, text) => {
    const element = document.createElement(tag);
    element.className = className;
    if (text) element.textContent = text;
    return element;
  };
  async function save(next) {
    if (busy) return;
    const focused = document.activeElement;
    const focusFallback = focused?.closest?.(".column-option")?.querySelector("input");
    const previous = config;
    config = next; busy = true; error.textContent = ""; render();
    try { await onChange(next); }
    catch { config = previous; error.textContent = "Could not save columns. Try again."; }
    finally {
      busy = false; render();
      const restore = focused?.disabled ? focusFallback : focused;
      restore?.focus?.({ preventScroll: true });
    }
  }
  for (const metric of METRICS) {
    const row = node("div", "column-option"); row.dataset.column = metric.id;
    const handle = node("span", "column-drag", "⠿");
    handle.draggable = true; handle.setAttribute("aria-hidden", "true");
    handle.title = `Drag ${metric.label} to reorder`;
    handle.addEventListener("dragstart", event => {
      if (busy) { event.preventDefault(); return; }
      dragged = metric.id; event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", metric.id);
    });
    handle.addEventListener("dragend", () => { dragged = null; });
    row.addEventListener("dragover", event => {
      if (dragged && !busy) { event.preventDefault(); event.dataTransfer.dropEffect = "move"; }
    });
    row.addEventListener("drop", event => {
      event.preventDefault();
      if (dragged && !busy) void save(moveColumn(config, dragged, metric.id));
      dragged = null;
    });
    const label = node("label", "column-label");
    const checkbox = node("input", ""); checkbox.type = "checkbox";
    checkbox.addEventListener("change", () => {
      const visible = config.visible.filter(id => id !== metric.id);
      if (checkbox.checked) visible.push(metric.id);
      void save({ ...config, visible });
    });
    label.appendChild(checkbox); label.appendChild(node("span", "", metric.label));
    const up = node("button", "column-move", "↑"), down = node("button", "column-move", "↓");
    for (const [button, offset, direction] of [[up, -1, "left"], [down, 1, "right"]]) {
      button.type = "button";
      button.setAttribute("aria-label", `Move ${metric.label} ${direction}`);
      button.title = `Move ${direction}`;
      button.addEventListener("click", () => {
        const target = config.order[config.order.indexOf(metric.id) + offset];
        if (target) void save(moveColumn(config, metric.id, target));
      });
    }
    for (const child of [handle, label, up, down]) row.appendChild(child);
    rows.set(metric.id, { row, checkbox, up, down });
  }
  function render() {
    const focused = document.activeElement;
    config.order.forEach((id, index) => {
      const { row, checkbox, up, down } = rows.get(id);
      checkbox.checked = config.visible.includes(id); checkbox.disabled = busy;
      up.disabled = busy || index === 0;
      down.disabled = busy || index === config.order.length - 1;
      root.appendChild(row);
    });
    reset.disabled = busy;
    if (focused && !focused.disabled) focused.focus?.({ preventScroll: true });
  }
  function position() {
    const anchor = trigger.getBoundingClientRect(), box = panel.getBoundingClientRect();
    const { clientWidth: width, clientHeight: height } = document.documentElement;
    panel.style.left = `${Math.max(8, Math.min(anchor.right - box.width, width - box.width - 8))}px`;
    panel.style.top = `${Math.max(8, Math.min(anchor.bottom + 6, height - box.height - 8))}px`;
  }
  panel.addEventListener("toggle", event => {
    const open = event.newState === "open";
    trigger.setAttribute("aria-expanded", String(open));
    if (open) { position(); rows.get(config.order[0]).checkbox.focus?.({ preventScroll: true }); }
  });
  document.defaultView?.addEventListener("resize", () => { if (panel.matches?.(":popover-open")) position(); });
  reset.addEventListener("click", () => { void save(normalizeColumns(DEFAULT_COLUMNS)); });
  render();
  return { update(value) { config = normalizeColumns(value); render(); } };
}
