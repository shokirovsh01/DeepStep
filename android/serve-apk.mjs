import { createServer } from "node:http";
import { createReadStream, statSync } from "node:fs";
import { networkInterfaces } from "node:os";

const address = process.argv[2];
const privateAddress = /^(?:10\.\d{1,3}|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}$/;
const assigned = Object.values(networkInterfaces()).flat().some((entry) => entry.family === "IPv4" && entry.address === address);
if (!address || !privateAddress.test(address) || !assigned) {
  throw new Error("Supply this computer's private IPv4 address.");
}
const apk = new URL("./DeepStep.apk", import.meta.url);
const server = createServer((request, response) => {
  if (request.url !== "/DeepStep.apk") { response.writeHead(404).end(); return; }
  if (request.method !== "GET" && request.method !== "HEAD") { response.writeHead(405).end(); return; }
  let size;
  try { size = statSync(apk).size; }
  catch { response.writeHead(503).end(); return; }
  response.writeHead(200, {
    "Content-Type": "application/vnd.android.package-archive",
    "Content-Disposition": 'attachment; filename="DeepStep.apk"',
    "Content-Length": size,
    "Cache-Control": "no-store",
  });
  if (request.method === "HEAD") { response.end(); return; }
  const stream = createReadStream(apk);
  stream.on("error", () => response.destroy());
  response.on("close", () => stream.destroy());
  stream.pipe(response);
});
server.listen(8012, address, () => {
  process.stdout.write("http://" + address + ":8012/DeepStep.apk\n");
});
