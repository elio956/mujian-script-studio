import voiceIcon from "../icons/voice-message.svg";
import playIcon from "../icons/play-filled.svg";

// These SVG strings are pinned upstream assets bundled at build time.
export function VoiceGlyph() {
  return <span aria-hidden="true" className="conversation-voice-icon" dangerouslySetInnerHTML={{
    __html: voiceIcon.replace('fill="black"', 'fill="currentColor"'),
  }} />;
}

export function PlayGlyph() {
  return <span aria-hidden="true" className="upstream-video-play" dangerouslySetInnerHTML={{
    __html: playIcon.replace('fill="none"', 'fill="currentColor"'),
  }} />;
}
