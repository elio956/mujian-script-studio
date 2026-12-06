(() => {
  "use strict";

  const bandEdges = [36, 160, 420, 1200, 3500, 11000];

  function create() {
    let context;
    let analyser;
    let spectrum;
    let bins;
    let element;
    let stream;
    let source;
    let unavailable = false;
    const levels = new Float32Array(bandEdges.length - 1);

    function prepare() {
      try {
        if (!context) {
          const AudioContextType = window.AudioContext ?? window.webkitAudioContext;
          if (!AudioContextType) return;
          context = new AudioContextType();
          analyser = context.createAnalyser();
          analyser.fftSize = 2048;
          analyser.minDecibels = -78;
          analyser.maxDecibels = -20;
          analyser.smoothingTimeConstant = 0.45;
          spectrum = new Uint8Array(analyser.frequencyBinCount);
          bins = bandEdges.map(hz => Math.min(spectrum.length, Math.ceil(hz * analyser.fftSize / context.sampleRate)));

          // Keep the analysis graph live without adding a second audible output.
          const silent = context.createGain();
          silent.gain.value = 0;
          analyser.connect(silent).connect(context.destination);
        }
        if (context.state !== "running") context.resume().catch(() => {});
      } catch {
        // The media element keeps using native playback when analysis is unavailable.
      }
    }

    function reset() {
      source?.disconnect();
      for (const track of stream?.getTracks() ?? []) track.stop();
      element = stream = source = undefined;
      unavailable = false;
      levels.fill(0);
    }

    function sample(activeElement) {
      if (element && (element !== activeElement || element.paused || element.ended || (source && !stream.active))) reset();
      if (!activeElement || activeElement.paused || activeElement.ended || context?.state !== "running" || !analyser || unavailable) return;
      element = activeElement;
      if (!source) {
        try {
          if (!stream) {
            const capture = element.captureStream ?? element.mozCaptureStream;
            if (!capture) {
              unavailable = true;
              return;
            }
            stream = capture.call(element);
          }
          if (!stream.getAudioTracks().some(track => track.readyState === "live")) return;
          source = context.createMediaStreamSource(stream);
          source.connect(analyser);
        } catch {
          reset();
          element = activeElement;
          unavailable = true;
          return;
        }
      }

      analyser.getByteFrequencyData(spectrum);
      for (let band = 0; band < levels.length; band++) {
        let peak = 0;
        for (let bin = bins[band]; bin < bins[band + 1]; bin++) peak = Math.max(peak, spectrum[bin]);
        levels[band] = (peak / 255) ** 1.6;
      }
      return levels;
    }

    return { prepare, sample, reset };
  }

  window.MujianMusicSignal = { create };
})();
