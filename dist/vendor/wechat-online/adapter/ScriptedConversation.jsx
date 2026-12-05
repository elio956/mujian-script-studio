import { createContext, useContext } from "react";

const sender = createContext(null);

export function ConversationAPIProvider({ children }) {
  return children;
}

export function ScriptedMessage({ info, children }) {
  return (
    <sender.Provider value={info}>
      <div className={`conversation-item group flex flex-col ${info.own ? "mine" : "friend"}`}>
        {children}
      </div>
    </sender.Provider>
  );
}

export function useScriptedSender() {
  return useContext(sender);
}
