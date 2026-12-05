/*
 * WeChat Online integration adapted 2026-12-05.
 * GNU GPL v3. See ../LICENSE and ../upstream/EMOJI-SOURCE.txt.
 */
import { renderToStaticMarkup } from "react-dom/server.browser";
import EmojiPanel from "../upstream/EmojiPanel";
import { EmojiTiles } from "../upstream/EmojiList";

export { EmojiPanel as ScriptedEmojiPanel };

function render(element) {
  const template = document.createElement("template");
  template.innerHTML = renderToStaticMarkup(element);
  return template.content;
}

export function renderEmojiPanel() {
  return render(<EmojiPanel />).firstElementChild;
}

export function renderEmojiTiles(items) {
  return render(<EmojiTiles items={items} />);
}
