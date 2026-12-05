/* WeChat Online ConversationList, adapted for an ordered, time-driven list. */
import { type PropsWithChildren } from "react";

const ConversationList = ({ children }: PropsWithChildren) => (
	<div className="chat-messages flex flex-1 overflow-auto p-3"
		id="chat-messages" aria-label="剧内聊天记录" tabIndex={0} data-wechat-online-component="conversation-list">
		<div id="wechat-online-message-rows" className="conversation-items mb-auto">
			{children}
		</div>
	</div>
);

export default ConversationList;
