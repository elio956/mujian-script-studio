"use strict";

const RELEASE = "development";
const CACHE_PREFIX = "mujian-shell-";
const CACHE_NAME = `${CACHE_PREFIX}${RELEASE}`;
const OFFLINE_ALLOWED = "/.mujian-offline-allowed";
const RELEASE_PARAMETER = "mujian-shell";
const CORE_FILES = new Set([
  "/app.js", "/audio-mixer.js", "/avatar-catalog.js", "/avatar-picker.js", "/curated-audio.js",
  "/emoji-composer.js", "/fullscreen-pictures.js", "/heartbeat-audio.js", "/image-library.js", "/image-zoom-editor.js", "/local-media-folder.js",
  "/media-catalog.js", "/media-storage.js", "/media-viewer.js", "/music-signal.js", "/offline-start.js",
  "/phone-inbox.js", "/phone-notification-center.js", "/phone-surfaces.js", "/project-archives.js", "/sender-picker.js",
  "/sticker-crop.js", "/sticker-resize.js", "/theme.js", "/timeline.js", "/timeline-placements.js",
  "/typing-keys.js", "/typing-audio.js", "/video-export.js", "/workspace-resize.js",
  "/vendor/mediabunny/mediabunny.min.js", "/vendor/pinyin-pro/index.js", "/vendor/wechat-online/components.js", "/vendor/wechat-online/emoji/manifest.js",
  "/audio-mixer.css", "/avatar-picker.css", "/emoji-panel.css", "/fullscreen-pictures.css", "/image-library.css", "/image-zoom-editor.css",
  "/media-viewer.css", "/phone-chat-controls.css", "/phone-chat.css", "/phone-inbox.css", "/phone-music.css",
  "/phone-notification-center.css", "/phone-surfaces.css", "/project-archives.css", "/sender-picker.css", "/sticker-crop.css",
  "/sticker-resize.css", "/studio.css", "/theme.css", "/timeline.css", "/workspace.css",
  "/vendor/wechat-online/preview.css",
]);
const OFFLINE_AUDIO = new Set([
  "/media/new-message.mp3",
  "/media/audio-library/ios-tri-tone.wav",
  "/media/audio-library/touch-click.mp3",
  "/media/audio-library/ios-message-sent.wav",
  "/media/audio-library/heartbeat.wav",
]);

function isStudio(url) {
  return url.origin === self.location.origin && !url.search && (url.pathname === "/" || url.pathname === "/index.html");
}

function isStockImage(url) {
  return url.origin === self.location.origin && !url.search && /^(?:\/media\/(?:avatars\/[a-z\d-]+\.webp|platform-still\.jpg|sticker-radio-[a-z-]+\.png)|\/vendor\/wechat-online\/(?:icons\/[a-z-]+\.(?:svg|png)|emoji\/tiles\/[a-z\d_-]+\.(?:png|webp)))$/i.test(url.pathname);
}

function isHTML(response) {
  return response.headers.get("content-type")?.includes("text/html");
}

async function isStudioDocument(response) {
  if (response.status !== 200 || !isHTML(response)) return false;
  const html = await response.clone().text();
  return html.includes("<title>幕间</title>") && html.includes('src="./offline-start.js"');
}

async function precache() {
  const document = await fetch("/", { cache: "reload", redirect: "error" });
  if (!await isStudioDocument(document)) throw new Error("Offline studio document is unavailable.");
  const cache = await caches.open(CACHE_NAME);
  await Promise.all([...CORE_FILES, ...OFFLINE_AUDIO].map(async (path) => {
    const response = await fetch(path, { cache: "reload", redirect: "error" });
    const type = response.headers.get("content-type") || "";
    const expectedType = OFFLINE_AUDIO.has(path) ? "audio/" : path.endsWith(".css") ? "text/css" : "javascript";
    if (response.status !== 200 || !type.includes(expectedType)) {
      throw new Error(`Offline studio asset is unavailable: ${path}`);
    }
    await cache.put(path, response);
  }));
  await cache.put("/", document);
  await cache.put(OFFLINE_ALLOWED, new Response("1"));
  await self.skipWaiting();
}

