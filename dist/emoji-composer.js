(() => {
  "use strict";

  const segmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter("zh", { granularity: "grapheme" }) : null;
  const emojiGlyph = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u;
  const inlineToken = /\[(?:表情)[:：]([^\]\n]{1,80})\]/g;
  const expressionCommand = /(?:\[\s*表情\s*\]|【\s*表情\s*】)\s*[:：]?\s*/u;
  const toggle = document.getElementById("phone-emoji-toggle");
  const panel = document.getElementById("phone-emoji-panel");
  const scroll = panel.querySelector(".phone-emoji-scroll");
  const grid = document.getElementById("phone-emoji-grid");
  const remove = document.getElementById("phone-emoji-delete");
  const send = document.getElementById("phone-emoji-send");
  const screen = panel.closest(".phone-screen");
  const tiles = new Map();
  let catalog = [];
  let selected;
  let lastPhase;
  let lastTarget;
  let lastProgress;
  let lastCanSend;

  function assetList(stock, uploads) {
    return [
      ...(window.wechatOnlineEmoji ?? []),
      ...stock.map(([id, name]) => ({ id, name })),
      ...uploads.filter(item => item.kind === "expression").map(({ id, name, src, data }) => ({ id, name, src: src || data })),
    ];
  }

  function forGlyph(glyph, lookup) {
    return lookup.get(glyph) ?? { id: glyph, name: glyph };
  }

  function expression(value, lookup) {
    if (lookup.has(value)) return lookup.get(value);
    if (!emojiGlyph.test(value)) return undefined;
    const parts = split(value, lookup);
    return parts.length === 1 ? parts[0].emoji : undefined;
  }

  function symbol(item) {
    return item.src ? `[表情:${item.id}]` : item.id;
  }

  function expressionSequence(text, lookup) {
    const [prefix, ...values] = text.split(expressionCommand);
    if (prefix.trim() || values.length < 2) return undefined;
    const items = values.map(value => expression(value.trim(), lookup));
    // Keep each occurrence, even when the same asset is selected repeatedly.
    return items.every(Boolean) ? items.map(symbol).join("") : undefined;
  }

  function split(text, lookup) {
    const parts = [];
    function addText(source) {
      const characters = segmenter ? Array.from(segmenter.segment(source), part => part.segment) : Array.from(source);
      for (const character of characters) {
        const last = parts.at(-1);
        if (emojiGlyph.test(character)) parts.push({ text: character, emoji: forGlyph(character, lookup) });
        else if (last && !last.emoji) last.text += character;
        else parts.push({ text: character });
      }
    }
    let offset = 0;
    for (const match of text.matchAll(inlineToken)) {
      const item = lookup.get(match[1].trim());
      if (!item) continue;
      addText(text.slice(offset, match.index));
      parts.push({ text: match[0], emoji: item });
      offset = match.index + match[0].length;
    }
    addText(text.slice(offset));
    return parts;
  }

  function visual(item, imageClass) {
    if (!item.src) return document.createTextNode(item.id);
    const image = document.createElement("img");
    image.className = imageClass;
    image.src = item.src;
    image.alt = item.name;
    image.draggable = false;
    return image;
  }

  function content(parts) {
    return parts.map(part => part.emoji ? visual(part.emoji, "chat-inline-emoji") : document.createTextNode(part.text));
  }

  function catalogTiles(list, more) {
    const next = [...list, ...more];
    if (next.length === catalog.length && next.every((item, index) => {
      const current = catalog[index];
      return item.id === current.id && item.name === current.name && item.src === current.src;
    })) return;
    catalog = next;
    selected = undefined;
    lastPhase = undefined;
    lastTarget = undefined;
    tiles.clear();
    const fragment = window.MujianWeChatOnline.renderEmojiTiles(catalog);
    const buttons = fragment.querySelectorAll("[data-emoji-choice]");
    catalog.forEach((item, index) => tiles.set(item.id, { tile: buttons[index], item }));
    grid.replaceChildren(fragment);
  }

  function draw({ emojiPhase = "", emojiProgress = 0, emoji, canSend = false } = {}) {
    if (emojiPhase !== lastPhase || emojiProgress !== lastProgress) {
      if (emojiPhase) screen.dataset.emojiPhase = emojiPhase;
      else delete screen.dataset.emojiPhase;
      screen.style.setProperty("--emoji-panel-progress", emojiProgress.toFixed(3));
      const open = emojiPhase && emojiPhase !== "toggling";
      panel.hidden = !open;
      panel.inert = emojiPhase !== "manual";
      toggle.setAttribute("aria-expanded", String(Boolean(open)));
      toggle.setAttribute("aria-label", open ? "关闭表情面板" : "打开表情面板");
      if (emojiPhase === "opening" || emojiPhase === "manual" && lastPhase !== "manual") scroll.scrollTop = 0;
    }
    if (emoji?.id !== lastTarget || emojiPhase !== lastPhase) {
      if (selected) delete selected.dataset.emojiSelected;
      const target = tiles.get(emoji?.id)?.tile;
      const browsing = ["browsing", "selecting", "ready", "sending", "settled"].includes(emojiPhase);
      if (target && browsing) {
        // Align to the selected row inside the sheet without moving the workbench viewport.
        const area = scroll.getBoundingClientRect();
        const bounds = target.getBoundingClientRect();
        scroll.scrollTop += bounds.top - area.top - (scroll.clientHeight - bounds.height) / 2;
      }
      selected = emojiPhase === "selecting" || emojiPhase === "manual" ? target : undefined;
      if (selected) selected.dataset.emojiSelected = "true";
    }
    if (canSend !== lastCanSend) {
      send.disabled = !canSend;
      remove.disabled = !canSend;
    }
    lastPhase = emojiPhase;
    lastTarget = emoji?.id;
    lastProgress = emojiProgress;
    lastCanSend = canSend;
  }

  function connect({ onToggle, onSelect, onDelete, onSend, onDismiss }) {
    toggle.addEventListener("click", onToggle);
    grid.addEventListener("click", event => {
      const button = event.target.closest("[data-emoji-choice]");
      if (button) onSelect(tiles.get(button.dataset.emojiChoice).item);
    });
    remove.addEventListener("click", onDelete);
    send.addEventListener("click", onSend);
    screen.addEventListener("keydown", event => {
      if (event.key === "Escape" && onDismiss()) toggle.focus({ preventScroll: true });
    });
  }

  window.MujianEmojiComposer = { assetList, expression, expressionSequence, symbol, split, visual, content, catalogTiles, draw, connect, toggle };
})();
