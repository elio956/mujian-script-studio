(function () {
  "use strict";

  const folderName = "幕间素材库";
  const markerName = "mujian-library.json";
  const format = "mujian-media-folder-v1";
  const idPattern = /^[a-z0-9_-]{1,90}$/i;
  const categoryPattern = /^[a-z][a-z0-9-]{0,23}$/;
  const extensions = Object.freeze({
    "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif",
    "image/avif": "avif", "video/mp4": "mp4", "video/webm": "webm",
    "audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/mp4": "m4a", "audio/x-m4a": "m4a",
    "audio/aac": "aac", "audio/wav": "wav", "audio/wave": "wav", "audio/x-wav": "wav",
    "audio/ogg": "ogg", "audio/webm": "webm", "audio/flac": "flac", "audio/x-flac": "flac",
  });
  let savedFolder;
  const supported = typeof window.showDirectoryPicker === "function";

  function unavailable(error) {
    return error?.name === "NotFoundError";
  }

  async function optional(action) {
    try {
      return await action();
    } catch (error) {
      if (!unavailable(error)) throw error;
      return null;
    }
  }

  function directorySetting(save, handle) {
    return new Promise((resolve, reject) => {
      const open = indexedDB.open("mujian.local-media-folder", 1);
      open.onupgradeneeded = () => open.result.createObjectStore("settings");
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const database = open.result;
        const transaction = database.transaction("settings", save ? "readwrite" : "readonly");
        const settings = transaction.objectStore("settings");
        const request = save ? settings.put(handle, "folder") : settings.get("folder");
        transaction.oncomplete = () => {
          database.close();
          resolve(request.result);
        };
        transaction.onabort = () => {
          database.close();
          reject(transaction.error);
        };
      };
    });
  }

  function selectedDirectory() {
    if (!supported) return Promise.resolve(null);
    if (!savedFolder) {
      savedFolder = directorySetting(false).catch(() => {
        savedFolder = undefined;
        return null;
      });
    }
    return savedFolder;
  }

  async function accessibleDirectory(mode) {
    const directory = await selectedDirectory();
    return directory && (await directory.queryPermission({ mode })) === "granted" ? directory : null;
  }

  async function readFile(directory, name) {
    return optional(async () => (await directory.getFileHandle(name)).getFile());
  }

  async function writeFile(directory, name, value) {
    const file = await directory.getFileHandle(name, { create: true });
    const stream = await file.createWritable();
    try {
      await stream.write(value);
      await stream.close();
    } catch (error) {
      await stream.abort().catch(() => {});
      throw error;
    }
  }

  async function readJson(directory, name) {
    const file = await readFile(directory, name);
    if (!file) return null;
    if (file.size > 8192) throw new Error("本地素材索引格式不正确。");
    return JSON.parse(await file.text());
  }

  async function chooseFolder() {
    if (!supported) throw new Error("此浏览器无法连接文件夹。");
    const parent = await window.showDirectoryPicker({ id: "mujian-media", mode: "readwrite" });
    const ownMarker = parent.name === folderName ? await readJson(parent, markerName) : null;
    const directory = ownMarker?.format === format ? parent : await parent.getDirectoryHandle(folderName, { create: true });
    await navigator.locks.request("mujian:initialize-media-folder", async () => {
      const marker = await readJson(directory, markerName);
      if (marker?.format === format) return;
      const entries = directory.values();
      if (!(await entries.next()).done) throw new Error("选定位置已有同名文件夹，请选择其他位置。");
      await writeFile(directory, markerName, JSON.stringify({ format }, null, 2));
    });
    await directorySetting(true, directory);
    savedFolder = Promise.resolve(directory);
    return status();
  }

  async function status() {
    const directory = await selectedDirectory();
    const ready = Boolean(await accessibleDirectory("readwrite"));
    return { supported, name: directory?.name || "", ready };
  }

  function metadataName(id) {
    return `asset-${Array.from(id, (character) => character.charCodeAt(0).toString(16)).join("")}.json`;
  }

  function categoryDirectory(directory, category, create = false) {
    return optional(() => directory.getDirectoryHandle(`kind-${category}`, { create }));
  }

  function validIdentifier(category, id) {
    return typeof category === "string" && categoryPattern.test(category) &&
      typeof id === "string" && idPattern.test(id);
  }

  function validMetadata(metadata, category, id) {
    return metadata?.format === format && metadata.category === category && metadata.id === id &&
      typeof metadata.name === "string" && typeof metadata.file === "string" &&
      /^素材-[^<>:"/\\|?*\x00-\x1f]{1,65}-[a-f0-9-]{36}\.[a-z0-9]+$/u.test(metadata.file) &&
      Object.hasOwn(extensions, metadata.type);
  }

  async function recordFrom(directory, category, id) {
    const metadata = await readJson(directory, metadataName(id));
    if (!validMetadata(metadata, category, id)) return null;
    const file = await readFile(directory, metadata.file);
    if (!file) return null;
    const { format: fileFormat, file: fileName, type, ...record } = metadata;
    return { ...record, blob: file.type === type ? file : file.slice(0, file.size, type) };
  }

  async function read(category, id) {
    if (!validIdentifier(category, id)) return null;
    const root = await accessibleDirectory("read");
    const directory = root && await categoryDirectory(root, category);
    return directory ? recordFrom(directory, category, id) : null;
  }

  async function list() {
    const root = await accessibleDirectory("read");
    if (!root) return [];
    const records = [];
    for await (const directory of root.values()) {
      const category = directory.name.slice(5);
      if (directory.kind !== "directory" || !directory.name.startsWith("kind-") || !categoryPattern.test(category)) continue;
      for await (const file of directory.values()) {
        if (file.kind !== "file" || !/^asset-(?:[a-f0-9]{2}){1,90}\.json$/.test(file.name)) continue;
        const id = file.name.slice(6, -5).match(/../g).map((byte) => String.fromCharCode(parseInt(byte, 16))).join("");
        if (!validIdentifier(category, id)) continue;
        const record = await recordFrom(directory, category, id).catch((error) => {
          if (!(error instanceof SyntaxError)) throw error;
          return null;
        });
        if (record) records.push(record);
      }
    }
    return records;
  }

  async function save(record) {
    const { id, category, name, blob } = record;
    const root = await accessibleDirectory("readwrite");
    if (!root) return false;
    const extension = blob instanceof Blob && Object.hasOwn(extensions, blob.type) && extensions[blob.type];
    if (!validIdentifier(category, id) || typeof name !== "string" || !extension) {
      throw new Error("无法将此素材保存到本地文件夹。");
    }
    return navigator.locks.request(`mujian:file:${category}:${id}`, async () => {
      const directory = await categoryDirectory(root, category, true);
      const index = metadataName(id);
      const previous = await readJson(directory, index);
      if (previous && !validMetadata(previous, category, id)) throw new Error("本地素材索引格式不正确。");
      const revision = record.revision ?? record.updatedAt;
      if (previous && revision !== undefined && (previous.revision ?? previous.updatedAt) === revision &&
          previous.name === name && previous.type === blob.type && previous.size === blob.size &&
          await readFile(directory, previous.file)) return true;
      const stem = name.replace(/\.[a-z0-9]+$/i, "").replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").trim().slice(0, 48) || "未命名";
      const file = `素材-${stem}-${crypto.randomUUID()}.${extension}`;
      const metadata = { format, id, category, name, type: blob.type, file, size: blob.size };
      for (const key of ["duration", "updatedAt", "etag", "version", "revision"]) {
        if (typeof record[key] === "number" || typeof record[key] === "string") metadata[key] = record[key];
      }
      try {
        await writeFile(directory, file, blob);
        await writeFile(directory, index, JSON.stringify(metadata, null, 2));
      } catch (error) {
        await directory.removeEntry(file).catch(() => {});
        if (!previous) {
          const incompleteIndex = await readFile(directory, index).catch(() => null);
          if (incompleteIndex?.size === 0) await directory.removeEntry(index).catch(() => {});
        }
        throw error;
      }
      if (previous) await directory.removeEntry(previous.file).catch(() => {});
      return true;
    });
  }

  async function remove(category, id) {
    const root = await accessibleDirectory("readwrite");
    if (!root || !validIdentifier(category, id)) return false;
    return navigator.locks.request(`mujian:file:${category}:${id}`, async () => {
      const directory = await categoryDirectory(root, category);
      if (!directory) return true;
      const index = metadataName(id);
      const metadata = await readJson(directory, index);
      if (!metadata) return true;
      if (!validMetadata(metadata, category, id)) throw new Error("本地素材索引格式不正确。");
      await optional(() => directory.removeEntry(metadata.file));
      await optional(() => directory.removeEntry(index));
      return true;
    });
  }

  window.MujianLocalMediaFolder = Object.freeze({ chooseFolder, status, read, list, save, remove });
})();
