(() => {
  "use strict";

  function readFades(value, duration) {
    const seconds = (value) => Number.isFinite(value) ? Math.min(duration, Math.max(0, value)) : 0;
    const fadeIn = seconds(value?.fadeIn);
    const fadeOut = seconds(value?.fadeOut);
    const ratio = Math.min(1, duration / (fadeIn + fadeOut));
    const rounded = (value) => Math.floor(value * ratio * 100 + 0.000001) / 100;
    return { fadeIn: rounded(fadeIn), fadeOut: rounded(fadeOut) };
  }

  function source(clip) {
    return clip.media.src || clip.media.data;
  }

  async function prepare(clips) {
    await Promise.all([...new Set(clips.map(source))].map((src) => {
      const image = new Image();
      image.src = src;
      return image.decode().catch(() => {});
    }));
  }

  function create(layer, dialog) {
    const form = dialog.querySelector("form");
    const description = dialog.querySelector("#fullscreen-picture-description");
    const feedback = dialog.querySelector("#fullscreen-picture-feedback");
    let shown = [];
    let edit;

    function render(clips, time) {
      const active = clips.filter((clip) => time >= clip.at && time < clip.at + clip.duration);
      if (active.length !== shown.length || active.some((clip, index) => clip !== shown[index])) {
        shown = active;
        layer.replaceChildren(...active.map((clip) => {
          const image = document.createElement("img");
          image.alt = "";
          image.src = source(clip);
          image.draggable = false;
          return image;
        }));
        layer.hidden = !active.length;
      }
      active.forEach(({ at, duration, fades }, index) => {
        const elapsed = time - at;
        const opacity = Math.min(1, fades.fadeIn ? elapsed / fades.fadeIn : 1,
          fades.fadeOut ? (duration - elapsed) / fades.fadeOut : 1);
        const value = opacity.toFixed(4);
        if (layer.children[index].style.opacity !== value) layer.children[index].style.opacity = value;
      });
    }

    function open(clip, onSave, trigger) {
      edit = { onSave, trigger };
      const { at, duration, fades, trim } = clip;
      description.textContent = clip.media.name;
      form.elements.at.value = at.toFixed(2);
      form.elements.duration.value = duration.toFixed(2);
      form.elements.duration.min = trim.min;
      form.elements.duration.max = trim.max;
      form.elements.fadeIn.value = fades.fadeIn;
      form.elements.fadeOut.value = fades.fadeOut;
      feedback.hidden = true;
      dialog.showModal();
    }

    form.addEventListener("input", () => { feedback.hidden = true; });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!edit) return;
      const { at, duration, fadeIn, fadeOut } = Object.fromEntries(
        ["at", "duration", "fadeIn", "fadeOut"].map((name) => [name, form.elements[name].valueAsNumber]),
      );
      if (fadeIn + fadeOut > duration + 0.000001) {
        feedback.textContent = "淡入和淡出的总时长不能超过片段时长。";
      } else if (edit.onSave({ at, duration, fades: { fadeIn, fadeOut } })) {
        dialog.close();
        return;
      } else {
        feedback.textContent = "片段已变化，请重新选择后编辑。";
      }
      feedback.hidden = false;
    });
    form.querySelector("[data-cancel]").addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => {
      const trigger = edit?.trigger;
      edit = undefined;
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    });

    return { render, open };
  }

  window.MujianFullscreenPictures = { readFades, prepare, create };
})();
