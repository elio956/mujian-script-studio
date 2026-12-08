(() => {
  const GROUP = "group";
  const MESSAGE_TYPES = new Set(["message", "privateMessage", "image", "sticker", "video", "voice"]);
  const BANNER_DURATION = 3;
  const PRIVATE_ENTRY_DURATION = 0.22;
  const storyDate = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai", month: "long", day: "numeric", weekday: "long",
  }).format(new Date());

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(className, label, text) {
    const node = element("button", className, text);
    node.type = "button";
    node.setAttribute("aria-label", label);
    return node;
  }

  function preview(event) {
    const attachment = event.privateAttachment;
    if (attachment?.label && !event.emojiParts?.some(part => !part.emoji && part.text?.trim())) return attachment.label;
    if (event.type === "image") return event.appearance ? "[表情]" : "[图片]";
    if (event.type === "video") return "[视频]";
    if (event.type === "voice") return "[语音]";
    if (event.type === "sticker") return event.caption || "[表情]";
    return event.caption || event.text;
  }

  function history(events, sceneTime, characterName, isOwn) {
    const rooms = new Map([[GROUP, { records: [], incoming: [] }]]);
    const notifications = [];
    const privateNotifications = [];
    const notificationIds = new WeakMap();
    let clock = sceneTime;
    for (const event of events) {
      if (event.type === "time") clock = event.text;
      if (!MESSAGE_TYPES.has(event.type)) continue;
      const sender = characterName(event.speaker);
      const contact = event.recipient ?? sender;
      const id = event.type === "privateMessage" ? `private:${contact}` : GROUP;
      if (!rooms.has(id)) rooms.set(id, { records: [], incoming: [], sender: contact });
      const room = rooms.get(id);
      const record = { id, event, sender, time: clock, preview: preview(event) };
      room.records.push(record);
      if (!isOwn(event.speaker)) {
        record.notificationId = notifications.length;
        notificationIds.set(event, record.notificationId);
        room.incoming.push(record);
        notifications.push(record);
        if (event.type === "privateMessage") privateNotifications.push(record);
      }
    }
    return { rooms, notifications, privateNotifications, notificationIds };
  }

  function arrived(records, time) {
    let start = 0;
    let end = records.length;
    while (start < end) {
      const mid = (start + end) >>> 1;
      if (records[mid].event.at <= time) start = mid + 1;
      else end = mid;
    }
    return start;
  }

  function replyWindowAt(windows, time) {
    let first = 0;
    let last = windows?.length ?? 0;
    while (first < last) {
      const mid = (first + last) >>> 1;
      if (windows[mid].start <= time) first = mid + 1;
      else last = mid;
    }
    const current = windows?.[first - 1];
    return current && time < current.end ? current : undefined;
  }

  function swipe(target, direction, action) {
    let origin;
    target.addEventListener("pointerdown", event => {
      if (event.button !== 0 || !event.isPrimary ||
          event.target.closest(".phone-notification-list")) return;
      origin = event;
    });
    window.addEventListener("pointermove", event => {
      if (event.pointerId !== origin?.pointerId) return;
      const vertical = (event.clientY - origin.clientY) * direction;
      const horizontal = Math.abs(event.clientX - origin.clientX);
      if (vertical < 28 || vertical < horizontal * 1.25) return;
      origin = undefined;
      action();
    });
    for (const type of ["pointerup", "pointercancel"]) {
      window.addEventListener(type, () => { origin = undefined; });
    }
  }

  function create(screen, { avatar, drawRow, clock, wallpaper }) {
    const status = screen.querySelector("#phone-status");
    const back = screen.querySelector(".chat-return");
    const viewer = screen.querySelector(".phone-media-viewer");
    const base = [...screen.children].filter(node => node !== status && node !== viewer);
    const typingParts = [screen.querySelector(".phone-chat-footer"), screen.querySelector("#phone-typing-keyboard")]
      .filter(Boolean).map(node => {
        const anchor = document.createComment("group composer position");
        node.before(anchor);
        return { node, anchor };
      });
    const banner = button("phone-message-banner", "打开来信");
    const bannerAvatar = element("span", "phone-message-banner-avatar");
    const bannerDetails = element("span", "phone-message-banner-details");
    const bannerTitle = element("strong");
    const bannerPreview = element("span", "phone-message-banner-preview");
    bannerDetails.append(bannerTitle, bannerPreview);
    banner.append(bannerAvatar, bannerDetails, element("span", "phone-message-banner-arrow", "›"));
    banner.hidden = true;

    const overlay = element("section", "phone-quick-chat");
    const shade = element("div", "phone-quick-chat-shade");
    const sheet = element("div", "phone-quick-chat-sheet");
    const head = element("header", "phone-quick-chat-head");
    const close = button("phone-quick-chat-icon", "关闭小窗", "×");
    const expand = button("phone-quick-chat-icon", "展开会话", "↗");
    const heading = element("div", "phone-quick-chat-title");
    const title = element("strong");
    const caption = element("span");
    const log = element("div", "phone-quick-chat-log chat-messages");
    const rows = element("div", "conversation-items");
    const typingDock = element("div", "phone-quick-chat-composer");
    typingDock.hidden = true;
    typingDock.inert = true;
    log.tabIndex = 0;
    log.setAttribute("aria-label", "会话记录");
    log.setAttribute("data-follow-latest", "");
    log.append(rows);
    heading.append(title, caption);
    head.append(close, heading, expand);
    sheet.append(head, log, typingDock);
    overlay.append(shade, sheet);
    overlay.hidden = true;
    overlay.setAttribute("aria-label", "聊天小窗");

    const inbox = window.createPhoneInbox({ onOpen: openConversation, onNotifications: openCenter });
    const center = window.createPhoneNotificationCenter({ onClose: closeCenter, onOpen: openNotification });
    screen.append(inbox.element, banner, overlay, center.element);
    center.element.id = "phone-notification-center";
    status.setAttribute("aria-controls", center.element.id);
    status.setAttribute("aria-expanded", "false");

    let model;
    let time = 0;
    let view = GROUP;
    let quick;
    let reply;
    let navigation;
    let centerOverride;
    let centerTrigger;
    let quickTrigger;
    let dismissed;
    let showing;
    let eventCount = -1;
    let previousClock;
    let renderedQuick;
    let renderedId;
    let renderedCount = 0;
    let typingRoom;
    let typingDockMounted = false;
    let followsLatest = true;
    const read = new Map();
    const attachmentButtons = new WeakMap();
    const privateRows = new WeakMap();
    let enteringRows = new Set();

    function bounds(room, field) {
      return arrived(room[field], time);
    }

    function markRead(id) {
      read.set(id, bounds(model.phoneHistory.rooms.get(id), "incoming"));
    }

    function triggerFocus(trigger, fallback) {
      (trigger?.isConnected && !trigger.closest("[hidden]") ? trigger : fallback)?.focus({ preventScroll: true });
    }

    function showInbox() {
      markRead(GROUP);
      view = "inbox";
      quick = undefined;
      refresh();
      inbox.element.querySelector('input')?.focus({ preventScroll: true });
    }

    function openConversation(id) {
      markRead(id);
      if (id === GROUP) {
        view = GROUP;
        quick = undefined;
        refresh();
        back.focus({ preventScroll: true });
      } else {
        openQuick(id, true, document.activeElement);
      }
    }

    function openQuick(id, expanded, trigger, record) {
      markRead(id);
      quick = { id, expanded, record };
      quickTrigger = trigger;
      refresh();
      close.focus({ preventScroll: true });
    }

    function closeQuick() {
      if (!renderedQuick) return;
      const manual = Boolean(quick);
      if (reply && renderedQuick.id === reply.id) reply.dismissed = true;
      quick = undefined;
      refresh();
      if (manual) triggerFocus(quickTrigger, view === GROUP ? back : inbox.element.querySelector('input'));
      quickTrigger = undefined;
    }

    function openCenter() {
      if (!model || !center.element.hidden) return;
      centerTrigger = document.activeElement;
      centerOverride = true;
      refresh();
      center.element.focus({ preventScroll: true });
    }

    function closeCenter(restoreFocus = true) {
      if (center.element.hidden) return;
      centerOverride = false;
      refresh();
      if (restoreFocus) triggerFocus(centerTrigger, status);
      centerTrigger = undefined;
    }

    function openNotification(id) {
      const record = model.phoneHistory.notifications[id];
      if (!record || record.event.at > time) return;
      closeCenter(false);
      dismissed = record;
      openQuick(record.id, false, status, record);
    }

    function drawPrivateEntry(node, elapsed) {
      const remaining = Math.max(0, 1 - elapsed / PRIVATE_ENTRY_DURATION) ** 3;
      const value = remaining > 0 ? remaining.toFixed(3) : "";
      if (node.style.getPropertyValue("--private-entry") !== value) {
        if (value) node.style.setProperty("--private-entry", value);
        else node.style.removeProperty("--private-entry");
      }
    }

    function drawBanner(record) {
      if (record) drawPrivateEntry(banner, time - record.event.at);
      if (showing === record && (record || banner.hidden)) return;
      showing = record;
      banner.hidden = !record;
      if (!record) {
        banner.style.removeProperty("--private-entry");
        return;
      }
      const identity = avatar(record.sender);
      bannerAvatar.textContent = identity.label;
      if (identity.src) {
        const photo = element("img");
        photo.alt = "";
        photo.addEventListener("error", () => photo.remove(), { once: true });
        photo.src = identity.src;
        bannerAvatar.append(photo);
      }
      bannerTitle.textContent = record.sender;
      bannerPreview.textContent = record.preview;
      banner.setAttribute("aria-label", `打开${record.sender}的消息，${record.preview}`);
    }

    function followLatest(enabled) {
      followsLatest = enabled;
      log.toggleAttribute("data-follow-latest", enabled);
    }

    function pinLatest() {
      if (overlay.hidden || (!followsLatest && typingDock.hidden)) return;
      const selected = renderedQuick?.window?.target;
      if (selected && typingDock.hidden) {
        const room = model.phoneHistory.rooms.get(renderedQuick.id);
        const last = room.records[bounds(room, "records") - 1];
        const row = privateRows.get(selected);
        if (row?.isConnected && last?.event.at <= renderedQuick.window.start) {
          const frame = log.getBoundingClientRect();
          const rowBox = row.getBoundingClientRect();
          if (rowBox.top < frame.top) log.scrollTop += rowBox.top - frame.top;
          else if (rowBox.bottom > frame.bottom) log.scrollTop += Math.min(rowBox.bottom - frame.bottom, rowBox.top - frame.top);
          return;
        }
      }
      const bottom = log.scrollHeight - log.clientHeight;
      if (log.scrollTop < bottom - 1) log.scrollTop = bottom;
    }

    function moveTypingParts(mount) {
      if (mount === typingDockMounted) return;
      typingDockMounted = mount;
      for (const { node, anchor } of typingParts) {
        if (mount) typingDock.append(node);
        else anchor.after(node);
      }
    }

    function drawQuick(panel, follow) {
      const room = model.phoneHistory.rooms.get(panel.id);
      const count = bounds(room, "records");
      const changedRoom = renderedId !== panel.id;
      const newReply = panel === reply && room.records.slice(renderedCount, count).some(record => record.event.recipient);
      if (follow || changedRoom || newReply) followLatest(true);
      if (changedRoom || renderedCount > count) {
        renderedCount = 0;
        rows.replaceChildren();
      }
      if (!renderedCount && count) rows.replaceChildren();
      const fragment = document.createDocumentFragment();
      for (let i = renderedCount; i < count; i++) {
        const event = room.records[i].event;
        const row = drawRow(event, model.assets);
        if (event.type === "privateMessage" && !event.recipient) {
          row.classList.add("phone-private-message");
          privateRows.set(event, row);
        }
        if (event.privateAttachment?.type === "image") {
          const target = row.querySelector("[data-chat-attachment]");
          if (target) attachmentButtons.set(event, target);
        }
        fragment.append(row);
      }
      rows.append(fragment);
      if (!count && !rows.hasChildNodes()) rows.append(element("p", "phone-quick-chat-empty", "还没有消息"));
      renderedId = panel.id;
      renderedCount = count;
      overlay.dataset.expanded = String(panel.expanded);
      title.textContent = room.sender || model.group;
      caption.textContent = room.sender ? "私信" : "群聊";
      expand.textContent = panel.expanded ? "↙" : "↗";
      expand.setAttribute("aria-label", panel.expanded ? "缩小会话" : "展开会话");
      expand.setAttribute("aria-pressed", String(panel.expanded));
      pinLatest();
    }

    function drawQuickEntries(panel) {
      const room = panel && panel.id !== GROUP ? model.phoneHistory.rooms.get(panel.id) : undefined;
      if (!room && !enteringRows.size) return;
      const current = new Set();
      if (room) {
        for (let i = bounds(room, "incoming") - 1; i >= 0; i--) {
          const { event } = room.incoming[i];
          const elapsed = time - event.at;
          if (elapsed >= PRIVATE_ENTRY_DURATION) break;
          const row = privateRows.get(event);
          if (!row?.isConnected) continue;
          drawPrivateEntry(row, elapsed);
          current.add(row);
        }
      }
      for (const row of enteringRows) {
        if (!current.has(row)) row.style.removeProperty("--private-entry");
      }
      enteringRows = current;
    }

    function drawInbox() {
      const conversations = [];
      for (const [id, room] of model.phoneHistory.rooms) {
        const recent = room.records[bounds(room, "records") - 1];
        if (id !== GROUP && !recent) continue;
        const unread = Math.max(0, bounds(room, "incoming") - (read.get(id) ?? 0));
        const attachmentLabel = recent?.event.privateAttachment?.label;
        const attachmentOnly = attachmentLabel && attachmentLabel === recent.preview;
        conversations.push({
          id, title: room.sender || model.group,
          preview: recent ? (attachmentOnly || room.sender && !recent.event.recipient ? recent.preview : `${recent.sender}：${recent.preview}`) : "",
          time: recent?.time || "", unread, at: recent?.event.at ?? -1,
          avatars: (room.sender ? [room.sender] : model.characters.slice(0, 4)).map(avatar),
        });
      }
      conversations.sort((a, b) => b.at - a.at);
      inbox.update({ theme: screen.dataset.phoneTheme, conversations, activeId: quick?.id ?? GROUP });
    }

    function drawCenter(count) {
      const notifications = model.phoneHistory.notifications.slice(0, count).reverse().map(record => ({
        id: record.notificationId, title: record.sender, context: record.id === GROUP ? model.group : "私信",
        preview: record.preview, time: record.time, avatar: avatar(record.sender),
      }));
      center.update({ time: clock(), date: storyDate, wallpaper: wallpaper(), notifications });
    }

    function refresh() {
      if (!model) return;
      draw(true);
    }

    function attachmentButton(event) {
      const target = attachmentButtons.get(event);
      return target?.isConnected && !overlay.hidden ? target : undefined;
    }

    function setMediaAttachment(event) {
      if (!viewer) return;
      const contact = event?.privateAttachment?.type === "image" ? event.recipient ?? event.speaker : undefined;
      const room = contact && `private:${contact}`;
      if (room === viewer.dataset.privateMediaRoom) return;
      if (room) viewer.dataset.privateMediaRoom = room;
      else delete viewer.dataset.privateMediaRoom;
    }

    function draw(force = false, follow = false) {
      const { notifications, privateNotifications, notificationIds } = model.phoneHistory;
      const action = centerOverride === undefined ? navigation : undefined;
      const sliding = Boolean(action && time < action.settledAt);
      const showCenter = centerOverride ?? Boolean(sliding || action?.action === "open");
      let shift = 0;
      if (sliding) {
        const progress = Math.max(0, (time - action.slideAt) / (action.settledAt - action.slideAt));
        shift = -100 * (action.action === "open" ? (1 - progress) ** 3 : progress ** 2);
      }
      center.slide(shift);
      const count = arrived(notifications, time);
      const currentClock = clock();
      const latest = privateNotifications[arrived(privateNotifications, time) - 1];
      const viewerVisible = viewer && !viewer.hidden;
      const groupVisible = view === GROUP && !showCenter;
      const privateViewerRoom = viewerVisible ? viewer.dataset.privateMediaRoom : undefined;
      const automatic = (view === GROUP || reply?.window.notification) && (!showCenter || sliding) &&
        !reply?.dismissed && (!viewerVisible || privateViewerRoom === reply?.id)
        ? reply : undefined;
      const canShow = latest && time < latest.event.at + BANNER_DURATION && time < model.duration &&
        (!automatic || latest.id !== automatic.id && latest.event.at >= automatic.window.start);
      const bannerRecord = groupVisible && !viewerVisible && !quick && canShow && latest !== dismissed ? latest : undefined;
      const panel = quick ?? (bannerRecord ? undefined : automatic);
      const panelOpen = showCenter || Boolean(panel);
      const showTyping = Boolean(typingParts.length && typingRoom && panel?.id === typingRoom && !viewerVisible && !showCenter);
      const typingOpened = showTyping && typingDock.hidden;
      const openedPanel = Boolean(panel && overlay.hidden);
      if (force && bannerRecord) showing = undefined;
      drawBanner(bannerRecord);

      if (!(force || follow || currentClock !== previousClock || panel !== renderedQuick || showTyping !== !typingDock.hidden ||
          showCenter === center.element.hidden)) {
        if (showTyping) pinLatest();
        drawQuickEntries(panel);
        return;
      }
      previousClock = currentClock;
      renderedQuick = panel;
      center.element.hidden = !showCenter;
      inbox.element.hidden = view === GROUP;
      overlay.hidden = !panel;
      moveTypingParts(Boolean(typingRoom));
      typingDock.hidden = !showTyping;
      status.setAttribute("aria-expanded", String(showCenter));
      if (!viewerVisible || viewer.dataset.mediaViewerMode !== "manual") {
        base.forEach(node => {
          if (node.parentElement === screen) node.inert = view !== GROUP || panelOpen;
        });
        inbox.element.inert = panelOpen;
        overlay.inert = showCenter || Boolean(privateViewerRoom);
        status.inert = showCenter;
      }
      if (panel) {
        if (panel === automatic) {
          markRead(panel.id);
          if (latest?.id === panel.id) dismissed = latest;
        }
        drawQuick(panel, follow || openedPanel || typingOpened);
      }
      drawQuickEntries(panel);
      if (showCenter) drawCenter(count);
      center.press(sliding && action.target ? notificationIds.get(action.target) : undefined);
      if (view === "inbox") drawInbox();
    }

    back.addEventListener("click", showInbox);
    banner.addEventListener("click", () => {
      const record = showing;
      if (!record) return;
      dismissed = record;
      openQuick(record.id, false, banner, record);
    });
    status.addEventListener("click", openCenter);
    swipe(status, 1, openCenter);
    swipe(center.element, -1, closeCenter);
    shade.addEventListener("click", closeQuick);
    close.addEventListener("click", closeQuick);
    expand.addEventListener("click", () => {
      if (!renderedQuick) return;
      renderedQuick.expanded = !renderedQuick.expanded;
      refresh();
    });
    overlay.addEventListener("keydown", event => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      closeQuick();
    });
    log.addEventListener("scroll", () => {
      if (!overlay.hidden && typingDock.hidden) followLatest(log.scrollHeight - log.scrollTop - log.clientHeight < 12);
    }, { passive: true });
    const layoutObserver = new ResizeObserver(pinLatest);
    layoutObserver.observe(log);
    layoutObserver.observe(rows);
    if (viewer) new MutationObserver(refresh).observe(viewer, {
      attributes: true, attributeFilter: ["hidden", "data-private-media-room"],
    });

    return {
      update(timeline, position, visibleEvents, seek = false, typingContact) {
        const nextModel = timeline !== model;
        const rewound = position + 0.001 < time;
        const revisited = rewound || (seek && position !== time);
        const eventsChanged = eventCount !== visibleEvents;
        const nextTypingRoom = typingContact ? `private:${typingContact}` : undefined;
        const typingChanged = typingRoom !== nextTypingRoom;
        eventCount = visibleEvents;
        time = position;
        typingRoom = nextTypingRoom;
        const nextNavigation = timeline.notificationActions?.findLast(event => event.at <= time);
        const navigationChanged = nextNavigation !== navigation;
        if (nextModel) {
          model = timeline;
          view = GROUP;
          quick = undefined;
          reply = undefined;
          renderedId = undefined;
          dismissed = undefined;
          read.clear();
        }
        if (nextModel || navigationChanged || (revisited && nextNavigation)) {
          navigation = nextNavigation;
          centerOverride = undefined;
          if (navigation?.action === "open") center.resetScroll();
          if (navigation?.target) quick = undefined;
        }
        if (rewound) dismissed = undefined;
        if (position === 0 && rewound) read.clear();
        const activeWindow = replyWindowAt(model.replyWindows, time);
        if (activeWindow !== reply?.window || revisited) {
          const id = activeWindow && `private:${activeWindow.contact}`;
          reply = id && model.phoneHistory.rooms.has(id)
            ? { id, window: activeWindow, expanded: Boolean(activeWindow.expanded) } : undefined;
        }
        const discardQuick = quick && (quick.record?.event.at > time ||
          quick.id !== GROUP && !bounds(model.phoneHistory.rooms.get(quick.id), "records"));
        if (discardQuick) quick = undefined;
        if (quick) markRead(quick.id);
        draw(nextModel || navigationChanged || eventsChanged || typingChanged || Boolean(discardQuick), rewound || seek);
      },
      attachmentButton,
      setMediaAttachment,
      refresh,
    };
  }

  window.MujianPhoneSurfaces = { create, history };
})();
