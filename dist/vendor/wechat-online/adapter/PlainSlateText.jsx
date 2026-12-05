/*
 * WeChat Online integration adapted 2026-12-05.
 * GNU GPL v3. See ../LICENSE and ../SOURCE.txt.
 */
export default function PlainSlateText({ content }) {
  return content.flatMap((paragraph, index) => [index ? "\n" : "", ...paragraph.children.map((leaf, leafIndex) => {
    if (!leaf.emoji) return leaf.text;
    const { id, src, name } = leaf.emoji;
    return src ? <img key={`${index}-${leafIndex}`} className="chat-inline-emoji" src={src} alt={name} draggable={false} /> : id;
  })]);
}
