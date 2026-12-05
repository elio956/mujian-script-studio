(() => {
  function create(screen, { onClose } = {}) {
    const document = screen.ownerDocument;
    const viewer = document.createElement("section");
    viewer.className = "phone-media-viewer";
    viewer.setAttribute("role", "dialog");
    viewer.hidden = true;

    const stage = document.createElement("div");
    stage.className = "phone-media-viewer-stage";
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

    function close() {
      if (!active) return;
      const { media, focusBefore, inerted } = active;
      const restoreFocus = focusBefore?.isConnected && viewer.contains(document.activeElement);
      active = null;
      viewer.hidden = true;
      delete viewer.dataset.mediaViewerMode;
      delete viewer.dataset.mediaViewerKind;
      stage.replaceChildren();
      inerted?.forEach((element) => element.removeAttribute("inert"));
      if (media.localName === "video") {
        media.pause();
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
          media.addEventListener("loadedmetadata", () => {
            if (active === session) syncVideo(session);
          });
        }
      } else {
        media.alt = name;
      }

      media.addEventListener("error", () => {
        if (active !== session) return;
        session.failed = true;
        media.hidden = true;
        status.textContent = kind === "video" ? "无法播放视频" : "无法打开图片";
        status.hidden = false;
      });
      status.hidden = true;
      stage.replaceChildren(media);
      viewer.setAttribute("aria-label", name);
      viewer.dataset.mediaViewerMode = mode;
      viewer.dataset.mediaViewerKind = kind;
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
      if (session.kind === "video") {
        session.elapsed = Number.isFinite(state.elapsed) ? Math.max(0, state.elapsed) : 0;
        session.playing = Boolean(state.playing);
        session.seek = Boolean(state.seek);
        syncVideo(session);
      }
    }

    return {
      open,
      close,
      render,
      get isManual() { return active?.mode === "manual"; },
    };
  }

  window.MujianMediaViewer = { create };
})();
