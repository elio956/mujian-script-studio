/* WeChat Online integration. GNU GPL v3. See ../LICENSE and ../SOURCE.txt. */
import { renderToStaticMarkup } from "react-dom/server.browser";
import GroupConversation from "../upstream/GroupConversation";
import CommonBlock from "../upstream/CommonBlock";
import Text from "../upstream/Text";
import CenterText from "../upstream/CenterText";
import Image from "../upstream/Image";
import Voice from "../upstream/Voice";
import { ScriptedMessage } from "./ScriptedConversation";
import { renderEmojiTiles } from "./ScriptedEmojiPanel";

function render(element) {
  const template = document.createElement("template");
  // React escapes the screenplay and asset labels before its markup is parsed.
  template.innerHTML = renderToStaticMarkup(element);
  return template.content;
}

function renderMessage(info) {
  const { kind, own, displayName: senderId, name } = info;
  const role = own ? "mine" : "friend";
  let content;
  switch (kind) {
    case "text":
      content = <Text conversationItemId="preview" senderId={senderId} textContent={info.textContent} />;
      break;
    case "voice":
      content = <Voice senderId={senderId} role={role} duration={info.duration} name={name} />;
      break;
    case "image":
    case "video":
      content = <Image senderId={senderId} role={role} imageInfo={info.src} name={name}
        isVideo={kind === "video"} imageClassName={info.imageClass} />;
      break;
    case "sticker":
      content = <CommonBlock senderId={senderId}><span className="chat-sticker">{info.text}</span></CommonBlock>;
      break;
  }
  return render(<ScriptedMessage info={info}>{content}</ScriptedMessage>).firstElementChild;
}

function renderCenter(text, kind) {
  const className = kind === "timestamp" ? "chat-timestamp" : "chat-system";
  const node = render(<CenterText extraClassName={className} simpleContent={text} />).firstElementChild;
  node.dataset.chatRenderer = "wechat-online";
  node.dataset.wechatOnlineComponent = "center-text";
  return node;
}

const mount = document.getElementById("wechat-online-chat-mount");
mount.replaceWith(render(<GroupConversation />));
window.MujianWeChatOnline = { renderMessage, renderCenter, renderEmojiTiles };
