/* WeChat Online Voice, adapted for script-supplied duration and the workbench's audio track. */
import { memo, type CSSProperties } from "react";
import { twJoin } from "tailwind-merge";
import CommonBlock from "./CommonBlock";
import { VoiceGlyph } from "../adapter/message-icons.jsx";

type Props = {
	duration: number;
	senderId: string;
	upperText?: string;
	role: "mine" | "friend";
	name: string;
};

const Voice = ({ senderId, upperText, duration, role, name }: Props) => (
	<CommonBlock senderId={senderId} upperText={upperText}
		blockClassName="conversation-voice-message"
		blockStyle={{ "--voice-length": `${duration <= 10 ? 30 + duration * 2.2 : 52}%` } as CSSProperties}
		innerBlockClassName="w-full group-[.friend]:bg-white group-[.mine]:bg-[#8CE97F] group-[.friend]:before:bg-white group-[.mine]:before:bg-[#8CE97F]">
		<div className={twJoin("chat-voice flex", role === "mine" ? "flex-row-reverse" : "flex-row")}
			data-wechat-online-component="voice" title={name} aria-label={`${name}，${duration} 秒`}>
			<VoiceGlyph />
			<span className="self-center text-sm">{duration}″</span>
		</div>
	</CommonBlock>
);

export default memo(Voice);
