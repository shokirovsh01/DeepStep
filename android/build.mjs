import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const [javaHome, platformJar, buildTools, server = ""] = process.argv.slice(2);
if (!javaHome || !platformJar || !buildTools) {
  process.stderr.write("Usage: node android/build.mjs <JDK> <android.jar> <build-tools> [server URL]\n");
  process.exit(2);
}
const android = dirname(fileURLToPath(import.meta.url));
const frontend = resolve(android, "../frontend");
const platform = resolve(platformJar);
const tools = resolve(buildTools);
const bin = join(resolve(javaHome), "bin");
const extension = process.platform === "win32" ? ".exe" : "";
const java = join(bin, "java" + extension);
const stage = mkdtempSync(join(tmpdir(), "deepstep-apk-"));
const assets = join(stage, "assets");
const resources = join(stage, "res");
const drawable = join(resources, "drawable");
const classes = join(stage, "classes");
const dex = join(stage, "dex");
const resourcesZip = join(stage, "res.zip");
const unsigned = join(stage, "unsigned.apk");
const aligned = join(stage, "aligned.apk");
const signed = join(stage, "signed.apk");
const artifact = join(android, "DeepStep.apk");

function run(command, args, cwd = android) {
  execFileSync(command, args, { cwd, stdio: "inherit", windowsHide: true });
}

for (const path of [assets, drawable, classes, dex]) mkdirSync(path, { recursive: true });
run(process.execPath, [join(frontend, "node_modules/vite/bin/vite.js"), "build"], frontend);
const web = join(assets, "www");
cpSync(join(frontend, "dist"), web, { recursive: true });
const html = readFileSync(join(web, "index.html"), "utf8");
const entryAssets = [...html.matchAll(/(?:src|href)="\/(assets\/[^"]+)"/g)];
if (!html.includes("<head>") || !entryAssets.some((asset) => asset[1].endsWith(".js")) || !entryAssets.some((asset) => asset[1].endsWith(".css")) ||
    !entryAssets.every((asset) => existsSync(join(web, asset[1])))) {
  throw new Error("The Android startup page or its bundled resources are missing.");
}
cpSync(join(android,"widget-res"), resources, {recursive:true});
cpSync(join(frontend, "public/app-192.png"), join(drawable, "app_icon.png"));
writeFileSync(join(assets, "server.txt"), server === "--offline" ? "" : server, "utf-8");

run(join(tools, "aapt2" + extension), ["compile", "--dir", resources, "-o", resourcesZip]);
run(join(tools, "aapt2" + extension), [
  "link", "-o", unsigned, "-I", platform, "--manifest", join(android, "AndroidManifest.xml"),
  "--min-sdk-version", "24", "--target-sdk-version", "34", "--version-code", "11", "--version-name", "1.6.2",
  "-R", resourcesZip,
]);
run(join(bin, "javac" + extension), ["-encoding", "UTF-8", "--release", "8", "-classpath", platform,
  "-d", classes, join(android, "MainActivity.java"), join(android,"StudyWidget.java")]);
const classFiles = readdirSync(classes, { recursive: true }).filter((path) => basename(path).endsWith(".class"))
  .map((path) => join(classes, path));
run(java, ["-cp", join(tools, "lib/d8.jar"), "com.android.tools.r8.D8", "--min-api", "24", "--lib",
  platform, "--output", dex, ...classFiles]);
run(join(bin, "jar" + extension), ["uf", unsigned, "-C", dex, "classes.dex", "-C", stage, "assets"]);
run(join(tools, "zipalign" + extension), ["-f", "4", unsigned, aligned]);

const signing = join(android, ".build");
mkdirSync(signing, { recursive: true });
const key = join(signing, "test-signing.jks");
if (!existsSync(key)) {
  run(join(bin, "keytool" + extension), ["-genkeypair", "-keystore", key, "-storepass", "android", "-keypass", "android",
    "-alias", "deepstep-debug", "-keyalg", "RSA", "-keysize", "2048", "-validity", "3650", "-dname", "CN=DeepStep Debug",
    "-storetype", "JKS"]);
}
const signer = join(tools, "lib/apksigner.jar");
run(java, ["-jar", signer, "sign", "--ks", key, "--ks-pass", "pass:android", "--key-pass", "pass:android", "--v4-signing-enabled", "false", "--out", signed, aligned]);
run(java, ["-jar", signer, "verify", "--verbose", signed]);
run(java, [join(android, "VerifyApk.java"), stage, signed]);
cpSync(signed, artifact);
cpSync(signed, join(android, "DeepStep-1.6.2.apk"));
process.stdout.write(artifact + " (" + statSync(artifact).size + " bytes)\n");
