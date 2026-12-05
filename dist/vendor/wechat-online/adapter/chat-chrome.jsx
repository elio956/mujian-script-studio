/*
 * Adapted from WeChat Online's GroupConversationHeader, ConversationFooter,
 * ConversationFooter/Input and ConversationFooter/BottomPopup at d20abce.
 * GNU GPL v3. See ../LICENSE and ../SOURCE.txt.
 */
import backIcon from "../icons/back-filled.svg";
import moreIcon from "../icons/more-filled.svg";
import voiceIcon from "../icons/voice-outlined.svg";
import keyboardIcon from "../icons/keyboard-outlined.svg";
import stickerIcon from "../icons/sticker-outlined.svg";
import addIcon from "../icons/add2-outlined.svg";

function Icon({ svg, tag: Tag = "span", className, glyph }) {
  // Each SVG is a pinned upstream file imported as text at build time.
  const markup = svg.replace('fill="black"', 'fill="currentColor"');
  return (
    <Tag
      className={className}
      aria-hidden="true"
      data-wechat-online-glyph={glyph}
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  );
}

export function ConversationHeader({ groupName = "群聊", memberCount = 0, unreadCount = 0 }) {
  const memberLabel = `（${memberCount}人）`;
  return (
    <div className="phone-chat-head" data-wechat-online-component="group-conversation-header">
      <div className="phone-chat-head-start">
        <button type="button" className="chat-return" aria-label="返回消息列表" title="返回消息列表">
          <Icon svg={backIcon} className="chat-back" glyph="back" />
        </button>
        {unreadCount > 0 && <span className="phone-chat-unread">{unreadCount}</span>}
      </div>
      <div className="phone-room" data-member-label={memberLabel}>
        <button type="button" id="chat-group-name" title="修改群聊名称">{groupName}</button>
        <input
          type="text"
          id="chat-group-input"
          aria-label="修改群聊名称"
          autoComplete="off"
          enterKeyHint="done"
          hidden
        />
        <button type="button" id="chat-group-meta" title="修改群人数，留空恢复自动统计">{memberLabel}</button>
        <input
          type="text"
          id="chat-group-count-input"
          aria-label="群人数，留空恢复自动统计"
          inputMode="numeric"
          autoComplete="off"
          enterKeyHint="done"
          hidden
        />
      </div>
      <div className="phone-chat-head-end">
        <Icon svg={moreIcon} className="chat-more" glyph="more" />
      </div>
    </div>
  );
}

function Input() {
  // The screenplay player writes a deterministic transcript in this field.
  return (
    <div className="phone-field" data-wechat-online-component="conversation-input">
      <p className="phone-field-placeholder" aria-hidden="true" />
      <div className="phone-field-value"><p id="phone-typing-text" /></div>
    </div>
  );
}

function BottomPopup({ children }) {
  return <div data-phone-emoji-slot="" data-wechat-online-component="bottom-popup">{children}</div>;
}

export function ConversationFooter({ children }) {
  return (
    <footer className="phone-chat-footer" data-wechat-online-component="conversation-footer">
      <div className="phone-composer">
        <div className="phone-composer-row">
          <Icon svg={voiceIcon} className="phone-composer-control phone-composer-voice" glyph="voice" />
          <Input />
          <button
            type="button"
            className="phone-composer-control phone-composer-toggle"
            id="phone-emoji-toggle"
            aria-label="打开表情面板"
            aria-controls="phone-emoji-panel"
            aria-expanded="false"
          >
            <Icon svg={keyboardIcon} tag="i" glyph="keyboard" />
            <Icon svg={stickerIcon} tag="i" glyph="sticker" />
          </button>
          <Icon svg={addIcon} className="phone-composer-control phone-composer-more" glyph="add" />
        </div>
      </div>
      <BottomPopup>{children}</BottomPopup>
    </footer>
  );
}
