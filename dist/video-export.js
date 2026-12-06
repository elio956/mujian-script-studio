(() => {
  "use strict";

  const FRAME_RATE = 30;

  function cropBounds(target) {
    const rect = target.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2 || rect.left < -1 || rect.top < -1 ||
        rect.right > window.innerWidth + 1 || rect.bottom > window.innerHeight + 1) {
      throw new Error("请把手机预览完整放在可见区域内，再导出视频。");
    }
    return rect;
  }

  function stopTracks(stream) {
    for (const track of stream?.getTracks() ?? []) track.stop();
  }

  function prepareCaptureHandle() {
    const devices = navigator.mediaDevices;
    if (!devices.setCaptureHandleConfig) return "";
    const handle = crypto.randomUUID();
    devices.setCaptureHandleConfig({
      handle,
      permittedOrigins: [location.origin],
    });
    return handle;
  }

  function isSelfCapture(track, handle) {
    return Boolean(handle && track.getCaptureHandle?.()?.handle === handle);
  }

  async function regionalCrop(track, screen) {
    if (!window.CropTarget?.fromElement || !track.cropTo) return false;
    try {
      await track.cropTo(await window.CropTarget.fromElement(screen));
      return true;
    } catch {
      return false;
    }
  }

  async function canvasCrop(job, screen, onError) {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.srcObject = new MediaStream(job.source.getVideoTracks());
    job.cleanups.push(() => {
      video.pause();
      video.srcObject = null;
    });
    await video.play();
    if (job.released) throw new Error("已取消导出。");

    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { alpha: false });
    const bounds = cropBounds(screen);
    const even = value => Math.max(2, Math.round(value / 2) * 2);
    canvas.width = even(bounds.width * video.videoWidth / window.innerWidth);
    canvas.height = even(bounds.height * video.videoHeight / window.innerHeight);

    function paint() {
      const rect = cropBounds(screen);
      const scaleX = video.videoWidth / window.innerWidth;
      const scaleY = video.videoHeight / window.innerHeight;
      context.drawImage(video, rect.x * scaleX, rect.y * scaleY, rect.width * scaleX, rect.height * scaleY,
        0, 0, canvas.width, canvas.height);
    }

    paint();
    const stream = canvas.captureStream(FRAME_RATE);
    job.canvasStream = stream;
    let frameId;
    function paintNext() {
      try {
        paint();
        frameId = requestAnimationFrame(paintNext);
      } catch (error) {
        onError(error);
      }
    }
    frameId = requestAnimationFrame(paintNext);
    job.cleanups.push(() => cancelAnimationFrame(frameId));

    return new MediaStream([...stream.getVideoTracks(), ...job.source.getAudioTracks()]);
  }

  function startRecorder(stream, preferWebM) {
    const hasAudio = stream.getAudioTracks().length > 0;
    const suffix = hasAudio ? ",mp4a.40.2" : "";
    const mp4 = [`video/mp4;codecs=avc1${suffix}`, "video/mp4"];
    const webm = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
    const types = preferWebM && hasAudio ? [...webm, ...mp4] : [...mp4, ...webm];
    for (const mimeType of types) {
      if (!MediaRecorder.isTypeSupported(mimeType)) continue;
      try {
        const recorder = new MediaRecorder(stream, {
          mimeType,
          videoBitsPerSecond: 4000000,
          audioBitsPerSecond: 128000,
        });
        recorder.start(1000);
        return recorder;
      } catch {
        // Try the next container or codec on this browser.
      }
    }
    throw new Error("当前浏览器无法编码视频。请尝试桌面版 Chrome 或 Edge。");
  }

  function captureError(error) {
    switch (error?.name) {
      case "NotAllowedError": return new Error("已取消共享。再次导出时请选择「此标签页」。");
      case "InvalidStateError": return new Error("请在幕间标签页内直接点击导出，再选择「此标签页」。");
      case "NotReadableError": return new Error("浏览器未能共享此标签页。请检查系统录屏权限后重试。");
      default: return error;
    }
  }

  function create(screen, { onInterruption } = {}) {
    let active;
    const available = typeof navigator.mediaDevices?.getDisplayMedia === "function" &&
      typeof window.MediaRecorder === "function";

    function release(job) {
      if (job.released) return;
      job.released = true;
      job.events.abort();
      if (job.recorder && job.recorder.state !== "inactive") job.recorder.stop();
      for (const clean of job.cleanups) clean();
      stopTracks(job.canvasStream);
      stopTracks(job.source);
      if (active === job) {
        active = undefined;
        if (job.handle) navigator.mediaDevices.setCaptureHandleConfig({ permittedOrigins: [] });
      }
    }

    function interrupt(job, error) {
      if (active !== job) return;
      job.failStart?.(error);
      release(job);
      if (job.started) onInterruption?.(error);
    }

    async function start({ beforeRecord, preferWebM = false } = {}) {
      if (!available) throw new Error("请用桌面版 Chrome 或 Edge 打开幕间后导出视频。");
      if (active) throw new Error("已有导出正在进行。");
      cropBounds(screen);
      const job = { cleanups: [], events: new AbortController(), chunks: [] };
      active = job;
      try {
        job.handle = prepareCaptureHandle();
        const source = await navigator.mediaDevices.getDisplayMedia({
          video: { displaySurface: "browser", frameRate: FRAME_RATE },
          audio: true,
          preferCurrentTab: true,
          selfBrowserSurface: "include",
          surfaceSwitching: "exclude",
          monitorTypeSurfaces: "exclude",
          systemAudio: "exclude",
        });
        if (active !== job) {
          stopTracks(source);
          throw new Error("已取消导出。");
        }
        job.source = source;
        const track = source.getVideoTracks()[0];
        if (track?.getSettings().displaySurface !== "browser") {
          throw new Error("请共享当前幕间标签页，以便只录制手机预览。");
        }
        const verified = isSelfCapture(track, job.handle);
        if (job.handle && track.getCaptureHandle && !verified) {
          throw new Error("请选择当前幕间标签页。");
        }
        const { signal } = job.events;
        track.addEventListener("ended", () => {
          interrupt(job, new Error("标签页共享已停止，请重新导出。"));
        }, { once: true, signal });
        if (verified) {
          track.addEventListener("capturehandlechange", () => {
            if (!isSelfCapture(track, job.handle)) interrupt(job, new Error("共享来源已切换，请重新导出。"));
          }, { signal });
        }
        const cropped = await regionalCrop(track, screen);
        if (active !== job) throw new Error("已取消导出。");
        if (!cropped && !verified) throw new Error("这个浏览器无法定位当前标签页的手机预览，请使用桌面版 Chrome 或 Edge。");
        const output = cropped ? source : await canvasCrop(job, screen, error => interrupt(job, error));
        if (active !== job) throw new Error("已取消导出。");
        await beforeRecord?.();
        if (active !== job) throw new Error("已取消导出。");

        job.hasAudio = output.getAudioTracks().length > 0;
        const recorder = startRecorder(output, preferWebM);
        job.recorder = recorder;
        recorder.addEventListener("dataavailable", event => {
          if (event.data.size && !job.released) job.chunks.push(event.data);
        });
        job.finished = new Promise(resolve => {
          recorder.addEventListener("stop", () => {
            resolve();
            if (!job.finalizing) interrupt(job, new Error("视频录制已停止，请重新导出。"));
          }, { once: true });
        });
        recorder.addEventListener("error", () => interrupt(job, new Error("浏览器视频编码失败，请重新导出。")), { once: true });
        await new Promise((resolve, reject) => {
          job.failStart = reject;
          recorder.addEventListener("start", resolve, { once: true });
        });
        job.failStart = undefined;
        if (active !== job) throw new Error("已取消导出。");
        job.started = true;
        return { hasAudio: job.hasAudio, mimeType: recorder.mimeType };
      } catch (error) {
        release(job);
        throw captureError(error);
      }
    }

    async function stop() {
      const job = active;
      if (!job?.started || job.finalizing) throw new Error("没有可以保存的录制。");
      job.finalizing = true;
      try {
        job.recorder.stop();
        await job.finished;
        if (active !== job) throw new Error("视频导出已中断。");
        const mimeType = job.recorder.mimeType || job.chunks[0]?.type || "video/webm";
        const blob = new Blob(job.chunks, { type: mimeType });
        if (!blob.size) throw new Error("浏览器没有录制到视频，请重新导出。");
        return { blob, extension: mimeType.startsWith("video/mp4") ? "mp4" : "webm", hasAudio: job.hasAudio };
      } finally {
        release(job);
      }
    }

    function cancel() {
      const job = active;
      if (!job) return;
      job.failStart?.(new Error("已取消导出。"));
      release(job);
    }

    return { available, start, stop, cancel };
  }

  window.MujianVideoExport = { create };
})();
