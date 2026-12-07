(() => {
  "use strict";

  const path = "/api/archives";
  const dateFormat = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" });
  let database;

  function openRecovery() {
    if (!database) {
      database = new Promise((resolve, reject) => {
        const request = indexedDB.open("screenplay-studio.archive-recovery", 1);
        request.onupgradeneeded = () => request.result.createObjectStore("recovery");
        request.onsuccess = () => {
          const db = request.result;
          db.onversionchange = () => { db.close(); database = undefined; };
          resolve(db);
        };
        request.onerror = () => reject(new Error("无法打开本机回滚备份。"));
      });
      database.catch(() => { database = undefined; });
    }
    return database;
  }

  async function recoveryOperation(mode, action) {
    const db = await openRecovery();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction("recovery", mode);
      const request = action(transaction.objectStore("recovery"));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(new Error("无法读写本机回滚备份。"));
    });
  }

  function readRecovery(id) {
    return id ? recoveryOperation("readonly", (store) => store.get(id)) : undefined;
  }

  async function writeRecovery(snapshot) {
    const id = crypto.randomUUID();
    await recoveryOperation("readwrite", (store) => store.add({ snapshot, savedAt: Date.now() }, id));
    return id;
  }

  function removeRecovery(id) {
    if (id) void recoveryOperation("readwrite", (store) => store.delete(id)).catch(() => {});
  }

  async function request(url, options) {
    const response = await fetch(url, {
      credentials: "same-origin", cache: "no-store", redirect: "error",
      signal: AbortSignal.timeout(20000), ...options,
    }).catch(() => { throw new Error("暂时连不上云端存档。"); });
    const data = await response.json().catch(() => undefined);
    if (!response.ok || !data) {
      const error = new Error(data?.error || "云端存档暂不可用。");
      error.status = response.status;
      throw error;
    }
    return data;
  }

  async function listArchives() {
    const entries = [];
    const cursors = new Set();
    let cursor;
    do {
      const data = await request(cursor ? `${path}?${new URLSearchParams({ cursor })}` : path);
      if (!Array.isArray(data.archives) || (data.cursor && cursors.has(data.cursor))) {
        throw new Error("云端存档列表不完整。");
      }
      entries.push(...data.archives);
      cursor = data.cursor;
      cursors.add(cursor);
    } while (cursor);
    return entries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  function slotUrl(novel, slot) {
    return `${path}/${slot}?${new URLSearchParams({ novel })}`;
  }

  function create({ onOpen, capture, restore, getRecovery }) {
    const dialog = document.getElementById("archive-dialog");
    const launcher = document.getElementById("open-archives");
    const close = document.getElementById("close-archives");
    const novelSelect = document.getElementById("archive-novels");
    const novelName = document.getElementById("archive-novel-name");
    const slots = document.getElementById("archive-slots");
    const status = document.getElementById("archive-status");
    const recoveryLabel = document.getElementById("archive-recovery");
    const recover = document.getElementById("restore-archive-recovery");
    const template = document.getElementById("archive-slot-template");
    let entries = [];
    let recovery;
    let ready = false;
    let busy = false;
    let selected;

    function novel() {
      return novelSelect.value || novelName.value.trim().normalize("NFC");
    }

    function setStatus(message, error = false) {
      status.textContent = message;
      status.classList.toggle("is-error", error);
    }

    function archiveAt(slot) {
      return entries.find((entry) => entry.novel === novel() && entry.slot === slot);
    }

    const rows = [1, 2, 3].map((slot) => {
      const row = template.content.firstElementChild.cloneNode(true);
      const title = row.querySelector("h3");
      const details = row.querySelector("p");
      const save = row.querySelector("[data-archive-save]");
      const load = row.querySelector("[data-archive-load]");
      title.textContent = `存档 ${slot}`;
      save.addEventListener("click", () => void saveSlot(slot));
      load.addEventListener("click", () => void readSlot(slot));
      slots.append(row);
      return { slot, details, save, load };
    });

    function updateNovels(preferred) {
      const novels = [...new Set(entries.map((entry) => entry.novel))];
      novelSelect.replaceChildren(...novels.map((name) => new Option(name, name)), new Option("新建小说", ""));
      novelSelect.value = novels.includes(preferred) ? preferred : novels[0] ?? "";
    }

    function render() {
      const name = novel();
      const valid = name.length > 0 && name.length <= 80 && !/[\u0000-\u001f\u007f]/u.test(name);
      novelName.parentElement.hidden = Boolean(novelSelect.value);
      novelName.disabled = novelSelect.disabled = busy || !ready;
      close.disabled = busy;
      recover.disabled = busy || !recovery;
      recoveryLabel.textContent = recovery
        ? `可恢复「${recovery.snapshot.draft.title || "未命名场景"}」 · ${dateFormat.format(recovery.savedAt)}`
        : "读取存档前，工作台会在本机留一份回滚备份。";
      for (const { slot, details, save, load } of rows) {
        const entry = archiveAt(slot);
        details.textContent = entry
          ? `${entry.title || "未命名场景"} · ${dateFormat.format(new Date(entry.updatedAt))}`
          : ready ? "空存档" : "待连接";
        save.textContent = entry ? "覆盖" : "保存";
        save.setAttribute("aria-label", `${save.textContent}存档 ${slot}`);
        load.setAttribute("aria-label", `读取存档 ${slot}`);
        save.disabled = busy || !ready || !valid;
        load.disabled = busy || !ready || !entry;
      }
    }

    async function run(message, action) {
      if (busy) return;
      busy = true;
      setStatus(message);
      render();
      try {
        await action();
      } catch (error) {
        if (error.status === 412) {
          const name = novel();
          await listArchives().then((items) => {
            entries = items;
            updateNovels(name);
          }).catch(() => { ready = false; });
        }
        setStatus(error.message || "存档操作失败，请重试。", true);
      } finally {
        busy = false;
        render();
      }
    }

    async function saveSlot(slot) {
      const name = novel();
      const entry = archiveAt(slot);
      if (entry && !window.confirm(`覆盖「${name}」的存档 ${slot}？`)) return;
      await run("正在保存到云端…", async () => {
        const contents = await capture();
        const { archive } = await request(slotUrl(name, slot), {
          method: "PUT",
          headers: { "Content-Type": "application/json", ...(entry
            ? { "If-Match": entry.etag } : { "If-None-Match": "*" }) },
          body: JSON.stringify(contents),
        });
        if (!archive || archive.novel !== name || archive.slot !== slot) throw new Error("云端未确认存档，请重新打开列表核对。");
        entries = [archive, ...entries.filter((item) => item !== entry)];
        selected = name;
        updateNovels(name);
        novelName.value = "";
        setStatus(`已同步「${name}」的存档 ${slot}。`);
      });
    }

    async function readSlot(slot) {
      const entry = archiveAt(slot);
      if (!entry) return;
      await run("正在读取存档并备份当前页面…", async () => {
        const contents = await request(slotUrl(entry.novel, slot), { headers: { "If-Match": entry.etag } });
        await restore(contents, `已读取「${entry.novel}」的存档 ${slot}`);
        selected = entry.novel;
        dialog.close();
      });
    }

    launcher.addEventListener("click", () => {
      onOpen();
      ready = false;
      recovery = undefined;
      dialog.showModal();
      void run("正在连接云端存档…", async () => {
        // Rollback remains available if the cloud is unreachable.
        recovery = await getRecovery().catch(() => undefined);
        render();
        entries = await listArchives();
        updateNovels(selected);
        ready = true;
        setStatus("");
      });
    });
    close.addEventListener("click", () => dialog.close());
    dialog.addEventListener("cancel", (event) => { if (busy) event.preventDefault(); });
    novelSelect.addEventListener("change", () => {
      selected = novelSelect.value;
      setStatus("");
      render();
      if (!selected) novelName.focus();
    });
    novelName.addEventListener("input", render);
    recover.addEventListener("click", () => {
      if (!recovery) return;
      void run("正在恢复本机备份…", async () => {
        await restore(recovery, "已回滚到本机备份");
        dialog.close();
      });
    });
  }

  window.MujianProjectArchives = { create, readRecovery, writeRecovery, removeRecovery };
})();
