import { ConversationFooter } from "./chat-chrome";
import { ScriptedEmojiPanel } from "./ScriptedEmojiPanel";

export default function ScriptedChatFooter() {
  return (
    <ConversationFooter>
      <section id="phone-emoji-panel" className="phone-emoji-panel" aria-label="表情面板" hidden>
        <ScriptedEmojiPanel />
      </section>
    </ConversationFooter>
  );
}
