(() => {
  "use strict";

  const MIN_EDGE = 4;
  const MAX_OUTPUT_EDGE = 512;
  const MAX_OUTPUT_BYTES = 690000;

  function element(tag, className, label) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (label) node.textContent = label;
    return node;
  }

  function control(label, primary = false) {
    const button = element("button", primary ? "button button-solid" : "button", label);
    button.type = "button";
    return button;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function rectangle(a, b) {
    return {
      x: Math.min(a.x, b.x), y: Math.min(a.y, b.y),
      width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y),
    };
  }

  async function encodeCrop(image, crop, limit) {
    const naturalWidth = image.naturalWidth;
    const naturalHeight = image.naturalHeight;
    const left = Math.min(naturalWidth - 1, Math.floor(crop.x * naturalWidth));
    const top = Math.min(naturalHeight - 1, Math.floor(crop.y * naturalHeight));
    const width = Math.max(1, Math.min(naturalWidth - left, Math.ceil((crop.x + crop.width) * naturalWidth) - left));
    const height = Math.max(1, Math.min(naturalHeight - top, Math.ceil((crop.y + crop.height) * naturalHeight) - top));
    const scale = Math.min(1, limit / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("浏览器无法裁切这张截图。");
    context.imageSmoothingQuality = "high";
    context.drawImage(image, left, top, width, height, 0, 0, canvas.width, canvas.height);
    return new Promise(resolve => canvas.toBlob(resolve, "image/webp", 0.9));
  }

  function connect(trigger, addSticker) {
    if (!trigger || typeof addSticker !== "function") return;

    const picker = element("input");
    picker.type = "file";
    picker.accept = "image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp";
    picker.hidden = true;

    const dialog = element("dialog", "sticker-crop-dialog");
    const heading = element("h2", "", "从截图裁切表情包");
    heading.id = "sticker-crop-title";
    dialog.setAttribute("aria-labelledby", heading.id);
    const close = control("关闭");
    const header = element("header", "sticker-crop-header");
    header.append(heading, close);

    const toolbar = element("div", "sticker-crop-tools");
    const instructions = element("p", "sticker-crop-instructions", "拖动框住表情包，添加后可继续裁下一张。");
    const zoom = control("放大查看");
    zoom.setAttribute("aria-pressed", "false");
    const change = control("换张截图");
    toolbar.append(instructions, zoom, change);

    const viewport = element("div", "sticker-crop-viewport");
    const stage = element("div", "sticker-crop-stage");
    stage.tabIndex = 0;
    stage.setAttribute("role", "group");
    stage.setAttribute("aria-label", "截图选区。回车创建选区，方向键移动，Shift 加方向键调整大小");
    stage.hidden = true;
    const image = element("img", "sticker-crop-image");
    image.alt = "用于裁切的本地截图";
    image.draggable = false;
    const mark = element("div", "sticker-crop-mark");
    mark.setAttribute("aria-hidden", "true");
    mark.hidden = true;
    stage.append(image, mark);
    viewport.append(stage);

    const footer = element("footer", "sticker-crop-footer");
    const status = element("p", "sticker-crop-status");
    status.setAttribute("role", "status");
    const clear = control("清除选区");
    const add = control("添加到表情包", true);
    footer.append(status, clear, add);
    dialog.append(header, toolbar, viewport, footer);
    document.body.append(picker, dialog);

    let activeUrl = "";
    let pendingUrl = "";
    let filename = "截图";
    let selection = null;
    let gesture = null;
    let busy = false;
    let enlarged = false;
    let revision = 0;
    let added = 0;

    function isSelection() {
      return selection && selection.width * image.naturalWidth >= MIN_EDGE &&
        selection.height * image.naturalHeight >= MIN_EDGE;
    }

    function paint() {
      mark.hidden = !selection;
      if (selection) {
        mark.style.left = `${selection.x * 100}%`;
        mark.style.top = `${selection.y * 100}%`;
        mark.style.width = `${selection.width * 100}%`;
        mark.style.height = `${selection.height * 100}%`;
      }
      clear.disabled = busy || !selection;
      add.disabled = busy || !isSelection();
      zoom.disabled = busy || !activeUrl;
      change.disabled = busy;
    }

    function dimensions() {
      if (!isSelection()) return;
      const width = Math.round(selection.width * image.naturalWidth);
      const height = Math.round(selection.height * image.naturalHeight);
      status.textContent = `选区 ${width} × ${height} 像素`;
    }

    function setZoom(enabled) {
      enlarged = enabled;
      viewport.classList.toggle("is-enlarged", enabled);
      zoom.textContent = enabled ? "适应窗口" : "放大查看";
      zoom.setAttribute("aria-pressed", String(enabled));
    }

    function closeCrop() {
      dialog.close();
    }

    dialog.addEventListener("close", () => {
      revision += 1;
      if (activeUrl) URL.revokeObjectURL(activeUrl);
      if (pendingUrl) URL.revokeObjectURL(pendingUrl);
      activeUrl = pendingUrl = "";
      image.removeAttribute("src");
      selection = gesture = null;
      stage.hidden = true;
      busy = false;
      added = 0;
      setZoom(false);
      paint();
      if (!trigger.hidden) trigger.focus({ preventScroll: true });
    });

    function askForScreenshot() {
      picker.click();
    }

    trigger.addEventListener("click", askForScreenshot);
    picker.addEventListener("change", async () => {
      const file = picker.files[0];
      picker.value = "";
      if (!file) return;
      if (!dialog.open) dialog.showModal();
      const request = ++revision;
      if (pendingUrl) URL.revokeObjectURL(pendingUrl);
      pendingUrl = "";
      if ((!/^image\/(?:png|jpeg|webp)$/i.test(file.type) &&
          !/\.(?:png|jpe?g|webp)$/i.test(file.name)) || file.size > 25000000) {
        status.textContent = "请选择 25 MB 以内的 JPG、PNG 或 WebP 截图。";
        return;
      }
      status.textContent = "正在打开截图…";
      const url = URL.createObjectURL(file);
      pendingUrl = url;
      const candidate = new Image();
      candidate.src = url;
      try {
        await candidate.decode();
        if (revision !== request) return;
        if (!candidate.naturalWidth || !candidate.naturalHeight ||
            candidate.naturalWidth * candidate.naturalHeight > 48000000) {
          throw new Error("截图尺寸太大，请先截取聊天窗口的一部分。");
        }
        if (activeUrl) URL.revokeObjectURL(activeUrl);
        activeUrl = url;
        pendingUrl = "";
        filename = file.name.replace(/\.[^.]+$/, "").slice(0, 38) || "截图";
        stage.style.setProperty("--sticker-crop-width", `${candidate.naturalWidth}px`);
        stage.style.setProperty("--sticker-crop-aspect", String(candidate.naturalWidth / candidate.naturalHeight));
        image.src = url;
        added = 0;
        selection = gesture = null;
        stage.hidden = false;
        setZoom(false);
        viewport.scrollTop = 0;
        status.textContent = "请框选一张表情包。";
        stage.focus({ preventScroll: true });
      } catch (error) {
        URL.revokeObjectURL(url);
        if (revision !== request) return;
        pendingUrl = "";
        status.textContent = error.message && error.message.startsWith("截图尺寸")
          ? error.message : "浏览器无法打开这张截图，请换一张。";
      }
      paint();
    });

    function normalizedPoint(event) {
      const bounds = image.getBoundingClientRect();
      return {
        x: clamp((event.clientX - bounds.left) / bounds.width, 0, 1),
        y: clamp((event.clientY - bounds.top) / bounds.height, 0, 1),
      };
    }

    stage.addEventListener("pointerdown", event => {
      if (busy || gesture || !image.naturalWidth || event.button !== 0) return;
      event.preventDefault();
      stage.focus({ preventScroll: true });
      stage.setPointerCapture(event.pointerId);
      const origin = normalizedPoint(event);
      const move = event.target === mark && selection;
      gesture = { id: event.pointerId, origin, original: selection, move };
      if (!move) selection = rectangle(origin, origin);
      paint();
    });

    function updateSelection(event) {
      if (event.pointerId !== gesture?.id) return;
      const point = normalizedPoint(event);
      const { origin, original, move } = gesture;
      selection = move ? {
        ...original,
        x: clamp(original.x + point.x - origin.x, 0, 1 - original.width),
        y: clamp(original.y + point.y - origin.y, 0, 1 - original.height),
      } : rectangle(origin, point);
      paint();
    }

    stage.addEventListener("pointermove", updateSelection);
    stage.addEventListener("pointerup", event => {
      if (event.pointerId !== gesture?.id) return;
      updateSelection(event);
      gesture = null;
      if (isSelection()) dimensions();
      else {
        selection = null;
        status.textContent = "请拖出一个选区。";
        paint();
      }
    });
    stage.addEventListener("pointercancel", event => {
      if (event.pointerId !== gesture?.id) return;
      selection = gesture.original;
      gesture = null;
      paint();
      dimensions();
    });

    stage.addEventListener("keydown", event => {
      if (busy || event.isComposing || !image.naturalWidth) return;
      if (event.key === "Enter" && !selection) {
        event.preventDefault();
        selection = { x: 0.25, y: 0.35, width: 0.5, height: 0.3 };
      } else if (selection && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
        event.preventDefault();
        const dx = (event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0) * 0.015;
        const dy = (event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0) * 0.015;
        if (event.shiftKey) {
          selection.width = clamp(selection.width + dx, MIN_EDGE / image.naturalWidth, 1 - selection.x);
          selection.height = clamp(selection.height + dy, MIN_EDGE / image.naturalHeight, 1 - selection.y);
        } else {
          selection.x = clamp(selection.x + dx, 0, 1 - selection.width);
          selection.y = clamp(selection.y + dy, 0, 1 - selection.height);
        }
      } else return;
      paint();
      dimensions();
    });

    close.addEventListener("click", closeCrop);
    change.addEventListener("click", askForScreenshot);
    zoom.addEventListener("click", () => setZoom(!enlarged));
    clear.addEventListener("click", () => {
      selection = null;
      paint();
      status.textContent = "请框选一张表情包。";
      stage.focus({ preventScroll: true });
    });
    add.addEventListener("click", async () => {
      if (busy || !isSelection()) return;
      busy = true;
      const request = revision;
      paint();
      status.textContent = "正在添加表情包…";
      try {
        let blob = await encodeCrop(image, selection, MAX_OUTPUT_EDGE);
        if (request !== revision) return;
        if (blob?.size > MAX_OUTPUT_BYTES) blob = await encodeCrop(image, selection, 370);
        if (request !== revision) return;
        if (!blob || blob.size > MAX_OUTPUT_BYTES) throw new Error("裁切图片过大，请缩小选区后重试。");
        const extension = blob.type === "image/webp" ? "webp" : "png";
        const file = new File([blob], `${filename}-表情${added + 1}.${extension}`, { type: blob.type });
        const result = await addSticker(file);
        if (request !== revision) return;
        if (result === false) throw new Error("未能添加这张表情包，请尝试另一个选区。");
        added += 1;
        selection = null;
        status.textContent = `已添加 ${added} 张，可继续框选。`;
        stage.focus({ preventScroll: true });
      } catch (error) {
        if (request === revision) status.textContent = error.message || "裁切失败，请重试。";
      } finally {
        if (request === revision) {
          busy = false;
          paint();
        }
      }
    });
    paint();
  }

  window.MujianStickerCrop = { connect };
})();
