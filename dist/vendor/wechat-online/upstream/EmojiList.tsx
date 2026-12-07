/*
 * Adapted from WeChat Online's ConversationFooter/EmojiPanel/EmojiList.tsx.
 * GNU GPL v3. See ../LICENSE and EMOJI-SOURCE.txt.
 */
export type Emoji = {
  id: string;
  name: string;
  src?: string;
  loading?: "lazy";
};

export function EmojiTiles({ items }: { items: Emoji[] }) {
  const columns = 8;
  const rows = Array.from({ length: Math.ceil(items.length / columns) }, (_, index) => {
    const start = index * columns;
    return items.slice(start, start + columns);
  });
  return rows.map((row) => (
    <div key={row[0].id} style={{ display: "contents" }}>
      {row.map(({ id, name, src, loading }) => (
        <button key={id} type="button" data-emoji-choice={id} title={name} aria-label={name}>
          {src ? <img className="phone-emoji-image" src={src} alt={name} draggable={false} loading={loading} /> : id}
        </button>
      ))}
    </div>
  ));
}

const EmojiList = () => (
  <>
    <div className="phone-emoji-heading" id="phone-emoji-heading">所有表情</div>
    <div className="phone-emoji-scroll">
      <div className="phone-emoji-grid" id="phone-emoji-grid" />
      <div className="phone-emoji-grid phone-sticker-grid" id="phone-sticker-grid" hidden>
        <button type="button" id="phone-add-sticker" className="phone-sticker-add"
          aria-label="添加表情包" title="添加表情包">＋</button>
      </div>
      <div className="phone-emoji-grid phone-sticker-grid" id="phone-sticker-preview-grid" hidden>
        <span className="phone-sticker-add" aria-hidden="true">＋</span>
      </div>
    </div>
  </>
);

export default EmojiList;
