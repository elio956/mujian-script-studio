(() => {
  "use strict";

  const storageKey = "mujian.workspace-widths.v1";
  const heightStorageKey = "mujian.workspace-height.v1";
  const workspace = document.querySelector(".workspace");
  const studio = workspace.closest(".studio");
  const heightDivider = document.getElementById("workspace-height-divider");
  const panels = ["library", "preview", "editor"];
  const columns = panels.map((panel) => document.getElementById(`${panel}-panel`));
  const dividers = [...workspace.querySelectorAll("[data-workspace-divider]")];
  const desktop = window.matchMedia("(min-width: 841px)");
  let shares;
  let drag;
  let preferredHeight;
  let heightDrag;

  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(saved) && saved.length === columns.length &&
        saved.every((value) => Number.isFinite(value) && value > 0 && value <= 1)) shares = saved;
    const savedHeight = Number(localStorage.getItem(heightStorageKey));
    if (savedHeight >= 320 && savedHeight <= 980) preferredHeight = savedHeight;
  } catch {
    // Resizing still works when browser preferences are unavailable.
  }

  function applyLayout(next) {
    shares = next;
    panels.forEach((panel, index) => {
      const variable = `--workspace-${panel}-share`;
      if (shares) workspace.style.setProperty(variable, `${100 * shares[index]}fr`);
      else workspace.style.removeProperty(variable);
    });
  }

  function saveLayout() {
    try {
      if (shares) localStorage.setItem(storageKey, JSON.stringify(shares));
      else localStorage.removeItem(storageKey);
    } catch {
      // Keep the layout for this session.
    }
  }

  function measurements() {
    const style = getComputedStyle(workspace);
    return {
      widths: columns.map((column) => column.getBoundingClientRect().width),
      minimum: panels.map((panel) => parseFloat(style.getPropertyValue(`--workspace-${panel}-min`))),
    };
  }

  function limits({ widths, minimum }, index) {
    return [minimum[index], widths[index] + widths[index + 1] - minimum[index + 1]];
  }

  function resize(layout, index, desired) {
    const [min, max] = limits(layout, index);
    const widths = [...layout.widths];
    const width = Math.max(min, Math.min(max, desired));
    if (Math.abs(width - widths[index]) < .1) return false;
    widths[index + 1] += widths[index] - width;
    widths[index] = width;
    const total = widths.reduce((sum, value) => sum + value, 0);
    applyLayout(widths.map((value) => value / total));
    return true;
  }

  function updateValues() {
    if (!desktop.matches) return;
    const layout = measurements();
    dividers.forEach((divider, index) => {
      const [min, max] = limits(layout, index);
      divider.setAttribute("aria-valuemin", Math.round(min));
      divider.setAttribute("aria-valuemax", Math.round(max));
      divider.setAttribute("aria-valuenow", Math.round(layout.widths[index]));
      divider.setAttribute("aria-valuetext", `${Math.round(layout.widths[index])} 像素`);
    });
  }

  function endDrag(commit) {
    if (!drag) return;
    const { divider, pointerId, previous } = drag;
    drag = undefined;
    delete divider.dataset.dragging;
    delete workspace.dataset.resizing;
    if (divider.hasPointerCapture(pointerId)) divider.releasePointerCapture(pointerId);
    if (commit) saveLayout();
    else applyLayout(previous);
  }

  function resetLayout() {
    endDrag(false);
    applyLayout(undefined);
    saveLayout();
  }

  applyLayout(shares);
  for (const [index, divider] of dividers.entries()) {
    divider.addEventListener("pointerdown", (event) => {
      if (drag || heightDrag || !desktop.matches || !event.isPrimary || event.button !== 0) return;
      divider.focus({ preventScroll: true });
      divider.setPointerCapture(event.pointerId);
      drag = { divider, pointerId: event.pointerId, start: event.clientX, previous: shares, layout: measurements() };
      divider.dataset.dragging = "";
      workspace.dataset.resizing = "";
      event.preventDefault();
    });
    divider.addEventListener("pointermove", (event) => {
      if (drag?.pointerId !== event.pointerId || drag.divider !== divider) return;
      const { layout, start, previous } = drag;
      if (!resize(layout, index, layout.widths[index] + event.clientX - start)) applyLayout(previous);
    });
    divider.addEventListener("pointerup", (event) => {
      if (drag?.pointerId === event.pointerId) endDrag(true);
    });
    for (const type of ["pointercancel", "lostpointercapture"]) {
      divider.addEventListener(type, (event) => {
        if (drag?.pointerId === event.pointerId) endDrag(false);
      });
    }
    divider.addEventListener("dblclick", resetLayout);
    divider.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && drag) {
        endDrag(false);
        event.preventDefault();
        return;
      }
      if (event.key === "Enter") {
        resetLayout();
        event.preventDefault();
        return;
      }
      if (drag || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      const layout = measurements();
      const [min, max] = limits(layout, index);
      const step = event.shiftKey ? 48 : 16;
      const sides = { ArrowLeft: -step, ArrowRight: step };
      const width = event.key === "Home" ? min : event.key === "End" ? max : layout.widths[index] + sides[event.key];
      if (resize(layout, index, width)) saveLayout();
      event.preventDefault();
    });
  }

  function heightLimits() {
    const workspaceTop = workspace.getBoundingClientRect().top + window.scrollY;
    const usable = window.innerHeight - workspaceTop - heightDivider.offsetHeight - 120;
    return { min: 320, max: Math.min(980, Math.max(355, usable)) };
  }

  function applyHeight() {
    if (!desktop.matches) return;
    const { min, max } = heightLimits();
    if (preferredHeight === undefined) studio.style.removeProperty("--workspace-custom-height");
    else studio.style.setProperty("--workspace-custom-height", `${Math.round(Math.max(min, Math.min(max, preferredHeight)))}px`);
    const actual = Math.round(workspace.getBoundingClientRect().height);
    heightDivider.setAttribute("aria-valuemin", min);
    heightDivider.setAttribute("aria-valuemax", Math.round(max));
    heightDivider.setAttribute("aria-valuenow", actual);
    heightDivider.setAttribute("aria-valuetext", `${actual} 像素`);
  }

  function storeHeight() {
    try {
      if (preferredHeight === undefined) localStorage.removeItem(heightStorageKey);
      else localStorage.setItem(heightStorageKey, String(Math.round(preferredHeight)));
    } catch {
      // Keep the current height for this session.
    }
  }

  function resizeHeight(value) {
    const { min, max } = heightLimits();
    preferredHeight = Math.max(min, Math.min(max, value));
    applyHeight();
  }

  function endHeightDrag(commit) {
    if (!heightDrag) return;
    const { pointer, previous } = heightDrag;
    heightDrag = undefined;
    delete heightDivider.dataset.dragging;
    delete studio.dataset.resizingHeight;
    if (heightDivider.hasPointerCapture(pointer)) heightDivider.releasePointerCapture(pointer);
    if (commit) storeHeight();
    else {
      preferredHeight = previous;
      applyHeight();
    }
  }

  function resetHeight() {
    endHeightDrag(false);
    preferredHeight = undefined;
    applyHeight();
    storeHeight();
  }

  heightDivider.addEventListener("pointerdown", (event) => {
    if (drag || heightDrag || !desktop.matches || !event.isPrimary || event.button !== 0) return;
    heightDivider.focus({ preventScroll: true });
    heightDivider.setPointerCapture(event.pointerId);
    heightDrag = { pointer: event.pointerId, start: event.clientY, height: workspace.getBoundingClientRect().height, previous: preferredHeight };
    heightDivider.dataset.dragging = "";
    studio.dataset.resizingHeight = "";
    event.preventDefault();
  });
  heightDivider.addEventListener("pointermove", (event) => {
    if (heightDrag?.pointer === event.pointerId) resizeHeight(heightDrag.height + event.clientY - heightDrag.start);
  });
  heightDivider.addEventListener("pointerup", (event) => {
    if (heightDrag?.pointer === event.pointerId) endHeightDrag(true);
  });
  for (const type of ["pointercancel", "lostpointercapture"]) {
    heightDivider.addEventListener(type, (event) => {
      if (heightDrag?.pointer === event.pointerId) endHeightDrag(false);
    });
  }
  heightDivider.addEventListener("dblclick", resetHeight);
  heightDivider.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && heightDrag) endHeightDrag(false);
    else if (event.key === "Enter") resetHeight();
    else {
      if (heightDrag || !["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
      const { min, max } = heightLimits();
      const step = event.shiftKey ? 48 : 16;
      const current = workspace.getBoundingClientRect().height;
      resizeHeight(event.key === "Home" ? min : event.key === "End" ? max :
        current + (event.key === "ArrowUp" ? -step : step));
      storeHeight();
    }
    event.preventDefault();
  });
  desktop.addEventListener("change", () => {
    endDrag(false);
    endHeightDrag(false);
    applyHeight();
  });
  window.addEventListener("resize", applyHeight);
  applyHeight();
  const observer = new ResizeObserver(updateValues);
  for (const column of columns) observer.observe(column);
  updateValues();
})();
