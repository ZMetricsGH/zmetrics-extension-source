import { METRICS, DEFAULT_COLUMNS, normalizeColumns } from "./price-columns.js";

export function createColumnsUI({ document, onChange }) {
  const root = document.getElementById("columns-list");
  if (!root) return { update() {} };
  const panel = document.getElementById("columns-popover");
  const trigger = document.getElementById("columns-button");
  const reset = document.getElementById("columns-reset");
  const error = document.getElementById("columns-error");
  const view = document.defaultView;
  let config = normalizeColumns(), busy = false, drag = null;
  const rows = new Map();
  const node = (tag, className, text) => {
    const element = document.createElement(tag);
    element.className = className;
    if (text) element.textContent = text;
    return element;
  };
  async function save(next) {
    if (busy) return;
    finish(false);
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
  function animateRows(change) {
    const positions = new Map();
    for (const { row } of rows.values()) {
      if (row === drag?.row) continue;
      positions.set(row, row.getBoundingClientRect());
      row.getAnimations?.().forEach(animation => animation.cancel());
    }
    change();
    if (view?.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    for (const [row, before] of positions) {
      const after = row.getBoundingClientRect();
      const distance = before.top - after.top;
      if (distance) row.animate?.([{ transform: `translateY(${distance}px)` }, { transform: "none" }],
        { duration: 160, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
  }
  function placePlaceholder() {
    const others = [...root.children].filter(row => row !== drag.row && row !== drag.placeholder);
    const center = drag.y - drag.offsetY + drag.height / 2;
    const before = others.find(row => {
      // Layout offsets stay stable while the FLIP animation moves neighboring rows.
      const top = root.getBoundingClientRect().top + row.offsetTop - root.scrollTop;
      return center < top + row.offsetHeight / 2;
    });
    const next = drag.placeholder.nextElementSibling;
    if (next === (before || null) || (next === drag.row && drag.row.nextElementSibling === (before || null))) return;
    animateRows(() => root.insertBefore(drag.placeholder, before || null));
  }
  function moveRow() {
    drag.row.style.transform = `translate3d(${drag.x - drag.startX}px, ${drag.y - drag.startY}px, 0)`;
    placePlaceholder();
  }
  function scrollFrame(time) {
    if (!drag?.active) return;
    const bounds = root.getBoundingClientRect();
    const edge = Math.min(32, bounds.height / 3);
    const speed = drag.y < bounds.top + edge
      ? -Math.min(1, (bounds.top + edge - drag.y) / edge)
      : Math.max(0, Math.min(1, (drag.y - bounds.bottom + edge) / edge));
    const elapsed = Math.min(32, time - (drag.frameTime || time));
    drag.frameTime = time;
    if (speed) {
      root.scrollTop += speed * elapsed * .35;
      placePlaceholder();
    }
    drag.frame = view.requestAnimationFrame(scrollFrame);
  }
  function lift() {
    const box = drag.row.getBoundingClientRect();
    drag.row.getAnimations?.().forEach(animation => animation.cancel());
    drag.active = true;
    drag.height = box.height;
    drag.placeholder = node("div", "column-placeholder");
    drag.placeholder.style.height = `${box.height}px`;
    drag.placeholder.setAttribute("aria-hidden", "true");
    root.insertBefore(drag.placeholder, drag.row);
    drag.row.classList.add("column-dragging");
    Object.assign(drag.row.style, {
      position: "fixed", left: `${box.left}px`, top: `${box.top}px`,
      width: `${box.width}px`, height: `${box.height}px`
    });
    drag.handle.setAttribute("aria-pressed", "true");
    document.documentElement.classList.add("columns-drag-active");
    view.getSelection()?.removeAllRanges();
    if (drag.pointerId !== undefined) drag.frame = view.requestAnimationFrame(scrollFrame);
  }
  function finish(commit) {
    if (!drag) return;
    const current = drag;
    const releaseBox = current.active ? current.row.getBoundingClientRect() : null;
    const order = current.active ? [...root.children]
      .filter(row => row !== current.row)
      .map(row => row === current.placeholder ? current.id : row.dataset.column) : config.order;
    drag = null;
    if (current.handle.hasPointerCapture?.(current.pointerId)) current.handle.releasePointerCapture(current.pointerId);
    if (!current.active) return;
    view.cancelAnimationFrame(current.frame);
    current.placeholder.remove();
    current.row.classList.remove("column-dragging");
    for (const property of ["position", "left", "top", "width", "height", "transform"]) current.row.style[property] = "";
    current.handle.setAttribute("aria-pressed", "false");
    document.documentElement.classList.remove("columns-drag-active");
    if (commit && order.some((id, index) => id !== config.order[index])) void save({ ...config, order });
    else render();
    const target = current.row.getBoundingClientRect();
    if (!view?.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      current.row.animate?.([
        { transform: `translate(${releaseBox.left - target.left}px, ${releaseBox.top - target.top}px)` },
        { transform: "none" }
      ], { duration: 160, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
  }
  for (const metric of METRICS) {
    const row = node("div", "column-option"); row.dataset.column = metric.id;
    const handle = node("button", "column-drag", "⠿");
    handle.type = "button";
    handle.setAttribute("aria-label", `Drag ${metric.label} to reorder`);
    handle.setAttribute("aria-pressed", "false");
    handle.setAttribute("aria-description", "Space to pick up, arrow keys to move, Space to drop. Escape to cancel.");
    handle.title = `Drag ${metric.label} to reorder`;
    handle.addEventListener("pointerdown", event => {
      if (busy || drag || !event.isPrimary || event.button !== 0) return;
      event.preventDefault();
      handle.focus({ preventScroll: true });
      const box = row.getBoundingClientRect();
      drag = { id: metric.id, row, handle, pointerId: event.pointerId,
        startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY,
        offsetY: event.clientY - box.top, active: false };
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener("pointermove", event => {
      if (drag?.pointerId !== event.pointerId) return;
      drag.x = event.clientX; drag.y = event.clientY;
      if (!drag.active && Math.hypot(drag.x - drag.startX, drag.y - drag.startY) < 5) return;
      event.preventDefault();
      if (!drag.active) lift();
      moveRow();
    });
    handle.addEventListener("pointerup", event => { if (drag?.pointerId === event.pointerId) finish(true); });
    for (const type of ["pointercancel", "lostpointercapture"]) {
      handle.addEventListener(type, () => finish(false));
    }
    handle.addEventListener("keydown", event => {
      if (busy || event.repeat) return;
      if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        if (drag) { finish(true); return; }
        const box = row.getBoundingClientRect();
        drag = { id: metric.id, row, handle, startX: box.left, startY: box.top,
          x: box.left, y: box.top, offsetY: 0, active: false };
        lift();
      } else if (drag?.handle === handle && ["ArrowUp", "ArrowDown"].includes(event.key)) {
        event.preventDefault();
        const siblings = [...root.children].filter(item => item !== row);
        const index = siblings.indexOf(drag.placeholder);
        const target = siblings[index + (event.key === "ArrowUp" ? -1 : 1)];
        if (!target) return;
        animateRows(() => root.insertBefore(drag.placeholder,
          event.key === "ArrowUp" ? target : target.nextElementSibling));
        drag.placeholder.scrollIntoView({ block: "nearest" });
        drag.y = drag.placeholder.getBoundingClientRect().top;
        drag.row.style.transform = `translateY(${drag.y - drag.startY}px)`;
      }
    });
    const label = node("label", "column-label");
    const checkbox = node("input", ""); checkbox.type = "checkbox";
    checkbox.addEventListener("change", () => {
      const visible = config.visible.filter(id => id !== metric.id);
      if (checkbox.checked) visible.push(metric.id);
      void save({ ...config, visible });
    });
    label.appendChild(checkbox); label.appendChild(node("span", "", metric.label));
    for (const child of [handle, label]) row.appendChild(child);
    rows.set(metric.id, { row, checkbox, handle });
  }
  function render() {
    const focused = document.activeElement;
    config.order.forEach(id => {
      const { row, checkbox, handle } = rows.get(id);
      checkbox.checked = config.visible.includes(id); checkbox.disabled = busy;
      handle.disabled = busy;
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
    else finish(false);
  });
  view?.addEventListener("resize", () => { finish(false); if (panel.matches?.(":popover-open")) position(); });
  view?.addEventListener("blur", () => finish(false));
  panel.addEventListener("keydown", event => {
    if (event.key === "Escape" && drag) {
      event.preventDefault(); event.stopPropagation(); finish(false);
    }
  });
  reset.addEventListener("click", () => { finish(false); void save(normalizeColumns(DEFAULT_COLUMNS)); });
  render();
  return { update(value) { finish(false); config = normalizeColumns(value); render(); } };
}
