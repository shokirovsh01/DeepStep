import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createWorker, OEM } from "tesseract.js";

const [file, language] = process.argv.slice(2);
const directory = join(dirname(fileURLToPath(import.meta.url)), "ocr-models");
if (!file || !["rus", "eng", "tgk"].includes(language) || !existsSync(join(directory, language + ".traineddata"))) {
  process.exit(2);
}
const worker = await createWorker(language, OEM.LSTM_ONLY, { langPath: directory, gzip: false, cacheMethod: "none" });
try {
  const result = await worker.recognize(resolve(file));
  process.stdout.write(result.data.text);
} finally {
  await worker.terminate();
}
