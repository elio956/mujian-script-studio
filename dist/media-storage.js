(() => {
  "use strict";

  const categories = new Set(["images", "stickers", "emoji", "wallpaper", "avatars", "video", "bgm", "song", "sfx", "ambience", "voice"]);
  const idPattern = /^[a-z0-9][a-z0-9_-]{0,89}$/i;
  const mediaType = /^(?:image|audio|video)\//i;
  const cloudPath = "/api/media";
  const metadataHeader = "x-mujian-media";
  const listeners = new Set();
  let database;
  let running;
  let requested = false;
  let timer;
  let lastSync = 0;
  let folderQueue = Promise.resolve();
  let retryDelay = 5000;
  let status = { state: "local", pending: 0, restored: 0 };

  function openDatabase() {
    if (!database) {
      database = new Promise((resolve, reject) => {
        const request = indexedDB.open("screenplay-studio.asset-backup", 1);
        request.onupgradeneeded = () => {
          request.result.createObjectStore("assets", { keyPath: "key" }).createIndex("pending", "pending");
        };
        request.onsuccess = () => {
          request.result.onversionchange = () => {
            request.result.close();
            database = undefined;
          };
          resolve(request.result);
        };
        request.onerror = () => reject(new Error("无法打开本机素材库。"));
      });
      database.catch(() => { database = undefined; });
    }
    return database;
  }

  async function transact(mode, operation) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction("assets", mode);
      transaction.onabort = () => reject(transaction.error || new Error("无法读写本机素材库。"));
      transaction.oncomplete = () => resolve(result?.result);
      const result = operation(transaction.objectStore("assets"));
    });
  }

  function assetKey(category, id) {
    if (!categories.has(category) || typeof id !== "string" || !idPattern.test(id)) throw new Error("素材编号无效。");
    return `${category}/${id}`;
  }

  function cloudVersion({ etag, updatedAt }) {
    return {
      ...(typeof etag === "string" ? { etag } : {}),
      ...(typeof updatedAt === "string" ? { updatedAt } : {}),
    };
  }

  function recordData({ id, category, name, blob, duration, etag, updatedAt }) {
    return { id, category, name, blob, ...(duration === undefined ? {} : { duration }), ...cloudVersion({ etag, updatedAt }) };
  }

  function makeEntry(record, pending) {
    const { id, category, name, blob, duration } = record;
    const key = assetKey(category, id);
    if (typeof name !== "string" || !name.trim() || name.length > 120 || !(blob instanceof Blob) ||
        !blob.size || !mediaType.test(blob.type) ||
        (duration !== undefined && (!Number.isFinite(duration) || duration <= 0))) {
      throw new Error("素材文件无效。");
    }
    const revision = typeof record.revision === "string" ? record.revision : crypto.randomUUID();
    return { ...recordData(record), key, pending, revision };
  }

  function readEntry(key) {
    return transact("readonly", (store) => store.get(key));
  }

  function localEntries() {
    return transact("readonly", (store) => store.getAll());
  }

  function queueFolder(operation) {
    const queued = folderQueue.then(operation);
    folderQueue = queued.catch(() => {});
    return queued;
  }

  async function mirrorEntry(entry) {
    const folder = window.MujianLocalMediaFolder;
    if (!folder) return false;
    const current = await readEntry(entry.key);
    if (current?.revision !== entry.revision) return true;
    return entry.deleted ? folder.remove(entry.category, entry.id) : folder.save(entry);
  }

  function mirror(entries) {
    if (!window.MujianLocalMediaFolder || !entries.length) return;
    queueFolder(async () => {
      for (const entry of entries) await mirrorEntry(entry);
    }).catch(() => {});
  }

  async function backupToFolder() {
    return queueFolder(async () => {
      const entries = await localEntries();
      const result = { saved: 0, failed: 0 };
      for (const entry of entries) {
        const saved = await mirrorEntry(entry).catch(() => false);
        if (saved && !entry.deleted) result.saved++;
        if (!saved) result.failed++;
      }
      return result;
    });
  }

  async function writeLocal(entries, ifMissing) {
    const saved = [];
    await transact("readwrite", (store) => {
      for (const entry of entries) {
        if (ifMissing) {
          const request = store.get(entry.key);
          request.onsuccess = () => {
            if (request.result) return;
            store.put(entry);
            saved.push(entry);
          };
        } else {
          store.put(entry);
          saved.push(entry);
        }
      }
    });
    return saved;
  }

  async function list() {
    let unreadable;
    let entries = await localEntries().catch((error) => { unreadable = error; return []; });
    const disk = await window.MujianLocalMediaFolder?.list().catch(() => undefined);
    if (disk?.length) {
      const knownKeys = new Set(entries.map((entry) => entry.key));
      const missing = disk.map((record) => makeEntry(record, 1)).filter((entry) => !knownKeys.has(entry.key));
      if (missing.length) {
        try {
          await writeLocal(missing, true);
          entries = await localEntries();
          schedule();
        } catch {
          entries.push(...missing);
        }
      }
    }
    if (unreadable && !entries.length) throw unreadable;
    return entries.filter((entry) => !entry.deleted).map(recordData);
  }

  async function put(records, { ifMissing = false } = {}) {
    if (!records.length) return;
    const saved = await writeLocal(records.map((record) => makeEntry(record, 1)), ifMissing);
    mirror(saved);
    if (saved.length) schedule();
  }

  async function remove(category, id) {
    const key = assetKey(category, id);
    const entry = { key, category, id, deleted: true, pending: 1, revision: crypto.randomUUID() };
    await writeLocal([entry], false);
    mirror([entry]);
    schedule();
  }

  function cloudRequest(path, options = {}, timeout = 180000) {
    return fetch(path, {
      credentials: "same-origin",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(timeout),
      ...options,
    });
  }

  function cloudAssetPath(category, id) {
    return `${cloudPath}/${assetKey(category, id)}`;
  }

  async function readCloud(category, id) {
    const response = await cloudRequest(cloudAssetPath(category, id));
    if (response.status === 404) return undefined;
    if (!response.ok) throw new Error(`无法读取云端素材（${response.status}）。`);
    const rawMetadata = response.headers.get(metadataHeader);
    if (!rawMetadata) throw new Error("云端素材缺少文件信息。");
    const { name, duration, etag, updatedAt } = JSON.parse(decodeURIComponent(rawMetadata));
    return makeEntry({ id, category, name, duration, etag, updatedAt, blob: await response.blob() }, 0);
  }

  async function restore(entry, previous) {
    let restored = false;
    await transact("readwrite", (store) => {
      const request = store.get(entry.key);
      request.onsuccess = () => {
        if (request.result?.revision !== previous?.revision) return;
        store.put(entry);
        restored = true;
      };
    });
    if (entry.pending && restored) schedule();
    return restored;
  }

  async function get(category, id) {
    const key = assetKey(category, id);
    const local = await readEntry(key).catch(() => undefined);
    if (local) return local.deleted ? undefined : recordData(local);
    try {
      const disk = await window.MujianLocalMediaFolder?.read(category, id).catch(() => undefined);
      const entry = disk ? makeEntry(disk, 1) : await readCloud(category, id);
      if (!entry) return undefined;
      if (await restore(entry).catch(() => false)) {
        if (!disk) mirror([entry]);
        return recordData(entry);
      }
      const latest = await readEntry(key).catch(() => undefined);
      return latest?.deleted ? undefined : recordData(latest ?? entry);
    } catch {
      return undefined;
    }
  }

  async function sendCloud(entry) {
    const path = cloudAssetPath(entry.category, entry.id);
    if (entry.deleted) {
      const response = await cloudRequest(path, { method: "DELETE" });
      if (response.status !== 204) throw new Error(`云端素材删除未保存（${response.status}）。`);
      return {};
    }
    const response = await cloudRequest(path, {
      method: "PUT",
      body: entry.blob,
      headers: { [metadataHeader]: encodeURIComponent(JSON.stringify({ name: entry.name, duration: entry.duration })) },
    });
    if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) {
      throw new Error(`云端素材上传未保存（${response.status}）。`);
    }
    const { asset } = await response.json();
    if (asset?.id !== entry.id || asset?.category !== entry.category || asset?.size !== entry.blob.size) {
      throw new Error("云端素材上传结果不完整。");
    }
    return cloudVersion(asset);
  }

  async function settle(entry, version) {
    await transact("readwrite", (store) => {
      const request = store.get(entry.key);
      request.onsuccess = () => {
        if (request.result?.revision === entry.revision) store.put({ ...entry, ...version, pending: 0 });
      };
    });
  }

  async function backUpArchiveAssets(assets) {
    if (!assets.length) return;
    const execute = async () => {
      for (const { category, id } of assets) {
        const entry = await readEntry(assetKey(category, id));
        if (!entry || entry.deleted) throw new Error("存档引用的素材已不在本机素材库。");
        if (!entry.pending) {
          const response = await cloudRequest(cloudAssetPath(category, id), { method: "HEAD" }, 15000);
          if (response.ok) continue;
          if (response.status !== 404) throw new Error(`素材「${entry.name}」暂时无法连接云端。`);
        }
        const version = await sendCloud(entry);
        await settle(entry, version);
      }
    };
    await (navigator.locks ? navigator.locks.request("mujian-media-backup", execute) : execute());
  }

  async function pendingCount() {
    return transact("readonly", (store) => store.index("pending").count(1));
  }

  async function restoreCloud(onRestored) {
    const known = new Map((await localEntries()).map((entry) => [entry.key, entry]));
    const cursors = new Set();
    let cursor;
    do {
      const path = cursor ? `${cloudPath}?${new URLSearchParams({ cursor })}` : cloudPath;
      const response = await cloudRequest(path, {}, 15000);
      if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) {
        throw new Error(`云端素材库暂不可用（${response.status}）。`);
      }
      const page = await response.json();
      for (const { category, id, etag } of page.assets) {
        const key = assetKey(category, id);
        const previous = known.get(key);
        if (previous && (previous.deleted || previous.pending || !etag || !previous.etag || previous.etag === etag)) continue;
        const entry = await readCloud(category, id);
        if (entry && await restore(entry, previous)) {
          known.set(key, entry);
          mirror([entry]);
          onRestored();
        }
      }
      cursor = page.cursor;
      if (cursor && (typeof cursor !== "string" || cursors.has(cursor))) throw new Error("云端素材列表不完整。");
      cursors.add(cursor);
    } while (cursor);
  }

  function update(state, pending, restored = 0) {
    status = { state, pending, restored };
    for (const listener of listeners) {
      try { listener({ ...status }); } catch (error) { console.error(error); }
    }
    return { ...status };
  }

  async function reconcile() {
    let pending = 0;
    let restored = 0;
    try {
      const entries = await transact("readonly", (store) => store.index("pending").getAll(1));
      pending = entries.length;
      update("syncing", pending);
      for (const entry of entries) {
        if ((await readEntry(entry.key))?.revision !== entry.revision) continue;
        const version = await sendCloud(entry);
        await settle(entry, version);
        pending--;
      }
      await restoreCloud(() => { restored++; });
      retryDelay = 5000;
      pending = await pendingCount();
      return update(pending ? "syncing" : "synced", pending, restored);
    } catch {
      schedule(retryDelay);
      retryDelay = Math.min(retryDelay * 2, 60000);
      return update("offline", pending, restored);
    }
  }

  function sync() {
    window.clearTimeout(timer);
    if (!running) {
      const execute = () => reconcile();
      running = (navigator.locks ? navigator.locks.request("mujian-media-backup", execute) : execute()).finally(() => {
        running = undefined;
        lastSync = Date.now();
        if (requested) {
          requested = false;
          schedule();
        }
      });
    }
    return running;
  }

  function schedule(delay = 300) {
    if (running && delay === 300) {
      requested = true;
      return;
    }
    window.clearTimeout(timer);
    timer = window.setTimeout(sync, delay);
  }

  function onChange(listener) {
    listeners.add(listener);
    listener({ ...status });
    return () => listeners.delete(listener);
  }

  window.addEventListener("online", () => schedule());
  window.addEventListener("focus", () => { if (Date.now() - lastSync > 30000) schedule(); });
  window.MujianMediaStorage = { put, get, list, remove, sync, onChange, backupToFolder, backUpArchiveAssets };
})();
