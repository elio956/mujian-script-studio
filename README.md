# 幕间开发交接

幕间是给聊天短剧用的工作台。把剧本写成群聊、私信、附件和停顿，在手机预览里回放，沿时间轴安排节奏和声音，再从同一份时间轴导出视频。

[打开工作台](https://mujian-script-studio.boiledolive3.chatgpt.site) · [在线交接](https://mujian-script-studio.boiledolive3.chatgpt.site/handoff.html) · [设计说明](DESIGN.md) · [修改日志](CHANGELOG.md) · [协作约定](AGENTS.md)

## 素材来源与权利联系

- 聊天预览组件、图标和表情样式源自 WeChat Online。组件的许可证、源代码与构建说明见 [WeChat Online 来源记录](dist/vendor/wechat-online/SOURCE.txt)。
- 内置参考头像来自小红书原帖。图片的作者与使用条款以原帖为准。[原帖 1](https://www.xiaohongshu.com/explore/6961ce73000000000e00c0ce) · [原帖 2](https://www.xiaohongshu.com/explore/69a95015000000002303b49c) · [原帖 3](https://www.xiaohongshu.com/explore/69c52dd6000000001d01bbfd) · [原帖 4](https://www.xiaohongshu.com/explore/6a8addab00000000160095bd) · [原帖 5](https://www.xiaohongshu.com/explore/6a8f9812000000002303d242) · [原帖 6](https://www.xiaohongshu.com/explore/6aa29c4d00000000290175b1) · [原帖 7](https://www.xiaohongshu.com/explore/6aae1873000000000b000d47) · [原帖 8](https://www.xiaohongshu.com/explore/6ab4d4dc0000000018029dcb) · [原帖 9](https://www.xiaohongshu.com/explore/6ad56780000000001e035d04) · [原帖 10](https://www.xiaohongshu.com/explore/6ad6f07a000000001e0343e7) · [原帖 11](https://www.xiaohongshu.com/explore/6adc7983000000003300de4a) · [原帖 12](https://www.xiaohongshu.com/explore/6afd95dc0000000018029c44)
- iOS 原声参考取自 iOS System Sounds 归档。音频版权归 Apple Inc.，归档的 MIT 许可覆盖工具与索引。[归档版权说明](https://github.com/rob-paprocki/iOS-System-Sounds/blob/335171c0895f1147ca6aa222ce8caa65b60c2900/NOTICE.md#audio-files-apple-incs-copyright)
- 其他音效的原始来源和许可详见 [素材授权清单](dist/media/audio-library/CREDITS.md)。

如有素材权利问题，请附上涉及的文件和权属说明，联系维护者核查及移除。[联系维护者](https://github.com/elio956/mujian-script-studio/issues/new)

## 换设备接手

1. 在另一台设备登录同一个拥有幕间站点的 ChatGPT 账号和工作区。把在线交接链接发给新 Codex 会话。
2. 新会话使用 **Sites** 技能，打开项目 `appgprj_6b1333dcea908191ba5f5877740cf127`。调用 `get_site` 核对身份及访问范围，申请源码凭据，在空目录或现有 checkout 用技能提供的 `site-workflow.mjs` 取回 `main`。后续在助手返回的目录工作。
3. 先读 `AGENTS.md`、`DESIGN.md`、本页和 `CHANGELOG.md`。用 `git log -8 --oneline` 看近期提交。有上次的提交时，用 `git diff <上次提交>..HEAD` 看这次拉到的变化。通过 Sites 的 `list_site_versions` 和部署状态核对已经上线的提交。
4. 修改和验证后，把说明写到 `CHANGELOG.md` 顶部，随源码提交并推送到同一个项目。按 Sites 私有发布流程部署需要上线的变更。遇到另一会话先推送时，合并两边的修改再验证和发布。

云端 Git 记录已提交的源码及差异，`CHANGELOG.md` 说明每次改动的目的和结果。在线交接页显示随当前部署发布的日志。已提交、尚待发布的改动可通过源码仓库查看。两边的会话在下一次开始修改时按此流程取到最新内容。

[设计说明](DESIGN.md) 收录了原会话确认的体验、决定这些行为的原因，以及接手后的改动和验收边界。

## 从哪份代码改起

| 要改的内容 | 入口 |
| --- | --- |
| 工作台结构、剧本格式、手机底部输入组件 | `dist/index.html`，全局布局和主题在 `dist/studio.css`、`dist/workspace.css`、`dist/theme.css` |
| 剧本解析、事件调度、预览与导出共享时钟 | `dist/app.js` 的 `parse`、`scheduleScript`、`applyScript`、`draw`、`syncPlayback` |
| 发送人选择与角色名单 | `dist/sender-picker.js`、`dist/sender-picker.css`，名单由 `dist/app.js` 随草稿读写 |
| 1080p 画布、MP4 导出与声音混合 | `dist/video-export.js`、`dist/typing-audio.js` 的 `capture` |
| 群聊样式和小表情 | `dist/phone-chat.css`、`dist/vendor/wechat-online/`、`dist/emoji-composer.js` |
| 私信横幅、小窗、消息列表和通知中心 | `dist/phone-surfaces.js`、`dist/phone-inbox.js`、`dist/phone-notification-center.js` 及同名 CSS |
| 打字和发送音 | `dist/app.js` 的 `prepareTyping`、`typingState` 和 `scheduleScript`，以及 `dist/typing-keys.js`、`dist/typing-audio.js` |
| 时间轴绘制、重叠片段、拖动和双向定位 | `dist/timeline.js`、`dist/timeline-placements.js`，以及 `dist/app.js` 的时间轴事件处理 |
| 素材导入、分类、排序、重命名和头像 | `dist/app.js` 的素材处理，`dist/image-library.js`、`dist/avatar-picker.js`、`dist/media-catalog.js` |
| 图片、视频查看和局部放大 | `dist/media-viewer.js`、`dist/image-zoom-editor.js`、`dist/app.js` 的 `syncMediaViewer` |
| 全屏图片轨道和淡入淡出 | `dist/timeline.js`、`dist/timeline-placements.js`、`dist/fullscreen-pictures.js`、`dist/app.js` |
| 音量、心跳、音乐音浪、视频录制 | `dist/audio-mixer.js`、`dist/heartbeat-audio.js`、`dist/music-signal.js`、`dist/video-export.js`，录制从 `dist/app.js` 的 `exportVideo` 进入 |
| 本机和云端素材、离线启动 | `dist/media-storage.js`、`dist/local-media-folder.js`、`dist/offline-worker.js`、`worker/index.mjs` |
| 按小说分组的云端存档及本机回滚 | `dist/project-archives.js`、`dist/app.js` 的存档读写、`worker/index.mjs` 的 `/api/archives` |
| 站点构建、交接页发布 | `.openai/hosting.json`、`scripts/build-site.mjs`、`dist/handoff.html` |

## 剧本与存储

实际写法以编辑器顶部「剧本格式」和 `dist/app.js` 的解析为准。可用内置站台图复现同一联系人收图、查看和回复的顺序。

```text
[群名] 夜班调度群
[人数] 6
[时间] 18:08
小林：收到请回。
我：马上。
[私信] 小林：[图片] stock-platform-still
[私信回复] 小林：<action:click> 小林：[图片] stock-platform-still
[停顿] 1.5
[私信回复] 小林：我看到了。
```

- **草稿**自动保存在当前浏览器。跨设备可以使用「云端存档」，也可以用「导出剧本」和「导入剧本」迁移 JSON。
- **角色名单**在剧本编辑器按回车打开「选择发送人」，按退格可以关掉弹窗并留在新行。输入新角色名并点「使用」，包括 `123` 这样的数字名称，角色随草稿保存。点名字按钮右上角的小「×」可从名单移除角色，重新输入同名即可加回。剧本 JSON、云端存档和回滚都带上名单。
- **清屏**在剧本里单独写一行 `[清屏]`，也可点击编辑器的「清屏」按钮插入。播到这一行会清空当前群聊或单聊的画面。后面的消息从空白开始，回拖时间轴可查看清屏前的画面。
- **私信和通知中心**的来信写法在编辑器「剧本格式」。顶部横幅可打开聊天小窗。下拉状态栏可手动浏览通知，点击卡片进入对应单聊。时间轴可演出通知中心的下拉、收起和点击。旧剧本中需要显示成通知卡片的私信行，使用新版前缀。
- **单聊和头像**从「消息」点击联系人会话进入。点击会话旁的头像可更换对应联系人的头像或群头像。单聊共用群聊的表情面板，可在爱心页发送表情包，回放按同样的方式模拟打字。头像设置随草稿、导出剧本 JSON 和云端存档保存。
- **查看较早的图片**沿用原来的点击图片动作。图片在聊天视口外时，预览和导出会先滑回该消息，再点击缩略图。从「查看图片」片段前开始播放可看完整动作，点击该片段或剧本行号可直接定位到大图。图片打开后的停留按原时长设置计算。
- **在聊天中发视频**从「素材库 → 视频」添加或选用视频，点击视频名称插入剧本。发送人可用角色名或「我」，写法和点开示例见「剧本格式」。缩略图按视频的原始画面比例显示，并标出时长。点开开始播放，默认播完返回聊天。视口之外的视频会先滚到它。
- **通知中心背景**在「素材库 → 手机背景 → 通知中心」选择，可导入或粘贴自己的图片。点「跟随聊天背景」复用聊天当前选图。
- **手机字体大小**在「设备预览 → 字体大小」拖滑块可调到 85%–135%，点「默认」恢复 100%。通知中心背景和手机字号随草稿、剧本 JSON 和云端存档保存，也用于视频导出。
- **云端存档**从顶栏打开，选择或新建小说。每部小说有三个存档位，各自显示场景名称和保存时间。点「保存」并等到「已同步」后，在另一台设备用同一账号读取。存档随剧本保存轨道与片段音量、淡入淡出、时长、位置、打字速度、手机显示设置和预览位置。引用的自定义文件先核对是否已备份到同账号的私有素材库，读取时从现有素材库恢复。
- **回滚**在云端存档窗口底部。每次读取前先在本机保存原场景，刷新后仍可回滚。回滚前也会留一份当前状态，方便恢复误回滚。回滚备份保存在执行读取的浏览器。
- **全屏图片**从「素材库 → 图片」拖到「全屏图片」轨道，也可右键图片，选择「在播放头处添加全屏图片」。选中轨道片段后点「画面设置」，可精确设置开始时间、时长、淡入和淡出。图片按比例铺满手机内屏，覆盖状态栏到最底部。预览、视频导出和云端存档都使用这些设置。
- **自定义素材**按浏览器 IndexedDB、本机授权文件夹、账号私有云备份的顺序读取。上传先存本机，后台用 `/api/media` 同步到 Sites 的 R2。授权文件夹按设备选择。用统一的素材 ID 将剧本、素材库和时间轴对应起来。
- **音频片段**在时间轴选中后点「片段音量」，或右键打开。片段音量 100% 对应轨道音量，淡入和淡出分别按秒设置。修改随草稿及导出的 JSON 保存。
- **删除音频**可点击素材卡右侧的 ×，也可选中轨道上的音频后点「删除音频」。内置音效从当前素材库隐藏，原有引用继续播放。自定义文件的删除会同步到私有素材库。由剧本生成的轨道片段会在确认后删除对应音频指令。
- **发送表情包**在手机表情面板点爱心，点素材即可发出，也可点加号导入。剧本回放时，「我」会打开爱心页，第一排放要发送的表情包，其余从素材库抽取。同一处预览和导出使用同一排列。
- **复制音频**选中片段后按 Ctrl+C，把播放头移到目标位置后按 Ctrl+V。Mac 使用 ⌘C 和 ⌘V。新片段放在原音轨，保留时长、音量、淡入淡出和心跳节奏，可以单独调整。复制也适用于剧本生成的音频片段。
- **歌曲**从「素材库 → 音效 → 歌曲」导入，然后点击素材加入播放头，或拖到「歌曲」轨道。顶部音浪跟随歌曲轨道的实际声音。
- **默认声音设置**位于时间轴工具栏，可分别设置群聊收信、私信、发信、打字和时间标记的音效与音量。私信默认用 iOS 经典三全音 Tri-tone。这些设置随草稿、导出剧本 JSON 和云端存档保存。
- **消息间隔**在时间轴上「默认声音设置」与「打字速度」之间。分别填写收到消息后和自己发送后的等待秒数，保存后立即重排时间轴。默认是 1 秒和 0.5 秒。勾选「长消息按字数延长」后，可以设置阅读速度，收到的长消息会按字数获得更多停留时间，短消息按填写的秒数停留。修改随草稿、导出剧本 JSON 和云端存档保存。拖动片段右边缘可以为这一条消息单独设置时长。
- **调整高度**可在电脑端拖动上方工作区和时间轴之间的横线。刷新会恢复上次高度，双击横线恢复默认。
- **浏览时间轴**把鼠标放到时间轴上滚动，或拖动轨道底部的横向滚动条。播放时可同时浏览前后片段。点击时间标尺或拖动播放进度条可以跳到指定位置。
- **心跳**在「素材库 → 音效 → 环境音」。把心跳拖到轨道，打开「片段音量」调节 40–180 BPM，默认 80 BPM。拖片段右缘改持续时间。每一拍包含一组「咚咚」。
- **导出视频**用更新后的桌面 Chrome 或 Edge 打开幕间，点顶栏「导出视频」。工作台从时间轴起点生成 1080×2340 竖屏 MP4（H.264／AAC），画质独立于预览大小。默认声音、各轨音量、淡入淡出和视频附件的声音一起写入。导出期间保持幕间标签页可见，完成后在浏览器下载记录中打开成片。

## 本地验证和发布

源码界面和脚本在 `dist/` 顶层。构建将客户端复制到 `dist/client/`，将 `worker/index.mjs` 复制到 `dist/server/index.js`，并将本交接和修改日志连同客户端一起发布。

```sh
node --check dist/app.js
node scripts/build-site.mjs
node --check dist/server/index.js
python -m http.server 4173 --bind 127.0.0.1 --directory dist/client
```

静态预览可验证剧本解析、手机界面、时间轴和交接页。需要云素材时，在账号有权的 Sites 版本或带相同绑定的 Worker 环境核验。发布前按改动范围检查播放、跳转、刷新恢复及导出其中相关的入口，使用 Sites 源码工作流打包，再用返回的提交和归档发布到原私有项目。

