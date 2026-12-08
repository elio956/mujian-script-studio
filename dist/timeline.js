(() => {
  "use strict";

  const host = document.getElementById("timeline-tracks");
  const progress = document.getElementById("preview-progress");
  const play = document.getElementById("play-preview");
  const clipAudioButton = document.getElementById("clip-audio-settings");
  const deleteAudioButton = document.getElementById("delete-audio-clip");
  const fullscreenButton = document.getElementById("fullscreen-picture-settings");
  if (!host || !progress) return;

  const groups = [
    { key: "fullscreen", label: "全屏图片", types: ["fullscreen"] },
    { key: "talk", label: "对白与通知", types: ["message", "privateMessage", "notificationAction", "clearChat", "system", "time", "timestamp"] },
    { key: "visual", label: "画面素材", types: ["image", "sticker", "video", "viewMedia"] },
    { key: "voice", label: "角色语音", types: ["voice"] },
    { key: "sfx", label: "提示音", types: ["sfx"] },
    { key: "ambience", label: "环境声", types: ["ambience"] },
    { key: "song", label: "歌曲", types: ["song"] },
    { key: "bgm", label: "背景音乐", types: ["bgm"] },
  ];
  const groupByType = new Map(groups.flatMap(group => group.types.map(type => [type, group.key])));
  const loopTypes = new Set(["bgm", "song", "ambience"]);
  const audioTypes = new Set(["voice", "sfx", "ambience", "bgm", "song"]);
  const assetDragType = "application/x-mujian-timeline-asset";
  const audioClipboardType = "application/x-mujian-audio-clip";
  const assetLane = new Map([
    ["images", "visual"], ["stickers", "visual"], ["video", "visual"], ["fullscreen", "fullscreen"],
    ["voice", "voice"], ["sfx", "sfx"], ["ambience", "ambience"], ["bgm", "bgm"], ["song", "song"],
  ]);
  const clipRowHeight = 28;
  const markerWidth = 16;
  const clearMarkerWidth = 34;
  const placementWidth = 18;
  const audioClipWidth = 26;
  const playheadSnapDistance = 6;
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
  const placementMenu = element("div", "timeline-placement-menu");
  const editClip = element("button");
  editClip.type = "button";
  const removePlacement = element("button", "", "删除片段");
  removePlacement.type = "button";
  placementMenu.append(editClip, removePlacement);
  placementMenu.hidden = true;
  host.append(scroll, resizeReadout, placementMenu);

  let duration = 0;
  let currentModel;
  let position = 0;
  let trackWidth = 0;
  let labelWidth = 0;
  const resizeHandles = new WeakMap();
  const clipControls = new WeakMap();
  let selectedClip;
  let resize;
  let resizeClick;
  let moving;
  let moveClick;
  let dropField;
  let menuPlacement;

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
    if (event.placementId) return event.media?.name || assets?.get(event.text)?.name || event.caption || event.text;
    if (event.type === "message") return event.speaker + " · " + (event.caption || event.text);
    if (event.type === "privateMessage") {
      const direction = event.recipient ? "私信回复 · " + event.recipient
        : (event.notificationCenter ? "通知中心私信 · " : "私信 · ") + event.speaker;
      return direction + " · " + (event.caption || event.text);
    }
    if (event.type === "time") return "时钟 " + event.text;
    if (event.type === "timestamp") return "时间分隔 " + event.text;
    if (event.type === "clearChat") return event.privateContact ? event.text + " · " + event.privateContact : event.text;
    if (event.type === "system" || event.type === "notificationAction") return event.text;
    if (event.type === "sticker") return "表情 " + (event.caption || event.text);
    if (event.type === "image") return assets?.get(event.text)?.name || "图片";
    if (event.type === "viewMedia") {
      const kind = event.target?.privateAttachment?.type ?? event.target?.type;
      const action = kind === "video" ? "查看视频" : "查看图片";
      return [action, event.speaker, event.text].filter(Boolean).join(" · ");
    }
    return event.media?.name || "";
  }

  function eventSeekTime(event) {
    const start = Math.ceil((event.typingStart ?? event.at) * 100) / 100;
    if (event.type === "notificationAction") return Math.ceil(event.settledAt * 100) / 100;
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
    const events = model.events.concat(model.fullscreenPictures ?? []);
    for (let index = events.length - 1; index >= 0; index--) {
      const event = events[index];
      const lane = groupByType.get(event.type);
      if (!lane || !Number.isFinite(event.at)) continue;
      if (event.placementId) {
        const label = clipLabel(event, model.assets);
        const length = event.clipDuration ?? event.duration;
        if (label && Number.isFinite(length) && length > 0) {
          const seekTo = event.type === "fullscreen"
            ? event.at + Math.min(event.fades.fadeIn, length - 0.01) : event.at;
          clips.push({
            lane, label, at: event.at, seekTo, type: event.type, trim: event.trim,
            end: Math.min(duration, event.at + length), placementId: event.placementId, event,
          });
        }
        continue;
      }
      const loopEnd = loopTypes.has(event.type) ? (nextLoop.get(event.type) ?? duration) : undefined;
      if (loopEnd !== undefined) {
        nextLoop.set(event.type, event.at);
        if (!event.media) continue;
      }
      const opensViewer = event.type === "viewMedia";
      const start = opensViewer ? event.at : (event.typingStart ?? event.at);
      const clipDuration = event.clipDuration ??
        (opensViewer || event.trim || event.type === "notificationAction" || event.type === "clearChat" ? event.duration : undefined);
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
        end: Math.min(duration, Math.max(hasExplicitEnd ? start : start + 0.06, end)), event,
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

  function canMix(clip) {
    return clip?.event?.media && audioTypes.has(clip.type) && clip.end > clip.at;
  }

  function minimumClipWidth(clip) {
    if (canMix(clip)) return audioClipWidth;
    if (clip.type === "time") return markerWidth;
    if (clip.type === "clearChat") return clearMarkerWidth;
    return clip.placementId ? placementWidth : 0;
  }

  function placeResizeHandle(handle, clip, end, start = clip.at) {
    const edge = end / duration * 100 + "%";
    const minimum = minimumClipWidth(clip);
    handle.style.left = minimum
      ? `min(100%, max(${edge}, calc(${start / duration * 100}% + ${minimum}px)))`
      : edge;
  }

  function makeResizeHandle(clip, button) {
    const { trim, label, line, end, type, placementId } = clip;
    if (!trim || (!placementId && (!Number.isInteger(line) || line < 1))) return null;
    const { seconds, min, max } = trim;
    if (![seconds, min, max].every(Number.isFinite)) return null;
    const low = Math.ceil(min * 100 - 0.000001);
    const high = Math.floor(max * 100 + 0.000001);
    if (high <= low) return null;

    const handle = element("div", "timeline-resize-handle");
    handle.tabIndex = 0;
    handle.dataset.clipResize = placementId || String(line);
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

  function pack(clips) {
    const rows = [];
    for (const clip of clips.sort((left, right) => left.at - right.at)) {
      const minimumWidth = minimumClipWidth(clip) || 6;
      const end = Math.max(clip.end, clip.at + minimumWidth / trackWidth * duration);
      const available = rows.findIndex((row) => row.end <= clip.at + 0.000001);
      if (available < 0) rows.push({ end, clips: [clip] });
      else {
        rows[available].clips.push(clip);
        rows[available].end = end;
      }
    }
    return rows;
  }

  function clipKey(clip) {
    return clip.placementId ? `placement:${clip.placementId}` : `line:${clip.line}:${clip.type}`;
  }

  function drawClip(fragment, clip, rowOffset, focused) {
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
    control.style.width = Math.max(0, clip.end - clip.at) / duration * 100 + "%";
    if (clip.type === "clearChat") control.style.minInlineSize = `${clearMarkerWidth}px`;
    control.style.setProperty("--timeline-row-offset", rowOffset + "px");
    fragment.append(control);
    const handle = makeResizeHandle(clip, control);
    if (handle) {
      handle.style.setProperty("--timeline-row-offset", rowOffset + "px");
      fragment.append(handle);
    }
    if (clip.placementId) {
      control.dataset.placementId = clip.placementId;
      control.setAttribute("aria-keyshortcuts", "Backspace Delete");
      control.title += " · 可拖动，按退格键（←）、Delete 或右键删除";
    }
    if (canMix(clip)) {
      control.dataset.audioClip = clipKey(clip);
      control.style.minWidth = audioClipWidth + "px";
      control.title += " · 右键设置片段音量、淡入和淡出，Ctrl+C 复制";
      const removeKeys = clip.placementId ? "Backspace Delete " : "";
      control.setAttribute("aria-keyshortcuts", removeKeys + "Control+C Meta+C");
    }
    if (clip.type === "fullscreen") {
      control.dataset.fullscreenClip = clipKey(clip);
      control.title += " · 双击或右键打开画面设置";
    }
    if (clip.placementId || canMix(clip)) clipControls.set(control, { clip, button: control, handle });
    if (focused && clipKey(clip) === clipKey(focused.clip)) return focused.grip ? handle : control;
  }

  function update(model) {
    currentModel = model;
    if (resize) finishResize(false);
    if (moving) finishMove(false);
    closePlacementMenu();
    const active = document.activeElement;
    const grip = resizeHandles.get(active);
    const focused = grip ? { clip: grip.clip, grip: true } : clipControls.get(active);
    const selectedKey = selectedClip && clipKey(selectedClip.clip);
    let nextFocus;
    duration = Number.isFinite(model?.duration) ? Math.max(0, model.duration) : 0;
    drawRuler();

    const clipsByLane = new Map(groups.map(({ key }) => [key, []]));
    if (duration > 0) for (const clip of collectClips(model)) clipsByLane.get(clip.lane).push(clip);
    for (const [key, field] of lanes) {
      const clips = clipsByLane.get(key);
      const clockRows = pack(clips.filter((clip) => clip.type === "time"));
      const mainRows = pack(clips.filter((clip) => clip.type !== "time"));
      const fragment = document.createDocumentFragment();
      let rowOffset = 0;
      for (const row of clockRows) {
        for (const clip of row.clips) nextFocus = drawClip(fragment, clip, rowOffset, focused) ?? nextFocus;
        rowOffset += row.clips.some((clip) => clip.trim) ? 22 : 12;
      }
      for (const row of mainRows) {
        for (const clip of row.clips) nextFocus = drawClip(fragment, clip, rowOffset, focused) ?? nextFocus;
        rowOffset += clipRowHeight;
      }
      field.style.minHeight = Math.max(clipRowHeight, rowOffset) + "px";
      if (key === "talk" && !duration) {
        fragment.append(element("span", "timeline-empty", "写下对白或插入素材后，可在这里定位。"));
      }
      field.replaceChildren(fragment);
    }
    const key = selectedKey && CSS.escape(selectedKey);
    const nextSelection = key && surface.querySelector(`[data-audio-clip="${key}"], [data-fullscreen-clip="${key}"]`);
    selectSettingsClip(clipControls.get(nextSelection));
    nextFocus?.focus({ preventScroll: true });
    setTime(Math.min(position, duration));
  }

  function setTime(value) {
    position = duration ? Math.min(duration, Math.max(0, value)) : 0;
    playhead.style.left = (duration ? position / duration * 100 : 0) + "%";
    playhead.hidden = duration <= 0;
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

  function emit(name, detail) {
    document.dispatchEvent(new CustomEvent(`mujian:${name}`, { detail }));
  }

  function publishResize(drag, seconds) {
    if (Math.round(drag.seconds * 100) === Math.round(seconds * 100)) return;
    const { line, placementId } = drag.clip;
    emit("clip-resize", placementId ? { placementId, seconds } : { line, seconds });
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

  function scrollForPointer(x, y) {
    const bounds = scroll.getBoundingClientRect();
    if (y < bounds.top - 24 || y > bounds.bottom + 24) return false;
    const before = scroll.scrollLeft;
    if (x > bounds.right - 18) scroll.scrollLeft += 12;
    else if (x < bounds.left + labelWidth + 18) scroll.scrollLeft -= 12;
    return before !== scroll.scrollLeft;
  }

  function followResizePointer() {
    if (!resize?.started) return;
    if (scrollForPointer(resize.x, resize.y)) showResize(resize);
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

  function roundedTime(seconds) {
    return Math.max(0, Math.min(duration, Math.round(seconds * 100) / 100));
  }

  function positionPlacement({ clip, button, handle }, at) {
    button.style.left = at / duration * 100 + "%";
    if (handle) placeResizeHandle(handle, clip, clip.end + at - clip.at, at);
  }

  function showMove(drag) {
    const delta = (drag.x - drag.startX + scroll.scrollLeft - drag.startScroll) / drag.pixelsPerSecond;
    drag.at = roundedTime(drag.clip.at + delta);
    positionPlacement(drag, drag.at);
    resizeReadout.textContent = "位置 " + drag.at.toFixed(2) + " 秒";
    resizeReadout.hidden = false;
  }

  function followMovePointer() {
    if (!moving?.started) return;
    if (scrollForPointer(moving.x, moving.y)) showMove(moving);
    moving.frame = requestAnimationFrame(followMovePointer);
  }

  function movePlacement(event) {
    if (moving?.pointerId !== event.pointerId) return;
    moving.x = event.clientX;
    moving.y = event.clientY;
    if (!moving.started) {
      const dx = Math.abs(moving.x - moving.startX);
      const dy = Math.abs(moving.y - moving.startY);
      if (dx < 4 || dx * 2 < dy) return;
      moving.started = true;
      surface.dataset.moving = "";
      moving.button.dataset.moving = "";
      moving.frame = requestAnimationFrame(followMovePointer);
    }
    showMove(moving);
  }

  function finishMove(commit) {
    const drag = moving;
    moving = undefined;
    cancelAnimationFrame(drag.frame);
    delete surface.dataset.moving;
    delete drag.button.dataset.moving;
    resizeReadout.hidden = true;
    positionPlacement(drag, drag.clip.at);
    if (drag.button.hasPointerCapture(drag.pointerId)) drag.button.releasePointerCapture(drag.pointerId);
    if (drag.started) moveClick = drag.pointerId;
    if (commit && drag.started && Math.abs(drag.at - drag.clip.at) >= 0.009) {
      emit("asset-move", { placementId: drag.clip.placementId, at: drag.at });
    }
  }

  surface.addEventListener("pointerdown", (event) => {
    if (resizeClick === event.pointerId) resizeClick = undefined;
    if (moveClick === event.pointerId) moveClick = undefined;
    if (resize || moving || event.button !== 0 || !event.isPrimary || !duration) return;
    const target = event.target.closest("[data-clip-resize]");
    const placement = event.target.closest(".timeline-clip[data-placement-id]");
    const item = resizeHandles.get(target) ?? clipControls.get(placement);
    const control = target ?? placement;
    if (!item || !control) return;
    const pixelsPerSecond = control.parentElement.getBoundingClientRect().width / duration;
    if (!Number.isFinite(pixelsPerSecond) || pixelsPerSecond <= 0) return;
    const drag = {
      ...item, pointerId: event.pointerId, pixelsPerSecond,
      startX: event.clientX, startY: event.clientY, startScroll: scroll.scrollLeft,
    };
    control.focus({ preventScroll: true });
    control.setPointerCapture(event.pointerId);
    if (target) {
      resize = drag;
      resizeClick = event.pointerId;
      event.preventDefault();
    } else {
      moving = drag;
    }
  });
  surface.addEventListener("pointermove", (event) => {
    if (resize) moveResize(event);
    else if (moving) movePlacement(event);
  });
  surface.addEventListener("pointerup", (event) => {
    if (resize?.pointerId === event.pointerId) {
      moveResize(event);
      finishResize(true);
    } else if (moving?.pointerId === event.pointerId) {
      movePlacement(event);
      finishMove(true);
    }
  });
  function cancelDrag(event) {
    if (resize?.pointerId === event.pointerId) finishResize(false);
    if (moving?.pointerId === event.pointerId) finishMove(false);
  }
  surface.addEventListener("pointercancel", cancelDrag);
  surface.addEventListener("lostpointercapture", cancelDrag);
  scroll.addEventListener("scroll", () => {
    if (resize?.started) showResize(resize);
    if (moving?.started) showMove(moving);
    closePlacementMenu();
  }, { passive: true });
  scroll.addEventListener("wheel", (event) => {
    if (event.ctrlKey || event.metaKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
    const scale = event.deltaMode === 1 ? clipRowHeight : event.deltaMode === 2 ? scroll.clientWidth : 1;
    const before = scroll.scrollLeft;
    scroll.scrollLeft += event.deltaY * scale;
    if (scroll.scrollLeft !== before) event.preventDefault();
  }, { passive: false });
  surface.addEventListener("keydown", (event) => {
    const handle = resizeHandles.get(event.target);
    if (event.key === "Escape" && (resize || moving)) {
      if (resize) finishResize(false);
      else finishMove(false);
      event.preventDefault();
      return;
    }
    if (resize || moving) return;
    const placement = handle ?? clipControls.get(event.target);
    if ((event.key === "Backspace" || event.key === "Delete") && placement?.clip.placementId && !event.isComposing) {
      event.preventDefault();
      if (!event.repeat) emit("asset-remove", { placementId: placement.clip.placementId });
      return;
    }
    if (!handle) return;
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
    if ((resizeClick !== undefined && event.pointerId === resizeClick) ||
        (moveClick !== undefined && event.pointerId === moveClick)) {
      resizeClick = undefined;
      moveClick = undefined;
      return;
    }
    if (event.target.closest("[data-clip-resize]")) return;
    const clip = event.target.closest(".timeline-clip[data-seek-to]");
    selectSettingsClip(clipControls.get(clip));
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

  function selectSettingsClip(item) {
    const selected = canMix(item?.clip) || item?.clip.type === "fullscreen" ? item : undefined;
    if (selectedClip?.button === selected?.button) return;
    selectedClip?.button.removeAttribute("aria-current");
    selectedClip = selected;
    if (clipAudioButton) clipAudioButton.disabled = !canMix(selected?.clip);
    if (deleteAudioButton) deleteAudioButton.disabled = !canMix(selected?.clip);
    if (fullscreenButton) fullscreenButton.hidden = selected?.clip.type !== "fullscreen";
    selected?.button.setAttribute("aria-current", "true");
  }

  function selectPlacement(id) {
    const button = surface.querySelector(`[data-placement-id="${CSS.escape(id)}"]`);
    selectSettingsClip(clipControls.get(button));
    button?.focus({ preventScroll: true });
  }

  function openClipSettings(item, trigger) {
    if (canMix(item?.clip)) {
      emit("clip-audio", { placementId: item.clip.placementId, line: item.clip.line, trigger });
    } else if (item?.clip.type === "fullscreen") {
      emit("fullscreen-picture", { placementId: item.clip.placementId, trigger });
    }
  }

  clipAudioButton?.addEventListener("click", () => openClipSettings(selectedClip, clipAudioButton));
  deleteAudioButton?.addEventListener("click", () => removeClip(selectedClip));
  fullscreenButton?.addEventListener("click", () => openClipSettings(selectedClip, fullscreenButton));
  function clipboardTarget(event) {
    const target = event.target instanceof Element ? event.target : document.activeElement;
    if (event.defaultPrevented || host.closest("[inert]") || document.querySelector("dialog[open]") ||
        target?.isContentEditable || (target !== progress && target?.closest("input, textarea, select"))) return;
    return target;
  }

  document.addEventListener("copy", (event) => {
    const target = clipboardTarget(event);
    const clip = selectedClip?.clip;
    if (!target || !host.contains(target) || !canMix(clip) || !event.clipboardData ||
        window.getSelection()?.isCollapsed === false) return;
    const { media, mix, clipDuration } = clip.event;
    event.clipboardData.setData(audioClipboardType, JSON.stringify({
      category: clip.type, assetId: media.id, duration: clipDuration ?? clip.end - clip.at, mix,
    }));
    event.preventDefault();
  });

  document.addEventListener("paste", (event) => {
    if (!clipboardTarget(event)) return;
    const payload = event.clipboardData?.getData(audioClipboardType);
    if (!payload) return;
    let clip;
    try { clip = JSON.parse(payload); } catch { return; }
    if (!audioTypes.has(clip?.category)) return;
    event.preventDefault();
    emit("audio-paste", { ...clip, at: position });
  });

  surface.addEventListener("dblclick", (event) => {
    const button = event.target.closest("[data-fullscreen-clip]");
    if (button) openClipSettings(clipControls.get(button), button);
  });

  function closePlacementMenu(restoreFocus = false) {
    if (!menuPlacement) return;
    const { button } = menuPlacement;
    menuPlacement = undefined;
    placementMenu.hidden = true;
    if (restoreFocus && button.isConnected) button.focus({ preventScroll: true });
  }

  surface.addEventListener("contextmenu", (event) => {
    const target = event.target.closest(".timeline-clip, [data-clip-resize]");
    const item = clipControls.get(target) ?? resizeHandles.get(target);
    const hasAudio = canMix(item?.clip);
    const hasSettings = hasAudio || item?.clip.type === "fullscreen";
    if (!item?.clip.placementId && !hasAudio) return;
    event.preventDefault();
    selectSettingsClip(item);
    menuPlacement = item;
    editClip.hidden = !hasSettings;
    editClip.textContent = hasAudio ? "片段音量" : "画面设置";
    removePlacement.hidden = !item.clip.placementId && !hasAudio;
    placementMenu.hidden = false;
    const hostBounds = host.getBoundingClientRect();
    const targetBounds = target.getBoundingClientRect();
    const x = event.clientX || targetBounds.left;
    const y = event.clientY || targetBounds.bottom;
    placementMenu.style.left = Math.max(4, Math.min(hostBounds.width - placementMenu.offsetWidth - 4, x - hostBounds.left)) + "px";
    placementMenu.style.top = Math.max(4, Math.min(hostBounds.height - placementMenu.offsetHeight - 4, y - hostBounds.top)) + "px";
    (hasSettings ? editClip : removePlacement).focus({ preventScroll: true });
  });
  editClip.addEventListener("click", () => {
    const item = menuPlacement;
    closePlacementMenu(true);
    openClipSettings(item, item?.button);
  });
  removePlacement.addEventListener("click", () => {
    const item = menuPlacement;
    closePlacementMenu();
    removeClip(item);
  });
  function removeClip(item) {
    const clip = item?.clip;
    if (clip?.placementId || canMix(clip)) emit("asset-remove", { placementId: clip.placementId, line: clip.line });
  }
  placementMenu.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    closePlacementMenu(true);
  });
  placementMenu.addEventListener("focusout", (event) => {
    if (!placementMenu.contains(event.relatedTarget)) closePlacementMenu();
  });
  document.addEventListener("pointerdown", (event) => {
    if (!placementMenu.contains(event.target)) closePlacementMenu();
  });

  function setDropField(field, offset = 0) {
    if (dropField !== field) dropField?.removeAttribute("data-asset-drop");
    dropField = field;
    if (field) {
      field.dataset.assetDrop = "";
      field.style.setProperty("--asset-drop-position", offset + "%");
    }
  }

  function dropTime(field, clientX) {
    const { left, width } = field.getBoundingClientRect();
    if (!duration || width <= 0) return 0;
    const x = clientX - left;
    const playheadX = position / duration * width;
    return Math.abs(x - playheadX) <= playheadSnapDistance ? position : roundedTime(x / width * duration);
  }

  function assetDropTarget(event) {
    const field = event.target.closest(".timeline-lane .timeline-field");
    const lane = field?.parentElement.dataset.lane;
    return event.dataTransfer?.types.includes(assetDragType) && lane !== "talk" ? field : null;
  }

  surface.addEventListener("dragover", (event) => {
    const field = assetDropTarget(event);
    if (field) scrollForPointer(event.clientX, event.clientY);
    setDropField(field, field && duration ? dropTime(field, event.clientX) / duration * 100 : 0);
    if (!field) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  });
  surface.addEventListener("dragleave", (event) => {
    if (!surface.contains(event.relatedTarget)) setDropField(null);
  });
  document.addEventListener("dragend", () => setDropField(null));
  surface.addEventListener("drop", (event) => {
    const field = assetDropTarget(event);
    setDropField(null);
    if (!field) return;
    event.preventDefault();
    let asset;
    try { asset = JSON.parse(event.dataTransfer.getData(assetDragType)); } catch { return; }
    const lane = field.parentElement.dataset.lane;
    const category = lane === "fullscreen" && asset?.category === "images" ? "fullscreen" : asset?.category;
    const id = asset?.id;
    if (typeof id !== "string" || !id || assetLane.get(category) !== lane) return;
    const at = dropTime(field, event.clientX);
    emit("asset-drop", { category, id, at });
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

  new ResizeObserver(() => {
    const before = trackWidth;
    drawRuler();
    if (currentModel && trackWidth !== before && !resize && !moving) update(currentModel);
  }).observe(scroll);
  window.MujianTimeline = { update, setTime, eventSeekTime, seek, selectPlacement };
})();

