/* WeChat Online CommonBlock, adapted for the workbench's scripted sender and avatar picker. */
import { type CSSProperties, type PropsWithChildren, type ReactNode } from "react";
import { twJoin, twMerge } from "tailwind-merge";
import { useScriptedSender } from "../adapter/ScriptedConversation.jsx";

type Props = PropsWithChildren<{
	upperText?: string;
	senderId: string;
	innerBlockClassName?: string;
	blockClassName?: string;
	blockStyle?: CSSProperties;
	extraElement?: ReactNode;
	hideAvatar?: boolean;
	hideSenderName?: boolean;
}>;

const CommonBlock = ({ upperText, senderId, children, innerBlockClassName, blockClassName, blockStyle,
	extraElement, hideAvatar, hideSenderName }: Props) => {
	const { own, kind, displayName, speaker } = useScriptedSender();
	const avatarLabel = `更换 ${displayName} 的头像`;
	const isText = kind === "text";
	return (
		<>
			{upperText && <div className="m-auto text-black/50 text-xs">{upperText}</div>}
			<div className="conversation-block flex flex-col group-[.mine]:items-end group-[.friend]:items-start">
				<div
					className={twMerge(
						"chat-row relative flex max-w-[85%] items-start group-[.mine]:ml-auto group-[.mine]:flex-row-reverse",
						own && "is-own", blockClassName,
					)}
					style={blockStyle}
					data-chat-renderer="wechat-online"
					data-wechat-online-row="common-block"
				>
					<button type="button" className={twJoin("chat-avatar cursor-pointer rounded", hideAvatar && "invisible")}
						data-character={senderId} title={avatarLabel} aria-label={avatarLabel}>{Array.from(displayName)[0]}</button>
					<div className="chat-message min-w-0">
						{!own && !hideSenderName && <div className="chat-sender mb-1 text-gray-400 text-xs">{speaker}</div>}
						<div className={twMerge(
							"conversation-content relative max-w-full break-words rounded", innerBlockClassName,
							isText && "chat-bubble",
						)} data-wechat-online-component={isText ? "text" : undefined}>
							{children}
						</div>
					</div>
					{extraElement}
				</div>
			</div>
		</>
	);
};

export default CommonBlock;
