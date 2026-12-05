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
	clickable?: boolean;
};

const Image = ({ imageInfo, upperText, senderId, role, isVideo, name, imageClassName, clickable }: Props) => {
	const Media = clickable ? "button" : "div";
	const kind = isVideo ? "video" : "image";
	return (
	<CommonBlock upperText={upperText} senderId={senderId}
		innerBlockClassName={twJoin("p-0 flex", role === "mine" ? "justify-end" : "justify-start")}>
		<Media type={clickable ? "button" : undefined} className="conversation-media" data-wechat-online-component={kind}
			data-chat-attachment={clickable ? kind : undefined} aria-label={clickable ? `查看${isVideo ? "视频" : "图片"} ${name}` : undefined}>
			{isVideo ? (
				<>
					<video playsInline muted preload="metadata" className={imageClassName} src={imageInfo} aria-label={name} />
					<PlayGlyph />
				</>
			) : (
				<img src={imageInfo} className={twJoin("rounded object-contain object-center", imageClassName)}
					alt={name} decoding="async" draggable={false} />
			)}
		</Media>
	</CommonBlock>
	);
};

export default memo(Image);