self.addEventListener("install", (event) => event.waitUntil(precache()));
self.addEventListener("activate", (event) => event.waitUntil((async () => {
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME).map((name) => caches.delete(name)));
  await self.clients.claim();
})()));

async function offlineDocument(error, cache) {
  const document = await cache.match("/");
  if (!document || !await cache.match(OFFLINE_ALLOWED)) throw error;
  const html = (await document.text()).replace(/\b(src|href)="(\.\/[^"?]+)"/g, (attribute, name, relative) => (
    CORE_FILES.has(relative.slice(1)) ? `${name}="${relative}?${RELEASE_PARAMETER}=${RELEASE}"` : attribute
  ));
  const headers = new Headers(document.headers);
  for (const name of ["content-length", "content-encoding", "etag"]) headers.delete(name);
  headers.set("cache-control", "no-store");
  return new Response(html, { headers });
}

async function navigate(request) {
  let response;
  try {
    response = await fetch(request, { cache: "no-store" });
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    return offlineDocument(error, await caches.open(CACHE_NAME));
  }
  const cache = await caches.open(CACHE_NAME);
  if (response.type === "opaqueredirect" || response.redirected || response.status === 401 || response.status === 403 ||
      (response.status === 200 && !await isStudioDocument(response))) {
    await cache.delete(OFFLINE_ALLOWED);
  } else if (response.status === 200 && !await cache.match(OFFLINE_ALLOWED)) {
    await cache.put(OFFLINE_ALLOWED, new Response("1"));
  }
  return response;
}

async function handleCore(request, path) {
  const cache = await caches.open(CACHE_NAME);
  if (await cache.match(OFFLINE_ALLOWED)) {
    const response = await cache.match(path);
    if (response) return response;
  }
  return fetch(request);
}

async function handleOfflineAudio(request, path) {
  try {
    return await fetch(request);
  } catch (error) {
    if (error instanceof TypeError) {
      const cache = await caches.open(CACHE_NAME);
      if (await cache.match(OFFLINE_ALLOWED)) {
        const sample = await cache.match(path);
        if (sample) return sample;
      }
    }
    throw error;
  }
}

async function cacheStockImage(cache, path, response) {
  if (response.ok && response.status === 200 && !response.redirected && response.headers.get("content-type")?.startsWith("image/")) {
    await cache.put(path, response.clone());
  }
}

async function handleStockImage(request, path) {
  const cache = await caches.open(CACHE_NAME);
  let response;
  try {
    response = await fetch(request);
  } catch (error) {
    if (error instanceof TypeError && await cache.match(OFFLINE_ALLOWED)) {
      const cached = await cache.match(path);
      if (cached) return cached;
    }
    throw error;
  }
  await cacheStockImage(cache, path, response).catch(() => {});
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (request.mode === "navigate" && isStudio(url)) {
    event.respondWith(navigate(request));
  } else if (url.origin === self.location.origin && CORE_FILES.has(url.pathname) && url.searchParams.get(RELEASE_PARAMETER) === RELEASE) {
    event.respondWith(handleCore(request, url.pathname));
  } else if (url.origin === self.location.origin && !url.search && OFFLINE_AUDIO.has(url.pathname) && !request.headers.has("range")) {
    event.respondWith(handleOfflineAudio(request, url.pathname));
  } else if (request.destination === "image" && isStockImage(url)) {
    event.respondWith(handleStockImage(request, url.pathname));
  }
});

self.addEventListener("message", (event) => {
  if (event.data?.type !== "cache-studio-images" || !event.source?.url || !isStudio(new URL(event.source.url)) || !Array.isArray(event.data.urls)) return;
  const paths = new Set();
  for (const value of event.data.urls.slice(0, 250)) {
    const url = typeof value === "string" ? URL.parse(value) : null;
    if (url && isStockImage(url)) paths.add(url.pathname);
  }
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    if (!await cache.match(OFFLINE_ALLOWED)) return;
    await Promise.allSettled([...paths].map(async (path) => {
      if (!await cache.match(path)) await cacheStockImage(cache, path, await fetch(path, { redirect: "error" }));
    }));
  })());
});
