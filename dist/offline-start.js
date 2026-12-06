(() => {
  "use strict";

  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("/offline-worker.js", { updateViaCache: "none" }).then(() => navigator.serviceWorker.ready).then((registration) => {
    const cacheVisibleImages = () => registration.active?.postMessage({
      type: "cache-studio-images",
      urls: performance.getEntriesByType("resource").filter((entry) => entry.initiatorType === "img").map((entry) => entry.name),
    });
    if (document.readyState === "complete") cacheVisibleImages();
    else window.addEventListener("load", cacheVisibleImages, { once: true });
  }).catch(() => {});
})();
