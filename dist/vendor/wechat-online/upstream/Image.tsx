/* WeChat Online Image, adapted for browser image URLs and live video playback. */
import { memo } from "react";
import { twJoin } from "tailwind-merge";
import CommonBlock from "./CommonBlock";
import { PlayGlyph } from "../adapter/message-icons.jsx";

type Props = {
	imageInfo: string;
	upperText?: string;
	senderId: string;
	role: "mine" | "friend";
	isVideo?: boolean;
	name: string;
	imageClassName: string;
};

const Image = ({ imageInfo, upperText, senderId, role, isVideo, name, imageClassName }: Props) => (
	<CommonBlock upperText={upperText} senderId={senderId}
		innerBlockClassName={twJoin("p-0 flex", role === "mine" ? "justify-end" : "justify-start")}>
		<div className={twJoin("conversation-media", isVideo && "relative")} data-wechat-online-component={isVideo ? "video" : "image"}>
			{isVideo ? (
				<>
					<video playsInline muted preload="metadata" className={imageClassName} src={imageInfo} aria-label={name} />
					<PlayGlyph />
				</>
			) : (
				<img src={imageInfo} className={twJoin("rounded object-contain object-center", imageClassName)}
					alt={name} decoding="async" draggable={false} />
			)}
		</div>
	</CommonBlock>
);

export default memo(Image);
