(() => {
  "use strict";

  const dataImage = /^data:image\/(?:png|jpeg|webp|gif|avif);base64,[a-z0-9+/=]+$/i;
  const localImage = /^\.?\/?media\/[a-z0-9_.-]+(?:\/[a-z0-9_.-]+)*$/i;

  function imageSource(value) {
    if (typeof value !== "string") return "";
    if (dataImage.test(value) || !value.includes("..") && localImage.test(value) ||
        value.startsWith(`blob:${location.origin}/`)) return value;
    return "";
  }

  function node(tag, className, text) {
    const element = document.createElement(tag);
    element.className = className;
    if (text != null) element.textContent = text;
    return element;
  }

  function button(className, name, action) {
    const element = node("button", className);
    element.type = "button";
    element.setAttribute("aria-label", name);
    element.addEventListener("click", action);
    return element;
  }

  function notificationCard(notification, onOpen) {
    const { id, title, context, preview, time, avatar } = notification;
    const card = button("phone-notification-card", [title, context, preview, time].filter(Boolean).join("，"),
      () => onOpen?.(id));
    card.dataset.notificationId = String(id);

    const icon = node("span", "phone-notification-avatar", Array.from(avatar?.label || title || "通")[0]);
    icon.setAttribute("aria-hidden", "true");
    if (avatar?.color) icon.style.backgroundColor = avatar.color;
    const source = imageSource(avatar?.src);
    if (source) {
      const photo = node("img", "phone-notification-avatar-photo");
      photo.alt = "";
      photo.draggable = false;
      photo.addEventListener("error", () => photo.remove(), { once: true });
      photo.src = source;
      icon.append(photo);
    }

    const content = node("span", "phone-notification-copy");
    const meta = node("span", "phone-notification-meta");
    meta.append(node("span", "phone-notification-title", title), node("time", "phone-notification-time", time));
    content.append(meta);
    if (context && context !== title) content.append(node("span", "phone-notification-context", context));
    if (preview) content.append(node("span", "phone-notification-preview", preview));
    card.append(icon, content);
    return card;
  }

  function sameNotification(current, previous) {
    return current.id === previous.id && current.title === previous.title &&
      current.context === previous.context && current.preview === previous.preview && current.time === previous.time &&
      current.avatar?.src === previous.avatar?.src && current.avatar?.label === previous.avatar?.label &&
      current.avatar?.color === previous.avatar?.color;
  }

  window.createPhoneNotificationCenter = ({ onClose, onOpen } = {}) => {
    const element = node("section", "phone-notification-center");
    element.hidden = true;
    element.tabIndex = -1;
    element.setAttribute("role", "dialog");
    element.setAttribute("aria-modal", "true");
    element.setAttribute("aria-label", "通知中心");

    const photo = node("img", "phone-notification-wallpaper");
    photo.alt = "";
    photo.draggable = false;
    photo.hidden = true;
    photo.addEventListener("error", () => { photo.hidden = true; });
    photo.addEventListener("load", () => { photo.hidden = !photo.hasAttribute("src"); });

    const clock = node("header", "phone-notification-clock");
    const dateLabel = node("p", "phone-notification-date");
    dateLabel.hidden = true;
    const timeLabel = node("time", "phone-notification-hour");
    clock.append(dateLabel, timeLabel);

    const feed = node("div", "phone-notification-feed");
    const heading = node("div", "phone-notification-heading");
    const title = node("h2", "phone-notification-heading-text", "通知中心");
    const close = button("phone-notification-close", "关闭通知中心", () => onClose?.());
    close.title = "关闭";
    heading.append(title, close);
    const list = node("div", "phone-notification-list");
    list.setAttribute("role", "group");
    list.setAttribute("aria-label", "新消息");
    const empty = node("p", "phone-notification-empty", "暂无通知");
    list.append(empty);
    feed.append(heading, list);

    const home = button("phone-notification-home", "返回聊天", () => onClose?.());
    home.dataset.notificationCloseGrip = "";
    element.append(photo, clock, feed, home);

    element.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose?.();
      }
      if (event.key !== "Tab") return;
      const focused = document.activeElement;
      if (focused === element || focused === (event.shiftKey ? close : home)) {
        event.preventDefault();
        (event.shiftKey ? home : close).focus();
      }
    });

    let wallpaperInput;
    let lastRows = [];
    let pressedCard;

    function update({ time = "", date = "", wallpaper, notifications = [] } = {}) {
      if (timeLabel.textContent !== String(time)) timeLabel.textContent = time;
      if (dateLabel.textContent !== String(date)) {
        dateLabel.textContent = date;
        dateLabel.hidden = !date;
      }

      const tone = typeof wallpaper === "string" ? wallpaper : wallpaper?.selected;
      const wallpaperTone = tone === "cool" || tone === "warm" ? tone : "default";
      if (element.dataset.wallpaperTone !== wallpaperTone) element.dataset.wallpaperTone = wallpaperTone;
      const source = typeof wallpaper === "string" ? wallpaper
        : wallpaper?.selected === "custom" ? wallpaper.custom?.data : wallpaper?.src;
      if (source !== wallpaperInput) {
        wallpaperInput = source;
        const safeSource = imageSource(source);
        photo.hidden = !safeSource;
        if (safeSource) photo.src = safeSource;
        else photo.removeAttribute("src");
      }

      if (notifications === lastRows || notifications.length === lastRows.length &&
          notifications.every((item, index) => sameNotification(item, lastRows[index]))) return;
      lastRows = notifications;
      const focusId = list.contains(document.activeElement) ? document.activeElement.dataset.notificationId : undefined;
      const scrollTop = list.scrollTop;
      const cards = notifications.map((item) => notificationCard(item, onOpen));
      list.replaceChildren(...(cards.length ? cards : [empty]));
      list.scrollTop = scrollTop;
      if (focusId !== undefined) {
        const matching = cards.find((card) => card.dataset.notificationId === focusId);
        (matching || close).focus({ preventScroll: true });
      }
    }

    function slide(offset) {
      const value = offset ? `${offset.toFixed(2)}%` : "";
      if (element.style.getPropertyValue("--notification-slide") !== value) {
        element.style.setProperty("--notification-slide", value);
      }
    }

    function press(id) {
      const card = id === undefined ? null : list.querySelector(`[data-notification-id="${id}"]`);
      if (card === pressedCard) return;
      pressedCard?.removeAttribute("data-pressed");
      pressedCard = card;
      if (!card) return;
      const frame = list.getBoundingClientRect();
      const bounds = card.getBoundingClientRect();
      if (bounds.top < frame.top) list.scrollTop += bounds.top - frame.top;
      else if (bounds.bottom > frame.bottom) list.scrollTop += bounds.bottom - frame.bottom;
      card.dataset.pressed = "";
    }

    return { element, update, slide, press, resetScroll: () => { list.scrollTop = 0; } };
  };
})();
