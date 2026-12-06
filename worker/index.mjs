const MEDIA_PREFIX = "/api/media";
const METADATA_HEADER = "x-mujian-media";
const MAX_BYTES = 18 * 1024 * 1024;
const IMAGE_KINDS = new Set(["images", "emoji", "stickers", "wallpaper", "avatars"]);
const AUDIO_KINDS = new Set(["bgm", "sfx", "ambience", "voice"]);
const IMAGE_TYPE = /^image\/(png|jpeg|webp|gif|avif)$/;
const AUDIO_TYPE = /^audio\/(mpeg|mp3|mp4|x-m4a|aac|wav|wave|x-wav|ogg|webm|flac|x-flac)$/;
const VIDEO_TYPE = /^video\/(mp4|webm)$/;
const MEDIA_ID = /^[a-z0-9][a-z0-9_-]{0,89}$/i;
const MEDIA_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin",
};

class UploadError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function reply(data, status = 200, headers = {}) {
  return Response.json(data, { status, headers: { ...MEDIA_HEADERS, ...headers } });
}

function fail(status, error, headers) {
  return reply({ error }, status, headers);
}

async function userPrefix(userId) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(userId));
  const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `media/v1/${hash}/`;
}

function decodeMetadata(text) {
  try {
    return JSON.parse(decodeURIComponent(text));
  } catch {
    return null;
  }
}

function record(object, prefix) {
  const [category, id] = object.key.slice(prefix.length).split("/");
  const data = decodeMetadata(object.customMetadata?.media);
  return {
    id,
    category,
    name: data?.name || id,
    duration: data?.duration,
    size: object.size,
    type: object.httpMetadata?.contentType || "application/octet-stream",
    updatedAt: object.uploaded.toISOString(),
    etag: object.version,
  };
}

async function listMedia(bucket, prefix, url) {
  const cursor = url.searchParams.get("cursor") || undefined;
  if (cursor && cursor.length > 1024) return fail(400, "分页标记无效。");
  const page = await bucket.list({
    prefix,
    cursor,
    limit: 100,
    include: ["httpMetadata", "customMetadata"],
  });
  return reply({
    assets: page.objects.map((object) => record(object, prefix)),
    cursor: page.truncated ? page.cursor : undefined,
  });
}

function uploadMetadata(request, typeTest, category) {
  const type = request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase();
  if (!typeTest.test(type || "")) throw new UploadError(415, "此类素材不支持该文件格式。");
  const encoded = request.headers.get(METADATA_HEADER);
  const data = encoded?.length <= 4096 ? decodeMetadata(encoded) : null;
  const name = typeof data?.name === "string" ? data.name.trim().slice(0, 90) : "";
  if (!name) throw new UploadError(400, "素材名称不能为空。");
  const duration = data.duration;
  if (!IMAGE_KINDS.has(category)) {
    const max = category === "video" || category === "voice" ? 120 : 900;
    if (!Number.isFinite(duration) || duration <= 0 || duration > max) {
      throw new UploadError(400, "音视频时长无效。");
    }
  }
  return { name, duration: IMAGE_KINDS.has(category) ? undefined : duration, type };
}

async function uploadBody(request) {
  const length = request.headers.get("Content-Length");
  if (!request.body || length === "0") throw new UploadError(400, "素材文件为空。");
  if (length !== null) {
    if (!/^\d+$/.test(length) || Number(length) > MAX_BYTES) {
      throw new UploadError(413, "单个素材请控制在 18 MB 以内。");
    }
    return request.body;
  }
  // R2 accepts a streamed request directly only when its length is known.
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) {
        await reader.cancel();
        throw new UploadError(413, "单个素材请控制在 18 MB 以内。");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (!size) throw new UploadError(400, "素材文件为空。");
  return new Blob(chunks);
}

async function uploadMedia(bucket, key, prefix, request, typeTest, category) {
  const { name, duration, type } = uploadMetadata(request, typeTest, category);
  const body = await uploadBody(request);
  const object = await bucket.put(key, body, {
    httpMetadata: { contentType: type },
    customMetadata: { media: encodeURIComponent(JSON.stringify({ name, duration })) },
  });
  return reply({ asset: record(object, prefix) });
}

function byteRange(value, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(value);
  if (!match || (!match[1] && !match[2])) return null;
  if (!match[1]) {
    const length = Math.min(Number(match[2]), size);
    return length > 0 ? { offset: size - length, length } : null;
  }
  const offset = Number(match[1]);
  const end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return offset <= end ? { offset, length: end - offset + 1 } : null;
}

