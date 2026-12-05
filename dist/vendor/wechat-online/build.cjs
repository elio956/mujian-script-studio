/*
 * WeChat Online integration adapted 2026-12-05.
 * GNU GPL v3. See LICENSE and SOURCE.txt.
 */
const path = require("node:path");
const { createRequire } = require("node:module");

const upstreamPackage = process.argv[2];
if (!upstreamPackage) {
  throw new Error("Usage: node build.cjs /path/to/wechat-online/packages/web");
}

const dependencies = path.resolve(upstreamPackage);
const upstreamRequire = createRequire(path.join(dependencies, "package.json"));
const viteRequire = createRequire(upstreamRequire.resolve("vite/package.json"));
const { build } = viteRequire("esbuild");
const replacements = {
  "GroupConversation.tsx": {
    "../conversation/ConversationFooter": "adapter/ScriptedChatFooter.jsx",
    "../conversation/ConversationList": "upstream/ConversationList.tsx",
    "../conversation/context": "adapter/ScriptedConversation.jsx",
    "./GroupConversationHeader": "adapter/GroupConversationHeader.jsx",
  },
  "Text.tsx": {
    "@/wechatComponents/SlateText": "adapter/PlainSlateText.jsx",
    "./TextReference": "adapter/EmptyReference.jsx",
  },
};

build({
  entryPoints: [path.join(__dirname, "adapter", "components-entry.jsx")],
  outfile: path.join(__dirname, "components.js"),
  nodePaths: [path.join(dependencies, "node_modules")],
  define: { "process.env.NODE_ENV": '"production"' },
  platform: "browser",
  format: "iife",
  loader: { ".svg": "text" },
  jsx: "automatic",
  bundle: true,
  minify: true,
  legalComments: "eof",
  banner: { js: "/*! WeChat Online preview, GPL v3. See LICENSE, SOURCE.txt and licenses/. */" },
  plugins: [{
    name: "scripted-message-adapter",
    setup(context) {
      context.onResolve({ filter: /Conversation|context|SlateText|TextReference/ }, args => {
        if (path.dirname(args.importer) !== path.join(__dirname, "upstream")) return;
        const filename = replacements[path.basename(args.importer)]?.[args.path];
        if (filename) return { path: path.join(__dirname, filename) };
      });
    },
  }],
}).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
