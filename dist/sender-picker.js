(() => {
  "use strict";

  const editor = document.getElementById("script-input");
  const roster = window.MujianSenderRoles;
  if (!editor || !roster) return;

  const lineBreaks = new Set(["insertLineBreak", "insertParagraph"]);
  const speakerPattern = /^([^:：]{1,48})[:：]/;
  let active;
  let lastSender = "";
  let composing = false;
  let skipBreak = false;
  let openingBreak = false;
  let positionFrame = 0;

  function make(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function speakerFrom(line) {
    const content = line.trim();
    if (/^[\[【]/.test(content)) return "";
    const match = content.match(speakerPattern);
    const name = match?.[1].trim();
    return roster.isSpeaker(name, match?.[0].at(-1)) ? roster.normalize(name) : "";
  }

  function senderOptions(script, cursor) {
    const roles = roster.list();
    const names = new Set(["我"]);
    const previous = script.slice(0, cursor).split("\n").reverse();
    const upcoming = script.slice(cursor).split("\n");
    for (const line of [...previous, ...upcoming]) {
      const speaker = speakerFrom(line);
      if (speaker && !roles.get(speaker)) names.add(speaker);
      if (names.size >= 8) break;
    }
    for (const [name, hidden] of roles) {
      if (!hidden) names.add(name);
    }
    return [...names];
  }

  function closePicker(restoreFocus = false) {
    if (!active) return;
    const { panel, cursor, script } = active;
    active = undefined;
    if (positionFrame) window.cancelAnimationFrame(positionFrame);
    positionFrame = 0;
    panel.remove();
    if (restoreFocus) {
      editor.focus({ preventScroll: true });
      if (editor.value === script) editor.setSelectionRange(cursor, cursor);
    }
  }

  function insertSender(name) {
    if (!active) return;
    const { cursor, script } = active;
    const prefix = name + "：";
    closePicker(true);
    if (editor.value !== script || (editor.maxLength > 0 && script.length + prefix.length > editor.maxLength)) return;

    const expected = script.slice(0, cursor) + prefix + script.slice(cursor);
    let notified = false;
    const markInput = () => { notified = true; };
    editor.addEventListener("input", markInput);
    try {
      if (typeof document.execCommand === "function") document.execCommand("insertText", false, prefix);
    } catch {
      // The selection API also works when native insertion is unavailable.
    } finally {
      editor.removeEventListener("input", markInput);
    }
    if (editor.value !== expected) {
      editor.value = script;
      editor.setRangeText(prefix, cursor, cursor, "end");
      notified = false;
    }
    if (!notified) editor.dispatchEvent(new InputEvent("input", {
      bubbles: true,
      inputType: "insertText",
      data: prefix,
    }));
    lastSender = name;
  }

  function positionPicker() {
    positionFrame = 0;
    if (!active) return;

    const { panel, cursor, script } = active;
    const editorBox = editor.getBoundingClientRect();
    const styles = getComputedStyle(editor);
    const mirror = make("div", "sender-caret-mirror");
    const marker = make("span", "", script.slice(cursor).split("\n", 1)[0] || "\u200b");
    mirror.style.width = editor.clientWidth + "px";
    for (const property of ["fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing",
      "tabSize", "textAlign", "textIndent", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft"]) {
      mirror.style[property] = styles[property];
    }
    mirror.append(document.createTextNode(script.slice(0, cursor)), marker);
    document.body.append(mirror);
    const mirrorBox = mirror.getBoundingClientRect();
    const markerBox = marker.getClientRects()[0] || marker.getBoundingClientRect();
    const lineHeight = Number.parseFloat(styles.lineHeight) || 26;
    const caretX = editorBox.left + markerBox.left - mirrorBox.left - editor.scrollLeft;
    const caretY = editorBox.top + markerBox.top - mirrorBox.top - editor.scrollTop;
    mirror.remove();

    const viewport = window.visualViewport;
    const leftEdge = viewport?.offsetLeft || 0;
    const topEdge = viewport?.offsetTop || 0;
    const width = viewport?.width || document.documentElement.clientWidth;
    const height = viewport?.height || window.innerHeight;
    const margin = 10;
    panel.style.maxHeight = Math.max(64, height - margin * 2) + "px";
    const withinEditor = Math.max(editorBox.left, Math.min(caretX, editorBox.right - panel.offsetWidth - margin));
    const viewportLimit = leftEdge + width - panel.offsetWidth - margin;
    const anchorY = Math.min(Math.max(caretY, editorBox.top), editorBox.bottom);
    const below = anchorY + lineHeight + 6;
    const bottom = topEdge + height - margin;
    const preferred = below + panel.offsetHeight <= bottom ? below : anchorY - panel.offsetHeight - 6;
    panel.style.left = Math.max(leftEdge + margin, Math.min(withinEditor, viewportLimit)) + "px";
    panel.style.top = Math.max(topEdge + margin, Math.min(preferred, bottom - panel.offsetHeight)) + "px";
  }

  function schedulePosition() {
    if (active && !positionFrame) positionFrame = window.requestAnimationFrame(positionPicker);
  }

  function openPicker() {
    const cursor = editor.selectionStart;
    const script = editor.value;
    const nextLine = script.slice(cursor).split("\n", 1)[0];
    if (editor.readOnly || editor.disabled || script[cursor - 1] !== "\n" ||
        speakerFrom(nextLine) || /^[\s]*[\[【]/.test(nextLine)) return;
    closePicker();

    const panel = make("div", "sender-picker");
    const heading = make("h3", "sender-picker-title", "选择发送人");
    heading.id = "sender-picker-title";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-labelledby", heading.id);
    const choices = make("div", "sender-picker-choices");
    const options = senderOptions(script, cursor).map(name => {
      const item = make("span", "sender-picker-item");
      const button = make("button", "sender-picker-choice", name);
      button.type = "button";
      button.title = name;
      button.addEventListener("click", () => insertSender(name));
      item.append(button);
      if (name !== "我") {
        const remove = make("button", "sender-picker-remove", "×");
        remove.type = "button";
        remove.title = "删除角色「" + name + "」";
        remove.setAttribute("aria-label", remove.title);
        remove.addEventListener("click", () => {
          roster.setHidden(name, true);
          if (lastSender === name) lastSender = "";
          const index = options.indexOf(button);
          options.splice(index, 1);
          item.remove();
          options[Math.min(index, options.length - 1)].focus({ preventScroll: true });
          schedulePosition();
        });
        item.append(remove);
      }
      choices.append(item);
      return button;
    });

    const form = make("form", "sender-picker-form");
    const nameField = make("input", "sender-picker-name");
    nameField.type = "text";
    nameField.maxLength = 48;
    nameField.placeholder = "新角色名";
    nameField.setAttribute("aria-label", "新角色名");
    nameField.autocomplete = "off";
    const submit = make("button", "sender-picker-submit", "使用");
    submit.type = "submit";
    submit.disabled = true;
    const updateSubmit = () => { submit.disabled = !roster.normalize(nameField.value); };
    nameField.addEventListener("input", updateSubmit);
    nameField.addEventListener("change", updateSubmit);
    nameField.addEventListener("beforeinput", event => {
      if (event.inputType !== "deleteContentBackward" || event.isComposing || nameField.value) return;
      event.preventDefault();
      closePicker(true);
    });
    form.addEventListener("submit", event => {
      event.preventDefault();
      const name = roster.normalize(nameField.value);
      if (name) {
        roster.setHidden(name, false);
        insertSender(name);
      }
    });
    form.append(nameField, submit);
    panel.append(heading, choices, form);

    panel.addEventListener("keydown", event => {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape" || event.key === "Backspace" && (event.target !== nameField || !nameField.value)) {
        event.preventDefault();
        event.stopPropagation();
        closePicker(true);
        return;
      }
      const index = options.indexOf(event.target);
      if (index < 0) return;
      const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
      if (!step) return;
      event.preventDefault();
      options[(index + step + options.length) % options.length].focus();
    });
    panel.addEventListener("focusout", event => {
      if (event.relatedTarget && !panel.contains(event.relatedTarget)) closePicker();
    });

    active = { panel, cursor, script };
    document.body.append(panel);
    positionPicker();
    (options.find(button => button.textContent === lastSender) || options[0]).focus({ preventScroll: true });
  }

  editor.addEventListener("compositionstart", () => { composing = true; });
  editor.addEventListener("compositionend", () => { composing = false; });
  editor.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      skipBreak = event.shiftKey || event.altKey || event.ctrlKey || event.metaKey ||
        event.isComposing || composing || event.keyCode === 229;
    }
  });
  editor.addEventListener("beforeinput", event => {
    openingBreak = lineBreaks.has(event.inputType) && !skipBreak && !composing && !event.isComposing;
  });
  editor.addEventListener("input", event => {
    const shouldOpen = openingBreak || (!skipBreak && !composing && !event.isComposing && lineBreaks.has(event.inputType));
    openingBreak = false;
    skipBreak = false;
    if (shouldOpen) openPicker();
    else if (active) closePicker();
  });
  document.addEventListener("pointerdown", event => {
    if (active && !active.panel.contains(event.target)) closePicker();
  });
  window.addEventListener("resize", schedulePosition);
  window.addEventListener("scroll", schedulePosition, true);
  window.visualViewport?.addEventListener("resize", schedulePosition);
})();

