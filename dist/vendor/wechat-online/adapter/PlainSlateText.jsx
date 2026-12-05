/*
 * WeChat Online integration adapted 2026-12-05.
 * GNU GPL v3. See ../LICENSE and ../SOURCE.txt.
 */
export default function PlainSlateText({ content }) {
  return content.map(paragraph => paragraph.children.map(leaf => leaf.text).join("")).join("\n");
}
