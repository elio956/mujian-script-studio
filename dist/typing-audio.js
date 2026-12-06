(() => {
  "use strict";

  const samples = {
    tap: "./media/audio-library/touch-click.mp3",
    send: "./media/audio-library/ios-message-sent.wav",
  };
  const lookahead = 0.12;
  const lateTolerance = 0.05;
  const prepareTimeout = 1900;

  function withinPreparationTime(promise) {
    let timer;
    const deadline = new Promise((resolve) => {
      timer = window.setTimeout(resolve, prepareTimeout);
    });
    return Promise.race([promise, deadline]).finally(() => window.clearTimeout(timer));
  }

  function firstCueAt(cues, time) {
    let low = 0;
    let high = cues.length;
    while (low < high) {
      const index = low + Math.floor((high - low) / 2);
      if (cues[index].at < time) low = index + 1;
      else high = index;
    }
    return low;
  }

  function create() {
    let context;
    let output;
    let connected = false;
    let loading;
    let volume = 1;
    let sequence;
    let cursor = 0;
    let lastTime;
    let lastAudioTime;
    let wasRunning = false;
    const buffers = new Map();
    const sources = new Set();

    function load() {
      if (loading) return loading;
      const missing = Object.entries(samples).filter(([kind]) => !buffers.has(kind));
      if (!missing.length) return Promise.resolve();
      const controller = new AbortController();
      const decode = missing.map(async ([kind, path]) => {
        const response = await fetch(path, { signal: controller.signal });
        if (!response.ok) return;
        const buffer = await context.decodeAudioData(await response.arrayBuffer());
        if (!controller.signal.aborted) buffers.set(kind, buffer);
      });
      loading = withinPreparationTime(Promise.allSettled(decode)).finally(() => {
        controller.abort();
        loading = undefined;
      });
      return loading;
    }

    function prepare() {
      try {
        if (!context) {
          const AudioContextType = window.AudioContext ?? window.webkitAudioContext;
          if (!AudioContextType) return Promise.resolve(false);
          context = new AudioContextType();
          output = context.createGain();
          output.gain.value = volume;
        }
        const resume = context.state === "running" ? Promise.resolve() : context.resume();
        return withinPreparationTime(Promise.allSettled([resume, load()])).then(() =>
          context.state === "running" && buffers.size > 0);
      } catch {
        return Promise.resolve(false);
      }
    }

    function cancelSources() {
      for (const source of sources) {
        source.onended = null;
        source.stop();
        source.disconnect();
      }
      sources.clear();
    }

    function stop() {
      cancelSources();
      if (connected) {
        output.disconnect();
        connected = false;
      }
      sequence = lastTime = lastAudioTime = undefined;
      cursor = 0;
      wasRunning = false;
    }

    function setVolume(value) {
      if (!Number.isFinite(value)) return;
      volume = Math.max(0, Math.min(1, value));
      if (output) output.gain.value = volume;
    }

    function schedule(buffer, at) {
      if (!connected) {
        output.connect(context.destination);
        connected = true;
      }
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(output);
      sources.add(source);
      source.onended = () => {
        sources.delete(source);
        source.disconnect();
      };
      source.start(at);
    }

    function sync(cues, time, reset = false) {
      if (!Array.isArray(cues) || !Number.isFinite(time)) {
        stop();
        return;
      }
      const running = context?.state === "running";
      const audioTime = context?.currentTime;
      const shifted = running && wasRunning && Math.abs((time - lastTime) - (audioTime - lastAudioTime)) > 0.2;

      if (reset || sequence !== cues || shifted || time < lastTime || running !== wasRunning) {
        cancelSources();
        cursor = firstCueAt(cues, time - (reset || !wasRunning ? 0.001 : 0));
        sequence = cues;
      }
      lastTime = time;
      lastAudioTime = audioTime;
      wasRunning = running;
      if (!running) return;

      const until = time + lookahead;
      while (cursor < cues.length && cues[cursor].at <= until) {
        const cue = cues[cursor];
        const buffer = buffers.get(cue.kind);
        if (!buffer && loading && cue.at >= time) break;
        cursor++;
        if (buffer && cue.at >= time - lateTolerance) {
          schedule(buffer, audioTime + Math.max(0, cue.at - time));
        }
      }
    }

    return { prepare, sync, stop, setVolume };
  }

  window.MujianTypingAudio = { create };
})();
