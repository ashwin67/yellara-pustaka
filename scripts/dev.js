#!/usr/bin/env node
/**
 * Local development server with auto-rebuild on file changes.
 * Runs with zero external dependencies.
 */

const fs = require("fs");
const http = require("http");
const path = require("path");
const { build } = require("./build");

const ROOT = path.resolve(__dirname, "..");
const DIST_DIR = path.join(ROOT, "dist");
const WATCH_DIRS = ["content", "src", "public"].map((d) => path.join(ROOT, d));
const PORT = Number(process.env.PORT || 4000);

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
};

function safeResolve(urlPath) {
  const cleanPath = decodeURIComponent((urlPath || "/").split("?")[0]);
  let target = path.join(DIST_DIR, cleanPath);
  if (!target.startsWith(DIST_DIR)) return null;
  if (fs.existsSync(target) && fs.statSync(target).isDirectory()) {
    target = path.join(target, "index.html");
  }
  if (!fs.existsSync(target) && !path.extname(target)) {
    const htmlCandidate = path.join(target, "index.html");
    if (fs.existsSync(htmlCandidate)) target = htmlCandidate;
  }
  return fs.existsSync(target) && fs.statSync(target).isFile() ? target : null;
}

build();

let rebuildTimer = null;
function scheduleRebuild(changedPath) {
  clearTimeout(rebuildTimer);
  rebuildTimer = setTimeout(() => {
    try {
      console.log(`\nChange detected (${changedPath}). Rebuilding...`);
      build();
    } catch (err) {
      console.error("Rebuild error:", err.message);
    }
  }, 150);
}

for (const dir of WATCH_DIRS) {
  if (fs.existsSync(dir)) {
    fs.watch(dir, { recursive: true }, (_eventType, filename) => {
      scheduleRebuild(filename || path.basename(dir));
    });
  }
}

const server = http.createServer((req, res) => {
  const filePath = safeResolve(req.url);
  if (!filePath) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("404 Not Found");
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
    "Cache-Control": "no-store",
  });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`\nYellara Pustaka preview server running at:`);
  console.log(`  http://127.0.0.1:${PORT}/`);
  console.log(`\nWatching content/, src/, and public/ for changes. Press Ctrl+C to stop.`);
});
