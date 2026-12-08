(() => {
  "use strict";

  const WIDTH = 1080;
  const HEIGHT = 2340;
  const FRAME_RATE = 30;
  const MIME_TYPE = "video/mp4;codecs=avc1,mp4a.40.2";

  function stopTracks(stream) {
    for (const track of stream?.getTracks() ?? []) track.stop();
  }

  function waitFor(job, promise, message, milliseconds = 6000) {
    const { signal } = job.events;
    return new Promise((resolve, reject) => {
      signal.throwIfAborted();
      const cancel = () => finish(reject, signal.reason);
      const timer = setTimeout(() => finish(reject, new Error(message)), milliseconds);
      function finish(callback, value) {
        clearTimeout(timer);
        signal.removeEventListener("abort", cancel);
        callback(value);
      }
      signal.addEventListener("abort", cancel, { once: true });
      promise.then(value => finish(resolve, value), error => finish(reject, error));
    });
  }

  function mountPhone(screen) {
    const phone = screen.closest(".phone");
    const canvas = document.createElement("canvas");
    canvas.className = "video-export-canvas";
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    canvas.style.width = phone.getBoundingClientRect().width + "px";
    canvas.setAttribute("content", "drawable");
    const frame = document.createElement("div");
    frame.className = "video-export-frame";
    frame.setAttribute("drawable", "");
    phone.before(canvas);
    canvas.append(frame);
    frame.append(phone);
    return {
      canvas,
      frame,
      restore() {
        canvas.before(phone);
        canvas.remove();
      },
    };
  }

  async function makeSeekable(recording) {
    const { BlobSource, BufferTarget, Conversion, Input, MP4, Mp4OutputFormat, Output } =
      await import("./vendor/mediabunny/mediabunny.min.js");
    const input = new Input({ source: new BlobSource(recording), formats: [MP4] });
    const target = new BufferTarget();
    const output = new Output({ target, format: new Mp4OutputFormat({ fastStart: "in-memory" }) });
    try {
      const video = await input.getPrimaryVideoTrack();
      const audio = await input.getPrimaryAudioTrack();
      if (!video || !audio || await video.getCodec() !== "avc" || await audio.getCodec() !== "aac" ||
          await video.getCodedWidth() !== WIDTH || await video.getCodedHeight() !== HEIGHT) {
        throw new Error("没有录到完整的高清画面或音轨，请重试。");
      }
      const conversion = await Conversion.init({ input, output });
      if (!conversion.isValid || conversion.discardedTracks.length) {
        throw new Error("无法生成可拖动进度的 MP4，请重试。");
      }
      await conversion.execute();
      if (!target.buffer?.byteLength) throw new Error("导出文件为空，请重试。");
      return new Blob([target.buffer], { type: "video/mp4" });
    } finally {
      input.dispose();
      if (output.state !== "finalized") await output.cancel().catch(() => {});
    }
  }

  function create(screen, { onInterruption } = {}) {
    const available = typeof HTMLCanvasElement.prototype.requestPaint === "function" &&
      "content" in HTMLCanvasElement.prototype &&
      typeof CanvasRenderingContext2D.prototype.drawElementImage === "function" &&
      typeof HTMLCanvasElement.prototype.captureStream === "function" &&
      Boolean(window.MediaRecorder?.isTypeSupported(MIME_TYPE));
    let active;

    function release(job, error = new Error("已取消导出。")) {
      if (active !== job) return;
      active = undefined;
      job.events.abort(error);
      cancelAnimationFrame(job.animation);
      if (job.recorder && job.recorder.state !== "inactive") job.recorder.stop();
      stopTracks(job.stream);
      job.stage?.restore();
    }

    function interrupt(job, error) {
      if (active !== job) return;
      release(job, error);
      if (job.started) onInterruption?.(error);
    }

    async function start({ beforeRecord, audioCapture }) {
      if (!available) throw new Error("请更新桌面版 Chrome 或 Edge，再导出高清 MP4。");
      if (active) throw new Error("已有导出正在进行。");
      const job = { events: new AbortController(), chunks: [] };
      active = job;
      try {
        const { signal } = job.events;
        document.addEventListener("visibilitychange", () => {
          if (document.hidden) interrupt(job, new Error("标签页离开前台，导出已停止。请保持幕间标签页可见后重试。"));
        }, { signal });
        job.stage = mountPhone(screen);
        const { canvas, frame } = job.stage;
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) throw new Error("浏览器无法建立高清画布。");

        let painted;
        const firstFrame = new Promise(resolve => { painted = resolve; });
        canvas.addEventListener("paint", () => {
          try {
            context.drawElementImage(frame, 0, 0, WIDTH, HEIGHT, { preserveElementGeometry: true });
            painted();
          } catch {
            interrupt(job, new Error("浏览器无法绘制手机画面，请重试。"));
          }
        }, { signal });
        function requestFrame() {
          canvas.requestPaint();
          job.animation = requestAnimationFrame(requestFrame);
        }

        await waitFor(job, Promise.all([beforeRecord?.(), audioCapture.ready]), "画面或声音准备超时，请重试。");
        requestFrame();
        await waitFor(job, firstFrame, "没有绘制到手机画面，请保持幕间标签页可见后重试。");
        const picture = canvas.captureStream(FRAME_RATE);
        job.stream = new MediaStream([...picture.getVideoTracks(), ...audioCapture.stream.getAudioTracks()]);
        const recorder = new MediaRecorder(job.stream, {
          mimeType: MIME_TYPE,
          videoBitsPerSecond: 10000000,
          audioBitsPerSecond: 192000,
          videoKeyFrameIntervalDuration: 2000,
        });
        job.recorder = recorder;
        recorder.addEventListener("dataavailable", event => {
          if (event.data.size && !signal.aborted) job.chunks.push(event.data);
        });
        recorder.addEventListener("error", () => interrupt(job, new Error("浏览器编码高清 MP4 失败，请重试。")),
          { once: true, signal });
        job.finished = new Promise(resolve => recorder.addEventListener("stop", resolve, { once: true }));
        recorder.addEventListener("stop", () => {
          if (!job.finalizing) interrupt(job, new Error("浏览器已停止视频编码，请重试。"));
        }, { once: true, signal });
        const started = new Promise(resolve => recorder.addEventListener("start", resolve, { once: true, signal }));
        recorder.start(1000);
        job.started = true;
        // Start the timeline with the recorder request. The start event can wait for encoder output.
        void waitFor(job, started, "浏览器未能开始高清 MP4 编码，请重试。")
          .catch(error => interrupt(job, error));
      } catch (error) {
        release(job, error);
        throw error;
      }
    }

    async function stop() {
      const job = active;
      if (!job?.started || job.finalizing) throw new Error("没有可以保存的视频。");
      job.finalizing = true;
      try {
        job.recorder.stop();
        await waitFor(job, job.finished, "等待视频编码结束超时，请重试。", 15000);
        const recording = new Blob(job.chunks, { type: "video/mp4" });
        if (!recording.size) throw new Error("浏览器没有录到视频，请重试。");
        release(job);
        return await makeSeekable(recording);
      } finally {
        release(job);
      }
    }

    return { available, start, stop, cancel: () => active && release(active) };
  }

  window.MujianVideoExport = { create };
})();
