#!/usr/bin/env node
/* ---------------------------------------------------------------------------
 * Tiny static server for local preview: node scripts/dev-server.mjs
 * Serves the repo root on http://localhost:8123 with caching disabled, so
 * edits to the dashboard show up on plain reload. Production needs no server
 * (GitHub Pages serves the static files).
 * ------------------------------------------------------------------------- */
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, dirname, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 8123;
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
};

http
  .createServer(async (req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    // Like GitHub Pages: a folder serves its index.html (/ and /new/)
    if (p === "/new") return res.writeHead(302, { Location: "/new/" }).end();
    if (p.endsWith("/")) p += "index.html";
    try {
      const file = join(ROOT, p);
      // Other devices on the network can reach this server (handy for trying a
      // change on the TV itself), so "..%2f" must not lead out of the repo.
      if (!file.startsWith(ROOT + sep)) throw new Error("outside the repo");
      const buf = await readFile(file);
      res.writeHead(200, {
        "Content-Type": MIME[extname(p).toLowerCase()] || "application/octet-stream",
        "Cache-Control": "no-store",
      });
      res.end(buf);
    } catch {
      res.writeHead(404);
      res.end("not found");
    }
  })
  .listen(PORT, () => console.log(`serving on http://localhost:${PORT}`));
