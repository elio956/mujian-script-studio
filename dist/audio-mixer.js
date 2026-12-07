(() => {
  "use strict";

  const groups = [
    ["bgm", "背景音乐"],
    ["song", "歌曲"],
    ["ambience", "环境音"],
    ["sfx", "提示音"],
    ["voice", "角色语音"],
  ];
  const defaultClipMix = { volume: 1, fadeIn: 0, fadeOut: 0 };
  const heartbeat = window.MujianHeartbeatAudio;

  function readClipMix(raw, assetId) {
    const { volume, fadeIn, fadeOut, bpm } = raw ?? {};
    if (!Number.isFinite(volume) || volume < 0 || volume > 1 ||
        !Number.isFinite(fadeIn) || fadeIn < 0 || !Number.isFinite(fadeOut) || fadeOut < 0) return undefined;
    const customBpm = assetId === heartbeat.assetId && heartbeat.validBpm(bpm) && bpm !== heartbeat.defaultBpm;
    if (volume === 1 && fadeIn === 0 && fadeOut === 0 && !customBpm) return undefined;
    return { volume, fadeIn, fadeOut, ...(customBpm ? { bpm } : {}) };
  }

  function clipGain(mix, offset, duration) {
    if (!mix) return 1;
    const fadeIn = mix.fadeIn ? offset / Math.min(mix.fadeIn, duration) : 1;
    const fadeOut = mix.fadeOut ? (duration - offset) / Math.min(mix.fadeOut, duration) : 1;
    return mix.volume * Math.max(0, Math.min(1, fadeIn, fadeOut));
  }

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

  function createClipEditor(dialog) {
    const form = dialog.querySelector("form");
    const description = dialog.querySelector("#clip-audio-description");
    const feedback = dialog.querySelector("#clip-audio-feedback");
    const volume = form.elements.namedItem("volume");
    const fadeIn = form.elements.namedItem("fadeIn");
    const fadeOut = form.elements.namedItem("fadeOut");
    const bpm = form.elements.namedItem("bpm");
    const tempoRow = bpm.closest("label");
    bpm.min = String(heartbeat.minBpm);
    bpm.max = String(heartbeat.maxBpm);
    const level = form.querySelector("output");
    let editing;

    function showLevel() {
      level.value = volume.value + "%";
      volume.setAttribute("aria-valuetext", level.value);
    }

    volume.addEventListener("input", showLevel);
    form.querySelector("[data-cancel]").addEventListener("click", () => dialog.close());
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!editing) return;
      const mix = readClipMix({
        volume: volume.valueAsNumber / 100, fadeIn: fadeIn.valueAsNumber, fadeOut: fadeOut.valueAsNumber,
        bpm: bpm.valueAsNumber,
      }, editing.assetId);
      if (editing.onSave(mix)) dialog.close();
      else feedback.hidden = false;
    });
    dialog.addEventListener("close", () => {
      const trigger = editing?.trigger;
      editing = undefined;
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
      else document.getElementById("clip-audio-settings")?.focus({ preventScroll: true });
    });

    function open({ assetId, label, duration, mix = defaultClipMix, trigger, onSave }) {
      if (dialog.open) return;
      editing = { assetId, trigger, onSave };
      const max = Math.floor(duration * 100 + 0.000001) / 100;
      description.textContent = label + " · " + duration.toFixed(2) + " 秒";
      volume.value = Math.round(mix.volume * 100);
      fadeIn.max = fadeOut.max = String(max);
      fadeIn.value = Math.min(max, mix.fadeIn).toFixed(2);
      fadeOut.value = Math.min(max, mix.fadeOut).toFixed(2);
      bpm.disabled = tempoRow.hidden = assetId !== heartbeat.assetId;
      bpm.value = mix.bpm ?? heartbeat.defaultBpm;
      feedback.hidden = true;
      showLevel();
      dialog.showModal();
    }

    return { open };
  }

  function createDefaultsEditor(dialog, labels) {
    const form = dialog.querySelector("form");
    const container = form.querySelector("[data-sound-rows]");
    let save;
    const rows = new Map();

    for (const [kind, label] of Object.entries(labels)) {
      const field = document.createElement("fieldset");
      field.dataset.soundKind = kind;
      const legend = document.createElement("legend");
      legend.textContent = label;
      const select = document.createElement("select");
      select.setAttribute("aria-label", `${label}音效`);
      const volumeRow = document.createElement("div");
      volumeRow.className = "audio-mixer-row";
      const volumeLabel = document.createElement("label");
      const volume = document.createElement("input");
      volume.id = `default-sound-volume-${kind}`;
      volume.type = "range";
      volume.min = "0";
      volume.max = "100";
      volume.step = "1";
      volume.setAttribute("aria-label", `${label}音量`);
      volumeLabel.htmlFor = volume.id;
      volumeLabel.textContent = "音量";
      const output = document.createElement("output");
      output.htmlFor = volume.id;
      function showVolume() {
        output.value = `${volume.value}%`;
        volume.setAttribute("aria-valuetext", output.value);
      }
      volume.addEventListener("input", showVolume);
      volumeRow.append(volumeLabel, volume, output);
      field.append(legend, select, volumeRow);
      container.append(field);
      rows.set(kind, { select, volume, showVolume });
    }

    form.querySelector("[data-cancel]").addEventListener("click", () => dialog.close());
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      save(Object.fromEntries([...rows].map(([kind, { select, volume }]) =>
        [kind, { assetId: select.value, volume: volume.valueAsNumber / 100 }])));
      dialog.close();
    });

    function open(settings, assets, onSave) {
      if (dialog.open) return;
      save = onSave;
      const ids = new Set(assets.map(({ id }) => id));
      for (const [kind, { select, volume, showVolume }] of rows) {
        const { assetId, volume: level } = settings[kind];
        select.replaceChildren(new Option("静音", ""), ...assets.map(({ id, name }) => new Option(name, id)));
        if (assetId && !ids.has(assetId)) select.add(new Option("已选素材暂不可用", assetId));
        select.value = assetId;
        volume.value = Math.round(level * 100);
        showVolume();
      }
      dialog.showModal();
    }

    return { open };
  }

  window.MujianAudioMixer = { create, createClipEditor, createDefaultsEditor, readClipMix, clipGain };
})();
