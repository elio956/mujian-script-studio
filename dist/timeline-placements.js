(() => {
  "use strict";

  const visualCategories = new Set(["images", "stickers", "fullscreen"]);
  const mediaCategories = new Set(["video", "bgm", "song", "sfx", "ambience", "voice"]);
  const imageId = /^[a-z0-9_-]{1,65}$/i;
  const mediaId = /^(?:stock-[a-z0-9_-]{1,84}|usr-[a-z0-9_-]{1,60})$/i;
  const placementId = /^[a-z0-9_-]{1,80}$/i;
  const maxSeconds = 2500 * 60;

  function fields(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const { category, assetId, at, duration } = value;
    const knownId = visualCategories.has(category) ? imageId : mediaCategories.has(category) ? mediaId : null;
    if (!knownId || typeof assetId !== "string" || !knownId.test(assetId) ||
        !Number.isFinite(at) || at < 0 || at > maxSeconds ||
        !Number.isFinite(duration) || duration <= 0 || duration > maxSeconds) return null;
    const placement = { category, assetId, at, duration };
    if (category === "fullscreen") placement.fades = window.MujianFullscreenPictures.readFades(value.fades, duration);
    if (value.mix && mediaCategories.has(category) && category !== "video") {
      const mix = window.MujianAudioMixer.readClipMix(value.mix, assetId);
      if (mix) placement.mix = mix;
    }
    return placement;
  }

  function read(raw) {
    if (!Array.isArray(raw)) return [];
    const placements = [];
    const seen = new Set();
    for (const entry of raw) {
      const id = entry?.id;
      if (typeof id !== "string" || !placementId.test(id) || seen.has(id)) continue;
      const placement = fields(entry);
      if (!placement) continue;
      seen.add(id);
      placements.push({ id, ...placement });
    }
    return placements;
  }

  function create(value) {
    const placement = fields(value);
    if (!placement) return null;
    const nonce = typeof crypto.randomUUID === "function" ? crypto.randomUUID() :
      Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
    return { id: "placement-" + nonce, ...placement };
  }

  window.MujianTimelinePlacements = { read, create };
})();
