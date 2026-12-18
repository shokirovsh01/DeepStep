import moduleSource from "@micropython/micropython-webassembly-pyscript/micropython.mjs?raw";
import wasmUrl from "@micropython/micropython-webassembly-pyscript/micropython.wasm?url";
import { runBrowserWorker } from "./browserWorker";
import workerSource from "./pythonWorker.js?raw";

export async function runBrowserPython(code, files = [], entry = "main.py") {
  const response = await fetch(wasmUrl, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error("Could not load the Python runtime.");
  const wasmBytes = await response.arrayBuffer();
  return runBrowserWorker("Python interpreter", workerSource, { code, files, entry, moduleSource, wasmBytes }, [wasmBytes]);
}
