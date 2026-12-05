/*
 * Adapted from WeChat Online's ConversationFooter/EmojiPanel/FloatingButtons.tsx.
 * GNU GPL v3. See ../LICENSE and EMOJI-SOURCE.txt.
 */
const backspaceMask = 'url("./vendor/wechat-online/icons/backspace.svg") center / contain no-repeat';

const FloatingButtons = ({ disabled }: { disabled: boolean }) => (
  <div className="phone-emoji-actions">
    <button type="button" id="phone-emoji-delete" aria-label="删除最后一个表情" disabled={disabled}>
      <span aria-hidden="true" style={{
        display: "block",
        inlineSize: "1.6em",
        blockSize: "1.6em",
        marginInline: "auto",
        background: "currentColor",
        mask: backspaceMask,
      }} />
    </button>
    <button type="button" id="phone-emoji-send" disabled={disabled}>发送</button>
  </div>
);

export default FloatingButtons;
