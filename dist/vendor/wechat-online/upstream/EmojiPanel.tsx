/*
 * Adapted from WeChat Online's ConversationFooter/EmojiPanel/index.tsx.
 * GNU GPL v3. See ../LICENSE and EMOJI-SOURCE.txt.
 */
import EmojiList from "./EmojiList";
import FloatingButtons from "./FloatingButtons";

const EmojiPanel = () => (
  <div className="phone-emoji-sheet" data-wechat-online-component="emoji-panel">
    <div className="phone-emoji-tabs" aria-hidden="true">
      <span className="phone-emoji-tab"><span className="phone-emoji-tab-icon phone-emoji-tab-search" /></span>
      <span className="phone-emoji-tab phone-emoji-tab-current">
        <span className="phone-emoji-tab-icon phone-emoji-tab-sticker" />
      </span>
      <span className="phone-emoji-tab"><span className="phone-emoji-tab-icon phone-emoji-tab-like" /></span>
      <span className="phone-emoji-tab">
        <img className="phone-emoji-tab-icon" src="./vendor/wechat-online/icons/selfie-expression.png" alt="" />
      </span>
    </div>
    <div className="phone-emoji-grip" aria-hidden="true"><span /></div>
    <EmojiList />
    <FloatingButtons disabled />
  </div>
);

export default EmojiPanel;
