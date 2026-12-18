import {readFileSync,existsSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import { createHash } from "node:crypto";

export function offlineShell() {
  return {
    name: "deepstep-offline-shell",
    apply: "build",
    writeBundle({dir}, bundle) {
      const assets = Object.keys(bundle).filter((path) => path.startsWith("assets/") && existsSync(join(dir,path)) && !path.endsWith(".") && !/\.(aff|dic)$/.test(path)).map((path) => "/" + path);
      const paths = ["/index.html", "/manifest.webmanifest", "/favicon.svg", "/app-192.png", "/app-512.png", ...assets];
      const version = "deepstep-shell-" + createHash("sha256").update(paths.join(":")).digest("hex").slice(0,12);
      const source = [
        readFileSync(new URL("./public/push-worker.js", import.meta.url), "utf8"),
        "const cacheName = " + JSON.stringify(version) + ";",
        "const files = " + JSON.stringify(paths) + ";",
        "const staticFiles = new Set(files);",
        "self.addEventListener('install', event => event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(files))));",
        "self.addEventListener('activate', event => event.waitUntil((async () => {",
        "  for (const key of await caches.keys()) if (key.startsWith('deepstep-shell-') && key !== cacheName) await caches.delete(key);",
        "  await self.clients.claim();",
        "})()));",
        "self.addEventListener('fetch', event => {",
        "  const { request } = event;",
        "  const url = new URL(request.url);",
        "  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/media/')) return;",
        "  if (request.mode === 'navigate') {",
        "    event.respondWith(fetch(request).catch(async () => (await caches.open(cacheName)).match('/index.html')));",
        "  } else if (url.pathname.startsWith('/assets/') && /\\.(aff|dic)$/.test(url.pathname)) {",
        "    event.respondWith(caches.open(cacheName).then(async cache => {",
        "      const saved = await cache.match(request);",
        "      if (saved) return saved;",
        "      const response = await fetch(request);",
        "      if (response.ok) await cache.put(request, response.clone());",
        "      return response;",
        "    }));",
        "  } else if (staticFiles.has(url.pathname)) {",
        "    event.respondWith(caches.open(cacheName).then(cache => cache.match(url.pathname)).then(found => found || fetch(request)));",
        "  }",
        "});",
      ].join("\n");
      writeFileSync(join(dir,"sw.js"), source);
    },
  };
}
