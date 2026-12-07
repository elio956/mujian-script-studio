import { createHash } from "node:crypto";
import { copyFile, cp, lstat, mkdir, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const project = await realpath(fileURLToPath(new URL("../", import.meta.url)));
const dist = await realpath(path.join(project, "dist"));
if (dist !== path.join(project, "dist")) throw new Error("dist must be inside this checkout.");

const generated = new Set([".openai", "client", "server"]);
const folders = await readdir(dist, { withFileTypes: true });
const client = path.join(dist, "client");

for (const name of generated) {
  const target = path.join(dist, name);
  const info = await lstat(target).catch((error) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (info) {
    if (!info.isDirectory() || await realpath(target) !== target) {
      throw new Error(`Unsafe build output directory: ${target}`);
    }
    await rm(target, { recursive: true });
  }
  await mkdir(target);
}

for (const entry of folders) {
  if (!generated.has(entry.name)) {
    await cp(path.join(dist, entry.name), path.join(client, entry.name), { recursive: true });
  }
}

const handoff = path.join(client, "handoff");
await mkdir(handoff, { recursive: true });
for (const [source, output] of [
  ["DESIGN.md", "design.txt"],
  ["README.md", "guide.txt"],
  ["CHANGELOG.md", "changes.txt"],
  ["AGENTS.md", "instructions.txt"],
]) {
  // Static .txt responses can omit a charset. Mark these documents as UTF-8 for browser navigation.
  const document = await readFile(path.join(project, source), "utf8");
  await writeFile(path.join(handoff, output), "\uFEFF" + document.replace(/^\uFEFF/, ""));
}

async function hashClientFiles(hash, relative = "") {
  const entries = await readdir(path.join(client, relative), { withFileTypes: true });
  for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name, "en"))) {
    const name = path.posix.join(relative, entry.name);
    if (entry.isDirectory()) {
      await hashClientFiles(hash, name);
    } else if (entry.isFile()) {
      const bytes = await readFile(path.join(client, name));
      hash.update(`${name}\u0000${bytes.byteLength}\u0000`).update(bytes);
    } else {
      throw new Error(`Static assets must be regular files: ${name}`);
    }
  }
}

const offlineWorker = path.join(client, "offline-worker.js");
if (folders.some((entry) => entry.name === "offline-worker.js")) {
  const marker = 'const RELEASE = "development";';
  const source = await readFile(offlineWorker, "utf8");
  if (!source.includes(marker)) throw new Error("Offline worker release marker is missing.");
  const hash = createHash("sha256");
  await hashClientFiles(hash);
  const release = hash.digest("hex").slice(0, 20);
  await writeFile(offlineWorker, source.replace(marker, `const RELEASE = "${release}";`));
}

await copyFile(path.join(project, "worker", "index.mjs"), path.join(dist, "server", "index.js"));
await copyFile(path.join(project, ".openai", "hosting.json"), path.join(dist, ".openai", "hosting.json"));
const workerConfig = {
  name: "mujian-script-studio",
  main: "index.js",
  compatibility_date: "2026-05-15",
  assets: {
    directory: "../client",
    binding: "ASSETS",
    run_worker_first: ["/api/media", "/api/media/*", "/api/archives", "/api/archives/*"],
  },
};
await writeFile(path.join(dist, "server", "wrangler.json"), JSON.stringify(workerConfig, null, 2) + "\n");
console.log("Built the Sites Worker and client assets.");
