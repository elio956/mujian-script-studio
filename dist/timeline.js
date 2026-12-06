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
  const resizeReadout = element("output", "timeline-resize-readout");
  resizeReadout.hidden = true;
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
  host.append(scroll, resizeReadout);

  let duration = 0;
  let position = 0;
  let trackWidth = 0;
  let labelWidth = 0;
  const resizeHandles = new WeakMap();
  let resize;
  let resizeClick;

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
      const loopEnd = loopTypes.has(event.type) ? (nextLoop.get(event.type) ?? duration) : undefined;
      if (loopEnd !== undefined) {
        nextLoop.set(event.type, event.at);
        if (!event.media) continue;
      }
      const opensViewer = event.type === "viewMedia";
      const start = opensViewer ? event.at : (event.typingStart ?? event.at);
      const clipDuration = event.clipDuration ?? (opensViewer || event.trim ? event.duration : undefined);
      const hasExplicitEnd = Number.isFinite(clipDuration);
      const trim = hasExplicitEnd ? event.trim : undefined;
      let end;
      if (hasExplicitEnd) {
        end = event.at + clipDuration;
      } else if (loopEnd !== undefined) {
        end = loopEnd;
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
      if (opensViewer) nextViewer = start;
      else if (lane === "visual" && !hasExplicitEnd) end = Math.min(end, nextViewer);
      if (!opensViewer && (lane === "visual" || lane === "voice" || ["message", "system", "timestamp"].includes(event.type))) {
        nextVisual = start;
      }
      const label = clipLabel(event, model.assets);
      if (!label) continue;
      const seekTo = eventSeekTime(event);
      clips.push({
        lane, label, at: start, seekTo, line: event.line, type: event.type, trim,
        end: Math.min(duration, Math.max(hasExplicitEnd ? start : start + 0.06, end)),
      });
    }
    return clips.reverse();
  }

  function resizeValue(handle, seconds) {
    const description = seconds.toFixed(2) + " 秒";
    handle.setAttribute("aria-valuenow", String(seconds));
    handle.setAttribute("aria-valuetext", description);
    return description;
  }

  function placeResizeHandle(handle, clip, end) {
    const edge = end / duration * 100 + "%";
    // A zero-length clock still shows a 16px marker, with its grip immediately below.
    handle.style.left = clip.type === "time"
      ? `min(100%, max(${edge}, calc(${clip.at / duration * 100}% + 16px)))`
      : edge;
  }

  function makeResizeHandle(clip, button) {
    const { trim, label, line, end, type } = clip;
    if (!trim || !Number.isInteger(line) || line < 1) return null;
    const { seconds, min, max } = trim;
    if (![seconds, min, max].every(Number.isFinite)) return null;
    const low = Math.ceil(min * 100 - 0.000001);
    const high = Math.floor(max * 100 + 0.000001);
    if (high <= low) return null;

    const handle = element("div", "timeline-resize-handle");
    handle.tabIndex = 0;
    handle.dataset.clipResize = String(line);
    if (type === "time") handle.dataset.timeResize = "";
    handle.setAttribute("role", "slider");
    handle.setAttribute("aria-label", label + "的停留时间");
    handle.setAttribute("aria-valuemin", String(Math.min(seconds, low / 100)));
    handle.setAttribute("aria-valuemax", String(Math.max(seconds, high / 100)));
    placeResizeHandle(handle, clip, end);
    handle.title = "停留 " + resizeValue(handle, seconds) + "，拖动调整";
    button.dataset.clipTrimmable = "";
    resizeHandles.set(handle, { clip, button, handle, seconds, low, high });
    return handle;
  }

  function update(model) {
    if (resize) finishResize(false);
    const focusedLine = resizeHandles.get(document.activeElement)?.clip.line;
    let nextFocus;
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
        const fragment = fragments.get(clip.lane);
        fragment.append(control);
        const handle = makeResizeHandle(clip, control);
        if (handle) {
          fragment.append(handle);
          if (clip.line === focusedLine) nextFocus = handle;
        }
      }
    } else {
      fragments.get("talk").append(element("span", "timeline-empty", "写下对白或插入素材后，可在这里定位。"));
    }
    for (const [key, field] of lanes) field.replaceChildren(fragments.get(key));
    nextFocus?.focus({ preventScroll: true });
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

  function boundedSeconds(drag, seconds) {
    return Math.max(drag.low, Math.min(drag.high, Math.round(seconds * 100))) / 100;
  }

  function publishResize(drag, seconds) {
    if (Math.round(drag.seconds * 100) === Math.round(seconds * 100)) return;
    const detail = { line: drag.clip.line, seconds };
    document.dispatchEvent(new CustomEvent("mujian:clip-resize", { detail }));
  }

  function showResize(drag) {
    const { clip, handle, button } = drag;
    const scrollDelta = scroll.scrollLeft - drag.startScroll;
    const delta = (drag.x - drag.startX + scrollDelta) / drag.pixelsPerSecond;
    drag.nextSeconds = boundedSeconds(drag, drag.seconds + delta);
    const end = clip.end + drag.nextSeconds - drag.seconds;
    button.style.width = Math.max(0, end - clip.at) / duration * 100 + "%";
    placeResizeHandle(handle, clip, Math.max(clip.at, end));
    resizeReadout.textContent = "停留 " + resizeValue(handle, drag.nextSeconds);
    resizeReadout.hidden = false;
  }

  function followResizePointer() {
    if (!resize?.started) return;
    const { x, y } = resize;
    const bounds = scroll.getBoundingClientRect();
    if (y >= bounds.top - 24 && y <= bounds.bottom + 24) {
      const before = scroll.scrollLeft;
      if (x > bounds.right - 18) scroll.scrollLeft += 12;
      else if (x < bounds.left + labelWidth + 18) scroll.scrollLeft -= 12;
      if (before !== scroll.scrollLeft) showResize(resize);
    }
    resize.frame = requestAnimationFrame(followResizePointer);
  }

  function moveResize(event) {
    if (resize?.pointerId !== event.pointerId) return;
    resize.x = event.clientX;
    resize.y = event.clientY;
    if (!resize.started) {
      const dx = Math.abs(resize.x - resize.startX);
      const dy = Math.abs(resize.y - resize.startY);
      if (dx < 3 || dx * 2 < dy) return;
      resize.started = true;
      surface.dataset.resizing = "";
      resize.handle.dataset.resizing = "";
      resize.button.dataset.resizing = "";
      resize.frame = requestAnimationFrame(followResizePointer);
    }
    showResize(resize);
  }

  function finishResize(commit) {
    const drag = resize;
    resize = undefined;
    const { clip, handle, button, pointerId, seconds, nextSeconds } = drag;
    cancelAnimationFrame(drag.frame);
    delete surface.dataset.resizing;
    delete handle.dataset.resizing;
    delete button.dataset.resizing;
    resizeReadout.hidden = true;
    placeResizeHandle(handle, clip, clip.end);
    button.style.width = (clip.end - clip.at) / duration * 100 + "%";
    resizeValue(handle, seconds);
    if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId);
    if (commit && drag.started) publishResize(drag, nextSeconds);
  }

  surface.addEventListener("pointerdown", (event) => {
    if (resizeClick === event.pointerId) resizeClick = undefined;
    const target = event.target.closest("[data-clip-resize]");
    const handle = resizeHandles.get(target);
    if (resize || !handle || event.button !== 0 || !event.isPrimary) return;
    const pixelsPerSecond = target.parentElement.getBoundingClientRect().width / duration;
    if (!Number.isFinite(pixelsPerSecond) || pixelsPerSecond <= 0) return;
    resize = {
      ...handle, pointerId: event.pointerId, pixelsPerSecond,
      startX: event.clientX, startY: event.clientY, startScroll: scroll.scrollLeft,
    };
    resizeClick = event.pointerId;
    target.focus({ preventScroll: true });
    target.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  surface.addEventListener("pointermove", moveResize);
  surface.addEventListener("pointerup", (event) => {
    if (resize?.pointerId !== event.pointerId) return;
    moveResize(event);
    finishResize(true);
  });
  function cancelResize(event) {
    if (resize?.pointerId === event.pointerId) finishResize(false);
  }
  surface.addEventListener("pointercancel", cancelResize);
  surface.addEventListener("lostpointercapture", cancelResize);
  scroll.addEventListener("scroll", () => {
    if (resize?.started) showResize(resize);
  }, { passive: true });
  surface.addEventListener("keydown", (event) => {
    const handle = resizeHandles.get(event.target);
    if (!handle) return;
    if (event.key === "Escape" && resize) {
      finishResize(false);
      event.preventDefault();
      return;
    }
    if (resize) return;
    const step = event.shiftKey ? 1 : 0.1;
    let seconds;
    if (event.key === "ArrowLeft" || event.key === "ArrowDown") seconds = handle.seconds - step;
    else if (event.key === "ArrowRight" || event.key === "ArrowUp") seconds = handle.seconds + step;
    else if (event.key === "Home") seconds = handle.low / 100;
    else if (event.key === "End") seconds = handle.high / 100;
    else return;
    event.preventDefault();
    publishResize(handle, boundedSeconds(handle, seconds));
  });

  surface.addEventListener("click", (event) => {
    if (resizeClick !== undefined && event.pointerId === resizeClick) {
      resizeClick = undefined;
      return;
    }
    if (event.target.closest("[data-clip-resize]")) return;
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

  play?.setAttribute("aria-keyshortcuts", "Space");
  document.addEventListener("keydown", (event) => {
    if (event.key !== " " || event.defaultPrevented || event.isComposing ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        !play || play.matches(":disabled, [aria-disabled='true']") || play.closest("[inert]") ||
        document.querySelector("dialog[open]")) return;

    const target = event.composedPath().find((item) => item instanceof Element);
    if (target?.isContentEditable ||
        target?.closest("input, textarea, select, button:not(.timeline-clip), a[href], summary, audio[controls], video[controls], " +
          "[role='button'], [role='slider'], [role='menuitem'], [role='dialog']")) return;

    event.preventDefault();
    if (!event.repeat) play.click();
  });

  new ResizeObserver(drawRuler).observe(scroll);
  window.MujianTimeline = { update, setTime, eventSeekTime, seek };
})();

