(() => {
  "use strict";

  const ALL = Symbol("all avatars");
  const categoryByHost = new WeakMap();
  let activeDialog = null;

  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  }

  function button(text, className) {
    const element = node("button", className, text);
    element.type = "button";
    return element;
  }

  function getCatalog() {
    const known = new Set();
    return (Array.isArray(window.MujianAvatarAssets) ? window.MujianAvatarAssets : []).filter(asset => {
      const valid = asset && typeof asset.id === "string" && /^avatar-[a-z\d._-]+$/i.test(asset.id) &&
        typeof asset.category === "string" && Boolean(asset.category.trim()) &&
        typeof asset.name === "string" && Boolean(asset.name.trim()) &&
        typeof asset.src === "string" && /^\.?\/?media\/avatars\/[a-z\d_.-]+\.(?:png|webp|jpe?g|avif)$/i.test(asset.src) &&
        !known.has(asset.id);
      if (valid) known.add(asset.id);
      return valid;
    });
  }

  function mount(host, { selected, onSelect, catalog, wrapOption } = {}) {
    const defaultCatalog = getCatalog();
    const available = catalog ?? defaultCatalog;
    const categories = [...new Set([...defaultCatalog, ...available].map(asset => asset.category))];
    const collection = node("div", "avatar-collection");
    const filters = node("div", "avatar-filters");
    filters.setAttribute("role", "group");
    filters.setAttribute("aria-label", "头像分类");
    const grid = node("div", "avatar-options");
    grid.setAttribute("role", "group");
    grid.setAttribute("aria-label", "可选头像");
    const status = node("p", "avatar-picker-status");
    status.setAttribute("role", "status");
    status.hidden = true;
    collection.append(filters, grid, status);
    host.replaceChildren(collection);

    let active = categoryByHost.get(host) ?? ALL;
    let currentSelection = selected;
    let choosing = false;
    const byId = new Map();
    const byCategory = new Map();
    if (active !== ALL && !categories.includes(active)) active = ALL;

    function setSelected(assetId) {
      currentSelection = assetId;
      for (const [id, item] of byId) item.setAttribute("aria-pressed", String(id === assetId));
    }

    function setTabStop(item) {
      for (const option of byId.values()) {
        const tabIndex = option === item ? 0 : -1;
        option.tabIndex = tabIndex;
        if (option.parentElement === grid) continue;
        for (const control of option.parentElement.querySelectorAll("button:not(.avatar-option)")) {
          control.tabIndex = tabIndex;
        }
      }
    }

    async function choose(assetId) {
      if (choosing || typeof onSelect !== "function") return;
      choosing = true;
      status.hidden = true;
      try {
        const applied = await onSelect(assetId);
        if (applied === false) throw new Error("暂时无法替换此角色的头像。");
        setSelected(assetId);
      } catch (error) {
        status.textContent = error.message || "头像没有应用，请重试。";
        status.hidden = false;
      } finally {
        choosing = false;
      }
    }

    function showCategory(category) {
      active = category;
      categoryByHost.set(host, category);
      for (const [key, filter] of byCategory) filter.setAttribute("aria-pressed", String(key === category));
      const visible = category === ALL ? available : available.filter(asset => asset.category === category);
      const items = document.createDocumentFragment();
      byId.clear();
      for (const asset of visible) {
        const item = button("", "avatar-option");
        item.title = asset.name;
        item.dataset.avatarId = asset.id;
        item.setAttribute("aria-label", `选择头像 ${asset.name}`);
        const picture = node("img", "avatar-option-image");
        picture.alt = "";
        picture.src = asset.src;
        picture.decoding = "async";
        picture.loading = "lazy";
        picture.draggable = false;
        item.append(picture, node("span", "avatar-option-name", asset.name));
        byId.set(asset.id, item);
        items.append(wrapOption ? wrapOption(asset, item) : item);
      }
      grid.replaceChildren(items);
      grid.scrollTop = 0;
      status.textContent = category === ALL ? "没有可选头像。" : "这个分类没有可选头像。";
      status.hidden = Boolean(visible.length);
      setSelected(currentSelection);
      setTabStop(byId.get(currentSelection) ?? byId.values().next().value);
    }

    for (const category of [ALL, ...categories]) {
      const filter = button(category === ALL ? "全部" : category, "avatar-filter");
      filter.addEventListener("click", () => showCategory(category));
      filters.append(filter);
      byCategory.set(category, filter);
    }

    grid.addEventListener("click", event => {
      const item = event.target.closest(".avatar-option");
      if (!item) return;
      setTabStop(item);
      choose(item.dataset.avatarId);
    });

    grid.addEventListener("focusin", event => {
      if (event.target.matches(".avatar-option")) setTabStop(event.target);
    });

    grid.addEventListener("keydown", event => {
      const directions = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"];
      if (!directions.includes(event.key) || !event.target.matches(".avatar-option")) return;
      const items = [...byId.values()];
      const current = items.indexOf(event.target);
      const columns = getComputedStyle(grid).gridTemplateColumns.split(/\s+/).length;
      const offsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns };
      const index = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1
        : Math.max(0, Math.min(items.length - 1, current + offsets[event.key]));
      event.preventDefault();
      setTabStop(items[index]);
      items[index].focus();
    });

    filters.hidden = !categories.length;
    showCategory(active);
    return { setSelected };
  }

  function open({ speaker, selected, onSelect, onClose, catalog } = {}) {
    if (typeof onSelect !== "function") return;
    if (activeDialog?.open) activeDialog.close();
    const previousFocus = document.activeElement;
    const dialog = node("dialog", "avatar-picker-dialog");
    dialog.setAttribute("aria-label", "选择头像");
    const header = node("header", "avatar-picker-header");
    const heading = node("div", "avatar-picker-heading");
    heading.append(node("h2", "", "选择头像"));
    if (speaker) heading.append(node("p", "", speaker));
    const close = button("关闭", "button");
    header.append(heading, close);
    const body = node("div", "avatar-picker-body");
    dialog.append(header, body);
    document.body.append(dialog);
    activeDialog = dialog;

    mount(body, {
      selected,
      catalog,
      async onSelect(assetId) {
        const applied = await onSelect(assetId);
        if (applied !== false && dialog.open) dialog.close();
        return applied;
      },
    });
    close.addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => {
      dialog.remove();
      if (activeDialog !== dialog) return;
      activeDialog = null;
      if (onClose) onClose();
      else if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    }, { once: true });
    dialog.showModal();
  }

  window.MujianAvatarPicker = { getCatalog, mount, open };
})();
