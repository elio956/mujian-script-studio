(() => {
  "use strict";

  const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
  const finite = (value, fallback) => Number.isFinite(value) ? value : fallback;
  const fromCents = (value) => value / 100;

  function create(previewPanel, { onEdit, onSave, onCancel, onRemove, onPointChange }) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "button button-small image-zoom-toggle";
    button.textContent = "局部放大";
    button.hidden = true;
    button.setAttribute("aria-controls", "image-zoom-editor");
    button.setAttribute("aria-expanded", "false");
    previewPanel.querySelector(".phone-preview-options").append(button);

    const form = document.createElement("form");
    form.id = "image-zoom-editor";
    form.className = "image-zoom-editor";
    form.hidden = true;
    form.setAttribute("aria-label", "图片局部放大设置");
    form.innerHTML = `
      <p class="image-zoom-instruction" id="image-zoom-coordinate-help">
        点击图片选焦点，或输入相对于原图左上角的百分比坐标。
      </p>
      <div class="image-zoom-fields image-zoom-coordinates">
        <label>X 横向（%）<input name="x" type="number" min="0" max="100" step="any" placeholder="0–100"
          aria-describedby="image-zoom-coordinate-help" required></label>
        <label>Y 纵向（%）<input name="y" type="number" min="0" max="100" step="any" placeholder="0–100"
          aria-describedby="image-zoom-coordinate-help" required></label>
      </div>
      <div class="image-zoom-fields">
        <label>放大倍率<input name="scale" type="number" min="1.2" max="5" step="0.1" required></label>
        <label>延迟（秒）<input name="offset" type="number" min="0" step="0.01" required></label>
        <label title="从全图推进到放大画面的用时">推进（秒）<input name="duration" type="number" step="0.01" required></label>
      </div>
      <label class="image-zoom-return"><input name="returnToFit" type="checkbox">结束时回到全图</label>
      <div class="image-zoom-actions">
        <button type="button" class="button button-small" data-zoom-action="remove">移除放大</button>
        <button type="button" class="button button-small" data-zoom-action="cancel">取消</button>
        <button type="submit" class="button button-small button-solid">保存放大</button>
      </div>
    `;
    previewPanel.querySelector(".stage").before(form);
    const scale = form.elements.namedItem("scale");
    const offset = form.elements.namedItem("offset");
    const duration = form.elements.namedItem("duration");
    const returnToFit = form.elements.namedItem("returnToFit");
    const x = form.elements.namedItem("x");
    const y = form.elements.namedItem("y");
    const save = form.querySelector("[type=submit]");
    const remove = form.querySelector("[data-zoom-action=remove]");
    let viewTime = 0;

    function setAvailable(available) {
      button.hidden = !available;
    }

    function coordinate() {
      if (!x.validity.valid || !y.validity.valid) return null;
      return { x: x.valueAsNumber / 100, y: y.valueAsNumber / 100 };
    }

    function updatePoint() {
      const point = coordinate();
      save.disabled = !point;
      onPointChange(point);
    }

    function setPoint(point) {
      x.value = Number.isFinite(point?.x) ? Number((point.x * 100).toFixed(2)) : "";
      y.value = Number.isFinite(point?.y) ? Number((point.y * 100).toFixed(2)) : "";
      updatePoint();
    }

    function timingBounds() {
      const phases = returnToFit.checked ? 2 : 1;
      const finalHold = returnToFit.checked ? Math.min(0.5, viewTime * 0.15) : 0;
      const budget = Math.floor((viewTime - finalHold) * 100 + 1e-6);
      const minPhase = Math.ceil(Math.min(0.1, viewTime / 4) * 100 - 1e-6);
      const minimum = Math.min(Math.floor(budget / phases), minPhase);
      const latest = budget - phases * minimum;
      const start = clamp(Math.round(finite(offset.valueAsNumber, 0) * 100), 0, latest);
      const maximum = Math.floor((budget - start) / phases);
      return { start, latest, minimum, maximum };
    }

    function updateTimingLimits(adjustOffset) {
      const { start, latest, minimum, maximum } = timingBounds();
      offset.max = fromCents(latest);
      if (adjustOffset) offset.value = fromCents(start);
      duration.min = fromCents(minimum);
      duration.max = fromCents(maximum);
      if (Number.isFinite(duration.valueAsNumber)) {
        const value = clamp(duration.valueAsNumber, fromCents(minimum), fromCents(maximum));
        if (value !== duration.valueAsNumber) duration.value = value;
      }
    }

    function show({ settings, maxTime, hasSaved }) {
      viewTime = Math.max(0, finite(maxTime, 0));
      scale.value = clamp(Math.round(finite(settings.scale, 2) * 10) / 10, 1.2, 5);
      offset.value = fromCents(Math.round(finite(settings.offset, 0) * 100));
      duration.value = fromCents(Math.round(finite(settings.duration, 1) * 100));
      returnToFit.checked = Boolean(settings.returnToFit);
      updateTimingLimits(true);
      remove.hidden = !hasSaved;
      setPoint(settings);
      button.setAttribute("aria-expanded", "true");
      form.hidden = false;
      x.focus({ preventScroll: true });
    }

    function close() {
      const restoreFocus = form.contains(document.activeElement);
      form.hidden = true;
      button.setAttribute("aria-expanded", "false");
      if (restoreFocus && !button.hidden) button.focus({ preventScroll: true });
    }

    button.addEventListener("click", () => {
      if (form.hidden) onEdit();
      else onCancel();
    });
    form.querySelector("[data-zoom-action=cancel]").addEventListener("click", () => onCancel());
    remove.addEventListener("click", () => onRemove());
    x.addEventListener("input", updatePoint);
    y.addEventListener("input", updatePoint);
    offset.addEventListener("input", () => updateTimingLimits(false));
    returnToFit.addEventListener("change", () => updateTimingLimits(true));
    form.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const point = coordinate();
      if (!point) return;
      const { start, minimum, maximum } = timingBounds();
      const seconds = clamp(Math.round(finite(duration.valueAsNumber, 1) * 100), minimum, maximum);
      if (seconds <= 0) return;
      onSave({
        ...point,
        scale: clamp(Math.round(finite(scale.valueAsNumber, 2) * 10) / 10, 1.2, 5),
        offset: fromCents(start),
        duration: fromCents(seconds),
        returnToFit: returnToFit.checked,
      });
    });

    return { setAvailable, show, setPoint, close };
  }

  window.MujianImageZoomEditor = { create };
})();
