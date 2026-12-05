(() => {
  "use strict";

  const host = document.getElementById("timeline-tracks");
  const progress = document.getElementById("preview-progress");
  const play = document.getElementById("play-preview");
  if (!host || !progress) return;

  const groups = [
    { key: "talk", label: "对白与通知", types: ["message", "privateMessage", "system", "time", "timestamp"] },
    { key: "visual", label: "画面素材", types: ["image", "sticker", "video", "viewMedia"] },
    { key: "voice", label: "角色语音", types: ["voice"] },
    { key: "sfx", label: "提示音", types: ["sfx"] },
    { key: "ambience", label: "环境声", types: ["ambience"] },
    { key: "bgm", label: "背景音乐", types: ["bgm"] },
  ];
  const groupByType = new Map(groups.flatMap(group => group.types.map(type => [type, group.key])));
  const loopTypes = new Set(["bgm", "ambience"]);
  const tickSteps = [0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1200, 3600];

  function element(tag, className, content) {
    const result = document.createElement(tag);
    if (className) result.className = className;
    if (content !== undefined) result.textContent = content;
    return result;
  }

  const scroll = element("div", "timeline-scroll");
  const surface = element("div", "timeline-surface");
  const axisRow = element("div", "timeline-row timeline-axis-row");
  const axisLabel = element("div", "timeline-label timeline-axis-label", "时间");
  const ruler = element("div", "timeline-field timeline-ruler");
  ruler.dataset.timelineSeek = "";
  ruler.setAttribute("aria-hidden", "true");
  axisRow.append(axisLabel, ruler);
  surface.append(axisRow);

  const lanes = new Map();
  for (const group of groups) {
    const row = element("div", "timeline-row timeline-lane");
    row.dataset.lane = group.key;
    const name = element("div", "timeline-label timeline-lane-label");
    const marker = element("span", "timeline-lane-color");
    marker.setAttribute("aria-hidden", "true");
    name.append(marker, element("span", "", group.label));
    const field = element("div", "timeline-field");
    field.dataset.timelineSeek = "";
    lanes.set(group.key, field);
    row.append(name, field);
    surface.append(row);
  }

  const overlay = element("div", "timeline-playhead-area");
  overlay.setAttribute("aria-hidden", "true");
  const playhead = element("div", "timeline-playhead");
  overlay.append(playhead);
  surface.append(overlay);
  scroll.append(surface);
  host.append(scroll);

  let duration = 0;
  let position = 0;
  let trackWidth = 0;
  let labelWidth = 0;

  function timeText(value, fractional = false) {
    const seconds = Math.max(0, value);
    const whole = Math.floor(seconds + 0.00001);
    const base = String(Math.floor(whole / 60)).padStart(2, "0") + ":" +
      String(whole % 60).padStart(2, "0");
    return fractional && Math.abs(seconds - whole) > 0.001 ? base + "." +
      String(Math.round((seconds - whole) * 10)) : base;
  }

  function drawRuler() {
    const label = Number.parseFloat(getComputedStyle(surface).getPropertyValue("--timeline-label-width"));
    const width = Math.max(120, scroll.clientWidth - label, Math.min(90000, duration * 43));
    if (width === trackWidth && label === labelWidth && ruler.dataset.duration === String(duration)) return;
    trackWidth = width;
    labelWidth = label;
    surface.style.width = width + label + "px";
    ruler.dataset.duration = String(duration);

    const fragment = document.createDocumentFragment();
    const idealStep = duration > 0 ? 72 * duration / width : 1;
    const step = tickSteps.find(value => value >= idealStep) || tickSteps.at(-1);
    surface.style.setProperty("--timeline-grid-step", (duration ? step * width / duration : 72) + "px");
    for (let index = 0; index <= Math.floor(duration / step); index++) {
      const at = index * step;
      const x = duration ? at / duration * width : 0;
      if (index > 0 && width - x < 42) break;
      const tick = element("span", "timeline-tick", timeText(at, step < 1));
      tick.style.left = x + "px";
      fragment.append(tick);
    }
    ruler.replaceChildren(fragment);
  }

  function clipLabel(event, assets) {
    if (event.type === "message") return event.speaker + " · " + (event.caption || event.text);
    if (event.type === "privateMessage") {
      const direction = event.recipient ? "私信回复 · " + event.recipient : "私信 · " + event.speaker;
      return direction + " · " + (event.caption || event.text);
    }
    if (event.type === "time") return "时钟 " + event.text;
    if (event.type === "timestamp") return "时间分隔 " + event.text;
    if (event.type === "system") return event.text;
    if (event.type === "sticker") return "表情 " + (event.caption || event.text);
    if (event.type === "image") return assets?.get(event.text)?.name || "图片";
    if (event.type === "viewMedia") {
      const action = event.target?.type === "video" ? "查看视频" : "查看图片";
      return [action, event.speaker, event.text].filter(Boolean).join(" · ");
    }
    return event.media?.name || "";
  }

  function eventSeekTime(event) {
    const start = Math.ceil((event.typingStart ?? event.at) * 100) / 100;
    if (event.type === "viewMedia") {
      const open = Math.ceil(event.openAt * 100) / 100;
      if (open < event.at + event.duration) return open;
    }
    return start;
  }

  function collectClips(model) {
    const clips = [];
    const nextLoop = new Map();
    let nextVisual = duration;
    let nextViewer = duration;
    for (let index = model.events.length - 1; index >= 0; index--) {
      const event = model.events[index];
      const lane = groupByType.get(event.type);
      if (!lane || !Number.isFinite(event.at)) continue;
      const opensViewer = event.type === "viewMedia";
      const start = opensViewer ? event.at : (event.typingStart ?? event.at);
      let end;
      if (opensViewer) {
        end = start + event.duration;
        nextViewer = start;
      } else if (loopTypes.has(event.type)) {
        end = nextLoop.get(event.type) ?? duration;
        nextLoop.set(event.type, event.at);
        if (!event.media) continue;
      } else if (event.media) {
        const mediaDuration = event.media.duration;
        end = event.at + (lane === "visual" ? (event.duration ?? mediaDuration) : mediaDuration);
      } else if (event.type === "time") {
        end = event.at + 0.18;
      } else if (event.type === "timestamp" || event.type === "privateMessage") {
        end = event.at + (event.duration || 1);
      } else {
        end = nextVisual;
      }
      if (lane === "visual" && !opensViewer) end = Math.min(end, nextViewer);
      if (!opensViewer && (lane === "visual" || lane === "voice" || ["message", "system", "timestamp"].includes(event.type))) {
        nextVisual = start;
      }
      const label = clipLabel(event, model.assets);
      if (!label) continue;
      const seekTo = eventSeekTime(event);
      clips.push({
        lane, label, at: start, seekTo, line: event.line, type: event.type,
        end: Math.min(duration, Math.max(start + 0.06, end)),
      });
    }
    return clips.reverse();
  }

  function update(model) {
    duration = Number.isFinite(model?.duration) ? Math.max(0, model.duration) : 0;
    drawRuler();

    const fragments = new Map(groups.map(({ key }) => [key, document.createDocumentFragment()]));
    if (duration > 0) {
      for (const clip of collectClips(model)) {
        const control = element("button", "timeline-clip", clip.label);
        control.type = "button";
        control.dataset.seekTo = String(clip.seekTo);
        if (clip.type === "time") control.dataset.timeMarker = "";
        if (clip.lane === "talk" && Number.isInteger(clip.line) && clip.line > 0) {
          control.dataset.scriptLine = String(clip.line);
        }
        control.title = clip.label + " · " + timeText(clip.at);
        control.setAttribute("aria-label", "定位到 " + timeText(clip.at) + " " + clip.label);
        control.style.left = clip.at / duration * 100 + "%";
        control.style.width = (clip.end - clip.at) / duration * 100 + "%";
        fragments.get(clip.lane).append(control);
      }
    } else {
      fragments.get("talk").append(element("span", "timeline-empty", "写下对白或插入素材后，可在这里定位。"));
    }
    for (const [key, field] of lanes) field.replaceChildren(fragments.get(key));
    setTime(Math.min(position, duration));
  }

  function setTime(value) {
    position = duration ? Math.min(duration, Math.max(0, value)) : 0;
    playhead.style.left = (duration ? position / duration * 100 : 0) + "%";
    playhead.hidden = duration <= 0;
    if (play?.getAttribute("aria-pressed") === "true") revealPlayhead();
  }

  function revealPlayhead() {
    if (!trackWidth || !duration) return;
    const x = labelWidth + position / duration * trackWidth;
    const left = scroll.scrollLeft + labelWidth;
    const right = scroll.scrollLeft + scroll.clientWidth;
    if (x > right - 26) scroll.scrollLeft = x - scroll.clientWidth + 48;
    else if (x < left) scroll.scrollLeft = x - labelWidth;
  }

  function seek(time, reveal = false) {
    if (!duration || !Number.isFinite(time)) return;
    progress.value = String(Math.max(0, Math.min(duration, time)));
    progress.dispatchEvent(new Event("input", { bubbles: true }));
    if (reveal) revealPlayhead();
  }

  surface.addEventListener("click", (event) => {
    const clip = event.target.closest(".timeline-clip[data-seek-to]");
    if (clip) {
      const { seekTo, scriptLine } = clip.dataset;
      seek(Number(seekTo));
      if (scriptLine) {
        document.dispatchEvent(new CustomEvent("mujian:script-line", { detail: { line: Number(scriptLine) } }));
      }
      return;
    }
    const field = event.target.closest("[data-timeline-seek]");
    if (!field) return;
    const bounds = field.getBoundingClientRect();
    seek((event.clientX - bounds.left) / bounds.width * duration);
  });

  new ResizeObserver(drawRuler).observe(scroll);
  window.MujianTimeline = { update, setTime, eventSeekTime, seek };
})();

