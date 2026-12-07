(() => {
  "use strict";

  const assetId = "stock-heartbeat";
  const samplePath = "./media/audio-library/heartbeat.wav";
  const minBpm = 40;
  const maxBpm = 180;
  const defaultBpm = 80;
  const defaultClipLength = 6;
  const maxLoopSeconds = 30;
  // The bundled file is one cycle of 16-bit mono PCM, padded to 80 BPM.
  const headerSize = 44;
  const sampleRate = 24000;
  let sample;
  let loading;

  function validBpm(value) {
    return Number.isInteger(value) && value >= minBpm && value <= maxBpm;
  }

  async function readSample() {
    const cache = window.caches;
    const offlineAllowed = await cache?.match("/.mujian-offline-allowed").catch(() => undefined);
    const local = offlineAllowed && await cache.match(samplePath).catch(() => undefined);
    const response = local || await fetch(samplePath, { signal: AbortSignal.timeout(1900) });
    return response.ok ? response.arrayBuffer() : undefined;
  }

  function prepare() {
    if (sample) return Promise.resolve();
    if (loading) return loading;
    loading = readSample()
      .then(bytes => {
        if (bytes?.byteLength !== headerSize + sampleRate * 2 * 60 / defaultBpm) return;
        const format = new DataView(bytes);
        if (format.getUint32(0) === 0x52494646 && format.getUint32(36) === 0x64617461 &&
            format.getUint16(20, true) === 1 && format.getUint16(22, true) === 1 &&
            format.getUint32(24, true) === sampleRate && format.getUint16(34, true) === 16) {
          sample = new Uint8Array(bytes);
        }
      })
      .catch(() => undefined)
      .finally(() => { loading = undefined; });
    return loading;
  }

  function createLoop(bpm, length = defaultClipLength) {
    if (!sample || !validBpm(bpm)) return undefined;
    const cycleFrames = Math.round(sampleRate * 60 / bpm);
    const cycleBytes = cycleFrames * 2;
    const cycle = new Uint8Array(cycleBytes);
    cycle.set(sample.subarray(headerSize, headerSize + cycleBytes));
    const cycles = Math.ceil(Math.min(length, maxLoopSeconds) * sampleRate / cycleFrames);
    const dataSize = cycleBytes * cycles;
    // Encode several beats together to avoid seeks at every beat boundary.
    const wave = new Uint8Array(headerSize + dataSize);
    wave.set(sample.subarray(0, headerSize));
    for (let offset = headerSize; offset < wave.length; offset += cycleBytes) wave.set(cycle, offset);
    const header = new DataView(wave.buffer);
    header.setUint32(4, wave.length - 8, true);
    header.setUint32(40, dataSize, true);
    const src = URL.createObjectURL(new Blob([wave], { type: "audio/wav" }));
    return { src, duration: cycleFrames * cycles / sampleRate };
  }

  window.MujianHeartbeatAudio = { assetId, minBpm, maxBpm, defaultBpm, defaultClipLength, validBpm, prepare, createLoop };
})();
