/*
 * Adapted from WeChat Online's ConversationFooter/EmojiPanel/index.tsx.
 * GNU GPL v3. See ../LICENSE and EMOJI-SOURCE.txt.
 */
import EmojiList from "./EmojiList";
import FloatingButtons from "./FloatingButtons";

const EmojiPanel = () => (
  <div className="phone-emoji-sheet" data-wechat-online-component="emoji-panel">
    <div className="phone-emoji-tabs" role="group" aria-label="表情类别">
      <span className="phone-emoji-tab" aria-hidden="true"><span className="phone-emoji-tab-icon phone-emoji-tab-search" /></span>
      <button type="button" className="phone-emoji-tab" data-emoji-tab="expressions" aria-pressed="true"
        aria-label="所有表情" aria-controls="phone-emoji-grid">
        <span className="phone-emoji-tab-icon phone-emoji-tab-sticker" aria-hidden="true" />
      </button>
      <button type="button" className="phone-emoji-tab" data-emoji-tab="stickers" aria-pressed="false"
        aria-label="表情包" aria-controls="phone-sticker-grid phone-sticker-preview-grid">
        <span className="phone-emoji-tab-icon phone-emoji-tab-like" aria-hidden="true" />
      </button>
      <span className="phone-emoji-tab" aria-hidden="true">
        <img className="phone-emoji-tab-icon" src="./vendor/wechat-online/icons/selfie-expression.png" alt="" />
      </span>
    </div>
    <div className="phone-emoji-grip" aria-hidden="true"><span /></div>
    <EmojiList />
    <FloatingButtons disabled />
  </div>
);

export default EmojiPanel;
