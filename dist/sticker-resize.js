(() => {
  "use strict";

  const minSize = 12;
  const maxSize = 62;
  const step = 2;
  const clamp = (size) => Math.max(minSize, Math.min(maxSize, size));

  function attach(row, { screen, size, canResize, onResize }) {
    const image = row.querySelector(".chat-pack-image");
    const frame = image?.closest(".conversation-media");
    if (!frame) return;
    frame.classList.add("chat-sticker-frame");

    const handle = typeof onResize === "function" ? document.createElement("div") : null;
    let saved = size;
    let drag;

    function measure() {
      const { width, height } = image.getBoundingClientRect();
      const screenWidth = screen.getBoundingClientRect().width;
      const edge = Math.max(width, height);
      if (!width || !height || !screenWidth) return;
      return { width, height, edge, unit: screenWidth / 100 };
    }

    function updateValue(size) {
      if (!handle) return;
      const measured = size ? null : measure();
      const edge = size ? Math.max(size.width, size.height) : measured ? measured.edge / measured.unit : minSize;
      const value = Math.round(clamp(edge));
      handle.setAttribute("aria-valuenow", value);
      handle.setAttribute("aria-valuetext", `最长边占屏宽 ${value}%`);
    }

    function apply(size) {
      frame.toggleAttribute("data-sticker-sized", Boolean(size));
      if (size) {
        frame.style.setProperty("--chat-sticker-width", `${size.width}cqi`);
        frame.style.setProperty("--chat-sticker-ratio", `${size.width} / ${size.height}`);
      } else {
        frame.style.removeProperty("--chat-sticker-width");
        frame.style.removeProperty("--chat-sticker-ratio");
      }
      updateValue(size);
    }

    apply(saved);
    if (!handle) return;

    const editing = () => screen.hasAttribute("data-sticker-editing") && canResize?.() !== false;
    const own = Boolean(frame.closest(".is-own"));
    frame.classList.toggle("is-outgoing-sticker", own);
    handle.className = "chat-sticker-resize-handle";
    handle.title = "拖动调整表情包大小，也可用方向键";
    handle.tabIndex = 0;
    handle.setAttribute("role", "slider");
    handle.setAttribute("aria-label", "调整表情包大小");
    handle.setAttribute("aria-valuemin", minSize);
    handle.setAttribute("aria-valuemax", maxSize);
    frame.append(handle);

    function commit(size) {
      if (editing() && onResize(size) !== false) saved = size;
      apply(saved);
    }

    function dimensions(bounds, percent) {
      const edge = clamp(percent);
      return bounds.width >= bounds.height
        ? { width: edge, height: edge * (bounds.height / bounds.width) }
        : { width: edge * (bounds.width / bounds.height), height: edge };
    }

    function finish(save) {
      if (!drag) return;
      const { id, preview } = drag;
      drag = undefined;
      delete frame.dataset.stickerDragging;
      if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id);
      if (save && preview) commit(preview);
      else apply(saved);
    }

    function move(event) {
      if (event.pointerId !== drag?.id) return;
      if (!editing()) {
        finish(false);
        return;
      }
      const { bounds, x, y } = drag;
      const horizontal = (event.clientX - x) * (own ? -1 : 1);
      const vertical = event.clientY - y;
      if (!drag.preview && Math.hypot(horizontal, vertical) < 2) return;
      // Project the pointer motion onto the sticker's diagonal to scale both axes together.
      const fraction = (horizontal * bounds.width + vertical * bounds.height) / (bounds.width ** 2 + bounds.height ** 2);
      drag.preview = dimensions(bounds, bounds.edge * (1 + fraction) / bounds.unit);
      apply(drag.preview);
    }

    handle.addEventListener("focus", () => updateValue(saved));
    handle.addEventListener("pointerdown", (event) => {
      if (drag || event.button !== 0 || !event.isPrimary || !editing()) return;
      const bounds = measure();
      if (!bounds) return;
      event.preventDefault();
      handle.focus({ preventScroll: true });
      handle.setPointerCapture(event.pointerId);
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, bounds };
      frame.dataset.stickerDragging = "";
    });
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", (event) => {
      if (event.pointerId !== drag?.id) return;
      move(event);
      finish(true);
    });
    for (const type of ["pointercancel", "lostpointercapture"]) {
      handle.addEventListener(type, (event) => { if (event.pointerId === drag?.id) finish(false); });
    }
    handle.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && drag) {
        event.preventDefault();
        event.stopPropagation();
        finish(false);
        return;
      }
      if (drag || !editing()) return;
      const adjustments = { ArrowLeft: -step, ArrowDown: -step, ArrowRight: step, ArrowUp: step };
      if (!Object.hasOwn(adjustments, event.key) && event.key !== "Home" && event.key !== "End") return;
      event.preventDefault();
      const bounds = measure();
      if (!bounds) return;
      const current = bounds.edge / bounds.unit;
      const next = event.key === "Home" ? minSize : event.key === "End" ? maxSize : current + adjustments[event.key];
      commit(dimensions(bounds, next));
    });
  }

  window.MujianStickerResize = { attach, minSize, maxSize };
})();
