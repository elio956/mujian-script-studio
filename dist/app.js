(() => {
  "use strict";

  const STORAGE_KEY = "screenplay-studio.draft.v1";
  const MAX_SCRIPT = 100000;
  const MAX_LINES = 2500;
  const DEFAULT_PHONE_FONT_SIZE = 100;
  const FOLLOW_CHAT_WALLPAPER = "follow-chat";
  const SCRIPT_COMMAND = /^(?:\[([^\]]+)\]|【([^】]+)】)\s*[:：]?\s*(.*)$/;
  const SCRIPT_DIALOGUE = /^([^:：]{1,48})[:：]\s*(.*)$/;
  const SCRIPT_SECONDS = /^(\d+(?:\.\d+)?)\s*秒?$/;
  const CLIP_HOLD_SUFFIX = /\s+(?:\[停留\]|【停留】)\s*[:：]?\s*(.*)$/;
  const LEGACY_HOLD_COMMANDS = new Set(["图片", "表情包", "视频"]);
  const MIN_CLIP_HOLD = 0.1;
  const MAX_LOOP_HOLD = MAX_LINES * 60;
  const TIMELINE_ASSET_FORMAT = "application/x-mujian-timeline-asset";
  const ACTION_LINE = /^(?:(?:我|本人|me)\s*[:：]\s*)?<action:/i;
  const MEDIA_CLICK = /^(?:(?:我|本人|me)\s*[:：]\s*)?<action:click>\s*([^:：]{1,48})[:：]\s*(.+)$/i;
  const MEDIA_PRESS_TIME = 0.22;
  const CHAT_CLEAR_TIME = 0.2;
  const ATTACHMENT_SEARCH_TIME = 0.85;
  const NOTIFICATION_SLIDE_TIME = 0.3;
  const NOTIFICATION_COMMANDS = new Map([
    ["通知中心-开", "open"], ["通知中心-关", "close"], ["通知中心-点击", "click"],
  ]);
  const CHAT_ASSET_HOLD = 1.85;
  const PHOTO_VIEW_HOLD = 2;
  const MAX_IMAGE_BYTES = 15000000;
  const IMAGE_ID = /^[a-z0-9_-]{1,65}$/i;
  const VISUAL_CATEGORIES = { images: undefined, wallpaper: undefined, stickers: "sticker", emoji: "expression" };
  const MAX_AVATAR_DATA = 40000;
  const MAX_AVATAR_TOTAL = 480000;
  const MAX_AVATAR_COUNT = MAX_LINES;
  const AVATAR_ID = /^avatar-[a-z0-9_-]{1,60}$/;
  const CUSTOM_AVATAR_ID = /^avatar-import-[a-f0-9]{32}$/;
  const RETIRED_AVATAR_ID = /^avatar-(?:people|pet|places|pixel|objects|abstract)-(?:0[1-9]|1[0-9]|2[0-2])$/;
  const MAX_MEDIA_ITEM = 18 * 1024 * 1024;
  const MAX_IMPORT = 64 * 1024 * 1024;
  const ART_FORMAT = /^data:image\/(?:png|jpeg|webp|gif|avif);base64,[a-z0-9+/]+={0,2}$/i;
  const CLIPBOARD_IMAGE_FORMATS = ["image/gif", "image/webp", "image/png", "image/jpeg", "image/avif"];
  const IMAGE_PASTE_CATEGORIES = new Set(["images", "emoji", "stickers", "wallpaper"]);
  const AUDIO_TYPE = /^audio\/(?:mpeg|mp3|mp4|x-m4a|aac|wav|wave|x-wav|ogg|webm|flac|x-flac)$/i;
  const VIDEO_TYPE = /^video\/(?:mp4|webm)$/i;
  const USER_MEDIA_ID = /^usr-[a-z0-9_-]{1,60}$/i;
  const MEDIA_GROUPS = {
    bgm: { command: "音乐", label: "背景音乐", icon: "♫", gain: 0.25, loop: true },
    song: { label: "歌曲", icon: "♪", gain: 0.25, loop: true },
    sfx: { command: "音效", label: "提示音效", icon: "◉", gain: 0.72 },
    ambience: { command: "环境声", label: "环境声", icon: "≈", gain: 0.36, loop: true },
    voice: { command: "语音", label: "角色语音", icon: "◖", gain: 0.82 },
    video: { command: "视频", label: "视频", icon: "▶", gain: 0.65 },
  };
  const AUDIO_FILTERS = new Set(["bgm", "song", "sfx", "ambience", "voice"]);
  const DEFAULT_AUDIO_LEVELS = Object.fromEntries([...AUDIO_FILTERS].map((type) => [type, MEDIA_GROUPS[type].gain]));
  const MEDIA_COMMANDS = new Map(Object.entries(MEDIA_GROUPS).filter(([, group]) => group.command)
    .map(([kind, group]) => [group.command, kind]));
  const LEGACY_SONG_SIGNATURE = "59375815670_60d0_b1e0_caa5_58e278b483f05fd02701e17248f8a03e";
  const DEFAULT_MESSAGE_SOUNDS = {
    receive: { assetId: "stock-new-message", volume: 1 },
    private: { assetId: "stock-ios-tri-tone", volume: 1 },
    send: { assetId: "stock-ios-message-sent", volume: 1 },
    typing: { assetId: "", volume: 0.35 },
    time: { assetId: "stock-ios-tri-tone", volume: 1 },
  };
  const MESSAGE_SOUND_LABELS = { receive: "收到信息", private: "收到私信", send: "发出信息",
    typing: "打字声音", time: "时间标记" };
  const CHAT_SOUND_TYPES = new Set(["message", "privateMessage", "image", "sticker", "video", "voice"]);
  const STOCK_MEDIA = new Map([window.STUDIO_STOCK_MEDIA, window.STUDIO_CURATED_AUDIO]
    .filter(Array.isArray).flat()
    .filter((item) => /^stock-[a-z0-9_-]+$/i.test(item?.id) &&
      (Object.hasOwn(MEDIA_GROUPS, item.category) || item.category === "images" || item.category === "stickers") &&
      typeof item.name === "string" && typeof item.src === "string" &&
      /^\.?\/?media\/[a-z0-9_.\-/]+$/i.test(item.src) && !item.src.includes("..") &&
      (item.category === "images" || item.category === "stickers" || (Number.isFinite(item.duration) && item.duration > 0)))
    .map((item) => [item.id, item]));
  const STOCK_PICTURES = [...STOCK_MEDIA.values()].filter((item) => item.category === "images");
  const STOCK_STICKERS = [...STOCK_MEDIA.values()].filter((item) => item.category === "stickers");
  const AVATAR_CATALOG = window.MujianAvatarPicker.getCatalog();
  const AVATAR_LIBRARY = new Map(AVATAR_CATALOG.map((item) => [item.id, item.src]));
  const DEFAULT_AVATAR_IDS = [...AVATAR_LIBRARY.keys()].filter((id) => id.startsWith("avatar-xhs-")).sort();
  const DEFAULT_TITLE = "第一幕 · 六分钟后";
  const DEFAULT_SCRIPT = [
    "[群名] 北环站 · 夜班组",
    "[时间] 02:11",
    "",
    "林澄：收到清舱回执了吗？",
    "我：收到了。时间是 02:17。",
    "阿至：我在站台。轨道还是空的。",
    "",
    "[停顿] 2",
    "[系统] 监控 CH-07 已接入",
    "我：先别签收。看备用监控。",
    "[表情] 👀",
    "林澄：等等，维修灯亮了。",
  ].join("\n");

  const STICKERS = [
    ["👀", "盯着看"], ["😰", "慌了"], ["🫣", "不敢看"], ["😶", "沉默"],
    ["😳", "愣住"], ["😱", "吓到了"], ["🤫", "小声点"], ["🫠", "撑不住了"],
    ["🆘", "求救"], ["⚠️", "注意"], ["🔦", "手电筒"], ["🚨", "警报"],
  ];
  const STOCK_WALLPAPERS = [["default", "浅灰"], ["cool", "雾蓝"], ["warm", "暖米"]]
    .map(([id, name]) => ({ id, name, category: "wallpaper" }));
  const PICTURE_CATALOGS = { images: STOCK_PICTURES, stickers: STOCK_STICKERS, avatars: AVATAR_CATALOG, wallpaper: STOCK_WALLPAPERS };
  const GRAPHEMES = typeof Intl.Segmenter === "function" ? new Intl.Segmenter("zh", { granularity: "grapheme" }) : null;
  const KEYBOARD_OPEN_TIME = 0.26;
  const KEYSTROKE_TIME = 0.13;
  const CHECK_MESSAGE_TIME = 0.24;
  const SEND_PRESS_TIME = 0.14;
  const KEYBOARD_HOLD_TIME = 0.16;
  const KEYBOARD_CLOSE_TIME = 0.22;
  const MAX_TYPING_TIME = 10;
  const DEFAULT_TYPING_SPEED = 1.5;
  const MAX_MESSAGE_INTERVAL = 60;
  const DEFAULT_MESSAGE_INTERVALS = { incoming: 1, outgoing: 0.5, extendIncoming: false, readingSpeed: 8 };
  const EMOJI_TOGGLE_TIME = 0.16;
  const EMOJI_OPEN_TIME = 0.24;
  const EMOJI_TAB_TIME = 0.22;
  const EMOJI_BROWSE_TIME = 0.33;
  const EMOJI_SELECT_TIME = 0.18;
  const IDLE_TYPING = { phase: "", progress: 0, text: "", candidate: "", key: "" };
  const get = (id) => document.getElementById(id);
  const editor = get("script-input");
  const scene = get("scene-title");
  const messages = get("chat-messages");
  const messageRows = get("wechat-online-message-rows");
  const chatRenderer = window.MujianWeChatOnline;
  const emojiComposer = window.MujianEmojiComposer;
  const phoneScreen = messages.closest(".phone-screen");
  const typingKeyboard = get("phone-typing-keyboard");
  const typingText = get("phone-typing-text");
  const typingCandidate = get("phone-typing-candidate");
  const typingKeys = new Map(Array.from(typingKeyboard?.querySelectorAll("[data-typing-key]") ?? [],
    key => [key.dataset.typingKey, key]));
  const phoneThemeToggle = get("phone-theme-toggle");
  const phoneFontControl = get("phone-font-control");
  const phoneFontSizeControl = get("phone-font-size");
  const phoneFontSizeValue = get("phone-font-size-value");
  const groupName = get("chat-group-name");
  const groupInput = get("chat-group-input");
  const groupMeta = get("chat-group-meta");
  const groupCountInput = get("chat-group-count-input");
  const groupRoom = groupName.parentElement;
  const phoneTime = get("phone-time");
  const phoneStatus = get("phone-status");
  const phoneMusic = get("phone-music");
  const musicBars = [...phoneMusic.querySelectorAll(".phone-music-bars > i")];
  const musicSignal = window.MujianMusicSignal.create();
  const messageAudio = window.MujianTypingAudio.create();
  const idleMusicLevels = [0.3, 0.5, 0.7, 0.48, 0.31];
  const lineNumbers = get("line-numbers");
  const lineCount = get("line-count");
  const warning = get("script-warning");
  const draftStatus = get("draft-status");
  const playButton = get("play-preview");
  const restartButton = get("restart-preview");
  const typingSpeedControl = get("typing-speed");
  const typingSpeedValue = get("typing-speed-value");
  const messageIntervalsDialog = get("message-intervals-dialog");
  const messageIntervalsForm = messageIntervalsDialog.querySelector("form");
  const incomingInterval = messageIntervalsForm.elements.namedItem("incoming");
  const outgoingInterval = messageIntervalsForm.elements.namedItem("outgoing");
  const extendIncomingControl = messageIntervalsForm.elements.namedItem("extendIncoming");
  const readingSpeedControl = messageIntervalsForm.elements.namedItem("readingSpeed");
  const progress = get("preview-progress");
  const currentTime = get("current-time");
  const durationTime = get("duration-time");
  const gallery = get("stickers-grid");
  const avatarLibraryTools = get("avatar-library-tools");
  const avatarLibrarySpeaker = get("avatar-library-speaker");
  const storageStatus = get("asset-storage-status");
  const localFolderButton = get("asset-local-folder");
  const tabs = get("asset-tabs");
  const audioFilters = get("audio-filters");
  const wallpaperTargets = get("wallpaper-targets");
  const material = get("material-file");
  const uploadMaterial = get("upload-material");
  const uploadLabel = get("upload-label");
  const pasteMaterial = get("paste-material");
  const cropSticker = get("crop-sticker");
  const assetTypeNote = get("asset-type-note");
  const fileInput = get("import-file");
  const exportVideoButton = get("export-video");
  const exportVideoStatus = get("video-export-status");

  let draft = {
    title: DEFAULT_TITLE, script: DEFAULT_SCRIPT, images: [], media: [], placements: [], hiddenStockAudio: new Set(),
    imageLibrary: { order: [], stock: new Map() }, pictureZooms: new Map(), audioLevels: { ...DEFAULT_AUDIO_LEVELS },
    messageSounds: readMessageSounds(),
    stickerLibrary: { order: [], stock: new Map() }, avatarLibrary: { order: [], stock: new Map() }, stickerSizes: new Map(),
    wallpaper: { selected: "default", notification: FOLLOW_CHAT_WALLPAPER, assets: [], library: { order: [], stock: new Map() } },
    avatars: new Map(), senderRoles: new Map(), phoneTheme: "day", phoneFontSize: DEFAULT_PHONE_FONT_SIZE,
    typingSpeed: DEFAULT_TYPING_SPEED, messageIntervals: { ...DEFAULT_MESSAGE_INTERVALS }, clipHolds: new Map(), clipMixes: new Map(),
  };
  let avatarLibraryView;
  let database;
  const placementStore = window.MujianTimelinePlacements;
  const fullscreenMedia = window.MujianFullscreenPictures;
  const fullscreenPictures = fullscreenMedia.create(get("phone-fullscreen-pictures"), get("fullscreen-picture-dialog"));
  const heartbeatAudio = window.MujianHeartbeatAudio;
  const mediaStorage = window.MujianMediaStorage;
  const projectArchives = window.MujianProjectArchives;
  const localFolder = window.MujianLocalMediaFolder;
  const customAvatars = new Map();
  let mediaLoad;
  const userMedia = new Map();
  const playingAudio = new Map();
  const attachmentButtons = new Map();
  const attachmentForButton = new WeakMap();
  const mediaViewer = window.MujianMediaViewer.create(phoneScreen, {
    connectVideoAudio: (media) => videoExport?.audioCapture?.connect(media),
    onClose({ key, mode }) {
      if (mode === "scripted") dismissedView = key;
      manualPictureView = undefined;
      phoneSurfaces.setMediaAttachment(undefined);
      closeZoomEditor();
      updateZoomAvailability();
    },
  });
  const imageLibraryControls = window.MujianImageLibrary.create(gallery, {
    onDelete: deletePicture, onRename: renamePicture, onMove: movePicture,
    onFullscreen: (id) => addTimelineAsset("fullscreen", id, time),
  });
  const zoomEditor = window.MujianImageZoomEditor.create(get("preview-title").closest(".preview-panel"), {
    onEdit: editPictureZoom, onSave: savePictureZoom, onCancel: cancelPictureZoom,
    onRemove: () => savePictureZoom(null),
    onPointChange: mediaViewer.setZoomFocus,
  });
  const videoExporter = window.MujianVideoExport.create(phoneScreen, {
    onInterruption(error) {
      if (videoExport) endVideoExport(videoExport, error.message, true);
    },
  });
  const audioMixer = window.MujianAudioMixer.create(get("timeline-title"), { onChange: setAudioLevel });
  const clipAudioEditor = window.MujianAudioMixer.createClipEditor(get("clip-audio-dialog"));
  const defaultsEditor = window.MujianAudioMixer.createDefaultsEditor(get("default-sounds-dialog"), MESSAGE_SOUND_LABELS);
  get("default-sounds").addEventListener("click", openDefaultSounds);
  const { readClipMix, clipGain } = window.MujianAudioMixer;
  let videoExport;
  let activeView;
  let attachmentSearch;
  let dismissedView;
  let manualPictureView;
  let editingPictureView;
  let pressedAttachment;
  let audition;
  let timeline;
  let editingGroupDraft;
  let editingCountDraft;
  let renderedTimeline;
  let renderedFirst = 0;
  let renderedCount = -1;
  let renderedTyping = IDLE_TYPING;
  let manualEmoji;
  let assetTab = "emoji";
  let audioFilter = "sfx";
  let wallpaperSlot = "selected";
  let announcement = "";
  let archiveRecoveryId;
  let saveTimer;
  let dirty = false;
  let running = false;
  let time = 0;
  let animation = 0;
  let playbackStart = 0;
  let playbackGeneration = 0;
  let draggingProgress;
  let gutterMirror;
  let gutterWidth = 0;
  let gutterEntryLine;
  let locatedScriptLine;
  let editorEdit;
  const phoneSurfaces = window.MujianPhoneSurfaces.create(phoneScreen, {
    avatar: avatarIdentity,
    groupAvatar: groupAvatarIdentity,
    editAvatar: openAvatarPicker,
    drawRow: (event, assets) => drawEvent(event, assets, false),
    drawTime: (stamp) => chatRenderer.renderCenter(stamp, "timestamp"),
    clock: () => phoneTime.textContent,
    wallpaper: wallpaperAppearance,
    notificationWallpaper: () => {
      const choice = draft.wallpaper.notification;
      return wallpaperAppearance(choice === FOLLOW_CHAT_WALLPAPER ? draft.wallpaper.selected : choice);
    },
    onNavigate() {
      manualEmoji = undefined;
      draw(false);
    },
  });

  function node(tag, className, content) {
    const result = document.createElement(tag);
    if (className) result.className = className;
    if (content !== undefined) result.textContent = content;
    return result;
  }

  function clock(seconds) {
    const whole = Math.floor(seconds);
    return `${String(Math.floor(whole / 60)).padStart(2, "0")}:${String(whole % 60).padStart(2, "0")}`;
  }

  function status(text, detail = text, problem = false) {
    draftStatus.textContent = text;
    draftStatus.title = detail;
    draftStatus.classList.toggle("is-warning", problem);
  }

  let folderStatus;
  let backupStatus = { state: "local", pending: 0 };

  function drawStorageStatus() {
    const cloud = backupStatus.state === "synced" ? "云端已备份"
      : backupStatus.state === "syncing" ? "正在备份"
        : backupStatus.state === "offline" ? "云端暂不可用" : "本机优先";
    const device = folderStatus?.ready ? "文件夹已连接" : folderStatus?.name ? "文件夹待授权" : "本机已启用";
    storageStatus.textContent = `${device} · ${cloud}`;
    localFolderButton.title = folderStatus?.name || "选择文件夹，另存可直接打开的素材文件";
  }

  async function updateFolderStatus() {
    folderStatus = await localFolder.status();
    localFolderButton.hidden = !folderStatus.supported;
    drawStorageStatus();
  }

  function setWarning(message = announcement || timeline?.errors[0] || "") {
    warning.textContent = message;
    warning.hidden = !message;
  }

  function safeImages(raw, portable) {
    if (!Array.isArray(raw)) throw new Error("素材清单格式不正确。");
    const ids = new Set();
    return raw.map((image) => {
      const data = image?.data;
      const hasData = typeof data === "string" && data.length <= Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 100 && ART_FORMAT.test(data);
      if (typeof image?.id !== "string" || !IMAGE_ID.test(image.id) ||
          ids.has(image.id) || (!hasData && (portable || data !== undefined))) {
        throw new Error("素材无效或超出大小限制。");
      }
      ids.add(image.id);
      const name = typeof image.name === "string" ? image.name.trim().slice(0, 90) : "";
      const result = { id: image.id, name: name || "图片素材" };
      if (hasData) result.data = data;
      if (image.kind === "expression" || image.kind === "sticker") result.kind = image.kind;
      return result;
    });
  }

  function readImageLibrary(raw, images, builtIns = STOCK_PICTURES, extraId) {
    const stock = new Map();
    const builtInIds = new Set(builtIns.map((item) => item.id));
    for (const record of Array.isArray(raw?.stock) ? raw.stock : []) {
      if (!builtInIds.has(record?.id) && !extraId?.test(record?.id)) continue;
      const name = typeof record.name === "string" ? record.name.trim().slice(0, 90) : "";
      const hidden = record.hidden === true;
      if (name || hidden) stock.set(record.id, { name, hidden });
    }
    const ids = new Set([
      ...builtIns.filter((item) => !stock.get(item.id)?.hidden).map((item) => item.id),
      ...images.map((image) => image.id),
    ]);
    const order = Array.isArray(raw?.order) ? [...new Set(raw.order.filter((id) => ids.has(id) || extraId?.test(id)))] : [];
    return { order, stock };
  }

  function serializeImageLibrary({ order, stock }) {
    return { order, stock: Array.from(stock, ([id, record]) => ({ id, ...record })) };
  }

  function readPictureZooms(raw, script) {
    const zooms = new Map();
    if (!Array.isArray(raw)) return zooms;
    const lineCount = Math.min(MAX_LINES, script.split(/\r\n|\r|\n/).length);
    for (const entry of raw.slice(0, lineCount)) {
      const { line, id, speaker, x, y, scale, offset, duration, returnToFit } = entry ?? {};
      if (!Number.isInteger(line) || line < 1 || line > lineCount ||
          typeof id !== "string" || typeof speaker !== "string" ||
          ![x, y, scale, offset, duration].every(Number.isFinite) ||
          x < 0 || x > 1 || y < 0 || y > 1 || scale < 1.2 || scale > 5 ||
          offset < 0 || offset > MAX_LOOP_HOLD || duration <= 0 || duration > MAX_LOOP_HOLD) continue;
      zooms.set(line, { id, speaker, x, y, scale, offset, duration, returnToFit: returnToFit === true });
    }
    return zooms;
  }

  function validStickerSize({ width, height }) {
    const { minSize, maxSize } = window.MujianStickerResize;
    return Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0 &&
      Math.max(width, height) >= minSize && Math.max(width, height) <= maxSize;
  }

  function readStickerSizes(raw, script) {
    const sizes = new Map();
    if (!Array.isArray(raw)) return sizes;
    const lineCount = Math.min(MAX_LINES, script.split(/\r\n|\r|\n/).length);
    for (const entry of raw.slice(0, lineCount)) {
      const { line, id, speaker, width, height } = entry ?? {};
      if (!Number.isInteger(line) || line < 1 || line > lineCount ||
          typeof id !== "string" || !IMAGE_ID.test(id) ||
          typeof speaker !== "string" || !speaker || speaker.length > 48 ||
          !validStickerSize({ width, height })) continue;
      sizes.set(line, { id, speaker, width, height });
    }
    return sizes;
  }

  function readAudioLevels(raw) {
    return Object.fromEntries([...AUDIO_FILTERS].map((type) => {
      const level = raw?.[type] ?? (type === "song" ? raw?.bgm : undefined);
      return [type, Number.isFinite(level) && level >= 0 && level <= 1 ? level : DEFAULT_AUDIO_LEVELS[type]];
    }));
  }

  function readMessageSounds(raw) {
    return Object.fromEntries(Object.entries(DEFAULT_MESSAGE_SOUNDS).map(([kind, defaults]) => {
      const selected = raw?.[kind];
      const id = selected?.assetId;
      const valid = id === "" || STOCK_MEDIA.get(id)?.category === "sfx" || typeof id === "string" && USER_MEDIA_ID.test(id);
      const volume = selected?.volume;
      return [kind, {
        assetId: valid ? id : defaults.assetId,
        volume: Number.isFinite(volume) && volume >= 0 && volume <= 1 ? volume : defaults.volume,
      }];
    }));
  }

  function fallbackWallpaperId(visible) {
    return visible.find((item) => item.id === "default")?.id ?? visible[0]?.id ?? "default";
  }

  function readWallpaper(raw, portable) {
    const legacyAssets = raw?.custom == null ? [] : [
      { id: "wp-legacy", name: raw.custom.name, data: raw.custom.data },
    ];
    const assets = safeImages(raw?.assets ?? legacyAssets, portable);
    if (assets.some((item) => item.kind || !/^wp-[a-z0-9_-]+$/i.test(item.id))) {
      throw new Error("手机背景素材编号无效。");
    }
    const library = readImageLibrary(raw?.library, assets, STOCK_WALLPAPERS);
    const visible = orderedImageAssets(STOCK_WALLPAPERS, assets, library);
    const desired = raw?.selected === "custom" ? "wp-legacy" : raw?.selected;
    const selected = visible.some((item) => item.id === desired) ? desired : fallbackWallpaperId(visible);
    const notification = visible.some((item) => item.id === raw?.notification) ? raw.notification : FOLLOW_CHAT_WALLPAPER;
    return { selected, notification, assets, library };
  }

  function readAvatars(raw, library) {
    if (!Array.isArray(raw) || raw.length > MAX_AVATAR_COUNT) throw new Error("头像素材清单格式不正确。");
    const avatars = new Map();
    let total = 0;
    for (const record of raw) {
      const { speaker, data, assetId } = record ?? {};
      const hasImage = typeof data === "string" && data.length <= MAX_AVATAR_DATA && ART_FORMAT.test(data);
      const hasReference = typeof assetId === "string" && AVATAR_ID.test(assetId);
      if (typeof speaker !== "string" || !speaker.trim() || speaker.length > 48 || /[：:\r\n]/.test(speaker) ||
          (!hasImage && !hasReference)) {
        throw new Error("头像素材无效或超出大小限制。");
      }
      const name = characterName(speaker.trim());
      total += hasImage ? data.length : 0;
      if (avatars.has(name) || total > MAX_AVATAR_TOTAL) throw new Error("头像素材编号重复或总大小超出限制。");
      let avatar = hasImage ? data : assetId;
      if (!hasImage && RETIRED_AVATAR_ID.test(assetId) && !AVATAR_LIBRARY.has(assetId)) {
        avatar = defaultAvatarId(name, library) ?? assetId;
      }
      avatars.set(name, avatar);
    }
    return avatars;
  }

  function validTypingSpeed(value) {
    return Number.isFinite(value) && value >= 1 && value <= 2 ? Math.round(value * 10) / 10 : DEFAULT_TYPING_SPEED;
  }

  function readMessageIntervals(raw) {
    const intervals = { ...DEFAULT_MESSAGE_INTERVALS };
    for (const kind of ["incoming", "outgoing"]) {
      const seconds = raw?.[kind];
      if (Number.isFinite(seconds) && seconds >= MIN_CLIP_HOLD && seconds <= MAX_MESSAGE_INTERVAL) {
        intervals[kind] = Math.round(seconds * 100) / 100;
      }
    }
    intervals.extendIncoming = raw?.extendIncoming === true;
    if (Number.isInteger(raw?.readingSpeed) && raw.readingSpeed >= 1 && raw.readingSpeed <= 60) {
      intervals.readingSpeed = raw.readingSpeed;
    }
    return intervals;
  }

  function sameMessageIntervals(first, second) {
    return Object.keys(DEFAULT_MESSAGE_INTERVALS).every((key) => first[key] === second[key]);
  }

  function readPhoneFontSize(value) {
    if (!Number.isFinite(value)) return DEFAULT_PHONE_FONT_SIZE;
    const { min, max, step } = phoneFontSizeControl;
    const rounded = Math.round(value / Number(step)) * Number(step);
    return Math.max(Number(min), Math.min(Number(max), rounded));
  }

  function readClipHolds(raw, script) {
    const holds = new Map();
    if (!Array.isArray(raw)) return holds;
    const lastLine = Math.min(MAX_LINES, script.split(/\r\n|\r|\n/).length);
    const types = new Set([
      "message", "privateMessage", "system", "time", "timestamp", "image", "sticker", "viewMedia",
      ...Object.keys(MEDIA_GROUPS),
    ]);
    const validSeconds = (value) => Number.isFinite(value) && value >= 0 && value <= MAX_LOOP_HOLD;
    for (const record of raw.slice(0, MAX_LINES)) {
      const { line, type, seconds, baseline } = record ?? {};
      if (!Number.isInteger(line) || line < 1 || line > lastLine || holds.has(line) ||
          !types.has(type) || !validSeconds(seconds) ||
          baseline !== undefined && (type !== "viewMedia" || !validSeconds(baseline))) continue;
      holds.set(line, baseline === undefined ? { type, seconds } : { type, seconds, baseline });
    }
    return holds;
  }

  function readClipMixes(raw, script) {
    const mixes = new Map();
    if (!Array.isArray(raw)) return mixes;
    const lineCount = Math.min(MAX_LINES, script.split(/\r\n|\r|\n/).length);
    for (const entry of raw.slice(0, MAX_LINES)) {
      const { line, type, assetId, mix } = entry ?? {};
      if (!Number.isInteger(line) || line < 1 || line > lineCount || mixes.has(line) ||
          !AUDIO_FILTERS.has(type) || typeof assetId !== "string" ||
          !(STOCK_MEDIA.has(assetId) || USER_MEDIA_ID.test(assetId))) continue;
      const settings = readClipMix(mix, assetId);
      if (settings) mixes.set(line, { type, assetId, mix: settings });
    }
    return mixes;
  }

  function readSenderRoles(raw) {
    const roles = new Map();
    for (const entry of Array.isArray(raw) ? raw : []) {
      const name = senderRoleName(entry?.name);
      if (name && name !== "我" && typeof entry.hidden === "boolean") roles.set(name, entry.hidden);
    }
    return roles;
  }

  function readDraft(raw, portable = false) {
    if ((raw?.version !== 1 && raw?.version !== 2) || typeof raw.title !== "string" || raw.title.length > 120 ||
        typeof raw.script !== "string" || raw.script.length > MAX_SCRIPT) {
      throw new Error("此文件的剧本格式无效。");
    }
    const list = raw.version === 2 ? raw.media ?? [] : [];
    if (!Array.isArray(list)) throw new Error("音视频素材清单格式不正确。");
    const media = portable ? list.map((record) => record?.id) : list;
    if (!media.every((id) => typeof id === "string" && USER_MEDIA_ID.test(id)) ||
        new Set(media).size !== media.length) throw new Error("音视频素材编号无效。");
    const images = safeImages(raw.images ?? [], portable);
    const wallpaper = readWallpaper(raw.wallpaper, portable);
    const avatarLibrary = readImageLibrary(raw.avatarLibrary, [], AVATAR_CATALOG, CUSTOM_AVATAR_ID);
    const avatars = readAvatars(raw.avatars ?? [], avatarLibrary);
    const groupAvatar = raw.groupAvatar ?? undefined;
    if (groupAvatar !== undefined && (typeof groupAvatar !== "string" ||
        !AVATAR_ID.test(groupAvatar) && (groupAvatar.length > MAX_AVATAR_DATA || !ART_FORMAT.test(groupAvatar)))) {
      throw new Error("群聊头像无效或超出大小限制。");
    }
    const senderRoles = readSenderRoles(raw.senderRoles);
    const phoneTheme = raw.phoneTheme === "night" ? "night" : "day";
    const fontSize = readPhoneFontSize(raw.phoneFontSize);
    const typingSpeed = validTypingSpeed(raw.typingSpeed);
    const messageIntervals = readMessageIntervals(raw.messageIntervals);
    const clipHolds = readClipHolds(raw.clipHolds, raw.script);
    const clipMixes = readClipMixes(raw.clipMixes, raw.script);
    const imageLibrary = readImageLibrary(raw.imageLibrary, images.filter((image) => !image.kind));
    const stickerLibrary = readImageLibrary(raw.stickerLibrary, images.filter((image) => image.kind === "sticker"), STOCK_STICKERS);
    const stickerSizes = readStickerSizes(raw.stickerSizes, raw.script);
    const pictureZooms = readPictureZooms(raw.pictureZooms, raw.script);
    const audioLevels = readAudioLevels(raw.audioLevels);
    const placements = placementStore.read(raw.placements);
    const messageSounds = readMessageSounds(raw.messageSounds);
    const hiddenStockAudio = new Set((Array.isArray(raw.hiddenStockAudio) ? raw.hiddenStockAudio : [])
      .filter((id) => AUDIO_FILTERS.has(STOCK_MEDIA.get(id)?.category)));
    return { title: raw.title, script: raw.script, images, imageLibrary, stickerLibrary, avatarLibrary, media, wallpaper, avatars, groupAvatar, senderRoles, phoneTheme, phoneFontSize: fontSize, typingSpeed, messageIntervals, clipHolds, clipMixes, pictureZooms, stickerSizes, audioLevels, placements, hiddenStockAudio, messageSounds };
  }

  function snapshot(source = draft) {
    const { title, script, media, phoneTheme, phoneFontSize, typingSpeed, messageIntervals, audioLevels, placements, messageSounds } = source;
    const imageReference = ({ id, name, kind, data }) => ({ id, name, kind, data });
    const images = source.images.map(imageReference);
    const avatars = Array.from(source.avatars, ([speaker, value]) => AVATAR_ID.test(value)
      ? { speaker, assetId: value } : { speaker, data: value });
    const senderRoles = Array.from(source.senderRoles, ([name, hidden]) => ({ name, hidden }));
    const clipHolds = Array.from(source.clipHolds, ([line, hold]) => ({ line, ...hold })).sort((a, b) => a.line - b.line);
    const clipMixes = Array.from(source.clipMixes, ([line, settings]) => ({ line, ...settings })).sort((a, b) => a.line - b.line);
    const imageLibrary = serializeImageLibrary(source.imageLibrary);
    const stickerLibrary = serializeImageLibrary(source.stickerLibrary);
    const avatarLibrary = serializeImageLibrary(source.avatarLibrary);
    const wallpaper = {
      selected: source.wallpaper.selected,
      notification: source.wallpaper.notification,
      assets: source.wallpaper.assets.map(imageReference),
      library: serializeImageLibrary(source.wallpaper.library),
    };
    const pictureZooms = Array.from(source.pictureZooms, ([line, zoom]) => ({ line, ...zoom }));
    const stickerSizes = Array.from(source.stickerSizes, ([line, size]) => ({ line, ...size }));
    const hiddenStockAudio = [...source.hiddenStockAudio];
    return { version: 2, title, script, images, imageLibrary, stickerLibrary, avatarLibrary, media, wallpaper, avatars, groupAvatar: source.groupAvatar, senderRoles, phoneTheme, phoneFontSize, typingSpeed, messageIntervals, clipHolds, clipMixes, pictureZooms, stickerSizes, audioLevels, placements, hiddenStockAudio, messageSounds };
  }

  function openMediaDatabase() {
    if (!database) {
      database = new Promise((resolve, reject) => {
        const request = indexedDB.open("screenplay-studio.media", 1);
        request.onupgradeneeded = () => request.result.createObjectStore("assets", { keyPath: "id" });
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(new Error("此浏览器无法打开音视频素材库。"));
        request.onblocked = () => reject(new Error("请关闭其他工作台标签页后重试。"));
      });
      database.catch(() => { database = undefined; });
    }
    return database;
  }

  async function mediaTransaction(mode, operation) {
    const db = await openMediaDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction("assets", mode);
      const result = operation(transaction.objectStore("assets"));
      transaction.oncomplete = () => resolve(result);
      transaction.onerror = transaction.onabort = () => reject(new Error("浏览器未能保存或读取音视频素材。"));
    });
  }

  function cacheMedia(record) {
    const previous = userMedia.get(record.id);
    if (previous) URL.revokeObjectURL(previous.src);
    userMedia.set(record.id, { ...record, src: URL.createObjectURL(record.blob) });
  }

  function visualRecord(image, category) {
    const [header, base64] = image.data.split(",");
    const bytes = typeof Uint8Array.fromBase64 === "function" ? Uint8Array.fromBase64(base64)
      : Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
    return { id: image.id, name: image.name, category, blob: new Blob([bytes], { type: header.slice(5, -7) }) };
  }

  function pictureCategory(image) {
    return image.kind === "expression" ? "emoji" : image.kind === "sticker" ? "stickers" : "images";
  }

  async function legacyVisualRecords(current) {
    const avatars = [];
    const records = [
      ...current.images.filter((image) => image.data).map((image) => visualRecord(image, pictureCategory(image))),
      ...current.wallpaper.assets.filter((image) => image.data).map((image) => visualRecord(image, "wallpaper")),
    ];
    const avatarEntries = [...current.avatars];
    if (current.groupAvatar) avatarEntries.push([undefined, current.groupAvatar]);
    for (const [speaker, data] of avatarEntries) {
      if (!ART_FORMAT.test(data)) continue;
      const record = visualRecord({ data, name: speaker ? `${speaker}的头像` : "群聊头像" }, "avatars");
      const digest = await crypto.subtle.digest("SHA-256", await record.blob.arrayBuffer());
      record.id = "avatar-import-" + Array.from(new Uint8Array(digest, 0, 16), (byte) => byte.toString(16).padStart(2, "0")).join("");
      records.push(record);
      avatars.push([speaker, data, record.id]);
    }
    return { records, avatars };
  }

  function cachePicture(record, images) {
    const kind = VISUAL_CATEGORIES[record.category];
    const index = images.findIndex((image) => image.id === record.id && image.kind === kind);
    const previous = images[index];
    if (previous?.src && previous.name === record.name && previous.blob.size === record.blob.size &&
        previous.etag === record.etag && previous.updatedAt === record.updatedAt) return false;
    const image = {
      id: record.id, name: record.name, kind, blob: record.blob, src: URL.createObjectURL(record.blob),
      etag: record.etag, updatedAt: record.updatedAt,
    };
    if (previous?.src) URL.revokeObjectURL(previous.src);
    if (index < 0) images.push(image);
    else images[index] = image;
    return true;
  }

  function applyLocalRecords(records) {
    let changed = false;
    for (const record of records) {
      if (Object.hasOwn(VISUAL_CATEGORIES, record.category)) {
        changed = cachePicture(record, record.category === "wallpaper" ? draft.wallpaper.assets : draft.images) || changed;
      } else if (record.category === "avatars") {
        const existing = customAvatars.get(record.id);
        if (existing?.etag === record.etag && existing?.updatedAt === record.updatedAt && existing?.name === record.name) continue;
        if (existing) URL.revokeObjectURL(existing.src);
        const avatar = { ...record, category: "自定义", src: URL.createObjectURL(record.blob) };
        customAvatars.set(record.id, avatar);
        AVATAR_LIBRARY.set(record.id, avatar.src);
        changed = true;
      } else if (Object.hasOwn(MEDIA_GROUPS, record.category)) {
        const existing = userMedia.get(record.id);
        if (existing?.etag !== record.etag || existing?.updatedAt !== record.updatedAt || existing?.name !== record.name) {
          cacheMedia(record);
          changed = true;
        }
        if (!draft.media.includes(record.id)) draft.media.push(record.id);
      }
    }
    return changed;
  }

  function lookupMedia(id) {
    return STOCK_MEDIA.get(id) ?? (draft.media.includes(id) ? userMedia.get(id) : undefined);
  }

  function mediaTrack(asset) {
    if (asset?.category === "bgm" && asset.name.toLowerCase().includes(LEGACY_SONG_SIGNATURE)) return "song";
    return asset?.category;
  }

  function savedClipTypeMatches(saved, type) {
    return saved === type || type === "song" && saved === "bgm";
  }

  async function loadMedia() {
    if (mediaLoad) return mediaLoad;
    mediaLoad = (async () => {
      const current = draft;
      const { records, avatars } = await legacyVisualRecords(current);
      if (current.media.length) {
        const legacy = await mediaTransaction("readonly", (store) => {
          const result = [];
          for (const id of current.media) {
            const request = store.get(id);
            request.onsuccess = () => {
              const record = request.result;
              if (record?.blob instanceof Blob && Object.hasOwn(MEDIA_GROUPS, record.category)) result.push(record);
            };
          }
          return result;
        }).catch(() => []);
        records.push(...legacy);
      }
      if (records.length) await mediaStorage.put(records, { ifMissing: true });
      const local = await mediaStorage.list();
      if (draft !== current) return;
      let changed = applyLocalRecords(local);
      for (const [speaker, data, id] of avatars) {
        const currentAvatar = speaker ? draft.avatars.get(speaker) : draft.groupAvatar;
        if (currentAvatar === data && customAvatars.has(id)) {
          if (speaker) draft.avatars.set(speaker, id);
          else draft.groupAvatar = id;
          changed = true;
        }
      }
      if (changed) {
        applyWallpaper();
        savePictureChanges(!videoExport);
      }
    })().catch((error) => {
      announcement = error.message || "素材读取失败。";
      setWarning();
    }).finally(() => { mediaLoad = undefined; });
    return mediaLoad;
  }

  function load() {
    try {
      const existing = localStorage.getItem(STORAGE_KEY);
      if (existing !== null) {
        const stored = JSON.parse(existing);
        draft = readDraft(stored);
        if (typeof stored.archiveRecoveryId === "string" && /^[a-f0-9-]{36}$/i.test(stored.archiveRecoveryId)) {
          archiveRecoveryId = stored.archiveRecoveryId;
        }
      }
      status(existing === null ? "示例剧本" : "本机已保存", "跨设备继续编辑时，请保存到云端存档。");
    } catch {
      status("存储不可用", "可继续写作，使用导出备份。", true);
    }
  }

  function storeDraft(source, recoveryId) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...snapshot(source), archiveRecoveryId: recoveryId }));
  }

  function flush() {
    window.clearTimeout(saveTimer);
    if (!dirty) return;
    try {
      storeDraft(draft, archiveRecoveryId);
      dirty = false;
      status("本机已保存", "跨设备继续编辑时，请保存到云端存档。");
    } catch {
      status("保存失败", "浏览器存储已满或不可用，请使用导出备份。", true);
    }
  }

  function queueSave() {
    dirty = true;
    status("保存中");
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(flush, 240);
  }

  function isOwn(speaker) {
    return /^(?:我|本人|me)$/i.test(speaker);
  }

  function characterName(speaker) {
    return isOwn(speaker) ? "我" : speaker;
  }

  function senderRoleName(value) {
    if (typeof value !== "string") return "";
    const name = value.trim();
    return name && name.length <= 48 && !/^[\[【]/.test(name) && !/[:：\r\n]/.test(name) ? characterName(name) : "";
  }

  function isDialogueSpeaker(name, delimiter) {
    // The picker inserts a full-width colon after a registered name.
    return Boolean(name && (!/^\d+$/.test(name) || delimiter === "：" && draft.senderRoles.has(name)));
  }

  function setSenderRoleHidden(name, hidden) {
    const role = senderRoleName(name);
    if (!role || role === "我" || draft.senderRoles.get(role) === hidden) return;
    draft.senderRoles.set(role, hidden);
    queueSave();
    flush();
  }

  window.MujianSenderRoles = {
    normalize: senderRoleName,
    isSpeaker: isDialogueSpeaker,
    list: () => new Map(draft.senderRoles),
    setHidden: setSenderRoleHidden,
  };

  function parseMemberCount(value) {
    const input = value.normalize("NFKC").trim();
    if (!input || input === "自动") return null;
    if (!/^\d+$/.test(input)) return undefined;
    const count = Number(input);
    return Number.isSafeInteger(count) ? count : undefined;
  }

  function prepareTyping(text, start, keyboardOpen = false) {
    const characters = GRAPHEMES
      ? Array.from(GRAPHEMES.segment(text), part => part.segment)
      : Array.from(text);
    const phonetics = window.MujianTypingKeys?.forText?.(text) ?? [];
    let characterIndex = 0;
    let textEnd = 0;
    let typingLength = 0;
    const steps = characters.map(character => {
      const syllable = phonetics[characterIndex]?.toLowerCase().replaceAll("ü", "v") ?? "";
      const pinyin = /\p{Script=Han}/u.test(character) && /^[a-z]+$/.test(syllable) ? syllable.slice(0, 2) : "";
      const letters = pinyin || (/^[a-z]$/i.test(character) ? character.toLowerCase() : "");
      const keys = Array.from(letters);
      if (character === " ") keys.push("space");
      else if (character === "," || character === "，") keys.push("，");
      else if (character === "." || character === "。") keys.push("。");
      characterIndex += Array.from(character).length;
      textEnd += character.length;
      typingLength += keys.length ? keys.length * KEYSTROKE_TIME : 0.18;
      return { end: typingLength, textEnd, pinyin, keys };
    });
    const speed = Math.max(1, typingLength / MAX_TYPING_TIME) * draft.typingSpeed;
    const inputAt = start + (keyboardOpen ? 0 : KEYBOARD_OPEN_TIME);
    const sendAt = inputAt + typingLength / speed + CHECK_MESSAGE_TIME;
    return { inputAt, sendAt, steps, speed };
  }

  function prepareEmojiComposition(parts, start, keyboardOpen, stickerPack) {
    const stages = [];
    let point = start;
    let prefix = "";
    let sheet = keyboardOpen ? "keyboard" : "";
    let lastEmoji;
    function stage(kind, duration, details = {}) {
      const end = point + duration;
      stages.push({ kind, start: point, end, text: prefix, ...details });
      point = end;
    }
    function openEmoji() {
      if (sheet === "emoji") return;
      stage("emoji-toggle", EMOJI_TOGGLE_TIME, { fromKeyboard: sheet === "keyboard" });
      stage("emoji-opening", EMOJI_OPEN_TIME);
      sheet = "emoji";
    }
    if (stickerPack) {
      openEmoji();
      stage("emoji-switching", EMOJI_TAB_TIME);
      const choice = { emoji: stickerPack, emojiTab: "stickers" };
      stage("emoji-browsing", EMOJI_BROWSE_TIME, choice);
      stage("emoji-selecting", EMOJI_SELECT_TIME, choice);
      return { stages, end: point, sheet, emojiTab: "stickers", lastEmoji: stickerPack };
    }
    for (const part of parts) {
      if (part.emoji) {
        openEmoji();
        stage("emoji-browsing", EMOJI_BROWSE_TIME, { emoji: part.emoji });
        const before = prefix;
        prefix += part.text;
        stage("emoji-selecting", EMOJI_SELECT_TIME, { emoji: part.emoji, before });
        lastEmoji = part.emoji;
      } else {
        const typing = prepareTyping(part.text, point, sheet === "keyboard");
        if (sheet !== "keyboard") stage("keyboard-opening", KEYBOARD_OPEN_TIME);
        stage("keyboard-typing", typing.sendAt - typing.inputAt - CHECK_MESSAGE_TIME, { typing, part });
        prefix += part.text;
        sheet = "keyboard";
        lastEmoji = undefined;
      }
    }
    stage(`${sheet}-ready`, CHECK_MESSAGE_TIME, { emoji: lastEmoji });
    stage(`${sheet}-sending`, SEND_PRESS_TIME, { emoji: lastEmoji });
    return { stages, end: point, sheet, lastEmoji };
  }

  function holdRange(type, media) {
    if (MEDIA_GROUPS[type]?.loop || type === "fullscreen") return { min: MIN_CLIP_HOLD, max: MAX_LOOP_HOLD };
    if (type === "sfx" || type === "voice") return { min: Math.min(MIN_CLIP_HOLD, media.duration), max: media.duration };
    return { min: type === "time" ? 0 : MIN_CLIP_HOLD, max: Math.max(60, Math.ceil((media?.duration ?? 0) + 0.2)) };
  }

  function messageInterval(event, own) {
    const { incoming, outgoing, extendIncoming, readingSpeed } = draft.messageIntervals;
    if (own) return outgoing;
    if (!extendIncoming || event.privateAttachment) return incoming;
    const text = event.emojiParts?.filter((part) => !part.emoji).map((part) => part.text).join("") ?? event.text;
    const characters = Array.from(text.replace(/\s/gu, "")).length;
    const seconds = Math.round(characters / readingSpeed * 100) / 100;
    return Math.max(incoming, Math.min(seconds, MAX_MESSAGE_INTERVAL));
  }

  function showsInGroupChat(event) {
    const { type } = event;
    return type !== "viewMedia" && type !== "privateMessage" && type !== "notificationAction" && type !== "clearChat" &&
      (!Object.hasOwn(MEDIA_GROUPS, type) || type === "voice" || type === "video");
  }

  function scheduleScript(steps, placementEnd, openingTime, errors) {
    let next = 0.35;
    let playThrough = 0;
    const loops = [];
    const activeLoops = new Map();
    const compositions = [];
    const soundCues = [];
    const sounds = new Map();
    for (const [kind, { assetId, volume }] of Object.entries(draft.messageSounds)) {
      if (!assetId || volume === 0) continue;
      const chosen = lookupMedia(assetId);
      const asset = chosen?.category === "sfx" ? chosen : STOCK_MEDIA.get(DEFAULT_MESSAGE_SOUNDS[kind].assetId);
      if (asset) sounds.set(kind, { src: asset.src, duration: asset.duration, volume });
    }
    const replyWindows = [];
    let previousMessage;
    let replyWindow;
    let coveredReply;
    let lastGroupRow;
    const lastPrivateRows = new Map();
    const clearLines = new Map();

    function playSound(kind, at) {
      const sound = sounds.get(kind);
      if (!sound) return;
      soundCues.push({ at, src: sound.src, volume: sound.volume });
      playThrough = Math.max(playThrough, at + sound.duration);
    }

    function playTypingSounds(event) {
      if (!sounds.has("typing")) return;
      const sequences = event.typing ? [event.typing] : event.emojiComposition.stages.flatMap(stage => stage.typing ? [stage.typing] : []);
      let keyCount = 0;
      for (const { steps, inputAt, speed } of sequences) {
        let start = 0;
        for (const { keys, end } of steps) {
          for (let index = 0; index < keys.length; index++) {
            if (keyCount++ % 2 === 0) playSound("typing", inputAt + (start + index * KEYSTROKE_TIME) / speed);
          }
          start = end;
        }
      }
    }

    function showPrivateRoom(contact, start, end) {
      if (!replyWindow) {
        replyWindow = { contact, start, end };
        replyWindows.push(replyWindow);
      }
      replyWindow.end = end;
      return replyWindow;
    }

    if (openingTime) playSound("time", 0);
    for (const event of steps) {
      event.at = next;
      if (event.type === "pause" || event.type === "clearChat") {
        previousMessage = undefined;
        if (event.type === "clearChat") {
          event.privateContact = (replyWindow ?? coveredReply)?.contact;
          event.duration = CHAT_CLEAR_TIME;
          clearLines.set(event.privateContact, event.line);
        }
        next += event.duration;
        if (replyWindow) replyWindow.end = next;
        continue;
      }
      if (event.type === "notificationAction") {
        previousMessage = undefined;
        const { action, target } = event;
        event.slideAt = next + (target ? MEDIA_PRESS_TIME : 0);
        event.settledAt = event.slideAt + NOTIFICATION_SLIDE_TIME;
        next = event.settledAt + (target ? 0.5 : 0);
        event.duration = next - event.at;
        if (action === "open") {
          coveredReply = replyWindow;
          if (coveredReply) coveredReply.end = next;
          replyWindow = undefined;
        } else {
          replyWindow = undefined;
          if (target || coveredReply) {
            const room = showPrivateRoom(target?.speaker ?? coveredReply.contact, event.slideAt, next);
            room.notification = true;
            room.page = Boolean(target || coveredReply?.page);
            room.target = target ?? coveredReply?.target;
          }
          coveredReply = undefined;
        }
        continue;
      }

      const { type, text, speaker, media } = event;
      const own = isOwn(speaker);
      const contact = event.privateContact ?? (type === "privateMessage" ? event.recipient ?? speaker : undefined);
      if (type === "viewMedia" && event.target.line < (clearLines.get(contact) ?? 0)) {
        const label = attachmentKind(event.target) === "video" ? "视频" : "图片";
        errors.push(`第 ${event.line} 行引用的${label}在清屏前发送。请在清屏后重新发送再查看。`);
        event.skipped = true;
        event.openAt = next;
        event.duration = event.hold ?? 0;
        previousMessage = undefined;
        next += event.duration;
        if (replyWindow) replyWindow.end = next;
        continue;
      }
      const receivesWhileInDirectChat = replyWindow?.page && type === "privateMessage" && !event.recipient;
      if (replyWindow && contact !== replyWindow.contact && type !== "sfx" && !MEDIA_GROUPS[type]?.loop && !receivesWhileInDirectChat) {
        replyWindow = undefined;
      }
      if (type === "viewMedia") {
        previousMessage = undefined;
        const kind = attachmentKind(event.target);
        const lastRow = contact ? lastPrivateRows.get(contact) : lastGroupRow;
        const searchTime = lastRow !== event.target ? ATTACHMENT_SEARCH_TIME : 0;
        event.tapAt = next + searchTime;
        event.openAt = event.tapAt + MEDIA_PRESS_TIME;
        const authoredHold = event.hold ?? (kind === "video" ? event.target.media.duration : PHOTO_VIEW_HOLD);
        event.authoredHold = authoredHold;
        const max = Math.max(60, Math.ceil(authoredHold));
        const hold = event.savedViewHold?.baseline === authoredHold
          ? Math.min(event.savedViewHold.seconds, max) : authoredHold;
        event.duration = searchTime + MEDIA_PRESS_TIME + hold;
        event.trim = { seconds: hold, min: 0, max };
        next += event.duration;
        if (event.privateContact) showPrivateRoom(contact, event.at, next);
        continue;
      }

      if (type === "privateMessage") lastPrivateRows.set(contact, event);
      else if (showsInGroupChat(event)) lastGroupRow = event;

      let sendAt;
      if (own && (type === "message" || event.recipient && !event.privateAttachment || event.emojiParts || event.stickerPack)) {
        const keyboardOpen = previousMessage && previousMessage.recipient === event.recipient &&
          (previousMessage.typing || previousMessage.emojiComposition?.sheet === "keyboard");
        if (keyboardOpen) previousMessage.keepKeyboard = true;
        event.typingStart = next;
        if (event.emojiParts || event.stickerPack) {
          event.emojiComposition = prepareEmojiComposition(event.emojiParts, next, keyboardOpen, event.stickerPack);
          event.at = event.emojiComposition.end;
          sendAt = event.stickerPack ? event.at : event.emojiComposition.stages.at(-1).start;
        } else {
          event.typing = prepareTyping(text, next, keyboardOpen);
          sendAt = event.typing.sendAt;
          event.at = sendAt + SEND_PRESS_TIME;
        }
        compositions.push(event);
        playTypingSounds(event);
        previousMessage = type === "message" || event.recipient ? event : undefined;
        next = event.at;
      } else if (!MEDIA_GROUPS[type]?.loop && type !== "sfx") {
        previousMessage = undefined;
      }

      if (type === "time") playSound("time", event.at);
      else if (CHAT_SOUND_TYPES.has(type)) {
        const kind = own ? "send" : type === "privateMessage" ? "private" : "receive";
        playSound(kind, sendAt ?? event.at);
      }

      if (MEDIA_GROUPS[type]?.loop) {
        const group = type === "song" ? "bgm" : type;
        const previous = activeLoops.get(group);
        if (previous) previous.stopAt = next;
        if (media) {
          activeLoops.set(group, event);
          loops.push(event);
          if (event.clipHold === undefined && media.id !== heartbeatAudio.assetId) {
            playThrough = Math.max(playThrough, next + Math.min(media.duration, 2.5));
          }
        } else activeLoops.delete(group);
        continue;
      }
      if (type === "voice" || type === "sfx") {
        event.clipDuration = event.clipHold ?? media.duration;
        event.trim = { seconds: event.clipDuration, ...holdRange(type, media) };
        playThrough = Math.max(playThrough, next + event.clipDuration);
        if (type === "voice") {
          event.duration = event.clipDuration + 0.2;
          next += event.duration;
        }
        continue;
      }
      const privateVoice = attachmentKind(event) === "voice" && media;
      const defaultHold = privateVoice ? media.duration + 0.2
        : type === "message" || type === "privateMessage" ? messageInterval(event, own)
        : type === "system" ? Math.min(4.6, 1.1 + [...text].length * 0.07)
        : type === "time" ? 0
        : CHAT_ASSET_HOLD;
      event.duration = event.clipHold ?? defaultHold;
      event.trim = { seconds: event.duration, ...holdRange(type, media) };
      if (privateVoice) event.clipDuration = Math.min(media.duration, event.duration);
      next += event.duration;
      if (event.recipient) {
        event.replyWindow = showPrivateRoom(contact, event.typingStart ?? event.at, next);
      } else if (replyWindow && (contact === replyWindow.contact || receivesWhileInDirectChat)) {
        replyWindow.end = next;
      }
    }
    for (const event of loops) {
      const hold = event.clipHold ?? (event.media.id === heartbeatAudio.assetId ? heartbeatAudio.defaultClipLength : undefined);
      if (hold !== undefined) {
        playThrough = Math.max(playThrough, Math.min(event.at + hold, event.stopAt ?? Infinity));
      }
    }
    const duration = Math.round((Math.max(next, playThrough, placementEnd) + 0.15) * 100) / 100;
    if (replyWindow?.notification) replyWindow.end = duration + 0.01;
    for (const event of loops) {
      const available = Math.max(0, (event.stopAt ?? duration) - event.at);
      event.clipDuration = Math.min(event.clipHold ?? available, available);
      const max = event.stopAt === undefined ? Math.min(MAX_LOOP_HOLD, Math.max(60, duration)) : available;
      if (max >= MIN_CLIP_HOLD) event.trim = { seconds: event.clipDuration, min: MIN_CLIP_HOLD, max };
    }
    return { duration, compositions, soundCues, replyWindows };
  }

  function attachmentKey(speaker, type, id, contact) {
    return JSON.stringify([characterName(speaker), type, id, contact]);
  }

  function attachmentKind(event) {
    return event.privateAttachment?.type ?? event.type;
  }

  function placementAsset(category, id, assets) {
    if (category === "images" || category === "stickers" || category === "fullscreen") {
      const asset = assets.get(id) ?? draft.images.find((item) => item.id === id);
      if (!asset || !asset.src && !asset.data) return;
      const imageCategory = asset.kind === "sticker" || asset.category === "stickers" ? "stickers"
        : asset.kind === "expression" ? "emoji" : "images";
      if (category === "fullscreen" && imageCategory === "images") return { type: "fullscreen", media: asset };
      if (category === imageCategory) return { type: "image", media: asset };
    } else if (Object.hasOwn(MEDIA_GROUPS, category)) {
      const media = lookupMedia(id);
      const type = mediaTrack(media);
      if (media && (type === category || media.category === category)) return { type, media };
    }
  }

  function compilePlacements(assets) {
    const events = [];
    const pictures = [];
    let end = 0;
    for (const placement of draft.placements) {
      const { id, assetId, category, at } = placement;
      const asset = placementAsset(category, assetId, assets);
      if (!asset) continue;
      const { type, media } = asset;
      const { min, max } = holdRange(type, media);
      const duration = Math.max(min, Math.min(max, placement.duration));
      const event = {
        placementId: id, type, at, duration, clipDuration: duration,
        speaker: "我", text: assetId, media, trim: { min, max, seconds: duration },
      };
      if (placement.mix) event.mix = placement.mix;
      if (category === "stickers") event.appearance = "sticker";
      if (category === "fullscreen") {
        event.fades = fullscreenMedia.readFades(placement.fades, duration);
        pictures.push(event);
      } else {
        events.push(event);
      }
      end = Math.max(end, at + duration);
    }
    return { events, end, pictures: pictures.sort((left, right) => left.at - right.at) };
  }

  function parse(script) {
    const events = [];
    const steps = [];
    const views = [];
    const lineEvents = new Map();
    const attachments = new Map();
    const audioEvents = [];
    const errors = [];
    const members = new Set();
    const assets = new Map(draft.images.map((image) => [image.id, image]));
    for (const item of STOCK_MEDIA.values()) {
      if (item.category === "images") assets.set(item.id, stockPicture(item));
      else if (item.category === "stickers") assets.set(item.id, item);
    }
    const emojiList = emojiComposer.assetList(STICKERS, draft.images);
    const emojiLookup = new Map(emojiList.map(item => [item.id, item]));
    for (const item of emojiList) if (!emojiLookup.has(item.name)) emojiLookup.set(item.name, item);
    const extraEmoji = new Map();
    const lines = script.split(/\r\n|\r|\n/);
    const recentCenterMessages = new Map();
    let notificationOpen = false;
    let group = "未命名群聊";
    let manualMemberCount = null;
    let sceneTime = "02:11";
    let openingTimeLine;
    let actor = "我";
    let pendingView;
    let lineNumber;
    let holdSuffix;

    function add(type, text, speaker = "我", mediaAsset = null, appearance = "", expression) {
      const event = { type, text, speaker, media: mediaAsset, line: lineNumber };
      if (holdSuffix && (mediaAsset || !MEDIA_GROUPS[type])) {
        const seconds = Number(holdSuffix[1].match(SCRIPT_SECONDS)?.[1]);
        const { min, max } = holdRange(type, mediaAsset);
        if (Number.isFinite(seconds) && seconds >= min && seconds <= max) event.clipHold = seconds;
        else errors.push(`第 ${lineNumber} 行的停留需填写 ${min} 到 ${max} 秒。`);
      }
      const saved = draft.clipHolds.get(lineNumber);
      if (saved && savedClipTypeMatches(saved.type, type)) {
        if (type === "viewMedia") event.savedViewHold = saved;
        else if (mediaAsset || !MEDIA_GROUPS[type]) {
          const { min, max } = holdRange(type, mediaAsset);
          event.clipHold = Math.max(min, Math.min(max, saved.seconds));
        }
      }
      const savedMix = draft.clipMixes.get(lineNumber);
      if (mediaAsset && savedMix?.assetId === text && savedClipTypeMatches(savedMix.type, type)) event.mix = savedMix.mix;
      const isMessage = type === "message" || type === "privateMessage";
      const parts = expression ? [{ text: emojiComposer.symbol(expression), emoji: expression }]
        : isMessage ? emojiComposer.split(text, emojiLookup) : [];
      if (parts.some(part => part.emoji)) {
        event.emojiParts = parts;
        event.caption = parts.map(part => part.emoji?.src ? `[${part.emoji.name}]` : part.text).join("");
        for (const { emoji } of parts) if (emoji && !emojiLookup.has(emoji.id)) extraEmoji.set(emoji.id, emoji);
      }
      if (appearance) event.appearance = appearance;
      if (appearance === "sticker") {
        const asset = mediaAsset ?? assets.get(text);
        const src = asset?.src || asset?.data;
        if (src) event.stickerPack = { id: asset.id, name: asset.name, src, line: lineNumber };
      }
      events.push(event);
      steps.push(event);
      lineEvents.set(lineNumber, event);
      if (type === "video" || type === "image" && !appearance) attachments.set(attachmentKey(speaker, type, text), event);
      if (Object.hasOwn(MEDIA_GROUPS, type) && type !== "video") audioEvents.push(event);
      if (type === "message" || type === "sticker" || type === "image" || type === "video" || type === "voice") {
        members.add(characterName(speaker));
      }
      return event;
    }

    function addMediaView(actionText, contact) {
      const action = actionText.match(MEDIA_CLICK);
      const attachment = action?.[2].match(SCRIPT_COMMAND);
      const kind = (attachment?.[1] || attachment?.[2])?.trim();
      const type = kind === "图片" ? "image" : kind === "视频" ? "video" : undefined;
      const id = attachment?.[3].trim();
      const sender = action?.[1].trim();
      if (!sender || !type || !id) {
        errors.push(contact
          ? `第 ${lineNumber} 行的私信查看动作请写成 [私信回复] 收件人：<action:click> 发送人：[图片] 素材ID，也可使用 [视频]。`
          : `第 ${lineNumber} 行的查看动作请写成 <action:click>发送人：[图片] 素材ID，也可使用 [视频]。`);
        return;
      }
      const target = attachments.get(attachmentKey(sender, type, id, contact));
      if (!target) {
        const where = contact ? `在与「${contact}」的私信里` : "";
        errors.push(`第 ${lineNumber} 行${where}找不到 ${sender} 之前发送的${kind}「${id}」。`);
        return;
      }
      const media = target.media ?? assets.get(id);
      const view = add("viewMedia", media.name, target.speaker);
      view.target = target;
      if (contact) view.privateContact = contact;
      const savedZoom = draft.pictureZooms.get(lineNumber);
      if (type === "image" && savedZoom?.id === id && savedZoom.speaker === target.speaker) view.zoom = savedZoom;
      views.push(view);
      return view;
    }

    function addPrivateMessage(contact, text, reply) {
      const markup = text.match(SCRIPT_COMMAND);
      const kind = (markup?.[1] || markup?.[2])?.trim();
      const id = markup?.[3].trim();
      const type = kind === "图片" ? "image" : kind === "表情包" ? "sticker" : MEDIA_COMMANDS.get(kind);
      const speaker = reply ? "我" : contact;
      if (["image", "sticker", "video", "voice"].includes(type) && (!id || IMAGE_ID.test(id))) {
        const category = type === "image" ? "images" : type === "sticker" ? "stickers" : type;
        const label = type === "sticker" ? "表情" : kind;
        const media = id && placementAsset(category, id, assets)?.media;
        const event = add("privateMessage", media ? id : `[${kind}]`, speaker, media || null,
          media && type === "sticker" ? "sticker" : "");
        event.privateAttachment = { type, label, ...(media ? { id } : {}) };
        if (reply) event.recipient = contact;
        event.caption = label;
        if (media && (type === "image" || type === "video")) attachments.set(attachmentKey(speaker, type, id, contact), event);
        if (media && type === "voice") audioEvents.push(event);
        if (id && !media) errors.push(`第 ${lineNumber} 行的私信${kind}「${id}」已不可用。`);
        return event;
      }
      const expression = kind === "表情" && id ? emojiComposer.expression(id, emojiLookup) : undefined;
      const body = emojiComposer.expressionSequence(text, emojiLookup) ?? (expression ? emojiComposer.symbol(expression) : text);
      const event = add("privateMessage", body, speaker);
      if (reply) event.recipient = contact;
      if ((kind === "表情" && !id) || event.emojiParts?.every((part) => part.emoji || !part.text.trim())) {
        event.privateAttachment = { type: "emoji", label: "表情" };
        event.caption = "表情";
      }
      return event;
    }

    function addNotificationAction(verb, value) {
      const action = NOTIFICATION_COMMANDS.get(verb);
      if (action === "click") {
        if (!notificationOpen) {
          errors.push(`第 ${lineNumber} 行点开通知前，请先写 [通知中心-开]。`);
          return;
        }
        const target = recentCenterMessages.get(value);
        if (!target) {
          errors.push(`第 ${lineNumber} 行点开「${value || "角色名"}」前，请先写 [通知中心-私信] ${value || "许川"}：消息内容。`);
          return;
        }
        const event = add("notificationAction", `查看${value}的私信`);
        event.action = action;
        event.target = target;
        notificationOpen = false;
        return;
      }
      if (value) {
        errors.push(`第 ${lineNumber} 行请单独写 [${verb}]。`);
        return;
      }
      const opening = action === "open";
      if (opening === notificationOpen) return;
      add("notificationAction", opening ? "下拉通知中心" : "收起通知中心").action = action;
      notificationOpen = opening;
    }

    for (const [index, raw] of lines.slice(0, MAX_LINES).entries()) {
      const original = raw.trim();
      if (!original) continue;
      lineNumber = index + 1;
      const isAction = ACTION_LINE.test(original);
      const dialogue = original.match(SCRIPT_DIALOGUE);
      const speaker = dialogue?.[1].trim();
      const hasSpeaker = isDialogueSpeaker(speaker, dialogue && original[dialogue[1].length]);
      let originalCommand = original.match(SCRIPT_COMMAND);
      if (!originalCommand && !isAction && hasSpeaker) {
        const attachment = dialogue[2].match(SCRIPT_COMMAND);
        const kind = (attachment?.[1] || attachment?.[2])?.trim();
        if ((kind === "图片" || kind === "视频") && IMAGE_ID.test(attachment[3].trim())) {
          actor = speaker;
          originalCommand = attachment;
        }
      }
      const verb = originalCommand && (originalCommand[1] || originalCommand[2]).trim();
      holdSuffix = !isAction && LEGACY_HOLD_COMMANDS.has(verb) ? original.match(CLIP_HOLD_SUFFIX) : null;
      const line = holdSuffix ? original.slice(0, holdSuffix.index) : original;
      const command = holdSuffix ? line.match(SCRIPT_COMMAND) : originalCommand;
      if (verb !== "停顿") pendingView = undefined;
      if (isAction) {
        pendingView = addMediaView(line);
        continue;
      }
      if (command) {
        const value = command[3].trim();
        if (verb === "群名") {
          group = value || group;
        } else if (verb === "人数") {
          const count = parseMemberCount(value);
          if (count === undefined) errors.push(`第 ${index + 1} 行的人数请填写整数或「自动」。`);
          else manualMemberCount = count;
        } else if (verb === "时间") {
          const match = value.match(/^(\d{1,2})[:：]([0-5]\d)$/);
          if (match && +match[1] < 24) {
            const valueTime = `${match[1].padStart(2, "0")}:${match[2]}`;
            if (events.length) add("time", valueTime);
            else {
              sceneTime = valueTime;
              openingTimeLine = lineNumber;
            }
          } else {
            errors.push(`第 ${index + 1} 行需要写成 [时间] 02:11。`);
          }
        } else if (verb === "清屏") {
          if (value) errors.push(`第 ${lineNumber} 行请单独写 [清屏]。`);
          else add("clearChat", "清屏");
        } else if (verb === "停顿") {
          const hold = value.match(SCRIPT_SECONDS);
          if (!hold || +hold[1] > 60) errors.push(`第 ${index + 1} 行的停顿请填写 0 到 60 秒。`);
          else if (pendingView) {
            const offset = pendingView.hold ?? 0;
            lineEvents.set(lineNumber, { view: pendingView, offset });
            pendingView.hold = offset + Number(hold[1]);
          } else {
            const pause = { type: "pause", duration: Number(hold[1]) };
            steps.push(pause);
            lineEvents.set(lineNumber, pause);
          }
        } else if (verb === "时间分隔") {
          if (value) add("timestamp", value);
        } else if (verb === "私信" || verb === "私信回复" || verb === "通知中心-私信") {
          const direct = value.match(/^([^:：]{1,48})[:：]\s*(.+)$/);
          const contact = direct?.[1].trim();
          const text = direct?.[2].trim();
          const reply = verb === "私信回复";
          if (!contact || isOwn(contact) || !text) {
            errors.push(`第 ${lineNumber} 行的${verb}请写成 [${verb}] ${reply ? "收件人：回复内容" : "角色名：消息内容"}。`);
          } else {
            const actionText = text.startsWith("\\<action:") ? text.slice(1) : text;
            if (reply && ACTION_LINE.test(actionText)) pendingView = addMediaView(actionText, contact);
            else {
              const message = addPrivateMessage(contact, text, reply);
              if (verb === "通知中心-私信") {
                message.notificationCenter = true;
                recentCenterMessages.set(contact, message);
              }
            }
          }
        } else if (NOTIFICATION_COMMANDS.has(verb)) {
          addNotificationAction(verb, value);
        } else if (verb === "系统" || verb === "通知") {
          if (value) add("system", value);
        } else if (verb === "表情") {
          const sequence = emojiComposer.expressionSequence(line, emojiLookup);
          if (sequence) {
            add("message", sequence, actor);
            continue;
          }
          const expression = emojiComposer.expression(value, emojiLookup);
          if (expression && assets.get(expression.id)?.kind === "expression") add("image", expression.id, actor, null, "expression", expression);
          else if (expression) add("sticker", expression.id, actor, null, "", expression);
          else if (value) {
            const parts = emojiComposer.split(value, emojiLookup);
            add(parts.length > 1 && parts.every(part => part.emoji) ? "message" : "sticker", value, actor);
          }
        } else if (verb === "表情包") {
          const asset = assets.get(value);
          if (asset?.kind === "sticker" || asset?.category === "stickers") add("image", value, actor, null, "sticker");
          else if (value) errors.push(`第 ${index + 1} 行的表情包已不可用，请从素材库重新插入。`);
        } else if (verb === "图片") {
          if (assets.has(value)) add("image", value, actor);
          else if (value) errors.push(`第 ${index + 1} 行的图片已不可用，请从素材区重新插入。`);
        } else if (MEDIA_COMMANDS.has(verb)) {
          const type = MEDIA_COMMANDS.get(verb);
          const asset = lookupMedia(value);
          const track = mediaTrack(asset);
          if (value === "停止" && MEDIA_GROUPS[type].loop) add(type, value);
          else if (track === type || type === "bgm" && track === "song") add(track, value, actor, asset);
          else if (value) errors.push(`第 ${index + 1} 行的${MEDIA_GROUPS[type].label}已不可用，请从素材库重新插入。`);
        } else {
          add("message", line, "我");
          actor = "我";
        }
        continue;
      }

      if (hasSpeaker) {
        actor = speaker;
        if (dialogue[2]) add("message", emojiComposer.expressionSequence(dialogue[2], emojiLookup) ?? dialogue[2], actor);
      } else {
        actor = "我";
        add("message", line, actor);
      }
    }
    if (lines.length > MAX_LINES) errors.push(`预览会显示前 ${MAX_LINES} 行。`);
    const placed = compilePlacements(assets);
    const hasOpeningTime = openingTimeLine !== undefined;
    const schedule = events.length || placed.end || hasOpeningTime
      ? scheduleScript(steps, placed.end, hasOpeningTime, errors) : { duration: 0, compositions: [], soundCues: [], replyWindows: [] };
    if (openingTimeLine !== undefined) {
      const openingTime = { type: "time", text: sceneTime, at: 0, line: openingTimeLine };
      events.unshift(openingTime);
      lineEvents.set(openingTimeLine, openingTime);
    }
    for (const view of views) {
      if (!view.skipped && view.savedViewHold && view.savedViewHold.baseline !== view.authoredHold) draft.clipHolds.delete(view.line);
    }
    if (placed.events.length) {
      for (const event of placed.events) {
        events.push(event);
        if (AUDIO_FILTERS.has(event.type)) audioEvents.push(event);
        if (event.type === "image" || event.type === "voice" || event.type === "video") members.add(event.speaker);
      }
      events.sort((left, right) => left.at - right.at);
      audioEvents.sort((left, right) => left.at - right.at);
    }
    const playableEvents = events.filter(event => !event.skipped);
    const clears = [];
    for (const [index, event] of playableEvents.entries()) {
      if (event.type !== "clearChat") continue;
      if (!event.privateContact) event.nextGroupIndex = index + 1;
      clears.push(event);
    }
    const phoneHistory = window.MujianPhoneSurfaces.history(playableEvents, sceneTime, characterName, isOwn);
    const avatarCharacters = [...new Set([...members, ...events
      .filter(event => event.type === "privateMessage").map(event => event.recipient ?? event.speaker)])];
    const notificationActions = events.filter(event => event.type === "notificationAction");
    return { group, sceneTime, events: playableEvents, audioEvents, views: views.filter(view => !view.skipped), clears,
      notificationActions, fullscreenPictures: placed.pictures, lineEvents, assets, phoneHistory, emojiList, emojiLookup, extraEmoji: [...extraEmoji.values()], errors,
      characters: [...members], avatarCharacters, members: manualMemberCount ?? members.size, manualMemberCount, lines: lines.length,
      ...schedule };
  }

  function defaultAvatarId(name, library = draft.avatarLibrary) {
    if (!DEFAULT_AVATAR_IDS.length) return undefined;
    let hash = 2_166_136_261;
    for (const character of name.normalize("NFC")) {
      hash = Math.imul(hash ^ character.codePointAt(0), 16_777_619);
    }
    const start = (hash >>> 0) % DEFAULT_AVATAR_IDS.length;
    for (let offset = 0; offset < DEFAULT_AVATAR_IDS.length; offset++) {
      const id = DEFAULT_AVATAR_IDS[(start + offset) % DEFAULT_AVATAR_IDS.length];
      if (!library.stock.get(id)?.hidden) return id;
    }
  }

  function resolvedAvatar(name) {
    const saved = draft.avatars.get(name);
    if (saved && (!AVATAR_ID.test(saved) || AVATAR_LIBRARY.has(saved))) return saved;
    return defaultAvatarId(name);
  }

  function avatarIdentity(name) {
    const value = resolvedAvatar(name);
    const src = value && (AVATAR_ID.test(value) ? AVATAR_LIBRARY.get(value) : value);
    return { src, label: [...name][0] || "?" };
  }

  function groupAvatarIdentity(name) {
    const value = draft.groupAvatar;
    const src = value && (AVATAR_ID.test(value) ? AVATAR_LIBRARY.get(value) : value);
    return src ? { src, label: Array.from(name)[0] } : undefined;
  }

  function drawAvatar(button, name) {
    const { src, label } = avatarIdentity(name);
    if (!src) {
      button.textContent = label;
      return;
    }
    const image = node("img", "chat-avatar-image");
    image.alt = "";
    image.draggable = false;
    image.decoding = "async";
    image.addEventListener("error", () => {
      if (image.parentNode === button) button.textContent = label;
    }, { once: true });
    button.replaceChildren(image);
    image.src = src;
  }

  function drawEvent(event, assets, trackAttachment = true) {
    if (event.type === "system" || event.type === "timestamp" || event.type === "time") {
      return chatRenderer.renderCenter(event.text, event.type === "system" ? "system" : "timestamp");
    }
    const displayName = characterName(event.speaker);
    const speaker = event.speaker;
    const own = isOwn(speaker);
    const info = { displayName, speaker, own };
    const kind = attachmentKind(event);
    const privateMedia = event.privateAttachment?.id ? event.media : undefined;
    if ((event.type === "image" && event.appearance !== "expression") || privateMedia && (kind === "image" || kind === "sticker")) {
      const asset = privateMedia ?? assets.get(event.text);
      const sticker = event.appearance === "sticker" || event.privateAttachment?.type === "sticker";
      const imageClass = sticker ? "chat-pack-image" : "chat-image";
      Object.assign(info, { kind: "image", name: asset.name, src: asset.src || asset.data, imageClass, clickable: !sticker });
    } else if (kind === "voice" && event.media) {
      Object.assign(info, { kind: "voice", name: event.media.name, duration: Math.ceil(event.clipDuration ?? event.media.duration) });
    } else if (kind === "video" && event.media) {
      Object.assign(info, { kind: "video", name: event.media.name, src: event.media.src, imageClass: "chat-video", clickable: true });
    } else {
      const children = event.emojiParts ?? [{ text: event.text }];
      Object.assign(info, { kind: "text", textContent: [{ type: "paragraph", children }] });
    }
    const row = chatRenderer.renderMessage(info);
    drawAvatar(row.querySelector(".chat-avatar"), displayName);
    if (event.appearance === "sticker") {
      const { line, text: id } = event;
      const saved = draft.stickerSizes.get(line);
      const size = saved?.id === id && saved.speaker === displayName ? saved : undefined;
      const canResize = Number.isInteger(line) ? () => !running && !videoExport && timeline.lineEvents.get(line) === event : undefined;
      window.MujianStickerResize.attach(row, {
        screen: phoneScreen, size, canResize,
        onResize: canResize && ((next) => {
          if (!canResize() || !row.isConnected || !validStickerSize(next)) return false;
          draft.stickerSizes.set(line, { id, speaker: displayName, width: next.width, height: next.height });
          queueSave();
          flush();
        }),
      });
    }
    const attachment = row.querySelector("[data-chat-attachment]");
    if (attachment) {
      if (kind === "video") {
        const duration = node("span", "chat-video-duration", clock(Math.ceil(event.media.duration)));
        duration.setAttribute("aria-hidden", "true");
        attachment.append(duration);
      }
      if (trackAttachment) attachmentButtons.set(event, attachment);
      attachmentForButton.set(attachment, event);
    }
    return row;
  }

  function attachmentPreview(event, key = event) {
    const asset = event.media ?? timeline.assets.get(event.text);
    return { key, kind: attachmentKind(event), src: asset.src || asset.data, label: asset.name, volume: MEDIA_GROUPS.video.gain };
  }

  function setPressedAttachment(button) {
    if (button === pressedAttachment) return;
    if (pressedAttachment) delete pressedAttachment.dataset.mediaTap;
    pressedAttachment = button;
    if (button) button.dataset.mediaTap = "true";
  }

  function clearAttachmentSearch() {
    attachmentSearch?.log.removeAttribute("data-attachment-search");
    attachmentSearch = undefined;
  }

  function scrollToScriptedAttachment(view, button) {
    const log = button?.closest(".chat-messages");
    if (!log?.clientHeight) {
      clearAttachmentSearch();
      return view.tapAt;
    }
    if (attachmentSearch?.button === button && !attachmentSearch.offscreen) return view.tapAt;
    const area = log.getBoundingClientRect();
    const bounds = button.getBoundingClientRect();
    if (attachmentSearch?.button !== button) {
      clearAttachmentSearch();
      const offscreen = bounds.top < area.top - 1 || bounds.bottom > area.bottom + 1;
      attachmentSearch = { button, log, from: log.scrollTop, offscreen };
      if (offscreen) log.setAttribute("data-attachment-search", "");
    }
    if (!attachmentSearch.offscreen) return view.tapAt;

    // Use the playback position so pausing, seeking and exporting show the same part of the swipe.
    const tapAt = view.tapAt > view.at ? view.tapAt : view.at + MEDIA_PRESS_TIME * 0.6;
    const progress = Math.min(1, (time - view.at) / (tapAt - view.at));
    const limit = Math.max(0, log.scrollHeight - log.clientHeight);
    const attachmentTop = log.scrollTop + bounds.top - area.top;
    const target = Math.max(0, Math.min(limit, attachmentTop - Math.max(0, (log.clientHeight - bounds.height) / 2)));
    const start = Math.min(attachmentSearch.from, limit);
    const swipes = view.tapAt > view.at && Math.abs(target - start) > log.clientHeight * 1.75 ? 2 : 1;
    const step = progress * swipes;
    const complete = Math.floor(step);
    const stroke = step - complete;
    const eased = (complete + stroke * stroke * (3 - 2 * stroke)) / swipes;
    const position = start + (target - start) * eased;
    if (Math.abs(log.scrollTop - position) >= 0.5) log.scrollTop = position;
    return tapAt;
  }

  function zoomPlayback(view, zoom) {
    if (!zoom) return;
    const hold = view.at + view.duration - view.openAt;
    const endHold = zoom.returnToFit ? Math.min(0.5, hold * 0.15) : 0;
    const minPhase = Math.min(0.1, hold / 4);
    const offset = Math.min(zoom.offset, hold - endHold - minPhase * (zoom.returnToFit ? 2 : 1));
    const available = hold - endHold - offset;
    const duration = Math.min(zoom.duration, zoom.returnToFit ? available / 2 : available);
    if (!zoom.returnToFit) return { ...zoom, offset, duration };
    return { ...zoom, offset, duration, returnAt: hold - endHold - duration, returnDuration: duration };
  }

  function currentPictureView() {
    if (mediaViewer.isManual) return manualPictureView;
    if (activeView && attachmentKind(activeView.target) === "image" && activeView !== dismissedView && time >= activeView.openAt) return activeView;
  }

  function updateZoomAvailability() {
    const view = currentPictureView();
    zoomEditor.setAvailable(Boolean(view && !running));
    if (editingPictureView && editingPictureView !== view) closeZoomEditor();
  }

  function closeZoomEditor() {
    if (!editingPictureView) return;
    editingPictureView = undefined;
    mediaViewer.setZoomSelection(null);
    zoomEditor.close();
  }

  function editPictureZoom() {
    const view = currentPictureView();
    if (!view || running) return;
    if (mediaViewer.isManual) {
      manualPictureView = undefined;
      mediaViewer.close();
    }
    time = view.openAt;
    dismissedView = undefined;
    draw(true, true);
    const hold = view.at + view.duration - view.openAt;
    const settings = view.zoom ?? {
      scale: 2, offset: Math.min(0.7, hold * 0.3),
      duration: Math.min(0.3, hold * 0.25), returnToFit: true,
    };
    editingPictureView = view;
    mediaViewer.setZoomSelection((point) => zoomEditor.setPoint(point));
    zoomEditor.show({ settings, maxTime: hold, hasSaved: Boolean(view.zoom) });
  }

  function cancelPictureZoom() {
    closeZoomEditor();
    syncMediaViewer(true, false);
  }

  function savePictureZoom(settings) {
    const view = editingPictureView;
    if (!view) return;
    if (settings) {
      view.zoom = { ...settings, id: view.target.text, speaker: view.target.speaker };
      draft.pictureZooms.set(view.line, view.zoom);
    } else {
      view.zoom = undefined;
      draft.pictureZooms.delete(view.line);
    }
    closeZoomEditor();
    const effect = zoomPlayback(view, view.zoom);
    time = effect ? Math.min(view.at + view.duration - 0.001, view.openAt + effect.offset + effect.duration) : view.openAt;
    draw(true, true);
    queueSave();
    flush();
  }

  function syncMediaViewer(seek = false, follow = true) {
    if (!timeline || mediaViewer.isManual) return;
    const view = timeline.views.find(event => time >= event.at && time < event.at + event.duration);
    const button = view && (view.privateContact ? phoneSurfaces.attachmentButton(view.target) : attachmentButtons.get(view.target));
    if (view !== activeView) {
      const scrolled = attachmentSearch?.offscreen;
      clearAttachmentSearch();
      setPressedAttachment(undefined);
      if (!view && activeView && !scrolled && !activeView.privateContact && follow) {
        messages.scrollTop = messages.scrollHeight;
      }
      activeView = view;
      dismissedView = undefined;
    }

    const pressing = view && time < view.openAt;
    const tapAt = view && view !== dismissedView ? scrollToScriptedAttachment(view, button) : undefined;
    setPressedAttachment(pressing && time >= tapAt ? button : undefined);
    if (!view || pressing || view === dismissedView) {
      mediaViewer.render(null);
      phoneSurfaces.setMediaAttachment(undefined);
      updateZoomAvailability();
      return;
    }
    updateZoomAvailability();
    phoneSurfaces.setMediaAttachment(view.target);
    mediaViewer.render({
      ...attachmentPreview(view.target, view), elapsed: time - view.openAt, playing: running, seek,
      zoom: zoomPlayback(view, view.zoom),
    });
  }

  function typingStepIndex(steps, elapsed, end = "end") {
    let first = 0;
    let last = steps.length;
    while (first < last) {
      const middle = (first + last) >>> 1;
      if (steps[middle][end] <= elapsed) first = middle + 1;
      else last = middle;
    }
    return first;
  }

  function keyboardInput(typing, text, prefix = "") {
    const { inputAt, speed, steps } = typing;
    const elapsed = (time - inputAt) * speed;
    const index = typingStepIndex(steps, elapsed);
    const step = steps[index];
    if (!step) return { ...IDLE_TYPING, phase: "typing", progress: 1, text: prefix + text };
    const previous = steps[index - 1];
    const start = previous?.end ?? 0;
    const keyProgress = (elapsed - start) / (step.end - start) * step.keys.length;
    const keyIndex = Math.floor(keyProgress);
    return {
      phase: "typing", progress: 1,
      text: prefix + text.slice(0, previous?.textEnd ?? 0),
      candidate: step.pinyin.slice(0, keyIndex + 1),
      key: keyProgress - keyIndex < 0.7 ? step.keys[keyIndex] ?? "" : "",
    };
  }

  function emojiPlayback(pending, sent) {
    if (pending?.emojiComposition && time >= pending.typingStart) {
      const stages = pending.emojiComposition.stages;
      const stage = stages[typingStepIndex(stages, time)];
      const { kind, start, end, text, emoji, emojiTab, before } = stage;
      const ratio = (time - start) / (end - start);
      const base = { ...IDLE_TYPING, text: before !== undefined && ratio < 0.42 ? before : text };
      if (kind === "keyboard-opening") return { ...base, phase: "opening", progress: ratio };
      if (kind === "keyboard-typing") return keyboardInput(stage.typing, stage.part.text, text);
      if (kind === "keyboard-ready" || kind === "keyboard-sending") {
        return { ...base, phase: kind === "keyboard-sending" ? "sending" : "typing", progress: 1 };
      }
      const emojiPhase = kind === "emoji-toggle" ? "toggling" : kind.slice("emoji-".length);
      return { ...base, emojiPhase, emoji, emojiTab, canSend: Boolean(base.text),
        emojiProgress: emojiPhase === "toggling" ? 0 : emojiPhase === "opening" ? ratio : 1,
        ...(stage.fromKeyboard ? { phase: "typing", progress: 1 - ratio } : {}),
      };
    }
    if (sent?.emojiComposition) {
      const closing = (time - sent.at - KEYBOARD_HOLD_TIME) / KEYBOARD_CLOSE_TIME;
      if (closing < 1) {
        const remaining = 1 - Math.max(0, closing);
        return sent.emojiComposition.sheet === "emoji"
          ? { ...IDLE_TYPING, emojiPhase: "settled", emojiProgress: remaining, emoji: sent.emojiComposition.lastEmoji,
            emojiTab: sent.emojiComposition.emojiTab }
          : { ...IDLE_TYPING, phase: "settled", progress: remaining };
      }
    }
    return IDLE_TYPING;
  }

  function typingState(pending, sent) {
    if (manualEmoji) {
      const { tab } = manualEmoji;
      const items = tab === "expressions" ? manualEmoji.items : [];
      return { ...IDLE_TYPING, emojiPhase: "manual", emojiProgress: 1, emojiTab: tab, emoji: items.at(-1),
        canSend: items.length > 0, text: items.map(emojiComposer.symbol).join("") };
    }
    if (sent?.keepKeyboard && time < pending.typingStart) {
      return { ...IDLE_TYPING, phase: "settled", progress: 1 };
    }
    if (pending?.typing && time >= pending.typingStart) {
      const { inputAt, sendAt } = pending.typing;
      if (time < inputAt) {
        return { ...IDLE_TYPING, phase: "opening", progress: (time - pending.typingStart) / KEYBOARD_OPEN_TIME };
      }
      if (time >= sendAt) {
        return { ...IDLE_TYPING, phase: "sending", progress: 1, text: pending.text };
      }
      return keyboardInput(pending.typing, pending.text);
    }
    const emojiState = emojiPlayback(pending, sent);
    if (emojiState !== IDLE_TYPING) return emojiState;
    if (sent?.typing) {
      const closing = (time - sent.at - KEYBOARD_HOLD_TIME) / KEYBOARD_CLOSE_TIME;
      if (closing < 1) return { ...IDLE_TYPING, phase: "settled", progress: 1 - Math.max(0, closing) };
    }
    return IDLE_TYPING;
  }

  function showTyping(state) {
    if (!typingKeyboard || !typingText) return;
    const phaseChanged = state.phase !== renderedTyping.phase;
    if (phaseChanged) {
      typingKeyboard.hidden = !state.phase;
      if (state.phase) phoneScreen.dataset.typingPhase = state.phase;
      else delete phoneScreen.dataset.typingPhase;
    }
    if (phaseChanged || state.progress !== renderedTyping.progress) {
      phoneScreen.style.setProperty("--phone-keyboard-progress", state.progress.toFixed(3));
    }
    if (state.text !== renderedTyping.text || timeline !== renderedTimeline && state.text) {
      if (state.text.includes("[表情")) typingText.replaceChildren(...emojiComposer.content(emojiComposer.split(state.text, timeline.emojiLookup)));
      else typingText.textContent = state.text;
    }
    if (typingCandidate && state.candidate !== renderedTyping.candidate) typingCandidate.textContent = state.candidate;
    if (state.key !== renderedTyping.key) {
      typingKeys.get(renderedTyping.key)?.classList.remove("is-key-pressed");
      typingKeys.get(state.key)?.classList.add("is-key-pressed");
    }
    emojiComposer.draw(state);
    renderedTyping = state;
  }

  function draw(follow = true, mediaSeek = false) {
    const limit = timeline.events.findIndex((event) => event.at > time);
    const count = limit < 0 ? timeline.events.length : limit;
    if (renderedTimeline !== timeline || renderedCount !== count) {
      const marker = timeline.events.findLast((event, index) => index < count && event.type === "time");
      phoneTime.textContent = marker?.text ?? timeline.sceneTime;
    }
    const typingIndex = typingStepIndex(timeline.compositions, time, "at");
    const pending = timeline.compositions[typingIndex];
    const lastSent = timeline.compositions[typingIndex - 1];
    const clear = timeline.clears.findLast(event => event.at <= time);
    const clearsComposer = lastSent && clear && lastSent.at <= clear.at;
    const sent = clearsComposer || lastSent?.replyWindow && time >= lastSent.replyWindow.end ? undefined : lastSent;
    const typing = typingState(pending, sent);
    const composing = pending && time >= pending.typingStart ? pending : sent;
    const typingContact = typing.phase || typing.emojiPhase ? manualEmoji?.contact ?? composing?.recipient ?? "" : undefined;
    phoneSurfaces.update(timeline, time, count, mediaSeek, typingContact);
    const visibleContact = phoneSurfaces.composerContact();
    if (manualEmoji && visibleContact !== manualEmoji.contact) manualEmoji = undefined;
    const first = timeline.clears.findLast(event => event.nextGroupIndex && event.at <= time)?.nextGroupIndex ?? 0;
    drawChat(follow, typingContact === visibleContact ? typing : IDLE_TYPING, first, count);
    syncMediaViewer(mediaSeek, follow);
    fullscreenPictures.render(timeline.fullscreenPictures, time);
    if (!running) drawMusicIndicator();
  }

  function drawChat(follow, typing, first, count) {
    if (draggingProgress === undefined) progress.value = String(time);
    progress.setAttribute("aria-valuetext", clock(time));
    const percent = timeline.duration ? (time / timeline.duration) * 100 : 0;
    progress.style.setProperty("--progress", `${percent}%`);
    currentTime.textContent = clock(time);
    window.MujianTimeline?.setTime(time);
    const samePage = renderedTimeline === timeline && first === renderedFirst;
    const sameRows = samePage && renderedCount === count;
    const composerResizes = typing.progress !== renderedTyping.progress || typing.text !== renderedTyping.text ||
      Boolean(typing.phase) !== Boolean(renderedTyping.phase) || typing.emojiProgress !== renderedTyping.emojiProgress;
    if (sameRows && !composerResizes) {
      showTyping(typing);
      return;
    }

    const previous = messages.scrollTop;
    const pinned = messages.scrollHeight - messages.clientHeight - previous < 30;
    showTyping(typing);
    if (sameRows) {
      messages.scrollTop = follow || pinned ? messages.scrollHeight : previous;
      return;
    }
    const memberLabel = `（${timeline.members}人）`;
    groupName.textContent = timeline.group;
    groupMeta.textContent = memberLabel;
    groupMeta.setAttribute("aria-label", `修改群人数，当前 ${timeline.members} 人`);
    groupRoom.dataset.memberLabel = memberLabel;
    const appendOnly = samePage && renderedCount >= first && renderedCount <= count;
    if (!appendOnly) attachmentButtons.clear();
    const fragment = document.createDocumentFragment();
    for (const event of timeline.events.slice(appendOnly ? renderedCount : first, count)) {
      if (showsInGroupChat(event)) fragment.append(drawEvent(event, timeline.assets));
    }
    if (!fragment.childNodes.length && !timeline.events.length) {
      fragment.append(node("div", "chat-empty", "在剧本区写下一条消息"));
    }
    const rowsChanged = !appendOnly || fragment.hasChildNodes();
    if (appendOnly) messageRows.append(fragment);
    else messageRows.replaceChildren(fragment);
    if (rowsChanged || composerResizes) messages.scrollTop = follow || pinned ? messages.scrollHeight : previous;
    renderedTimeline = timeline;
    renderedFirst = first;
    renderedCount = count;
  }

  function releaseAudioTrack({ element, pulse, disconnectExportAudio }) {
    element.pause();
    disconnectExportAudio?.();
    element.removeAttribute("src");
    element.remove();
    if (pulse) URL.revokeObjectURL(pulse.src);
  }

  function seekMedia(element, offset, duration, loop = false) {
    const target = loop ? offset % duration : Math.min(offset, duration);
    if (element.readyState === HTMLMediaElement.HAVE_NOTHING) {
      element.onloadedmetadata = () => {
        element.onloadedmetadata = null;
        if (element.isConnected) seekMedia(element, offset, duration, loop);
      };
      return;
    }
    try {
      if (Math.abs(element.currentTime - target) > 0.04) element.currentTime = target;
    } catch {
      // An unloaded media element can be positioned when its metadata is ready.
      element.addEventListener("loadedmetadata", () => {
        if (element.isConnected) element.currentTime = target;
      }, { once: true });
    }
  }

  function isAudioActive(event) {
    return event?.media && event.at <= time && time - event.at < event.clipDuration;
  }

  function drawMusicIndicator() {
    const clip = timeline?.audioEvents.findLast((event) => event.type === "song" && isAudioActive(event));
    const track = running && clip ? playingAudio.get(clip.placementId ? clip : clip.type) : undefined;
    if (!track) musicSignal.reset();
    if (!clip) {
      if (!phoneMusic.hidden) {
        phoneMusic.hidden = true;
        phoneStatus.removeAttribute("aria-description");
      }
      return;
    }

    if (phoneMusic.hidden) phoneMusic.hidden = false;
    const description = `歌曲：${clip.media.name}`;
    if (phoneStatus.getAttribute("aria-description") !== description) {
      phoneStatus.setAttribute("aria-description", description);
    }
    const signalLevels = track ? musicSignal.sample(track.element) : undefined;
    const levels = signalLevels ?? idleMusicLevels;
    for (const [index, bar] of musicBars.entries()) {
      const level = levels[index].toFixed(2);
      if (bar.style.getPropertyValue("--music-level") !== level) bar.style.setProperty("--music-level", level);
    }
  }

  function prepareMusicSignal() {
    if (timeline.audioEvents.some((event) => event.type === "song" && event.media)) musicSignal.prepare();
  }

  function heartbeatBpm(event) {
    return event?.media?.id === heartbeatAudio.assetId ? event.mix?.bpm ?? heartbeatAudio.defaultBpm : undefined;
  }

  function preparePlayback() {
    const tasks = [];
    if (timeline.soundCues.length) tasks.push(messageAudio.prepare(timeline.soundCues));
    if (timeline.audioEvents.some((event) => event.media?.id === heartbeatAudio.assetId)) tasks.push(heartbeatAudio.prepare());
    if (timeline.fullscreenPictures.length) tasks.push(fullscreenMedia.prepare(timeline.fullscreenPictures));
    return tasks.length ? Promise.all(tasks) : undefined;
  }

  function syncSound(seek = false) {
    const desired = new Map();
    let duck = false;
    for (const event of timeline.audioEvents) {
      if (event.at > time) break;
      const type = attachmentKind(event);
      const loop = MEDIA_GROUPS[type].loop;
      if (loop && !event.placementId) {
        if (isAudioActive(event)) desired.set(type, event);
        else desired.delete(type);
      } else if (isAudioActive(event)) {
        desired.set(event, event);
        duck ||= !loop && draft.audioLevels[type] > 0 && (event.mix?.volume ?? 1) > 0;
      }
    }
    for (const [key, track] of playingAudio) {
      const event = desired.get(key);
      if (event === track.event && heartbeatBpm(event) === track.bpm) continue;
      releaseAudioTrack(track);
      playingAudio.delete(key);
    }
    for (const [key, event] of desired) {
      const type = attachmentKind(event);
      const group = MEDIA_GROUPS[type];
      const gain = draft.audioLevels[type] * (group.loop && duck ? 0.48 : 1) *
        clipGain(event.mix, time - event.at, event.clipDuration);
      let track = playingAudio.get(key);
      if (!track) {
        const bpm = heartbeatBpm(event);
        const pulse = bpm === undefined ? undefined : heartbeatAudio.createLoop(bpm, event.clipDuration);
        if (bpm !== undefined && bpm !== heartbeatAudio.defaultBpm && !pulse) continue;
        const element = node("audio");
        element.hidden = true;
        element.dataset.timelineTrack = type;
        element.src = pulse?.src ?? event.media.src;
        element.loop = Boolean(group.loop);
        element.volume = gain;
        document.body.append(element);
        const disconnectExportAudio = videoExport?.audioCapture?.connect(element);
        track = { element, event, bpm, pulse, sourceDuration: pulse?.duration ?? event.media.duration, disconnectExportAudio };
        playingAudio.set(key, track);
        seekMedia(element, time - event.at, track.sourceDuration, group.loop);
        element.play().catch(() => {});
      } else {
        if (track.element.volume !== gain) track.element.volume = gain;
        if (seek) {
          seekMedia(track.element, time - event.at, track.sourceDuration, group.loop);
          if (track.element.paused && !track.element.ended) track.element.play().catch(() => {});
        }
      }
    }
  }

  function syncPlayback(seek = false) {
    if (!running) return;
    syncSound(seek);
    messageAudio.sync(timeline.soundCues, time, seek);
    drawMusicIndicator();
  }

  function openDefaultSounds() {
    if (videoExport) return;
    const selected = new Set(Object.values(draft.messageSounds).map(({ assetId }) => assetId));
    const assets = [...STOCK_MEDIA.values(), ...userMedia.values()].filter(({ category, id }) =>
      category === "sfx" && (STOCK_MEDIA.has(id) ? !draft.hiddenStockAudio.has(id) || selected.has(id) : draft.media.includes(id)));
    defaultsEditor.open(draft.messageSounds, assets, (settings) => {
      draft.messageSounds = readMessageSounds(settings);
      const wasRunning = running;
      applyScript(false, false, time);
      if (wasRunning && time < timeline.duration - 0.03) toggle();
      queueSave();
      flush();
    });
  }

  function setAudioLevel(category, level) {
    if (!AUDIO_FILTERS.has(category) || !Number.isFinite(level) || level < 0 || level > 1 ||
        draft.audioLevels[category] === level) return;
    draft.audioLevels[category] = level;
    if (category === "sfx") messageAudio.setVolume(level);
    if (audition?.asset.category === category) audition.element.volume = level;
    syncPlayback();
    queueSave();
  }

  function setPlaying(state) {
    running = state;
    phoneScreen.toggleAttribute("data-sticker-editing", !state && !videoExport);
    playButton.dataset.playing = String(state);
    playButton.setAttribute("aria-pressed", String(state));
    playButton.setAttribute("aria-label", state ? "暂停预览" : "播放预览");
    playButton.title = state ? "暂停预览（空格）" : "播放预览（空格）";
    const label = playButton.querySelector("[data-play-label]");
    if (label) label.textContent = state ? "暂停" : "播放";
    const playIcon = playButton.querySelector("[data-play-icon]");
    if (playIcon) playIcon.hidden = state;
    const pauseIcon = playButton.querySelector("[data-pause-icon]");
    if (pauseIcon) pauseIcon.hidden = !state;
    if (!state) {
      playbackGeneration++;
      messageAudio.stop();
      window.cancelAnimationFrame(animation);
      for (const track of playingAudio.values()) releaseAudioTrack(track);
      playingAudio.clear();
      syncMediaViewer(true, false);
      drawMusicIndicator();
    }
  }

  function tick(now) {
    if (!running) return;
    time = Math.min(Math.max(time, (now - playbackStart) / 1000), timeline.duration);
    draw();
    syncPlayback();
    if (videoExport?.phase === "recording" && videoExport.displayedSecond !== Math.floor(time)) {
      videoExport.displayedSecond = Math.floor(time);
      showVideoExportStatus(`正在导出高清 MP4 ${clock(time)} / ${clock(timeline.duration)} · 请保持此标签页可见`);
    }
    if (time >= timeline.duration) {
      setPlaying(false);
      if (videoExport?.phase === "recording") finishVideoExport(videoExport);
    } else animation = window.requestAnimationFrame(tick);
  }

  function toggle() {
    if (running) {
      setPlaying(false);
      return;
    }
    if (!timeline.duration) return;
    const playbackReady = preparePlayback();
    prepareMusicSignal();
    closeZoomEditor();
    manualEmoji = undefined;
    if (mediaViewer.isManual) mediaViewer.close();
    manualPictureView = undefined;
    stopAudition();
    if (time >= timeline.duration - 0.03) time = 0;
    const generation = ++playbackGeneration;
    setPlaying(true);
    draw(true, true);
    function begin() {
      if (!running || generation !== playbackGeneration) return;
      playbackStart = performance.now() - time * 1000;
      syncPlayback(true);
      animation = window.requestAnimationFrame(tick);
    }
    if (playbackReady) void playbackReady.then(begin);
    else begin();
  }

  function applyScript(fullPreview = true, follow = true, previewTime = 0) {
    setPlaying(false);
    closeZoomEditor();
    mediaViewer.close();
    activeView = undefined;
    clearAttachmentSearch();
    dismissedView = undefined;
    manualPictureView = undefined;
    manualEmoji = undefined;
    locatedScriptLine = undefined;
    timeline = parse(editor.value);
    emojiComposer.catalogTiles(timeline.emojiList, timeline.extraEmoji);
    time = fullPreview ? timeline.duration : Math.min(previewTime, timeline.duration);
    progress.max = String(timeline.duration || 0.01);
    progress.disabled = !timeline.duration;
    playButton.disabled = !timeline.duration;
    restartButton.disabled = !timeline.duration;
    durationTime.textContent = clock(timeline.duration);
    lineCount.textContent = `${timeline.lines} 行`;
    window.MujianTimeline?.update(timeline);
    applyWallpaper();
    applyPhoneTheme();
    applyPhoneFontSize();
    typingSpeedControl.value = String(draft.typingSpeed);
    typingSpeedControl.setAttribute("aria-valuetext", `${draft.typingSpeed}倍`);
    typingSpeedValue.value = `${draft.typingSpeed.toFixed(1)}×`;
    audioMixer.setLevels(draft.audioLevels);
    messageAudio.setVolume(draft.audioLevels.sfx);
    if (assetTab === "avatars") updateAvatarSpeakers();
    syncGutter();
    setWarning();
    draw(follow);
  }

  function gutterSeekTime(line) {
    const event = timeline?.lineEvents.get(line);
    if (!event || !timeline.duration) return undefined;
    const { eventSeekTime } = window.MujianTimeline;
    if (event.view) {
      const time = eventSeekTime({ at: event.view.openAt + event.offset });
      return time < event.view.at + event.view.duration ? time : eventSeekTime(event.view);
    }
    return eventSeekTime(event);
  }

  function syncGutter() {
    if (!lineNumbers) return;
    if (!gutterMirror) {
      gutterMirror = node("div");
      gutterMirror.setAttribute("aria-hidden", "true");
      gutterMirror.style.cssText = "position:absolute;top:0;left:0;height:0;overflow:hidden;visibility:hidden;pointer-events:none;white-space:pre-wrap;overflow-wrap:break-word";
      editor.parentElement.append(gutterMirror);
    }
    const style = getComputedStyle(editor);
    const width = editor.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight);
    gutterWidth = editor.clientWidth;
    gutterMirror.style.width = Math.max(1, width) + "px";
    for (const key of ["fontFamily", "fontSize", "fontWeight", "fontStyle", "fontVariantNumeric",
      "lineHeight", "letterSpacing", "wordSpacing", "tabSize"]) {
      gutterMirror.style[key] = style[key];
    }
    const measured = editor.value.split(/\r\n|\r|\n/).slice(0, MAX_LINES)
      .map((line) => node("div", undefined, line || "\u00a0"));
    gutterMirror.replaceChildren(...measured);
    const margin = document.createDocumentFragment();
    const hadFocus = lineNumbers.contains(document.activeElement);
    let firstButton;
    let tabButton;
    for (const [index, line] of measured.entries()) {
      const number = index + 1;
      const seconds = gutterSeekTime(number);
      const counter = node(seconds === undefined ? "span" : "button", "line-number", String(number));
      if (seconds !== undefined) {
        counter.type = "button";
        counter.dataset.line = String(number);
        counter.dataset.seekTo = String(seconds);
        counter.title = `定位第 ${number} 行 · ${clock(seconds)}`;
        counter.setAttribute("aria-label", `定位第 ${number} 行，${clock(seconds)}`);
        if (number === locatedScriptLine) counter.setAttribute("aria-current", "location");
        counter.tabIndex = -1;
        firstButton ??= counter;
        if (number === gutterEntryLine) tabButton = counter;
      }
      counter.style.height = line.getBoundingClientRect().height + "px";
      margin.append(counter);
    }
    tabButton ??= firstButton;
    if (tabButton) tabButton.tabIndex = 0;
    lineNumbers.replaceChildren(margin);
    lineNumbers.scrollTop = editor.scrollTop;
    if (hadFocus) tabButton?.focus({ preventScroll: true });
  }

  function revealGutterLine(button) {
    const top = button.offsetTop;
    const bottom = top + Math.min(button.offsetHeight, editor.clientHeight);
    if (top < editor.scrollTop) editor.scrollTop = top;
    else if (bottom > editor.scrollTop + editor.clientHeight) editor.scrollTop = bottom - editor.clientHeight;
    lineNumbers.scrollTop = editor.scrollTop;
  }

  function locateScriptLine(button) {
    lineNumbers.querySelector("[aria-current='location']")?.removeAttribute("aria-current");
    locatedScriptLine = Number(button.dataset.line);
    button.setAttribute("aria-current", "location");
    revealGutterLine(button);
  }

  document.addEventListener("mujian:script-line", ({ detail }) => {
    if (!Number.isInteger(detail?.line)) return;
    const button = lineNumbers.querySelector(`button[data-line="${detail.line}"]`);
    if (!button) return;
    locateScriptLine(button);
    button.scrollIntoView({ block: "nearest", inline: "nearest" });
    lineNumbers.scrollTop = editor.scrollTop;
  });

  lineNumbers.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-line]");
    if (!button) return;
    locateScriptLine(button);
    window.MujianTimeline.seek(Number(button.dataset.seekTo), true);
  });

  lineNumbers.addEventListener("focusin", (event) => {
    const button = event.target.closest("button[data-line]");
    if (!button) return;
    const previous = lineNumbers.querySelector("button[tabindex='0']");
    if (previous && previous !== button) previous.tabIndex = -1;
    button.tabIndex = 0;
    gutterEntryLine = Number(button.dataset.line);
    if (button.matches(":focus-visible")) revealGutterLine(button);
  });

  lineNumbers.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || !["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
    const buttons = [...lineNumbers.querySelectorAll("button[data-line]")];
    const index = buttons.indexOf(event.target);
    if (index < 0) return;
    event.preventDefault();
    const next = event.key === "Home" ? buttons[0] : event.key === "End" ? buttons.at(-1)
      : buttons[index + (event.key === "ArrowUp" ? -1 : 1)];
    if (next) {
      revealGutterLine(next);
      next.focus({ preventScroll: true });
    }
  });

  function legacyClipHoldText(line) {
    const command = line.trim().match(SCRIPT_COMMAND);
    const verb = command && (command[1] || command[2]).trim();
    return LEGACY_HOLD_COMMANDS.has(verb) ? line.match(CLIP_HOLD_SUFFIX)?.[1]?.trim() : undefined;
  }

  function remapLineSettings(holds, script, edit, keepOnHoldChange = false) {
    if (!holds.size || draft.script === script) return holds;
    const oldLines = draft.script.split(/\r\n|\r|\n/);
    const newLines = script.split(/\r\n|\r|\n/);
    if (oldLines.length === newLines.length && oldLines.every((line, index) => line === newLines[index])) return holds;
    if (edit?.source !== oldLines.join("\n")) edit = undefined;
    if (edit?.replaceAll) return new Map();

    let first = 0;
    let oldEnd = oldLines.length;
    let newEnd = newLines.length;
    const prefixLimit = Math.min(oldEnd, newEnd, edit?.completePrefix ?? Infinity);
    while (first < prefixLimit && oldLines[first] === newLines[first]) first++;
    while (oldEnd > first && newEnd > first && oldLines[oldEnd - 1] === newLines[newEnd - 1]) {
      oldEnd--;
      newEnd--;
    }
    const keepEditedLine = oldEnd === first + 1 && newEnd === first + 1 && newLines[first].trim() &&
      (keepOnHoldChange || legacyClipHoldText(oldLines[first]) === legacyClipHoldText(newLines[first]));
    const updated = new Map();
    for (const [line, hold] of holds) {
      if (line <= first || keepEditedLine && line === first + 1) {
        updated.set(line, hold);
      } else if (line > oldEnd) {
        const shifted = line + newEnd - oldEnd;
        if (shifted <= MAX_LINES) updated.set(shifted, hold);
      }
    }
    return updated;
  }

  function input(script = editor.value, keepPlayback = false, edit) {
    if (script.length > MAX_SCRIPT) {
      script = script.slice(0, MAX_SCRIPT);
      editor.value = script;
    }
    draft.clipHolds = remapLineSettings(draft.clipHolds, script, edit);
    draft.clipMixes = remapLineSettings(draft.clipMixes, script, edit, true);
    draft.pictureZooms = remapLineSettings(draft.pictureZooms, script, edit);
    draft.stickerSizes = remapLineSettings(draft.stickerSizes, script, edit, true);
    draft.script = script;
    announcement = "";
    const wasRunning = running;
    applyScript(!keepPlayback, false, time);
    if (keepPlayback && wasRunning && time < timeline.duration - 0.03) toggle();
    queueSave();
  }

  function savePlacements(placements, previewTime = time) {
    const wasRunning = running;
    draft.placements = placements;
    applyScript(false, true, previewTime);
    if (wasRunning && time < timeline.duration - 0.03) toggle();
    queueSave();
    flush();
  }

  function placementTime(at) {
    return Math.min(MAX_LOOP_HOLD, Math.max(0, at));
  }

  function mixableClip({ placementId, line }) {
    const event = placementId ? timeline?.audioEvents.find((item) => item.placementId === placementId)
      : timeline?.lineEvents.get(line);
    if (event?.media && AUDIO_FILTERS.has(event.type) && event.clipDuration > 0) return event;
  }

  document.addEventListener("mujian:clip-audio", ({ detail }) => {
    if (!detail || videoExport) return;
    const event = mixableClip(detail);
    if (!event) return;
    const initialDraft = draft;
    clipAudioEditor.open({
      assetId: event.media.id, label: event.media.name, duration: event.clipDuration, mix: event.mix, trigger: detail.trigger,
      onSave(mix) {
        const target = mixableClip(detail);
        if (!target || videoExport || draft !== initialDraft || target.type !== event.type || target.media.id !== event.media.id) return false;
        if (target.placementId) {
          draft.placements = draft.placements.map(item => item.id === target.placementId ? { ...item, mix } : item);
        } else if (mix) {
          draft.clipMixes.set(target.line, { type: target.type, assetId: target.media.id, mix });
        } else {
          draft.clipMixes.delete(target.line);
        }
        target.mix = mix;
        syncPlayback();
        queueSave();
        flush();
        return true;
      },
    });
  });

  function addTimelineAsset(category, id, at) {
    if (videoExport || !Number.isFinite(at)) return;
    const asset = placementAsset(category, id, timeline.assets);
    if (!asset) return;
    const duration = category === "fullscreen" ? 3 : asset.type === "image" ? CHAT_ASSET_HOLD
      : id === heartbeatAudio.assetId ? heartbeatAudio.defaultClipLength : asset.media.duration;
    const fades = category === "fullscreen" ? { fadeIn: 0.3, fadeOut: 0.3 } : undefined;
    const placement = placementStore.create({ category, assetId: id, at: placementTime(at), duration, fades });
    if (placement) savePlacements([...draft.placements, placement], placement.at + (placement.fades?.fadeIn ?? 0));
  }

  document.addEventListener("mujian:asset-drop", ({ detail }) => {
    if (detail) addTimelineAsset(detail.category, detail.id, detail.at);
  });

  document.addEventListener("mujian:audio-paste", ({ detail }) => {
    if (videoExport || !detail || !AUDIO_FILTERS.has(detail.category) || !Number.isFinite(detail.at)) return;
    if (!placementAsset(detail.category, detail.assetId, timeline.assets)) return;
    const placement = placementStore.create({ ...detail, at: placementTime(detail.at) });
    if (!placement) return;
    savePlacements([...draft.placements, placement], placement.at);
    window.MujianTimeline.selectPlacement(placement.id);
  });

  document.addEventListener("mujian:fullscreen-picture", ({ detail }) => {
    if (videoExport || !detail?.placementId) return;
    const clip = timeline.fullscreenPictures.find((item) => item.placementId === detail.placementId);
    if (!clip) return;
    const initialDraft = draft;
    fullscreenPictures.open(clip, (settings) => {
      const original = draft.placements.find((item) => item.id === clip.placementId);
      if (!original || draft !== initialDraft || videoExport) return false;
      const at = placementTime(settings.at);
      const duration = Math.min(clip.trim.max, Math.max(clip.trim.min, settings.duration));
      const fades = fullscreenMedia.readFades(settings.fades, duration);
      const replacement = { ...original, at, duration, fades };
      const previewAt = at + Math.min(fades.fadeIn, duration - 0.01);
      savePlacements(draft.placements.map((item) => item === original ? replacement : item), previewAt);
      return true;
    }, detail.trigger);
  });

  document.addEventListener("mujian:asset-move", ({ detail }) => {
    if (videoExport || !Number.isFinite(detail?.at)) return;
    const placement = draft.placements.find((item) => item.id === detail.placementId);
    const at = placementTime(detail.at);
    if (!placement || at === placement.at) return;
    savePlacements(draft.placements.map((item) => item === placement ? { ...item, at } : item), at);
  });

  document.addEventListener("mujian:asset-remove", ({ detail }) => {
    if (videoExport || !detail) return;
    if (detail.placementId) {
      const remaining = draft.placements.filter((item) => item.id !== detail.placementId);
      if (remaining.length !== draft.placements.length) savePlacements(remaining);
      return;
    }
    const clip = mixableClip(detail);
    if (!clip || !window.confirm(`删除「${clip.media.name}」片段？这会删除剧本第 ${clip.line} 行的音频指令。`)) return;
    const source = editor.value;
    const lines = source.split("\n");
    const index = clip.line - 1;
    const start = lines.slice(0, index).reduce((offset, line) => offset + line.length + 1, 0);
    const end = start + lines[index].length;
    editor.setRangeText("", end === source.length ? Math.max(0, start - 1) : start, Math.min(end + 1, source.length), "preserve");
    input(editor.value, true, { source, completePrefix: index });
    flush();
  });

  document.addEventListener("mujian:clip-resize", ({ detail }) => {
    if (!Number.isFinite(detail?.seconds) || videoExport) return;
    if (typeof detail.placementId === "string") {
      const event = timeline?.events.find((item) => item.placementId === detail.placementId) ??
        timeline?.fullscreenPictures.find((item) => item.placementId === detail.placementId);
      if (!event?.trim) return;
      const { min, max, seconds } = event.trim;
      const duration = Math.max(min, Math.min(max, Number(detail.seconds.toFixed(2))));
      if (Math.abs(duration - seconds) < 0.005) return;
      savePlacements(draft.placements.map((item) => item.id === event.placementId ? { ...item, duration } : item));
      return;
    }
    if (!Number.isInteger(detail.line)) return;
    const event = timeline?.lineEvents.get(detail.line);
    if (!event?.trim) return;
    const requested = Number(detail.seconds.toFixed(2));
    const seconds = Math.max(event.trim.min, Math.min(event.trim.max, requested));
    if (Math.abs(seconds - event.trim.seconds) < 0.005) return;

    const timing = { type: event.type, seconds };
    if (event.type === "viewMedia") timing.baseline = event.authoredHold;
    draft.clipHolds.set(event.line, timing);
    if (Number.isFinite(event.duration)) {
      const end = event.at + event.duration;
      const delta = seconds - event.trim.seconds;
      if (time >= end) time = Math.max(event.at, time + delta);
      else time = Math.min(time, end + delta);
    }
    input(draft.script, true);
  });

  function writeGroupDirective(verb, value) {
    // Textareas normalize line endings, but an imported draft can retain them.
    const normalized = (text) => text.replace(/\r\n?/g, "\n");
    const script = normalized(draft.script) === editor.value ? draft.script : editor.value;
    const lines = script.split(/(\r\n|\r|\n)/);
    let offset = 0;
    let effective;
    let latest;
    for (let i = 0; i < lines.length && i / 2 < MAX_LINES; i += 2) {
      const raw = lines[i];
      const line = raw.trim();
      const command = line.match(SCRIPT_COMMAND);
      if (command && (command[1] || command[2]).trim() === verb) {
        const old = command[3];
        const index = old ? raw.length - raw.trimStart().length + line.length - old.length : raw.length;
        latest = { start: offset + index, end: offset + index + old.length, prefix: raw.slice(0, index) };
        if (old) effective = latest;
      }
      offset += raw.length + (lines[i + 1]?.length ?? 0);
    }

    const existing = verb === "群名" ? effective ?? latest : latest;
    const change = existing ?? { start: 0, end: 0, prefix: `[${verb}]` };
    const needsColon = /^[:：]/.test(value) && !/[:：]\s*$/.test(change.prefix);
    const separator = needsColon ? "： " : change.start === change.end && !/\s$/.test(change.prefix) ? " " : "";
    const newDirective = !existing;
    const ending = newDirective && script ? (lines[1] ?? "\n") : "";
    const replacement = (newDirective ? change.prefix : "") + separator + value + ending;
    const next = script.slice(0, change.start) + replacement + script.slice(change.end);
    if (next.length > MAX_SCRIPT) {
      announcement = "剧本已达到最大长度。";
      setWarning();
      return;
    }
    const start = normalized(script.slice(0, change.start)).length;
    const end = start + normalized(script.slice(change.start, change.end)).length;
    const scroll = editor.scrollTop;
    editor.setRangeText(normalized(replacement), start, end, "preserve");
    editor.scrollTop = scroll;
    input(next, verb === "人数");
  }

  function finishGroupEdit(commit, restoreFocus = false) {
    if (groupInput.hidden) return;
    const name = groupInput.value.replace(/[\u2028\u2029]/g, " ").trim();
    const currentDraft = editingGroupDraft === draft;
    editingGroupDraft = undefined;
    groupInput.hidden = true;
    groupName.hidden = false;
    if (commit && currentDraft && name && name !== timeline.group) writeGroupDirective("群名", name);
    if (restoreFocus) groupName.focus({ preventScroll: true });
  }

  function finishCountEdit(commit, restoreFocus = false) {
    if (groupCountInput.hidden) return;
    const count = parseMemberCount(groupCountInput.value);
    const canCommit = commit && editingCountDraft === draft;
    const invalid = canCommit && count === undefined;
    const validationText = "群人数请填写整数，留空恢复自动统计。";
    if (invalid && restoreFocus) {
      groupCountInput.setCustomValidity(validationText);
      groupCountInput.reportValidity();
      return;
    }

    editingCountDraft = undefined;
    groupCountInput.hidden = true;
    groupMeta.hidden = false;
    if (invalid) {
      announcement = validationText;
      setWarning();
    } else if (canCommit && count !== timeline.manualMemberCount) {
      writeGroupDirective("人数", count === null ? "自动" : String(count));
    }
    if (restoreFocus) groupMeta.focus({ preventScroll: true });
  }

  function insertLine(value, mode = "line") {
    const { selectionStart: start, selectionEnd: end } = editor;
    const text = editor.value;
    const lineStart = start ? text.lastIndexOf("\n", start - 1) + 1 : 0;
    const nextLine = text.indexOf("\n", end);
    const lineEnd = nextLine === -1 ? text.length : nextLine;
    const prefix = text.slice(lineStart, start);
    const insideDialogue = /^\s*[^\[【:：\n]{1,48}[:：]/.test(prefix) && !text.slice(start, end).includes("\n");
    let replaceStart = start;
    let replaceEnd = end;
    let insertion;
    const expression = mode === "emoji" ? timeline.emojiLookup.get(value) : undefined;
    if (mode === "emoji" && insideDialogue) {
      insertion = expression?.src ? `[表情:${value}]` : value;
    } else {
      replaceStart = lineEnd;
      replaceEnd = lineEnd;
      const leading = lineEnd !== lineStart ? "\n" : "";
      const content = mode === "emoji" ? "[表情] " + value : value;
      insertion = leading + content;
    }
    if (text.length + insertion.length - (replaceEnd - replaceStart) > MAX_SCRIPT) {
      announcement = "剧本已达到最大长度。";
      setWarning();
      return;
    }
    const keep = editor.scrollTop;
    editor.setRangeText(insertion, replaceStart, replaceEnd, "end");
    editor.focus();
    editor.scrollTop = keep;
    input();
  }

  function stopAudition() {
    if (!audition) return;
    const previous = audition;
    audition = null;
    previous.element.pause();
    previous.element.removeAttribute("src");
    if (previous.dialog?.open) previous.dialog.close();
    previous.dialog?.remove();
    previous.element.remove();
    if (previous.pulse) URL.revokeObjectURL(previous.pulse.src);
    previous.button.textContent = previous.label;
    previous.button.setAttribute("aria-pressed", "false");
  }

  function auditionMedia(asset, button) {
    const same = audition?.asset === asset;
    stopAudition();
    if (same) return;
    if (running) setPlaying(false);
    const isVideo = asset.category === "video";
    const label = isVideo ? "试播" : "试听";
    const element = node(isVideo ? "video" : "audio");
    const isHeartbeat = asset.id === heartbeatAudio.assetId;
    if (!isHeartbeat) element.src = asset.src;
    element.loop = isHeartbeat;
    element.volume = draft.audioLevels[mediaTrack(asset)] ?? 0.7;
    const pending = { asset, button, element, label };
    audition = pending;
    button.textContent = "停止";
    button.setAttribute("aria-pressed", "true");
    if (isVideo) {
      const dialog = node("dialog", "asset-preview-dialog");
      const heading = node("header", "asset-preview-head");
      const title = node("h3", "", asset.name);
      const close = node("button", "button button-small", "关闭");
      close.type = "button";
      close.addEventListener("click", stopAudition);
      heading.append(title, close);
      element.controls = true;
      element.playsInline = true;
      dialog.append(heading, element);
      dialog.setAttribute("aria-label", asset.name);
      dialog.addEventListener("close", () => { if (audition === pending) stopAudition(); });
      pending.dialog = dialog;
      document.body.append(dialog);
      dialog.showModal();
    } else {
      element.hidden = true;
      element.dataset.audition = mediaTrack(asset);
      document.body.append(element);
    }
    element.addEventListener("ended", () => { if (audition === pending) stopAudition(); });
    function play() {
      element.play().catch(() => {
        if (audition !== pending || isVideo) return;
        stopAudition();
        announcement = "无法播放该音频素材。";
        setWarning();
      });
    }
    if (isHeartbeat) {
      void heartbeatAudio.prepare().then(() => {
        if (audition !== pending) return;
        pending.pulse = heartbeatAudio.createLoop(heartbeatAudio.defaultBpm);
        element.src = pending.pulse?.src ?? asset.src;
        play();
      });
    } else {
      play();
    }
  }

  function assetButton(label, visual, onInsert, previewImage) {
    const tile = node("button", "asset-tile");
    tile.type = "button";
    tile.title = `插入${label}`;
    tile.setAttribute("aria-label", `插入${label}`);
    const icon = node("span", "asset-visual" + (previewImage ? " is-image" : ""));
    icon.setAttribute("aria-hidden", "true");
    if (previewImage) {
      const img = node("img");
      img.src = visual;
      img.alt = "";
      icon.append(img);
    } else icon.textContent = visual;
    tile.append(icon, node("span", "asset-label", label));
    tile.addEventListener("click", onInsert);
    return tile;
  }

  function wallpaperAppearance(selected = draft.wallpaper.selected) {
    const image = draft.wallpaper.assets.find((item) => item.id === selected);
    return { selected, src: image?.src || image?.data };
  }

  function applyWallpaper() {
    const { selected, src } = wallpaperAppearance();
    messages.dataset.wallpaper = src ? "custom" : selected;
    if (src) {
      messages.style.setProperty("--chat-wallpaper-image", `url("${src}")`);
    } else {
      messages.style.removeProperty("--chat-wallpaper-image");
    }
    phoneSurfaces.refresh();
  }

  function applyPhoneTheme() {
    phoneScreen.dataset.phoneTheme = draft.phoneTheme;
    phoneThemeToggle.setAttribute("aria-pressed", String(draft.phoneTheme === "night"));
    phoneSurfaces.refresh();
  }

  function applyPhoneFontSize() {
    const size = draft.phoneFontSize;
    const pinned = messages.scrollHeight - messages.scrollTop - messages.clientHeight < 30;
    phoneScreen.style.setProperty("--phone-font-scale", String(size / 100));
    phoneFontSizeControl.value = String(size);
    phoneFontSizeValue.textContent = `${size}%`;
    phoneFontSizeControl.setAttribute("aria-valuetext", `${size}%`);
    if (pinned) messages.scrollTop = messages.scrollHeight;
  }

  function setPhoneFontSize(value) {
    const size = readPhoneFontSize(value);
    if (size === draft.phoneFontSize) return;
    draft.phoneFontSize = size;
    applyPhoneFontSize();
    queueSave();
  }

  function selectWallpaper(selected) {
    draft.wallpaper[wallpaperSlot] = selected;
    applyWallpaper();
    for (const tile of gallery.querySelectorAll(".wallpaper-tile")) {
      tile.setAttribute("aria-pressed", String(tile.dataset.wallpaper === selected));
    }
    queueSave();
  }

  function wallpaperTile({ id, name, src, data }) {
    const tile = node("button", "wallpaper-tile");
    tile.type = "button";
    tile.dataset.wallpaper = id;
    tile.setAttribute("aria-pressed", String(draft.wallpaper[wallpaperSlot] === id));
    const target = wallpaperSlot === "notification" ? "通知中心" : "聊天";
    tile.setAttribute("aria-label", id === FOLLOW_CHAT_WALLPAPER ? name : `将${name}设为${target}背景`);
    const swatch = node("span", "wallpaper-swatch");
    if (src || data) swatch.style.setProperty("--chat-wallpaper-image", `url("${src || data}")`);
    tile.append(swatch, node("span", "asset-label", name));
    tile.addEventListener("click", () => selectWallpaper(id));
    return tile;
  }

  function setCharacterAvatar(speaker, assetId) {
    if (!speaker || !AVATAR_LIBRARY.has(assetId) || draft.avatarLibrary.stock.get(assetId)?.hidden) return false;
    draft.avatars.set(speaker, assetId);
    for (const button of phoneScreen.querySelectorAll(".chat-avatar")) {
      if (button.dataset.character === speaker) drawAvatar(button, speaker);
    }
    phoneSurfaces.refresh();
    if (avatarLibrarySpeaker.value === speaker) avatarLibraryView?.setSelected(assetId);
    queueSave();
    flush();
  }

  function openAvatarPicker(name, group = false, restoreFocus) {
    if (videoExport) return;
    setPlaying(false);
    const openedDraft = draft;
    window.MujianAvatarPicker?.open({
      speaker: name,
      selected: group ? draft.groupAvatar : resolvedAvatar(name),
      catalog: galleryPictures("avatars"),
      onClose: restoreFocus,
      onSelect(assetId) {
        if (draft !== openedDraft) return false;
        if (!group) return setCharacterAvatar(name, assetId);
        if (!AVATAR_LIBRARY.has(assetId) || draft.avatarLibrary.stock.get(assetId)?.hidden) return false;
        draft.groupAvatar = assetId;
        phoneSurfaces.refresh();
        queueSave();
        flush();
      },
    });
  }

  function updateAvatarSpeakers() {
    const previous = avatarLibrarySpeaker.value;
    const names = [...new Set(["我", ...(timeline?.avatarCharacters ?? [])])];
    const current = names.includes(previous) ? previous : names[0];
    const options = names.map((name) => {
      const option = node("option", "", name);
      option.value = name;
      return option;
    });
    avatarLibrarySpeaker.replaceChildren(...options);
    avatarLibrarySpeaker.value = current;
    avatarLibraryView?.setSelected(resolvedAvatar(current));
  }

  async function deleteAudioAsset(asset, button) {
    if (videoExport || button.disabled) return;
    const { id, category, name } = asset;
    if (STOCK_MEDIA.has(id)) {
      stopAudition();
      draft.hiddenStockAudio.add(id);
      drawGallery();
      queueSave();
      flush();
      return;
    }
    if (!window.confirm(`删除「${name}」？音频会从私有素材库删除，引用它的剧本和存档将缺少这段音频。`)) return;
    button.disabled = true;
    try {
      await mediaStorage.remove(category, id);
    } catch (error) {
      button.disabled = false;
      announcement = error.message;
      setWarning();
      return;
    }
    stopAudition();
    const cached = userMedia.get(id);
    if (cached) URL.revokeObjectURL(cached.src);
    userMedia.delete(id);
    draft.media = draft.media.filter((assetId) => assetId !== id);
    announcement = "";
    savePlacements(draft.placements.filter((item) => item.assetId !== id));
    drawGallery();
  }

  function mediaAssetCard(asset) {
    const { id, name } = asset;
    const category = mediaTrack(asset);
    const group = MEDIA_GROUPS[category];
    const entry = node("div", "asset-item");
    entry.dataset.media = category;
    entry.dataset.assetId = id;
    const tile = assetButton(name, asset.icon || group.icon, category === "song"
      ? () => addTimelineAsset(category, id, time) : () => insertLine(`[${group.command}] ${id}`));
    if (category === "song") tile.setAttribute("aria-label", `在播放头处添加歌曲 ${name}`);
    tile.draggable = true;
    tile.title = [tile.title, "拖到时间轴叠加", asset.description, [asset.author, asset.license].filter(Boolean).join(" · ")]
      .filter(Boolean).join("\n");
    const preview = node("button", "asset-audition", category === "video" ? "试播" : "试听");
    preview.type = "button";
    preview.title = `${preview.textContent}${name}`;
    preview.setAttribute("aria-label", preview.title);
    preview.setAttribute("aria-pressed", "false");
    preview.addEventListener("click", () => auditionMedia(asset, preview));
    entry.append(tile, preview);
    if (AUDIO_FILTERS.has(category)) {
      const remove = node("button", "asset-audio-delete", "×");
      remove.type = "button";
      remove.title = `从素材库删除${name}`;
      remove.setAttribute("aria-label", remove.title);
      remove.addEventListener("click", () => deleteAudioAsset(asset, remove));
      entry.append(remove);
    }
    return entry;
  }

  function stockPicture(item, library = draft.imageLibrary) {
    const name = library.stock.get(item.id)?.name;
    return name ? { ...item, name } : item;
  }

  function orderedImageAssets(builtIns, images, library, customFirst = false) {
    const { stock, order } = library;
    const available = builtIns.filter((item) => !stock.get(item.id)?.hidden).map((item) => stockPicture(item, library));
    const pictures = customFirst ? [...images, ...available] : [...available, ...images];
    const remaining = new Map(pictures.map((item) => [item.id, item]));
    const ordered = [];
    for (const id of order) {
      if (!remaining.has(id)) continue;
      ordered.push(remaining.get(id));
      remaining.delete(id);
    }
    return [...ordered, ...remaining.values()];
  }

  function assetLibrary(category) {
    return { images: draft.imageLibrary, stickers: draft.stickerLibrary, avatars: draft.avatarLibrary, wallpaper: draft.wallpaper.library }[category];
  }

  function galleryPictures(category = "images") {
    const images = category === "wallpaper" ? draft.wallpaper.assets
      : category === "avatars" ? [...customAvatars.values()].filter((image) => !draft.avatarLibrary.stock.get(image.id)?.hidden)
        : draft.images.filter((image) => category === "images" ? !image.kind : category === "stickers" && image.kind === "sticker");
    return orderedImageAssets(PICTURE_CATALOGS[category], images, assetLibrary(category), category === "stickers");
  }

  function savePictureChanges(refreshPreview = false) {
    if (refreshPreview) {
      const wasRunning = running;
      applyScript(time >= timeline.duration, false, time);
      if (wasRunning && time < timeline.duration - 0.03) toggle();
    }
    drawGallery();
    queueSave();
    flush();
  }

  async function deletePicture(id, category = "images") {
    const picture = galleryPictures(category).find((item) => item.id === id);
    if (!picture) return;
    const isWallpaper = category === "wallpaper";
    const library = assetLibrary(category);
    const { stock, order } = library;
    const isAvatar = category === "avatars";
    const isBuiltIn = isAvatar || picture.category === category;
    if (isBuiltIn) {
      if (isAvatar) {
        // Preserve the current cast's automatic assignments before hiding this avatar.
        for (const name of new Set(["我", ...timeline.avatarCharacters])) {
          if (draft.avatars.size >= MAX_AVATAR_COUNT) break;
          if (resolvedAvatar(name) === id) draft.avatars.set(name, id);
        }
      }
      stock.set(id, { ...stock.get(id), hidden: true });
    } else {
      const reference = !isWallpaper && timeline.events.find((event) => event.type === "image" && event.text === id && !event.placementId);
      const usesPicture = (item) => item.assetId === id && (item.category === category ||
        category === "images" && item.category === "fullscreen");
      const placed = !isWallpaper && draft.placements.some(usesPicture);
      const references = [
        reference && `第 ${reference.line} 行引用了此素材。`,
        placed && "时间轴上的叠加片段也会删除。",
      ].filter(Boolean).join("");
      if (!window.confirm(`删除「${picture.name}」？${references}`)) return;
      try {
        await mediaStorage.remove(category, id);
      } catch (error) {
        announcement = error.message;
        setWarning();
        return;
      }
      if (picture.src) URL.revokeObjectURL(picture.src);
      if (placed) draft.placements = draft.placements.filter((item) => !usesPicture(item));
      if (isWallpaper) draft.wallpaper.assets = draft.wallpaper.assets.filter((image) => image.id !== id);
      else draft.images = draft.images.filter((image) => image.id !== id);
    }
    library.order = order.filter((entry) => entry !== id);
    if (isWallpaper) {
      if (draft.wallpaper.selected === id) draft.wallpaper.selected = fallbackWallpaperId(galleryPictures("wallpaper"));
      if (draft.wallpaper.notification === id) draft.wallpaper.notification = FOLLOW_CHAT_WALLPAPER;
      applyWallpaper();
    }
    savePictureChanges(!isWallpaper && !isBuiltIn);
  }

  async function renamePicture(id, name, category = "images") {
    const picture = galleryPictures(category).find((item) => item.id === id);
    const title = name.trim().slice(0, 90);
    if (!picture || !title || title === picture.name) return;
    const isWallpaper = category === "wallpaper";
    if (picture.category === category) {
      const { stock } = assetLibrary(category);
      stock.set(id, { ...stock.get(id), name: title });
    } else {
      try {
        const record = picture.blob ? { id, category, name: title, blob: picture.blob }
          : visualRecord({ ...picture, name: title }, category);
        await mediaStorage.put([record]);
        cachePicture(record, isWallpaper ? draft.wallpaper.assets : draft.images);
      } catch (error) {
        announcement = error.message;
        setWarning();
        return;
      }
    }
    savePictureChanges(!isWallpaper);
  }

  function movePicture(id, targetId, placement, category = "images") {
    const previous = galleryPictures(category).map((item) => item.id);
    if (id === targetId || !previous.includes(id) || !previous.includes(targetId)) return;
    const order = previous.filter((item) => item !== id);
    order.splice(order.indexOf(targetId) + (placement === "after" ? 1 : 0), 0, id);
    if (order.every((item, index) => item === previous[index])) return;
    const library = assetLibrary(category);
    library.order = order;
    savePictureChanges();
  }

  function drawGallery() {
    if (emojiComposer.stickerTiles(galleryPictures("stickers"))) emojiComposer.draw(renderedTyping);
    gallery.dataset.category = assetTab;
    const choosingAvatars = assetTab === "avatars";
    const stickerCategory = assetTab === "emoji" || assetTab === "stickers";
    const choosingImages = assetTab === "images";
    const choosingVideo = assetTab === "video";
    const choosingWallpaper = assetTab === "wallpaper";
    const choosingNotice = choosingWallpaper && wallpaperSlot === "notification";
    const choosingAudio = AUDIO_FILTERS.has(assetTab);
    const canPaste = IMAGE_PASTE_CATEGORIES.has(assetTab);
    uploadLabel.textContent = choosingAudio ? "添加音频"
      : choosingVideo ? "添加视频" : choosingWallpaper ? "添加背景" : stickerCategory ? "添加表情" : "添加图片";
    pasteMaterial.hidden = !canPaste;
    cropSticker.hidden = assetTab !== "stickers";
    uploadMaterial.hidden = choosingAvatars;
    audioFilters.hidden = !choosingAudio;
    wallpaperTargets.hidden = !choosingWallpaper;
    avatarLibraryTools.hidden = !choosingAvatars;
    avatarLibraryView = null;
    gallery.setAttribute("aria-label", choosingAvatars ? "为选定角色设置头像"
      : choosingNotice ? "选择通知中心背景" : choosingWallpaper ? "选择聊天背景" : "点击素材插入剧本");
    assetTypeNote.hidden = !canPaste && !choosingAvatars && !choosingAudio && !choosingVideo;
    assetTypeNote.textContent = choosingAvatars ? "拖动头像调序，悬停点 × 删除。已应用的头像仍会显示。"
      : assetTab === "stickers" ? "可粘贴、裁切、拖动排序或拖到时间轴叠加。拖动预览中的表情包边角可调大小。"
      : stickerCategory ? "内置 WeChat Online 表情，也可粘贴小表情图片。"
        : choosingImages ? "可粘贴或拖动排序。拖到「全屏图片」轨道可制作片头和插页。"
          : choosingWallpaper ? "可粘贴图片。点击卡片应用背景，右键改名，拖动排序。"
            : choosingVideo ? "点击视频名称插入剧本，或拖到「画面素材」轨道。"
              : assetTab === "song" ? "点击歌曲添加到播放头，也可拖到歌曲轨道。"
                : choosingAudio ? "把音频拖到对应轨道，可以和对白或其他音频叠加。" : "";
    for (const button of tabs.querySelectorAll("[data-assets]")) {
      button.setAttribute("aria-pressed", String(button.dataset.assets === (choosingAudio ? "audio" : assetTab)));
    }
    for (const button of audioFilters.querySelectorAll("[data-audio-category]")) {
      button.setAttribute("aria-pressed", String(button.dataset.audioCategory === audioFilter));
    }
    if (choosingWallpaper) {
      for (const button of wallpaperTargets.querySelectorAll("[data-wallpaper-slot]")) {
        button.setAttribute("aria-pressed", String(button.dataset.wallpaperSlot === wallpaperSlot));
      }
    }
    if (choosingAvatars) {
      updateAvatarSpeakers();
      avatarLibraryView = window.MujianAvatarPicker?.mount(gallery, {
        selected: resolvedAvatar(avatarLibrarySpeaker.value),
        catalog: galleryPictures("avatars"),
        wrapOption: (asset, tile) => imageLibraryControls.createCard(asset, tile, "avatars", { rename: false }),
        onSelect: (assetId) => setCharacterAvatar(avatarLibrarySpeaker.value, assetId),
      });
      return;
    }
    const items = document.createDocumentFragment();
    const stock = [...STOCK_MEDIA.values()].filter((item) => mediaTrack(item) === assetTab && !draft.hiddenStockAudio.has(item.id));
    const customMedia = draft.media.map((id) => userMedia.get(id)).filter(Boolean);
    if (assetTab === "emoji") {
      for (const { id, name, src } of timeline.emojiList) {
        const tile = assetButton(name, src || id, () => insertLine(id, "emoji"), Boolean(src));
        tile.dataset.emojiAsset = id;
        items.append(tile);
      }
    } else if (assetTab === "stickers") {
      for (const image of galleryPictures("stickers")) {
        const tile = assetButton(image.name, image.src || image.data, () => insertLine(`[表情包] ${image.id}`), true);
        items.append(imageLibraryControls.createCard(image, tile, "stickers", { rename: false }));
      }
    } else if (choosingWallpaper) {
      if (choosingNotice) items.append(wallpaperTile({ id: FOLLOW_CHAT_WALLPAPER, name: "跟随聊天背景" }));
      for (const image of galleryPictures("wallpaper")) {
        items.append(imageLibraryControls.createCard(image, wallpaperTile(image), "wallpaper"));
      }
    } else if (choosingImages) {
      for (const image of galleryPictures()) {
        const tile = assetButton(image.name, image.src || image.data, () => insertLine(`[图片] ${image.id}`), true);
        items.append(imageLibraryControls.createCard(image, tile));
      }
    } else if (choosingAudio || choosingVideo) {
      for (const asset of [...stock, ...customMedia.filter((item) => mediaTrack(item) === assetTab)]) {
        items.append(mediaAssetCard(asset));
      }
    }
    if (!items.childNodes.length) {
      const emptyText = assetTab === "stickers" ? "添加表情包后，点击卡片插入剧本。"
        : choosingWallpaper ? "添加图片后，点击卡片应用手机背景。"
        : `添加${choosingImages ? "图片" : choosingVideo ? "视频" : "音频"}后，可点击素材插入剧本。`;
      items.append(node("div", "asset-empty", emptyText));
    }
    gallery.replaceChildren(items);
  }

  gallery.addEventListener("dragstart", (event) => {
    const tile = event.target.closest(".asset-tile");
    if (!tile || !event.dataTransfer) return;
    const card = tile.closest("[data-image-category], [data-media][data-asset-id]");
    const category = card?.dataset.imageCategory ?? card?.dataset.media;
    const id = card?.dataset.imageId ?? card?.dataset.assetId;
    if (!placementAsset(category, id, timeline.assets)) return;
    event.dataTransfer.setData(TIMELINE_ASSET_FORMAT, JSON.stringify({ category, id }));
    event.dataTransfer.effectAllowed = card.dataset.imageCategory ? "copyMove" : "copy";
  });

  function readAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error("图片读取失败。"));
      reader.readAsDataURL(file);
    });
  }

  function decode(data) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("浏览器无法打开这张图片。"));
      img.src = data;
    });
  }

  async function readImageFile(file) {
    if (!/^image\/(?:png|jpeg|webp|gif|avif)$/i.test(file.type) || !file.size || file.size > MAX_IMAGE_BYTES) {
      throw new Error("请选择 15 MB 以内的 PNG、JPEG、WebP、GIF 或 AVIF。");
    }
    const src = URL.createObjectURL(file);
    try {
      await decode(src);
    } finally {
      URL.revokeObjectURL(src);
    }
    return file;
  }

  async function duplicatePicture(file, existing, kind) {
    const candidates = existing.filter((image) => image.kind === kind &&
      (image.data || (image.blob?.size === file.size && image.blob.type === file.type)));
    if (!candidates.length) return false;
    const data = await readAsDataUrl(file);
    for (const image of candidates) {
      if (data === (image.data || await readAsDataUrl(image.blob))) return true;
    }
    return false;
  }

  async function addImages(files, category = "images", targetWallpaper = wallpaperSlot) {
    const targetDraft = draft;
    const isWallpaper = category === "wallpaper";
    let added = false;
    const failures = [];
    const kind = VISUAL_CATEGORIES[category];
    for (const file of files) {
      try {
        const blob = await readImageFile(file);
        if (draft !== targetDraft) return false;
        const existing = isWallpaper ? draft.wallpaper.assets : draft.images;
        if (await duplicatePicture(blob, existing, kind)) continue;
        const record = {
          id: (isWallpaper ? "wp-" : "img-") + (typeof crypto.randomUUID === "function" ? crypto.randomUUID() :
            `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`),
          name: file.name.trim().slice(0, 90) || "图片素材",
          blob,
          category,
        };
        await mediaStorage.put([record]);
        if (draft !== targetDraft) return false;
        cachePicture(record, existing);
        if (isWallpaper) draft.wallpaper[targetWallpaper] = record.id;
        added = true;
      } catch (error) {
        failures.push(error.message || "图片导入失败。");
      }
    }
    if (added) {
      if (isWallpaper) applyWallpaper();
      else if (kind === "expression") {
        const wasRunning = running;
        applyScript(time >= timeline.duration, false, time);
        if (wasRunning && time < timeline.duration - 0.03) toggle();
      }
      queueSave();
      flush();
    }
    announcement = failures[0] || "";
    setWarning();
    if (added || !failures.length) {
      assetTab = category;
      drawGallery();
    }
    return added || !failures.length;
  }

  async function importClipboardImages() {
    const category = assetTab;
    const targetWallpaper = wallpaperSlot;
    const label = category === "wallpaper" ? "背景图片" : category === "images" ? "图片" : "表情";
    try {
      const items = await navigator.clipboard.read();
      const files = [];
      for (const item of items) {
        const type = CLIPBOARD_IMAGE_FORMATS.find((value) => item.types.includes(value));
        if (!type) continue;
        const blob = await item.getType(type);
        const extension = type.split("/")[1];
        files.push(new File([blob], `粘贴的${label}-${files.length + 1}.${extension}`, { type }));
      }
      if (files.length) {
        await addImages(files, category, targetWallpaper);
        return;
      }
    } catch {
      // The keyboard paste event remains available when direct clipboard access is restricted.
    }
    announcement = `先复制${label}，再回到此页按 Ctrl+V 或 ⌘V。`;
    setWarning();
  }

  function mediaMime(category, suppliedType, name) {
    const check = category === "video" ? VIDEO_TYPE : AUDIO_TYPE;
    if (check.test(suppliedType)) return suppliedType.toLowerCase();
    const extension = name.split(".").at(-1).toLowerCase();
    const allowed = category === "video" ? { mp4: "video/mp4", webm: "video/webm" }
      : { mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", mp4: "audio/mp4", wav: "audio/wav",
        ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg", webm: "audio/webm", flac: "audio/flac" };
    if (Object.hasOwn(allowed, extension)) return allowed[extension];
    throw new Error(category === "video" ? "请选择 MP4 或 WebM 视频。" : "请选择常见格式的音频文件。");
  }

  function mediaDuration(blob, category) {
    return new Promise((resolve, reject) => {
      const element = node(category === "video" ? "video" : "audio");
      const source = URL.createObjectURL(blob);
      const timer = window.setTimeout(() => finish(), 8000);
      function finish() {
        const duration = element.duration;
        window.clearTimeout(timer);
        element.onloadedmetadata = element.onerror = null;
        element.removeAttribute("src");
        URL.revokeObjectURL(source);
        if (Number.isFinite(duration) && duration > 0) resolve(duration);
        else reject(new Error("无法读取此素材的播放长度，请换用常见编码的文件。"));
      }
      element.preload = "metadata";
      element.onloadedmetadata = element.onerror = finish;
      element.src = source;
    });
  }

  function validDuration(category, seconds) {
    return Number.isFinite(seconds) && seconds > 0 && seconds <= (category === "video" || category === "voice" ? 120 : 900);
  }

  async function addMedia(files, category) {
    const added = [];
    const failures = [];
    for (const file of files) {
      try {
        if (!file.size || file.size > MAX_MEDIA_ITEM) {
          throw new Error("单个音视频素材请控制在 18 MB 以内。");
        }
        const blob = file.slice(0, file.size, mediaMime(category, file.type, file.name));
        const duration = await mediaDuration(blob, category);
        if (!validDuration(category, duration)) throw new Error("请使用 2 分钟以内的语音和视频，或 15 分钟以内的其他音频。");
        const nonce = typeof crypto.randomUUID === "function" ? crypto.randomUUID() :
          `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
        added.push({ id: "usr-" + nonce, name: file.name.trim().slice(0, 90) || MEDIA_GROUPS[category].label, category, duration, blob });
      } catch (error) {
        failures.push(error.message || "音视频素材导入失败。");
      }
    }
    if (added.length) {
      try {
        await mediaStorage.put(added);
        for (const record of added) cacheMedia(record);
        draft.media = [...draft.media, ...added.map((record) => record.id)];
        queueSave();
        flush();
        drawGallery();
      } catch (error) {
        failures.unshift(error.message);
      }
    }
    announcement = failures[0] || "";
    setWarning();
  }

  async function addMaterial() {
    const files = Array.from(material.files);
    const category = material.dataset.uploadCategory;
    const targetWallpaper = material.dataset.wallpaperSlot === "notification" ? "notification" : "selected";
    material.value = "";
    if (!files.length) return;
    if (Object.hasOwn(MEDIA_GROUPS, category)) await addMedia(files, category);
    else await addImages(files, category, targetWallpaper);
  }

  function restorePortableMedia(raw) {
    if (raw.version !== 2) return [];
    return (raw.media ?? []).map((record) => {
      const { data, category, id, duration } = record;
      if (!Object.hasOwn(MEDIA_GROUPS, category) || !validDuration(category, duration) ||
          typeof data !== "string" || data.length > Math.ceil(MAX_MEDIA_ITEM / 3) * 4 + 100) {
        throw new Error("导入文件中的音视频素材格式无效。");
      }
      const split = data.indexOf(",");
      const headers = data.slice(0, split).match(/^data:([a-z0-9/+.-]+);base64$/i);
      const check = category === "video" ? VIDEO_TYPE : AUDIO_TYPE;
      const base64 = data.slice(split + 1);
      if (!headers || !check.test(headers[1]) || !/^[a-z0-9+/]+={0,2}$/i.test(base64)) {
        throw new Error("导入文件中的音视频数据无效。");
      }
      const bytes = typeof Uint8Array.fromBase64 === "function" ? Uint8Array.fromBase64(base64)
        : Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
      if (!bytes.length || bytes.length > MAX_MEDIA_ITEM) {
        throw new Error("导入文件的音视频容量超出限制。");
      }
      const blob = new Blob([bytes], { type: headers[1] });
      const name = typeof record.name === "string" ? record.name.trim().slice(0, 90) : "";
      return { id, name: name || MEDIA_GROUPS[category].label, category, duration, blob };
    });
  }

  function downloadFile(blob, extension) {
    const url = URL.createObjectURL(blob);
    const link = node("a");
    const title = (draft.title || "剧本").replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-").trim() || "剧本";
    link.href = url;
    link.download = `${title}.${extension}`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function showVideoExportStatus(message) {
    exportVideoStatus.textContent = message;
    exportVideoStatus.hidden = !message;
  }

  function lockVideoExport(locked) {
    document.querySelector(".studio").inert = locked;
    document.querySelector(".theme-switch").inert = locked;
    get("import-script").disabled = locked;
    get("open-archives").disabled = locked;
    scene.readOnly = locked;
  }

  function endVideoExport(job, message, restore = false) {
    if (job !== videoExport) return;
    videoExport = undefined;
    videoExporter.cancel();
    setPlaying(false);
    mediaViewer.close();
    job.audioCapture?.close();
    lockVideoExport(false);
    exportVideoButton.textContent = "导出视频";
    exportVideoButton.disabled = false;
    showVideoExportStatus(message);
    if (restore) time = Math.min(job.previousTime, timeline.duration);
    draw(true, true);
  }

  async function finishVideoExport(job) {
    job.phase = "finishing";
    exportVideoButton.disabled = true;
    exportVideoButton.textContent = "正在保存";
    showVideoExportStatus("正在生成可播放的高清 MP4。");
    try {
      const blob = await videoExporter.stop();
      if (job !== videoExport) return;
      downloadFile(blob, "mp4");
      endVideoExport(job, "高清 MP4 已下载。");
    } catch (error) {
      endVideoExport(job, error.message || "视频导出失败。", true);
    }
  }

  async function exportVideo() {
    if (videoExport) {
      if (videoExport.phase !== "finishing") endVideoExport(videoExport, "已取消视频导出。", true);
      return;
    }
    if (!timeline.duration) {
      showVideoExportStatus("添加对白或素材后即可导出视频。");
      return;
    }
    if (!videoExporter.available) {
      showVideoExportStatus("请用更新后的桌面 Chrome 或 Edge 导出高清 MP4。");
      return;
    }
    const job = { phase: "preparing", previousTime: time };
    videoExport = job;
    setPlaying(false);
    closeZoomEditor();
    mediaViewer.close();
    manualPictureView = undefined;
    stopAudition();
    lockVideoExport(true);
    exportVideoButton.textContent = "取消导出";
    showVideoExportStatus("正在准备高清 MP4。");
    try {
      job.audioCapture = messageAudio.capture();
      prepareMusicSignal();
      await videoExporter.start({
        audioCapture: job.audioCapture,
        async beforeRecord() {
          await mediaLoad;
          if (job !== videoExport) return;
          applyScript(false, true, 0);
          await preparePlayback();
        },
      });
      if (job !== videoExport) return;
      job.phase = "recording";
      toggle();
    } catch (error) {
      endVideoExport(job, error.message || "视频导出失败。", true);
    }
  }

  async function download() {
    try {
      await mediaLoad;
      const current = snapshot();
      const groupAvatar = customAvatars.get(current.groupAvatar);
      const groupAvatarSize = groupAvatar ? Math.ceil(groupAvatar.blob.size / 3) * 4
        : ART_FORMAT.test(current.groupAvatar) ? current.groupAvatar.length : 0;
      const visualSize = [...draft.images, ...draft.wallpaper.assets]
        .reduce((total, item) => total + (item.blob ? Math.ceil(item.blob.size / 3) * 4 : item.data?.length || 0), 0);
      const mediaSize = current.media.reduce((total, id) => total + Math.ceil((userMedia.get(id)?.blob.size || 0) / 3) * 4, 0);
      if (visualSize + mediaSize + groupAvatarSize >= MAX_IMPORT) throw new Error("完整素材包超过 64 MB，无法一并导出为单个剧本 JSON。");
      const exportPicture = async ({ id, name, kind, data, blob }) => {
        if (!data && !blob) throw new Error(`素材「${name}」尚未载入，请稍后再导出。`);
        return { id, name, kind, data: data || await readAsDataUrl(blob) };
      };
      current.images = await Promise.all(draft.images.map(exportPicture));
      current.wallpaper.assets = await Promise.all(draft.wallpaper.assets.map(exportPicture));
      current.avatars = await Promise.all(current.avatars.map(async (entry) => {
        const avatar = customAvatars.get(entry.assetId);
        return avatar ? { speaker: entry.speaker, data: await readAsDataUrl(avatar.blob) } : entry;
      }));
      if (groupAvatar) current.groupAvatar = await readAsDataUrl(groupAvatar.blob);
      const media = [];
      for (const id of current.media) {
        const record = userMedia.get(id);
        if (!record) throw new Error("有音视频素材尚未载入，稍后再导出。");
        const { name, category, duration, blob } = record;
        media.push({ id, name, category, duration, data: await readAsDataUrl(blob) });
      }
      const data = new Blob([JSON.stringify({ ...current, media }, null, 2) + "\n"], { type: "application/json" });
      downloadFile(data, "json");
    } catch (error) {
      announcement = error.message || "导出失败。";
      setWarning();
    }
  }

  function replaceDraft(candidate, records, previewTime) {
    stopAudition();
    for (const image of [...draft.images, ...draft.wallpaper.assets]) {
      if (image.src) URL.revokeObjectURL(image.src);
    }
    draft = candidate;
    applyLocalRecords(records);
    scene.value = draft.title;
    editor.value = draft.script;
    announcement = "";
    applyScript(previewTime === undefined, true, previewTime);
    drawGallery();
  }

  function snapshotForArchive() {
    return { version: 1, draft: structuredClone(snapshot()), previewTime: time };
  }

  async function captureArchive() {
    await mediaLoad;
    const stored = snapshotForArchive();
    const used = new Set(stored.draft.script.match(/[a-z0-9_-]+/gi) ?? []);
    for (const sound of Object.values(stored.draft.messageSounds)) used.add(sound.assetId);
    for (const item of stored.draft.placements) used.add(item.assetId);
    for (const avatar of stored.draft.avatars) used.add(avatar.assetId);
    used.add(stored.draft.groupAvatar);
    used.add(stored.draft.wallpaper.selected);
    used.add(stored.draft.wallpaper.notification);
    const assets = (await mediaStorage.list())
      .filter(({ id }) => used.has(id))
      .map(({ category, id }) => ({ category, id }));
    await mediaStorage.backUpArchiveAssets(assets);
    return { snapshot: stored, assets };
  }

  async function archiveMedia(assets) {
    const records = await mediaStorage.list();
    const available = new Set(records.map(({ category, id }) => `${category}/${id}`));
    for (const { category, id } of assets) {
      if (available.has(`${category}/${id}`)) continue;
      const record = await mediaStorage.get(category, id);
      if (!record) throw new Error(`暂时无法读取存档引用的素材「${id}」。`);
      records.push(record);
      available.add(`${category}/${id}`);
    }
    return records;
  }

  async function restoreArchive({ snapshot: incoming, assets = [] }, message) {
    if (incoming?.version !== 1 || !Number.isFinite(incoming.previewTime) || incoming.previewTime < 0 ||
        !Array.isArray(assets)) throw new Error("存档格式无效。");
    const candidate = readDraft(incoming.draft);
    await mediaLoad;
    const records = await archiveMedia(assets);
    flush();
    const storedBefore = localStorage.getItem(STORAGE_KEY);
    const previous = snapshotForArchive();
    const previousId = archiveRecoveryId;
    const recoveryId = await projectArchives.writeRecovery(previous);
    let stored = false;
    try {
      if (storedBefore !== localStorage.getItem(STORAGE_KEY)) throw new Error("本机草稿刚被其他页面更新，请核对后重试。");
      storeDraft(candidate, recoveryId);
      stored = true;
      replaceDraft(candidate, records, incoming.previewTime);
      archiveRecoveryId = recoveryId;
      dirty = false;
    } catch (error) {
      if (stored) {
        if (storedBefore === null) localStorage.removeItem(STORAGE_KEY);
        else localStorage.setItem(STORAGE_KEY, storedBefore);
        replaceDraft(readDraft(previous.draft), records, previous.previewTime);
      }
      projectArchives.removeRecovery(recoveryId);
      throw error;
    }
    projectArchives.removeRecovery(previousId);
    status("存档已恢复", message);
  }

  async function importDraft() {
    const file = fileInput.files[0];
    fileInput.value = "";
    if (!file) return;
    try {
      if (file.size > MAX_IMPORT) throw new Error("剧本文件超出 64 MB。");
      const raw = JSON.parse(await file.text());
      const candidate = readDraft(raw, true);
      const records = restorePortableMedia(raw);
      await mediaLoad;
      const customIntervals = !sameMessageIntervals(draft.messageIntervals, DEFAULT_MESSAGE_INTERVALS);
      const alreadyEdited = draft.script !== DEFAULT_SCRIPT || draft.title !== DEFAULT_TITLE || draft.images.length || draft.placements.length ||
        draft.media.length || draft.wallpaper.selected !== "default" || draft.wallpaper.notification !== FOLLOW_CHAT_WALLPAPER ||
        draft.wallpaper.assets.length || draft.phoneFontSize !== DEFAULT_PHONE_FONT_SIZE ||
        draft.wallpaper.library.order.length || draft.wallpaper.library.stock.size || draft.avatars.size || draft.groupAvatar ||
        draft.senderRoles.size || draft.phoneTheme !== "day" || draft.typingSpeed !== DEFAULT_TYPING_SPEED || customIntervals || draft.clipHolds.size || draft.clipMixes.size ||
        draft.imageLibrary.order.length || draft.imageLibrary.stock.size || draft.pictureZooms.size ||
        [...AUDIO_FILTERS].some((type) => draft.audioLevels[type] !== DEFAULT_AUDIO_LEVELS[type]);
      if (alreadyEdited && !window.confirm("导入会替换当前剧本，并把导入文件里的素材添加到素材库。继续导入？")) return;
      const legacy = await legacyVisualRecords(candidate);
      const incoming = [...legacy.records, ...records];
      if (incoming.length) await mediaStorage.put(incoming);
      for (const [speaker, , id] of legacy.avatars) {
        if (speaker) candidate.avatars.set(speaker, id);
        else candidate.groupAvatar = id;
      }
      replaceDraft(candidate, await mediaStorage.list());
      queueSave();
      flush();
    } catch (error) {
      announcement = error instanceof SyntaxError ? "请选择从工作台导出的 JSON 剧本文件。" : error.message;
      setWarning();
    }
  }

  editor.addEventListener("beforeinput", (event) => {
    const { value, selectionStart, selectionEnd } = editor;
    const from = event.inputType === "deleteContentBackward" && selectionStart === selectionEnd
      ? Math.max(0, selectionStart - 1) : selectionStart;
    const atLineEnd = from === value.length || value[from] === "\n";
    // The selection disambiguates edits around identical adjacent lines.
    editorEdit = {
      source: value,
      completePrefix: value.slice(0, from).split("\n").length - (atLineEnd ? 0 : 1),
      replaceAll: selectionStart === 0 && selectionEnd === value.length,
    };
  });
  editor.addEventListener("input", () => {
    const edit = editorEdit;
    editorEdit = undefined;
    input(editor.value, false, edit);
  });
  groupName.addEventListener("click", () => {
    editingGroupDraft = draft;
    groupInput.value = timeline.group;
    groupName.hidden = true;
    groupInput.hidden = false;
    groupInput.focus({ preventScroll: true });
    groupInput.select();
  });
  groupInput.addEventListener("keydown", (event) => {
    if (event.isComposing || event.keyCode === 229 || (event.key !== "Enter" && event.key !== "Escape")) return;
    event.preventDefault();
    finishGroupEdit(event.key === "Enter", true);
  });
  groupInput.addEventListener("blur", () => finishGroupEdit(true));
  groupMeta.addEventListener("click", () => {
    editingCountDraft = draft;
    groupCountInput.setCustomValidity("");
    groupCountInput.value = timeline.manualMemberCount ?? "";
    groupCountInput.placeholder = String(timeline.members);
    groupMeta.hidden = true;
    groupCountInput.hidden = false;
    groupCountInput.focus({ preventScroll: true });
    groupCountInput.select();
  });
  groupCountInput.addEventListener("input", () => groupCountInput.setCustomValidity(""));
  groupCountInput.addEventListener("keydown", (event) => {
    if (event.isComposing || event.keyCode === 229 || (event.key !== "Enter" && event.key !== "Escape")) return;
    event.preventDefault();
    finishCountEdit(event.key === "Enter", true);
  });
  groupCountInput.addEventListener("blur", () => finishCountEdit(true));
  phoneScreen.addEventListener("click", (event) => {
    if (!event.target.closest("#chat-messages, .phone-quick-chat-log")) return;
    const attachment = attachmentForButton.get(event.target.closest("[data-chat-attachment]"));
    if (attachment) {
      setPlaying(false);
      stopAudition();
      phoneSurfaces.setMediaAttachment(attachment);
      mediaViewer.open(attachmentPreview(attachment));
      manualPictureView = timeline.views.find((view) => view.target === attachment && attachmentKind(attachment) === "image");
      updateZoomAvailability();
      return;
    }
    const button = event.target.closest(".chat-avatar[data-character]");
    if (button) openAvatarPicker(button.dataset.character);
  });
  avatarLibrarySpeaker.addEventListener("change", () => {
    avatarLibraryView?.setSelected(resolvedAvatar(avatarLibrarySpeaker.value));
  });
  phoneThemeToggle.addEventListener("click", () => {
    draft.phoneTheme = draft.phoneTheme === "day" ? "night" : "day";
    applyPhoneTheme();
    queueSave();
  });
  phoneFontSizeControl.addEventListener("input", () => setPhoneFontSize(phoneFontSizeControl.valueAsNumber));
  get("reset-phone-font-size").addEventListener("click", () => setPhoneFontSize(DEFAULT_PHONE_FONT_SIZE));
  phoneFontControl.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !phoneFontControl.open) return;
    event.preventDefault();
    event.stopPropagation();
    phoneFontControl.open = false;
    phoneFontControl.querySelector("summary").focus({ preventScroll: true });
  });
  document.addEventListener("pointerdown", (event) => {
    if (phoneFontControl.open && !phoneFontControl.contains(event.target)) phoneFontControl.open = false;
  });
  editor.addEventListener("scroll", () => {
    if (lineNumbers) lineNumbers.scrollTop = editor.scrollTop;
  });
  scene.addEventListener("input", () => {
    draft.title = scene.value.slice(0, 120);
    queueSave();
  });
  playButton.addEventListener("click", toggle);
  restartButton.addEventListener("click", () => {
    setPlaying(false);
    closeZoomEditor();
    mediaViewer.close();
    dismissedView = undefined;
    manualPictureView = undefined;
    manualEmoji = undefined;
    time = 0;
    draw();
  });
  function updateTimelineTiming(settings) {
    const wasRunning = running;
    const atEnd = time >= timeline.duration;
    Object.assign(draft, settings);
    applyScript(atEnd, false, time);
    if (wasRunning && time < timeline.duration - 0.03) toggle();
    queueSave();
  }

  function syncReadingSpeedControl() {
    readingSpeedControl.disabled = !extendIncomingControl.checked;
  }

  function showMessageIntervalValues({ incoming, outgoing, extendIncoming, readingSpeed }) {
    incomingInterval.value = incoming;
    outgoingInterval.value = outgoing;
    extendIncomingControl.checked = extendIncoming;
    readingSpeedControl.value = readingSpeed;
    syncReadingSpeedControl();
  }

  get("message-intervals").addEventListener("click", () => {
    showMessageIntervalValues(draft.messageIntervals);
    messageIntervalsDialog.showModal();
  });
  messageIntervalsForm.querySelector("[data-restore-defaults]").addEventListener("click", () => {
    showMessageIntervalValues(DEFAULT_MESSAGE_INTERVALS);
  });
  extendIncomingControl.addEventListener("change", syncReadingSpeedControl);
  messageIntervalsForm.querySelector("[data-cancel]").addEventListener("click", () => messageIntervalsDialog.close());
  messageIntervalsForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const messageIntervals = readMessageIntervals({
      incoming: incomingInterval.valueAsNumber,
      outgoing: outgoingInterval.valueAsNumber,
      extendIncoming: extendIncomingControl.checked,
      readingSpeed: readingSpeedControl.valueAsNumber,
    });
    messageIntervalsDialog.close();
    if (!sameMessageIntervals(messageIntervals, draft.messageIntervals)) updateTimelineTiming({ messageIntervals });
  });
  typingSpeedControl.addEventListener("input", () => {
    const speed = validTypingSpeed(typingSpeedControl.valueAsNumber);
    if (speed !== draft.typingSpeed) updateTimelineTiming({ typingSpeed: speed });
  });
  progress.addEventListener("pointerdown", (event) => {
    if (event.button === 0) draggingProgress = event.pointerId;
  });
  function finishProgressDrag(event) {
    if (event.pointerId !== draggingProgress) return;
    draggingProgress = undefined;
    if (running) progress.value = String(time);
  }
  window.addEventListener("pointerup", finishProgressDrag);
  window.addEventListener("pointercancel", finishProgressDrag);
  window.addEventListener("blur", () => { draggingProgress = undefined; });
  progress.addEventListener("input", () => {
    manualEmoji = undefined;
    if (mediaViewer.isManual) mediaViewer.close();
    manualPictureView = undefined;
    dismissedView = undefined;
    time = +progress.value;
    if (running) playbackStart = performance.now() - time * 1000;
    draw(true, true);
    syncPlayback(true);
  });
  function dismissManualEmoji() {
    if (!manualEmoji) return false;
    manualEmoji = undefined;
    draw(false);
    return true;
  }

  function sendManualMessage(message, keepPicker = false) {
    const text = editor.value;
    const contact = manualEmoji?.contact;
    const dialogue = contact ? `[私信回复] ${contact}：${message.trimStart()}` : `我：${message}`;
    const line = `${text && !text.endsWith("\n") ? "\n" : ""}${dialogue}`;
    if (text.length + line.length > MAX_SCRIPT) {
      announcement = "剧本已达到最大长度。";
      setWarning();
      return;
    }
    const picker = keepPicker ? manualEmoji : undefined;
    const pickerScroll = emojiComposer.scroll.scrollTop;
    editor.setRangeText(line, text.length, text.length, "end");
    input();
    if (contact) phoneSurfaces.resumeDirect(contact);
    if (picker) {
      manualEmoji = picker;
      draw(false);
      emojiComposer.scroll.scrollTop = pickerScroll;
    } else {
      emojiComposer.toggle.focus({ preventScroll: true });
    }
  }

  emojiComposer.connect({
    onToggle() {
      if (dismissManualEmoji() || running || renderedTyping.phase || renderedTyping.emojiPhase) return;
      const contact = phoneSurfaces.composerContact();
      if (contact === undefined) return;
      manualEmoji = { contact, tab: "expressions", items: [] };
      draw(false);
    },
    onTab(tab) {
      if (!manualEmoji || tab === manualEmoji.tab) return;
      manualEmoji.tab = tab;
      draw(false);
    },
    onSelect(item, tab) {
      if (manualEmoji?.tab !== tab) return;
      if (tab === "stickers") {
        sendManualMessage(`\n[表情包] ${item.id}`, true);
      } else if (manualEmoji.items.length < 24) {
        manualEmoji.items.push(item);
        draw(false);
      }
    },
    onAddSticker() {
      if (manualEmoji?.tab === "stickers") openMaterialPicker("stickers");
    },
    onDelete() {
      if (manualEmoji?.tab !== "expressions" || !manualEmoji.items.length) return;
      manualEmoji.items.pop();
      draw(false);
    },
    onSend() {
      if (manualEmoji?.tab === "expressions" && manualEmoji.items.length) sendManualMessage(renderedTyping.text);
    },
    onDismiss: dismissManualEmoji,
  });
  function selectAssetTab(category) {
    if (category === assetTab) return;
    stopAudition();
    assetTab = category;
    drawGallery();
  }
  tabs.addEventListener("click", (event) => {
    const button = event.target.closest("[data-assets]");
    if (!button) return;
    selectAssetTab(button.dataset.assets === "audio" ? audioFilter : button.dataset.assets);
  });
  audioFilters.addEventListener("click", (event) => {
    const button = event.target.closest("[data-audio-category]");
    if (!button) return;
    audioFilter = button.dataset.audioCategory;
    selectAssetTab(audioFilter);
  });
  wallpaperTargets.addEventListener("click", (event) => {
    const button = event.target.closest("[data-wallpaper-slot]");
    if (!button || button.dataset.wallpaperSlot === wallpaperSlot) return;
    wallpaperSlot = button.dataset.wallpaperSlot;
    drawGallery();
  });
  const snippets = { message: "角色名：", notification: "[系统] ", pause: "[停顿] 2", clearChat: "[清屏]" };
  for (const button of document.querySelectorAll("[data-insert]")) {
    button.addEventListener("click", () => {
      const snippet = snippets[button.dataset.insert];
      if (snippet) insertLine(snippet);
    });
  }
  function openMaterialPicker(category) {
    material.dataset.uploadCategory = category;
    material.dataset.wallpaperSlot = wallpaperSlot;
    material.accept = category === "video" ? "video/mp4,video/webm,.mp4,.webm"
      : AUDIO_FILTERS.has(category) ? "audio/*,.mp3,.wav,.m4a,.aac,.ogg,.opus,.flac,.webm"
        : "image/png,image/jpeg,image/webp,image/gif,image/avif";
    material.click();
  }
  uploadMaterial.addEventListener("click", () => openMaterialPicker(assetTab));
  pasteMaterial.addEventListener("click", importClipboardImages);
  window.MujianStickerCrop?.connect(cropSticker, (file) => addImages([file], "stickers"));
  window.addEventListener("paste", (event) => {
    if (event.defaultPrevented || event.target === groupInput || event.target === groupCountInput ||
        !IMAGE_PASTE_CATEGORIES.has(assetTab)) return;
    const clipboard = event.clipboardData;
    const files = Array.from(clipboard?.files ?? []).filter((file) => CLIPBOARD_IMAGE_FORMATS.includes(file.type));
    if (!files.length) {
      for (const item of clipboard?.items ?? []) {
        if (!CLIPBOARD_IMAGE_FORMATS.includes(item.type)) continue;
        const file = item.getAsFile();
        if (file) files.push(file);
      }
    }
    if (!files.length) return;
    event.preventDefault();
    addImages(files, assetTab);
  });
  material.addEventListener("change", addMaterial);
  get("import-script").addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", importDraft);
  get("export-script").addEventListener("click", download);
  exportVideoButton.addEventListener("click", exportVideo);
  window.addEventListener("pagehide", flush);
  window.addEventListener("pagehide", () => videoExporter.cancel());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
  });

  localFolderButton.addEventListener("click", async () => {
    localFolderButton.disabled = true;
    try {
      const picked = await localFolder.chooseFolder();
      if (!picked?.ready) return;
      await loadMedia();
      const { saved, failed } = await mediaStorage.backupToFolder();
      announcement = failed ? "部分素材暂未写入文件夹，请检查权限后重试。"
        : `已备份 ${saved} 个素材到「幕间素材库」文件夹。`;
      setWarning();
    } catch (error) {
      if (error.name !== "AbortError") {
        announcement = error.message || "无法连接本地文件夹。";
        setWarning();
      }
    } finally {
      localFolderButton.disabled = false;
      void updateFolderStatus();
    }
  });
  mediaStorage.onChange((info) => {
    backupStatus = info;
    drawStorageStatus();
    if (info.restored) void loadMedia();
  });
  window.addEventListener("focus", () => void updateFolderStatus());

  load();
  projectArchives?.create({
    onOpen() { setPlaying(false); stopAudition(); },
    capture: captureArchive,
    restore: restoreArchive,
    async getRecovery() { return projectArchives.readRecovery(archiveRecoveryId); },
  });
  scene.value = draft.title;
  scene.maxLength = 120;
  editor.value = draft.script;
  editor.maxLength = MAX_SCRIPT;
  progress.step = "0.01";
  applyScript();
  drawGallery();
  void loadMedia().then(() => mediaStorage.sync());
  void updateFolderStatus();
  new ResizeObserver(() => {
    if (gutterWidth !== editor.clientWidth) syncGutter();
  }).observe(editor);
  document.fonts?.ready.then(syncGutter);
})();

