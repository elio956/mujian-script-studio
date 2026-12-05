/*
 * WeChat Online integration adapted 2026-12-05.
 * GNU GPL v3. See ../LICENSE and ../SOURCE.txt.
 */
import { renderToStaticMarkup } from "react-dom/server.browser";
import Text from "../upstream/Text";
import CenterText from "../upstream/CenterText";

function render(element, component) {
  const template = document.createElement("template");
  // React escapes message text before its resulting markup is parsed here.
  template.innerHTML = renderToStaticMarkup(element);
  const node = template.content.firstElementChild;
  node.dataset.wechatOnlineComponent = component;
  return node;
}

function renderText(text) {
  const textContent = [{ type: "paragraph", children: [{ text }] }];
  return render(
    <Text conversationItemId="preview" senderId="preview" textContent={textContent} />,
    "text",
  );
}

function renderCenter(text, kind) {
  const extraClassName = kind === "timestamp" ? "chat-timestamp" : "chat-system";
  return render(<CenterText extraClassName={extraClassName} simpleContent={text} />, "center-text");
}

window.MujianWeChatOnlineComponents = { renderText, renderCenter };