function mediaHeaders(object, prefix, range) {
  const metadata = record(object, prefix);
  const headers = new Headers({
    ...MEDIA_HEADERS,
    "Content-Type": metadata.type,
    "Content-Length": String(range ? range.length : object.size),
    "Accept-Ranges": "bytes",
    ETag: `"${metadata.etag}"`,
    "Last-Modified": object.uploaded.toUTCString(),
    [METADATA_HEADER]: encodeURIComponent(JSON.stringify({
      name: metadata.name,
      duration: metadata.duration,
      updatedAt: metadata.updatedAt,
      etag: metadata.etag,
    })),
  });
  if (range) headers.set("Content-Range", `bytes ${range.offset}-${range.offset + range.length - 1}/${object.size}`);
  return headers;
}

function notModified(request, headers) {
  const etag = headers.get("ETag");
  return request.headers.get("If-None-Match")?.split(",").some((token) =>
    token.trim() === "*" || token.trim().replace(/^W\//, "") === etag);
}

async function downloadMedia(bucket, key, prefix, request) {
  const isHead = request.method === "HEAD";
  const rangeHeader = request.headers.get("Range");
  if (rangeHeader && !isHead) {
    const head = await bucket.head(key);
    if (!head) return fail(404, "该素材不存在。");
    const fullHeaders = mediaHeaders(head, prefix);
    if (notModified(request, fullHeaders)) return new Response(null, { status: 304, headers: fullHeaders });
    const ifRange = request.headers.get("If-Range");
    if (!ifRange || [fullHeaders.get("ETag"), fullHeaders.get("Last-Modified")].includes(ifRange)) {
      const range = byteRange(rangeHeader, head.size);
      if (!range) return fail(416, "所请求的文件范围无效。", { "Content-Range": `bytes */${head.size}` });
      const object = await bucket.get(key, { range, onlyIf: { etagMatches: head.etag } });
      if (!object) return fail(404, "该素材不存在。");
      if (object.body) {
        return new Response(object.body, { status: 206, headers: mediaHeaders(object, prefix, range) });
      }
      // A simultaneous replacement changed the object. Return its full body.
    }
  }
  const object = isHead ? await bucket.head(key) : await bucket.get(key);
  if (!object) return fail(404, "该素材不存在。");
  const headers = mediaHeaders(object, prefix);
  if (notModified(request, headers)) {
    await object.body?.cancel();
    return new Response(null, { status: 304, headers });
  }
  return new Response(isHead ? null : object.body, { headers });
}

async function handleMedia(request, env, url) {
  const userId = request.headers.get("oai-authenticated-user-id");
  if (!userId) return fail(401, "请登录后访问私有素材库。");
  const bucket = env.BUCKET;
  if (!bucket) return fail(503, "云端素材库暂不可用。");

  const method = request.method;
  if (method === "PUT" || method === "DELETE") {
    const origin = request.headers.get("Origin");
    if ((origin && origin !== url.origin) || request.headers.get("Sec-Fetch-Site") === "cross-site") {
      return fail(403, "请从幕间工作台操作素材库。");
    }
  }

  const prefix = await userPrefix(userId);
  if (url.pathname === MEDIA_PREFIX) {
    return method === "GET" ? listMedia(bucket, prefix, url) : fail(405, "此操作不可用。", { Allow: "GET" });
  }

  const [category, id, ...rest] = url.pathname.slice(MEDIA_PREFIX.length + 1).split("/");
  const typeTest = IMAGE_KINDS.has(category) ? IMAGE_TYPE
    : AUDIO_KINDS.has(category) ? AUDIO_TYPE
    : category === "video" ? VIDEO_TYPE : null;
  if (!typeTest || !MEDIA_ID.test(id || "") || rest.length) return fail(404, "该素材地址无效。");
  const key = `${prefix}${category}/${id}`;
  if (method === "PUT") return uploadMedia(bucket, key, prefix, request, typeTest, category);
  if (method === "GET" || method === "HEAD") return downloadMedia(bucket, key, prefix, request);
  if (method === "DELETE") {
    await bucket.delete(key);
    return new Response(null, { status: 204, headers: MEDIA_HEADERS });
  }
  return fail(405, "此操作不可用。", { Allow: "GET, HEAD, PUT, DELETE" });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === MEDIA_PREFIX || url.pathname.startsWith(`${MEDIA_PREFIX}/`)) {
      try {
        return await handleMedia(request, env, url);
      } catch (error) {
        if (error instanceof UploadError) return fail(error.status, error.message);
        console.error("Media storage operation failed", request.method, error?.name);
        return fail(503, "云端素材库暂不可用，请稍后重试。");
      }
    }
    if (env.ASSETS) return env.ASSETS.fetch(request);
    return new Response("Not found", { status: 404 });
  },
};
