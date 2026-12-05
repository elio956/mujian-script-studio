(() => {
  "use strict";

  const groups = [
    ["bgm", "背景音乐"],
    ["ambience", "环境音"],
    ["sfx", "提示音"],
    ["voice", "角色语音"],
  ];

  function create(anchor, { onChange }) {
    const details = document.createElement("details");
    details.className = "audio-mixer";
    const summary = document.createElement("summary");
    summary.className = "button button-small audio-mixer-toggle";
    summary.textContent = "音量";
    const panel = document.createElement("div");
    panel.className = "audio-mixer-panel";
    panel.setAttribute("role", "group");
    panel.setAttribute("aria-label", "轨道音量");
    details.append(summary, panel);
    anchor.after(details);

    const channels = new Map();
    function display(input, output, percent) {
      const text = `${percent}%`;
      output.value = text;
      input.setAttribute("aria-valuetext", text);
    }

    for (const [kind, name] of groups) {
      const row = document.createElement("div");
      row.className = "audio-mixer-row";
      const label = document.createElement("label");
      const input = document.createElement("input");
      const output = document.createElement("output");
      input.id = `mujian-volume-${kind}`;
      input.type = "range";
      input.min = "0";
      input.max = "100";
      input.step = "1";
      input.value = "100";
      input.dataset.volumeCategory = kind;
      label.htmlFor = input.id;
      label.textContent = name;
      output.htmlFor = input.id;
      display(input, output, input.valueAsNumber);
      input.addEventListener("input", () => {
        const percent = input.valueAsNumber;
        display(input, output, percent);
        onChange(kind, percent / 100);
      });
      row.append(label, input, output);
      panel.append(row);
      channels.set(kind, { input, output });
    }

    details.addEventListener("keydown", (event) => {
      if (!details.open || event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      details.open = false;
      summary.focus({ preventScroll: true });
    });
    function closeOutside(event) {
      if (details.open && !details.contains(event.target)) details.open = false;
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);

    function setLevels(levels) {
      for (const [kind, { input, output }] of channels) {
        if (!Number.isFinite(levels[kind])) continue;
        const percent = Math.round(Math.max(0, Math.min(levels[kind], 1)) * 100);
        input.value = percent;
        display(input, output, percent);
      }
    }

    return { setLevels };
  }

  window.MujianAudioMixer = { create };
})();
