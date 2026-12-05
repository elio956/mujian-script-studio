/*
 * WeChat Online conversation preview, adapted 2026-12-05.
 * Based on CommonBlock.tsx, Text.tsx, and CenterText.tsx from
 * caterpi11ar/wechat-online at d20abce202c4fa03823b11cd47f963e87a5921f6.
 * Released under GNU GPL v3. See LICENSE and SOURCE.txt in this directory.
 */
(() => {
  "use strict";

  function textBlock(className, text) {
    const element = document.createElement("div");
    element.className = className;
    element.textContent = text;
    return element;
  }

  function renderRow({ own, sender, avatarNode, contentNode }) {
    const row = document.createElement("div");
    row.className = own ? "chat-row is-own" : "chat-row";
    row.dataset.chatRenderer = "wechat-online";

    const body = document.createElement("div");
    body.className = "chat-message";
    if (!own && sender) {
      body.append(textBlock("chat-sender", sender));
    }
    body.append(contentNode);
    row.append(avatarNode, body);
    return row;
  }

  function renderText(text) {
    return window.MujianWeChatOnlineComponents?.renderText(text) ?? textBlock("chat-bubble", text);
  }

  function renderCenter(text, kind) {
    const label = window.MujianWeChatOnlineComponents?.renderCenter(text, kind)
      ?? textBlock(kind === "timestamp" ? "chat-timestamp" : "chat-system", text);
    label.dataset.chatRenderer = "wechat-online";
    return label;
  }

  window.MujianWeChatOnline = { renderRow, renderText, renderCenter };
})();
