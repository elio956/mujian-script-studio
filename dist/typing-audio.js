(() => {
  "use strict";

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
    let volume = 1;
    let sequence;
    let cursor = 0;
    let lastTime;
    let lastAudioTime;
    let wasRunning = false;
    const buffers = new Map();
    const loading = new Map();
    const sources = new Set();

    function load(path) {
      if (loading.has(path)) return loading.get(path);
      if (buffers.has(path)) return Promise.resolve();
      const controller = new AbortController();
      const decode = fetch(path, { signal: controller.signal }).then(async response => {
        if (!response.ok) return;
        const decoded = await context.decodeAudioData(await response.arrayBuffer());
        if (!controller.signal.aborted) buffers.set(path, decoded);
      });
      const task = withinPreparationTime(decode).catch(() => undefined).finally(() => {
        controller.abort();
        loading.delete(path);
      });
      loading.set(path, task);
      return task;
    }

    function prepare(cues) {
      try {
        if (!context) {
          const AudioContextType = window.AudioContext ?? window.webkitAudioContext;
          if (!AudioContextType) return Promise.resolve(false);
          context = new AudioContextType();
          output = context.createGain();
          output.gain.value = volume;
        }
        const paths = new Set(cues.map((cue) => cue.src));
        for (const path of buffers.keys()) if (!paths.has(path)) buffers.delete(path);
        const resume = context.state === "running" ? Promise.resolve() : context.resume();
        return withinPreparationTime(Promise.allSettled([resume, ...Array.from(paths, load)]));
      } catch {
        return Promise.resolve(false);
      }
    }

    function cancelSources() {
      for (const { source, gain } of sources) {
        source.onended = null;
        source.stop();
        source.disconnect();
        gain.disconnect();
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

    function schedule(at, buffer, level) {
      if (!connected) {
        output.connect(context.destination);
        connected = true;
      }
      const source = context.createBufferSource();
      const gain = context.createGain();
      gain.gain.value = level;
      source.buffer = buffer;
      source.connect(gain).connect(output);
      const scheduled = { source, gain };
      sources.add(scheduled);
      source.onended = () => {
        sources.delete(scheduled);
        source.disconnect();
        gain.disconnect();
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
        const { at, src, volume } = cues[cursor];
        const buffer = buffers.get(src);
        if (!buffer && loading.has(src) && at >= time) break;
        cursor++;
        if (buffer && at >= time - lateTolerance) {
          schedule(audioTime + Math.max(0, at - time), buffer, volume);
        }
      }
    }

    return { prepare, sync, stop, setVolume };
  }

  window.MujianTypingAudio = { create };
})();
