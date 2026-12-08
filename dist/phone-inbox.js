(() => {
  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function unreadCount(value) {
    const count = Number(value);
    return Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  }

  function textForSearch(value) {
    return String(value ?? "").normalize("NFKC").toLocaleLowerCase();
  }

  function avatarTiles(avatars, title) {
    const mosaic = node("span", "phone-inbox-avatar");
    mosaic.setAttribute("aria-hidden", "true");
    const tiles = avatars?.length ? avatars.slice(0, 4) : [{ label: title }];
    mosaic.dataset.tiles = String(tiles.length);
    for (const { label, src, color } of tiles) {
      const tile = node("span", "phone-inbox-avatar-tile", Array.from(label || title || "群")[0]);
      if (color) tile.style.backgroundColor = color;
      if (src) {
        const image = node("img");
        image.alt = "";
        image.decoding = "async";
        image.draggable = false;
        image.addEventListener("error", () => image.remove(), { once: true });
        image.src = src;
        tile.append(image);
      }
      mosaic.append(tile);
    }
    return mosaic;
  }

  function createPhoneInbox({ onOpen, onAvatar, onNotifications } = {}) {
    const element = node("section", "phone-inbox");
    element.setAttribute("aria-label", "消息");
    element.hidden = true;

    const header = node("header", "phone-inbox-header");
    const title = node("h2", "phone-inbox-title", "消息");
    const searchField = node("label", "phone-inbox-search");
    const search = node("input", "phone-inbox-query");
    search.type = "search";
    search.placeholder = "搜索";
    search.setAttribute("aria-label", "搜索消息");
    search.autocomplete = "off";
    search.enterKeyHint = "search";
    searchField.append(search);
    header.append(title, searchField);

    const scroll = node("div", "phone-inbox-scroll");
    const list = node("ul", "phone-inbox-list");
    list.setAttribute("aria-label", "会话");
    const empty = node("p", "phone-inbox-empty");
    empty.setAttribute("role", "status");
    scroll.append(list, empty);

    const bar = node("nav", "phone-inbox-bar");
    bar.setAttribute("aria-label", "消息筛选与导航");
    const allTab = tab("all", "全部");
    const unreadTab = tab("unread", "未读");
    const count = node("span", "phone-inbox-tab-count");
    count.hidden = true;
    unreadTab.append(count);
    bar.append(allTab, unreadTab);
    if (typeof onNotifications === "function") {
      const notificationTab = tab("notifications", "通知");
      notificationTab.addEventListener("click", onNotifications);
      bar.append(notificationTab);
    }

    let conversations = [];
    let activeId;
    let unreadOnly = false;
    let visibleRows = [];
    element.append(header, scroll, bar);

    function tab(kind, name) {
      const button = node("button", "phone-inbox-tab");
      const icon = node("span", "phone-inbox-tab-icon");
      icon.setAttribute("aria-hidden", "true");
      button.append(icon, node("span", "phone-inbox-tab-label", name));
      button.type = "button";
      button.dataset.inboxTab = kind;
      return button;
    }

    function conversationRow(conversation) {
      const { id, title, preview, time, unread, avatars } = conversation;
      const item = node("li", "phone-inbox-entry");
      const avatar = node("button", "phone-inbox-edit-avatar");
      avatar.type = "button";
      avatar.dataset.inboxAvatar = String(id);
      avatar.setAttribute("aria-label", `更换${title}的头像`);
      avatar.title = "更换头像";
      avatar.append(avatarTiles(avatars, title));
      avatar.addEventListener("click", () => onAvatar?.(id));
      const button = node("button", "phone-inbox-row");
      button.type = "button";
      button.dataset.inboxConversation = String(id);
      if (id === activeId) button.setAttribute("aria-current", "true");

      const copy = node("span", "phone-inbox-copy");
      copy.append(node("strong", "phone-inbox-name", title), node("span", "phone-inbox-preview", preview));
      const details = node("span", "phone-inbox-details");
      if (time) details.append(node("span", "phone-inbox-time", time));
      const amount = unreadCount(unread);
      if (amount) {
        const badge = node("span", "phone-inbox-badge", amount);
        badge.setAttribute("aria-label", `${amount} 条未读`);
        details.append(badge);
      }

      button.append(copy, details);
      button.addEventListener("click", () => onOpen?.(id));
      item.append(avatar, button);
      return item;
    }

    function sameEntry(previous, next) {
      const fields = ["id", "title", "preview", "time", "unread", "current"];
      if (!previous || fields.some(field => previous[field] !== next[field])) return false;
      const before = previous.avatars ?? [];
      const after = next.avatars ?? [];
      return before.length === after.length && before.every((avatar, index) => {
        const other = after[index];
        return avatar.src === other.src && avatar.label === other.label && avatar.color === other.color;
      });
    }

    function render() {
      const query = textForSearch(search.value).trim();
      const matches = conversations
        .filter(item => (!unreadOnly || unreadCount(item.unread)) &&
          (!query || textForSearch(`${item.title} ${item.preview ?? ""}`).includes(query)))
        .map(item => ({ ...item, current: item.id === activeId }));
      const unread = conversations.reduce((total, item) => total + unreadCount(item.unread), 0);
      count.hidden = !unread;
      if (unread) count.textContent = unread;
      allTab.setAttribute("aria-pressed", String(!unreadOnly));
      unreadTab.setAttribute("aria-pressed", String(unreadOnly));

      if (matches.length !== visibleRows.length || !matches.every((item, index) => sameEntry(visibleRows[index], item))) {
        const active = document.activeElement;
        const attribute = active?.hasAttribute("data-inbox-avatar") ? "data-inbox-avatar" : "data-inbox-conversation";
        const focusedId = list.contains(active) ? active.getAttribute(attribute) : null;
        list.replaceChildren(...matches.map(conversationRow));
        if (focusedId !== null) focusControl(focusedId, attribute);
        visibleRows = matches;
      }

      list.hidden = !matches.length;
      empty.hidden = Boolean(matches.length);
      if (!matches.length) {
        const message = query ? "没有找到相关会话" : unreadOnly ? "没有未读消息" : "暂无会话";
        if (message !== empty.textContent) empty.textContent = message;
      }
    }

    function changeFilter(onlyUnread) {
      unreadOnly = onlyUnread;
      scroll.scrollTop = 0;
      render();
    }

    allTab.addEventListener("click", () => changeFilter(false));
    unreadTab.addEventListener("click", () => changeFilter(true));
    search.addEventListener("input", () => {
      scroll.scrollTop = 0;
      render();
    });

    function update({ theme, conversations: items, activeId: currentId }) {
      element.dataset.inboxTheme = theme === "night" ? "night" : "day";
      conversations = items ?? [];
      activeId = currentId;
      render();
    }

    function focusControl(id, attribute = "data-inbox-conversation") {
      const control = id && list.querySelector(`[${attribute}="${CSS.escape(id)}"]`);
      (control || search).focus({ preventScroll: true });
    }

    render();
    return { element, update, focusControl };
  }

  window.createPhoneInbox = createPhoneInbox;
})();
