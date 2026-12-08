(() => {
  const DOUBLE_TAP_WINDOW = 450;
  const DOUBLE_TAP_DISTANCE = 24;

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function fitImage(image, width, height) {
    if (!image.naturalWidth || !image.naturalHeight || !width || !height) return null;
    const fit = Math.min(width / image.naturalWidth, height / image.naturalHeight);
    const fittedWidth = image.naturalWidth * fit;
    const fittedHeight = image.naturalHeight * fit;
    return {
      x: (width - fittedWidth) / 2,
      y: (height - fittedHeight) / 2,
      width: fittedWidth,
      height: fittedHeight,
    };
  }

  function ease(elapsed, duration) {
    if (elapsed < 0) return 0;
    if (duration <= 0) return 1;
    const t = clamp(elapsed / duration, 0, 1);
    return t * t * (3 - 2 * t);
  }

  function zoomProgress(elapsed, zoom) {
    const start = Math.max(0, zoom.offset ?? 0);
    const duration = Math.max(0, zoom.duration ?? 0);
    if (Number.isFinite(zoom.returnAt)) {
      const returnAt = Math.max(start + duration, zoom.returnAt);
      if (elapsed >= returnAt) return 1 - ease(elapsed - returnAt, zoom.returnDuration ?? duration);
    }
    return ease(elapsed - start, duration);
  }

  function translationForFocus(origin, length, viewportLength, focus, scale) {
    const scaledLength = length * scale;
    const gap = viewportLength - scaledLength;
    // Progressively shift toward the focus even if this axis still fits inside the screen.
    const position = gap >= 0
      ? clamp(gap / 2 + (0.5 - focus) * (scaledLength - length), 0, gap)
      : clamp(viewportLength / 2 - focus * scaledLength, gap, 0);
    return position - origin * scale;
  }

  function create(screen, { onClose, connectVideoAudio } = {}) {
    const document = screen.ownerDocument;
    const viewer = document.createElement("section");
    viewer.className = "phone-media-viewer";
    viewer.setAttribute("role", "dialog");
    viewer.hidden = true;

    const stage = document.createElement("div");
    stage.className = "phone-media-viewer-stage";
    const focusMarker = document.createElement("span");
    focusMarker.className = "phone-media-viewer-focus";
    focusMarker.setAttribute("aria-hidden", "true");
    focusMarker.hidden = true;
    const status = document.createElement("p");
    status.className = "phone-media-viewer-status";
    status.setAttribute("role", "status");
    status.hidden = true;
    const closeButton = document.createElement("button");
    closeButton.className = "phone-media-viewer-close";
    closeButton.type = "button";
    closeButton.setAttribute("aria-label", "关闭媒体预览");
    closeButton.title = "关闭预览";
    viewer.append(stage, status, closeButton);
    screen.append(viewer);

    let active = null;
    let zoomSelection = null;
    let zoomFocus = null;

    function updateSelectionCursor() {
      viewer.toggleAttribute("data-zoom-selecting", Boolean(zoomSelection && active?.kind === "image" && !active.failed));
    }

    function syncZoomFocus() {
      const fit = zoomFocus && zoomSelection && active?.kind === "image" && !active.failed
        ? fitImage(active.media, stage.clientWidth, stage.clientHeight)
        : null;
      focusMarker.hidden = !fit;
      if (!fit) return;
      focusMarker.style.left = `${fit.x + zoomFocus.x * fit.width}px`;
      focusMarker.style.top = `${fit.y + zoomFocus.y * fit.height}px`;
    }

    function setZoomFocus(point) {
      zoomFocus = point;
      syncZoomFocus();
    }

    function syncImage(session) {
      const { media, zoom, elapsed } = session;
      const progress = zoom && Number.isFinite(zoom.x) && Number.isFinite(zoom.y) &&
        Number.isFinite(zoom.scale) && zoom.scale > 1 && !zoomSelection && zoomProgress(elapsed, zoom);
      let transform = "";
      if (progress > 0) {
        const width = stage.clientWidth;
        const height = stage.clientHeight;
        const fit = fitImage(media, width, height);
        if (fit) {
          const scale = 1 + (zoom.scale - 1) * progress;
          const x = translationForFocus(fit.x, fit.width, width, clamp(zoom.x, 0, 1), scale);
          const y = translationForFocus(fit.y, fit.height, height, clamp(zoom.y, 0, 1), scale);
          transform = `matrix(${scale}, 0, 0, ${scale}, ${x}, ${y})`;
        }
      }
      if (media.style.transform !== transform) media.style.transform = transform;
    }

    function setZoomSelection(handler) {
      zoomSelection = typeof handler === "function" ? handler : null;
      if (!zoomSelection) zoomFocus = null;
      updateSelectionCursor();
      if (active?.kind === "image") {
        if (zoomSelection) active.previousTap = undefined;
        syncImage(active);
      }
      syncZoomFocus();
    }

    function pointInFittedImage(event, image) {
      const bounds = stage.getBoundingClientRect();
      const fit = fitImage(image, bounds.width, bounds.height);
      if (!fit) return null;
      const x = (event.clientX - bounds.left - fit.x) / fit.width;
      const y = (event.clientY - bounds.top - fit.y) / fit.height;
      return x >= 0 && x <= 1 && y >= 0 && y <= 1 ? { x, y } : null;
    }

    stage.addEventListener("click", (event) => {
      const session = active;
      if (session?.kind !== "image" || session.failed) return;
      if (zoomSelection) {
        const point = pointInFittedImage(event, session.media);
        if (point) zoomSelection(point);
        return;
      }
      if (session.mode !== "manual") return;

      const zoomed = Boolean(session.zoom);
      const point = zoomed ? null : pointInFittedImage(event, session.media);
      if (!zoomed && !point) {
        session.previousTap = undefined;
        return;
      }
      const tap = { x: event.clientX, y: event.clientY, time: performance.now() };
      const previous = session.previousTap;
      if (!previous || tap.time - previous.time > DOUBLE_TAP_WINDOW ||
        Math.hypot(tap.x - previous.x, tap.y - previous.y) > DOUBLE_TAP_DISTANCE) {
        session.previousTap = tap;
        return;
      }
      session.previousTap = undefined;
      session.zoom = zoomed ? undefined : { ...point, scale: 2 };
      viewer.toggleAttribute("data-manual-zoomed", !zoomed);
      syncImage(session);
    });

    new ResizeObserver(() => {
      if (active?.kind === "image") syncImage(active);
      syncZoomFocus();
    }).observe(stage);

    function close() {
      if (!active) return;
      const { media, focusBefore, inerted, disconnectAudio } = active;
      const restoreFocus = focusBefore?.isConnected && viewer.contains(document.activeElement);
      active = null;
      viewer.hidden = true;
      updateSelectionCursor();
      focusMarker.hidden = true;
      viewer.removeAttribute("data-manual-zoomed");
      delete viewer.dataset.mediaViewerMode;
      delete viewer.dataset.mediaViewerKind;
      stage.replaceChildren();
      inerted?.forEach((element) => element.removeAttribute("inert"));
      if (media.localName === "video") {
        media.pause();
        disconnectAudio?.();
        media.removeAttribute("src");
        media.load();
      }
      if (restoreFocus) focusBefore.focus({ preventScroll: true });
    }

    function dismiss() {
      if (!active) return;
      const { key, mode } = active;
      close();
      onClose?.({ key, mode });
    }

    closeButton.addEventListener("click", dismiss);
    viewer.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      dismiss();
    });

    function syncVideo(session) {
      const video = session.media;
      if (session.failed) return;
      const hasDuration = Number.isFinite(video.duration);
      const beforeEnd = !hasDuration || session.elapsed < video.duration;
      const shouldPlay = session.playing && beforeEnd;
      const desiredTime = hasDuration
        ? Math.min(session.elapsed, Math.max(0, video.duration - 0.001))
        : session.elapsed;

      if (!shouldPlay && !video.paused) video.pause();
      if (video.readyState >= 1) {
        // Let the media clock advance while playing. Paused frames always follow the playhead.
        const tolerance = shouldPlay && !session.seek ? 0.18 : 0.005;
        if (Math.abs(video.currentTime - desiredTime) > tolerance) video.currentTime = desiredTime;
      }
      if (!shouldPlay) {
        session.playBlocked = false;
        return;
      }
      if (!video.paused || session.playPending || session.playBlocked) return;

      session.playPending = true;
      video.play().catch((error) => {
        if (active !== session || !session.playing || error.name === "AbortError") return;
        if (error.name === "NotAllowedError" && !video.muted) {
          video.muted = true;
          return video.play();
        }
        session.playBlocked = true;
      }).catch((error) => {
        if (active === session && error.name !== "AbortError") session.playBlocked = true;
      }).finally(() => {
        session.playPending = false;
      });
    }

    function show({ key, kind, src, label, poster, volume, muted }, mode) {
      if ((kind !== "image" && kind !== "video") || typeof src !== "string" || !src) return null;
      if (active && active.key === key && active.mode === mode && active.src === src && active.kind === kind) return active;
      close();

      const name = label || (kind === "video" ? "视频预览" : "图片预览");
      const media = document.createElement(kind === "video" ? "video" : "img");
      const session = { media, mode, key, kind, src, playing: false, elapsed: 0, seek: false };
      active = session;
      media.className = "phone-media-viewer-content";
      media.draggable = false;

      if (kind === "video") {
        media.setAttribute("aria-label", name);
        media.controls = mode === "manual";
        media.setAttribute("controlslist", "nofullscreen");
        media.disablePictureInPicture = true;
        media.playsInline = true;
        media.preload = mode === "manual" ? "metadata" : "auto";
        media.muted = Boolean(muted);
        if (Number.isFinite(volume)) media.volume = Math.min(1, Math.max(0, volume));
        if (typeof poster === "string") media.poster = poster;
        if (mode === "scripted") {
          session.disconnectAudio = connectVideoAudio?.(media);
          media.addEventListener("loadedmetadata", () => {
            if (active === session) syncVideo(session);
          });
        } else {
          media.addEventListener("ended", () => {
            if (active === session) dismiss();
          }, { once: true });
        }
      } else {
        media.alt = name;
        media.addEventListener("load", () => {
          if (active === session) {
            syncImage(session);
            syncZoomFocus();
          }
        });
      }

      media.addEventListener("error", () => {
        if (active !== session) return;
        session.failed = true;
        updateSelectionCursor();
        syncZoomFocus();
        media.hidden = true;
        status.textContent = kind === "video" ? "无法播放视频" : "无法打开图片";
        status.hidden = false;
      });
      status.hidden = true;
      stage.replaceChildren(media, focusMarker);
      viewer.setAttribute("aria-label", name);
      viewer.dataset.mediaViewerMode = mode;
      viewer.dataset.mediaViewerKind = kind;
      updateSelectionCursor();
      viewer.hidden = false;
      media.src = src;
      if (mode === "manual") {
        session.focusBefore = document.activeElement;
        session.inerted = Array.from(screen.children).filter((element) => (
          element !== viewer && !element.hasAttribute("inert")
        ));
        session.inerted.forEach((element) => element.setAttribute("inert", ""));
        closeButton.focus({ preventScroll: true });
        if (kind === "video") media.play().catch(() => {});
      }
      return session;
    }

    function open(media) {
      return Boolean(show(media, "manual"));
    }

    function render(state) {
      if (active?.mode === "manual") return;
      if (!state) {
        close();
        return;
      }
      const session = show(state, "scripted");
      if (!session) {
        close();
        return;
      }
      session.elapsed = Number.isFinite(state.elapsed) ? Math.max(0, state.elapsed) : 0;
      if (session.kind === "video") {
        session.playing = Boolean(state.playing);
        session.seek = Boolean(state.seek);
        syncVideo(session);
      } else {
        session.zoom = state.zoom;
        syncImage(session);
      }
    }

    return {
      open,
      close,
      render,
      setZoomSelection,
      setZoomFocus,
      get isManual() { return active?.mode === "manual"; },
    };
  }

  window.MujianMediaViewer = { create };
})();
