import { createReadStream, statSync } from "node:fs";
import { createServer, request as forward } from "node:http";
import { networkInterfaces } from "node:os";

const [address, portText = "8011"] = process.argv.slice(2);
const port = Number(portText);
const privateAddress = /^(?:10\.\d{1,3}|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}$/;
const assigned = Object.values(networkInterfaces()).flat().some(
  (entry) => entry.family === "IPv4" && entry.address === address && !entry.internal,
);
if (!assigned || !privateAddress.test(address) || !Number.isInteger(port) || port < 1024 || port > 65535) {
  throw new Error("Usage: node android/start-lan.mjs <this PC's private IPv4 address> [port]");
}

const apk = new URL("./DeepStep.apk", import.meta.url);
const appOrigin = "https://appassets.androidplatform.net";
const methods = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"];
const requestHeaders = ["accept", "authorization", "content-type", "content-length", "origin", "range"];
const responseHeaders = ["content-type", "content-length", "content-disposition", "cache-control", "accept-ranges", "content-range"];

const server = createServer((incoming, response) => {
  const path = incoming.url;
  const method = incoming.method;
  if (!methods.includes(method)) { response.writeHead(405).end(); return; }
  if (path === "/DeepStep.apk" && ["GET", "HEAD"].includes(method)) {
    let size;
    try { size = statSync(apk).size; }
    catch { response.writeHead(503).end(); return; }
    response.writeHead(200, {
      "Content-Type": "application/vnd.android.package-archive",
      "Content-Disposition": 'attachment; filename="DeepStep.apk"',
      "Content-Length": size,
      "Cache-Control": "no-store",
    });
    if (method === "HEAD") { response.end(); return; }
    const stream = createReadStream(apk);
    stream.on("error", () => response.destroy());
    response.on("close", () => stream.destroy());
    stream.pipe(response);
    return;
  }
  if (!/^\/(?:api\/v1|media)\//.test(path) || /(?:%2f|%5c|%2e|\\|\/\.\.?\/)/i.test(path.split("?")[0])) {
    response.writeHead(404).end();
    return;
  }
  if (incoming.headers.origin && incoming.headers.origin !== appOrigin) { response.writeHead(403).end(); return; }
  if (incoming.headers.origin === appOrigin) {
    response.setHeader("Access-Control-Allow-Origin", appOrigin);
    response.setHeader("Access-Control-Allow-Private-Network", "true");
    response.setHeader("Access-Control-Allow-Methods", methods.join(", "));
    response.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, Range");
    response.setHeader("Vary", "Origin");
  }
  if (method === "OPTIONS") { response.writeHead(204).end(); return; }

  const fail = () => {
    if (response.headersSent) { response.destroy(); return; }
    response.writeHead(502, { "Content-Type": "application/json" }).end(JSON.stringify({ detail: "DeepStep server is unavailable." }));
  };
  const headers = Object.fromEntries(requestHeaders.filter((name) => incoming.headers[name])
    .map((name) => [name, incoming.headers[name]]));
  const upstream = forward({ host: "127.0.0.1", port: 5173, path, method, headers, timeout: 125000 }, (remote) => {
    if (remote.statusCode >= 300 && remote.statusCode < 400 ||
        remote.statusCode >= 500 && remote.headers["content-type"]?.includes("text/html")) {
      remote.resume();
      fail();
      return;
    }
    for (const name of responseHeaders) {
      if (remote.headers[name]) response.setHeader(name, remote.headers[name]);
    }
    response.writeHead(remote.statusCode);
    remote.on("error", fail);
    remote.pipe(response);
  });
  upstream.on("timeout", () => upstream.destroy());
  upstream.on("error", fail);
  response.on("close", () => upstream.destroy());
  incoming.pipe(upstream);
});
server.listen(port, address, () => {
  process.stdout.write(`DeepStep: http://${address}:${port}\nAPK: http://${address}:${port}/DeepStep.apk\n`);
});
